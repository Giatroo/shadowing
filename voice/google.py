"""Google's voices, reading our IPA. Needs only Python and ffmpeg, so it can run wherever the key is.

google.py plan <jobs.json> [--takes 3] [--only clip-id ...]    write the requests for voice/lines.json
google.py fetch <jobs.json> <out folder>                       send them, one FLAC per take; skips those already there

The key is read from GOOGLE_API_KEY if set; in our cloud environment the network adds it by itself.
"""

import argparse
import base64
import json
import os
import re
import subprocess
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

VOICES = {"erinome": "en-GB-Chirp3-HD-Erinome", "iapetus": "en-GB-Chirp3-HD-Iapetus"}
URL = "https://texttospeech.googleapis.com/v1/text:synthesize"
WORD = re.compile(r"[A-Za-z']+")


def symbols(ipa):
    """Our IPA in the only symbols Google takes for en-GB. Any other is refused."""
    ipa = re.sub("e(?![ɪə])", "ɛ", ipa).replace("r", "ɹ")
    return re.sub("([iu])(?!ː)", r"\1ː", ipa)


def request(text, ipa, tie=True):
    """The text with a pronunciation for each word, or, with `tie`, for each run of words that are said as one."""
    text = text.replace("’", "'")
    words = list(WORD.finditer(text))
    runs = [run.strip(".,?!").split("‿") for run in ipa.split()]
    if not tie:
        runs = [[word] for run in runs for word in run]
    groups, at = [], 0
    for run in runs:
        first = words[at]
        for piece in run:
            at += 1
            if re.search("[ʒʃ]u$", piece) and at < len(words) and words[at][0] == "you":
                at += 1  # "did you" is one word in the IPA: /dɪdʒu/
        groups.append((first.start(), words[at - 1].end(), symbols("".join(run))))
    assert at == len(words), f"{text} has {len(words)} words, /{ipa}/ {at}"
    # A phrase can have one pronunciation only. The same words said in two ways get a number, which is not spoken.
    ways = {}
    for start, end, said in groups:
        ways.setdefault(text[start:end].lower(), []).append(said)
    out, done, says = "", 0, {}
    for n, (start, end, said) in enumerate(groups):
        phrase = text[start:end]
        if len(set(ways[phrase.lower()])) > 1:
            phrase += str(n + 1)
        out += text[done:start] + phrase
        done = end
        says[phrase.lower()] = said
    return {
        "text": out + text[done:],
        "customPronunciations": {
            "pronunciations": [
                {"phrase": phrase, "phoneticEncoding": "PHONETIC_ENCODING_IPA", "pronunciation": said}
                for phrase, said in says.items()
            ]
        },
    }


def job(name, voice, source, rate=1):
    return {
        "name": name,
        "body": {
            "input": source,
            "voice": {"languageCode": "en-GB", "name": VOICES[voice]},
            "audioConfig": {"audioEncoding": "LINEAR16", "sampleRateHertz": 24000, "speakingRate": rate},
        },
    }


def plan(lines, takes, only=None):
    return [
        job(f"{voice}/{line['clip']}/{take}", voice, request(line["text"], line["ipa"]))
        for line in lines
        if "parts" not in line and (not only or line["clip"] in only)
        for voice in VOICES
        for take in range(1, takes + 1)
    ]


def fetch(job, out):
    path = Path(out) / f"{job['name']}.flac"
    if path.exists():
        return None
    key = os.environ.get("GOOGLE_API_KEY")
    headers = {"Content-Type": "application/json", **({"X-Goog-Api-Key": key} if key else {})}
    for wait in (3, 10, 30, None):
        try:
            call = urllib.request.Request(URL, json.dumps(job["body"]).encode(), headers)
            sound = base64.b64decode(json.load(urllib.request.urlopen(call, timeout=60))["audioContent"])
            break
        except urllib.error.HTTPError as error:
            if error.code not in (429, 500, 503) or wait is None:
                return f"{job['name']}: {error.code} {error.read().decode(errors='replace')[:300]}"
        except OSError as error:
            if wait is None:
                return f"{job['name']}: {error}"
        time.sleep(wait)
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_suffix(".part")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", "-", "-f", "flac", str(part)], input=sound, check=True)
    part.rename(path)
    return None


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("what", choices=["plan", "fetch"])
    parser.add_argument("jobs")
    parser.add_argument("out", nargs="?")
    parser.add_argument("--takes", type=int, default=3)
    parser.add_argument("--only", nargs="*")
    args = parser.parse_args()
    if args.what == "plan":
        lines = json.loads((Path(__file__).parent / "lines.json").read_text())
        jobs = plan(lines, args.takes, args.only)
        Path(args.jobs).write_text(json.dumps(jobs, ensure_ascii=False))
        print(len(jobs), "requests,", sum(len(j["body"]["input"]["text"]) for j in jobs), "characters")
    else:
        jobs = json.loads(Path(args.jobs).read_text())
        with ThreadPoolExecutor(4) as pool:
            failed = [error for error in pool.map(lambda j: fetch(j, args.out), jobs) if error]
        print(len(jobs) - len(failed), "of", len(jobs), "there")
        print("\n".join(failed))
