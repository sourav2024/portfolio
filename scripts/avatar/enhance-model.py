#!/usr/bin/env python3
"""Dresses and grooms an avatar-generator export (MetaPerson) for the site.

    uv run -q --python 3.12 --with numpy --with scipy --with scikit-image --with pillow \
        --with fast-simplification scripts/avatar/enhance-model.py fixed.glb enhanced.glb

The export has the right face but a painted-on buzz cut, a faint beard and a stock
T-shirt. This keeps the face, body, skeleton and face morphs and adds, fitted to them:

  hair     a swept-back quiff with short sides, grown from the painted hairline
  beard    the beard and brows already in the face texture, made as dense as in the
           photographs (their shape is the texture's own, nothing is drawn freehand),
           with a little volume on the jaw
  hoodie   a dark emerald hoodie that follows the T-shirt and arms it replaces
  outfit   charcoal trousers and white sneakers (the original texture, recoloured)
  glasses  a pair of frames in a mesh named "Glasses" (the site hides it unless asked)

Run it on the output of prepare-model.py; compress the result afterwards
(see import-model.sh).
"""
import io
import json
import struct
import sys

import fast_simplification
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

SRC, OUT = sys.argv[1], sys.argv[2]
DEBUG = sys.argv[sys.argv.index("--debug") + 1] if "--debug" in sys.argv else None
SKIP = set(sys.argv[sys.argv.index("--skip") + 1].split(",")) if "--skip" in sys.argv else set()

HAIR = np.array([0.012, 0.011, 0.011])          # linear RGB
HAIR_SHEEN = np.array([0.075, 0.066, 0.060])
EMERALD = np.array([0.008, 0.082, 0.052])       # dark emerald, linear
HEAD_SCALE = 1.06                               # a slightly large head: stylised, and it reads on a phone

# ---------------------------------------------------------------- GLB in and out

DT = {5126: "<f4", 5123: "<u2", 5125: "<u4", 5121: "u1", 5120: "i1", 5122: "<i2"}
NC = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}


class Glb:
    def __init__(self, path):
        with open(path, "rb") as fh:
            fh.read(12)
            n, _ = struct.unpack("<I4s", fh.read(8))
            self.g = json.loads(fh.read(n))
            n, _ = struct.unpack("<I4s", fh.read(8))
            data = fh.read(n)
        self.chunks = [bytearray(data[v.get("byteOffset", 0):v.get("byteOffset", 0) + v["byteLength"]]) for v in self.g["bufferViews"]]

    def _where(self, i):
        a = self.g["accessors"][i]
        view = self.g["bufferViews"][a["bufferView"]]
        dt = np.dtype(DT[a["componentType"]])
        w = dt.itemsize * NC[a["type"]]
        idx = a.get("byteOffset", 0) + np.arange(a["count"])[:, None] * (view.get("byteStride") or w) + np.arange(w)[None, :]
        return a, dt, idx

    def read(self, i):
        a, dt, idx = self._where(i)
        raw = np.frombuffer(self.chunks[a["bufferView"]], dtype=np.uint8)
        return np.ascontiguousarray(raw[idx]).view(dt).reshape(a["count"], NC[a["type"]]).copy()

    def write(self, i, arr):
        a, dt, idx = self._where(i)
        raw = np.frombuffer(self.chunks[a["bufferView"]], dtype=np.uint8)
        raw[idx] = np.ascontiguousarray(arr.astype(dt)).view(np.uint8).reshape(a["count"], -1)
        if "min" in a:
            a["min"], a["max"] = arr.min(0).tolist(), arr.max(0).tolist()

    def view(self, raw, target=None):
        self.chunks.append(bytearray(raw))
        self.g["bufferViews"].append({"buffer": 0, "byteLength": len(raw), **({"target": target} if target else {})})
        return len(self.chunks) - 1

    def accessor(self, arr, ctype, kind, target=None, bounds=False):
        arr = np.ascontiguousarray(arr.astype(DT[ctype]))
        a = {"bufferView": self.view(arr.tobytes(), target), "componentType": ctype, "count": len(arr), "type": kind}
        if bounds:
            a["min"], a["max"] = arr.reshape(len(arr), -1).min(0).tolist(), arr.reshape(len(arr), -1).max(0).tolist()
        self.g["accessors"].append(a)
        return len(self.g["accessors"]) - 1

    def node(self, name):
        return next(n for n in self.g["nodes"] if n.get("name") == name)

    def prim(self, name):
        return self.g["meshes"][self.node(name)["mesh"]]["primitives"][0]

    def image(self, material):
        tex = self.g["materials"][material]["pbrMetallicRoughness"]["baseColorTexture"]["index"]
        im = self.g["images"][self.g["textures"][tex]["source"]]
        return im, Image.open(io.BytesIO(bytes(self.chunks[im["bufferView"]]))).convert("RGB")

    def set_image(self, im, picture, quality=93):
        buf = io.BytesIO()
        picture.save(buf, "JPEG", quality=quality)
        self.chunks[im["bufferView"]] = bytearray(buf.getvalue())
        im["mimeType"] = "image/jpeg"

    def texture(self, picture):
        buf = io.BytesIO()
        picture.save(buf, "PNG")
        self.g["images"].append({"bufferView": self.view(buf.getvalue()), "mimeType": "image/png"})
        self.g["textures"].append({"source": len(self.g["images"]) - 1})
        return len(self.g["textures"]) - 1

    def world(self):
        par = {c: i for i, n in enumerate(self.g["nodes"]) for c in n.get("children", [])}

        def local(n):
            x, y, z, w = n.get("rotation", [0, 0, 0, 1])
            m = np.eye(4)
            m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                                  [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                                  [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(n.get("scale", [1, 1, 1]))
            m[:3, 3] = n.get("translation", [0, 0, 0])
            return m

        def world(i):
            return world(par[i]) @ local(self.g["nodes"][i]) if i in par else local(self.g["nodes"][i])

        return {n["name"]: world(i)[:3, 3] for i, n in enumerate(self.g["nodes"]) if "name" in n}

    def add_mesh(self, name, v, f, n, colour, joints, weights, rough, metal=0.0, parent="AvatarRoot", uv=None, base=None, bump=None):
        g = self.g
        attrs = {
            "POSITION": self.accessor(v, 5126, "VEC3", 34962, bounds=True),
            "NORMAL": self.accessor(n, 5126, "VEC3", 34962),
            "COLOR_0": self.accessor(colour, 5126, "VEC3", 34962),
            "JOINTS_0": self.accessor(joints, 5123, "VEC4", 34962),
            "WEIGHTS_0": self.accessor(weights, 5126, "VEC4", 34962),
        }
        material = {"name": name, "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": metal, "roughnessFactor": rough}}
        if uv is not None:
            attrs["TEXCOORD_0"] = self.accessor(uv, 5126, "VEC2", 34962)
            material["pbrMetallicRoughness"]["baseColorTexture"] = {"index": self.texture(base)}
            material["normalTexture"] = {"index": self.texture(bump), "scale": 1.0}
        g["materials"].append(material)
        g["meshes"].append({"name": name, "primitives": [{"attributes": attrs, "indices": self.accessor(f.reshape(-1, 1), 5125, "SCALAR", 34963), "material": len(g["materials"]) - 1}]})
        g["nodes"].append({"name": name, "mesh": len(g["meshes"]) - 1, "skin": 0})
        self.node(parent).setdefault("children", []).append(len(g["nodes"]) - 1)
        print(f"  {name}: {len(v)} vertices, {len(f)} triangles")

    def save(self, path):
        blob = bytearray()
        for view, chunk in zip(self.g["bufferViews"], self.chunks):
            blob.extend(b"\0" * (-len(blob) % 4))
            view["byteOffset"], view["byteLength"] = len(blob), len(chunk)
            blob.extend(chunk)
        blob.extend(b"\0" * (-len(blob) % 4))
        self.g["buffers"][0]["byteLength"] = len(blob)
        js = json.dumps(self.g, separators=(",", ":")).encode()
        js += b" " * (-len(js) % 4)
        with open(path, "wb") as fh:
            fh.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(js) + 8 + len(blob)))
            fh.write(struct.pack("<I4s", len(js), b"JSON") + js)
            fh.write(struct.pack("<I4s", len(blob), b"BIN\x00") + bytes(blob))


# ---------------------------------------------------------------- helpers

def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def cap(p, a, b, r):
    a, b = np.asarray(a, float), np.asarray(b, float)
    pa, ba = p - a, b - a
    h = np.clip((pa @ ba) / (ba @ ba), 0.0, 1.0)
    return np.linalg.norm(pa - h[:, None] * ba, axis=1) - r


def ell(p, c, r):
    q = (p - np.asarray(c, float)) / np.asarray(r, float)
    k = np.linalg.norm(q, axis=1)
    return (k - 1.0) * min(r)


def _hash(i, j, k, seed):
    n = (i * 374761393 + j * 668265263 + k * 2147483647 + seed * 1274126177) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def noise(p, seed=0):
    """Smooth value noise in 0..1; p is (N, 3)."""
    i = np.floor(p).astype(np.int64)
    f = p - i
    u = f * f * (3 - 2 * f)
    out = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (u[:, 0] if dx else 1 - u[:, 0]) * (u[:, 1] if dy else 1 - u[:, 1]) * (u[:, 2] if dz else 1 - u[:, 2])
                out = out + w * _hash(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
    return out


def fbm(p, octaves=3, seed=0):
    out, amp, total = 0.0, 1.0, 0.0
    for o in range(octaves):
        out = out + amp * noise(p * (2.0 ** o), seed + 17 * o)
        total += amp
        amp *= 0.5
    return out / total


def chunked(fn, p, size=400_000):
    return np.concatenate([fn(p[i:i + size]) for i in range(0, len(p), size)])


def polygonise(fn, lo, hi, h, coarse=4):
    """Marching cubes over a box. The field is sampled coarsely first and finely only near the surface."""
    lo, hi = np.asarray(lo, float), np.asarray(hi, float)
    n = np.ceil((hi - lo) / h).astype(int) + 1
    big = h * coarse
    m = np.ceil((hi - lo) / big).astype(int) + 2
    grid = np.stack(np.meshgrid(*[lo[i] + big * np.arange(m[i]) for i in range(3)], indexing="ij"), -1).reshape(-1, 3)
    rough = chunked(fn, grid).reshape(m)
    idx = [np.minimum(np.round(np.arange(n[i]) / coarse).astype(int), m[i] - 1) for i in range(3)]
    field = rough[np.ix_(*idx)].copy()
    near = np.abs(field) < big * 2.2
    ii = np.argwhere(near)
    field[near] = chunked(fn, lo + ii * h)
    v, f, _, _ = marching_cubes(field, 0.0, spacing=(h, h, h))
    return v + lo, f.astype(np.int64)


def gradient(fn, v, e=0.0015):
    g = np.stack([chunked(fn, v + d) - chunked(fn, v - d) for d in np.eye(3) * e], 1)
    return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)


def keep_faces(v, f, keep):
    f = f[keep[f].all(1)]
    used = np.unique(f)
    remap = -np.ones(len(v), np.int64)
    remap[used] = np.arange(len(used))
    return v[used], remap[f]


def simplify(v, f, target):
    if len(f) <= target:
        return v, f
    v2, f2 = fast_simplification.simplify(v.astype(np.float32), f.astype(np.int32), target_count=int(target), agg=3)
    return v2.astype(np.float64), f2.astype(np.int64)


def outward(v, f, fn):
    """Winds every triangle so it faces down the field's slope (simplifying leaves a few turned over)."""
    face = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    flip = (face * gradient(fn, v[f].mean(1), 0.003)).sum(1) < 0
    f = f.copy()
    f[flip] = f[flip][:, ::-1]
    return f


def components(pos, tris):
    _, inv = np.unique(np.round(pos * 1e5).astype(np.int64), axis=0, return_inverse=True)
    inv = inv.ravel()
    e = np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]]])
    m = coo_matrix((np.ones(len(e)), (inv[e[:, 0]], inv[e[:, 1]])), shape=(inv.max() + 1,) * 2)
    return connected_components(m, directed=False)[1][inv]


def surface_samples(pos, nrm, tris, spacing, extra=None):
    """Points spread over a mesh (about one per spacing squared), with normals and any extra per-vertex values."""
    a, b, c = pos[tris[:, 0]], pos[tris[:, 1]], pos[tris[:, 2]]
    area = 0.5 * np.linalg.norm(np.cross(b - a, c - a), axis=1)
    rng = np.random.default_rng(7)
    count = np.maximum(1, np.round(area / spacing ** 2 + rng.random(len(area)) - 0.5).astype(int))
    t = np.repeat(np.arange(len(tris)), count)
    r1, r2 = np.sqrt(rng.random(len(t))), rng.random(len(t))
    w = np.stack([1 - r1, r1 * (1 - r2), r1 * r2], 1)
    mix = lambda x: (x[tris[t]] * w[:, :, None]).sum(1)
    p, n = mix(pos), mix(nrm)
    p, n = np.concatenate([pos, p]), np.concatenate([nrm, n])
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    more = None if extra is None else np.concatenate([extra, (extra[tris[t]] * w[:, :, None]).sum(1)])
    return p, n, more


def raster(uv, tris, values, size):
    """Paints per-vertex values into texture space. Returns the (size, size, C) map and which texels were covered."""
    out = np.zeros((size, size, values.shape[1]))
    hit = np.zeros((size, size), bool)
    px = uv * size - 0.5
    for t in tris:
        a, b, c = px[t]
        x0, x1 = int(np.floor(min(a[0], b[0], c[0]))), int(np.ceil(max(a[0], b[0], c[0])))
        y0, y1 = int(np.floor(min(a[1], b[1], c[1]))), int(np.ceil(max(a[1], b[1], c[1])))
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, size - 1), min(y1, size - 1)
        if x1 < x0 or y1 < y0:
            continue
        den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(den) < 1e-12:
            continue
        xs, ys = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0, y1 + 1))
        w0 = ((b[1] - c[1]) * (xs - c[0]) + (c[0] - b[0]) * (ys - c[1])) / den
        w1 = ((c[1] - a[1]) * (xs - c[0]) + (a[0] - c[0]) * (ys - c[1])) / den
        w2 = 1 - w0 - w1
        inside = (w0 >= -0.02) & (w1 >= -0.02) & (w2 >= -0.02)
        if inside.any():
            val = w0[inside, None] * values[t[0]] + w1[inside, None] * values[t[1]] + w2[inside, None] * values[t[2]]
            out[ys[inside], xs[inside]] = val
            hit[ys[inside], xs[inside]] = True
    return out, hit


def srgb(c):
    c = np.asarray(c, float)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.clip(c, 0, None) ** (1 / 2.4) - 0.055)


def top4(dense):
    idx = np.argsort(-dense, axis=1)[:, :4]
    w = np.take_along_axis(dense, idx, 1)
    w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
    idx[w == 0] = 0
    return idx.astype(np.uint16), w.astype(np.float32)


# ---------------------------------------------------------------- load

glb = Glb(SRC)
g = glb.g
joint_names = [g["nodes"][j].get("name") for j in g["skins"][0]["joints"]]
JOINT = {n: i for i, n in enumerate(joint_names)}
bone = glb.world()

head = glb.prim("AvatarHead")
hP, hN = glb.read(head["attributes"]["POSITION"]).astype(float), glb.read(head["attributes"]["NORMAL"]).astype(float)
hUV, hF = glb.read(head["attributes"]["TEXCOORD_0"]).astype(float), glb.read(head["indices"]).reshape(-1, 3).astype(np.int64)

eye = 0.5 * (bone["LeftEye"] + bone["RightEye"])
EY, EZ = eye[1], eye[2]
EX = 0.5 * (bone["LeftEye"][0] - bone["RightEye"][0])
U = EX / 0.033                                       # head size against the one the numbers below were tuned on
crown = hP[:, 1].max()
print(f"eyes y {EY:.3f} z {EZ:.3f} half-gap {EX:.4f}, crown {crown:.3f}")

# ---------------------------------------------------------------- face texture: beard, brows, hairline

head_im, head_pic = glb.image(head["material"])
SIZE = head_pic.size[0]
tex = np.asarray(head_pic, float) / 255.0
# Only the face's own UV island is painted (the mouth lining and the like sit on small islands of their own).
_e = np.concatenate([hF[:, [0, 1]], hF[:, [1, 2]]])
_island = connected_components(coo_matrix((np.ones(len(_e)), (_e[:, 0], _e[:, 1])), shape=(len(hP),) * 2), directed=False)[1]
_face = _island == np.bincount(_island).argmax()
hF_face = hF[_face[hF].all(1)]
pos_map, hit = raster(hUV, hF_face, hP, SIZE)
_band = np.abs(hP[:, 1] - (EY - 0.01)) < 0.03
_side = _band & (np.abs(hP[:, 0]) > 0.93 * np.abs(hP[_band, 0]).max())
EAR_Z = hP[_side, 2].max()                           # front edge of the ears
near = distance_transform_edt(~hit, return_indices=True)
dist_px, (iy, ix) = near[0], near[1]
pos_map = pos_map[iy, ix]
painted = dist_px < 6                                # texels on or just beside the mesh's UV islands
X, Y, Z = pos_map[..., 0], pos_map[..., 1], pos_map[..., 2]
lum = tex @ np.array([0.3, 0.59, 0.11])
soft = gaussian_filter(lum, 2.5)
forehead = hit & (np.abs(X) < 0.035 * U) & (Y > EY + 0.038 * U) & (Y < EY + 0.062 * U) & (Z > EZ)
skin_lum = float(np.median(lum[forehead]))
skin_rgb = np.median(tex[forehead], axis=0)
dark = np.clip((skin_lum - soft) / skin_lum, 0, 1)   # how much darker than bare skin: hair, beard, brows
print(f"ear front z {EAR_Z:.3f}")
print(f"skin luminance {skin_lum:.2f}, colour {np.round(skin_rgb, 2)}")

flat = pos_map.reshape(-1, 3)
grain = lambda s, seed: fbm(flat * np.array(s), 3, seed).reshape(SIZE, SIZE)
hair_srgb = srgb(HAIR * 2.2)

# Beard: wherever the texture is already beard-dark on the lower face. The cheek line slopes
# from the sideburn to the corner of the mouth, and it fades out on the neck.
cheek_top = EY + (0.012 - 0.045 * ss(0.0, 0.10 * U, Z)) * U
nose = (np.abs(X) < 0.021 * U) & (Y > EY - 0.047 * U) & (Z > EZ + 0.012 * U)
region = ss(0.0, 0.006, cheek_top - Y) * ss(EY - 0.150 * U, EY - 0.118 * U, Y) * ss(EAR_Z + 0.002, EAR_Z + 0.012, Z) * ~nose
strand = grain((1500, 240, 1500), 3)
patch = grain((260, 200, 260), 5)
beard = region * ss(0.10, 0.30, dark + 0.12 * (patch - 0.5)) * painted
beard_col = hair_srgb[None, None, :] * (0.45 + 2.6 * strand[..., None] ** 2)
alpha = (beard * (0.74 + 0.2 * strand))[..., None]
out = tex * (1 - alpha) + beard_col * alpha

# The export leaves a grey shadow smear on the neck under the jaw; bring it back to skin.
neck = ss(EY - 0.112 * U, EY - 0.150 * U, Y) * ss(-0.02, 0.01, Z) * painted
smear = (neck * ss(0.08, 0.2, dark))[..., None]
neck_skin = skin_rgb * 0.86 * (0.96 + 0.08 * grain((300, 300, 300), 9)[..., None])
out = out * (1 - smear) + neck_skin * smear

# Brows: the texture's own brows, darker and crisper.
brow_region = ss(EY + 0.006 * U, EY + 0.012 * U, Y) * ss(EY + 0.050 * U, EY + 0.042 * U, Y) * (np.abs(X) < 0.060 * U) * (Z > EZ - 0.012 * U)
brow = (brow_region * ss(0.10, 0.26, dark) * painted)[..., None]
brow_col = hair_srgb[None, None, :] * (0.7 + 1.0 * grain((240, 1500, 900), 11)[..., None])
out = out * (1 - 0.58 * brow) + brow_col * 0.58 * brow

# Scalp: how much hair the texture shows there. It marks the real hairline for the hair mesh,
# and the scalp itself is deepened so the short sides read as a fade under it.
face_front = (Z > EZ - 0.035 * U) & (Y < EY + 0.050 * U) & ((np.abs(X) < 0.064 * U) | (Y < cheek_top))
hairness = ss(0.30, 0.52, dark) * (Y > EY - (0.02 + 0.07 * ss(-0.01, -0.07, Z)) * U) * ~face_front
scalp = (hairness * painted)[..., None]
fade = ss(EY - 0.01 * U, EY + 0.075 * U, Y)[..., None]            # lighter towards the ears and nape
scalp_col = hair_srgb[None, None, :] * (0.8 + 0.9 * grain((900, 900, 900), 13)[..., None])
out = out * (1 - scalp) + (out @ np.array([0.3, 0.59, 0.11]))[..., None] * np.array([1.0, 0.95, 0.92]) * scalp     # the export's hair is bluish
out = out * (1 - scalp * (0.62 + 0.3 * fade)) + scalp_col * scalp * (0.62 + 0.3 * fade)

glb.set_image(head_im, Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)))
if DEBUG:
    Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(f"{DEBUG}/head-texture.png")
    Image.fromarray((np.stack([beard, hairness, brow[..., 0]], -1) * 255).astype(np.uint8)).save(f"{DEBUG}/head-masks.png")


def at_vertices(field):
    px = np.clip((hUV * SIZE - 0.5).round().astype(int), 0, SIZE - 1)
    val = field[px[:, 1], px[:, 0]]
    _, inv = np.unique(np.round(hP * 1e5).astype(np.int64), axis=0, return_inverse=True)   # same value across UV seams
    inv = inv.ravel()
    return (np.bincount(inv, val) / np.bincount(inv))[inv]


# A little volume where the beard is, so the jaw is not just painted.
beard_v = at_vertices(gaussian_filter(beard, 7))
hP = hP + hN * (beard_v * 0.0032 * U)[:, None]
glb.write(head["attributes"]["POSITION"], hP)
hair_v = at_vertices(gaussian_filter(hairness, 4))

# ---------------------------------------------------------------- hair

HEAD_J = JOINT["Head"]


def rigid(n, joint):
    j = np.zeros((n, 4), np.uint16)
    j[:, 0] = joint
    w = np.zeros((n, 4), np.float32)
    w[:, 0] = 1
    return j, w


def strand_maps(w=256, h=512):
    """A tiling patch of combed hair: colour and a normal map, strands running up the picture."""
    rng = np.random.default_rng(11)
    u, v = np.meshgrid(np.arange(w) / w, np.arange(h) / h)
    sway = sum(0.5 / (k + 1) * np.sin(2 * np.pi * ((k + 1) * v + rng.random())) for k in range(3))
    height = np.zeros((h, w))
    for _ in range(46):
        f = int(rng.integers(9, 74))
        amp = rng.uniform(0.4, 1.0) / (1 + f / 40)
        drift = int(rng.integers(-2, 3))
        height += amp * np.sin(2 * np.pi * (f * u + drift * v + rng.random()) + 0.25 * f / 9 * sway * 0.3)
    height = (height - height.min()) / (height.max() - height.min())
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * w / 2
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * h / 2
    nrm = np.stack([-gx * 0.034, -gy * 0.034, np.ones_like(gx)], -1)
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
    bump = Image.fromarray(((nrm * 0.5 + 0.5) * 255).astype(np.uint8))
    lit = height ** 2.2
    base = srgb(HAIR[None, None, :] * (0.55 + 1.2 * height[..., None]) + HAIR_SHEEN[None, None, :] * 0.5 * lit[..., None])
    return Image.fromarray((np.clip(base, 0, 1) * 255).astype(np.uint8)), bump


def build_hair():
    sp, sn, sh = surface_samples(hP, hN, hF, 0.0022, hair_v[:, None])
    keep = sp[:, 1] > EY - 0.09 * U
    sp, sn, sh = sp[keep], sn[keep], sh[keep, 0]
    tree = cKDTree(sp)

    def head_field(p):
        d, i = tree.query(p, k=6)
        w = np.exp(-(d / np.maximum(d[:, :1] * 0.6, 0.0025)) ** 2) + 1e-9
        signed = (((p[:, None, :] - sp[i]) * sn[i]).sum(2) * w).sum(1) / w.sum(1)
        return signed, (sh[i] * w).sum(1) / w.sum(1), (sn[i] * w[:, :, None]).sum(1) / w.sum(1)[:, None]

    top_y = crown

    def hair(p, detail=True):
        hd, grow, n = head_field(p)
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        # combed back and a little to one side: strands run in sheets of constant "across"
        across = x + 0.16 * (z - EZ) + 0.05 * (y - top_y)
        a = across + 0.0035 * (fbm(np.stack([x * 40, y * 22, z * 22], 1), 2, 21) - 0.5)
        # clumps with sharp partings between them, and finer strands inside each clump
        lock = np.abs(2 * noise(np.stack([a * 78, y * 8, z * 6.5], 1), 23) - 1) ** 0.8 - 0.45
        fine = np.abs(2 * noise(np.stack([a * 215, y * 13, z * 11], 1), 29) - 1) - 0.5
        # short sides: a thin shell that thickens towards the top of the head
        side_t = (0.0012 + 0.0125 * ss(EY + 0.01 * U, EY + 0.105 * U, y)) * U
        shell = hd - side_t - (0.0012 * fine if detail else 0)
        # the long top: a broad mass over the skull, highest at the front
        q = (p - np.array([0.003, top_y - 0.046 * U, EZ - 0.084 * U])) / (np.array([0.079, 0.056, 0.092]) * U)
        mass = (np.sum(np.abs(q) ** 3.2, axis=1) ** (1 / 3.2) - 1) * 0.056 * U
        q = (p - np.array([0.007, top_y - 0.014 * U, EZ - 0.046 * U])) / (np.array([0.072, 0.037, 0.060]) * U)
        quiff = (np.sum(np.abs(q) ** 2.4, axis=1) ** (1 / 2.4) - 1) * 0.037 * U
        top = smin(mass, quiff, 0.014)
        if detail:
            top = top - (0.0062 * lock + 0.0022 * fine) * U
        top = smax(top, (0.24 - n[:, 1]) * 0.016, 0.018)                               # the long hair is on top of the head only
        f = smin(shell, top, 0.020 * U)
        f = smax(f, (0.5 - grow) * 0.030, 0.004)                                    # only where hair grows
        return smax(f, -hd - 0.004, 0.002)                                          # sealed just under the scalp

    lo = [-0.115 * U, EY - 0.085 * U, EZ - 0.225 * U]
    hi = [0.115 * U, top_y + 0.05 * U, EZ + 0.06 * U]
    v, f = polygonise(hair, lo, hi, 0.0018)
    hd = chunked(lambda p: head_field(p)[0], v)
    v, f = keep_faces(v, f, hd > -0.0012)
    v, f = simplify(v, f, 52000)
    n = gradient(hair, v, 0.0012)
    f = outward(v, f, lambda p: hair(p, False))
    # strands come from a tiling texture laid along the comb direction: back over the top, down the sides
    smooth = gradient(lambda p: hair(p, False), v, 0.004)
    x, y, z = v[:, 0], v[:, 1], v[:, 2]
    side = np.clip(np.abs(smooth[:, 0]), 0, 1) ** 2
    rear = np.clip(-smooth[:, 2], 0, 1) ** 2 * (1 - np.clip(smooth[:, 1], 0, 1))
    u = x + 0.16 * (z - EZ) + 0.05 * (y - top_y) + 0.85 * side * np.sign(x) * (z - EZ)
    w = y - (z - EZ) * np.clip(smooth[:, 1], 0, 1) * (1 - rear)
    uv = np.stack([u / 0.036, w / 0.075], 1)
    # vertex colour: darker roots in the partings and towards the short sides
    relief = hair(v, True) - hair(v, False)
    shade = (0.62 + 0.5 * ss(0.0015, -0.003, relief)) * (0.72 + 0.28 * ss(EY + 0.02 * U, EY + 0.10 * U, y))
    base, bump = strand_maps()
    glb.add_mesh("Hair", v, f, n, np.repeat(shade[:, None], 3, 1), *rigid(len(v), HEAD_J), rough=0.46, uv=uv, base=base, bump=bump)


# ---------------------------------------------------------------- glasses (hidden by the site unless asked for)

def build_glasses():
    # large, squared frames with a double bridge, in a thin gunmetal wire
    r_x, r_y, tube = 0.0262 * U, 0.0212 * U, 0.0013 * U
    zf = EZ + 0.0235 * U
    ear_z = EZ - 0.105 * U
    cy = EY - 0.006 * U

    def frames(p):
        f = np.full(len(p), 1.0)
        for s in (1, -1):
            c = np.array([s * (EX + 0.003 * U), cy, zf])
            q = p - c
            qz = q[:, 2] + 2.4 * q[:, 0] ** 2                               # wrapped slightly round the face
            k = (np.abs(q[:, 0] / r_x) ** 3.6 + np.abs(q[:, 1] / r_y) ** 3.6) ** (1 / 3.6)
            f = np.minimum(f, np.sqrt(((k - 1) * r_y) ** 2 + qz ** 2) - tube)
            hinge = c + np.array([s * (r_x + 0.004 * U), 0.011 * U, -0.006 * U])
            f = smin(f, cap(p, c + np.array([s * r_x * 0.98, 0.011 * U, -0.002 * U]), hinge, tube), 0.0015)
            f = smin(f, cap(p, hinge, [s * 0.084 * U, cy + 0.008 * U, ear_z], tube), 0.0015)
        inner = EX + 0.003 * U - r_x
        for dy in (0.016 * U, 0.004 * U):                                   # top bar and bridge
            f = smin(f, cap(p, [-inner - 0.002, cy + dy, zf + 0.0004], [inner + 0.002, cy + dy, zf + 0.0004], tube * 0.9), 0.0015)
        return f

    v, f = polygonise(frames, [-0.095 * U, cy - 0.032 * U, ear_z - 0.005], [0.095 * U, cy + 0.032 * U, zf + 0.012], 0.0009)
    v, f = simplify(v, f, 8000)
    n = gradient(frames, v, 0.0005)
    f = outward(v, f, frames)
    glb.add_mesh("Glasses", v, f, n, np.tile([0.09, 0.095, 0.105], (len(v), 1)), *rigid(len(v), HEAD_J), rough=0.3, metal=0.6)


# ---------------------------------------------------------------- hoodie

def build_hoodie():
    outfit = glb.prim("outfit")
    oP, oN = glb.read(outfit["attributes"]["POSITION"]).astype(float), glb.read(outfit["attributes"]["NORMAL"]).astype(float)
    oJ, oW = glb.read(outfit["attributes"]["JOINTS_0"]), glb.read(outfit["attributes"]["WEIGHTS_0"]).astype(float)
    oF = glb.read(outfit["indices"]).reshape(-1, 3).astype(np.int64)
    part = components(oP, oF)
    upper = {JOINT[n] for n in joint_names if n.startswith(("Spine", "Neck")) or n.endswith(("Shoulder", "Arm"))}
    main = oJ[np.arange(len(oJ)), oW.argmax(1)]
    is_top = np.zeros(len(oP), bool)
    shirt = np.zeros(len(oP), bool)
    for c in np.unique(part):
        sel = part == c
        if np.isin(main[sel], list(upper)).mean() > 0.5:
            is_top |= sel
            if sel.sum() > 1500:
                shirt |= sel
    print(f"  T-shirt: {int(is_top.sum())} vertices replaced")
    tee_f = oF[shirt[oF].all(1)]

    body = glb.prim("AvatarBody")
    bP, bN = glb.read(body["attributes"]["POSITION"]).astype(float), glb.read(body["attributes"]["NORMAL"]).astype(float)
    bJ, bW = glb.read(body["attributes"]["JOINTS_0"]), glb.read(body["attributes"]["WEIGHTS_0"]).astype(float)
    bF = glb.read(body["indices"]).reshape(-1, 3).astype(np.int64)
    wrist = abs(bone["LeftHand"][0])
    cuff_x = wrist - 0.012
    arm_f = bF[(np.abs(bP[bF][:, :, 0]) < cuff_x + 0.02).all(1)]

    def dense(j, w):
        d = np.zeros((len(j), len(joint_names)))
        np.add.at(d, (np.arange(len(j))[:, None], j), w)
        return d

    tp, tn, tw = surface_samples(oP, oN, tee_f, 0.004, dense(oJ, oW))
    used = np.zeros(len(tp), bool)
    used[np.unique(tee_f)] = True
    used[len(oP):] = True
    # the shirt is cloth with a lining: keep the layer that faces away from the skeleton
    chain = [("Hips", "Spine"), ("Spine", "Spine1"), ("Spine1", "Spine2"), ("Spine2", "Neck")]
    chain += [(f"{s}Shoulder", f"{s}Arm") for s in ("Left", "Right")] + [(f"{s}Arm", f"{s}ForeArm") for s in ("Left", "Right")]
    away = np.zeros((len(tp), 3))
    best = np.full(len(tp), np.inf)
    for a, b in chain:
        a, b = bone[a], bone[b]
        h = np.clip(((tp - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1)
        d = tp - (a + h[:, None] * (b - a))
        closer = np.linalg.norm(d, axis=1) < best
        best[closer], away[closer] = np.linalg.norm(d, axis=1)[closer], d[closer]
    used &= (away * tn).sum(1) > 0
    tp, tn, tw = tp[used], tn[used], tw[used]
    ap, an, aw = surface_samples(bP, bN, arm_f, 0.004, dense(bJ, bW))
    used = np.zeros(len(ap), bool)
    used[np.unique(arm_f)] = True
    used[len(bP):] = True
    ap, an, aw = ap[used], an[used], aw[used]
    tee, arm = cKDTree(tp), cKDTree(ap)

    def smooth_dist(tree, sp, sn, p):
        # distance to the cloth: measured to the surface's own plane where p is over it (smooth),
        # and to the nearest point where p is off its edge (so hems stay rounded)
        d, i = tree.query(p, k=6)
        w = np.exp(-(d / np.maximum(d[:, :1] * 0.7, 0.004)) ** 2) + 1e-9
        plane = (((p[:, None, :] - sp[i]) * sn[i]).sum(2) * w).sum(1) / w.sum(1)
        return np.maximum(plane, d[:, 0] - 0.002)

    hem_y = tp[:, 1].min()
    neck = bone["Neck"]
    shoulder_y = bone["LeftArm"][1]
    chest_z = tp[(np.abs(tp[:, 0]) < 0.05) & (np.abs(tp[:, 1] - (shoulder_y - 0.10)) < 0.02), 2].max()
    back_z = tp[(np.abs(tp[:, 0]) < 0.05) & (np.abs(tp[:, 1] - (shoulder_y - 0.02)) < 0.02), 2].min()
    belly_y = hem_y + 0.13
    belly_z = tp[(np.abs(tp[:, 0]) < 0.05) & (np.abs(tp[:, 1] - belly_y) < 0.02), 2].max()
    print(f"  hem {hem_y:.3f}, wrist {wrist:.3f}, chest z {chest_z:.3f}, back z {back_z:.3f}")

    # hood: a collar that stands round the neck, open at the front, and the hood lying on the upper back
    ring_c = np.array([0.0, neck[1] - 0.004, neck[2] + 0.016])

    def hood(p):
        q = p - ring_c
        tilt = q[:, 1] + 0.55 * q[:, 2]                                   # higher behind the neck, lower at the throat
        rad = np.sqrt((q[:, 0] / 0.094) ** 2 + (q[:, 2] / 0.088) ** 2)
        minor = 0.016 + 0.007 * ss(0.02, -0.06, q[:, 2])
        collar = np.sqrt(((rad - 1) * 0.088) ** 2 + (tilt * 0.8) ** 2) - minor
        collar = collar + 0.010 * ss(0.016, 0.0, np.abs(q[:, 0])) * ss(0.03, 0.07, q[:, 2])       # the two sides meet in a notch
        drop = np.clip((shoulder_y + 0.03 - p[:, 1]) / 0.16, 0, 1)                                    # the hood narrows to a point
        pb = p * np.array([1.0, 1.0, 1.0]) + 0.0
        pb[:, 0] = p[:, 0] / (1.0 - 0.55 * drop ** 1.5)
        bag = ell(pb, [0.0, shoulder_y - 0.052, back_z - 0.004], [0.108, 0.092, 0.027])
        bag = bag + 0.006 * ss(0.014, 0.0, np.abs(p[:, 0])) * (p[:, 2] < back_z + 0.03)                 # folded along the middle
        fold = ell(p, [0.0, shoulder_y + 0.030, back_z + 0.014], [0.090, 0.032, 0.034])
        return smin(smin(collar, bag, 0.03), fold, 0.03)

    string_top_y = neck[1] - 0.052
    strings = [((s * 0.030, string_top_y, chest_z + 0.014), (s * 0.040, string_top_y - 0.125 - 0.012 * (s > 0), chest_z + 0.012)) for s in (1, -1)]

    def string_field(p):
        f = np.full(len(p), 1.0)
        for a, b in strings:
            f = np.minimum(f, cap(p, a, b, 0.0034))
            f = np.minimum(f, cap(p, (b[0], b[1] + 0.004, b[2]), (b[0], b[1] - 0.012, b[2]), 0.0046))
        return f

    def cloth(p, detail=True):
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        ax = np.abs(x)
        dt, da = smooth_dist(tee, tp, tn, p), smooth_dist(arm, ap, an, p)
        # body: sits a little off the T-shirt it replaces; ribbed band at the hem, pocket on the belly
        band = ss(hem_y + 0.055, hem_y + 0.045, y)
        rib = np.sin(np.arctan2(z, x) * 150) if detail else 0
        thick = 0.0085 + 0.0015 * band + (0.0006 * rib * band if detail else 0)
        thick = thick - 0.0022 * ss(0.012, 0.0, np.abs(y - (hem_y + 0.052))) * (1 if detail else 0)    # seam above the band
        pocket_w = 0.118 - 0.045 * ss(belly_y + 0.012, belly_y + 0.062, y)                               # slanted hand openings
        pocket = ss(0.004, -0.004, ax - pocket_w) * ss(hem_y + 0.062, hem_y + 0.070, y) * ss(belly_y + 0.066, belly_y + 0.058, y) * (z > 0)
        body_f = dt - thick - 0.0042 * pocket
        # sleeves: looser than the arm, gathered into a ribbed cuff at the wrist
        to_cuff = cuff_x - ax
        cuff = ss(0.052, 0.040, to_cuff)
        arm_rib = np.sin(np.arctan2(z - bone["LeftHand"][2], y - bone["LeftHand"][1]) * 26) if detail else 0
        sleeve_t = 0.0165 + 0.0035 * ss(0.11, 0.05, to_cuff) * (1 - cuff) - 0.0075 * cuff + (0.0006 * arm_rib * cuff if detail else 0)
        if detail:   # soft folds along the sleeve and across the body
            sleeve_t = sleeve_t + 0.0022 * (fbm(np.stack([ax * 34, y * 14, z * 14], 1), 2, 41) - 0.5) * (1 - cuff)
            body_f = body_f - 0.0030 * (fbm(np.stack([x * 13, y * 26, z * 13], 1), 2, 43) - 0.5) * (1 - band)
        sleeve_f = da - sleeve_t
        f = smin(body_f, sleeve_f, 0.022)
        f = smin(f, hood(p), 0.016)
        f = smax(f, ax - cuff_x, 0.004)
        return f

    def field(p):
        return np.minimum(cloth(p), string_field(p))

    lo = [-(cuff_x + 0.02), hem_y - 0.03, tp[:, 2].min() - 0.085]
    hi = [cuff_x + 0.02, neck[1] + 0.07, tp[:, 2].max() + 0.04]
    v, f = polygonise(field, lo, hi, 0.004)

    def inner(v):
        # the side of the cloth that faces the body is never seen
        dt, i = tee.query(v)
        da, k = arm.query(v)
        behind_tee = ((v - tp[i]) * tn[i]).sum(1) < -0.0015
        behind_arm = ((v - ap[k]) * an[k]).sum(1) < -0.0015
        return np.where(dt < da, behind_tee, behind_arm) & (hood(v) > 0.004) & (string_field(v) > 0.003)

    v, f = keep_faces(v, f, ~inner(v))
    v, f = simplify(v, f, 34000)
    n = gradient(field, v, 0.002)
    f = outward(v, f, lambda p: np.minimum(cloth(p, False), string_field(p)))

    # weights from the nearest cloth and arm skin; the hood must not follow the head
    dt, it = tee.query(v, k=4)
    da, ia = arm.query(v, k=4)
    wt = (tw[it] * (1 / (dt + 0.002))[:, :, None]).sum(1)
    wa = (aw[ia] * (1 / (da + 0.002))[:, :, None]).sum(1)
    wt, wa = wt / wt.sum(1, keepdims=True), wa / wa.sum(1, keepdims=True)
    mix = ss(-0.004, 0.012, dt[:, 0] - da[:, 0] - 0.006)[:, None]         # 0 on the body, 1 on the sleeve
    dense_w = wt * (1 - mix) + wa * mix
    for name in ("Head", "Neck2", "Neck1"):
        dense_w[:, JOINT["Neck"]] += dense_w[:, JOINT[name]]
        dense_w[:, JOINT[name]] = 0
    is_string = string_field(v) < 0.0015
    dense_w[is_string] = 0
    dense_w[is_string, JOINT["Spine2"]] = 1
    joints, weights = top4(dense_w)

    # colour: emerald, a touch darker in the ribbing and folds, pale drawstrings
    x, y, z = v[:, 0], v[:, 1], v[:, 2]
    relief = cloth(v, True) - cloth(v, False)
    weave = fbm(np.stack([x * 55, y * 55, z * 55], 1), 2, 47)
    shade = (0.93 + 0.14 * weave) * (1.0 - 0.28 * ss(0.0, 0.0022, relief))
    colour = EMERALD[None, :] * shade[:, None]
    colour[is_string] = np.array([0.62, 0.64, 0.60])
    glb.add_mesh("Hoodie", v, f, n, colour, joints, weights, rough=0.88)

    # take the T-shirt out of the outfit, and the arm skin the sleeves now cover
    keep = oF[~is_top[oF].any(1)]
    outfit["indices"] = glb.accessor(keep.reshape(-1, 1), 5125, "SCALAR", 34963)
    hidden = (np.abs(bP[bF][:, :, 0]) < cuff_x - 0.02).all(1)
    body["indices"] = glb.accessor(bF[~hidden].reshape(-1, 1), 5125, "SCALAR", 34963)

    # trousers to charcoal, shoes to white: the same texture, recoloured by hue
    im, pic = glb.image(outfit["material"])
    hsv = np.asarray(pic.convert("HSV"), float) / 255.0
    h, s, val = hsv[..., 0] * 360, hsv[..., 1], hsv[..., 2]
    leather = ss(0.22, 0.34, s) * ((h > 8) & (h < 48)) * (val > 0.15)
    denim = ss(0.10, 0.2, s) * ((h > 185) & (h < 265))
    grey = val * 0.52 + 0.035
    rgb = np.asarray(pic, float) / 255.0
    charcoal = np.stack([grey * 0.97, grey * 0.99, grey * 1.04], -1)
    white = np.stack([0.80 + 0.2 * val] * 3, -1) * np.array([1.0, 0.99, 0.97])
    rgb = rgb * (1 - denim[..., None]) + charcoal * denim[..., None]
    rgb = rgb * (1 - leather[..., None]) + white * leather[..., None]
    # the turned-up trouser cuffs are a pale lining in the export; make them the same charcoal
    oUV = glb.read(outfit["attributes"]["TEXCOORD_0"]).astype(float)
    legs = {JOINT[n] for n in joint_names if n.endswith(("Leg", "Foot"))}
    cuffs = np.zeros(len(oP), bool)
    for c in np.unique(part):
        sel = part == c
        if 300 < sel.sum() < 1500 and np.isin(main[sel], list(legs)).mean() > 0.9 and oP[sel, 1].min() > 0.05 and oP[sel, 1].max() < 0.3:
            cuffs |= sel
    if cuffs.any():
        mask, on = raster(oUV, oF[cuffs[oF].all(1)], np.ones((len(oP), 1)), pic.size[0])
        on = gaussian_filter(on.astype(float), 1.5)[..., None]
        lum_c = (rgb @ np.array([0.3, 0.59, 0.11]))[..., None]
        rgb = rgb * (1 - on) + (lum_c * 0.26 + 0.03) * np.array([0.97, 0.99, 1.04]) * on
    glb.set_image(im, Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)))
    if DEBUG:
        Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8)).save(f"{DEBUG}/outfit-texture.png")


# ---------------------------------------------------------------- build

for name, step in (("hair", build_hair), ("glasses", build_glasses), ("hoodie", build_hoodie)):
    if name not in SKIP:
        print(name)
        step()
glb.node("Head")["scale"] = [HEAD_SCALE] * 3
glb.save(OUT)
print(f"wrote {OUT}")
