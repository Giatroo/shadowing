"""IPA in, clean clip out. General rules only: nothing here is tuned to a phrase or a voice."""

import numpy as np
from trim import trim_tail

VOW = set("aæɑɒɔəɛɜɪiuʊʌAIWYQᵊ")
STOP = set("ptkbdɡ")
AFF = set("ʧʤ")
VL = set("ptkʧfθsʃ")
MARK = set("ˈˌːʰ")
#: longest the last sound of a phrase may last, in 25 ms frames
END = {
    **{c: 5 for c in "ptk"},
    **{c: 8 for c in "bdɡ"},
    **{c: 6 for c in "sʃfθʧ"},
    **{c: 4 for c in "zvðʒʤ"},
    **{c: 14 for c in "lmnŋ"},
}


def limits(p, long=0):
    body = len(p.rstrip(".,!? "))

    def f(i, c):
        if long and c == "ː" and i > 0 and p[i - 1] in "ɔɑuiɜ":
            return (long, 30)
        if i >= body:
            return (1, 2) if c != " " else (1, 1)
        if i == body - 1 and c == "ʰ":
            return (2, 3)
        if i == body - 2 and p[i + 1] == "ʰ":
            return (3, 4)
        if i == body - 1 and c in END:
            return (2, END[c])
        if c == " " and p[i - 1] not in ",;.":
            return (1, 3)  # no pause unless the text has one
        nx = p[i + 1] if i + 1 < len(p) else ""
        if c in STOP and nx == " ":
            return (3, 5)  # a word-final stop is said, not swallowed
        if c in STOP and nx == "ʰ":
            return (2, 4)
        if c == "ʰ":
            return (1, 2)
        return None

    return f


def finish(a, al, p, sr=24000):
    body = len(p.rstrip(".,!? ")) - 1
    c = p[body]
    end = al[body][2] + int(0.012 * sr)
    # rumble below 50 Hz (Fable has some)
    A = np.fft.rfft(a)
    hz = np.fft.rfftfreq(len(a), 1 / sr)
    A *= np.clip((hz - 30) / 30, 0, 1)
    a = np.fft.irfft(A, len(a))
    b = a[: min(end, len(a))].copy()
    m = int((0.02 if c in STOP or c == "ʰ" else 0.045) * sr)
    b[-m:] *= np.cos(np.linspace(0, np.pi / 2, m)) ** 2
    if c in "lmnŋ" or c in VOW or c == "ː":
        b = trim_tail(b)[: -int(0.2 * sr)]
    h = 120
    q = [(b[i : i + h] ** 2).mean() for i in range(0, len(b) - h, h)]
    s = max(
        0, next(i for i, x in enumerate(q) if x > max(q) * 10**-4.8) * h - int(0.03 * sr)
    )  # start by loudness: the model begins the first sound early
    f = int(0.01 * sr)
    b = b[s:]
    b[:f] *= np.linspace(0, 1, f)
    return np.concatenate([np.zeros(int(0.06 * sr)), b, np.zeros(int(0.2 * sr))]).astype("float32"), s - int(
        0.06 * sr
    )  # and how far the clip starts into the model's audio
