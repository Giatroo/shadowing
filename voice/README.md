# Making the recordings

`record.py` turns the IPA of every line into an MP3 per voice, checks it, and
tries again with other settings when a check fails.

## Set up once

```sh
python3 -m venv .venv && .venv/bin/pip install -r voice/requirements.txt
```

Put these in `voice/models/` (not in git):

| File | From |
| --- | --- |
| `timed.onnx` | `kokoro-v1.0.onnx` from the [kokoro-onnx releases](https://github.com/thewh1teagle/kokoro-onnx/releases), then `python voice/patch_model.py <in> voice/models/timed.onnx` |
| `voices-v1.0.bin` | the same release |
| `gb_gold.json` | [Misaki](https://github.com/hexgrad/misaki/tree/main/misaki/data) |
| `whisper/small.en-{encoder,decoder}.int8.onnx`, `whisper/small.en-tokens.txt` | `sherpa-onnx-whisper-small.en` from the [sherpa-onnx releases](https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models) |

`ffmpeg` must be installed.

## After changing a line

```sh
npx tsx scripts/export-lines.ts          # writes voice/lines.json
.venv/bin/python voice/record.py         # makes only what is new or changed
.venv/bin/python voice/record.py --index # joins the pairs, writes src/content/clips.json
```

Several copies can share the work: `--part 0/3`, `--part 1/3`, `--part 2/3`.

## How it stays true to the IPA

- `convert.py` writes the IPA in Kokoro's symbols. Words tied with ‿ run
  together, so linked speech has no gaps.
- `speak.py` limits how long sounds last. Left alone, Kokoro stretches the last
  sound of a line (look became "looker") and swallows a /t/ before a consonant.
  `patch_model.py` adds those limits, and timings, to the model.
- `vowels.py` makes /ɔː/ and /ɒ/ rounder and further apart. Kokoro says them
  almost alike, with the lips spread; it moves their first two resonances to
  where they usually lie in Southern British speech.
- `record.py` says a single word after "Say it:" and cuts it out, because
  Kokoro adds a syllable to a word on its own ("beenin" for bean). A pair is
  its two words' recordings, joined.
- `check.py` looks for pauses, sounds after the end and missing final
  consonants, and compares what speech recognition hears with the IPA.

What still fails after all tries is listed under `faults` in `voice/reports/`.
Speech recognition also mishears good recordings, so a fault means "worth a
listen", not "wrong". The app always plays the voice that was picked.
