"""Turn raw transcripts (data/raw/<comic>/<vid>.json) into compact, timestamped text for review.

Writes data/mine/text/<comic>/<vid>.txt: a short header, then one line per ~20 seconds,
"[mm:ss] text". Laughter/applause tags are kept so the miner can see where the room reacted.
Skips files already prepared (re-run after the collector adds more).

Run:  python scripts/mine/prep.py
"""
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "scripts" / "pool"))
from pool import DATA

RAW, OUT = DATA / "raw", DATA / "mine" / "text"
BLOCK_SEC = 20


def ts(sec):
    sec = int(sec)
    return f"{sec // 3600}:{sec % 3600 // 60:02d}:{sec % 60:02d}" if sec >= 3600 else f"{sec // 60}:{sec % 60:02d}"


def prep(path):
    d = json.loads(path.read_text(encoding="utf-8"))
    lines, start, buf = [], None, []
    for s in d["segments"]:
        text = " ".join(s["text"].replace("\n", " ").split())
        if not text:
            continue
        if start is None:
            start = s["t"]
        buf.append(text)
        if s["t"] - start >= BLOCK_SEC:
            lines.append(f"[{ts(start)}] {' '.join(buf)}")
            start, buf = None, []
    if buf:
        lines.append(f"[{ts(start)}] {' '.join(buf)}")
    note = "Hindi auto-captions machine-translated to English: expect garbled lines" if d.get("translated") else (
        "auto-generated captions" if d.get("generated") else "uploader captions")
    head = [f"comic: {d['comic']}", f"video_id: {d['id']}", f"title: {d['title']}", f"channel: {d.get('channel')}",
            f"views: {d.get('views')}", f"duration: {ts(d.get('duration') or 0)}", f"captions: {note}", "---"]
    return "\n".join(head + lines) + "\n"


def main():
    n = 0
    for f in sorted(RAW.glob("*/*.json")):
        out = OUT / f.parent.name / f"{f.stem}.txt"
        if out.exists():
            continue
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(prep(f), encoding="utf-8")
        n += 1
    print(f"prepared {n} new transcripts -> {OUT}")


if __name__ == "__main__":
    main()
