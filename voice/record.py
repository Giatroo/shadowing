"""Makes the recordings in public/audio from Google's takes: picks the best take of each line, trims and levels it.

record.py <folder of takes> [--part 0/4] [--only clip-id ...] [--force]     skips lines already made from the same IPA
record.py --index                                                           join the pairs, write src/content/clips.json
"""

import argparse
import json
import re
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).parent.parent
REPORTS = Path(__file__).parent / "reports"
AUDIO = ROOT / "public" / "audio"
RATE = 24000
#: our voices, and the Kokoro voice whose timings are the ruler for each
VOICES = {"erinome": "bf_emma", "algenib": "bm_fable"}
#: For single words with /ɔː/ or /ɒ/: the resonances of a clear one, taken from the voice's own better takes.
CLEAR = {
    "erinome": {"ɔː": (510, 880), "ɒ": (800, 1120)},
    "algenib": {"ɔː": (430, 690), "ɒ": (530, 950)},
}
#: silence between the words of a pair, in seconds
PAIR_GAP = 0.3
#: longest quiet inside a line that has no comma, in seconds
PAUSE = 0.18


def read(path):
    command = ["ffmpeg", "-v", "error", "-i", str(path), *f"-f f32le -ar {RATE} -ac 1 -".split()]
    return np.frombuffer(subprocess.run(command, capture_output=True, check=True).stdout, "<f4").copy()


def finish(speech):
    """Fades, the same loudness for every clip, and a little silence around it."""
    speech = speech - speech.mean()
    size = 480
    power = np.array([(speech[i : i + size] ** 2).mean() for i in range(0, len(speech) - size, size)])
    active = np.sqrt(power[power > power.max() * 0.01].mean())
    gain = min(0.1 / active, 0.84 / abs(speech).max())
    speech = speech * gain
    speech[:240] *= np.linspace(0, 1, 240)
    speech[-1200:] *= np.cos(np.linspace(0, np.pi / 2, 1200)) ** 2
    return np.concatenate([np.zeros(int(0.06 * RATE)), speech, np.zeros(int(0.2 * RATE))]).astype("float32")


def longest_quiet(speech):
    step = 240
    level = np.array([10 * np.log10((speech[i : i + step] ** 2).mean() + 1e-10) for i in range(0, len(speech), step)])
    run = most = 0
    for quiet in level < level.max() - 35:
        run = run + 1 if quiet else 0
        most = max(most, run)
    return most * step / RATE


def judge(line, voice, speech, hear, frame):
    """-> how bad a take is (0 is perfect), what is wrong with it"""
    from check import heard
    from convert import assemble, kokoro
    from meas import vowel

    p, _ = assemble(kokoro(line["ipa"]))
    text = hear(speech, RATE)
    far = heard(p, text, line["text"])
    single = line["clip"].startswith("word-")
    if single and far > 0.1:
        # A word on its own is hard to recognise. It gets a second chance after "The word is".
        again = hear(np.concatenate([frame, np.zeros(2400), speech]), RATE)
        near = heard("ðə wˈɜːd ɪz " + p, again, "The word is " + line["text"])
        if near < 0.1:
            far = near
    faults = [f'heard "{text}"'] if far > 0.1 else []
    bad = min(far, 1)
    if "," not in line["ipa"] and (pause := longest_quiet(speech)) > PAUSE:
        faults.append(f"pause {pause:.2f} s")
        bad += 0.5
    if single:
        found = re.search("[ɑɔiuɜ]ː|[eaəɪ][ɪʊə]|[ɒʌʊɪæe]", line["ipa"])
        sound = vowel(speech, voice == "erinome")
        if found and sound:
            f1, f2, seconds = sound
            if goal := CLEAR[voice].get(found[0]):
                off = abs(f1 / goal[0] - 1) + abs(f2 / goal[1] - 1)
                bad += off
                if off > 0.45:
                    faults.append(f"{found[0]} at {f1:.0f}/{f2:.0f} Hz")
            # Long vowels long and short ones short, so that the pairs differ in that too.
            bad += (-0.4 if len(found[0]) == 2 else 0.4) * min(seconds, 0.4)
    return bad, faults


def save(line, voice, clip, info):
    out = AUDIO / voice / (line["clip"] + ".mp3")
    report = REPORTS / voice / (line["clip"] + ".json")
    out.parent.mkdir(parents=True, exist_ok=True)
    report.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        [*f"ffmpeg -y -v error -f f32le -ar {RATE} -ac 1 -i - -b:a 64k".split(), str(out)],
        input=clip.astype("<f4").tobytes(),
        check=True,
    )
    report.write_text(json.dumps({"ipa": line["ipa"], **info}, ensure_ascii=False) + "\n")


def record(args):
    from align import speech, starts
    from asr import hear
    from kt import K

    lines = json.loads((Path(__file__).parent / "lines.json").read_text())
    a, b = map(int, args.part.split("/"))
    ruler = K(threads=1)
    frame = {voice: speech(ruler.run("ðə wˈɜːd ɪz", kokoro)[0])[0] for voice, kokoro in VOICES.items()}
    for line in [line for line in lines if "parts" not in line][a::b]:
        for voice, kokoro in VOICES.items():
            if args.only and line["clip"] not in args.only:
                continue
            report = REPORTS / voice / (line["clip"] + ".json")
            if report.exists() and not args.force and json.loads(report.read_text())["ipa"] == line["ipa"]:
                continue
            takes = {
                f.stem: speech(read(f), line["ipa"])[0]
                for f in sorted((Path(args.takes) / voice / line["clip"]).glob("*.flac"))
            }
            if not takes:
                print("no takes:", voice, line["clip"])
                continue
            scores = {name: judge(line, voice, take, hear, frame[voice]) for name, take in takes.items()}
            best = min(scores, key=lambda name: (len(scores[name][1]) > 0, scores[name][0]))
            clip = finish(takes[best])
            words = starts(ruler, kokoro, line["ipa"], clip)
            info = {"seconds": round(len(clip) / RATE, 2), "words": words, "take": best, "faults": scores[best][1]}
            save(line, voice, clip, info)
            if scores[best][1]:
                print(voice, "|", line["text"], "|", line["ipa"], "|", scores[best][1], flush=True)


def join_pair(line, voice):
    """A pair is its two words' own recordings, one after the other."""
    (a, first), (b, second) = (
        (read(AUDIO / voice / f"{name}.mp3"), json.loads((REPORTS / voice / f"{name}.json").read_text()))
        for name in line["parts"]
    )
    clip = np.concatenate([a, np.zeros(int(PAIR_GAP * RATE), "float32"), b])
    info = {
        "seconds": round(len(clip) / RATE, 2),
        "words": [first["words"][0], round(len(a) / RATE + PAIR_GAP + second["words"][0], 2)],
        "faults": first["faults"] + second["faults"],
    }
    save(line, voice, clip, info)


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
        if f.stem not in keep or f.parent.name not in VOICES:
            print("unused:", f.relative_to(ROOT))
    print(len(out) * len(VOICES), "recordings,", flagged, "with a fault")


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("takes", nargs="?")
    p.add_argument("--part", default="0/1")
    p.add_argument("--only", nargs="*")
    p.add_argument("--force", action="store_true")
    p.add_argument("--index", action="store_true")
    args = p.parse_args()
    if not args.index and not args.takes:
        p.error("give the folder with the takes, or --index")
    index() if args.index else record(args)
