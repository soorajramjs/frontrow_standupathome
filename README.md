<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg">
    <img src="docs/assets/banner-light.svg" alt="Front Row: random jokes and private crowdwork with five comedy personas" width="100%">
  </picture>
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-d61f69?style=flat-square" alt="MIT License"></a>
  <img src="https://img.shields.io/badge/Next.js-16-2a261d?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 16">
  <a href="https://github.com/meta/astryx"><img src="https://img.shields.io/badge/design-Astryx%20Butter-2a261d?style=flat-square" alt="Built on Astryx, Butter theme"></a>
  <img src="https://img.shields.io/badge/no%20API%20key-still%20works-00482d?style=flat-square" alt="Works without an API key">
</p>

<p align="center">
  <b>Random jokes and private crowdwork with five comedy personas.</b><br>
  Fresh AI through the Inference Switchboard, and a line bank picked by meaning when the AI runs out.
</p>

<p align="center">
  <a href="#how-it-works">How it works</a> ·
  <a href="#what-you-get">What you get</a> ·
  <a href="#run-your-own">Run your own</a> ·
  <a href="docs/setup.md">Setup guide</a>
</p>

<br>

## What is this

Front Row (working name) is a comedy app.

Hit a button for a random joke, or pick a comic and get roasted in private. That's the crowdwork part: every reply picks up something you typed.

Five personas, each with its own voice: **Dr. House, Checkmate, Out of Office, No Filter and Smart Alec**. All of them are parodies.

It's built with Next.js and Meta's [Astryx](https://github.com/meta/astryx) design system (Butter theme).

## Why open source

The jokes aren't the interesting part. The plumbing is.

Fresh AI from the [Inference Switchboard](https://github.com/soorajramplum-netizen/inference-switchboard), which routes each call to whichever free provider has room. A line bank searched by meaning, right in the visitor's browser, with no API and no rate limit. A last-resort fallback so it never goes quiet.

Fork it, point it at your own switchboard (or none), and swap in your own comics.

## Caveats

- **Free tiers run out.** Each provider has a daily allowance, and every visitor gets 15 AI replies a day. After that, replies come from the line bank and hand-written lines.
- **Usage counters live in memory.** They reset when Vercel recycles the function. Good enough as a guard rail, not exact accounting.
- **AI-written jokes can miss.** The only check on a fresh AI reply is that it reuses a word you typed. Funny is not guaranteed.
- **Safety handling is a phrase list.** Messages that match it get a helpline, never a joke. Distress said in other words can slip past it.
- **The first visit downloads a model.** all-MiniLM-L6-v2 is about 23 MB, then cached. Phones that can't run it fall back to word matching.
- **It's a hobby project.** No SLA, and the personas are parodies, not real people.

## How it works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/how-it-works-dark.svg">
    <img src="docs/assets/how-it-works-light.svg" alt="Each message goes through safety, then free AI, then the line bank by meaning, then hand-written lines" width="100%">
  </picture>
</p>

Every reply comes from the first step that has one:

| Step | What happens | Where |
|---|---|---|
| 1. Safety | Real distress gets a helpline, never a joke | `lib/match.ts` |
| 2. Writers' room (AI) | One structured call to the Inference Switchboard: the comic reads your turn, notes new facts about you for callbacks, sketches three angles, then writes the best line. A plain AI call is the backup | `app/api/reply/route.ts`, `lib/providers.ts` |
| 3. Recovery lines | Hand-written comebacks for heckles ("not funny"), laughs and one-word answers, per persona | `lib/turns.ts` |
| 4. Line bank, by meaning | Your browser turns the message into a meaning vector; the server finds the closest line in that comic's voice you haven't seen | `lib/semantic.ts` |
| 5. Hand-written lines, by words | The last resort, e.g. an old phone that can't run the model | `lib/library.ts` |

Every message is read as one of five turn types (heckle, laugh, question, one-word answer, or new info), and the comic responds to that, not just to the words. A heckle always gets acknowledged and a fresh angle, never a repeat. Facts you share (your job, your city, your manager who calls on Sundays) are kept for callbacks for the rest of the chat. Warm-up questions and topic openers come from each persona; `lib/beats.ts` paces asking versus joking.

## What you get

| | |
|---|---|
| **Random joke** | A joke card on the home page, from the pool in `public/pool/jokes.json` |
| **Private crowdwork** | Pick a comic and a topic; it asks questions, then roasts what you said |
| **Five personas** | Dr. House, Checkmate, Out of Office, No Filter, Smart Alec, each with its own voice, openers and avatar |
| **Free AI via the switchboard** | No provider keys in this app: one endpoint handles fallback, quotas and alerts, and shows Front Row's usage on its dashboard |
| **Meaning search in the browser** | all-MiniLM-L6-v2 runs on the visitor's device. Free, no API, no rate limit |
| **No repeats** | Lines you've seen are remembered in the browser, across visits |
| **Safety first** | A helpline (Tele-MANAS, iCall, findahelpline.com) instead of a joke when it matters |
| **Night-time line bank** | `scripts/pool/bank.py` uses spare free quota to write and check new lines |
| **Credits page** | Every open source used is credited on `/credits` |

## Run your own

You need Node.js. Keys are optional.

```
npm install
npm run dev
```

Open http://localhost:3000. For AI replies, copy `.env.example` to `.env.local` and add your switchboard app key.

The [setup guide](docs/setup.md) covers the switchboard, deploying to Vercel, growing the line bank and the data pool.

## Files that matter

| File | What it holds |
|---|---|
| `app/home.tsx` | Home: the joke card and persona grid |
| `app/chat/[persona]/chat-room.tsx` | The chat window |
| `app/api/reply/route.ts` | Reply API: safety, AI, line bank, library fallback |
| `lib/personas.ts` | The five personas: voice, opener, avatar |
| `lib/providers.ts` | The call to the Inference Switchboard |
| `lib/semantic.ts` · `lib/embed-client.ts` | Meaning search: on the server and in the browser |
| `lib/library.ts` | Original jokes and comebacks |
| `lib/match.ts` | Topic detection, word pick-up, safety check |
| `lib/config.ts` | App name, credit line, per-visitor AI cap |
| [`.env.example`](.env.example) | Template for your provider keys |
| `public/avatars/` | Persona avatars (original SVGs) |
| `scripts/pool/` | Line bank and data pool: `ingest`, `enrich`, `export`, `bank` |
| `scripts/collect.py` | Pulls standup transcripts for inspiration (raw data goes to `data/raw`, kept off GitHub) |
| `themes/sticker/` | The Sticker theme, built on Astryx Butter |
| [`docs/personas.md`](docs/personas.md) | Persona design notes |

## License

MIT for my code. Use it, fork it, build your own.

These keep their own licenses:

| Third-party | License |
|---|---|
| [Astryx](https://github.com/meta/astryx) (`@astryxdesign/core`, `theme-butter`, `cli`) | MIT |
| [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2), run with transformers.js (`@huggingface/transformers`) | Apache-2.0 |
| Heroicons, StyleX, Next.js, React | MIT |
| Bowlby One SC, Sofia Sans (Google Fonts) | SIL Open Font License |
| JokeAPI, Official Joke API | MIT |
| icanhazdadjoke | free API, credited |
| One Million Reddit Jokes (SocialGrep), humor-chains (ZSvedic) | CC BY 4.0 |
| Wikiquote: House M.D. | CC BY-SA 4.0 |
