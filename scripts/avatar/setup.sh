#!/bin/bash
# One-time setup for scripts/avatar/voice.mjs: a Python environment with
# kokoro-onnx, and the Kokoro voice model (about 340 MB), in $KOKORO_HOME
# (default ~/.cache/kokoro), outside the repository.
#
# Kokoro-82M is Apache-2.0 and kokoro-onnx is MIT. Everything runs offline
# once this has finished. Needs Python 3.10 to 3.12 (uv picks one for you).
set -e
KOKORO_HOME="${KOKORO_HOME:-$HOME/.cache/kokoro}"
REL=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
mkdir -p "$KOKORO_HOME/models"
cd "$KOKORO_HOME"

if [ ! -x .venv/bin/python ]; then
  if command -v uv >/dev/null; then
    uv venv --python 3.12 .venv
    uv pip install --python .venv/bin/python kokoro-onnx soundfile
  else
    python3 -m venv .venv
    .venv/bin/pip install --quiet kokoro-onnx soundfile
  fi
fi

for f in kokoro-v1.0.onnx voices-v1.0.bin; do
  [ -s "models/$f" ] || curl -fL --progress-bar -o "models/$f" "$REL/$f"
done

.venv/bin/python -c "import kokoro_onnx, soundfile" && echo "OK: Kokoro ready in $KOKORO_HOME"
