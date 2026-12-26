"""When each word starts in a clip whose voice gives no timings.

Kokoro reads the same IPA and does give timings. The two sounds are laid along each other (dynamic time warping), and
the word starts are carried across.
"""

import numpy as np

RATE = 24000
HOP = 240


def features(audio):
    """Mel cepstra every 10 ms, levelled over the clip so that the two voices compare, plus loudness."""
    size = 600
    padded = np.concatenate([np.zeros(size // 2), audio, np.zeros(size)])
    frames = np.stack([padded[i : i + size] for i in range(0, len(audio), HOP)]) * np.hanning(size)
    power = np.abs(np.fft.rfft(frames, 1024)) ** 2
    mel = lambda hz: 2595 * np.log10(1 + hz / 700)  # noqa: E731
    edges = np.linspace(mel(80), mel(8000), 28)
    hz = mel(np.fft.rfftfreq(1024, 1 / RATE))
    bank = np.stack(
        [np.clip(np.minimum((hz - a) / (b - a), (c - hz) / (c - b)), 0, None) for a, b, c in zip(edges, edges[1:], edges[2:])]
    )
    level = np.log(power @ bank.T + 1e-6)
    level = np.maximum(level, level.max() - 12)
    n = np.arange(26)
    cepstra = level @ np.cos(np.pi / 26 * (n[:, None] + 0.5) * n[None, :13])
    out = (cepstra - cepstra.mean(0)) / (cepstra.std(0) + 1e-6)
    change = np.gradient(out, axis=0)
    return np.concatenate([out, 1.5 * change], 1)


def path(a, b):
    """For each frame of a, the frame of b that goes with it."""
    cost = np.sqrt(((a[:, None] - b[None]) ** 2).sum(2))
    total = np.full((len(a) + 1, len(b) + 1), np.inf)
    total[0, 0] = 0
    for i in range(len(a)):
        for j in range(len(b)):
            total[i + 1, j + 1] = cost[i, j] + min(total[i, j], total[i, j + 1] + 0.5, total[i + 1, j] + 0.5)
    i, j, pairs = len(a), len(b), {}
    while i and j:
        pairs.setdefault(i - 1, []).append(j - 1)
        step = np.argmin([total[i - 1, j - 1], total[i - 1, j], total[i, j - 1]])
        i, j = (i - 1, j - 1) if step == 0 else (i - 1, j) if step == 1 else (i, j - 1)
    return np.array([np.median(pairs.get(k, [0])) for k in range(len(a))])


def carry(times, known, new):
    """`times` in the clip `known`, as times in the clip `new`, in seconds."""
    match = path(features(known), features(new))
    return [round(float(np.interp(t * RATE / HOP, np.arange(len(match)), match)) * HOP / RATE, 2) for t in times]
