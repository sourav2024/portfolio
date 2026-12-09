#!/usr/bin/env python3
"""Sculpts the Meet Sourav character and writes it as a rigged GLB.

    uv run --with numpy --with scikit-image scripts/avatar/build-character.py out.glb

Nothing here is a primitive placed next to another primitive. Every part is a
signed distance field: shapes are blended into one surface (so the nose grows
out of the face and the sleeve out of the shoulder), then turned into a mesh
with marching cubes. The beard, moustache, brows and the short sides of the
hair are shells grown from the face surface itself, which is why they follow
the jaw. The mouth is sculpted open and then closed, so the mesh has a real
mouth cavity for the visemes to open.

The result has: a skeleton (Mixamo-style bone names), skin weights, vertex
colours, the Oculus viseme morph targets, eyeBlinkLeft/Right, and the seven
animation clips the site looks for. It is drawn from reference photographs by
eye, in code. It is a stylised character, not a scan.
"""
import json
import struct
import sys

import numpy as np
from skimage import measure

OUT = sys.argv[1] if len(sys.argv) > 1 else "sourav.raw.glb"
DETAIL = float(sys.argv[2]) if len(sys.argv) > 2 else 1.0   # >1 = coarser and faster, for previews


# ───────────────────────────── distance-field toolkit ─────────────────────────────

def V(*a):
    return np.array(a, dtype=np.float64)


def length(v):
    return np.sqrt((v * v).sum(-1))


def ell(p, c, r):
    """Ellipsoid, accurate near its surface."""
    c, r = V(*c), V(*r)
    q = (p - c) / r
    k0, k1 = length(q), length(q / r)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def cap(p, a, b, ra, rb=None):
    """Capsule from a to b, optionally tapered."""
    a, b = V(*a), V(*b)
    rb = ra if rb is None else rb
    pa, ba = p - a, b - a
    h = np.clip((pa @ ba) / (ba @ ba), 0, 1)
    return length(pa - h[..., None] * ba) - (ra + (rb - ra) * h)


def rbox(p, c, h, r):
    q = np.abs(p - V(*c)) - V(*h) + r
    return length(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def lin(c):
    """sRGB hex to linear RGB."""
    c = c.lstrip("#")
    v = np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4)


def wobble(p, f, seed=0.0):
    """Cheap smooth noise in -1..1."""
    x, y, z = p[..., 0] * f, p[..., 1] * f, p[..., 2] * f
    return (np.sin(x * 1.0 + 1.7 * np.sin(y * 0.9 + seed) + seed)
            * np.sin(y * 1.3 + 1.3 * np.sin(z * 1.1 + 2 * seed))
            * np.sin(z * 0.8 + 1.9 * np.sin(x * 1.2 + 3 * seed) + 0.5))


def polygonise(fn, lo, hi, h):
    """Marching cubes over a box. Returns vertices, triangles and normals taken from the field itself."""
    h *= DETAIL
    lo, hi = V(*lo), V(*hi)
    n = np.ceil((hi - lo) / h).astype(int) + 1
    ax = [lo[i] + h * np.arange(n[i]) for i in range(3)]
    g = np.stack(np.meshgrid(*ax, indexing="ij"), -1).reshape(-1, 3)
    vol = np.concatenate([fn(c) for c in np.array_split(g, max(1, len(g) // 400000))]).reshape(n)
    v, f, _, _ = measure.marching_cubes(vol, 0.0, spacing=(h, h, h))
    v = v + lo
    return v, f.astype(np.uint32), gradient(fn, v), h


def gradient(fn, v, e=0.0012):
    g = np.stack([fn(v + d) - fn(v - d) for d in (V(e, 0, 0), V(0, e, 0), V(0, 0, e))], -1)
    return g / np.maximum(length(g)[:, None], 1e-9)


def fix_winding(v, f, nrm):
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
    if (fn * nrm[f[:, 0]]).sum(-1).mean() < 0:
        f = f[:, ::-1].copy()
    return f


def keep_faces(v, f, keep_vertex):
    """Drops triangles whose three vertices are all unwanted, then unused vertices."""
    f = f[keep_vertex[f].any(-1)]
    used = np.zeros(len(v), bool)
    used[f] = True
    remap = np.cumsum(used) - 1
    return used, remap[f].astype(np.uint32)


# ──────────────────────────────────── skeleton ────────────────────────────────────

ARM_OUT = np.radians(35)        # sculpted with the arms held away from the body, so sleeve and torso stay separate
UPPER, FORE, HAND = 0.275, 0.25, 0.17


def arm_dir(s):
    return V(s * np.sin(ARM_OUT), -np.cos(ARM_OUT), 0.0)


JOINTS = {
    "Hips": (None, V(0, 0.95, 0)),
    "Spine": ("Hips", V(0, 1.08, 0)),
    "Chest": ("Spine", V(0, 1.25, 0)),
    "Neck": ("Chest", V(0, 1.50, -0.02)),
    "Head": ("Neck", V(0, 1.585, -0.012)),
}
for side, s in (("Left", 1), ("Right", -1)):
    sh = V(s * 0.185, 1.435, -0.01)
    el = sh + arm_dir(s) * UPPER
    wr = el + arm_dir(s) * FORE
    JOINTS[side + "Arm"] = ("Chest", sh)
    JOINTS[side + "ForeArm"] = (side + "Arm", el)
    JOINTS[side + "Hand"] = (side + "ForeArm", wr)
    JOINTS[side + "UpLeg"] = ("Hips", V(s * 0.095, 0.92, 0))
    JOINTS[side + "Leg"] = (side + "UpLeg", V(s * 0.10, 0.50, 0.005))
    JOINTS[side + "Foot"] = (side + "Leg", V(s * 0.10, 0.085, -0.01))
BONES = list(JOINTS)
J = {k: v[1] for k, v in JOINTS.items()}


# ───────────────────────────────────── the head ─────────────────────────────────────
# Head-local coordinates: origin at the middle of the head, metres, facing +Z.

HEAD_SCALE = 1.12                                            # a slightly large head: stylised, and it reads on a phone
HC = V(0, 1.543 + 0.122 * HEAD_SCALE, 0.0)
EYE = [V(s * 0.0325, 0.009, 0.0600) for s in (1, -1)]      # eyeball centres (left, right)
EYE_R, EYE_W, EYE_H = 0.0128, 0.0168, 0.007                # ball radius; half width and half height of the opening
LID_DROP = 0.0013
MOUTH_HALF, MOUTH_OPEN = 0.0245, 0.016                       # half width; how far the sculpt's mouth is open


def skull(q):
    d = ell(q, (0, 0.035, -0.007), (0.0765, 0.088, 0.094))
    d = smin(d, ell(q, (0, -0.03, 0.016), (0.063, 0.082, 0.073)), 0.03)
    d = smin(d, ell(q, (0, -0.096, 0.047), (0.036, 0.025, 0.029)), 0.03)              # chin
    for s in (1, -1):
        d = smin(d, ell(q, (s * 0.0445, -0.07, 0.0), (0.02, 0.03, 0.036)), 0.03)       # angle of the jaw
        d = smin(d, ell(q, (s * 0.045, -0.014, 0.048), (0.021, 0.019, 0.021)), 0.026)  # cheekbone
    return d


def face(q):
    """Skin without eye openings, ears or neck: the surface hair, brows and beard grow from."""
    d = skull(q)
    d = smin(d, ell(q, (0, 0.031, 0.0735), (0.05, 0.0105, 0.0135)), 0.02)             # brow ridge
    n = cap(q, (0, 0.024, 0.083), (0, -0.028, 0.1025), 0.0092, 0.011)                 # bridge
    n = smin(n, ell(q, (0, -0.0335, 0.1045), (0.0132, 0.0112, 0.0122)), 0.008)        # tip
    for s in (1, -1):
        n = smin(n, ell(q, (s * 0.0135, -0.0385, 0.093), (0.0092, 0.0078, 0.0098)), 0.006)  # nostril wings
    d = smin(d, n, 0.013)
    d = smin(d, ell(q, (0, -0.0595, 0.0805), (0.0245, 0.0072, 0.0098)), 0.007)        # upper lip
    d = smin(d, ell(q, (0, -0.0728, 0.0785), (0.0205, 0.0082, 0.0102)), 0.007)        # lower lip
    for s in (1, -1):                                                                   # the hollow under each nostril
        d = smax(d, -ell(q, (s * 0.006, -0.0415, 0.1), (0.0042, 0.003, 0.006)), 0.003)
    return d


def skin_closed(q):
    d = face(q)
    for s, e in zip((1, -1), EYE):
        opening = ell(q, (e[0] - s * 0.0005, e[1] - LID_DROP, 0.0715), (EYE_W, EYE_H, 0.0125))
        d = smax(d, -opening, 0.0025)
        sheared = q + np.stack([0.3 * s * (q[..., 2] + 0.012), 0 * q[..., 1], 0 * q[..., 2]], -1)   # ears angle out toward the back
        ear = ell(sheared, (s * 0.079, -0.008, -0.012), (0.0085, 0.0295, 0.0175))
        ear = smax(ear, -ell(q, (s * 0.0875, -0.006, -0.008), (0.005, 0.017, 0.0085)), 0.004)
        d = smin(d, ear, 0.008)
    d = smin(d, cap(q, (0, -0.07, -0.02), (0, -0.235, -0.032), 0.05, 0.056), 0.03)    # neck
    return d


def slit(x):
    return -0.0665 + 0.003 * np.clip(x / MOUTH_HALF, -1.3, 1.3) ** 2


def jaw_drop(q):
    """How much of the mouth-open movement a point below the lip line takes, 0..1."""
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    spread = (1 - ss(0.03, 0.062, np.abs(x))) * ss(-0.005, 0.045, z) * ss(-0.155, -0.118, y)
    deep = ss(0.0, 0.03, slit(x) - y)
    lip = np.clip(1 - (x / MOUTH_HALF) ** 2, 0, 1)
    return (deep + (1 - deep) * lip) * spread


def lip_gap(q):
    x, z = q[..., 0], q[..., 2]
    spread = (1 - ss(0.03, 0.062, np.abs(x))) * ss(-0.005, 0.045, z)
    return MOUTH_OPEN * np.clip(1 - (x / MOUTH_HALF) ** 2, 0, 1) * spread


def close_mouth(q):
    """Open-mouth position to closed-mouth position, for points below the lips."""
    c = q.copy()
    for _ in range(6):
        c[..., 1] = q[..., 1] + MOUTH_OPEN * jaw_drop(c)
    c[..., 1] = np.minimum(c[..., 1], np.maximum(slit(q[..., 0]), q[..., 1]))
    return c


def is_lower(q):
    return q[..., 1] < slit(q[..., 0]) - 0.5 * lip_gap(q) - 1e-6


def mouth_open(fn):
    """Wraps a closed-mouth field so that it is evaluated with the mouth open."""
    def opened(q):
        lower = is_lower(q)
        c = np.where(lower[..., None], close_mouth(q), q)
        ys = slit(q[..., 0])
        gap = np.maximum(q[..., 1] - ys, (ys - lip_gap(q)) - q[..., 1])     # negative inside the opening
        return np.maximum(fn(c), -gap)
    return opened


def to_closed(v):
    return np.where(is_lower(v)[:, None], close_mouth(v), v)


def yaw_deg(q):
    return np.degrees(np.arctan2(np.abs(q[..., 0]), q[..., 2]))


def hairline(q):
    """Height of the hairline around the head, by direction: forehead, temple, sideburn, over the ear, nape."""
    t = yaw_deg(q)
    y = np.interp(t, [0, 28, 44, 56, 66, 74, 83, 90, 108, 122, 150, 180],
                  [0.083, 0.082, 0.074, 0.05, 0.022, -0.006, -0.006, 0.03, 0.03, -0.04, -0.058, -0.062])
    return y + 0.0025 * np.sin(q[..., 0] * 260) * np.sin(q[..., 2] * 190 + 1)


def hair_field(q):
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    base = skull(q)
    above = y - hairline(q)
    m = ss(0.0, 0.014, above)
    # Short sides and back: a thin layer that thickens upward, fading to nothing at the hairline.
    t = (0.002 + 0.0055 * ss(0.0, 0.075, above)) * m - (1 - m) * 0.004
    short = smax(base - t, -(base + 0.006), 0.002)
    # The quiff: a tall, flat-topped mass rising straight from the forehead and swept back.
    top = 0.116 + 0.02 * ss(-0.02, 0.06, z) - 0.034 * ss(-0.005, -0.09, z) - 0.03 * (x / 0.075) ** 2
    mass = rbox(q, (0.002, 0.105, -0.002), (0.0715, 0.075, 0.083), 0.05)
    mass = smax(mass, y - (top + 0.02), 0.02)
    # Combed strands: ridges that run up the front and back over the top, wandering a little.
    u = x + 0.010 * np.sin(z * 31 + 1.1) * ss(0.09, 0.13, y) + 0.004 * np.sin(y * 55 + x * 20)
    ridges = np.abs(np.sin(u * 330 + 0.9 * np.sin(z * 47))) * 0.6 + np.abs(np.sin(u * 141 + 2.0)) * 0.4
    mass = mass + 0.003 * (ridges - 0.5) * ss(0.045, 0.075, y + 0.5 * np.maximum(-z, 0))
    mass = smax(mass, -(base + 0.004), 0.004)
    mass = np.maximum(mass, 0.07 - y - 0.45 * np.maximum(0.03 - z, 0))                       # never below the hairline
    return smin(short, mass, 0.012)


def beard_mask(q):
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    t = yaw_deg(q)
    top = np.interp(t, [0, 16, 26, 40, 54, 66, 76, 86], [-0.0465, -0.047, -0.052, -0.047, -0.03, -0.008, 0.012, 0.012])
    top = top + 0.0018 * np.sin(x * 300 + z * 170)
    m = ss(0.0, 0.009, top - y) * ss(-0.134, -0.119, y) * ss(90, 82, t)
    lips = ((x / 0.0295) ** 2 + ((y + 0.0668) / 0.0128) ** 2)
    return m * ss(0.82, 1.12, lips), top


def beard_field(q):
    y, z = q[..., 1], q[..., 2]
    base = face(q)
    m, _ = beard_mask(q)
    full = ss(-0.03, -0.085, y) * ss(0.0, 0.05, z)                                      # fuller on the chin
    side = ss(70, 40, yaw_deg(q))
    t = (0.0014 + 0.0016 * side + 0.0032 * full) * m - (1 - m) * 0.004
    strands = np.abs(np.sin(np.radians(yaw_deg(q)) * np.sign(q[..., 0]) * 46 + 1.6 * np.sin(y * 120 + z * 40)))
    t = t + 0.0009 * m * (strands - 0.5) + 0.0005 * m * wobble(q, 150, 2.0)
    return smax(base - t, -(base + 0.005), 0.0015)


def brow_curve(ax):
    centre = 0.0292 + 0.0028 * ss(0.01, 0.036, ax) - 0.006 * ss(0.038, 0.058, ax)
    half = 0.0058 * (0.72 + 0.28 * ss(0.006, 0.02, ax)) * (1 - 0.5 * ss(0.032, 0.058, ax))
    return centre, half


def brow_field(q):
    ax = np.abs(q[..., 0])
    centre, half = brow_curve(ax)
    m = ss(1.2, 0.75, np.abs(q[..., 1] - centre) / half) * ss(0.0055, 0.013, ax) * ss(0.06, 0.05, ax)
    base = face(q)
    t = 0.0022 * m - (1 - m) * 0.004 + 0.0005 * m * np.sin(ax * 700 - q[..., 1] * 900)
    return smax(base - t, -(base + 0.004), 0.001)


def teeth_field(q):
    return np.maximum.reduce([ell(q, (0, -0.0625, 0.0545), (0.0212, 0.0078, 0.0225)), 0.045 - q[..., 2], -0.0708 - q[..., 1]])


# ───────────────────────────────────── the body ─────────────────────────────────────

def hoodie_parts(p):
    """Each bone's share of the hoodie, as its own field: blended for the surface, compared for the skin weights."""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    hips = rbox(p, (0, 0.945, 0.0), (0.166, 0.03, 0.117), 0.03)                       # ribbed hem
    waist = ell(p, (0, 1.08, 0.004), (0.178, 0.15, 0.122))
    waist = smin(waist, ell(p, (0, 1.005, 0.006), (0.18, 0.05, 0.125)), 0.03)           # fabric blousing over the hem
    chest = ell(p, (0, 1.295, -0.004), (0.185, 0.165, 0.122))
    for s in (1, -1):
        chest = smin(chest, ell(p, (s * 0.16, 1.425, -0.01), (0.075, 0.058, 0.078)), 0.04)      # shoulder
        chest = smin(chest, cap(p, (s * 0.05, 1.475, -0.02), (s * 0.17, 1.445, -0.012), 0.05), 0.03)  # slope to the neck
    # Hood: a soft roll around the neck, split at the front, and the bag of it resting on the upper back.
    r = np.sqrt((x / 1.08) ** 2 + (z + 0.022) ** 2)
    ring = np.sqrt((r - 0.09) ** 2 + (y - (1.492 - 0.42 * (z + 0.02))) ** 2) - 0.031
    ring = smax(ring, np.minimum(0.0035 - np.abs(x), z - 0.03), 0.004)                 # the split at the front
    chest = smin(chest, ring, 0.018)
    chest = smin(chest, ell(p, (0, 1.4, -0.112), (0.128, 0.115, 0.046)), 0.035)
    parts = {"Hips": hips, "Spine": waist, "Chest": chest}
    for side, s in (("Left", 1), ("Right", -1)):
        sh, el, wr = J[side + "Arm"], J[side + "ForeArm"], J[side + "Hand"]
        d = arm_dir(s)
        upper = cap(p, sh, el, 0.062, 0.052)
        along = (p - el) @ d
        radial = length(p - el - along[..., None] * d)
        upper = upper + 0.0028 * np.sin(along * 95) * ss(0.075, 0.0, np.abs(along)) * ss(0.0, 0.04, radial)   # elbow creases
        fore = cap(p, el, wr - d * 0.05, 0.052, 0.046)
        fore = smin(fore, ell(p, wr - d * 0.062, (0.05, 0.05, 0.05)), 0.02)                                  # sleeve bunching above the cuff
        a2 = (p - wr) @ d
        ang = np.arctan2((p - wr)[..., 2], (p - wr) @ V(d[1], -d[0], 0))
        cuff = np.maximum(length(p - wr - a2[..., None] * d) - (0.037 + 0.0011 * np.sin(ang * 22)), np.abs(a2 + 0.022) - 0.026)
        fore = smin(fore, cuff - 0.003, 0.006)
        parts[side + "Arm"] = upper
        parts[side + "ForeArm"] = fore
    return parts


def hoodie_field(p):
    parts = hoodie_parts(p)
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    d = smin(parts["Spine"], parts["Chest"], 0.05)
    hem = parts["Hips"] + 0.0006 * np.sin(np.arctan2(x, z) * 64) * ss(0.99, 0.975, y)                        # ribbing
    d = smin(d, hem - 0.002, 0.012)
    # Gathers where the body meets the hem, and soft drag folds down the sides.
    d = d + 0.0022 * np.sin(np.arctan2(x, z) * 17 + 2 * np.sin(y * 30)) * ss(0.975, 1.0, y) * ss(1.09, 1.0, y)
    d = d + 0.0026 * np.sin((y - 0.55 * np.abs(x)) * 78) * ss(0.09, 0.16, np.abs(x)) * ss(1.0, 1.08, y) * ss(1.33, 1.2, y)
    # Kangaroo pocket: a raised panel with slanted openings.
    half = 0.07 + (1.118 - y) * 0.42
    panel = np.maximum.reduce([np.abs(x) - half, y - 1.118, 0.992 - y, -z])
    d = np.minimum(d, smax(d - 0.0055, panel, 0.004))
    for side in ("Left", "Right"):
        arm = smin(parts[side + "Arm"], parts[side + "ForeArm"], 0.03)
        d = smin(d, arm, 0.022)
    return d


def string_field(p):
    """Drawstrings: two cords hanging from the neck of the hood, with knotted ends."""
    d = np.full(p.shape[:-1], 1.0)
    for s in (1, -1):
        pts = [V(s * 0.03, 1.45, 0.112), V(s * 0.034, 1.40, 0.126), V(s * 0.037, 1.34, 0.127), V(s * 0.039, 1.285, 0.126)]
        for a, b in zip(pts, pts[1:]):
            d = np.minimum(d, cap(p, a, b, 0.0042))
        d = smin(d, ell(p, pts[-1] - V(0, 0.008, 0), (0.0058, 0.01, 0.0058)), 0.003)
    return d


def trouser_parts(p):
    y = p[..., 1]
    parts = {"Hips": ell(p, (0, 0.9, -0.004), (0.156, 0.11, 0.106))}
    for side, s in (("Left", 1), ("Right", -1)):
        hip, knee, ankle = J[side + "UpLeg"], J[side + "Leg"], J[side + "Foot"]
        thigh = cap(p, hip + V(0, -0.02, 0), knee, 0.088, 0.064)
        thigh = smin(thigh, ell(p, knee + V(0, 0.01, 0.022), (0.05, 0.06, 0.05)), 0.03)                       # knee
        shin = cap(p, knee, ankle + V(0, 0.02, 0), 0.062, 0.05)
        shin = smin(shin, ell(p, knee + V(0, -0.16, -0.018), (0.05, 0.11, 0.05)), 0.04)                       # calf
        ang = np.arctan2(p[..., 0] - knee[0], p[..., 2])
        thigh = thigh + 0.0022 * np.sin((y - knee[1]) * 110 + 1.5 * np.sin(ang * 2)) * ss(0.1, 0.0, np.abs(y - knee[1] - 0.01))
        shin = shin + 0.003 * np.sin(y * 120 + np.sin(ang * 3)) * ss(0.24, 0.12, y)                             # stacking at the ankle
        shin = np.maximum(shin, 0.082 - y)
        parts[side + "UpLeg"] = thigh
        parts[side + "Leg"] = shin
    return parts


def trouser_field(p):
    parts = trouser_parts(p)
    d = parts["Hips"]
    for side in ("Left", "Right"):
        d = smin(d, smin(parts[side + "UpLeg"], parts[side + "Leg"], 0.03), 0.035)
    return d


def shoe_field(side):
    s = 1 if side == "Left" else -1
    c = V(s * 0.102, 0, 0)
    toe = np.radians(7) * s

    def fn(p):
        q = p - c
        q = np.stack([q[..., 0] * np.cos(toe) - q[..., 2] * np.sin(toe), q[..., 1],
                      q[..., 0] * np.sin(toe) + q[..., 2] * np.cos(toe)], -1)
        sole = rbox(q, (0, 0.013, 0.04), (0.049, 0.013, 0.137), 0.012)
        upper = rbox(q, (0, 0.06, 0.036), (0.045, 0.06, 0.13), 0.04)
        roof = 0.058 + 0.062 * ss(0.11, -0.02, q[..., 2]) - 0.012 * ss(-0.03, -0.1, q[..., 2])   # low toe, rising to the ankle
        upper = smax(upper, q[..., 1] - roof, 0.022)
        upper = np.maximum(upper, 0.016 - q[..., 1])
        upper = smin(upper, cap(q, (0, 0.074, 0.085), (0, 0.118, -0.005), 0.02), 0.012)                          # tongue
        for i in range(5):
            zc = 0.095 - i * 0.02
            yc = 0.079 + i * 0.0085
            upper = smin(upper, cap(q, (-0.02, yc - 0.004, zc), (0.02, yc - 0.004, zc), 0.0034), 0.0022)       # laces
        return smin(sole, upper, 0.004)
    return fn


def hand_field(side):
    s = 1 if side == "Left" else -1
    w = J[side + "Hand"]
    d = arm_dir(s)
    f = V(0, 0, 1.0)
    n = np.cross(d, f) * s                                                                # toward the body: the palm side

    def fn(p):
        q = p - w
        q = np.stack([q @ d, q @ f, q @ n], -1)                                           # along the fingers, toward the thumb, palm side
        h = cap(q, (-0.05, 0, 0), (0.018, 0, 0), 0.027, 0.029)
        h = smin(h, ell(q, (0.05, 0.002, 0.002), (0.05, 0.043, 0.0165)), 0.015)
        for i, (v0, ln) in enumerate(((0.03, 0.074), (0.011, 0.084), (-0.009, 0.079), (-0.027, 0.062))):
            a = V(0.088, v0, 0.002)
            b = a + V(ln * 0.52, v0 * 0.12, 0.012)
            e = b + V(ln * 0.42, v0 * 0.1, 0.022)
            h = smin(h, smin(cap(q, a, b, 0.0098, 0.009), cap(q, b, e, 0.009, 0.0078), 0.004), 0.007)
        t0, t1, t2 = V(0.02, 0.036, 0.004), V(0.058, 0.062, 0.012), V(0.09, 0.068, 0.022)
        h = smin(h, smin(cap(q, t0, t1, 0.013, 0.011), cap(q, t1, t2, 0.011, 0.0092), 0.005), 0.012)
        return h
    return fn


# ──────────────────────────────── building the meshes ────────────────────────────────

SKIN, SKIN_DEEP, LIP = lin("#bd8a63"), lin("#7a4f38"), lin("#9a5d52")
HAIR, HAIR_HI = lin("#0f0d0c"), lin("#3a302a")
GREEN, GREEN_DARK = lin("#1c6b55"), lin("#155342")
CHARCOAL, WHITE, SOLE = lin("#2c2e33"), lin("#ecebe6"), lin("#c9c8c2")

meshes = []


def skin_weights(v, parts, tau):
    names = list(parts)
    d = np.stack([parts[n] for n in names], -1)
    w = np.exp(-(d - d.min(-1, keepdims=True)) / tau)
    order = np.argsort(-w, -1)[:, :4]
    top = np.take_along_axis(w, order, -1)
    top[top < 0.02 * top[:, :1]] = 0
    top /= top.sum(-1, keepdims=True)
    joints = np.array([BONES.index(n) for n in names])[order]
    joints[top == 0] = 0
    return joints.astype(np.uint8), top.astype(np.float32)


def rigid(v, bone):
    j = np.zeros((len(v), 4), np.uint8)
    j[:, 0] = BONES.index(bone)
    w = np.zeros((len(v), 4), np.float32)
    w[:, 0] = 1
    return j, w


def add(name, v, f, n, colour, joints, weights, rough, morphs=None):
    meshes.append(dict(name=name, v=v.astype(np.float32), f=f, n=n.astype(np.float32), c=np.clip(colour, 0, 1).astype(np.float32),
                       j=joints, w=weights, rough=rough, morphs=morphs or {}))
    print(f"  {name:9s} {len(v):6d} vertices {len(f):6d} triangles", flush=True)


# Mouth and eye movements, as displacements of closed-mouth, head-local points.

def face_moves(c, v_open=None):
    x, y, z = c[:, 0], c[:, 1], c[:, 2]
    zero = np.zeros_like(c)
    opened = zero.copy()
    opened[:, 1] = -MOUTH_OPEN * jaw_drop(c) * (y < slit(x) + 1e-5) if v_open is None else (v_open - c)[:, 1]
    mouth = np.exp(-(x / 0.032) ** 2 - ((y + 0.0665) / 0.024) ** 2) * ss(0.03, 0.065, z)
    corner = np.exp(-((np.abs(x) - MOUTH_HALF) / 0.013) ** 2 - ((y + 0.0655) / 0.014) ** 2) * ss(0.03, 0.06, z)
    wide = zero.copy()
    wide[:, 0] = np.sign(x) * 0.0055 * corner + 0.1 * x * mouth
    wide[:, 1] = 0.002 * corner
    wide[:, 2] = -0.003 * corner
    pucker = zero.copy()
    pucker[:, 0] = -0.34 * x * mouth
    pucker[:, 2] = 0.0055 * mouth * np.exp(-(x / 0.02) ** 2)
    lower_lip = np.exp(-(x / 0.02) ** 2 - ((y + 0.0735) / 0.008) ** 2) * ss(0.05, 0.07, z) * (y < slit(x) + 1e-5)
    tuck = zero.copy()
    tuck[:, 1] = 0.0028 * lower_lip
    tuck[:, 2] = -0.0045 * lower_lip
    press = zero.copy()
    press[:, 2] = -0.0015 * mouth
    press[:, 0] = -0.06 * x * mouth
    recipes = {  # open, wide, pucker, tuck, press
        "viseme_PP": (0.0, 0.0, 0.0, 0.0, 1.0),
        "viseme_kk": (0.24, 0.3, 0.0, 0.0, 0.0),
        "viseme_E": (0.36, 0.75, 0.0, 0.0, 0.0),
        "viseme_aa": (0.9, 0.15, 0.0, 0.0, 0.0),
        "viseme_O": (0.55, 0.0, 0.75, 0.0, 0.0),
        "viseme_U": (0.24, 0.0, 1.0, 0.0, 0.0),
        "viseme_FF": (0.1, 0.1, 0.0, 1.0, 0.0),
        "viseme_nn": (0.18, 0.2, 0.0, 0.0, 0.0),
    }
    out = {"viseme_sil": zero}
    for name, (o, w, p, t, pr) in recipes.items():
        out[name] = o * opened + w * wide + p * pucker + t * tuck + pr * press
    return out


def blink_moves(c):
    out = {}
    for name, s, e in (("eyeBlinkLeft", 1, EYE[0]), ("eyeBlinkRight", -1, EYE[1])):
        dx, dy = c[:, 0] - (e[0] - s * 0.0005), c[:, 1] - (e[1] - LID_DROP)
        h = EYE_H * np.sqrt(np.clip(1 - (dx / EYE_W) ** 2, 0, 1))
        lo, up, brow = -0.8 * h, h, np.full_like(h, 0.0185)
        near = (np.abs(dx) < EYE_W + 0.004) & (c[:, 2] > 0.052) & (dy > lo) & (dy < brow)
        ny = np.where(dy >= up, lo + (dy - up) / (brow - up) * (brow - lo), lo)
        ball = e[2] + np.sqrt(np.clip(EYE_R ** 2 - dx ** 2 - (ny - LID_DROP) ** 2, 0, None)) + 0.0009
        fade = ss(EYE_W + 0.004, EYE_W, np.abs(dx))
        d = np.zeros_like(c)
        d[:, 1] = np.where(near, (ny - dy) * fade, 0)
        d[:, 2] = np.where(near, np.maximum(ball - c[:, 2], 0) * fade, 0)
        out[name] = d
    return out


def place(c):
    return c * HEAD_SCALE + HC


def scaled(morphs):
    return {k: d * HEAD_SCALE for k, d in morphs.items()}


def build_head():
    print("head", flush=True)
    lo, hi = (-0.1, -0.24, -0.125), (0.1, 0.135, 0.125)
    field = mouth_open(skin_closed)
    v, f, n, _ = polygonise(field, lo, hi, 0.003)
    f = fix_winding(v, f, n)
    c = to_closed(v)
    depth = face(c)                                                                         # negative: inside the mouth
    inside = ss(-0.0012, -0.004, depth) * (np.abs(c[:, 0]) < 0.03) * (np.abs(c[:, 1] + 0.068) < 0.03) * (c[:, 2] > 0.0)
    x, y, z = c[:, 0], c[:, 1], c[:, 2]
    col = np.tile(SKIN, (len(v), 1))
    lips = np.minimum(ell(c, (0, -0.0595, 0.0805), (0.0245, 0.0072, 0.0098)), ell(c, (0, -0.0728, 0.0785), (0.0205, 0.0082, 0.0102)))
    col = col + (LIP - col) * (ss(0.0022, -0.0005, lips) * ss(0.06, 0.07, z))[:, None]
    m, top = beard_mask(c)
    stubble = ss(-0.009, 0.004, top - y) * ss(-0.14, -0.122, y) * ss(92, 80, yaw_deg(c)) * ss(0.82, 1.1, (x / 0.0295) ** 2 + ((y + 0.0668) / 0.0128) ** 2)
    col = col * (1 - 0.62 * stubble[:, None])
    scalp = ss(-0.008, 0.008, y - hairline(c)) * ss(48, 62, yaw_deg(c))                 # shaved-side shadow under the hair
    col = col * (1 - 0.62 * scalp[:, None])
    for s, e in zip((1, -1), EYE):                                                          # lash line and socket shading
        o = ell(c, (e[0] - s * 0.0005, e[1] - LID_DROP, 0.0715), (EYE_W, EYE_H, 0.0125))
        col = col * (1 - 0.72 * ss(0.0016, -0.0004, o))[:, None]
        col = col * (1 - 0.16 * np.exp(-((x - e[0]) / 0.02) ** 2 - ((y - e[1] - 0.004) / 0.011) ** 2) * ss(0.04, 0.06, z))[:, None]
    col = col * (1 - 0.14 * ss(-0.1, -0.16, y) * ss(0.06, 0.0, z))[:, None]                       # under the jaw
    col = col + (lin("#b06a55") - col) * (0.1 * np.exp(-((np.abs(x) - 0.04) / 0.018) ** 2 - ((y + 0.03) / 0.018) ** 2) * ss(0.02, 0.05, z))[:, None]
    col = col + (lin("#160707") - col) * inside[:, None]
    # Neck follows the neck bone, the head follows the head bone, blended across the jaw line.
    wy = ss(-0.15, -0.085, y - 0.35 * z)
    j = np.zeros((len(v), 4), np.uint8)
    j[:, 0], j[:, 1] = BONES.index("Head"), BONES.index("Neck")
    w = np.zeros((len(v), 4), np.float32)
    w[:, 0], w[:, 1] = wy, 1 - wy
    morphs = scaled({**face_moves(c, v), **blink_moves(c)})
    # The inside of the mouth is its own matte surface, so no light glints in it.
    in_mouth = inside[f].min(-1) > 0.5
    for name, faces, rough in (("Head", f[~in_mouth], 0.58), ("Mouth", f[in_mouth], 1.0)):
        used, ff = keep_faces(v, faces, np.ones(len(v), bool))
        add(name, place(c)[used], ff, n[used], col[used], j[used], w[used], rough, {k: d[used] for k, d in morphs.items()})

    print("beard", flush=True)
    field = mouth_open(beard_field)
    v, f, n, _ = polygonise(field, (-0.09, -0.145, -0.02), (0.09, 0.03, 0.115), 0.0025)
    f = fix_winding(v, f, n)
    c = to_closed(v)
    used, f = keep_faces(v, f, face(c) > -0.0012)
    v, c, n = v[used], c[used], n[used]
    shade = 0.8 + 0.4 * np.abs(np.sin(np.radians(yaw_deg(c)) * np.sign(c[:, 0]) * 46 + 1.6 * np.sin(c[:, 1] * 120 + c[:, 2] * 40)))
    col = HAIR[None] * shade[:, None] * 1.25
    add("Beard", place(c), f, n, col, *rigid(v, "Head"), 0.82, scaled(face_moves(c, v)))

    print("hair", flush=True)
    v, f, n, _ = polygonise(hair_field, (-0.095, -0.075, -0.115), (0.095, 0.175, 0.105), 0.003)
    f = fix_winding(v, f, n)
    used, f = keep_faces(v, f, skull(v) > -0.0015)
    v, n = v[used], n[used]
    u = v[:, 0] + 0.010 * np.sin(v[:, 2] * 31 + 1.1) * ss(0.09, 0.13, v[:, 1]) + 0.004 * np.sin(v[:, 1] * 55 + v[:, 0] * 20)
    crest = np.abs(np.sin(u * 330 + 0.9 * np.sin(v[:, 2] * 47))) * 0.6 + np.abs(np.sin(u * 141 + 2.0)) * 0.4
    col = HAIR + (HAIR_HI - HAIR) * (ss(0.35, 0.95, crest) * ss(0.07, 0.1, v[:, 1]) * 0.55)[:, None]
    fade = ss(0.0, 0.05, v[:, 1] - hairline(v)) * 0.75 + 0.25                                 # lighter, skin showing through, at the bottom of the fade
    col = col + (SKIN * 0.3 - col) * ((1 - fade) * ss(0.085, 0.06, v[:, 1]) * ss(48, 62, yaw_deg(v)) * 0.7)[:, None]
    add("Hair", place(v), f, n, col, *rigid(v, "Head"), 0.5)

    print("brows", flush=True)
    v, f, n, _ = polygonise(brow_field, (-0.064, 0.012, 0.04), (0.064, 0.046, 0.1), 0.0016)
    f = fix_winding(v, f, n)
    used, f = keep_faces(v, f, face(v) > -0.001)
    v, n = v[used], n[used]
    add("Brows", place(v), f, n, np.tile(HAIR * 1.1, (len(v), 1)), *rigid(v, "Head"), 0.8)

    print("teeth", flush=True)
    v, f, n, _ = polygonise(teeth_field, (-0.025, -0.075, 0.04), (0.025, -0.05, 0.082), 0.002)
    f = fix_winding(v, f, n)
    add("Teeth", place(v), f, n, np.tile(lin("#e9e4d8"), (len(v), 1)), *rigid(v, "Head"), 0.35)

    # Eyes: spheres whose rings are centred on the line of sight, so iris and pupil are true circles.
    rings, segs = 16, 24
    vs, cs, fs = [], [], []
    for e in EYE:
        base = sum(len(a) for a in vs)
        th = np.linspace(0, np.pi * 0.62, rings)
        ph = np.linspace(0, 2 * np.pi, segs, endpoint=False)
        T, P = np.meshgrid(th, ph, indexing="ij")
        pts = np.stack([np.sin(T) * np.cos(P), np.sin(T) * np.sin(P), np.cos(T)], -1).reshape(-1, 3)
        r = np.sin(T).reshape(-1) * EYE_R
        col = np.tile(lin("#f2ede6"), (len(pts), 1)) * (1 - 0.3 * ss(0.008, 0.012, r))[:, None]
        iris = lin("#3b2314") * (0.75 + 0.5 * ss(0.002, 0.0058, r))[:, None]
        col = np.where((r < 0.0066)[:, None], iris, col)
        col = np.where((r < 0.0069)[:, None] & (r >= 0.0061)[:, None], lin("#1a0f09"), col)
        col = np.where((r < 0.0026)[:, None], lin("#050404"), col)
        vs.append(pts * EYE_R + e)
        cs.append(col)
        for i in range(rings - 1):
            for k in range(segs):
                a, b = base + i * segs + k, base + i * segs + (k + 1) % segs
                fs += [(a, a + segs, b), (b, a + segs, b + segs)]
    v = np.concatenate(vs)
    n = np.concatenate([(a - e) / EYE_R for a, e in zip(vs, EYE)])
    add("Eyes", place(v), np.array(fs, np.uint32), n, np.concatenate(cs), *rigid(v, "Head"), 0.12)


def build_body():
    print("hoodie", flush=True)
    v, f, n, h = polygonise(hoodie_field, (-0.62, 0.86, -0.2), (0.62, 1.56, 0.18), 0.0078)
    f = fix_winding(v, f, n)
    j, w = skin_weights(v, hoodie_parts(v), 0.022)
    speck = 1 + 0.07 * wobble(v, 900, 1.0) + 0.05 * wobble(v, 400, 2.0)                       # the fleck of knitted cotton
    col = GREEN[None] * speck[:, None]
    rib = ss(0.985, 0.97, v[:, 1])
    for side, s in (("Left", 1), ("Right", -1)):
        a2 = (v - J[side + "Hand"]) @ arm_dir(s)
        rib = np.maximum(rib, ss(-0.052, -0.046, a2) * (length(v - J[side + "Hand"]) < 0.09))
    col = col + (GREEN_DARK * speck[:, None] - col) * rib[:, None]
    pocket = (np.abs(np.abs(v[:, 0]) - (0.07 + (1.118 - v[:, 1]) * 0.42)) < 0.004) & (v[:, 1] < 1.118) & (v[:, 1] > 0.992) & (v[:, 2] > 0.05)
    col = col * (1 - 0.3 * pocket[:, None])
    add("Hoodie", v, f, n, col, j, w, 0.86)

    print("strings", flush=True)
    v, f, n, _ = polygonise(string_field, (-0.06, 1.26, 0.09), (0.06, 1.47, 0.15), 0.0024)
    f = fix_winding(v, f, n)
    col = np.tile(lin("#dedbd2"), (len(v), 1)) * (1 - 0.1 * np.sin(v[:, 1] * 900)[:, None] ** 2)
    add("Strings", v, f, n, col, *rigid(v, "Chest"), 0.8)

    print("trousers", flush=True)
    v, f, n, _ = polygonise(trouser_field, (-0.24, 0.07, -0.16), (0.24, 1.06, 0.16), 0.009)
    f = fix_winding(v, f, n)
    j, w = skin_weights(v, trouser_parts(v), 0.03)
    col = CHARCOAL[None] * (1 + 0.08 * wobble(v, 800, 3.0))[:, None]
    add("Trousers", v, f, n, col, j, w, 0.78)

    for side in ("Left", "Right"):
        s = 1 if side == "Left" else -1
        print("shoe", side, flush=True)
        fn = shoe_field(side)
        v, f, n, _ = polygonise(fn, (s * 0.102 - 0.075, -0.005, -0.13), (s * 0.102 + 0.075, 0.15, 0.2), 0.0048)
        f = fix_winding(v, f, n)
        col = np.where((v[:, 1] < 0.026)[:, None], SOLE, WHITE)
        add(side + "Shoe", v, f, n, col, *rigid(v, side + "Foot"), 0.62)

        print("hand", side, flush=True)
        fn = hand_field(side)
        w0 = J[side + "Hand"]
        mid = w0 + arm_dir(s) * 0.06
        v, f, n, _ = polygonise(fn, mid - 0.14, mid + 0.14, 0.0042)
        f = fix_winding(v, f, n)
        add(side + "Hand", v, f, n, np.tile(SKIN, (len(v), 1)), *rigid(v, side + "Hand"), 0.6)


# ──────────────────────────────────── animation ────────────────────────────────────

def quat(axis, deg):
    a = V(*axis)
    a = a / length(a)
    h = np.radians(deg) / 2
    return np.concatenate([a * np.sin(h), [np.cos(h)]])


def qmul(a, b):
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return V(aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
             aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz)


X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
REST_DROP = 26.0        # degrees the sculpted arm is lowered to hang naturally


def arm(s, out=0.0, fwd=0.0, bend=14.0, twist=0.0, lift=0.0):
    """Quaternions for one arm. out: sideways raise; fwd: forward raise; bend: elbow; lift: forearm raised in the body plane (a wave)."""
    upper = qmul(quat(Y, s * twist), qmul(quat(X, -fwd), quat(Z, s * (out - REST_DROP))))
    hinge = V(-np.cos(ARM_OUT), -s * np.sin(ARM_OUT), 0)                              # across the elbow
    fore = qmul(quat(Z, s * lift), quat(hinge, bend))                                     # lift > 0 raises the forearm
    return upper, fore


def clip(name, seconds, pose):
    """pose(t, phase) -> {bone: quaternion or ("T", translation)}; sampled at 30 fps, looping."""
    n = int(round(seconds * 30))
    times = np.arange(n + 1) / 30
    frames = [pose(t, 2 * np.pi * t / seconds) for t in times]
    frames[-1] = frames[0]
    return dict(name=name, times=times.astype(np.float32), frames=frames)


def common(ph, sway=1.0):
    return {
        "Spine": quat(X, 0.7 * np.sin(ph) * sway),
        "Chest": quat(X, 0.9 * np.sin(ph + 0.6) * sway),
    }


def clips():
    out = []

    def idle(t, ph):
        la, lf = arm(1, out=1.0 * np.sin(ph), bend=14 + 2 * np.sin(ph + 1))
        ra, rf = arm(-1, out=1.0 * np.sin(ph), bend=14 + 2 * np.sin(ph + 1.4))
        return {**common(ph), "Head": qmul(quat(Y, 2.0 * np.sin(ph)), quat(X, 1.0 * np.sin(2 * ph))), "Neck": quat(X, 0.0),
                "LeftArm": la, "LeftForeArm": lf, "RightArm": ra, "RightForeArm": rf}
    out.append(clip("Idle", 5.0, idle))

    def wave(t, ph):
        la, lf = arm(1)
        ra, rf = arm(-1, out=92, fwd=8, bend=6, lift=78 + 17 * np.sin(4 * ph))
        return {**common(ph), "Head": qmul(quat(Z, 5.0), quat(Y, -3.0)), "Neck": quat(Z, 2.0),
                "LeftArm": la, "LeftForeArm": lf, "RightArm": ra, "RightForeArm": rf}
    out.append(clip("Wave", 2.4, wave))

    def talking(t, ph):
        la, lf = arm(1, out=4, fwd=10 + 3 * np.sin(2 * ph + 1), bend=62 + 9 * np.sin(2 * ph + 1), twist=-14)
        ra, rf = arm(-1, out=4, fwd=14 + 5 * np.sin(2 * ph), bend=74 + 13 * np.sin(2 * ph), twist=-14)
        return {**common(ph), "Head": qmul(quat(X, 2.2 * np.sin(3 * ph)), quat(Y, 2.5 * np.sin(ph))), "Neck": quat(X, 1.0 * np.sin(3 * ph)),
                "LeftArm": la, "LeftForeArm": lf, "RightArm": ra, "RightForeArm": rf}
    out.append(clip("Talking", 4.0, talking))

    def listening(t, ph):
        la, lf = arm(1, bend=16)
        ra, rf = arm(-1, bend=16)
        return {**common(ph), "Head": qmul(quat(Z, 7.0 + 1.0 * np.sin(ph)), quat(X, 3.0)), "Neck": quat(Z, 2.5),
                "LeftArm": la, "LeftForeArm": lf, "RightArm": ra, "RightForeArm": rf}
    out.append(clip("Listening", 5.0, listening))

    def thinking(t, ph):
        la, lf = arm(1, bend=16)
        ra, rf = arm(-1, out=2, fwd=44, bend=118 + 3 * np.sin(ph), twist=-22)
        return {**common(ph, 0.6), "Head": qmul(quat(Y, -11.0), qmul(quat(Z, -5.0), quat(X, -4.0 + 1.0 * np.sin(ph)))), "Neck": quat(Y, -4.0),
                "LeftArm": la, "LeftForeArm": lf, "RightArm": ra, "RightForeArm": rf}
    out.append(clip("Thinking", 5.0, thinking))

    def explaining(t, ph):
        la, lf = arm(1, out=14 + 5 * np.sin(2 * ph), fwd=22 + 5 * np.sin(2 * ph), bend=70 + 12 * np.sin(2 * ph + 0.5), twist=10)
        ra, rf = arm(-1, out=14 + 5 * np.sin(2 * ph), fwd=22 + 5 * np.sin(2 * ph), bend=70 + 12 * np.sin(2 * ph + 0.5), twist=10)
        return {**common(ph), "Head": qmul(quat(X, 2.5 * np.sin(2 * ph)), quat(Y, 3.0 * np.sin(ph))), "Neck": quat(X, 1.0 * np.sin(2 * ph)),
                "LeftArm": la, "LeftForeArm": lf, "RightArm": ra, "RightForeArm": rf}
    out.append(clip("Explaining", 4.0, explaining))

    def celebrating(t, ph):
        la, lf = arm(1, out=108 + 6 * np.sin(4 * ph), bend=10, lift=28)
        ra, rf = arm(-1, out=108 + 6 * np.sin(4 * ph), bend=10, lift=28)
        return {**common(ph), "Head": quat(X, -6.0 + 2 * np.sin(4 * ph)), "Neck": quat(X, -2.0),
                "LeftArm": la, "LeftForeArm": lf, "RightArm": ra, "RightForeArm": rf,
                "Hips": ("T", J["Hips"] + V(0, 0.012 * np.abs(np.sin(2 * ph)), 0))}
    out.append(clip("Celebrating", 2.0, celebrating))
    return out


# ──────────────────────────────────── glTF writer ────────────────────────────────────

def write_glb(path):
    blob = bytearray()
    views, accessors = [], []

    def push(arr, ctype, kind, target=None, minmax=False, normalized=False):
        arr = np.ascontiguousarray(arr)
        while len(blob) % 4:
            blob.append(0)
        view = {"buffer": 0, "byteOffset": len(blob), "byteLength": arr.nbytes}
        if target:
            view["target"] = target
        blob.extend(arr.tobytes())
        views.append(view)
        acc = {"bufferView": len(views) - 1, "componentType": ctype, "count": len(arr), "type": kind}
        if normalized:
            acc["normalized"] = True
        if minmax:
            acc["min"], acc["max"] = arr.min(0).tolist(), arr.max(0).tolist()
        accessors.append(acc)
        return len(accessors) - 1

    nodes = []
    for b in BONES:
        parent, pos = JOINTS[b]
        local = pos - (J[parent] if parent else 0)
        nodes.append({"name": b, "translation": local.tolist(), "children": []})
    for i, b in enumerate(BONES):
        parent = JOINTS[b][0]
        if parent:
            nodes[BONES.index(parent)]["children"].append(i)
    for nd in nodes:
        if not nd["children"]:
            del nd["children"]
    ibm = np.tile(np.eye(4, dtype=np.float32), (len(BONES), 1, 1))
    for i, b in enumerate(BONES):
        ibm[i, 3, :3] = -J[b]                                                               # column-major: translation in the last column
    skin = {"joints": list(range(len(BONES))), "skeleton": 0, "inverseBindMatrices": push(ibm.reshape(-1, 16), 5126, "MAT4")}

    gl_meshes, materials = [], []
    for m in meshes:
        prim = {"attributes": {
            "POSITION": push(m["v"], 5126, "VEC3", 34962, True),
            "NORMAL": push(m["n"], 5126, "VEC3", 34962),
            "COLOR_0": push(m["c"], 5126, "VEC3", 34962),
            "JOINTS_0": push(m["j"], 5121, "VEC4", 34962),
            "WEIGHTS_0": push(m["w"], 5126, "VEC4", 34962),
        }, "indices": push(m["f"].reshape(-1), 5125, "SCALAR", 34963), "material": len(materials)}
        mesh = {"name": m["name"], "primitives": [prim]}
        if m["morphs"]:
            names = list(m["morphs"])
            prim["targets"] = [{"POSITION": push(m["morphs"][k].astype(np.float32), 5126, "VEC3", 34962, True)} for k in names]
            mesh["extras"] = {"targetNames": names}
            mesh["weights"] = [0.0] * len(names)
        materials.append({"name": m["name"], "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0.0, "roughnessFactor": m["rough"]}})
        gl_meshes.append(mesh)
        nodes.append({"name": m["name"], "mesh": len(gl_meshes) - 1, "skin": 0})
    scene_nodes = [0] + list(range(len(BONES), len(nodes)))

    animations = []
    for c in clips():
        t_acc = push(c["times"], 5126, "SCALAR", minmax=True)
        accessors[t_acc]["min"], accessors[t_acc]["max"] = [float(c["times"][0])], [float(c["times"][-1])]
        samplers, channels = [], []
        for bone in c["frames"][0]:
            vals = [fr[bone] for fr in c["frames"]]
            if isinstance(vals[0], tuple):
                data, kind, pathname = np.array([v[1] for v in vals], np.float32), "VEC3", "translation"
            else:
                data, kind, pathname = np.array(vals, np.float32), "VEC4", "rotation"
                for i in range(1, len(data)):                                               # keep neighbouring quaternions on the same side
                    if (data[i] * data[i - 1]).sum() < 0:
                        data[i] = -data[i]
            samplers.append({"input": t_acc, "output": push(data, 5126, kind), "interpolation": "LINEAR"})
            channels.append({"sampler": len(samplers) - 1, "target": {"node": BONES.index(bone), "path": pathname}})
        animations.append({"name": c["name"], "samplers": samplers, "channels": channels})

    gltf = {"asset": {"version": "2.0", "generator": "portfolio scripts/avatar/build-character.py"},
            "scene": 0, "scenes": [{"name": "Sourav", "nodes": scene_nodes}], "nodes": nodes, "meshes": gl_meshes,
            "materials": materials, "skins": [skin], "animations": animations,
            "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}
    js = json.dumps(gltf, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    while len(blob) % 4:
        blob.append(0)
    with open(path, "wb") as fh:
        fh.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(js) + 8 + len(blob)))
        fh.write(struct.pack("<I4s", len(js), b"JSON") + js)
        fh.write(struct.pack("<I4s", len(blob), b"BIN\x00") + bytes(blob))
    tris = sum(len(m["f"]) for m in meshes)
    print(f"wrote {path}: {tris} triangles, {(12 + 16 + len(js) + len(blob)) / 1e6:.1f} MB", flush=True)


if __name__ == "__main__":
    build_head()
    build_body()
    write_glb(OUT)
