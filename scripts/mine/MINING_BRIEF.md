# Mining brief: stand-up transcripts -> FrontRow review sheet

FrontRow is a comedy chat app with five comic personas. These transcripts are **inspiration only**:
the personas should learn the *moves* (techniques, structures, crowdwork reflexes), never repeat lines
word for word. Your output goes into an Excel sheet the owner reviews (Keep / Drop) before anything is used.

## Input
`D:\Musings\frontrow\data\mine\text\<comic>\<video_id>.txt`. A header (comic, title, captions quality),
then one line per ~20 s: `[mm:ss] text`. Captions have **no speaker labels**: work out from context which
words are an audience member and which are the comic. `[ __ ]` is a bleeped swear. Words like (laughter)
or (applause), when present, show where the room reacted. "Hindi auto-captions machine-translated" files
are rough: still try, and flag garbled moments.

Read each assigned file **in full** before writing its output.

## Output: one JSON file per video
Write `D:\Musings\frontrow\data\mine\moments\<comic>\<video_id>.json` (create folders as needed):

```json
{
  "video_id": "...", "comic": "...", "title": "...",
  "usefulness": 1-5,
  "summary": "one line: what this video is and what FrontRow can learn from it",
  "moments": [ { ...moment... } ]
}
```

Each moment:

| field | what to write |
|---|---|
| `type` | `crowdwork` (comic reacts to a real audience member), `bit` (prepared setup -> punchline), `one_liner`, `callback` (pays off something said earlier) |
| `start` | the `[mm:ss]` / `[h:mm:ss]` of the line where it starts, exactly as in the file, without brackets |
| `audience_line` | crowdwork only: what the person said or did (short quote or paraphrase). Else "" |
| `setup` | the setup, max 30 words, quoted or tightly paraphrased |
| `punchline` | the comic's actual line, quoted from the transcript, max 40 words |
| `technique` | a short name for the move, 2-5 words, e.g. "flip the brag", "literal misreading", "fake sympathy turn", "absurd escalation", "status reversal", "callback to job" |
| `pattern` | the reusable template in your own words, with no original wording, e.g. "Take their proud detail, ask one question that exposes what it cost them, then agree with the worst version." |
| `topic` | one of: work, love, family, money, tech, life, other |
| `persona` | best-fit FrontRow persona id (see below) |
| `persona_why` | max 15 words |
| `strength` | 1-5: how hard it lands *and* how well the move transfers to a text chat with a stranger |
| `strength_why` | max 15 words (e.g. "big laugh tag; clean 3-beat structure") |
| `flags` | list, any of: `identity` (joke is about religion, caste, race, gender, sexuality, disability, body, or tragedy victims), `crude`, `garbled`, `needs_context` (doesn't work without the performance) |

## How many and which
- Pick the moments worth a reviewer's time, not every joke. Roughly 6-15 per full special, 2-6 per short clip.
  Crowdwork moments are the most valuable for this app: capture every good one.
- Prefer moves that transfer to a typed chat where the user shares their job, city, love life, family, money, habits.
- Still include strong `identity` moments but flag them: the persona rules forbid roasting identity, so the reviewer
  needs to see the risk; the `pattern` may still be reusable on a safe target.
- Videos with nothing usable: `"moments": []`, usefulness 1, and say why in `summary`.

## FrontRow personas (pick one id per moment)
- `house` **Dr. House**: brilliant, bored, sarcastic misanthrope; "everybody lies"; mocks choices with surgical precision.
- `checkmate` **Checkmate**: deadpan Indian dark humour; flat pause "…", then darker than expected; chess metaphors; fake sympathy flipped.
- `corporate` **Out of Office**: tired Indian office-goer who stopped caring; meetings, hikes, HR, Monday dread; underreacts, shrugs, naps.
- `nofilter` **No Filter**: savage crowdwork comic; quick merciless one-liners turning the person's own words against them; heckler put-downs, flipped brags; can swear.
- `wit` **Smart Alec**: Oscar Wilde meets Sheldon; epigrams, paradoxes, science facts as punchlines, hilariously literal, pedantic "technically…".

Map by the *move*, not by the comic: a Jimmy Carr paradox can be `wit`; a Kenny Sebastian underreaction can be `corporate`.

## Rules
- Write only inside `D:\Musings\frontrow\data\mine\moments\`. Don't touch other files.
- Valid JSON (UTF-8). Quotes inside strings escaped.
- When done, reply with: files written, total moments, and 3 standout moments (comic, start, technique) in one short list.
