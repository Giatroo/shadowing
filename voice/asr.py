"""Speech recognition (Whisper small.en through sherpa-onnx), used only to check recordings."""

from pathlib import Path

import numpy as np
import sherpa_onnx

D = str(Path(__file__).parent / "models" / "whisper" / "small.en-")
R = sherpa_onnx.OfflineRecognizer.from_whisper(
    encoder=D + "encoder.int8.onnx",
    decoder=D + "decoder.int8.onnx",
    tokens=D + "tokens.txt",
    num_threads=1,
    language="en",
)


def hear(a, sr):
    a = np.concatenate([np.zeros(sr // 2), a, np.zeros(sr // 2)]).astype("float32")
    s = R.create_stream()
    s.accept_waveform(sr, a)
    R.decode_stream(s)
    return s.result.text.strip()
