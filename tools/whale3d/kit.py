# ============================================================
#  kit.py - helpers for turning shapes into game-ready Blender
#  meshes: remeshing, soft crease shading, flat texture mapping.
# ============================================================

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
    have = triangles(o)
    if have > target:
        apply(o, 'DECIMATE', ratio=target / have, use_symmetry=True, symmetry_axis='X')
    o.data.shade_smooth()
    return o


def finish(o, shape=body.whale, crease=0.16):
    """Soft shading in the creases (vertex colours) and a flat front-on texture mapping."""
    m = o.data
    pts = points(o)
    nor = np.array([v.normal for v in m.vertices])
    dark = np.zeros(len(pts))
    for d, w in ((0.03, 0.35), (0.07, 0.35), (crease, 0.30)):
        dark += w * np.clip(1 - shape(pts + nor * d) / d, 0, 1)
    light = 1 - 0.62 * np.clip(dark, 0, 1) ** 1.1
    c = m.color_attributes.new('Color', 'FLOAT_COLOR', 'POINT')
    rgba = np.ones((len(pts), 4))
    rgba[:, :3] = light[:, None]
    c.data.foreach_set('color', rgba.ravel())
    uv = m.uv_layers.new(name='UVMap')
    loops = np.empty(len(m.loops), int)
    m.loops.foreach_get('vertex_index', loops)
    uv.data.foreach_set('uv', np.stack([pts[loops, 0] / 2.3 + 0.5, pts[loops, 2] / 2.3 + 0.05], axis=1).ravel())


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
