// Fresh AI replies come from the Inference Switchboard: one endpoint that routes each call to a free
// provider (Groq, Gemini, Cloudflare, OpenRouter...) with room left, and falls back when one is busy.
// The switchboard holds the provider keys, tracks quotas and emails alerts; this app only needs:
//   SWITCHBOARD_URL  e.g. https://inference-switchboard.vercel.app/v1
//   SWITCHBOARD_KEY  this app's key (made with `npm run new-app-key -- frontrow` in the switchboard)
//   SWITCHBOARD_LANE optional: fast | smart (default) | long | json

const URL = () => (process.env.SWITCHBOARD_URL ?? '').replace(/\/$/, '');
const KEY = () => process.env.SWITCHBOARD_KEY ?? '';
const LANE = () => process.env.SWITCHBOARD_LANE || 'smart';

// When the switchboard says every provider is full (HTTP 503), stop asking for a minute
// and let the line bank answer instead.
let busyUntil = 0;

export function anyAvailable(): boolean {
  return !!URL() && !!KEY() && Date.now() >= busyUntil;
}

type ChatMessage = {role: string; content: string};

/**
 * Ask for one reply. `accept` decides whether a reply is good enough (e.g. it must reuse the user's words);
 * a rejected reply is asked again (the switchboard rotates models, so a retry often lands elsewhere).
 * Gives up after `totalMs`.
 */
export async function chat(
  messages: ChatMessage[],
  accept: (raw: string) => string | null,
  opts: {maxTokens?: number; temperature?: number; totalMs?: number; lane?: string; json?: boolean} = {},
): Promise<{text: string; provider: string; model: string} | null> {
  if (!anyAvailable()) return null;
  const deadline = Date.now() + (opts.totalMs ?? 15000);

  for (let attempt = 0; attempt < 3; attempt++) {
    const left = deadline - Date.now();
    if (left < 2000) return null;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), left);
    try {
      const res = await fetch(`${URL()}/chat/completions`, {
        method: 'POST',
        signal: controller.signal,
        headers: {Authorization: `Bearer ${KEY()}`, 'Content-Type': 'application/json'},
        body: JSON.stringify({
          model: opts.lane ?? LANE(),
          messages,
          ...(opts.json ? {response_format: {type: 'json_object'}} : {}),
          // Several free models "think" before answering and spend tokens on it, so leave plenty of room.
          max_tokens: Math.max(opts.maxTokens ?? 0, 900),
          temperature: opts.temperature ?? 0.95,
        }),
      });
      if (res.status === 503) {
        busyUntil = Date.now() + 60_000; // every free provider is full right now
        return null;
      }
      if (res.status === 401) {
        console.warn('[frontrow] switchboard rejected SWITCHBOARD_KEY');
        return null;
      }
      if (!res.ok) continue;
      const data = await res.json();
      const choice = data?.choices?.[0];
      if (choice?.finish_reason === 'length') continue; // cut off mid-sentence: ask again
      const raw: string | undefined = choice?.message?.content;
      const out = raw ? accept(raw) : null;
      if (out)
        return {
          text: out,
          provider: res.headers.get('x-switchboard-provider') ?? 'switchboard',
          model: res.headers.get('x-switchboard-model') ?? LANE(),
        };
    } catch {
      // timeout or network error: try again while time is left
    } finally {
      clearTimeout(timer);
    }
  }
  return null;
}
