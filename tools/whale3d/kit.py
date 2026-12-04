# ============================================================
#  kit.py - helpers for turning shapes into game-ready Blender
#  meshes: remeshing, soft crease shading, flat texture mapping.
# ============================================================

import bmesh
import bpy
import numpy as np
from mathutils import Vector
import clay
import body
import rig


def obj(name, pts, faces):
    m = bpy.data.meshes.new(name)
    m.from_pydata([tuple(p) for p in pts], [], [tuple(int(i) for i in f) for f in faces])
    m.shade_smooth()
    o = bpy.data.objects.new(name, m)
    bpy.context.scene.collection.objects.link(o)
    return o


def only(o):
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def apply(o, kind, **settings):
    m = o.modifiers.new('m', kind)
    for k, v in settings.items():
        setattr(m, k, v)
    only(o)
    bpy.ops.object.modifier_apply(modifier=m.name)


def triangles(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def points(o):
    a = np.empty(len(o.data.vertices) * 3)
    o.data.vertices.foreach_get('co', a)
    return a.reshape(-1, 3)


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


def trim(o, gone):
    """Throw away the faces whose points are all gone."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(gone[v.index] for v in f.verts)], context='FACES')
    bm.to_mesh(o.data)
    bm.free()
    return o


DETAIL = 1.0                        # the Low graphics model uses fewer triangles


def skin(name, fn, lo, hi, step, target, hidden=None, bends=None, edges=None):
    """Wrap a shape, then bring it down to about `target` triangles.
    hidden(points): where it is True the surface can't be seen and is thrown away.
    edges(points): 1 along a cut edge that has to stay neat."""
    pts, quads = clay.mesh(fn, lo, hi, step)
    if hidden is not None:
        gone = hidden(pts)
        quads = quads[~gone[quads].all(axis=1)]
        used = np.unique(quads)
        back = np.zeros(len(pts), int)
        back[used] = np.arange(len(used))
        pts, quads = pts[used], back[quads]
    o = obj(name, pts, quads)
    target *= DETAIL
    have = triangles(o)
    if have > target:
        if bends:                                        # keep more of them where it bends (between two bones), and on the face, hands and feet
            w = {n: np.broadcast_to(v, len(pts)) for n, v in rig.weights(pts, bends).items()}
            care = np.clip(1.6 * (1 - np.max(list(w.values()), axis=0)), 0, 1)
            care = np.maximum(care, sum(v * 0.6 for n, v in w.items() if n.endswith(('Head', 'Hand', 'Foot', 'ToeBase'))))
            if edges:
                care = np.maximum(care, edges(pts))
            g = o.vertex_groups.new(name='bends')
            for k in range(11):
                g.add([int(i) for i in np.nonzero(np.round(care * 10) == k)[0]], k / 10, 'REPLACE')
        apply(o, 'DECIMATE', ratio=target / have, use_symmetry=True, symmetry_axis='X', **(dict(vertex_group='bends', vertex_group_factor=0.3, invert_vertex_group=True) if bends else {}))
        o.vertex_groups.clear()
        o.data.vertices.foreach_set('co', onto(points(o), fn)[0].ravel())          # some slide off flat ends: back onto the surface
    o.data.shade_smooth()
    return o


def finish(o, shape=body.whale, cloth=None, zap=None, under=None, fn=None):
    """Vertex colours: red = soft shading in the creases, green = how close a lightning bolt is.
    cloth: 'top' or 'legs', how it lies on the outfit's picture: the front at the top, the back below it. 'neck' or 'ring': on the strip at the bottom.
    under: the clothes; which of them hide each point of the skin goes where the picture would (the game leaves those bits out)."""
    m = o.data
    pts = points(o)
    nor = onto(pts, fn)[1] if fn else np.array([v.normal for v in m.vertices])
    dark = np.zeros(len(pts))
    if shape is not None:
        for d, w in ((0.03, 0.35), (0.07, 0.35), (0.16, 0.30)):
            dark += w * np.clip(1 - shape(pts + nor * d) / d, 0, 1)
    rgba = np.ones((len(pts), 4))
    rgba[:, 0] = 1 - 0.62 * np.clip(dark, 0, 1) ** 1.1
    rgba[:, 1:3] = 0
    if zap is not None:
        near = np.min(np.linalg.norm(pts[:, None] - zap[None], axis=2), axis=1)
        rgba[:, 1] = np.exp(-(near / 0.062) ** 2)
    m.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', rgba.ravel())
    uv = m.uv_layers.new(name='UVMap').data
    if under:
        hid = sum((fn(pts) < -0.014) * 2 ** k for k, fn in enumerate(under))
        for l in m.loops:
            uv[l.index].uv = (hid[l.vertex_index], 0)
    if cloth is None:
        return
    if cloth in ('neck', 'ring'):
        a, d = body.round_neck(pts, cloth == 'ring')
        for l in m.loops:
            uv[l.index].uv = ((0.05 + a[l.vertex_index] * 2.35) / 2.1, (0.4 - d[l.vertex_index] * 2) / 2.8)
        return
    drop = 0.14 if cloth == 'legs' else 0.0
    for f in m.polygons:
        back = f.center.y > 0.02
        for i in f.loop_indices:
            x, _, z = pts[m.loops[i].vertex_index]
            uv[i].uv = (((-x if back else x) + 1.05) / 2.1, (z - drop + 0.05 + (0.4 if back else 1.6)) / 2.8)


def colour(name, rgb, rough=0.6, metal=0.0, glow=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    n = m.node_tree.nodes['Principled BSDF'].inputs
    n['Base Color'].default_value = (*rgb, 1)
    n['Roughness'].default_value = rough
    n['Metallic'].default_value = metal
    if glow:
        n['Emission Color'].default_value = (*glow, 1)
        n['Emission Strength'].default_value = 2.0
    return m


def hexa(h):
    """'#rrggbb' as Blender's linear colour"""
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)
