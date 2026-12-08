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

Fresh AI replies come from the [Inference Switchboard](https://github.com/soorajramplum-netizen/inference-switchboard): one endpoint that routes each call to a free provider (Groq, Gemini, Cloudflare, OpenRouter) with room left. It holds the provider keys, tracks quotas, and emails alerts. This app only needs three settings.

Copy `.env.example` to `.env.local` and fill it in. Never commit real keys (`.gitignore` keeps `.env*` off GitHub, except `.env.example`).

| Setting | What it is |
|---|---|
| `SWITCHBOARD_URL` | The switchboard's address, e.g. `https://inference-switchboard.vercel.app/v1` |
| `SWITCHBOARD_KEY` | This app's key. In the switchboard folder: `npm run new-app-key -- frontrow`, then `npm run sync-keys -- APP_KEYS` |
| `SWITCHBOARD_LANE` | Optional: `smart` (default), `fast`, `long` or `json` |

- **Busy:** if every free provider is full, the switchboard answers HTTP 503. The app then skips AI for a minute and uses the line bank.
- **Relevance check:** each AI reply must reuse a word from what the user typed (or be a short reply to a short message). Otherwise it asks again, up to 3 times within 15 seconds; the switchboard rotates models, so a retry often lands on a different one.
- **Usage:** Front Row's calls, tokens and busy counts show up as their own project on the switchboard's dashboard.

Two more settings sit in `lib/config.ts`:

- `AI_REPLIES_PER_VISITOR_PER_DAY` (15): after that, a visitor quietly gets the line bank and hand-written lines instead. Keeps free quotas alive.
- `APP_NAME`, `APP_TAGLINE`, `BYLINE`, `CREDIT_LINE`: one place to rename the app and change the credit line.

## How a reply is chosen

From `app/api/reply/route.ts`, in order:

1. **Safety first:** messages that show real distress get a helpline, never a joke.
2. **Fresh AI through the Inference Switchboard**, while free providers have room (see above).
3. **The line bank, picked by meaning** (`lib/semantic.ts`): the visitor's browser runs all-MiniLM-L6-v2 (Hugging Face, ~23 MB, cached after the first visit) to turn the message into a meaning vector; the server finds the closest line in that comic's voice that this visitor hasn't seen before. Seen lines are remembered in the browser, across visits, so jokes don't repeat. Used for joke beats only.
4. **Hand-written lines picked by words**, the last resort (e.g. an old phone that can't run the model).

Warm-up questions and topic openers come from each persona (`lib/personas.ts`); `lib/beats.ts` decides whether the comic asks first or lands a joke.

## Deploy

1. Create an empty GitHub repo and push this folder.
2. On vercel.com: Add New > Project > import the repo (framework: Next.js, no changes needed).
3. Add `SWITCHBOARD_URL`, `SWITCHBOARD_KEY` and optionally `SWITCHBOARD_LANE` under Project > Settings > Environment Variables, then Deploy.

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
- **Reviewing transcripts:** `python scripts/mine/prep.py` turns new transcripts into timestamped text; moments are then picked per video following `scripts/mine/MINING_BRIEF.md` (into `data/mine/moments/`); `python scripts/mine/build_sheet.py` builds `data/mine/FrontRow Transcript Review.xlsx` (a Keep / Drop tab per persona). Re-building keeps earlier Keep / Drop choices. For unattended collection, Task Scheduler runs `scripts/collect_auto.cmd`.
- **Personas:** voice, opener, topic openers, follow-ups and avatar live in `lib/personas.ts`. Design notes are in [`personas.md`](personas.md).

## Theme

The look is the Sticker theme: Meta's [Astryx](https://github.com/meta/astryx) design system, built from its Butter theme. Accent `#d61f69`, cream background `#f7f1e6`, Bowlby One SC for headings and Sofia Sans for body text (loaded from Google Fonts).

- Theme source: `themes/sticker/` (settings, palette, tokens). Generated output: `src/themes/sticker/` and `src/astryx-themes.ts` (don't edit those by hand).
- The Astryx CLI is available as `npm run astryx`.
- `docs/theme-preview.html` and `themes/sticker/preview.html` show the theme on its own.
