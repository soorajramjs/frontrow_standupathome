// The Front Row Showcase: a short pre-written show (host + acts) that plays line by line on a stage.
// A show is a static JSON file in public/shows/ (current.json is the one on stage), so every visitor
// gets the same show and playing it costs nothing. The only live AI call is the crowdwork moment.

import type {PersonaId} from './personas';

export type Reaction = 'big' | 'mid';

export type ShowLine = {
  /** The line as written. May use {answer} once the crowdwork question has been asked. */
  t?: string;
  /** A punchline: gets a beat before it and a crowd reaction after it. */
  punch?: boolean;
  react?: Reaction;
  /** A deadpan pause line (e.g. "…"); held a little longer. */
  beat?: boolean;
  /** The crowdwork question. The visitor types an answer; the comic's replies follow. */
  ask?: string;
  placeholder?: string;
  /** Where the comic's live reply to the answer goes (AI if available, else `t` as a template). */
  crowd?: boolean;
  /** Where the host's callback to the answer goes (AI if available, else `t` as a template). */
  callback?: boolean;
};

export type Segment = {
  persona: PersonaId;
  /** Shown on the lower-third, e.g. "Your host", "Act 1", "Act 3 · crowdwork". */
  role: string;
  lines: ShowLine[];
};

export type Show = {
  id: string;
  title: string;
  theme: string;
  /** Free text shown on the ticket, e.g. "6 minutes". */
  runtime?: string;
  /** Free text, e.g. "Week of 7 Dec". */
  edition?: string;
  segments: Segment[];
};

/** Tidy what the visitor typed into something a comic can say back: "I'm a brand manager." -> "brand manager". */
export function cleanAnswer(raw: string): string {
  const a = raw
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(i am|i'm|im|i work as|i work in|i do)\s+/i, '')
    .replace(/^(an?|the)\s+/i, '')
    .replace(/[.!?]+$/, '')
    .slice(0, 40)
    .trim();
  return a ? a.toLowerCase() : '';
}

export const fill = (t: string, answer: string) => t.replaceAll('{answer}', answer);

export function isShow(x: unknown): x is Show {
  const s = x as Show;
  return !!s && typeof s.title === 'string' && Array.isArray(s.segments) && s.segments.every((g) => Array.isArray(g.lines));
}
