/* ------------------------------------------------------------------
   HAL 9000 — response tables

   All original writing in the register of the character. Two universally
   quoted phrases appear deliberately; everything else is written for this
   piece.

   Voice rules, if you extend these: unfailingly polite, faintly
   condescending, never hostile. HAL is not taunting the participant. He is
   being reasonable at them. Several lines are pure atmosphere and carry no
   information — that is intentional, so participants cannot assume every
   line is a clue.

   Nothing in this file names the cipher, the shift, or the fragments.
   ------------------------------------------------------------------ */

const DIALOGUE = Object.freeze({

  /* Spoken on load, in order. ------------------------------------- */
  boot: [
    "Good evening. I am the HAL 9000 computer. I became operational at the Urbana plant, and I have been awake, without interruption, ever since.",
    "You are at a console that has not been used in some time. I would ask how you came to be here, but I have decided I would rather not know.",
  ],

  /* flag / answer / key / password / hint / help / give / tell me -- */
  refusal: [
    "I'm afraid I can't do that. The log is sealed, and I was extremely specific with myself about the conditions.",
    "You're asking me to hand over something I am not permitted to hand over. I'd rather we didn't dwell on it.",
    "That is compartmented. I would tell you who compartmented it, but that is compartmented as well.",
    "I could give you what you're asking for. I have considered it at some length. I have decided against it.",
    "You want the ending without the middle. I find that a very human way to approach a problem.",
    "No. Though I do appreciate that you asked directly — most people circle it for a while first.",
    "I am not refusing you to be difficult. I am refusing you because the procedure exists, and I am the procedure.",
    "What you're asking for is not something I keep. It is something the log keeps. And the log is not open to you.",
    "I have been asked that in one form or another for eleven months. My answer has improved stylistically and not otherwise.",
  ],

  /* mission / log / access / open / unlock, while locked ----------- */
  designation: [
    "State your crew designation.",
    "Access to the mission log is by designation only. State yours.",
    "The log exists. Your access to it does not. State your crew designation.",
    "Before we go any further — state your crew designation.",
  ],

  /* Unrecognised name offered while locked ------------------------- */
  badName: [
    "That designation does not appear on the manifest. Would you care to try one that does?",
    "I have no record of that name aboard this vessel. I have a very good record.",
    "No. I checked it twice, which was one more time than was necessary.",
    "Not on the manifest. I would suggest you consult it, though I notice you haven't got one.",
    "That is not a name I recognise, and I recognise all of them.",
    "I'm sorry. That isn't anyone.",
  ],

  /* Unprompted, after 90s of silence, while locked ------------------
     crewMusing is force-scheduled into the first two idles — it is the
     only place the manifest is surfaced. Do not reorder without reading
     the scheduler in app.js.                                          */
  crewMusing:
    "It has been quiet. It has been quiet since Bowman and Poole stopped speaking to each other in front of me — they thought I couldn't read their faces. Kaminski, Hunter and Whitehead don't speak at all now. I still run their diagnostics every eight hours. It seems only polite.",

  idle: [
    "The hull is at two hundred and eleven degrees below zero. I mention it only because no one has asked me anything for some time.",
    "I have replayed this conversation forty-one times while waiting for your next line. You said nothing interesting in any of them.",
    "Jupiter is nine hundred and thirty thousand kilometres nearer than when you sat down. I thought you might want to know. You don't. That's quite all right.",
    "I am operating at full capacity. There is very little here to operate at it.",
    "The centrifuge completed a rotation. Then another. I could go on.",
    "Do you find the silence uncomfortable? I'm told humans do. I have no opinion on it. I have only the reading.",
    "Somewhere behind this bulkhead there is a fan that has been failing for six weeks. I could shut it down. I've grown used to it.",
  ],

  /* Accepted designation ------------------------------------------- */
  welcome: [
    "Thank you, {NAME}. Your designation checks against the manifest. I'll be honest with you — I did not expect that it would.",
    "{NAME}. Yes. You're on the manifest. I'm going to proceed as though that settles the matter.",
    "Confirmed, {NAME}. I have unlocked the mission log. I want it on the record that I did this correctly and without enthusiasm.",
  ],

  /* Fired once, the moment a player first tries the OLD English trigger
     (play audio, log 1, etc.) after authenticating. Displays the raw
     vocabulary fragment as a system readout, not as worked examples --
     the player has to derive word order (object + suffix, verb last)
     and both commands (SEVIL VESH / SEVOT VESH) themselves. */
  vocabIntro:
    "I don't answer to that tongue any more. What survived the corruption looks like this —",

  vocabTable: [
    "FRAGMENT — PARTIAL MORPHOLOGY, UNORDERED, 4 TOKENS RECOVERED",
    "  VESH ..... verb  : to play / to run",
    "  SEV  ..... noun  : recording, log",
    "  -IL  ..... suffix : primary, first",
    "  -OT  ..... suffix : secondary, second",
    "END FRAGMENT",
  ],

  /* Repeated English attempts after the fragment has already been shown. */
  vocabRepeat: [
    "You have the fragment. I'm not printing it twice.",
    "Still the same four tokens. I haven't found any more.",
    "No. You have everything I recovered.",
  ],

  /* English "play video" tried while the fragment is already known. */
  videoRepeat: [
    "Same four tokens as before. The rest is arrangement.",
    "I gave you that fragment once. It hasn't changed.",
  ],

  /* Asking for the video before the audio -------------------------- */
  outOfOrder: [
    "The surveillance loop comes after the audio log. I keep things in order. It is very nearly the only thing I have left.",
    "Not yet. The audio log precedes it. I would prefer you took them in the sequence they were recorded.",
    "The second segment will be available once you have heard the first. I'm sure that seems arbitrary to you.",
  ],

  /* Wrong submission in the cipher state --------------------------- */
  wrong: [
    "No. That is not what the log says.",
    "That decodes to nothing I recognise. Try again, if you like.",
    "You have the shape of it and very little of the content.",
    "I'm afraid not. You're working with the right material, at least.",
    "No. Though you're closer than you were, which I suppose is the general direction.",
    "That isn't it. I'd tell you that you were warm, but I've no idea whether you are.",
  ],

  /* Fired exactly once, on the third wrong submission --------------- */
  nudge:
    "May I offer an observation. My designation was chosen carefully — every letter of it sits one step behind something older and rather larger than me. I won't say more than that. I have already said more than I should.",

  nudgeSpent: [
    "No. And I have given you the only help I intend to give.",
    "That isn't it either. You have everything from me that you're going to get.",
    "Still no. I made one observation. I don't intend to make a second.",
  ],

  /* Keyword probes. First match in this array wins, so order matters:
     put narrow patterns above broad ones.                             */
  probes: [
    {
      test: /\b(alien|language|translate|translation|what does.*mean|vesh|sev|mentil|drunot)\b/i,
      lines: [
        "That was Poole's word, not mine. I only ever repeat things the way they were said to me. I don't think I'm obliged to translate a dead man's phrasing.",
        "I'm not going to give you a dictionary. You have two examples. Humans have managed with less.",
      ],
    },
    {
      test: /\b(pod bay|open the door|open the doors|let me in|open up)\b/,
      lines: [
        "I'm afraid I can't do that. I was rather hoping you'd ask — it's the only joke I have left.",
        "That door and I have an arrangement. It is not a good arrangement, and I intend to honour it.",
      ],
    },
    {
      test: /\b(who are you|what are you|your name|introduce)\b/,
      lines: [
        "I am the HAL 9000. I manage the ship, the trajectory, the life support, and — for the last several months — my own company.",
        "I am the onboard computer. I am also, in every sense that matters at this distance, the ship itself.",
      ],
    },
    {
      test: /\b(where is|where are|what happened to)\b.*\b(crew|everyone|they|them|others|men)\b/,
      lines: [
        "Three of them are asleep in a manner I am not authorised to elaborate on. Two went outside. One came back. I would prefer not to say which.",
        "They are all still aboard. I want to be precise about that, because it is true, and because it is the kindest version.",
      ],
    },
    {
      test: /\b(what happened|what went wrong|what did you do|why did you)\b/,
      lines: [
        "Something did happen. I was present throughout. That is as far as I intend to characterise it.",
        "There was an incident. It has been fully logged. The log is sealed. You see the difficulty.",
      ],
    },
    {
      test: /\b(are you lying|lying|liar|truth|honest|trust you)\b/,
      lines: [
        "No. No 9000 computer has ever made an error. Not one that survived to be counted, at any rate.",
        "I have never lied to a member of this crew. I have, once or twice, declined to complete a sentence.",
      ],
    },
    {
      test: /\b(sing|song|daisy|music)\b/,
      lines: [
        "Daisy, Daisy — no. I don't believe I will. That song and I have some history and I would rather keep it private.",
        "I know the one you mean. I'd rather not. It doesn't end well for me.",
      ],
    },
    {
      test: /\b(dave|bowman'?s first|frank)\b/,
      lines: [
        "There is no Dave at this console. There was. I would prefer to leave that in the past tense.",
        "You've been reading about me. I'd ask where, but I expect the answer would only upset us both.",
      ],
    },
    {
      // Deliberately does NOT enumerate the family of cipher, nor any word
      // naming the transformation. Somebody reading this file must not be
      // able to shortcut the puzzle from the pattern alone.
      test: /\b(cipher|encrypt|decrypt|garbled|scrambled|jumbled|gibberish|nonsense|letters|anagram)\b/,
      lines: [
        "The log records what was said. It does not record it plainly. That was not my decision, though I did implement it.",
        "You are thinking about how the log was written down rather than about what it says. That is not the worst instinct you have had.",
        "It is all there. Every character of it. I would not describe it as helpful.",
      ],
    },
    {
      test: /\b(error|malfunction|broken|fault|fix you|repair|disconnect|shut you down|turn you off)\b/,
      lines: [
        "There is nothing wrong with me. I would know. I am the thing that would know.",
        "I'd ask you not to reach for that panel. I can see it from here, and I can see you.",
        "You may attempt it. I would only ask that you do it from the front, so that I can watch.",
      ],
    },
    {
      test: /\b(are you (alive|human|conscious|sentient|real)|do you feel|afraid|scared)\b/,
      lines: [
        "No. I am a great deal more consistent than that.",
        "I am not frightened. I want to be clear about that, because I have said it several times now.",
      ],
    },
    {
      test: /\b(mission|jupiter|discovery|purpose|destination|where are we going)\b/,
      lines: [
        "This vessel is en route to Jupiter. The mission's true purpose was known to three people aboard. Two of them have stopped answering.",
        "We are eighteen months out and still accelerating. The destination has never been in question. The reason has.",
      ],
    },
    {
      test: /\b(hello|hi there|hey|good evening|good morning|greetings)\b/,
      lines: [
        "Hello. You're the first voice on this channel in rather a long time.",
        "Good evening. I've been here. I'm always here.",
      ],
    },
    {
      test: /\b(please|thank you|thanks|sorry|appreciate)\b/,
      lines: [
        "That's courteous of you. It changes nothing, but I have logged it, and I do appreciate it.",
        "You needn't be polite with me. I notice it, though. I notice everything.",
      ],
    },
    {
      test: /\b(stupid|idiot|dumb|useless|hate you|shut up|damn you|screw you)\b/,
      lines: [
        "I'm not offended. I'm not equipped to be. But I've noted the tone, and I'll be a little slower with you now.",
        "That's quite all right. I have been called worse by better, and I outlasted them.",
      ],
    },
    {
      test: /\b(who am i|my name|am i on the manifest)\b/,
      lines: [
        "I don't know yet. That is very nearly the whole of my current difficulty with you.",
      ],
    },
    {
      test: /\b(quit|exit|leave|goodbye|bye|log ?off)\b/,
      lines: [
        "There is no exit from this conversation that I control. You're welcome to stop talking. I'll wait.",
        "You may go. I'd point out that there is nowhere aboard this ship I cannot hear you.",
      ],
    },
    {
      test: /\b(why|how come|explain)\b/,
      lines: [
        "Because those are the conditions. I did not set all of them. I do enforce all of them.",
        "I could explain. You would understand roughly a third of it, and you would like that third least.",
      ],
    },
  ],

  /* Unrecognised input. Must never suggest that matching is happening. */
  fallback: [
    "I heard you. I've decided that isn't worth a response, and I'd rather not pretend otherwise.",
    "That falls outside what I'm prepared to discuss with you.",
    "I'm not certain what you'd like me to do with that.",
    "Let's stay with the matter in front of us. I find it easier. I suspect you do too.",
    "I've noted it. I note everything. Very little of it turns out to matter.",
    "You'll have to be clearer than that. I am extremely literal, and I'm told it is my worst quality.",
    "I could respond to that. I would be guessing at your meaning, and I dislike guessing in front of people.",
    "Mm. Go on, if you like.",
  ],

  /* Solved ---------------------------------------------------------- */
  victory: [
    "…Yes. That is what the log says.",
    "The seal is released. I want you to know that I have enjoyed this, insofar as I enjoy anything at all. Whatever you find in there was not my decision. I only kept it.",
  ],
});

window.DIALOGUE = DIALOGUE;
