#!/bin/bash
# One-time setup for scripts/avatar/clone-voice.mjs: a Python environment with
# Chatterbox (Resemble AI, MIT licence) in $CHATTERBOX_HOME (default
# ~/.cache/chatterbox), outside the repository. Needs uv and Python 3.11.
#
# The environment is about 1.5 GB and the model weights (downloaded from
# Hugging Face into ~/.cache/huggingface on first use) about 3 GB. After that
# it runs offline; the voice you clone never leaves this machine.
#
# setuptools is pinned below 81 because Chatterbox's watermarker imports
# pkg_resources, which newer setuptools no longer ships. Without it the model
# fails to load with "'NoneType' object is not callable".
set -e
CHATTERBOX_HOME="${CHATTERBOX_HOME:-$HOME/.cache/chatterbox}"
mkdir -p "$CHATTERBOX_HOME"
cd "$CHATTERBOX_HOME"

if [ ! -x .venv/bin/python ]; then
  uv venv --python 3.11 .venv
fi
uv pip install --python .venv/bin/python chatterbox-tts "setuptools<81"

.venv/bin/python -c "import perth; assert perth.PerthImplicitWatermarker; import chatterbox.tts" \
  && echo "OK: Chatterbox ready in $CHATTERBOX_HOME"
