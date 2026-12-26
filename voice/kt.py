"""Runs the patched Kokoro model on phonemes."""

from pathlib import Path

import numpy as np
import onnxruntime as rt
from kokoro_onnx.config import DEFAULT_VOCAB as VOCAB


class K:
    def __init__(s, threads=2, home=Path(__file__).parent / "models"):
        o = rt.SessionOptions()
        o.intra_op_num_threads = threads
        s.s = rt.InferenceSession(str(home / "timed.onnx"), o, providers=["CPUExecutionProvider"])
        s.v = np.load(home / "voices-v1.0.bin")

    def run(s, p, voice, speed=1.0, timbre=None, limits=None, rhythm=None):
        """-> audio (24 kHz), [(phoneme,start,end)] in samples. limits(i,ph)->(lo,hi) frames

        Kokoro has a style for each length of text. Its first half shapes the sound and its second half the timing;
        `timbre` and `rhythm` choose them separately, None meaning the one for this text's own length.
        """
        assert all(c in VOCAB for c in p), [c for c in p if c not in VOCAB]
        n = len(p)
        lo = np.zeros(n + 2, np.float32)
        hi = np.full(n + 2, 1000, np.float32)
        if limits:
            for i, c in enumerate(p):
                r = limits(i, c)
                if r:
                    lo[i + 1], hi[i + 1] = r
        styles = s.v[voice].reshape(-1, 256)
        style = [styles[n - 1 if timbre is None else timbre][:128], styles[n - 1 if rhythm is None else rhythm][128:]]
        a, d = s.s.run(
            None,
            {
                "tokens": np.array([[0, *[VOCAB[c] for c in p], 0]], dtype=np.int64),
                "style": np.concatenate(style).reshape(1, -1).astype(np.float32),
                "speed": np.array([speed], np.float32),
                "lo": lo,
                "hi": hi,
            },
        )
        a = a.squeeze()
        d = np.asarray(d).reshape(-1)
        e = np.cumsum(d)
        u = len(a) / e[-1]
        return a, [(c, int((e[i]) * u), int(e[i + 1] * u)) for i, c in enumerate(p)]
