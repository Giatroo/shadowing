"""Makes the recordings in public/audio from voice/lines.json, checks each one, and retries the ones that fail.

record.py [--part 0/4] [--only clip-id ...] [--force]     make recordings (skips those already made from the same IPA)
record.py --index                                         write src/content/clips.json from the reports
"""

import argparse
import json
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).parent.parent
REPORTS = Path(__file__).parent / "reports"
AUDIO = ROOT / "public" / "audio"
VOICES = {"emma": "bf_emma", "fable": "bm_fable"}
#: speed, style row (None = Kokoro's own choice), run vowels together, least length of long vowels in 25 ms frames
TRIES = [
    (1, None, False, 0),
    (1, None, True, 0),
    (1, None, False, 5),
    (0.9, None, False, 6),
    (1, 45, False, 0),
    (1.07, 45, True, 0),
    (0.95, None, False, 0),
    (1.04, None, False, 5),
    (0.92, 60, False, 0),
    (0.85, None, False, 0),
    (1, None, False, 8),
]
#: silence between the words of a pair, in samples, besides what the clips have at their ends
PAIR_GAP = int(0.2 * 24000)


def carrier(k, voice):
    """The voice saying "Say", to put before a bare word when checking it."""
    from convert import assemble, kokoro
    from speak import finish, limits

    p, _ = assemble(kokoro("seɪ."))
    a, al = k.run(p, VOICES[voice], 1, None, limits(p))
    return finish(a, al, p)[0][:-4000]


def make(k, hear, line, voice, say=None):
    """The first try without faults, or the one with the fewest. `say` is put before the clip for the recogniser only."""
    from check import faults, heard
    from convert import assemble, kokoro
    from speak import finish, limits

    ws = kokoro(line["ipa"])
    best = None
    for n, (speed, row, joined, long) in enumerate(TRIES):
        p, at = assemble(ws, joined)
        a, al = k.run(p, VOICES[voice], speed, row, limits(p, long))
        clip, off = finish(a, al, p)
        bad = faults(a, al, p, VOICES[voice][1] == "f")
        if say is None:
            text = hear(clip, 24000)
            far = heard(p, text, line["text"])
        else:
            text = hear(np.concatenate([say, clip[1000:]]), 24000)
            far = heard("sˈA " + p, text, "Say " + line["text"])
        if far > 0.1:
            bad.append(f'heard "{text}"')
        if best is None or len(bad) < len(best[1]):
            starts = [round(max(0, (al[i][1] - off) / 24000), 2) for i in at]
            best = (clip, bad, {"seconds": round(len(clip) / 24000, 2), "words": starts, "try": n + 1})
        if not bad:
            break
    return best


def make_pair(k, hear, line, voice):
    """Each word of a pair is made alone, so that both end cleanly. Bare words confuse the recogniser: it hears "Say" first."""
    say = carrier(k, voice)
    words = zip(line["text"].rstrip(".").split(", "), line["ipa"].rstrip(".").split(", "))
    clips, bad, starts, tries, length = [], [], [], [], 0
    for text, ipa in words:
        clip, faults, info = make(k, hear, {"text": text, "ipa": ipa + "."}, voice, say)
        starts.append(round(length / 24000 + info["words"][0], 2))
        clips.append(clip)
        length += len(clip) + PAIR_GAP
        clips.append(np.zeros(PAIR_GAP, "float32"))
        bad += faults
        tries.append(info["try"])
    clip = np.concatenate(clips[:-1])
    return clip, bad, {"seconds": round(len(clip) / 24000, 2), "words": starts, "try": max(tries)}


def record(args):
    from asr import hear
    from kt import K

    lines = json.loads((Path(__file__).parent / "lines.json").read_text())
    a, b = map(int, args.part.split("/"))
    k = K(threads=1)
    for line in lines[a::b]:
        for voice in VOICES:
            report = REPORTS / voice / (line["clip"] + ".json")
            if args.only and line["clip"] not in args.only:
                continue
            old = json.loads(report.read_text()) if report.exists() else None
            if old and not args.force and old["ipa"] == line["ipa"] and not (args.retry and old["faults"]):
                continue
            clip, bad, info = (make_pair if line["clip"].startswith("pair-") else make)(k, hear, line, voice)
            out = AUDIO / voice / (line["clip"] + ".mp3")
            out.parent.mkdir(parents=True, exist_ok=True)
            report.parent.mkdir(parents=True, exist_ok=True)
            subprocess.run(
                [*"ffmpeg -y -loglevel error -f f32le -ar 24000 -ac 1 -i - -b:a 64k".split(), str(out)],
                input=clip.astype("<f4").tobytes(),
                check=True,
            )
            report.write_text(json.dumps({"ipa": line["ipa"], **info, "faults": bad}, ensure_ascii=False) + "\n")
            if bad:
                print(voice, "|", line["text"], "|", line["ipa"], "|", bad, flush=True)


def index():
    lines = json.loads((Path(__file__).parent / "lines.json").read_text())
    out = {}
    flagged = 0
    for line in lines:
        entry = {}
        for voice in VOICES:
            r = json.loads((REPORTS / voice / (line["clip"] + ".json")).read_text())
            assert r["ipa"] == line["ipa"], f"{line['clip']} needs recording again"
            entry[voice] = {"seconds": r["seconds"], "words": r["words"], **({"flagged": True} if r["faults"] else {})}
            flagged += bool(r["faults"])
        out[line["clip"]] = entry
    (ROOT / "src" / "content" / "clips.json").write_text(
        "{\n" + ",\n".join(f"{json.dumps(k)}: {json.dumps(v)}" for k, v in sorted(out.items())) + "\n}\n"
    )
    keep = {line["clip"] for line in lines}
    for f in [*AUDIO.glob("*/*.mp3"), *REPORTS.glob("*/*.json")]:
        if f.stem not in keep:
            print("unused:", f.relative_to(ROOT))
    print(len(out) * len(VOICES), "recordings,", flagged, "flagged")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--part", default="0/1")
    p.add_argument("--only", nargs="*")
    p.add_argument("--force", action="store_true")
    p.add_argument("--retry", action="store_true", help="make the flagged recordings again")
    p.add_argument("--index", action="store_true")
    args = p.parse_args()
    index() if args.index else record(args)
