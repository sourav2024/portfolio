#!/usr/bin/env python3
"""Writes the seven body animations for a T-posed character with Mixamo bone names.

    python3 scripts/avatar/build-clips.py public/avatar/sourav.glb public/avatar/animations/clips.glb

Avatar generators (MetaPerson, Avaturn and others) export a rigged model with
no animation. This reads that model's skeleton and writes a small GLB holding
only animation clips: Idle, Wave, Talking, Listening, Thinking, Explaining and
Celebrating, the names the site looks for. The site loads every file in
public/avatar/animations and matches tracks to bones by name, so the same
clips work for any re-export with the same skeleton.

Poses are written as rotations about world axes (X to the character's left...
no: +X is the character's left, +Y up, +Z forward) and converted into each
bone's own frame, so they do not depend on how the rig orients its bones.
Standard library only.
"""
import json
import math
import struct
import sys

SRC, OUT = sys.argv[1], sys.argv[2]


# ───────────────────────────── quaternions (x, y, z, w) ─────────────────────────────

def quat(axis, deg):
    n = math.sqrt(sum(a * a for a in axis))
    h = math.radians(deg) / 2
    s = math.sin(h) / n
    return (axis[0] * s, axis[1] * s, axis[2] * s, math.cos(h))


def mul(a, b):
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return (aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
            aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz)


def inv(q):
    return (-q[0], -q[1], -q[2], q[3])


def many(*qs):
    out = (0.0, 0.0, 0.0, 1.0)
    for q in qs:
        out = mul(out, q)
    return out


X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
IDENT = (0.0, 0.0, 0.0, 1.0)


# ───────────────────────────────── read the skeleton ─────────────────────────────────

with open(SRC, "rb") as fh:
    fh.read(12)
    length, _ = struct.unpack("<I4s", fh.read(8))
    gltf = json.loads(fh.read(length))

nodes = gltf["nodes"]
parent = {}
for i, nd in enumerate(nodes):
    for c in nd.get("children", []):
        parent[c] = i
index = {nd.get("name"): i for i, nd in enumerate(nodes)}


def rest_local(i):
    return tuple(nodes[i].get("rotation", IDENT))


def rest_world(i):
    q = rest_local(i)
    while i in parent:
        i = parent[i]
        q = mul(rest_local(i), q)
    return q


def local(bone, world_delta):
    """The bone's local rotation that turns it by `world_delta`, measured in the rest pose's world axes."""
    i = index[bone]
    w = rest_world(i)
    return mul(rest_local(i), many(inv(w), world_delta, w))


# ───────────────────────────────────── the poses ─────────────────────────────────────

ARM_DROP = 76.0   # degrees from the T-pose down to a relaxed hang


def arm(side, s, out=0.0, fwd=0.0, bend=14.0, twist=0.0, lift=0.0):
    """One arm. out: raised sideways; fwd: raised forward; bend: elbow; lift: forearm swung up in the body plane (a wave)."""
    upper = many(quat(Y, s * twist), quat(X, -fwd), quat(Z, s * (out - ARM_DROP)))
    fore = many(quat(Z, s * lift), quat(Y, -s * bend))
    return {side + "Arm": upper, side + "ForeArm": fore}


def fingers(curl=1.0):
    out = {}
    for side, s in (("Left", 1), ("Right", -1)):
        for name, amount in (("Index", 16), ("Middle", 20), ("Ring", 24), ("Pinky", 28)):
            for joint, k in ((1, 1.0), (2, 1.2), (3, 0.8)):
                out[f"{side}Hand{name}{joint}"] = quat(Z, -s * amount * k * curl)
        out[f"{side}HandThumb2"] = quat(Y, s * 10 * curl)
    return out


def body(ph, sway=1.0):
    return {"Spine": quat(X, 0.6 * math.sin(ph) * sway), "Spine2": quat(X, 0.9 * math.sin(ph + 0.6) * sway)}


def idle(t, ph):
    return {**body(ph), **fingers(),
            "Head": many(quat(Y, 2.0 * math.sin(ph)), quat(X, 1.0 * math.sin(2 * ph))), "Neck": IDENT,
            **arm("Left", 1, out=1.0 * math.sin(ph), bend=14 + 2 * math.sin(ph + 1)),
            **arm("Right", -1, out=1.0 * math.sin(ph), bend=14 + 2 * math.sin(ph + 1.4))}


def wave(t, ph):
    return {**body(ph), **fingers(0.3),
            "Head": many(quat(Z, 5.0), quat(Y, -3.0)), "Neck": quat(Z, 2.0),
            **arm("Left", 1),
            **arm("Right", -1, out=88, fwd=8, bend=6, lift=80 + 17 * math.sin(4 * ph))}


def talking(t, ph):
    return {**body(ph), **fingers(0.7),
            "Head": many(quat(X, 2.2 * math.sin(3 * ph)), quat(Y, 2.5 * math.sin(ph))), "Neck": quat(X, 1.0 * math.sin(3 * ph)),
            **arm("Left", 1, out=4, fwd=10 + 3 * math.sin(2 * ph + 1), bend=62 + 9 * math.sin(2 * ph + 1), twist=-14),
            **arm("Right", -1, out=4, fwd=14 + 5 * math.sin(2 * ph), bend=74 + 13 * math.sin(2 * ph), twist=-14)}


def listening(t, ph):
    return {**body(ph), **fingers(),
            "Head": many(quat(Z, 7.0 + 1.0 * math.sin(ph)), quat(X, 3.0)), "Neck": quat(Z, 2.5),
            **arm("Left", 1, bend=16), **arm("Right", -1, bend=16)}


def thinking(t, ph):
    return {**body(ph, 0.6), **fingers(1.3),
            "Head": many(quat(Y, -11.0), quat(Z, -5.0), quat(X, -4.0 + 1.0 * math.sin(ph))), "Neck": quat(Y, -4.0),
            **arm("Left", 1, bend=16),
            **arm("Right", -1, out=2, fwd=44, bend=118 + 3 * math.sin(ph), twist=-22)}


def explaining(t, ph):
    a = dict(out=14 + 5 * math.sin(2 * ph), fwd=22 + 5 * math.sin(2 * ph), bend=70 + 12 * math.sin(2 * ph + 0.5), twist=10)
    return {**body(ph), **fingers(0.4),
            "Head": many(quat(X, 2.5 * math.sin(2 * ph)), quat(Y, 3.0 * math.sin(ph))), "Neck": quat(X, 1.0 * math.sin(2 * ph)),
            **arm("Left", 1, **a), **arm("Right", -1, **a)}


def celebrating(t, ph):
    a = dict(out=108 + 6 * math.sin(4 * ph), bend=10, lift=28)
    return {**body(ph), **fingers(0.2),
            "Head": quat(X, -6.0 + 2 * math.sin(4 * ph)), "Neck": quat(X, -2.0),
            **arm("Left", 1, **a), **arm("Right", -1, **a),
            "Hips": ("lift", 0.012 * abs(math.sin(2 * ph)))}


CLIPS = [("Idle", 5.0, idle), ("Wave", 2.4, wave), ("Talking", 4.0, talking), ("Listening", 5.0, listening),
         ("Thinking", 5.0, thinking), ("Explaining", 4.0, explaining), ("Celebrating", 2.0, celebrating)]


# ───────────────────────────────────── write the GLB ─────────────────────────────────────

blob = bytearray()
views, accessors, out_nodes, node_of, animations = [], [], [], {}, []


def push(values, kind, width):
    flat = [float(x) for row in values for x in (row if width > 1 else [row])]
    while len(blob) % 4:
        blob.append(0)
    views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": 4 * len(flat)})
    blob.extend(struct.pack(f"<{len(flat)}f", *flat))
    acc = {"bufferView": len(views) - 1, "componentType": 5126, "count": len(values), "type": kind}
    if width == 1:
        acc["min"], acc["max"] = [min(flat)], [max(flat)]
    accessors.append(acc)
    return len(accessors) - 1


def node(bone):
    if bone not in node_of:
        src = nodes[index[bone]]
        node_of[bone] = len(out_nodes)
        out_nodes.append({"name": bone, **{k: src[k] for k in ("rotation", "translation") if k in src}})
    return node_of[bone]


missing = set()
for name, seconds, pose in CLIPS:
    count = int(round(seconds * 30))
    times = [i / 30 for i in range(count + 1)]
    frames = [pose(t, 2 * math.pi * t / seconds) for t in times]
    frames[-1] = frames[0]
    t_acc = push(times, "SCALAR", 1)
    samplers, channels = [], []
    for bone in frames[0]:
        if bone not in index:
            missing.add(bone)
            continue
        first = frames[0][bone]
        if isinstance(first, tuple) and first and first[0] == "lift":
            base = nodes[index[bone]].get("translation", [0, 0, 0])
            data = [(base[0], base[1] + fr[bone][1], base[2]) for fr in frames]
            kind, width, path = "VEC3", 3, "translation"
        else:
            data = [local(bone, fr[bone]) for fr in frames]
            for i in range(1, len(data)):                      # keep neighbouring quaternions on the same side
                if sum(a * b for a, b in zip(data[i], data[i - 1])) < 0:
                    data[i] = tuple(-x for x in data[i])
            kind, width, path = "VEC4", 4, "rotation"
        samplers.append({"input": t_acc, "output": push(data, kind, width), "interpolation": "LINEAR"})
        channels.append({"sampler": len(samplers) - 1, "target": {"node": node(bone), "path": path}})
    animations.append({"name": name, "samplers": samplers, "channels": channels})

doc = {"asset": {"version": "2.0", "generator": "portfolio scripts/avatar/build-clips.py"}, "scene": 0,
       "scenes": [{"nodes": list(range(len(out_nodes)))}], "nodes": out_nodes, "animations": animations,
       "accessors": accessors, "bufferViews": views, "buffers": [{"byteLength": len(blob)}]}
js = json.dumps(doc, separators=(",", ":")).encode()
js += b" " * (-len(js) % 4)
while len(blob) % 4:
    blob.append(0)
with open(OUT, "wb") as fh:
    fh.write(struct.pack("<4sII", b"glTF", 2, 12 + 8 + len(js) + 8 + len(blob)))
    fh.write(struct.pack("<I4s", len(js), b"JSON") + js)
    fh.write(struct.pack("<I4s", len(blob), b"BIN\x00") + bytes(blob))
print(f"wrote {OUT}: {len(animations)} clips, {len(out_nodes)} bones, {(len(js) + len(blob)) / 1024:.0f} KB"
      + (f"; bones not in this model, skipped: {sorted(missing)}" if missing else ""))
