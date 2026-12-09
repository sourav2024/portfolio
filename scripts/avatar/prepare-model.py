#!/usr/bin/env python3
"""Prepares an avatar-generator export (MetaPerson) for the site.

    uv run -q --with pillow scripts/avatar/prepare-model.py model.glb fixed.glb [--iris "#3a2416"]

Two fixes for the eyes, which otherwise render pale grey: the exported eyeball
texture has an uncoloured iris (the generator tints it in its own viewer), so
the iris is painted the given colour, keeping the texture's own shading, pupil
and rim; and the clear cornea shells are removed. Everything else in the file
is copied untouched. Compress the result afterwards (see package.json,
avatar:import).
"""
import io
import json
import struct
import sys

from PIL import Image

src, out = sys.argv[1], sys.argv[2]
iris = sys.argv[sys.argv.index("--iris") + 1] if "--iris" in sys.argv else "#3a2416"
tint = [int(iris.lstrip("#")[i:i + 2], 16) / 255 for i in (0, 2, 4)]

with open(src, "rb") as fh:
    fh.read(12)
    n, _ = struct.unpack("<I4s", fh.read(8))
    gltf = json.loads(fh.read(n))
    n, _ = struct.unpack("<I4s", fh.read(8))
    data = fh.read(n)

views = gltf["bufferViews"]
chunks = [bytes(data[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]) for v in views]

done = set()
for material in gltf["materials"]:
    if "eyeball" not in material.get("name", "").lower():
        continue
    tex = material.get("pbrMetallicRoughness", {}).get("baseColorTexture")
    if tex is None:
        continue
    image = gltf["images"][gltf["textures"][tex["index"]]["source"]]
    if image["bufferView"] in done:
        continue
    done.add(image["bufferView"])
    im = Image.open(io.BytesIO(chunks[image["bufferView"]])).convert("RGB")
    w, h = im.size
    px = im.load()
    # MetaPerson's eye texture keeps the iris as a strip along the top (its fibres unrolled),
    # above the picture of the eyeball. The strip ends where the rows turn into pale sclera.
    def row_light(y):
        return sum(sum(px[x, y]) for x in range(0, w, 8)) / (3 * 255 * len(range(0, w, 8)))
    end = next((y for y in range(4, h // 2) if row_light(y) > 0.72 and row_light(y + 3) > 0.72), int(h * 0.21))
    for y in range(0, end):
        k = min(1.0, (end - y) / 3.0)
        for x in range(w):
            c = px[x, y]
            lum = (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255
            shade = 0.35 + 1.5 * lum                               # keep the fibres and the dark rim
            new = [min(255, int(255 * t * shade)) for t in tint]
            px[x, y] = tuple(int(c[i] + (new[i] - c[i]) * k) for i in range(3))
    print(f"iris strip painted {iris}: top {end} of {h} rows")
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=92)
    chunks[image["bufferView"]] = buf.getvalue()

# The cornea is a clear shell over each eye. A standard web material still gives a fully
# transparent surface a milky reflection, which washes the iris out, so the shells are dropped.
for node in gltf["nodes"]:
    if "cornea" in node.get("name", "").lower() and "mesh" in node:
        del node["mesh"]
        node.pop("skin", None)
        print("removed", node["name"])

blob = bytearray()
for view, chunk in zip(views, chunks):
    while len(blob) % 4:
        blob.append(0)
    view["byteOffset"], view["byteLength"] = len(blob), len(chunk)
    blob.extend(chunk)
while len(blob) % 4:
    blob.append(0)
gltf["buffers"][0]["byteLength"] = len(blob)
js = json.dumps(gltf, separators=(",", ":")).encode()
js += b" " * (-len(js) % 4)
with open(out, "wb") as fh:
    fh.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(js) + 8 + len(blob)))
    fh.write(struct.pack("<I4s", len(js), b"JSON") + js)
    fh.write(struct.pack("<I4s", len(blob), b"BIN\x00") + bytes(blob))
print(f"wrote {out}")
