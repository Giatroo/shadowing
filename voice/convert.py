"""The app's IPA (Gimson, stress mark before the syllable) -> Kokoro's symbols (stress mark before the vowel)."""

import re

WEAK = set(
    "ðə ði ə ən ənd əv ət tə tʊ fə fər frəm əs həm hə jə ðəm wəz bət ðət ɪz ɪn ɪt ɪf ðɪs aɪ hiː ʃiː wiː ðeɪ maɪ ðeə baɪ ɒn wʊd kʊd ə ər ɪts jʊ ju bi kən ðən səm wə də fər hɪz ɪm ðeər".split()
)
V = "aæɑɒɔəɛɜɪiuʊʌAIWYQ"


def word(w):
    tail = re.search(r"[.,?!]*$", w).group()
    w = w[: len(w) - len(tail)]
    core = w.replace("ˈ", "").replace("ˌ", "")
    if "ˈ" not in w and "ˌ" not in w and core not in WEAK:
        w = "ˈ" + w
    for a, b in (
        ("eə", "ɛː"),
        ("eɪ", "A"),
        ("aɪ", "I"),
        ("aʊ", "W"),
        ("ɔɪ", "Y"),
        ("əʊ", "Q"),
        ("tʃ", "ʧ"),
        ("dʒ", "ʤ"),
        ("e", "ɛ"),
        ("æ", "a"),
        ("r", "ɹ"),
        ("g", "ɡ"),
        ("’", ""),
    ):
        w = w.replace(a, b)
    w = re.sub(r"([ˈˌ])([^%s]*)(?=[%s])" % (V, V), r"\2\1", w)
    w = re.sub(r"(?<=[tdpbszkɡ])əl(?=z?$)", "ᵊl", w)
    return w + tail


def kokoro(ipa):
    """-> Kokoro text, and where each space-separated word of the IPA starts in it. Words tied with ‿ run together."""
    ws = ["‿".join(ipa.split(" ")[i].split("‿")) for i in range(len(ipa.split(" ")))]
    ws = ["".join(word(p) for p in w.split("‿")) for w in ws]
    for i, w in enumerate(ws[:-1]):
        if w[-1] == "t" and ws[i + 1].lstrip("ˈˌ")[0] not in V:
            ws[i] = w + "ʰ"  # Kokoro drops a t before a consonant unless it is aspirated
    if ws[-1][-1] not in ".?!":
        ws[-1] += "."
    ws[-1] = re.sub(r"([ptk])([.?!])$", r"\1ʰ\2", ws[-1])  # the last stop is released too
    return ws


def assemble(ws, joined=False):
    """Joins words into one string; `joined` also runs a word that ends in a vowel into a following vowel."""
    s, at = "", []
    for i, w in enumerate(ws):
        if i and not (joined and s[-1] in "ːəʰ" and w.lstrip("ˈˌ")[0] in "əɪðaɒʌ"):
            s += " "
        at.append(len(s))
        s += w
    return s, at
