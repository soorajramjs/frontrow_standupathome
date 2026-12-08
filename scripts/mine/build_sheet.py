"""Build the review workbook from data/mine/moments/<comic>/<vid>.json.

Output: data/mine/FrontRow Transcript Review.xlsx (git-ignored, like all of data/).
Tabs: Read me, Summary, one tab per persona (Keep/Drop lives here), Videos.
Re-running keeps any Keep/Drop and Notes already filled in (matched on moment id).

Run:  python scripts/mine/build_sheet.py
"""
import json, re, sys
from collections import Counter, defaultdict
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "pool"))
from pool import DATA

MOMENTS = DATA / "mine" / "moments"
OUT = DATA / "mine" / "FrontRow Transcript Review.xlsx"
SHORTLIST = DATA / "mine" / "shortlist.json"  # optional: {persona_id: [moment ids]} -> "Top pick" column, sorted first
PICK_FILL = PatternFill("solid", fgColor="FFF4C2")

PERSONAS = [("house", "Dr. House"), ("checkmate", "Checkmate"), ("corporate", "Out of Office"),
            ("nofilter", "No Filter"), ("wit", "Smart Alec")]
PNAME = dict(PERSONAS)
COMIC_NAME = {"aakash-gupta": "Aakash Gupta", "akaash-singh": "Akaash Singh", "anubhav-bassi": "Anubhav Singh Bassi",
              "bill-burr": "Bill Burr", "dr-house": "Dr. House (House MD)", "gautam-govindan": "Gautam Govindan",
              "good-work": "Good Work", "jimmy-carr": "Jimmy Carr", "john-mulaney": "John Mulaney",
              "kenny-sebastian": "Kenny Sebastian", "rahul-subramanian": "Rahul Subramanian",
              "russell-peters": "Russell Peters", "samay-raina": "Samay Raina", "tarang-hardikar": "Tarang Hardikar",
              "trevor-noah": "Trevor Noah"}

# Topics the app must never joke about (it shows a helpline instead): auto-flagged on top of the miner's flags.
SENSITIVE = re.compile(r"suicid|kill (my|your|him|her|them)sel|self[- ]harm|hang (my|your)sel|overdose|\brap(e|ed|ist|ing)\b|molest|abus(e|ed|ing)\b", re.I)
HEAD_FILL =PatternFill("solid", fgColor="2A261D")
HEAD_FONT = Font(bold=True, color="FFFFFF")
FLAG_FILL = PatternFill("solid", fgColor="FCE4EC")
WRAP = Alignment(wrap_text=True, vertical="top")

COLS = [  # (header, key, width)
    ("Keep / Drop", "decision", 11), ("Notes", "notes", 24), ("Top pick", "pick", 8), ("Strength", "strength", 9),
    ("Type", "type", 11), ("Technique", "technique", 20), ("Reusable pattern", "pattern", 48),
    ("Audience said", "audience_line", 28), ("Setup", "setup", 36), ("Punchline", "punchline", 46),
    ("Topic", "topic", 9), ("Flags", "flags", 14), ("Comic", "comic_name", 16), ("Watch", "link", 9),
    ("Why this strength", "strength_why", 26), ("Why this persona", "persona_why", 26),
    ("Video", "title", 30), ("Moment id", "id", 18),
]


def secs(start):
    parts = [int(p) for p in re.findall(r"\d+", str(start))]
    total = 0
    for p in parts:
        total = total * 60 + p
    return total


def load():
    videos, moments = [], []
    for f in sorted(MOMENTS.glob("*/*.json")):
        try:
            d = json.loads(f.read_text(encoding="utf-8"))
        except Exception as e:
            print(f"skip {f}: {e}")
            continue
        comic = d.get("comic") or f.parent.name
        vid = d.get("video_id") or f.stem
        ms = d.get("moments") or []
        videos.append({"comic": comic, "video_id": vid, "title": d.get("title", ""), "usefulness": d.get("usefulness"),
                       "summary": d.get("summary", ""), "n": len(ms)})
        for m in ms:
            p = m.get("persona") if m.get("persona") in PNAME else "nofilter"
            flags = list(m.get("flags") or []) if isinstance(m.get("flags"), list) else [str(m.get("flags"))]
            text = " ".join(str(m.get(k, "")) for k in ("setup", "punchline", "audience_line"))
            if SENSITIVE.search(text) and "sensitive" not in flags:
                flags.append("sensitive")
            moments.append({**m, "persona": p, "comic": comic, "comic_name": COMIC_NAME.get(comic, comic),
                            "video_id": vid, "title": d.get("title", ""),
                            "flags": ", ".join(flags),
                            "id": f"{vid}@{m.get('start', '')}",
                            "url": f"https://www.youtube.com/watch?v={vid}&t={secs(m.get('start', 0))}s"})
    return videos, moments


def load_shortlist():
    if not SHORTLIST.exists():
        return {}
    d = json.loads(SHORTLIST.read_text(encoding="utf-8"))
    return {k: v for k, v in d.items() if not k.startswith("_")}


def old_decisions():
    if not OUT.exists():
        return {}
    keep = {}
    wb = load_workbook(OUT)
    for ws in wb.worksheets:
        heads = [c.value for c in ws[1]]
        if "Moment id" not in heads:
            continue
        i_id, i_d, i_n = heads.index("Moment id"), heads.index("Keep / Drop"), heads.index("Notes")
        for row in ws.iter_rows(min_row=2, values_only=True):
            if row[i_id] and (row[i_d] or row[i_n]):
                keep[row[i_id]] = (row[i_d], row[i_n])
    return keep


def header(ws, names, widths):
    ws.append(names)
    for i, w in enumerate(widths, 1):
        c = ws.cell(row=1, column=i)
        c.fill, c.font, c.alignment = HEAD_FILL, HEAD_FONT, WRAP
        ws.column_dimensions[get_column_letter(i)].width = w
    ws.freeze_panes = "C2"


def persona_tab(wb, pid, rows, decided):
    ws = wb.create_sheet(PNAME[pid][:31])
    header(ws, [c[0] for c in COLS], [c[2] for c in COLS])
    dv = DataValidation(type="list", formula1='"Keep,Drop,Maybe"', allow_blank=True)
    ws.add_data_validation(dv)
    picks = set(load_shortlist().get(pid, []))
    rows.sort(key=lambda m: (m["id"] not in picks, -(m.get("strength") or 0), "identity" in m["flags"], m["comic_name"]))
    for r, m in enumerate(rows, 2):
        dec, note = decided.get(m["id"], ("", ""))
        vals = {**m, "decision": dec, "notes": note, "link": "Watch", "pick": "★" if m["id"] in picks else ""}
        ws.append([vals.get(k, "") for _, k, _ in COLS])
        link = ws.cell(row=r, column=[k for _, k, _ in COLS].index("link") + 1)
        link.hyperlink, link.font = m["url"], Font(color="D61F69", underline="single")
        for c in ws[r]:
            c.alignment = WRAP
        if "identity" in m["flags"] or "sensitive" in m["flags"]:
            for c in ws[r]:
                c.fill = FLAG_FILL
        elif m["id"] in picks:
            for c in ws[r]:
                c.fill = PICK_FILL
    dv.add(f"A2:A{max(2, len(rows) + 1)}")
    ws.auto_filter.ref = ws.dimensions


def main():
    videos, moments = load()
    if not moments:
        print("no moments found")
        return
    decided = old_decisions()
    wb = Workbook()

    # Read me
    ws = wb.active
    ws.title = "Read me"
    lines = [
        ("FrontRow: transcript review", True),
        ("", False),
        ("What this is: moments pulled from stand-up transcripts, to teach each persona its moves. Inspiration only:", False),
        ("nothing here is served in the app word for word. Lines you mark Keep get rewritten in the persona's own voice later.", False),
        ("", False),
        ("How to review", True),
        ("1. Open a persona tab. Top picks (★, yellow, about 20 per persona) come first; the rest are sorted strongest first.", False),
        ("   Start with the Top picks: clean, strength 5, and chosen because the move works in a typed chat. Picks live in data/mine/shortlist.json.", False),
        ("2. Click Watch to jump to that moment on YouTube.", False),
        ("3. Set Keep / Drop / Maybe in column A. Add a note if the persona is wrong or the pattern needs a tweak.", False),
        ("4. Pink rows are flagged 'identity' (religion, caste, race, gender, sexuality, disability, body, tragedy) or 'sensitive' (suicide, self-harm, sexual violence, abuse).", False),
        ("   The persona rules forbid roasting identity: keep one only if the Reusable pattern works on a safe target.", False),
        ("", False),
        ("Columns", True),
        ("Reusable pattern = the move, in plain words, without the comic's lines. This is what a persona would learn.", False),
        ("Strength 1-5 = how hard it lands AND how well it transfers to a typed chat with a stranger.", False),
        ("Flags: identity, crude, garbled (bad Hindi-to-English captions), needs_context (only works on stage).", False),
        ("", False),
        ("Caveats", True),
        ("Captions have no speaker labels, so 'Audience said' in crowdwork is inferred from context and can be wrong.", False),
        ("Hindi videos (Bassi, Aakash Gupta, some Rahul Subramanian and Samay Raina) are machine-translated: check before keeping.", False),
        ("Moments were picked and rated by Claude (AI). Treat strength as a first sort, not a verdict.", False),
        ("Re-running build_sheet.py keeps your Keep / Drop and Notes.", False),
    ]
    for text, bold in lines:
        ws.append([text])
        ws.cell(row=ws.max_row, column=1).font = Font(bold=bold, size=14 if text.startswith("FrontRow") else 11)
    ws.column_dimensions["A"].width = 120

    # Summary
    ws = wb.create_sheet("Summary")
    by_p = defaultdict(list)
    for m in moments:
        by_p[m["persona"]].append(m)
    header(ws, ["Persona", "Moments", "Strength 4-5", "Crowdwork", "Identity-flagged", "Top techniques"], [16, 10, 12, 11, 15, 80])
    for pid, name in PERSONAS:
        ms = by_p.get(pid, [])
        tech = Counter((m.get("technique") or "").strip().lower() for m in ms if m.get("technique"))
        ws.append([name, len(ms), sum(1 for m in ms if (m.get("strength") or 0) >= 4),
                   sum(1 for m in ms if m.get("type") == "crowdwork"), sum(1 for m in ms if "identity" in m["flags"]),
                   ", ".join(f"{t} ({n})" for t, n in tech.most_common(8))])
    ws.append([])
    ws.append(["Comic", "Videos", "Moments", "Crowdwork", "Avg strength", "Persona mix"])
    for c in ws[ws.max_row]:
        c.fill, c.font = HEAD_FILL, HEAD_FONT
    by_c = defaultdict(list)
    for m in moments:
        by_c[m["comic_name"]].append(m)
    vids_c = Counter(COMIC_NAME.get(v["comic"], v["comic"]) for v in videos)
    for comic in sorted(vids_c):
        ms = by_c.get(comic, [])
        avg = round(sum(m.get("strength") or 0 for m in ms) / len(ms), 1) if ms else ""
        mix = Counter(PNAME[m["persona"]] for m in ms)
        ws.append([comic, vids_c[comic], len(ms), sum(1 for m in ms if m.get("type") == "crowdwork"), avg,
                   ", ".join(f"{p} {n}" for p, n in mix.most_common())])
    for row in ws.iter_rows():
        for c in row:
            c.alignment = WRAP

    for pid, _ in PERSONAS:
        persona_tab(wb, pid, by_p.get(pid, []), decided)

    # Videos
    ws = wb.create_sheet("Videos")
    header(ws, ["Comic", "Video", "Usefulness", "Moments", "Summary", "Watch"], [18, 44, 11, 9, 80, 9])
    videos.sort(key=lambda v: (COMIC_NAME.get(v["comic"], v["comic"]), -(v["usefulness"] or 0)))
    for r, v in enumerate(videos, 2):
        ws.append([COMIC_NAME.get(v["comic"], v["comic"]), v["title"], v["usefulness"], v["n"], v["summary"], "Watch"])
        c = ws.cell(row=r, column=6)
        c.hyperlink, c.font = f"https://www.youtube.com/watch?v={v['video_id']}", Font(color="D61F69", underline="single")
        for c in ws[r]:
            c.alignment = WRAP
    ws.auto_filter.ref = ws.dimensions

    OUT.parent.mkdir(parents=True, exist_ok=True)
    wb.save(OUT)
    print(f"{len(videos)} videos, {len(moments)} moments, {len(decided)} earlier decisions kept -> {OUT}")


if __name__ == "__main__":
    main()
