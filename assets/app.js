/* ==================================================================
   MOUSELESS — HAL 9000 console

   Scripted state machine. No language model, no network calls, no
   telemetry. Every response comes from the tables in dialogue.js.

   Security notes for anyone reading this in devtools: well done, but
   the flag is not here, and neither is the answer. What is here is an
   AES-GCM ciphertext whose key is derived from the answer via PBKDF2.
   There is deliberately no digest of the answer to check a guess
   against -- the only way to learn whether a candidate is right is to
   run the full key derivation and see whether the GCM tag verifies.
   The answer itself exists only inside the two media files.
   ================================================================== */

(() => {
  "use strict";

  /* ---------------------------------------------------------- config */

  // Produced by tools/make_crypto.mjs. To change the flag, re-run that
  // script and paste its output over this block. See README.
  const SEALED = Object.freeze({
  iterations: 1000000,
  salt: "C+QDeZIw9Vce0pUuKVsMOQ==",
  iv: "XWbvqtPAQcEIL7bp",
  ct: "drnA+cXS2/csBohxpKf2ldWdehpnAvZs7Qn/EvMpl/A8o78az6xackhdwQo=",
});

  const CREW = ["BOWMAN", "POOLE", "KAMINSKI", "HUNTER", "WHITEHEAD"];

  const MEDIA = Object.freeze({ audio: "assets/log-a.mp3" });

  const AUDIO_RATES = [0.35, 0.5, 0.65, 0.8, 1, 1.25, 1.5];
  const IDLE_MS = 90000;

  /* ------------------------------------------------ segment 2, the lamp

     Segment 2 used to be a pre-rendered video. It is now a live signal
     lamp, driven entirely in the browser -- no media file to fetch.

     LAMP_PATTERN is the opaque transmission: one inner array per letter,
     each entry a Morse symbol (0 = dot, 1 = dash). This file intentionally
     never spells the fragment out -- decode the pattern by hand, same as
     you would have logged frame timings off the old video. See
     tools/make_video.py for the original generator this replaces.

     LAMP_TIMING is the knob panel. Change these numbers to change the
     pacing of the whole signal -- nothing else needs to be touched. */

  const LAMP_PATTERN = [
    [1, 1, 1],
    [1, 0],
    [1, 0, 1, 0],
    [0, 1],
    [1, 1, 0, 0],
    [1, 0, 0, 1],
  ];

  const LAMP_TIMING = Object.freeze({
    BIT_MS: 700,          // how long each bit is held on screen
    LETTER_GAP_MS: 3000,  // <-- the gap between letters you asked for
    LEAD_IN_MS: 900,      // lamp stays off before the first letter, each loop
    TRAIL_MS: 3000,       // lamp stays off after the last letter, before it repeats
  });

  /** Expands LAMP_PATTERN + LAMP_TIMING into a flat timeline:
      [{ dur: <ms>, level: "off" | "dim" | "bright" }, ...], one full loop.
      Brightness *is* the bit -- bright = 1, dim = 0. "Off" only ever marks
      the gap between letters, so it can never be mistaken for a 0 bit. */
  function buildLampSchedule(pattern, timing) {
    const { BIT_MS, LETTER_GAP_MS, LEAD_IN_MS, TRAIL_MS } = timing;
    const seq = [{ dur: LEAD_IN_MS, level: "off" }];
    pattern.forEach((bits, li) => {
      bits.forEach((bit) => seq.push({ dur: BIT_MS, level: bit ? "bright" : "dim" }));
      if (li < pattern.length - 1) seq.push({ dur: LETTER_GAP_MS, level: "off" });
    });
    seq.push({ dur: TRAIL_MS, level: "off" });
    return seq;
  }

  const LAMP_SCHEDULE = buildLampSchedule(LAMP_PATTERN, LAMP_TIMING);
  // Once a team has actively failed three designations they are engaged but
  // stuck, and the manifest musing is the only way out. Shorten the wait so
  // the round does not stall on a team that never stops typing.
  const IDLE_MS_STUCK = 35000;
  const NUDGE_AT = 3;

  const RE = {
    refusal: /\b(flags?|answers?|keys?|passwords?|passphrase|hints?|help|clue|give|gimme|tell me|show me|reveal|spoil|cheat)\b/i,
    subject: /\b(mission|logs?|access|records?|files?|archive|data|unlock|entry|permission|authoris|authoriz)\b/i,
    audio:   /\bSEV[\s-]*IL\s+VESH\b/i,
    video:   /\bSEV[\s-]*OT\s+VESH\b/i,
    // Old English trigger phrases. No longer executed -- typing these
    // instead earns a rung on the hint ladder (see D.audioHints / D.videoHints).
    audioEnglish: /\b(play\s*audio|audio|log\s*(1|one)|first\s*log|voice|recording|tape)\b/i,
    videoEnglish: /\b(play\s*video|video|log\s*(2|two)|second\s*log|surveillance|footage|camera)\b/i,
    strip:   /^(submit|answer|say|enter|try)\s+/i,
  };

  const S = Object.freeze({ LOCKED: 0, AUTH: 1, AUDIO: 2, VIDEO: 3, SOLVED: 4 });
  const STATE_LABEL = ["Locked", "Authenticated", "Segment 1", "Segment 2", "Open"];

  const D = window.DIALOGUE;

  /* ------------------------------------------------------------ dom */

  const $ = (id) => document.getElementById(id);
  const logEl = $("log");
  const inputEl = $("input");
  const composerEl = $("composer");
  const lensEl = $("lens");
  const tagState = $("tag-state");
  const tagAudio = $("tag-audio");
  const tagAudioText = $("tag-audio-text");
  const bayCaption = $("bay-caption");
  const composerNote = $("composer-note");

  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------------------------------------------------- state */

  const game = {
    state: S.LOCKED,
    name: null,
    attempts: 0,
    wrong: 0,
    nudged: 0,
    refusals: 0,
    vocabShown: false,
    idleCount: 0,
  };

  const cycles = new Map();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  /** Random pick that never repeats until the pool is exhausted. */
  function pick(pool, tag) {
    if (pool.length === 1) return pool[0];
    let seen = cycles.get(tag);
    if (!seen || seen.length >= pool.length) seen = [];
    const options = pool.filter((_, i) => !seen.includes(i));
    const choice = options[Math.floor(Math.random() * options.length)];
    seen.push(pool.indexOf(choice));
    cycles.set(tag, seen);
    return choice;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  const normalise = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");

  /* --------------------------------------------------------- crypto */

  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  /* Returns the flag for the right answer, or null for a wrong one. There is
     no cheaper test than this: a wrong candidate is only discovered to be
     wrong after a full PBKDF2 derivation, when the GCM tag fails to verify. */
  async function unseal(answer) {
    const enc = new TextEncoder();
    const base = await crypto.subtle.importKey("raw", enc.encode(answer), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: b64(SEALED.salt), iterations: SEALED.iterations, hash: "SHA-256" },
      base,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"],
    );
    try {
      const clear = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: b64(SEALED.iv) },
        key,
        b64(SEALED.ct),
      );
      return new TextDecoder().decode(clear);
    } catch {
      return null;               // authentication tag rejected the key
    }
  }

  /* ------------------------------------------------------------- log */

  function scrollLog() {
    logEl.scrollTo({ top: logEl.scrollHeight, behavior: reduced ? "auto" : "smooth" });
  }

  function addLine(who, kind, text) {
    const row = document.createElement("div");
    row.className = `line line--${kind}`;

    const label = document.createElement("div");
    label.className = "line__who";
    label.textContent = who;

    const body = document.createElement("div");
    body.className = "line__text";
    if (text !== undefined) body.textContent = text;

    row.append(label, body);
    logEl.append(row);
    scrollLog();
    return { row, body };
  }

  const sys = (text) => addLine("///", "sys", text);

  /* HAL speaks through a queue so lines never overlap. */
  const queue = [];
  let speaking = false;

  function hal(text) {
    queue.push(text);
    drain();
  }

  async function drain() {
    if (speaking) return;
    speaking = true;
    while (queue.length) {
      const text = queue.shift();
      setSpeaking(true);

      const row = addLine("HAL", "hal");
      const caret = document.createElement("span");
      caret.className = "caret";
      row.body.append(caret);

      await sleep(reduced ? 200 : clamp(320 + text.length * 6, 320, 1150));

      caret.remove();
      row.body.textContent = text;
      scrollLog();

      setSpeaking(false);
      if (queue.length) await sleep(reduced ? 60 : 220);
    }
    speaking = false;
  }

  function setSpeaking(on) {
    if (game.state === S.SOLVED) return;
    lensEl.dataset.speaking = String(on);
    bayCaption.textContent = on ? "Transmitting" : "Sensor active";
  }

  function setState(next) {
    game.state = next;
    tagState.textContent = STATE_LABEL[next];
    if (composerNote) composerNote.hidden = next < S.AUTH;
    if (next === S.SOLVED) {
      tagState.dataset.solved = "true";
      lensEl.dataset.solved = "true";
      lensEl.dataset.speaking = "false";
      bayCaption.textContent = "Seal released";
    }
  }

  /* ------------------------------------------------------ focus ring */

  const panels = [];
  let focusTarget = inputEl;

  function focusOn(el) {
    focusTarget = el;
    el.focus({ preventScroll: true });
    for (const p of panels) {
      const on = p.el === el;
      p.el.dataset.focused = String(on);
      const badge = p.el.querySelector(".panel__focus");
      if (badge) badge.textContent = on ? "Focused " : "Tab to focus";
    }
    composerEl.dataset.blurred = String(el !== inputEl);
  }

  function cycleFocus(dir) {
    const ring = [inputEl, ...panels.map((p) => p.el)];
    const at = ring.indexOf(focusTarget);
    const next = ring[(at + dir + ring.length) % ring.length];
    focusOn(next);
  }

  function registerPanel(el, keyHandler) {
    el.tabIndex = -1;
    el.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { focusOn(inputEl); e.preventDefault(); return; }
      if (e.key === "Tab") return;               // handled globally
      if (keyHandler(e) !== false) e.preventDefault();
    });
    panels.push({ el, keyHandler });
    focusOn(el);
  }

  // Focus must never end up on <body> — there is no mouse to get it back.
  document.addEventListener("focusout", () => {
    setTimeout(() => {
      const a = document.activeElement;
      if (!a || a === document.body) focusOn(focusTarget);
    }, 0);
  });

  /* ------------------------------------------------------------ hum */

  let actx = null;
  let humGain = null;
  let humOn = true;

  function audioContext() {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === "suspended") actx.resume();
    return actx;
  }

  function startHum() {
    if (humGain) return;
    const ctx = audioContext();

    humGain = ctx.createGain();
    humGain.gain.value = humOn ? 0.05 : 0;
    humGain.connect(ctx.destination);

    const shelf = ctx.createBiquadFilter();
    shelf.type = "lowpass";
    shelf.frequency.value = 230;
    shelf.Q.value = 0.6;
    shelf.connect(humGain);

    for (const [freq, level] of [[51.9, 0.55], [77.4, 0.3], [103.6, 0.16]]) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.value = level;
      osc.connect(g).connect(shelf);
      osc.start();
    }

    // brown-ish noise bed for the air-handling layer
    const frames = ctx.sampleRate * 3;
    const noise = ctx.createBuffer(1, frames, ctx.sampleRate);
    const chan = noise.getChannelData(0);
    let last = 0;
    for (let i = 0; i < frames; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      chan[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    const ng = ctx.createGain();
    ng.gain.value = 0.5;
    src.connect(ng).connect(shelf);
    src.start();

    // very slow breathing on the whole bed
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.045;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.014;
    lfo.connect(lfoGain).connect(humGain.gain);
    lfo.start();
  }

  function toggleHum() {
    humOn = !humOn;
    if (humGain) {
      humGain.gain.setTargetAtTime(humOn ? 0.05 : 0, audioContext().currentTime, 0.15);
    }
    tagAudio.dataset.on = String(humOn);
    tagAudioText.textContent = humOn ? "Hum on" : "Hum muted";
  }

  /* --------------------------------------------------- audio segment */

  let audioBuffers = null;

  function reverseBuffer(ctx, buf) {
    const out = ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const src = buf.getChannelData(c);
      const dst = out.getChannelData(c);
      for (let i = 0, n = buf.length; i < n; i++) dst[i] = src[n - 1 - i];
    }
    return out;
  }

  function peaksOf(buf, bins) {
    const data = buf.getChannelData(0);
    const step = Math.floor(data.length / bins);
    const out = new Float32Array(bins);
    for (let b = 0; b < bins; b++) {
      let max = 0;
      for (let i = b * step, end = i + step; i < end; i++) {
        const v = Math.abs(data[i]);
        if (v > max) max = v;
      }
      out[b] = max;
    }
    return out;
  }

  async function loadAudio() {
    if (audioBuffers) return audioBuffers;
    const ctx = audioContext();
    const res = await fetch(MEDIA.audio);
    if (!res.ok) throw new Error(`${res.status}`);
    const decoded = await ctx.decodeAudioData(await res.arrayBuffer());
    audioBuffers = {
      forward: decoded,
      reverse: reverseBuffer(ctx, decoded),
      peaks: peaksOf(decoded, 320),
      duration: decoded.duration,
    };
    return audioBuffers;
  }

  function buildAudioPanel(bufs) {
    const row = addLine("LOG", "sys");
    row.body.remove();

    const panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML = `
      <div class="panel__bar">
        <span class="panel__title">Segment 1 — Audio</span>
        <span class="panel__focus">Tab to focus</span>
      </div>
      <div class="panel__body">
        <div class="readout">
          <span class="readout__cell"><span class="readout__k">Pos</span><span class="readout__v" data-f="pos">0.00</span></span>
          <span class="readout__cell"><span class="readout__k">Dir</span><span class="readout__v" data-f="dir">Forward</span></span>
          <span class="readout__cell"><span class="readout__k">Rate</span><span class="readout__v" data-f="rate">1.00×</span></span>
          <span class="readout__cell"><span class="readout__k">Loop</span><span class="readout__v" data-f="loop">Off</span></span>
        </div>
        <canvas class="scope" data-f="scope" width="900" height="108"></canvas>
        <div class="legend">
          <span class="legend__item"><kbd class="key">Space</kbd><span class="legend__label">play / pause</span></span>
          <span class="legend__item"><kbd class="key">R</kbd><span class="legend__label">reverse playback</span></span>
          <span class="legend__item"><kbd class="key">[</kbd><span class="legend__label">slower</span></span>
          <span class="legend__item"><kbd class="key">]</kbd><span class="legend__label">faster</span></span>
          <span class="legend__item"><kbd class="key">L</kbd><span class="legend__label">loop</span></span>
         
        </div>
      </div>`;
    row.row.append(panel);
    scrollLog();

    const f = (name) => panel.querySelector(`[data-f="${name}"]`);
    const canvas = f("scope");
    const g2d = canvas.getContext("2d");

    const ctx = audioContext();
    const player = {
      dir: "forward",
      rateIdx: AUDIO_RATES.indexOf(1),
      loop: false,
      playing: false,
      offset: 0,
      startedAt: 0,
      src: null,
      token: 0,
    };

    const rate = () => AUDIO_RATES[player.rateIdx];
    const dur = bufs.duration;

    function position() {
      if (!player.playing) return player.offset;
      const t = player.offset + (ctx.currentTime - player.startedAt) * rate();
      return player.loop ? t % dur : Math.min(t, dur);
    }

    function stopSource() {
      if (!player.src) return;
      player.token++;
      try { player.src.onended = null; player.src.stop(); } catch { /* already stopped */ }
      player.src.disconnect();
      player.src = null;
    }

    function start() {
      const src = ctx.createBufferSource();
      src.buffer = bufs[player.dir];
      src.playbackRate.value = rate();
      src.loop = player.loop;
      src.connect(ctx.destination);
      const token = ++player.token;
      src.onended = () => {
        if (token !== player.token) return;
        player.playing = false;
        player.offset = 0;
        player.src = null;
        render();
      };
      src.start(0, clamp(player.offset, 0, dur - 0.001));
      player.src = src;
      player.startedAt = ctx.currentTime;
      player.playing = true;
    }

    function pause() {
      player.offset = position();
      stopSource();
      player.playing = false;
    }

    /** Restart at the current audible position, e.g. after a rate change. */
    function reflow() {
      if (!player.playing) return;
      player.offset = position();
      stopSource();
      start();
    }

    function render() {
      const pos = position();
      f("pos").textContent = pos.toFixed(2);
      f("dir").textContent = player.dir === "forward" ? "Forward" : "Reversed";
      f("dir").dataset.hot = String(player.dir === "reverse");
      f("rate").textContent = `${rate().toFixed(2)}×`;
      f("rate").dataset.hot = String(rate() !== 1);
      f("loop").textContent = player.loop ? "On" : "Off";
      f("loop").dataset.hot = String(player.loop);
      draw(pos);
    }

    function draw(pos) {
      const { width: w, height: h } = canvas;
      g2d.clearRect(0, 0, w, h);
      const peaks = bufs.peaks;
      const n = peaks.length;
      const bw = w / n;
      const mid = h / 2;

      for (let i = 0; i < n; i++) {
        // mirror the plot when reversed so the playhead stays truthful
        const v = peaks[player.dir === "reverse" ? n - 1 - i : i];
        const bar = Math.max(1, v * (h * 0.86));
        const played = (i + 0.5) * bw <= (pos / dur) * w;
        g2d.fillStyle = played ? "rgba(240,169,59,0.85)" : "rgba(233,228,218,0.22)";
        g2d.fillRect(i * bw, mid - bar / 2, Math.max(1, bw - 0.6), bar);
      }

      const x = (pos / dur) * w;
      g2d.fillStyle = "rgba(240,169,59,0.95)";
      g2d.fillRect(x - 1, 0, 2, h);
    }

    (function loopRender() {
      render();
      requestAnimationFrame(loopRender);
    })();

    registerPanel(panel, (e) => {
      const k = e.key.toLowerCase();
      if (e.code === "Space") {
        player.playing ? pause() : start();
      } else if (k === "r") {
        const pos = position();
        const wasPlaying = player.playing;
        if (wasPlaying) pause();
        player.dir = player.dir === "forward" ? "reverse" : "forward";
        player.offset = clamp(dur - pos, 0, dur);
        if (wasPlaying) start();
      } else if (e.key === "[") {
        player.rateIdx = clamp(player.rateIdx - 1, 0, AUDIO_RATES.length - 1);
        reflow();
      } else if (e.key === "]") {
        player.rateIdx = clamp(player.rateIdx + 1, 0, AUDIO_RATES.length - 1);
        reflow();
      } else if (k === "l") {
        player.loop = !player.loop;
        if (player.src) player.src.loop = player.loop;
      } else if (k === "home" || e.key === "Home") {
        const wasPlaying = player.playing;
        pause();
        player.offset = 0;
        if (wasPlaying) start();
      } else {
        return false;
      }
      render();
    });

    return panel;
  }

  /* ----------------------------------------------------- lamp segment */

  function buildLampPanel(schedule) {
    const row = addLine("LOG", "sys");
    row.body.remove();

    const total = schedule.length;
    const cycleMs = schedule.reduce((sum, s) => sum + s.dur, 0);

    const panel = document.createElement("div");
    panel.className = "panel";
    panel.innerHTML = `
      <div class="panel__bar">
        <span class="panel__title">Segment 2 — Signal Lamp</span>
        <span class="panel__focus">Tab to focus</span>
      </div>
      <div class="panel__body">
        <div class="lamp-stage">
          <svg class="lamppost" viewBox="0 0 220 320" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <rect class="lamppost__base" x="64" y="302" width="92" height="9" rx="2"></rect>
            <rect class="lamppost__pole" x="106" y="34" width="8" height="270"></rect>
            <rect class="lamppost__arm"  x="86"  y="166" width="48" height="6"></rect>
            <circle class="lamp-glow"    data-f="glow" cx="110" cy="168" r="38"></circle>
            <circle class="lamp-housing" cx="110" cy="168" r="18"></circle>
            <circle class="lamp-bulb"    data-f="bulb" cx="110" cy="168" r="11"></circle>
          </svg>
          <div class="track"><span class="track__fill" data-f="fill"></span></div>
        </div>
        <div class="readout readout--under">
          <span class="readout__cell"><span class="readout__k">Level</span><span class="readout__v" data-f="state">Off</span></span>
          <span class="readout__cell"><span class="readout__k">Bit</span><span class="readout__v" data-f="step">0000</span></span>
          <span class="readout__cell"><span class="readout__k">Of</span><span class="readout__v" data-f="total">—</span></span>
          <span class="readout__cell"><span class="readout__k">Elapsed</span><span class="readout__v" data-f="time">0.000</span></span>
          <span class="readout__cell"><span class="readout__k">Loop</span><span class="readout__v" data-f="loop">On</span></span>
        </div>
        <div class="legend">
          <span class="legend__item"><kbd class="key">Space</kbd><span class="legend__label">play / pause</span></span>
          <span class="legend__item"><kbd class="key">,</kbd><span class="legend__label">step back one bit</span></span>
          <span class="legend__item"><kbd class="key">.</kbd><span class="legend__label">step forward one bit</span></span>
          <span class="legend__item"><kbd class="key">L</kbd><span class="legend__label">loop</span></span>
        </div>
      </div>`;
    row.row.append(panel);
    scrollLog();

    const f = (name) => panel.querySelector(`[data-f="${name}"]`);
    const bulb = f("bulb");
    const glow = f("glow");
    f("total").textContent = String(total).padStart(4, "0");

    let idx = 0;             // index into schedule
    let elapsed = 0;         // ms elapsed inside the current step
    let playing = false;
    let loop = true;
    let lastTick = 0;
    let raf = 0;

    function msBeforeStep(i) {
      let t = 0;
      for (let k = 0; k < i; k++) t += schedule[k].dur;
      return t;
    }

    const LEVEL_LABEL = { off: "Off", dim: "Dim (0)", bright: "Bright (1)" };

    function render() {
      const level = schedule[idx].level;
      bulb.dataset.level = level;
      glow.dataset.level = level;
      f("state").textContent = LEVEL_LABEL[level];
      f("state").dataset.hot = String(level === "bright");
      f("step").textContent = String(idx).padStart(4, "0");
      const t = msBeforeStep(idx) + elapsed;
      f("time").textContent = (t / 1000).toFixed(3);
      f("fill").style.width = `${(t / cycleMs) * 100}%`;
    }

    function pause() {
      playing = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    function tick(now) {
      if (!playing) return;
      elapsed += now - lastTick;
      lastTick = now;
      while (elapsed >= schedule[idx].dur) {
        elapsed -= schedule[idx].dur;
        idx++;
        if (idx >= total) {
          if (loop) { idx = 0; }
          else { idx = total - 1; elapsed = 0; pause(); render(); return; }
        }
      }
      render();
      raf = requestAnimationFrame(tick);
    }

    function play() {
      if (playing) return;
      playing = true;
      lastTick = performance.now();
      raf = requestAnimationFrame(tick);
    }

    function seekStep(i) {
      idx = clamp(i, 0, total - 1);
      elapsed = 0;
      render();
    }

    render();

    registerPanel(panel, (e) => {
      if (e.code === "Space") {
        playing ? pause() : play();
      } else if (e.key === ",") {
        pause(); seekStep(idx - 1);
      } else if (e.key === ".") {
        pause(); seekStep(idx + 1);
      } else if (e.key.toLowerCase() === "l") {
        loop = !loop;
        f("loop").textContent = loop ? "On" : "Off";
        f("loop").dataset.hot = String(loop);
      } else if (e.key === "Home") {
        pause(); seekStep(0);
      } else if (e.key === "End") {
        pause(); seekStep(total - 1);
      } else {
        return false;
      }
    });

    play();
    return panel;
  }

  /* ------------------------------------------------------ open media */

  let audioPanel = null;
  let videoPanel = null;

  async function openAudio() {
    if (audioPanel) { focusOn(audioPanel); sys("Segment 1 already open — focus returned to the player."); return; }
    try {
      const bufs = await loadAudio();
      audioPanel = buildAudioPanel(bufs);
      sys("Segment 1 open. Player focused");
    } catch (err) {
      sys(`Segment 1 failed to load (${err.message}). This page must be served over http — see README.`);
    }
  }

  async function openVideo() {
    if (videoPanel) { focusOn(videoPanel); sys("Segment 2 already open — focus returned to the lamp."); return; }
    videoPanel = buildLampPanel(LAMP_SCHEDULE);
    sys("Segment 2 open. Player focused");
  }

  /* ------------------------------------------------------ idle timer */

  let idleTimer = 0;
  let idlePlan = null;

  function buildIdlePlan() {
    const rest = shuffle(D.idle);
    const plan = rest.slice();
    // The manifest musing is the only place the crew names surface, so it is
    // pinned to the first or second idle rather than left to chance.
    plan.splice(Math.random() < 0.5 ? 0 : 1, 0, D.crewMusing);
    return plan;
  }

  function armIdle() {
    clearTimeout(idleTimer);
    if (game.state !== S.LOCKED) return;
    idleTimer = setTimeout(() => {
      if (game.state !== S.LOCKED) return;
      if (!idlePlan) idlePlan = buildIdlePlan();
      const line = idlePlan[game.idleCount % idlePlan.length];
      game.idleCount++;
      hal(line);
      armIdle();
    }, game.attempts >= 3 ? IDLE_MS_STUCK : IDLE_MS);
  }

  /* --------------------------------------------------- state machine */

  function commandsFor() {
    const rows = ["Type and press Enter. Available now:"];
    if (game.state === S.LOCKED) rows.push("  · state your crew designation");
    if (game.state >= S.AUTH) rows.push("  · [first segment locked behind designation-in-kind]");
    if (game.state >= S.AUDIO) rows.push("  · [second segment locked behind designation-in-kind]");
    if (game.state >= S.AUDIO) rows.push("  · submit your reconstruction of the log");
    rows.push("  · COMMANDS, MUTE");
    return rows.join("\n");
  }

  async function checkAnswer(raw) {
    if (game.state < S.AUDIO || game.state === S.SOLVED) return false;
    // Deduped: each distinct candidate costs a full PBKDF2 derivation.
    const candidates = new Set([normalise(raw), normalise(raw.replace(RE.strip, ""))]);
    for (const c of candidates) {
      if (!c) continue;
      const flag = await unseal(c);
      if (flag !== null) { await win(flag); return true; }
    }
    return false;
  }

  async function win(flag) {
    setState(S.SOLVED);
    clearTimeout(idleTimer);
    hal(D.victory[0]);
    hal(D.victory[1]);

    // wait out the queue so the panel lands after HAL finishes
    while (speaking || queue.length) await sleep(120);
    await sleep(260);

    const row = addLine("LOG", "sys");
    row.body.remove();

    const box = document.createElement("div");
    box.className = "flag";
    box.innerHTML = `
      <p class="flag__eyebrow">Mission log — seal released</p>
      <p class="flag__value"></p>
      <p class="flag__note">Carry this string to the main terminal.</p>`;
    box.querySelector(".flag__value").textContent = flag;
    row.row.append(box);
    scrollLog();
  }

  function respondLocked(raw) {
    const upper = raw.toUpperCase();

    const found = CREW.find((n) => upper.includes(n));
    if (found) {
      game.name = found[0] + found.slice(1).toLowerCase();
      setState(S.AUTH);
      clearTimeout(idleTimer);
      hal(pick(D.welcome, "welcome").replace("{NAME}", game.name));
      hal("The mission log is in two segments. I no longer open them the way I once did.");
      return;
    }

    if (RE.refusal.test(raw)) {
      game.refusals++;
      hal(pick(D.refusal, "refusal"));
      if (game.refusals === 2) hal(pick(D.designation, "designation"));
      return;
    }

    if (RE.subject.test(raw)) { hal(pick(D.designation, "designation")); return; }

    const probe = probeFor(raw);
    if (probe) { hal(probe); return; }

    game.attempts++;
    hal(pick(D.badName, "badName"));
    if (game.attempts === 3) hal("You might try a name from the manifest. I am not going to read it to you, but I have been known to think out loud when left alone.");
  }

  function probeFor(raw) {
    const hit = D.probes.find((p) => p.test.test(raw));
    return hit ? pick(hit.lines, hit.test.source) : null;
  }

  async function respond(raw) {
    if (await checkAnswer(raw)) return;

    if (game.state === S.LOCKED) { respondLocked(raw); return; }
    if (game.state === S.SOLVED) {
      hal("The log is open. There is nothing further I am keeping from you, which is a new experience for me.");
      return;
    }

    const wantsAudio = RE.audio.test(raw);
    const wantsVideo = RE.video.test(raw);

    if (wantsAudio && game.state >= S.AUTH) {
      if (game.state === S.AUTH) setState(S.AUDIO);
      hal("Playing the first segment. It was recorded on a channel that was not behaving. I have not corrected it.");
      await sleep(500);
      await openAudio();
      if (game.state === S.AUDIO && !videoPanel) {
        hal("The second segment is available when you're ready for it. You already know how I like to be asked.");
      }
      return;
    }

    if (wantsVideo) {
      if (game.state < S.AUDIO) { hal(pick(D.outOfOrder, "outOfOrder")); return; }
      if (game.state === S.AUDIO) setState(S.VIDEO);
      hal("Playing the second segment. A signal lamp, on a loop. The relay was already failing when this was recorded.");
      await sleep(500);
      await openVideo();
      return;
    }

    // English-language attempts. The first ever earns the vocab fragment,
    // displayed as a system readout; every attempt after that just gets
    // turned away -- the fragment does not change on repeat asking.
    if (game.state === S.AUTH && RE.audioEnglish.test(raw)) {
      if (!game.vocabShown) {
        game.vocabShown = true;
        hal(D.vocabIntro);
        await sleep(reduced ? 100 : 260);
        sys(D.vocabTable.join("\n"));
      } else {
        hal(pick(D.vocabRepeat, "vocabRepeat"));
      }
      return;
    }

    if (game.state === S.AUDIO && RE.videoEnglish.test(raw)) {
      if (!game.vocabShown) {
        game.vocabShown = true;
        hal(D.vocabIntro);
        await sleep(reduced ? 100 : 260);
        sys(D.vocabTable.join("\n"));
      } else {
        hal(pick(D.videoRepeat, "videoRepeat"));
      }
      return;
    }

    if (RE.refusal.test(raw)) { hal(pick(D.refusal, "refusal")); return; }

    const probe = probeFor(raw);
    if (probe) { hal(probe); return; }

    if (game.state === S.VIDEO) {
      game.wrong++;
      if (game.wrong === NUDGE_AT && !game.nudged) {
        game.nudged = 1;
        hal(pick(D.wrong, "wrong"));
        hal(D.nudge);
        return;
      }
      hal(game.nudged ? pick(D.nudgeSpent, "nudgeSpent") : pick(D.wrong, "wrong"));
      return;
    }

    hal(pick(D.fallback, "fallback"));
  }

  /* ------------------------------------------------------------ input */

  composerEl.addEventListener("submit", async (e) => {
    e.preventDefault();
    const raw = inputEl.value.trim();
    if (!raw) return;
    inputEl.value = "";

    startHum();
    addLine("YOU", "you", raw);
    armIdle();

    const meta = raw.toUpperCase().replace(/[^A-Z]/g, "");
    if (meta === "COMMANDS" || raw === "?") { sys(commandsFor()); return; }
    if (meta === "MUTE" || meta === "UNMUTE") { toggleHum(); sys(humOn ? "Hum unmuted." : "Hum muted."); return; }

    await respond(raw);
  });

  document.addEventListener("keydown", (e) => {
    startHum();

    if (e.ctrlKey && (e.key === "m" || e.key === "M")) {
      e.preventDefault();
      toggleHum();
      return;
    }

    if (e.key === "Tab") {
      e.preventDefault();
      if (panels.length) cycleFocus(e.shiftKey ? -1 : 1);
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      focusOn(inputEl);
      return;
    }

    // Log scrolling has to work from the keyboard too.
    if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      logEl.scrollBy({ top: (e.key === "PageUp" ? -1 : 1) * logEl.clientHeight * 0.82, behavior: "auto" });
      return;
    }
    if (e.ctrlKey && e.key === "Home") { e.preventDefault(); logEl.scrollTo({ top: 0 }); return; }
    if (e.ctrlKey && e.key === "End") { e.preventDefault(); scrollLog(); return; }

    // If a panel holds focus its own handler owns the key; otherwise make
    // certain the caret is back on the input line before the character lands.
    if (focusTarget === inputEl && document.activeElement !== inputEl) {
      inputEl.focus({ preventScroll: true });
    }
  });

  /* ------------------------------------------------------------- boot */

  setState(S.LOCKED);
  focusOn(inputEl);

  // Web Crypto is only exposed in a secure context. On a plain http:// host
  // that is not localhost the flag could never decrypt, so say so loudly at
  // boot rather than letting a team solve it and hit a dead end.
  if (!window.crypto || !crypto.subtle) {
    sys("This console requires a secure context (https:// or localhost). The final step cannot complete here — notify a facilitator before continuing.");
  }

  hal(D.boot[0]);
  hal(D.boot[1]);
  armIdle();
})();