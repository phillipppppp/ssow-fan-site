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


DETAIL = 1.0                        # the Low graphics model uses fewer triangles


def skin(name, fn, lo, hi, step, target, hidden=None):
    """Wrap a shape, then bring it down to about `target` triangles.
    hidden(points): where it is True the surface can't be seen and is thrown away."""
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
        apply(o, 'DECIMATE', ratio=target / have, use_symmetry=True, symmetry_axis='X')
    o.data.shade_smooth()
    return o


def quads(name, fn, lo, hi, step, target, hidden=None):
    """Like skin(), but rebuilt as even quads: for the body, which has to bend."""
    target = int(target * DETAIL)
    for k in range(8):                                  # it is picky about the raw surface: nudge the grid until it's happy
        o = obj(name, *clay.mesh(fn, lo, hi, step * (1 + k * 0.037)))
        only(o)
        bpy.ops.object.quadriflow_remesh(use_mesh_symmetry=True, smooth_normals=True, mode='FACES', target_faces=target // 2, seed=3)
        if triangles(o) < target * 1.3:
            break
        bpy.data.objects.remove(o)
    else:
        print('NOTE', name, 'was simplified instead of rebuilt as quads')
        return skin(name, fn, lo, hi, step * 0.9, target / DETAIL, hidden)
    # it shrinks round shapes a little: pull every point back onto the true surface
    pts, e = points(o), 0.002
    for _ in range(3):
        slope = np.stack([fn(pts + np.eye(3)[k] * e) - fn(pts - np.eye(3)[k] * e) for k in range(3)], axis=1) / (2 * e)
        pts = pts - fn(pts)[:, None] * slope / np.maximum((slope ** 2).sum(axis=1), 0.05)[:, None]
    o.data.vertices.foreach_set('co', pts.ravel())
    if hidden is not None:
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.verts.ensure_lookup_table()
        gone = hidden(pts)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(gone[v.index] for v in f.verts)], context='FACES')
        bm.to_mesh(o.data)
        bm.free()
    o.data.update()
    o.data.shade_smooth()
    return o


def finish(o, shape=body.whale, cloth=None, zap=None):
    """Vertex colours: red = soft shading in the creases, green = how close a lightning bolt is.
    cloth: 'top' or 'legs', how it lies on the outfit's picture: its front half above, its back half below."""
    m = o.data
    pts = points(o)
    nor = np.array([v.normal for v in m.vertices])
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
    if cloth is None:
        return
    drop = 0.14 if cloth == 'legs' else 0.0
    for f in m.polygons:
        back = f.center.y > 0.02
        for i in f.loop_indices:
            x, _, z = pts[m.loops[i].vertex_index]
            v = (z - drop + 0.05) / 2.4
            uv[i].uv = (((-x if back else x) + 1.05) / 2.1, v if back else 0.5 + v)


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
