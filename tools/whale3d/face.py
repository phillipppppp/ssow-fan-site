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


def gaps(half, out, up=0.0):
    """the dark lines between the teeth"""
    at = [(x, -0.80) for x in (0.0, 0.078, 0.156, 0.234)] + [(0.34, y) for y in (-0.665, -0.585, -0.505, -0.425, -0.345, -0.265, -0.19)]
    pts, faces = [], []
    for side in (1, -1):
        for x, y in at[0 if side > 0 else 1:]:
            c, n = onto([(side * x, y, float(body.middle(np.array(y), up)))], lambda q: head(q) - out)
            n = n[0] * (1, 1, 0) / np.linalg.norm(n[0][:2])
            h = half * (1 - 0.85 * float(body.step(-0.275, -0.055, np.array(y))))
            c = np.array((c[0][0], c[0][1], float(body.middle(c[0][1], up)))) + n * 0.009
            t = np.cross((0, 0, 1), n) * 0.0048
            faces.append(range(len(pts), len(pts) + 4))
            pts += [c - t - (0, 0, h), c + t - (0, 0, h), c + t + (0, 0, h), c - t + (0, 0, h)]
    return kit.obj('gaps', pts, faces)


def eye_part(size, push, squash, lid=None, tip=0.0, seg=16):
    """both eyeballs (or pupils, or lids). lid: how far down a lid stays open; tip: slanted"""
    parts = []
    for side in (1, -1):
        flip = Vector((side, 1, 1))
        at, look = Vector(body.EYE) * flip, (Vector(body.EYE_LOOK) * flip).normalized()
        s = body.EYE_SIZE * size
        bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg * 2 // 3, radius=1)
        b = items.settle(bpy.context.object, Matrix.LocRotScale(at + look * body.EYE_SIZE * push, look.to_track_quat('Z', 'Y'), Vector((s, s, s * squash))))
        if lid is not None:
            bm = bmesh.new()
            bm.from_mesh(b.data)
            across = look.cross(Vector((0, 0, 1))).normalized() * side
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=at + Vector((0, 0, lid)), plane_no=(Vector((0, 0, -1)) + across * tip).normalized(), clear_outer=True)
            bm.to_mesh(b.data)
            bm.free()
        parts.append(b)
    o = items.merge(parts, 70)
    at = kit.points(o)
    return kit.trim(o, (head(at) < -0.020) | (push > 0.3) & (eyeball(at) < -0.004))          # never seen: the back of an eye, or of a pupil


def stubble():
    r, spots = random.Random(4), []
    for _ in range(150):
        a = r.uniform(-1, 1)
        y = -0.62 + 0.34 * max(0, abs(a) - 0.55) / 0.45 if abs(a) > 0.55 else -0.70
        spots.append((a * 0.29, y, r.uniform(0.985, 1.11) if r.random() < 0.72 else r.uniform(1.185, 1.235)))
    p, n = onto(spots, head)
    pts, faces = [], []
    for c, up in zip(p, n):
        u = np.cross(up, (0.3, 0.1, 0.9))
        u /= np.linalg.norm(u)
        w = np.cross(up, u)
        faces.append(range(len(pts), len(pts) + 4))
        pts += [c + up * 0.004 + (u * a + w * b) * 0.0085 for a, b in ((1, 0), (0, 1), (-1, 0), (0, -1))]
    return kit.obj('stubble', pts, faces)


BOLTS = [   # from, to, how many zigzags; mirrored to the other side unless it is in the middle
    ((0.20, 0.30, 1.66), (0.31, 0.08, 1.12), 5), ((0.32, -0.62, 1.64), (0.31, -0.36, 1.22), 4), ((0.10, 0.28, 1.74), (0.17, -0.56, 1.70), 6),
    ((0.22, -0.22, 0.98), (0.07, -0.28, 0.58), 4), ((0.16, 0.24, 1.0), (0.11, 0.24, 0.56), 4), ((0.36, 0.02, 1.0), (0.82, 0.0, 0.96), 5),
    ((0.38, -0.11, 0.87), (0.80, -0.10, 0.85), 5), ((0.25, -0.10, 0.47), (0.21, -0.11, 0.14), 4), ((0.20, 0.14, 0.45), (0.20, 0.14, 0.14), 4),
    ((0.17, -0.75, 1.62), (-0.14, -0.75, 1.27), 4)]


def bolts():
    """flat zigzag ribbons just off the skin; also returns points along them, for the glow around"""
    r, along = random.Random(11), []
    layers = [([], [], 0.013, 0.0055), ([], [], 0.0, 0.0100)]          # edge, core: points, faces, how much wider, how far off the skin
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
                    size = 0.003 + (0.020 + more) * min(1, 2.6 * k / m, 2.6 * (m - k) / m) * (1.35 if 0 < k < m and k % 3 == 0 else 1)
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
