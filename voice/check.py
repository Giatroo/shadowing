"""How far what speech recognition hears is from the IPA."""

import json
import re
from pathlib import Path


G = json.load(open(Path(__file__).parent / "models" / "gb_gold.json"))
NUM = {"10": "tˈɛn", "hoo'd": "hˈuːd", "33": "θˈɜːti θɹˈiː", "3": "θɹˈiː", "4": "fˈɔː", "6": "sˈɪks", "1": "wˈʌn"}


def ph(w):
    """A heard word in Kokoro's symbols, or None if the dictionary lacks it."""
    w = w.lower()
    r = NUM.get(w) or G.get(w) or G.get(w.capitalize())
    r = r.get("DEFAULT") if isinstance(r, dict) else r
    if not r and w.endswith("s") and w[:-1] in G:
        base = ph(w[:-1])
        r = base + ("s" if base[-1] in "ptkfθ" else "z")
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
