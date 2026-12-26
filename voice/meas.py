"""Resonances of a vowel, used by record.py to compare takes."""

import warnings

import numpy as np
import parselmouth as pm

RATE = 24000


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


def vowel(audio, female):
    """The first two resonances (Hz) in the later part of a single word's vowel, and how long its voice lasts (s)."""
    pitch = pm.Sound(audio.astype(float), RATE).to_pitch(time_step=0.005, pitch_floor=65, pitch_ceiling=400)
    at = pitch.xs()
    voiced = pitch.selected_array["frequency"] > 0
    power = [(audio[max(0, int(t * RATE) - 240) : int(t * RATE) + 240] ** 2).mean() for t in at]
    level = 10 * np.log10(np.array(power) + 1e-12)
    good = voiced & (level > level[voiced].max() - 12) if voiced.any() else voiced
    if good.sum() < 6:
        return None
    first = last = int(np.argmax(np.where(good, level, -999)))
    while first and good[first - 1]:
        first -= 1
    while last < len(good) - 1 and good[last + 1]:
        last += 1
    start, end = at[first], at[last]
    times, tracks = formants(audio, female)
    part = tracks[(times > start + 0.45 * (end - start)) & (times < start + 0.8 * (end - start))]
    part = part[~np.isnan(part).any(1)]
    return (*np.median(part, 0), end - start) if len(part) else None
