import {getPersona, type Persona} from '@/lib/personas';
import {getTopic} from '@/lib/topics';
import {AI_REPLIES_PER_VISITOR_PER_DAY, APP_NAME} from '@/lib/config';
import {HELPLINE_REPLY, composeLibraryReply, contentWords, examplesFor, isDistress} from '@/lib/match';
import {search} from '@/lib/retrieve';
import {decodeVector, semanticPick, semanticSearch} from '@/lib/semantic';
import {BEAT_INSTRUCTION, decideBeat, type Beat} from '@/lib/beats';
import {readTurn, recoveryLine, TURN_DIRECTION, type TurnKind} from '@/lib/turns';
import {anyAvailable, chat} from '@/lib/providers';

// Where a reply comes from, in order:
//   1. safety: real distress gets a helpline, never a joke
//   2. the WRITERS' ROOM (one structured AI call via the Inference Switchboard): the comic reads the turn
//      (heckle? laugh? answer? question?), notes new facts for callbacks, sketches three angles, then writes the line
//   3. a plain AI call, if the structured one fails
//   4. hand-written recovery lines for heckles, laughs and one-word answers
//   5. the line bank, picked by MEANING (the browser embeds the message; lib/semantic.ts)
//   6. hand-written lines picked by words, the last resort

type Msg = {role: 'user' | 'assistant'; content: string};

// Per-visitor guard rail, in memory.
const perVisitor = {day: '', used: new Map<string, number>()};

export async function POST(request: Request) {
  let body: {
    persona?: string;
    messages?: Msg[];
    facts?: string[];
    beats?: Beat[];
    topic?: string;
    vec?: string; // the user's message as a vector, from the browser (base64 int8)
    seen?: string[]; // ids of lines this visitor has already been shown (any visit)
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({error: 'bad request'}, {status: 400});
  }

  const persona = getPersona(body.persona ?? '');
  const messages = (body.messages ?? [])
    .filter((m) => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string')
    .slice(-14)
    .map((m) => ({role: m.role, content: m.content.slice(0, 600)}));
  const last = messages.at(-1);
  if (!persona || !last || last.role !== 'user') {
    return Response.json({error: 'bad request'}, {status: 400});
  }
  const text = last.content;
  const facts = (body.facts ?? []).filter((f) => typeof f === 'string').slice(-8).map((f) => f.slice(0, 80));
  const recent = messages.filter((m) => m.role === 'assistant').map((m) => m.content);
  const turn = messages.filter((m) => m.role === 'user').length;
  const beats = (body.beats ?? []).filter((b): b is Beat => b === 'probe' || b === 'riff' || b === 'land').slice(-8);
  const kind = readTurn(text);
  // A heckle or a question always gets a real answer now, never a warm-up question.
  const beat: Beat = kind === 'heckle' || kind === 'question' ? 'land' : decideBeat(text, turn, beats, facts.length);
  const vec = typeof body.vec === 'string' ? decodeVector(body.vec) : null;
  const seen = new Set((body.seen ?? []).filter((s) => typeof s === 'string').slice(-400));

  if (isDistress(text)) {
    return Response.json({reply: HELPLINE_REPLY, source: 'safety'});
  }

  // 2–3. AI
  const d = new Date().toISOString().slice(0, 10);
  if (perVisitor.day !== d) {
    perVisitor.day = d;
    perVisitor.used.clear();
  }
  const visitor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const used = perVisitor.used.get(visitor) ?? 0;
  if (used < AI_REPLIES_PER_VISITOR_PER_DAY && anyAvailable()) {
    perVisitor.used.set(visitor, used + 1);
    const topic = getTopic(body.topic ?? '')?.label;
    const room = await writersRoom(persona, messages, text, facts, beat, kind, vec, recent, topic);
    if (room) return Response.json({reply: ownHeckle(persona, kind, room.text), facts: room.facts, source: 'ai', via: room.provider, beat, kind});
    const ai = await askAI(persona, messages, text, facts, beat, kind, vec, recent, topic);
    if (ai) return Response.json({reply: ownHeckle(persona, kind, ai.text), source: 'ai', via: ai.provider, beat, kind});
  }

  // 4. recovery lines for heckles, laughs and one-word answers
  const rec = kind === 'heckle' || kind === 'laugh' || kind === 'short' ? recoveryLine(persona.id, kind, recent) : null;
  if (rec) return Response.json({reply: rec, source: 'library', beat, kind});

  // 5. line bank by meaning (only for joke beats; warm-up questions come from the persona)
  if (beat === 'land' && vec) {
    const pick = semanticPick(persona.id, vec, seen, recent);
    if (pick) return Response.json({reply: pick.text, source: 'bank', id: pick.id, beat, kind});
  }

  // 6. words
  return Response.json({reply: composeLibraryReply(persona, text, recent, facts, turn, beat), source: 'library', beat, kind});
}

/** Shared persona brief for both AI paths. */
function brief(persona: Persona, text: string, facts: string[], vec: Float32Array | null, topic?: string) {
  // Material: lines that worked on similar messages, by meaning when we have it, else by words.
  const material = vec ? semanticSearch(persona.id, vec, {k: 3, anyVoice: true}) : search(persona.id, text, {k: 3});
  return [
    `You are "${persona.name}", a comedy persona doing private crowdwork with one audience member in an app called ${APP_NAME}. It is parody, not a real person.`,
    `Voice: ${persona.voice}`,
    topic ? `Tonight's topic, chosen by them: ${topic}.` : '',
    '',
    'How great crowdwork flows:',
    '- It is a CONVERSATION. Listen, react to what they actually meant, and keep the thread going.',
    '- Pick up a specific detail from their last message, or call back something from earlier.',
    '- Not every line is a joke. React, ask, learn something, then land it.',
    '- One bit at a time. No setup-punchline templates, no "Why did the…" jokes, no lists, no generic one-liners that could be said to anyone.',
    '- Funny = specific + surprising. Put the punch word at the END of the line. Cut every word that isn’t pulling weight.',
    '- Confident, never needy: no apologising, no "haha", no asking whether that was funny.',
    '- Make fun of situations and choices, never religion, caste, race, gender, sexuality, disability or body.',
    persona.swears ? '- Swearing is allowed when it makes the line land. Never slurs.' : '- Keep it clean: no swearing.',
    '- No emojis, no hashtags, no stage directions, no explaining the joke, never say you are an AI.',
    facts.length ? `\nThings they have told you so far (use for callbacks): ${facts.join('; ')}.` : '',
    material.length
      ? '\nOptional material (lines that worked on similar messages). Rework an idea in your own voice; never quote them:\n' +
        material.map((m) => `- ${m.context ? `To "${m.context.slice(0, 120)}": ` : ''}${m.text.slice(0, 200)}`).join('\n')
      : '',
    '\nStyle reference for your voice:',
    ...examplesFor(persona.id, text, 3).map((e) => `- ${e}`),
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * The writers' room: one structured call that thinks before it writes.
 * Reads the turn, extracts new facts for later callbacks, sketches three angles, then writes the final line.
 */
async function writersRoom(
  persona: Persona,
  history: Msg[],
  text: string,
  facts: string[],
  beat: Beat,
  kind: TurnKind,
  vec: Float32Array | null,
  recent: string[],
  topic?: string,
) {
  let newFacts: string[] = [];
  const system =
    brief(persona, text, facts, vec, topic) +
    `\n\nTHIS TURN: ${TURN_DIRECTION[kind]}\n${kind === 'heckle' ? '' : BEAT_INSTRUCTION[beat]}` +
    (recent.length ? `\nYour last lines (do NOT repeat their premise or wording): ${recent.slice(-3).map((r) => `"${r.slice(0, 120)}"`).join(' | ')}` : '') +
    '\n\nWork like a writers\' room, then answer with ONLY this JSON (no markdown):\n' +
    '{"read": "in one line, what they really meant and how they feel", ' +
    '"facts": ["0 to 2 NEW facts about their LIFE (job, city, people, pets, habits, plans) worth a callback, e.g. works at a bank, has a cat named Momo. Never facts about this chat. Empty if none."], ' +
    '"angles": ["three DIFFERENT comedic angles, under 12 words each"], ' +
    '"reply": "the single best line, written from the strongest angle, in character, ready to send"}';

  const res = await chat(
    [{role: 'system', content: system}, ...history, {role: 'system', content: `Stay in character as ${persona.name}. Reply with the JSON only.`}],
    (raw) => {
      const j = parseJson(raw);
      if (!j || typeof j.reply !== 'string') return null;
      const out = clean(j.reply, recent);
      if (out && Array.isArray(j.facts)) newFacts = freshFacts(j.facts, facts);
      return out;
    },
    {lane: process.env.SWITCHBOARD_JSON_LANE || 'json', json: true, temperature: 0.9, totalMs: 14000},
  );
  return res ? {...res, facts: newFacts} : null;
}

/** Plain single-line call (fallback when the structured call fails). */
async function askAI(
  persona: Persona,
  history: Msg[],
  text: string,
  facts: string[],
  beat: Beat,
  kind: TurnKind,
  vec: Float32Array | null,
  recent: string[],
  topic?: string,
) {
  return chat(
    [
      {role: 'system', content: brief(persona, text, facts, vec, topic) + `\n\nTHIS TURN: ${TURN_DIRECTION[kind]}`},
      ...history,
      {role: 'system', content: `Stay in character as ${persona.name}. ${kind === 'heckle' ? '' : BEAT_INSTRUCTION[beat]} Reply with the line only.`},
    ],
    (raw) => clean(raw, recent),
    {totalMs: 9000},
  );
}

// A comic always acknowledges a heckle. If the AI skipped that, open with a short in-character tag.
const HECKLE_TAGS: Record<string, string[]> = {
  house: ['Noted in your chart.', 'Fine, the patient has opinions.'],
  checkmate: ['Blunder accepted.', 'Okay, you win that exchange.'],
  corporate: ['Noted. Taking that offline.', 'Thanks for the feedback, logging it nowhere.'],
  nofilter: ['Okay, critic.', 'Wow, a heckler with standards.'],
  wit: ['Tough crowd.', 'Harsh, but fair-ish.'],
};
function ownHeckle(persona: Persona, kind: TurnKind, reply: string): string {
  if (kind !== 'heckle') return reply;
  if (/^\W*(fair|fine|ok(ay)?|tough|noted|ouch|wow|harsh|rude|sure|alright|boo|lame|not funny|critic|feedback|blunder|heckl)/i.test(reply)) return reply;
  const tags = HECKLE_TAGS[persona.id] ?? ['Tough crowd.'];
  return `${tags[Math.floor(Math.random() * tags.length)]} ${reply}`;
}

/** Keep only genuinely new facts (skip near-duplicates of what we already know). */
function freshFacts(cand: unknown[], known: string[]): string[] {
  const out: string[] = [];
  for (const f of cand) {
    if (typeof f !== 'string' || f.length < 3 || f.length > 70) continue;
    const fw = contentWords(f);
    const dup = [...known, ...out].some((k) => {
      const kw = contentWords(k);
      const shared = [...fw].filter((w) => kw.has(w)).length;
      return shared / Math.max(1, Math.min(fw.size, kw.size)) >= 0.5;
    });
    if (!dup) out.push(f);
  }
  return out.slice(0, 2);
}

function parseJson(raw: string): Record<string, unknown> | null {
  const s = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/```(?:json)?/gi, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    return JSON.parse(s.slice(a, b + 1));
  } catch {
    return null;
  }
}

/** Tidy a candidate line; reject empty, AI-ish, or near-repeats of the comic's own recent lines. */
function clean(raw: string, recent: string[]): string | null {
  let out = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^\s*\*[^*]+\*\s*/g, '') // stage directions like *sighs*
    .replace(/^["'\s]+|["'\s]+$/g, '')
    .replace(/^[A-Za-z.' ]{2,24}:\s+/, '')
    .trim();
  if (!out || out.length < 8) return null;
  if (/\b(as an ai|i'?m an ai|language model|i cannot|i can'?t help with)\b/i.test(out)) return null;
  if (out.length > 320) out = out.slice(0, out.lastIndexOf('.', 320) + 1 || 320);
  // Repetition check (replaces the old "must reuse the user's words" rule, which threw away good comebacks to heckles).
  const words = contentWords(out);
  for (const r of recent.slice(-4)) {
    const rw = contentWords(r);
    const overlap = [...words].filter((w) => rw.has(w)).length / Math.max(1, Math.min(words.size, rw.size));
    if (overlap > 0.6) return null;
  }
  return out;
}
