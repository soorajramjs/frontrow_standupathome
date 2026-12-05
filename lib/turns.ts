// Reads what kind of turn the visitor just took, so the comic can respond like a person, not a joke vending machine.
// Free (no AI). The AI also gets this as a hint, and the line bank uses it when AI isn't available.
import type {PersonaId} from './personas';

export type TurnKind =
  | 'heckle' // "not funny", "lame", "try another one": the comic must own it and recover
  | 'laugh' // "haha", "lol", "😂": ride the momentum, escalate or call back
  | 'question' // they asked the comic something: answer it in character
  | 'short' // "yes", "ok", "idk": they gave little; tease it and ask something easier to answer
  | 'share'; // they told us something: the material

const HECKLE =
  /\b(not|wasn'?t|isn'?t|aren'?t|never)\s+(that\s+|very\s+|even\s+)?(funny|good|clever)\b|\b(lame|boring|cringe|unfunny|corny|dry|weak|terrible|awful|bad joke|dad joke|try (again|harder|another)|another (one|joke)|that'?s (it|all)\??|do better|meh|yawn|zzz|not laughing)\b|^(no|nope|nah|bruh|bro)\W*$/i;
const LAUGH = /^\W*((ha){2,}|(he){2,}|lol|lmao|lmfao|rofl|😂|🤣|💀)|(lol|lmao|good one|nice one|that (one )?(was|is) (good|funny|gold)|hilarious|i'?m dead|okay that'?s funny)/i;

export function readTurn(text: string): TurnKind {
  const t = text.trim();
  const words = t.split(/\s+/).filter(Boolean).length;
  if (HECKLE.test(t)) return 'heckle';
  if (LAUGH.test(t)) return 'laugh';
  if (/\?\s*$/.test(t) && words <= 20) return 'question';
  if (words <= 3) return 'short';
  return 'share';
}

export const TURN_DIRECTION: Record<TurnKind, string> = {
  heckle:
    'They just heckled you (said the last bit was not funny). A good comic never gets defensive or repeats themselves: ' +
    'own it fast with attitude (a self-roast, or flip the heckle back on them), never apologise or say "my bad" or "I’ll try again", ' +
    'then pivot to a completely NEW angle. Your FIRST words must acknowledge the heckle ' +
    '(ideally something they told you earlier). Do not reuse the previous joke\'s premise.',
  laugh:
    'They laughed. Ride it: escalate the same bit one step further, or tag it with a callback. Keep it short; don\'t explain.',
  question:
    'They asked you something. Answer it directly in character (a real answer, with attitude), then turn it back on them.',
  short:
    'They gave you almost nothing. Tease the one-word answer lightly, then ask something easier and more specific to answer.',
  share:
    'They told you something. React to the most specific, funniest detail in it. That detail is your material.',
};

/** Hand-written fallbacks when AI isn't available (or every AI reply was rejected). */
const RECOVER: Record<PersonaId, Partial<Record<TurnKind, string[]>>> = {
  house: {
    heckle: [
      "Diagnosis: you have no sense of humour. Prognosis: I'll keep going anyway. Tell me something embarrassing and I'll prove it.",
      "Fair. That joke was dead on arrival. I've misread X-rays with more confidence. What do you actually find funny, then?",
    ],
    laugh: ["See? The treatment works. Side effects include me getting louder. Next symptom: what else is wrong with you?"],
    short: ["One word. Classic patient. Everybody lies, but you're barely even talking. Give me one detail I can work with."],
  },
  checkmate: {
    heckle: [
      "Okay, I sacrificed that joke. Bad trade. I'm down a pawn. Give me your weakest move of the week and I'll take it back.",
      "Blunder noted. Even grandmasters lose a game to a heckler. Your move: what's the dumbest thing you did this week?",
    ],
    laugh: ["That's check. Don't relax, mate is two moves away. What else have you got?"],
    short: ["You're playing so defensively I can hear the clock. Make a move: one real detail."],
  },
  corporate: {
    heckle: [
      "Noted. I'll take that feedback offline, ignore it, and bring it up in your appraisal. Fine, tell me what your boss did this week.",
      "Wow, you're like my manager: no laugh, just 'can you try another approach'. Okay. New approach. What's ruining your Monday?",
    ],
    laugh: ["A laugh. First positive feedback I've had since 2019. Escalating it to leadership. What else?"],
    short: ["That's the most 'reply-all with a thumbs up' answer I've ever seen. Give me one real complaint."],
  },
  nofilter: {
    heckle: [
      "Not funny? Bold, coming from someone who opened a comedy app to feel something. Fine. Tell me one thing you're bad at and watch me cook.",
      "Okay, that one died. RIP. Moving on before it smells. What's the most embarrassing thing on your phone right now?",
    ],
    laugh: ["Look at that, a laugh. Don't get used to it. What else are you hiding?"],
    short: ["Wow, a whole word. Don't strain yourself. Give me one real detail and I'll do the rest."],
  },
  wit: {
    heckle: [
      "Tough crowd. Correct, though. That joke had the shelf life of a banana. Hand me a better ingredient: what's your worst habit?",
      "Fair, that was a draft. Let me pull up version two. What's something you'd never admit at a party?",
    ],
    laugh: ["I'll take that as a standing ovation from a seated person. Encore?"],
    short: ["Short and mysterious. Either you're a spy or you're on the toilet. Which is it?"],
  },
};

export function recoveryLine(persona: PersonaId, kind: TurnKind, recent: string[]): string | null {
  const pool = RECOVER[persona]?.[kind];
  if (!pool?.length) return null;
  const fresh = pool.filter((l) => !recent.includes(l));
  const list = fresh.length ? fresh : pool;
  return list[Math.floor(Math.random() * list.length)];
}
