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


def slope(p, fn, e=0.002):
    p = np.asarray(p, float)
    return np.stack([fn(p + np.eye(3)[k] * e) - fn(p - np.eye(3)[k] * e) for k in range(3)], axis=-1) / (2 * e)


def onto(p, fn=body.whale):
    """slide points onto the surface; returns them and which way is out"""
    p = np.array(p, float)
    for _ in range(5):
        g = slope(p, fn)
        p = p - fn(p)[..., None] * g / np.maximum((g ** 2).sum(-1), 0.05)[..., None]
    g = slope(p, fn)
    return p, g / np.linalg.norm(g, axis=-1, keepdims=True)


def eye_part(size, push, squash, lid=None, tip=0.0, seg=14):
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
    return items.merge(parts, 70)


def stubble():
    r, spots = random.Random(4), []
    for _ in range(150):
        a = r.uniform(-1, 1)
        y = -0.62 + 0.34 * max(0, abs(a) - 0.55) / 0.45 if abs(a) > 0.55 else -0.70
        spots.append((a * 0.29, y, r.uniform(0.985, 1.11) if r.random() < 0.72 else r.uniform(1.185, 1.235)))
    p, n = onto(spots, lambda q: body.head(body.mirror(q)))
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
