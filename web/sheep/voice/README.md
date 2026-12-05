# The command recogniser

What the settings' `voice commands` switch and `test recogniser` in the diagnostics popup fetch (`src/voice/recogniser.ts`, `docs/plan-voice.md`). Nothing here is loaded by the game until one of them is used. Built by `scripts/voice-build.sh`, 2026-12-04.

| File | What | From | Licence |
|---|---|---|---|
| `sherpa-onnx-wasm-kws-main.wasm`, `sherpa-onnx-wasm-kws-main.js` | The keyword spotter compiled to WebAssembly (Emscripten 4.0.23), with ONNX Runtime inside | [k2-fsa/sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) v2.0.3, `build-wasm-simd-kws.sh`, starting memory lowered to 128 MB | Apache-2.0 (sherpa-onnx), MIT (ONNX Runtime) |
| `sherpa-onnx-kws.js` | The spotter's own script for a page, unchanged | the same, `wasm/kws/` | Apache-2.0 |
| `sherpa-onnx-wasm-kws-main.data` | The model, as the runtime's file system: `sherpa-onnx-kws-zipformer-gigaspeech-3.3M-2024-01-01`, its 8-bit encoder, decoder and joiner, and `tokens.txt` | the `kws-models` release of sherpa-onnx; trained on GigaSpeech with icefall | Apache-2.0 |
| `tokens.txt` | The model's vocabulary again, for `src/voice/phrases.test.ts` | the same model | Apache-2.0 |

| `kws-worker.js` | Ours: the worker the spotter runs in, so that hearing a command never holds the game's drawing | this repo | the game's own |

The `.wasm` and `.data` are in Git LFS.
