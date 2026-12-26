"""Moves vowels to where British English has them.

Kokoro's Emma says /ɔː/ almost like /ɒ/: the lips are not rounded, which shows
as resonances (formants) that are too high. This lowers the first two
resonances in the middle of such a vowel, as rounding the lips does, and leaves
its edges, where it meets its neighbours, as they were.
"""

import warnings

import numpy as np
import parselmouth as pm

RATE = 24000
#: Where the first two resonances should be, in Hz, by voice and vowel
#: (after Wells's measurements, F1/F2 599/891 for /ɒ/ and 449/737 for /ɔː/ in men; women's are higher)
TARGETS = {
    "bf_emma": {"ɔː": (490, 850), "ɒ": (640, 1080)},
    "bm_fable": {"ɔː": (445, 735), "ɒ": (580, 930)},
}
VOWELS = set("aæɑɒɔəɛɜɪiuʊʌAIWYQᵊː")
#: Time over which the change comes in and goes out, in seconds
RAMP = 0.045


def formants(audio, female):
    """Times and the first two resonances every 5 ms. The median over several settings keeps the tracker's slips out."""
    sound = pm.Sound(audio.astype(float), RATE)
    ceilings = (4800, 5200, 5600, 6000) if female else (4300, 4600, 5000, 5400)
    times = np.arange(0.02, len(audio) / RATE - 0.02, 0.005)
    tracks = []
    for ceiling in ceilings:
        f = sound.to_formant_burg(
            time_step=0.005, max_number_of_formants=5.5, maximum_formant=ceiling, window_length=0.03
        )
        tracks.append([[f.get_value_at_time(n, t) for n in (1, 2)] for t in times])
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)  # silence has no resonances
        return times, np.nanmedian(np.array(tracks), 0)


def lag(audio, timings):
    """How late the model's timings run in this clip, by matching how loud each sound should be with how loud it is."""
    step = 0.005
    times = np.arange(0, len(audio) / RATE - 0.01, step)
    expected = np.zeros(len(times))
    mark = None
    for symbol, start, end in timings:
        if symbol in "ˈˌ":
            mark = start
            continue
        start, mark = (start if mark is None else mark), None
        level = 1 if symbol in VOWELS else 0.75 if symbol in "lmnŋɹwj" else 0.3 if symbol in "bdɡvzðʒʤsʃfθhʧ" else 0
        expected[int(start / RATE / step) : int(end / RATE / step)] = level
    power = [(audio[max(0, int((t - 0.0075) * RATE)) : int((t + 0.0075) * RATE)] ** 2).mean() for t in times]
    actual = 10 * np.log10(np.array(power) + 1e-10)
    actual = np.clip((actual - actual.max() + 40) / 40, 0, 1)

    def match(late):
        n = round(late / step)
        # Usually about 0.08 s; another value needs a clearly better match.
        return np.corrcoef(np.r_[expected[n:], np.zeros(n)], actual)[0, 1] - 0.8 * abs(late - 0.08)

    return max(np.arange(0.03, 0.2, step), key=match)


def spans(audio, timings, phonemes, names):
    """(name, start, end) of the loud, voiced stretch of every vowel in `names`, in seconds."""
    found = [
        (name, i)
        for i in range(len(phonemes))
        if (name := phonemes[i] + ("ː" if phonemes[i + 1 : i + 2] == "ː" else "")) in names
    ]
    if not found:
        return []
    late = lag(audio, timings)
    pitch = pm.Sound(audio.astype(float), RATE).to_pitch(time_step=0.005, pitch_floor=65, pitch_ceiling=400)
    times = pitch.xs()
    voiced = pitch.selected_array["frequency"] > 0
    level = np.array(
        [10 * np.log10((audio[max(0, int(t * RATE) - 240) : int(t * RATE) + 240] ** 2).mean() + 1e-12) for t in times]
    )
    out = []
    for name, i in found:
        # The time the model gives a stress mark is spent on the vowel after it.
        start = timings[i - 1 if i and phonemes[i - 1] in "ˈˌ" else i][1] / RATE - late
        end = timings[i + len(name) - 1][2] / RATE - late
        near = (times > start - 0.02) & (times < end + 0.03)
        if (near & voiced).any():
            peak = int(np.argmax(np.where(near & voiced, level, -999)))
            good = voiced & near & (level > level[peak] - 9)
            a = b = peak
            while a > 0 and good[a - 1]:
                a -= 1
            while b < len(good) - 1 and good[b + 1]:
                b += 1
            if times[b] - times[a] >= 0.03:
                out.append((name, times[a], times[b]))
                continue
        out.append((name, max(0, start), max(end, start + 0.03)))  # hardly any voice: trust the timings
    return out


def resonator(hz, centre, width):
    """Response of a two-pole resonance, 1 at 0 Hz."""
    r = np.exp(-np.pi * width / RATE)
    z = np.exp(-2j * np.pi * hz / RATE)
    pole = r * np.exp(2j * np.pi * centre / RATE)
    return abs(1 - pole) ** 2 / abs((1 - pole * z) * (1 - np.conj(pole) * z))


def vowel_faults(audio, timings, phonemes, voice):
    """For bare words: is /ɔː/ or /ɒ/ where it should be, and is /iː/ steady rather than gliding in from /e/?"""
    female = voice[1] == "f"
    targets = TARGETS.get(voice, {})
    out = []
    for name, start, end in spans(audio, timings, phonemes, [*targets, "iː"]):
        times, tracks = formants(audio, female)
        middle = (times > start + 0.35 * (end - start)) & (times < start + 0.75 * (end - start))
        f1, f2 = np.nanmedian(tracks[middle], 0)
        if name == "iː":
            if f1 > (480 if female else 450):
                out.append(f"open iː ({f1:.0f} Hz)")
        elif abs(f1 / targets[name][0] - 1) > 0.2 or abs(f2 / targets[name][1] - 1) > 0.25:
            out.append(f"{name} off target ({f1:.0f}/{f2:.0f} Hz)")
    return out


def reshape(audio, timings, phonemes, voice):
    """audio with every vowel that has a target moved to it."""
    targets = TARGETS.get(voice, {})
    vowels = spans(audio, timings, phonemes, targets)
    if not vowels:
        return audio
    times, tracks = formants(audio, voice[1] == "f")
    size, hop = 720, 120
    window = np.hanning(size + 1)[:-1]
    hz = np.fft.rfftfreq(size * 2, 1 / RATE)
    padded = np.concatenate([np.zeros(size), audio, np.zeros(size)])
    out, weight = np.zeros(len(padded)), np.zeros(len(padded))
    for at in range(0, len(padded) - size, hop):
        frame = padded[at : at + size] * window
        now = (at - size / 2) / RATE
        gain = 1.0
        for name, start, end in vowels:
            target = targets[name]
            share = np.clip(min(now - start, end - now) / min(RAMP, (end - start) * 0.3), 0, 1)
            if share <= 0:
                continue
            i = int(np.argmin(abs(times - now)))
            near = tracks[max(0, i - 3) : i + 4]
            near = near[~np.isnan(near).any(1)]
            if not len(near):
                continue
            here = np.median(near, 0)
            share = 0.5 - 0.5 * np.cos(np.pi * share)
            for n, width in ((0, 90), (1, 130)):
                there = here[n] + share * (target[n] - here[n])
                gain = gain * resonator(hz, there, width) / resonator(hz, here[n], width)
        if not np.isscalar(gain):
            # Same loudness after as before.
            spectrum = np.fft.rfft(frame, size * 2)
            changed = np.fft.irfft(spectrum * gain, size * 2)[:size]
            frame = changed * np.sqrt((frame**2).sum() / ((changed**2).sum() + 1e-12))
        out[at : at + size] += frame * window
        weight[at : at + size] += window**2
    result = out / np.maximum(weight, 1e-3)
    assert np.isfinite(result).all()
    return result[size : size + len(audio)].astype("float32")
