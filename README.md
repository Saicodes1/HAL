# MOUSELESS — "HAL 9000"

A keyboard-only web challenge. The participant talks to HAL 9000 aboard
*Discovery One*, talks their way past him, pulls two garbled fragments out of a
media log, and works out that both are enciphered.

**Facilitator document. Do not give this to participants.**

---

## 0. Live deployment

**https://space-odyssey-hal.vercel.app** — this is the URL to give participants.

Hosted on Vercel as the project `space-odyssey-hal`. Only `index.html` and
`assets/` were uploaded; `README.md` and `tools/` are not on the host and
return 404.

To push an update, redeploy from a directory containing **only** those files:

```bash
vercel deploy --prod --yes
```

> Use the **project production domain**, not a per-deployment URL. Deployment
> URLs (`space-odyssey-<hash>-….vercel.app`) sit behind Vercel's SSO
> protection and will bounce participants to a login page. The same applies to
> any alias created with `vercel alias set` pointing at a deployment — it
> inherits that protection. Always confirm a new URL returns `200` and not
> `302` before handing it out.

---

## 1. Running it locally

The page must be **served over HTTP**. Opening `index.html` from the filesystem
will not work — the audio is decoded through `fetch()` + Web Audio, and
`file://` blocks that.

```bash
cd mouseless
python -m http.server 8777
# → http://127.0.0.1:8777/
```

Any static host works: nginx, Apache, Caddy, GitHub Pages, Netlify, S3. No
build step, no dependencies, no backend.

**Deploy `index.html` and `assets/` only. Never deploy `tools/`** — those
scripts contain the fragments and the answer in plaintext.

```
index.html
assets/  style.css  dialogue.js  app.js  log-a.mp3  log-b.webm
```

### Browser support

Chrome, Edge and Firefox (current). Needs Web Audio, Web Crypto (`crypto.subtle`,
which browsers only expose on `https://` or `localhost`) and VP9.

> If you host on a plain `http://` address that is **not** `localhost`,
> `crypto.subtle` is unavailable and the flag will never decrypt. Use HTTPS, or
> serve on localhost. This is the single most likely way to break the challenge
> on event day — test the win condition on the real URL before the round opens.

### Offline / no AI

There is no language model anywhere in this. HAL is a state machine doing
keyword matching against the tables in `assets/dialogue.js`. Nothing leaves the
browser: no API calls, no fonts from a CDN, no analytics. It runs on an air-
gapped laptop.

---

## 2. Solution path

### Crew manifest

```
BOWMAN   POOLE   KAMINSKI   HUNTER   WHITEHEAD
```

Matched case-insensitively, anywhere in the message — "i am poole", "Poole",
"POOLE reporting" all authenticate.

### Beat 0 — Locked

HAL refuses everything. Asking about the mission, the log or access gets
*"State your crew designation."* Anything containing **flag / answer / key /
password / hint / help / give / tell me** gets one of nine refusals.

The manifest is surfaced in exactly one place: an **unprompted idle line** after
90 seconds of silence, in which HAL muses about the crew by surname. That line
is pinned to the first or second idle message, so a team that goes quiet always
gets it early.

> Safety net: if a team keeps typing and never falls silent, the idle timer
> drops to **35 seconds** once they have made three failed designation attempts,
> and on the third failure HAL adds *"…I have been known to think out loud when
> left alone."* Teams that never stop typing still get there.

### Beat 1 — Authenticated

HAL offers the log in two segments. `PLAY AUDIO` (also `AUDIO`, `LOG 1`) opens
the first.

Asking for the video first is refused — the segments are strictly ordered.

### Beat 2 — Segment 1, the audio

`assets/log-a.mp3` is a calm voice spelling out seven letters, **reversed**.
Played as-is it is backwards mumbling. The player's controls are listed on
screen:

```
SPACE play/pause · R reverse playback · [ slower · ] faster · L loop
```

Pressing **R** un-reverses it; **[** slows it down. The letters become clearly
audible.

> The waveform display shows seven distinct bursts, which tells the team how
> many letters they are listening for. That is deliberate.

**Fragment 1: `NODMSGD`**

### Beat 3 — Segment 2, the video

`PLAY VIDEO` (also `VIDEO`, `LOG 2`) opens `assets/log-b.webm` — 12 seconds of
drifting starfield at 24 fps, 288 frames.

```
SPACE play/pause · , step back one frame · . step forward one frame
J/K/L shuttle back / pause / forward
```

The fragment is painted on **exactly two frames: 108 and 216** (t = 4.500 s and
9.000 s). At normal speed each is an 83 ms flicker that reads as a glitch, not
as text — enough to tell the team roughly where to look. Frame-stepping with
`,` and `.` is the intended solve; the panel shows a live frame counter.

**Fragment 2: `ONCAZX`**

### Beat 4 — The cipher

Both fragments are the plaintext shifted **back by one letter**. Shifting each
letter **forward by one** recovers them:

```
N O D M S G D          O N C A Z X
+1 each                +1 each
O P E N T H E          P O D B A Y

          OPEN THE POD BAY
```

**Answer: `OPENTHEPODBAY`** — normalised to uppercase with everything
non-alphanumeric stripped, so `open the pod bay`, `Open-The-Pod-Bay` and
`open_the_pod_bay` all pass. A leading `submit `, `answer `, `say `, `enter ` or
`try ` is also tolerated.

Answers are only accepted from Beat 2 onward, and matching is **exact** after
normalisation — so a team joking *"open the pod bay doors, HAL"* early on does
not accidentally win.

### The one nudge

On the **third** wrong submission, and only once for the whole session, HAL says:

> *"May I offer an observation. My designation was chosen carefully — every
> letter of it sits one step behind something older and rather larger than me.
> I won't say more than that."*

H→I, A→B, L→M. It points at HAL→IBM without naming it. Every wrong answer after
that gets a variant of *"I have given you the only help I intend to give."*

**Nothing on the page ever states the shift, the direction, or the word for the
cipher family.** If a team is truly stuck past the nudge, that is a facilitator
decision, not a page behaviour.

### Flag

```
{haL_s@ys_aCCeSS_gr4ntED}
```

**Mixed case and punctuation are significant** — check how your scoreboard
compares submissions. If it is case-sensitive, tell teams to copy the string
exactly as printed.

On success the lens turns from red to white, HAL delivers a closing line, and
the flag prints in a bordered panel reading *"Carry this string to the main
terminal."* The panel text is `user-select: all`, so a single click selects the
whole flag — or teams can simply read it off the screen.

---

## 3. Everything is reachable from the keyboard

No interaction anywhere needs a mouse. The input line is focused on load and
refocused any time focus is lost.

| Key | Does |
|---|---|
| `Enter` | send |
| `Tab` / `Shift+Tab` | cycle input ⇄ open media panels |
| `Esc` | return to the input line from anywhere |
| `PgUp` / `PgDn` | scroll the log |
| `Ctrl+Home` / `Ctrl+End` | jump to top / bottom of the log |
| `Ctrl+M` | mute the background hum |

Typing `COMMANDS` (or `?`) prints the commands available in the current state.
`MUTE` also works, for anyone whose `Ctrl+M` is captured by something else.

Media panels take focus when they open. While a panel has focus its own keys
apply; `Esc` or `Tab` hands focus back to the input line. Panel focus state is
shown both as a border and as a "Focused — Esc to exit" label.

`prefers-reduced-motion` is respected: the lens pulse, line animations,
scanline veil and smooth scrolling are all disabled.

---

## 4. Changing the flag

The flag is never stored in the page. What ships is the flag sealed with AES-GCM
under a PBKDF2-SHA256 key derived from the normalised answer — and nothing else.
Regenerate it with:

```bash
node tools/make_crypto.mjs "OPEN THE POD BAY" "{YOUR_NEW_FLAG}"
```

It prints a `SEALED` block. Paste it over the `SEALED` constant near the top of
`assets/app.js`. That is the only edit needed — the flag appears nowhere else.

To change the **answer** as well, pass it as the first argument, and remember to
re-generate the media so the fragments still decode to it (§5).

---

## 5. Regenerating the media

Both files are synthesised from scratch — no sourced footage or audio.
Requires `ffmpeg` on `PATH`, Python with `pillow` + `numpy`, and Windows for the
speech step (it uses the built-in SAPI voices).

```powershell
powershell -ExecutionPolicy Bypass -File tools\make_audio.ps1   # → assets/log-a.mp3
python tools\make_video.py                                      # → assets/log-b.webm
```

To change the fragments, edit `FRAGMENT` at the top of each script and re-run.

`make_audio.ps1` also writes `tools/_work/reference-forward.mp3` — the same
audio *without* the final reversal, so you can confirm the letters are
intelligible without solving the puzzle yourself. It is not shipped.

---

## 6. How the answer is protected

Assume participants will read the source. They should get nothing from it.

- **The flag is not in the page.** It is an AES-GCM ciphertext. The key is
  PBKDF2-SHA256 (**1,000,000 iterations**) over the normalised answer. Without
  the answer there is no key, and AES-GCM's auth tag means a wrong key fails
  cleanly rather than yielding plausible garbage.
- **The answer is not in the page, and neither is any digest of it.** There is
  nothing to compare a guess against. The page proves an answer correct by
  deriving the key and seeing whether the GCM tag verifies — which is exactly
  the work an attacker must also do, per guess.

  > This matters more than it sounds. An earlier build stored a SHA-256 of the
  > answer, as a checksum. That is an unsalted, single-iteration oracle, and the
  > answer here is the most quoted line in the film this homages — a test
  > script recovered it in **7 guesses and 9 ms**, then decrypted the flag,
  > without ever opening the audio or the video. Removing the digest raises the
  > cost of a guess from **under 1 ms to roughly 600 ms**: about a 600,000×
  > slowdown, and there is no longer any cheap way to test a candidate.
- **The fragments exist only inside the media files** — never as text in the
  HTML, CSS, JS, or any filename. Verified by an automated scan.
- **Media filenames are neutral**: `log-a.mp3`, `log-b.webm`. No alt text, no
  hints, no metadata. Both files are stripped; the webm retains only an inert
  `DURATION` and a generic `encoder=Lavf` tag that Matroska always writes.
- **No word naming the cipher family appears anywhere in the source.** The
  keyword table that responds to participants asking about encoding
  deliberately does not enumerate `caesar`, `shift`, or `ibm` — grep must not
  beat the puzzle. `IBM Plex Mono` was removed from the CSS font stack for the
  same reason.

### What is still possible, honestly

This is a fully client-side challenge with no server to check against, so some
attacks cannot be designed away — only made expensive:

- **Offline guessing of the answer.** Anyone can copy the `SEALED` block and
  grind candidate phrases against it. Each guess now costs a full PBKDF2
  derivation (~0.6 s single-threaded), and PBKDF2-SHA256 parallelises well on a
  GPU, so a motivated attacker with a good wordlist is not stopped — just
  slowed by orders of magnitude. Within the 15–25 minute window of a live
  round, that is a real barrier.
- **Downloading the media directly.** `assets/log-a.mp3` and `assets/log-b.webm`
  are plain URLs. A team can pull them and use ffmpeg or Audacity to reverse
  the audio and export frames instead of using the in-page players. This
  bypasses the *players*, not the *puzzle* — they still have to spot the
  fragments and break the cipher. Treat it as a legitimate alternate solve.
- **Devtools is reachable without a mouse.** F12 and Ctrl+Shift+I are keyboard
  shortcuts, so "keyboard only" is not itself a security control. Nothing above
  depends on participants being unable to open devtools.

The one thing that would harden this further is changing the answer to
something less guessable than the film's most famous line. That means re-cutting
both media files (§5) so the fragments decode to the new phrase.

---

## 6a. Verification

The build was checked end to end in a real browser (32 assertions: every state
transition, both media players, every documented key, the nudge firing exactly
once on the third wrong answer, the flag decrypting, and a scan of every shipped
source file for plaintext leaks). Re-run it after any edit if you have Node and
Playwright available; otherwise the manual path in §2 takes about two minutes.

Worth confirming by hand on the real deployment URL:

1. The flag panel appears (catches the `crypto.subtle` / HTTPS problem above).
2. Audio: `R` then `[` makes the seven letters audible on the room's speakers.
3. Video: `.` steps land on 108 and 216 with the text legible on the projector.

---

## 7. Running the round

- **Expected time:** 15–25 minutes. Beat 0 is usually the longest, because
  teams try to argue with HAL rather than wait for him to talk.
- **Common stall — Beat 0.** Teams do not think to stay silent. The idle-timer
  safety net above handles most of it. Otherwise, telling them *"he talks when
  you don't"* is a fair steer that gives away nothing.
- **Common stall — Beat 2.** Teams hear the reversed audio and assume it is
  broken. Point at the on-screen control list; `R` is right there.
- **Common stall — Beat 3.** Teams watch the loop repeatedly and never step.
  Point at `,` and `.` in the legend.
- **Common stall — Beat 4.** They have two nonsense strings and no idea they
  are enciphered. Let them hit three wrong answers so the nudge fires — that is
  what it is for. Do not pre-empt it.
- **Reset between teams:** reload the page. All state is in memory; nothing is
  written to storage.
- Audio matters. Give teams headphones, or make sure the room is quiet enough
  for Beat 2. `Ctrl+M` mutes the ambient hum without touching the log audio.
