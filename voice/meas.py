"""Loudness and formant tracks used by check.py."""

import numpy as np
import parselmouth as pm


def env(a, h=120, w=360):
    return np.array([10 * np.log10((a[i * h : i * h + w] ** 2).mean() + 1e-9) for i in range((len(a) - w) // h)])


def tracks(a, fem):
    """times, F1-F3 and pitch every 5 ms"""
    s = pm.Sound(a.astype(float), 24000)
    f = s.to_formant_burg(time_step=0.005, maximum_formant=5500 if fem else 5000, window_length=0.025)
    p = s.to_pitch(time_step=0.005, pitch_floor=60, pitch_ceiling=450)
    t = np.arange(0.03, s.duration - 0.03, 0.005)
    return (
        t,
        np.array([[f.get_value_at_time(k, x) for k in (1, 2, 3)] for x in t]),
        np.array([p.get_value_at_time(x) or np.nan for x in t]),
    )
