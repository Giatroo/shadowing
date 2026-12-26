import numpy as np


def trim_tail(a, sr=24000):
    """Only for clips ending in a vowel, l or nasal: from the last loud voiced frame, keep going until the sound turns into hiss or dies away, and fade out there."""
    w, h = 480, 120
    n = (len(a) - w) // h
    s = np.abs(np.fft.rfft(np.stack([a[i * h : i * h + w] for i in range(n)]) * np.hanning(w))) ** 2
    hz = np.fft.rfftfreq(w, 1 / sr)
    lo = s[:, (hz > 80) & (hz < 3000)].sum(1)
    hi = s[:, hz > 4000].sum(1)
    loud = lo > lo.max() * 10**-2.6
    clear = loud & (hi < lo * 0.03)
    i = np.where(clear if clear.any() else loud)[0][-1]  # some takes are breathy all through
    bad = 0
    while i < n - 1 and lo[i] > lo.max() * 10**-4:
        bad = bad + 1 if hi[i] > lo[i] * 0.05 else 0
        if bad == 3:
            i -= 3
            break
        i += 1
    e = i * h + w // 2
    f = int(0.03 * sr)
    e = min(e, len(a) - 1)
    b = a[: min(len(a), e + f // 2)].copy()
    m = min(f, len(b))
    b[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2
    return np.concatenate([b, np.zeros(int(0.2 * sr))]).astype("float32")
