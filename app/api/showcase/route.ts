import {getPersona} from '@/lib/personas';
import {APP_NAME} from '@/lib/config';
import {HELPLINE_REPLY, isDistress} from '@/lib/match';
import {anyAvailable, chat} from '@/lib/providers';

// The showcase's one live moment: a comic asks the visitor a question mid-show.
// One structured call writes the comic's two-line reply AND the host's closing callback to the answer.
// If the switchboard is busy or the answer looks like distress, the page uses the show's written lines instead.

const perVisitor = {day: '', used: new Map<string, number>()};
const PER_DAY = 6;

export async function POST(request: Request) {
  let body: {persona?: string; host?: string; question?: string; answer?: string; theme?: string; context?: string[]};
  try {
    body = await request.json();
  } catch {
    return Response.json({error: 'bad request'}, {status: 400});
  }
  const persona = getPersona(body.persona ?? '');
  const host = getPersona(body.host ?? 'wit');
  const answer = (body.answer ?? '').slice(0, 80).trim();
  const question = (body.question ?? '').slice(0, 160);
  const theme = (body.theme ?? '').slice(0, 40);
  const context = (body.context ?? []).filter((c) => typeof c === 'string').slice(-4).map((c) => c.slice(0, 200));
  if (!persona || !host || !answer || !question) return Response.json({error: 'bad request'}, {status: 400});

  if (isDistress(answer)) return Response.json({safe: false, line: HELPLINE_REPLY});

  const d = new Date().toISOString().slice(0, 10);
  if (perVisitor.day !== d) {
    perVisitor.day = d;
    perVisitor.used.clear();
  }
  const visitor = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const used = perVisitor.used.get(visitor) ?? 0;
  if (used >= PER_DAY || !anyAvailable()) return Response.json({source: 'none'});
  perVisitor.used.set(visitor, used + 1);

  const system = [
    `You write lines for a live comedy showcase in an app called ${APP_NAME}. The comics are parodies, not real people.`,
    `This week's theme: ${theme || 'anything'}.`,
    `Right now "${persona.name}" is on stage doing crowdwork with ONE audience member in the front row. Voice: ${persona.voice}`,
    context.length ? `The lines just before: ${context.map((c) => `"${c}"`).join(' ')}` : '',
    `${persona.name} asked: "${question}" They answered: "${answer}".`,
    '',
    'Write:',
    `1. "crowd": exactly two short lines from ${persona.name} reacting to the answer. Line one picks up a specific word from it. Line two is the punchline, with the punch word at the END.`,
    `2. "callback": one line for the host "${host.name}" (voice: ${host.voice}) to close the whole show by calling back to the answer. Warm-roast, punch at the end.`,
    '',
    'Rules: each line under 22 words. Roast the situation and the choice, never religion, caste, race, gender, sexuality, disability or body.',
    persona.swears ? 'Light swearing only if it makes the line land. Never slurs.' : 'Keep it clean.',
    'No emojis, no stage directions, no "haha", never say you are an AI. If the answer is nonsense or a heckle, roast that instead.',
    'Answer with ONLY this JSON: {"crowd": ["line one", "line two"], "callback": "host line"}',
  ]
    .filter(Boolean)
    .join('\n');

  let out: {crowd: string[]; callback: string} | null = null;
  const res = await chat(
    [{role: 'system', content: system}, {role: 'user', content: answer}],
    (raw) => {
      const j = parseJson(raw);
      const crowd = Array.isArray(j?.crowd) ? j.crowd.filter((l): l is string => typeof l === 'string').map(tidy).filter(Boolean) : [];
      const callback = typeof j?.callback === 'string' ? tidy(j.callback) : '';
      if (crowd.length < 2 || !callback) return null;
      out = {crowd: crowd.slice(0, 2), callback};
      return 'ok';
    },
    {lane: process.env.SWITCHBOARD_JSON_LANE || 'json', json: true, temperature: 0.9, totalMs: 9000},
  );
  if (!res || !out) return Response.json({source: 'none'});
  return Response.json({...(out as {crowd: string[]; callback: string}), source: 'ai', via: res.provider});
}

function tidy(s: string): string {
  const t = s
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^\s*\*[^*]+\*\s*/g, '')
    .replace(/^["'\s]+|["'\s]+$/g, '')
    .replace(/^[A-Za-z.' ]{2,24}:\s+/, '')
    .trim();
  if (t.length < 4 || t.length > 220) return '';
  if (/\b(as an ai|language model|i cannot)\b/i.test(t)) return '';
  return t;
}

function parseJson(raw: string): Record<string, unknown> & {crowd?: unknown[]} | null {
  const s = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/```(?:json)?/gi, '');
  const a = s.indexOf('{'),
    b = s.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try {
    return JSON.parse(s.slice(a, b + 1));
  } catch {
    return null;
  }
}
