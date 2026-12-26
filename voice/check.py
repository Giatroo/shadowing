"""Automatic checks on one clip. Returns a list of faults; empty = pass."""

import json
import re
from pathlib import Path

import numpy as np
from convert import V as VV
from meas import env, tracks

G = json.load(open(Path(__file__).parent / "models" / "gb_gold.json"))
NUM = {"10": "tˈɛn", "hoo'd": "hˈuːd", "33": "θˈɜːti θɹˈiː", "3": "θɹˈiː", "4": "fˈɔː", "6": "sˈɪks", "1": "wˈʌn"}


def ph(w):
    """A heard word in Kokoro's symbols, or None if the dictionary lacks it."""
    w = w.lower()
    r = NUM.get(w) or G.get(w) or G.get(w.capitalize())
    r = r.get("DEFAULT") if isinstance(r, dict) else r
    return r


def norm(p):
    """Drops what recognition can't tell apart: stress, length marks, spaces."""
    p = re.sub(
        r"[ˈˌʰ .,?!ː']",
        "",
        p.replace("ᵊ", "ə").replace("ɹ", "r").replace("A", "eɪ").replace("ɪ", "i").replace("ʊ", "u"),
    )
    return p.replace("ər", "ə").replace("ɔr", "ɔ")


def dist(a, b):
    """Edit distance."""
    d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        q = d[0]
        d[0] = i
        for j, y in enumerate(b, 1):
            q, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, q + (x != y))
    return d[-1]


NUMBERS = {
    "2": "two",
    "3": "three",
    "4": "four",
    "6": "six",
    "8": "eight",
    "10": "ten",
    "30": "thirty",
    "33": "thirty three",
    "40": "forty",
}


def heard(p, text, target=None):
    """How far the recognised text is from the phonemes p: 0 is the same, .1 about one sound in ten."""
    text = re.sub(r"\d+", lambda m: NUMBERS.get(m[0], m[0]), text)
    ws = re.findall(r"[a-z0-9]+(?:'[a-z]+)*", text.lower())
    t = [ph(w) for w in ws]
    if target and ws == re.findall(r"[a-z0-9]+(?:'[a-z]+)*", target.lower().replace("’", "'").replace("-", " ")):
        return 0
    if None in t:
        if re.sub(r"\W", "", text.lower()) == re.sub(r"\W", "", (target or "").lower()):
            return 0
        return 0.99
    a, b = norm(p), norm(" ".join(t))
    return round(dist(a, b) / len(a), 2)


def hf(a, sr=24000, h=120, w=240):
    """Loudness above 1.8 kHz every 5 ms, where the release of t and k shows."""
    n = (len(a) - w) // h
    s = np.abs(np.fft.rfft(np.stack([a[i * h : i * h + w] for i in range(n)]) * np.hanning(w))) ** 2
    hz = np.fft.rfftfreq(w, 1 / sr)
    return 10 * np.log10(s[:, hz > 1800].sum(1) + 1e-9)


def burst(e, s0, s1):
    """Largest jump in loudness between two samples, in dB."""
    i0, i1 = max(2, s0 // 120 - 18), min(len(e) - 3, s1 // 120 + 3)
    z = e[i0:i1]
    if len(z) < 5:
        return 0
    return max(z[j] - z[max(0, j - 8) : j].min() for j in range(1, len(z)))


def faults(a, al, p, fem):
    """a: raw model audio; al: timings from the model"""
    body = len(p.rstrip(".,!? "))
    out = []
    e = hf(a)
    lv = env(a)
    q = lv < lv.max() - 32
    commas = [(s, z) for c, s, z in al if c in ",;"]
    i = al[0][1] // 120
    end = al[body - 1][1] // 120
    while i < min(end, len(q)):
        if q[i]:
            j = i
            while j < len(q) and q[j]:
                j += 1
            if (j - i) * 5 > 130 and j < end and not any(s // 120 - 30 < j and z // 120 + 30 > i for s, z in commas):
                out.append(f"pause {(j - i) * 5}ms")
            i = j
        else:
            i += 1
    for i, (c, s, z) in enumerate(al[:body]):
        nx = p[i + 1] if i + 1 < len(p) else ""
        if c in "tk" and (i == body - 1 or nx in " ʰ"):
            b = burst(e, s, z + (1200 if i < body - 1 else 300))
            if b < 9:
                out.append(f"weak final {c} at {i} ({b:.0f} dB)")
        if c == " " and p[i - 1] in "ːə" and p[max(0, i - 2)] in "ɔɑ" and p[i + 1 :].lstrip("ˈˌ")[:1] in VV:
            t, f, _ = tracks(a, fem)
            m = (t > s / 24000 - 0.05) & (t < z / 24000 + 0.06)
            f3 = np.nanpercentile(f[m, 2], 15)
            ref = np.nanmedian(f[:, 2])
            if f3 < 0.86 * ref:
                out.append(f"extra r at {i} ({f3 / ref:.2f})")
    return out


def stray_start(clip, p, step=240):
    """Is there a short sound, then quiet, before the first loud vowel or consonant?"""
    sounds = p.lstrip("ˈˌ")
    if sounds[0] == "s" and sounds[1:].lstrip("ˈˌ")[:1] in tuple("ptkbdɡ"):
        return []  # the quiet of a real stop, as in "still"
    level = np.array([10 * np.log10((clip[i : i + step] ** 2).mean() + 1e-9) for i in range(0, len(clip) - step, step)])
    level -= level.max()
    start = level[: int(np.argmax(level > -9))]
    sound = np.flatnonzero(start > -20)
    if len(sound) and (start[sound[0] :] < -30).sum() >= 2:
        return ["stray sound before the start"]
    return []
