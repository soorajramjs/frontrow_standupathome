# Setup guide

Everything you need to run, deploy and grow Front Row. The [README](../README.md) has the short version.

## Run locally

You need Node.js. Python is only needed for the line-bank and data-pool scripts further down.

```
npm install
npm run dev
```

Open http://localhost:3000.

It works without any keys: replies then come from the line bank and the hand-written lines.

## Turn on AI replies

Copy `.env.example` to `.env.local` and fill it in. Never commit real keys (`.gitignore` keeps `.env*` off GitHub, except `.env.example`).

The AI chain lives in `lib/providers.ts`. All five providers speak the same OpenAI-style chat API:

| Provider | Get a key | Settings |
|---|---|---|
| OpenRouter | https://openrouter.ai/keys (free models end in `:free`: https://openrouter.ai/models?max_price=0) | `OPENROUTER_API_KEY`, `OPENROUTER_MODELS`, `OPENROUTER_DAILY_BUDGET` (default 45) |
| Google AI Studio (Gemini) | https://aistudio.google.com/apikey | `GEMINI_API_KEY`, `GEMINI_MODELS`, `GEMINI_DAILY_BUDGET` (default 200) |
| Groq | https://console.groq.com/keys | `GROQ_API_KEY`, `GROQ_MODELS`, `GROQ_DAILY_BUDGET` (default 200) |
| Cerebras | https://cloud.cerebras.ai | `CEREBRAS_API_KEY`, `CEREBRAS_MODELS`, `CEREBRAS_DAILY_BUDGET` (default 200) |
| Mistral | https://console.mistral.ai | `MISTRAL_API_KEY`, `MISTRAL_MODELS`, `MISTRAL_DAILY_BUDGET` (default 100) |

- **Switch a provider on** by filling both its key and its models (comma-separated). Leave either empty and it's skipped.
- **Order:** `AI_PROVIDER_ORDER` (e.g. `groq,gemini,openrouter`) puts the biggest free allowance first. Providers not listed come after, in the order above.
- **Busy or used up:** a busy model is skipped; a provider whose daily allowance is used up is skipped until tomorrow. The daily counters live in memory, so they reset when Vercel recycles the function. Good enough as a guard rail.
- **Relevance check:** each AI reply must reuse a word from what the user typed (or be a short reply to a short message), or it's thrown away.
- **OpenRouter limits:** about 50 free requests a day without credits (about 1,000 after a one-time $10 top-up).
- **One key per provider.** Several accounts on the same provider usually breaks their terms, so the chain doesn't support that.

Two more settings sit in `lib/config.ts`:

- `AI_REPLIES_PER_VISITOR_PER_DAY` (15): after that, a visitor quietly gets the line bank and hand-written lines instead. Keeps free quotas alive.
- `APP_NAME`, `APP_TAGLINE`, `BYLINE`, `CREDIT_LINE`: one place to rename the app and change the credit line.

## How a reply is chosen

From `app/api/reply/route.ts`, in order:

1. **Safety first:** messages that show real distress get a helpline, never a joke.
2. **Fresh AI from the chain of free providers**, while their daily allowances last (see above).
3. **The line bank, picked by meaning** (`lib/semantic.ts`): the visitor's browser runs all-MiniLM-L6-v2 (Hugging Face, ~23 MB, cached after the first visit) to turn the message into a meaning vector; the server finds the closest line in that comic's voice that this visitor hasn't seen before. Seen lines are remembered in the browser, across visits, so jokes don't repeat. Used for joke beats only.
4. **Hand-written lines picked by words**, the last resort (e.g. an old phone that can't run the model).

Warm-up questions and topic openers come from each persona (`lib/personas.ts`); `lib/beats.ts` decides whether the comic asks first or lands a joke.

## Deploy

1. Create an empty GitHub repo and push this folder.
2. On vercel.com: Add New > Project > import the repo (framework: Next.js, no changes needed).
3. Add the environment variables from `.env.example` (optional) under Project > Settings > Environment Variables, then Deploy.

## Growing the line bank (run at night)

```
python scripts/pool/bank.py --requests 30
```

Uses spare free AI quota to write new lines in each comic's voice for ~50 everyday situations, checks them (safety, humour), and rebuilds the bank.

- Each request asks one comic for 6 replies to one everyday situation. Every line is stored with that situation as its "context", so the meaning search can match it to what a visitor says.
- Lines go through the same safety and humour checks as everything else (`enrich.py`) before the app can use them.
- Other forms: `python scripts/pool/bank.py` (20 requests, about 120 lines, then enrich + export) and `python scripts/pool/bank.py --no-export` (just add to the pool).
- It reads `OPENROUTER_API_KEY` and `OPENROUTER_MODELS` from `.env.local`.
- It shares the daily free allowance with the live site, so run it when nobody's chatting and keep `--requests` well under the allowance.

## The data pool

Everything the app says comes from one growing file, `data/pool/pool.jsonl`. The `data/` folder stays on your computer; `.gitignore` keeps it off GitHub.

Sources are added, scored and exported in three steps (run from the project folder):

```
python scripts/pool/ingest.py all      # pull every source (re-runs only add what is new)
python scripts/pool/enrich.py          # free Hugging Face models: toxicity, humour, topics, persona fit
python scripts/pool/export.py          # writes public/pool/jokes.json and lib/pool/replies.json
```

| Source | What it adds | Licence |
|---|---|---|
| Front Row originals (`lib/library.ts`) | jokes and persona comebacks | own |
| JokeAPI | safe-flagged jokes | MIT |
| icanhazdadjoke | dad jokes | free API, credited |
| Official Joke API | setup and punchline jokes | MIT |
| SocialGrep one-million-reddit-jokes (HF) | top Reddit jokes by upvotes, NSFW removed | CC BY 4.0 |
| ZSvedic/humor-chains (HF) | a person's line and the witty reply to it | CC BY 4.0 |
| Wikiquote, House M.D. seasons 1-8 | House's lines, with the line said to him | CC BY-SA 4.0 |

- **To add a source:** write a function in `scripts/pool/ingest.py` that calls `add(...)`, then run the three steps.
- **Credits** on the site (`/credits`) come from `lib/pool/credits.json` (set in `export.py`).
- `export.py` also builds the line bank, `lib/pool/bank.json`: every line with a 384-number meaning vector from all-MiniLM-L6-v2.

## Adding content

- **More jokes or comebacks:** add lines to `lib/library.ts` (`{thing}` = the user's own words).
- **Transcripts:** run `scripts/collect.bat` (it calls `scripts/collect.py`). They land in the workbench `data/raw/` (kept off GitHub) and are mined for new library lines, never served word for word.
- **Personas:** voice, opener, topic openers, follow-ups and avatar live in `lib/personas.ts`. Design notes are in [`personas.md`](personas.md).

## Theme

The look is the Sticker theme: Meta's [Astryx](https://github.com/meta/astryx) design system, built from its Butter theme. Accent `#d61f69`, cream background `#f7f1e6`, Bowlby One SC for headings and Sofia Sans for body text (loaded from Google Fonts).

- Theme source: `themes/sticker/` (settings, palette, tokens). Generated output: `src/themes/sticker/` and `src/astryx-themes.ts` (don't edit those by hand).
- The Astryx CLI is available as `npm run astryx`.
- `docs/theme-preview.html` and `themes/sticker/preview.html` show the theme on its own.
