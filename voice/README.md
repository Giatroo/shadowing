# Making the recordings

The voices are Google's `en-GB-Chirp3-HD-Erinome` and `en-GB-Chirp3-HD-Algenib`.
They read our IPA. Everything is recorded once, so the site needs no key.

`google.py` asks for several takes of each line. `record.py` picks the best
take, trims it, sets its loudness and finds when each word starts.

## After changing a line

```sh
npx tsx scripts/export-lines.ts                                    # writes voice/lines.json
python3 voice/google.py plan jobs.json --only the-clip another-clip # leave --only out for all
python3 voice/google.py fetch jobs.json takes                      # needs the key, see below
.venv/bin/python voice/record.py takes                             # makes only what is new or changed
.venv/bin/python voice/record.py --index                           # joins the pairs, writes src/content/clips.json
```

Several copies of `record.py` can share the work: `--part 0/3`, `--part 1/3`,
`--part 2/3`. To choose again from new takes of a line that did not change, add
`--force`.

`fetch` needs only Python and `ffmpeg`, so it can run on another machine. It
reads the Google Cloud key from `GOOGLE_API_KEY`. Never commit a key.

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

## How it stays true to the IPA

- `google.py` sends a pronunciation for every word. Words tied with ‿ go in as
  one phrase, so linked speech has no gaps. Google refuses some of our symbols;
  `symbols()` writes them its way.
- `record.py` compares what speech recognition hears with the IPA (`check.py`)
  and looks for pauses. For single words it also measures the vowel (`meas.py`),
  so that pairs such as not and nought are as far apart as the takes allow.
- `align.py` finds the word starts, for highlighting. Google gives no timings,
  but Kokoro does, so Kokoro reads the same IPA and serves as a ruler. Nobody
  hears it.

What is still wrong with the best take is listed under `faults` in
`voice/reports/`. Speech recognition also mishears good recordings, so a fault
means "worth a listen", not "wrong".
