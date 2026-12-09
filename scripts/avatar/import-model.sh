#!/bin/sh
# Installs an avatar-generator export (a T-posed GLB with Mixamo bone names, such as
# MetaPerson's) as the site's character:  npm run avatar:import -- ~/Downloads/model.glb
#   1. fixes the eyes (prepare-model.py; pass a colour as the second argument to change the iris),
#   2. grooms and dresses it (enhance-model.py: hair, beard, hoodie, trousers, sneakers, glasses),
#   3. compresses it into public/avatar/sourav.glb (meshopt geometry, WebP textures up to 1024 px),
#   4. writes the seven body animations for its skeleton into public/avatar/animations/clips.glb.
# Needs uv and npx. Restart the dev server afterwards.
set -e
SRC="$1"
[ -f "$SRC" ] || { echo "Usage: npm run avatar:import -- <model.glb> [#iris-colour]"; exit 1; }
cd "$(dirname "$0")/../.."
TMP="$(mktemp -d)"
uv run -q --python 3.12 --with pillow scripts/avatar/prepare-model.py "$SRC" "$TMP/fixed.glb" --iris "${2:-#3a2416}"
uv run -q --python 3.12 --with numpy --with scipy --with scikit-image --with pillow --with fast-simplification scripts/avatar/enhance-model.py "$TMP/fixed.glb" "$TMP/enhanced.glb"
npx --yes @gltf-transform/cli@4 optimize "$TMP/enhanced.glb" public/avatar/sourav.glb --compress meshopt --texture-compress webp --texture-size 1024 --simplify false --join false --palette false --instance false --flatten false
mkdir -p public/avatar/animations
python3 scripts/avatar/build-clips.py "$TMP/fixed.glb" public/avatar/animations/clips.glb
rm -r "$TMP"
ls -la public/avatar/sourav.glb public/avatar/animations/clips.glb
