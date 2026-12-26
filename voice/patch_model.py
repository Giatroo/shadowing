"""Adds two inputs (lo, hi: min and max frames per phoneme) and one output (dur: frames used, 25 ms each) to the Kokoro model."""

import sys

import onnx
from onnx import TensorProto as T
from onnx import helper as H

m = onnx.load(sys.argv[1])
g = m.graph
C = "/encoder/Clip_output_0"
for n in g.node:
    for i, x in enumerate(n.input):
        if x == C:
            n.input[i] = "dur"
k = next(i for i, n in enumerate(g.node) if C in n.output)
g.node.insert(k + 1, H.make_node("Max", [C, "lo"], ["dur_lo"]))
g.node.insert(k + 2, H.make_node("Min", ["dur_lo", "hi"], ["dur"]))
for x in ("lo", "hi"):
    g.input.append(H.make_tensor_value_info(x, T.FLOAT, [None]))
g.output.append(H.make_tensor_value_info("dur", T.FLOAT, None))
onnx.save(m, sys.argv[2])
