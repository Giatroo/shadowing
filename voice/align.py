"""When each word starts in a clip whose voice gives no timings.

Kokoro reads the same IPA and does give timings. The two sounds are laid along each other (dynamic time warping), and
the word starts are carried across.
"""

import numpy as np
from convert import assemble, kokoro

RATE = 24000
HOP = 240
VOWELS = set("aæɑɒɔəɛɜɪiuʊʌAIWYQᵊː")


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
        [
            np.clip(np.minimum((hz - a) / (b - a), (c - hz) / (c - b)), 0, None)
            for a, b, c in zip(edges, edges[1:], edges[2:])
        ]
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


def starts(ruler, voice, ipa, clip):
    """When each word of the IPA starts in the clip, in seconds. `ruler` is Kokoro, `voice` one of its voices."""
    p, at = assemble(kokoro(ipa))
    sound, timings = ruler.run(p, voice)
    late = lag(sound, timings)
    times = [max(0, timings[i][1] / RATE - late) for i in at]
    # Both without the silence around them, so that only speech is matched with speech.
    a, a0 = speech(sound, ipa)
    b, b0 = speech(clip, ipa)
    found = [t + b0 / RATE for t in carry([max(0, t - a0 / RATE) for t in times], a, b)]
    out = []
    for t in found:
        out.append(round(max(t, out[-1] + 0.06) if out else t, 2))  # every word is lit long enough to be seen
    return out


#: Sounds so weak that they can pass for breath
WEAK = "θfhðvsʃz"


def speech(clip, ipa=""):
    """The clip without the silence or breath at its ends, and where it starts, in samples."""
    level = np.array([10 * np.log10((clip[i : i + HOP] ** 2).mean() + 1e-10) for i in range(0, len(clip) - HOP, HOP)])
    level -= level.max()
    sounds = [c for c in ipa if c.isalpha() and c not in "ˈˌː"] or ["θ"]
    first, last = np.flatnonzero(level > -23)[[0, -1]]
    # From the clearly loud part outwards, as far as there is sound, but not far: a breath often comes next to it.
    for _ in range(16 if sounds[0] in WEAK else 5):
        if first and level[first - 1] > -40:
            first -= 1
    for _ in range(18 if sounds[-1] in WEAK else 9):
        if last < len(level) - 1 and level[last + 1] > -42:
            last += 1
    return clip[first * HOP : (last + 2) * HOP], first * HOP
