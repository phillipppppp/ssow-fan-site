# ============================================================
#  face.py - eyes, lids, stubble, and the lightning on Lightning
#  skins: things that lie on the whale's surface.
# ============================================================

import bpy
import bmesh
import math
import random
import numpy as np
from mathutils import Matrix, Vector
import body
import items
import kit
from clay import ball
from kit import onto, slope


# ---------- ink lines: where two shapes meet ----------

def crease(a, b, guess):
    """slide points onto the line where both surfaces pass through"""
    p = np.array(guess, float)
    for _ in range(12):
        f = np.stack([a(p), b(p)], axis=-1)
        j = np.stack([slope(p, a), slope(p, b)], axis=-2)
        p = p - 0.7 * np.einsum('nij,nj->ni', np.linalg.pinv(j, rcond=0.05), f)
    return p


def head(p):
    return body.head(body.mirror(p))


def stroke(a, b, guess, r=0.0125):
    """a brush stroke along a crease, from the middle of the face to the side; mirrored"""
    p = onto(crease(a, b, guess), lambda q: head(q) - 0.009)[0]
    p[0, 0] = 0
    line = np.concatenate([p[:0:-1] * (-1, 1, 1), p])
    return items.merge([items.bend([tuple(v) for v in line], [r * min(1, 0.3 + 0.35 * min(i, len(line) - 1 - i)) for i in range(len(line))], None, 3, 2)], 80)


def part(k):
    return lambda p: body.face(body.mirror(p))[k]


def mouth_line():
    ys = (-0.60, -0.48, -0.36, -0.25, -0.15, -0.07)
    return stroke(part(0), part(2), [(0, -0.74, 1.15), (0.12, -0.74, 1.15), (0.24, -0.72, 1.15), (0.31, -0.68, 1.15)] + [(0.35, y, 1.15 + body.smile(y)) for y in ys])


def blowhole():
    """a short crescent slit on top of the head, like a smile from the front"""
    across = np.linspace(-1, 1, 9)
    back, front = ([items.on_top(a * 0.080, 0.022 - bow * (1 - a * a), 0.0035) for a in across] for bow in (0.012, 0.056))
    return kit.obj('slit', back + front, [(i, i + 9, i + 10, i + 1) for i in range(8)])


FACING = np.array(Vector(body.EYE_LOOK).to_track_quat('Z', 'Y').to_matrix())


def eyeball(p, size=1.0):
    s = body.EYE_SIZE * size
    return ball((body.mirror(p) - body.EYE) @ FACING, (0, 0, 0), (s, s, s * 0.8))


def eye_rims():
    turn = np.linspace(0, math.tau, 13)
    ring = np.array(body.EYE) + body.EYE_SIZE * 1.1 * (np.outer(np.cos(turn), FACING[:, 0]) + np.outer(np.sin(turn), FACING[:, 1]))
    ring = onto(crease(head, lambda p: eyeball(p, 1.10), ring), lambda q: head(q) - 0.003)[0]
    return items.merge([items.bend([tuple(v) for v in ring * (side, 1, 1)], 0.0105, 0.0105, 3, 2) for side in (1, -1)], 80)


def gaze(side):
    """an eye's middle, which way it looks, the way to the front across it, and up"""
    flip = Vector((side, 1, 1))
    look = (Vector(body.EYE_LOOK) * flip).normalized()
    across = look.cross(Vector((0, 0, 1))).normalized() * side
    return Vector(body.EYE) * flip, look, across, look.cross(across) * -side


def on_eye(side, pts, off=0.004, size=1.0, push=0.0, squash=0.8):
    """flat places (towards the front, up) -> on the eyeball, or on a lid"""
    at, look, across, up = gaze(side)
    s = body.EYE_SIZE * size
    return [tuple(at + look * (body.EYE_SIZE * push + off + s * squash * math.sqrt(max(0.0, 1 - (u * u + v * v) / (s * s)))) + across * u + up * v) for u, v in pts]


def lash(smile):
    """the line of a closed eye: hanging down, or arched up when it smiles"""
    across = np.linspace(-1, 1, 9)
    line = [(a * 0.098, 0.030 * (1 - a * a) - 0.016 if smile else -0.040 * (1 - a * a) - 0.010) for a in across]
    thick = [0.016 * (1 - 0.75 * abs(a) ** 3) for a in across]
    return items.merge([items.bend(on_eye(side, line, 0.003, 1.1, 0.04, 0.86), thick, None, 3, 2) for side in (1, -1)], 80)


def spiral():
    t = np.linspace(0, 1, 46)
    line = [(math.cos(k * 3.4 * math.tau) * k * 0.103, math.sin(k * 3.4 * math.tau) * k * 0.103) for k in t]
    return items.merge([items.bend(on_eye(side, line, 0.002), 0.0068, 0.0068, 3, 1) for side in (1, -1)], 80)


def eye_part(size, push, squash, lid=None, tip=0.0, seg=16, low=None, turn=0.0, sides=(1, -1)):
    """both eyeballs (or pupils, or lids). lid: how far down a lid stays open; tip: slanted; low: the lower lid instead; turn: looking to the front"""
    parts = []
    if low is not None:
        lid = low
    for side in sides:
        at, look, front, _ = gaze(side)
        look = look * math.cos(turn) + front * math.sin(turn)
        s = body.EYE_SIZE * size
        bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg * 2 // 3, radius=1)
        b = items.settle(bpy.context.object, Matrix.LocRotScale(at + look * body.EYE_SIZE * push, look.to_track_quat('Z', 'Y'), Vector((s, s, s * squash))))
        if lid is not None:
            bm = bmesh.new()
            bm.from_mesh(b.data)
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=at + Vector((0, 0, lid)), plane_no=(Vector((0, 0, -1 if low is None else 1)) + front * tip).normalized(), clear_outer=True)
            bm.to_mesh(b.data)
            bm.free()
        parts.append(b)
    o = items.merge(parts, 70)
    at = kit.points(o)
    return kit.trim(o, (head(at) < -0.020) | (push > 0.3) & (eyeball(at) < -0.004))          # never seen: the back of an eye, or of a pupil


def stubble():
    """short hairs on the lower lip and chin"""
    import mouths
    r, pts, faces = random.Random(4), [], []
    u = [abs(r.uniform(-0.62, 0.62)) for _ in range(190)]
    z = [1.118 - 0.105 * r.random() ** 0.8 + body.smile(np.array(-0.8 + max(0, k - 0.36) * 0.9)) * 0.9 for k in u]
    for n, c in enumerate(mouths.cast(np.array(u), np.array(z), 0.0045)):
        c = c * (1 if n % 2 else -1, 1, 1)
        up = onto([c], head)[1][0]
        a = np.cross(up, (0.25 * math.sin(n * 7.1), 0.1, 1.0))
        a /= np.linalg.norm(a)
        b = np.cross(up, a)
        faces.append(range(len(pts), len(pts) + 4))
        pts += [c + a * x + b * y for x, y in ((0.0062, 0), (0, 0.0125), (-0.0062, 0), (0, -0.0125))]
    return kit.obj('stubble', pts, faces)


BOLTS = [   # from, to, how many zigzags; mirrored to the other side unless it is in the middle
    ((0.20, 0.30, 1.66), (0.31, 0.08, 1.12), 5), ((0.32, -0.62, 1.64), (0.31, -0.36, 1.22), 4), ((0.10, 0.28, 1.74), (0.17, -0.56, 1.70), 6),
    ((0.22, -0.22, 0.98), (0.07, -0.28, 0.58), 4), ((0.16, 0.24, 1.0), (0.11, 0.24, 0.56), 4), ((0.36, 0.02, 1.0), (0.82, 0.0, 0.96), 5),
    ((0.38, -0.11, 0.87), (0.80, -0.10, 0.85), 5), ((0.25, -0.10, 0.47), (0.21, -0.11, 0.14), 4), ((0.20, 0.14, 0.45), (0.20, 0.14, 0.14), 4),
    ((0.17, -0.75, 1.62), (-0.14, -0.75, 1.27), 4)]


def bolts():
    """flat zigzag ribbons just off the skin; also returns points along them, for the glow around"""
    r, along = random.Random(11), []
    layers = [([], [], 0.008, 0.0055), ([], [], 0.0, 0.0100)]          # edge, core: points, faces, how much wider, how far off the skin
    for a, b, n in BOLTS:
        for side in ((1, -1) if a[0] * b[0] > 0 else (1,)):
            a1, b1 = np.array(a) * (side, 1, 1), np.array(b) * (side, 1, 1)
            if min(a[2], b[2]) > 1.1:
                a1, b1 = body.seat(a1), body.seat(b1)
            kinks = []
            for k in range(n + 1):
                c, up = onto([a1 + (b1 - a1) * (k + (r.uniform(-0.2, 0.2) if 0 < k < n else 0)) / n])
                across = np.cross(up[0], b1 - a1)
                across /= np.linalg.norm(across)
                c, _ = onto([c[0] + across * (0 if k in (0, n) else (0.068 if k % 2 else -0.068) * r.uniform(0.75, 1.2))])
                kinks.append(c[0])
            path = [kinks[0]]
            for p, q in zip(kinks, kinks[1:]):
                path += [p + (q - p) * t for t in (1 / 3, 2 / 3, 1)]
            path, up = onto(path)
            along.append(path)
            m = len(path) - 1
            for pts, faces, more, off in layers:
                last = None
                for k in range(m + 1):
                    d = path[min(k + 1, m)] - path[max(k - 1, 0)]
                    w = np.cross(up[k], d)
                    w /= np.linalg.norm(w)
                    size = 0.003 + (0.0115 + more) * min(1, 2.6 * k / m, 2.6 * (m - k) / m) * (1.35 if 0 < k < m and k % 3 == 0 else 1)
                    i = len(pts)
                    pts += [path[k] + up[k] * off + w * size, path[k] + up[k] * off - w * size]
                    if last is not None:
                        faces.append((last, i, i + 1, last + 1))
                    last = i
    out = []
    for pts, faces, _, _ in layers:
        o = kit.obj('bolts', pts, faces)
        for f in o.data.polygons:                          # every ribbon must face outwards
            if np.dot(slope(np.array(f.center)[None], body.whale)[0], np.array(f.normal)) < 0:
                f.flip()
        o.data.update()
        out.append(o)
    return out[0], out[1], np.concatenate(along)
