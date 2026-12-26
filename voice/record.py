"""Makes the recordings in public/audio from voice/lines.json, checks each one, and retries the ones that fail.

record.py [--part 0/4] [--only clip-id ...] [--force]     make recordings (skips those already made from the same IPA)
record.py --index                                         join the word pairs, and write src/content/clips.json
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
#: In the styles for short texts Fable's /iː/ glides in from /e/ ("laive" for leave); in this one it does not.
#: Only its timbre is used: its timing puts a stray sound before a short text.
CALM = 300
#: speed, timbre and rhythm (see kt.py), run vowels together, least length of long vowels in 25 ms frames
TRIES = [
    (1, CALM, None, False, 0),
    (1, CALM, None, True, 0),
    (1, CALM, None, False, 5),
    (0.9, CALM, None, False, 6),
    (1, CALM, 45, False, 0),
    (1.07, CALM, 45, True, 0),
    (0.95, CALM, None, False, 0),
    (1.04, 200, None, False, 5),
    (0.92, 400, 60, False, 0),
    (0.85, CALM, None, False, 0),
]
#: Single words: long vowels are held, so that they differ from short ones in length too.
WORD_TRIES = [
    *[(1, CALM, None, False, 8)] * 3,
    *[(0.92, CALM, None, False, 8)] * 3,
    *[(1, 200, 60, False, 8)] * 3,
    *[(0.95, 400, 40, False, 9)] * 3,
]
#: Kokoro says a word on its own badly: "beenin" for bean, "hurt to" for hut. So a single word is said after one
#: of these, with a pause between, and cut out in the pause. They end in stops, which leave no voice in the pause.
LEADS = ["seɪ ɪt: ", "rɪˈpiːt: ", "ðə wɜːd: "]
#: the pause, in 25 ms frames
PAUSE = (10, 16)
#: silence between the words of a pair, in samples, besides what the words have at their ends
PAIR_GAP = int(0.2 * 24000)


def tries(line, single):
    """The settings to try in turn, each with the lead to say first, if any."""
    if single:
        return [(*t, LEADS[n % len(LEADS)]) for n, t in enumerate(WORD_TRIES)]
    plain = [(*t, None) for t in TRIES]
    if line["ipa"].count(" ") > 3:
        return plain
    # Short phrases have the same trouble as single words, only less often ("it's an apple" for an apple).
    return plain[:3] + [(1, CALM, None, joined, 0, lead) for joined in (False, True) for lead in LEADS] + plain[3:]


def after_lead(limit, p):
    """The limits, with a real pause after the lead."""
    colon = p.index(":")
    return lambda i, c: PAUSE if i == colon else limit(i, c)


def without_lead(a, al, p):
    """Cuts the lead off, in the quietest place before the word -> audio, timings, phonemes, faults"""
    first = p.index(":") + 2
    step = 240
    said = al[first][1]
    spot = min(range(said - 5000, said, step), key=lambda i: (a[i : i + step] ** 2).mean())
    quiet = 10 * np.log10((a[spot : spot + step] ** 2).mean() / max((a[said:] ** 2).mean(), 1e-9) + 1e-9)
    bad = [] if quiet < -14 else ["no pause before the word"]
    word = a[spot:].copy()
    fade = 480
    word[:fade] *= np.linspace(0, 1, fade) ** 2
    return word, [(c, max(0, x - spot), y - spot) for c, x, y in al[first:]], p[first:], bad


def carrier(k, voice):
    """The voice saying "The word is", to put before a single word when checking it: the recogniser needs a sentence."""
    from convert import assemble, kokoro
    from speak import finish, limits

    p, _ = assemble(kokoro("ðə wɜːd ɪz."))
    a, al = k.run(p, VOICES[voice], 1, CALM, limits(p))
    return finish(a, al, p)[0]


def make(k, hear, line, voice, say=None):
    """The first try without faults, or the one with the fewest. `say` marks a single word: see carrier."""
    from check import faults, heard, stray_start
    from convert import assemble, kokoro
    from speak import finish, limits
    from vowels import lag, reshape, vowel_faults

    name = VOICES[voice]
    best = None
    for n, (speed, timbre, rhythm, joined, long, lead) in enumerate(tries(line, say is not None)):
        cut = []
        if lead is None:
            p, at = assemble(kokoro(line["ipa"]), joined)
            a, al = k.run(p, name, speed, timbre, limits(p, long), rhythm)
        else:
            whole, at = assemble(kokoro(lead + line["ipa"]), joined)
            a, al = k.run(whole, name, speed, timbre, after_lead(limits(whole, long), whole), rhythm)
            a, al, p, cut = without_lead(a, al, whole)
            words = at[len(lead.split()) :]
            at = [i - words[0] for i in words]
        a = reshape(a, al, p, name)
        clip, off = finish(a, al, p)
        bad = cut + faults(a, al, p, name[1] == "f") + stray_start(clip, p)
        if say is None:
            text = hear(clip, 24000)
            far = heard(p, text, line["text"])
        else:
            bad += vowel_faults(a, al, p, name)
            text = hear(np.concatenate([say, clip]), 24000)
            far = heard("ðə wˈɜːd ɪz " + p, text, "The word is " + line["text"])
        if far > 0.1:
            bad.append(f'heard "{text}"')
        if best is None or len(bad) < len(best[1]):
            late = lag(a, al)
            starts = [round(max(0, (al[i][1] - off) / 24000 - late), 2) for i in at]
            best = (clip, bad, {"seconds": round(len(clip) / 24000, 2), "words": starts, "try": n + 1})
        if not bad:
            break
    return best


def save(line, voice, clip, bad, info):
    out = AUDIO / voice / (line["clip"] + ".mp3")
    report = REPORTS / voice / (line["clip"] + ".json")
    out.parent.mkdir(parents=True, exist_ok=True)
    report.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [*"ffmpeg -y -loglevel error -f f32le -ar 24000 -ac 1 -i - -b:a 64k".split(), str(out)],
        input=clip.astype("<f4").tobytes(),
        check=True,
    )
    report.write_text(json.dumps({"ipa": line["ipa"], **info, "faults": bad}, ensure_ascii=False) + "\n")


def load(voice, name):
    raw = subprocess.run(
        [
            *"ffmpeg -loglevel error -i".split(),
            str(AUDIO / voice / f"{name}.mp3"),
            *"-f f32le -ar 24000 -ac 1 -".split(),
        ],
        capture_output=True,
        check=True,
    ).stdout
    return np.frombuffer(raw, "<f4"), json.loads((REPORTS / voice / f"{name}.json").read_text())


def join_pair(line, voice):
    """A pair is its two words' own recordings, one after the other."""
    (a, first), (b, second) = (load(voice, name) for name in line["parts"])
    clip = np.concatenate([a, np.zeros(PAIR_GAP, "float32"), b])
    starts = [first["words"][0], round((len(a) + PAIR_GAP) / 24000 + second["words"][0], 2)]
    info = {"seconds": round(len(clip) / 24000, 2), "words": starts}
    save(line, voice, clip, first["faults"] + second["faults"], info)


def record(args):
    from asr import hear
    from kt import K

    lines = json.loads((Path(__file__).parent / "lines.json").read_text())
    a, b = map(int, args.part.split("/"))
    k = K(threads=1)
    say = {voice: carrier(k, voice) for voice in VOICES}
    for line in [line for line in lines if "parts" not in line][a::b]:
        for voice in VOICES:
            report = REPORTS / voice / (line["clip"] + ".json")
            if args.only and line["clip"] not in args.only:
                continue
            old = json.loads(report.read_text()) if report.exists() else None
            if old and not args.force and old["ipa"] == line["ipa"] and not (args.retry and old["faults"]):
                continue
            clip, bad, info = make(k, hear, line, voice, say[voice] if line["clip"].startswith("word-") else None)
            save(line, voice, clip, bad, info)
            if bad:
                print(voice, "|", line["text"], "|", line["ipa"], "|", bad, flush=True)


def index():
    lines = json.loads((Path(__file__).parent / "lines.json").read_text())
    out = {}
    flagged = 0
    for line in lines:
        entry = {}
        for voice in VOICES:
            if "parts" in line:
                join_pair(line, voice)
            r = json.loads((REPORTS / voice / (line["clip"] + ".json")).read_text())
            assert r["ipa"] == line["ipa"], f"{line['clip']} needs recording again"
            entry[voice] = {"seconds": r["seconds"], "words": r["words"]}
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
