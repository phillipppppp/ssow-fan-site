# ============================================================
#  items.py - trait models worn on the head or held in the hand.
#  Each one is built where it sits on the whale in its T-pose.
#  An item is a list of (material name, object).
# ============================================================

import bpy
import bmesh
import math
import numpy as np
from mathutils import Matrix, Vector
import body
import kit
from clay import ball, tube, box, join, cut, both, tilt, mirror

H = ((-0.62, -0.95, 0.9), (0.62, 0.62, 2.15))


def prim(kind, at=(0, 0, 0), turn=(0, 0, 0), size=(1, 1, 1), **kw):
    getattr(bpy.ops.mesh, 'primitive_' + kind + '_add')(**kw)
    o = bpy.context.object
    o.matrix_world = Matrix.LocRotScale(Vector(at), __import__('mathutils').Euler([math.radians(t) for t in turn]), Vector(size))
    kit.only(o)
    bpy.ops.object.transform_apply()
    return o


def rod(a, b, r0, r1=None, sides=10):
    """a cylinder or cone from a to b"""
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=r0, radius2=r0 if r1 is None else r1, depth=(b - a).length)
    o = bpy.context.object
    o.matrix_world = Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    kit.only(o)
    bpy.ops.object.transform_apply()
    return o


def bend(points, r, r_end=None, sides=8):
    """a smooth bent tube through points"""
    c = bpy.data.curves.new('c', 'CURVE')
    c.dimensions = '3D'
    c.bevel_depth, c.bevel_resolution, c.resolution_u, c.use_fill_caps = 1.0, sides // 4, 5, True
    s = c.splines.new('NURBS')
    s.points.add(len(points) - 1)
    for i, p in enumerate(points):
        s.points[i].co = (*p, 1)
        k = i / (len(points) - 1)
        s.points[i].radius = r + ((r if r_end is None else r_end) - r) * k
    s.use_endpoint_u, s.order_u = True, 3
    o = bpy.data.objects.new('c', c)
    bpy.context.scene.collection.objects.link(o)
    kit.only(o)
    bpy.ops.object.convert(target='MESH')
    return bpy.context.object


def merge(objs, smooth=35):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.object
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth))
    return o


def plate(outline, x, thick):
    """a flat shape in the side view (y, z), standing at x"""
    bm = bmesh.new()
    f = bm.faces.new([bm.verts.new((x, y, z)) for y, z in outline])
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(thick, 0, 0), verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    m = bpy.data.meshes.new('plate')
    bm.to_mesh(m)
    o = bpy.data.objects.new('plate', m)
    bpy.context.scene.collection.objects.link(o)
    return o


# ---------- on the head ----------

def straw_hat():
    c = (0, 0.15, 1.712)
    def lie(p):
        return tilt(p, c, 19)
    def straw(p):
        q = lie(p) - np.array(c)
        r = np.sqrt(q[..., 0] ** 2 + q[..., 1] ** 2)
        a = np.arctan2(q[..., 1], q[..., 0])
        wave = 0.010 * np.sin(a * 3 + 0.6)
        brim = np.maximum(np.abs(q[..., 2] - wave - 0.05 * (r / 0.46) ** 2) - 0.017, r - 0.46)
        crown = join(np.maximum(r - 0.272 + 0.12 * np.clip(q[..., 2], 0, 1), q[..., 2] - 0.17), ball(q, (0, 0, 0.15), (0.24, 0.24, 0.065)), 0.04)
        return join(brim, np.maximum(crown, -q[..., 2]), 0.03)
    def band(p):
        q = lie(p) - np.array(c)
        r = np.sqrt(q[..., 0] ** 2 + q[..., 1] ** 2)
        return np.maximum(np.maximum(r - 0.286 + 0.12 * np.clip(q[..., 2], 0, 1), np.abs(q[..., 2] - 0.058) - 0.032), 0.2 - r)
    return [('straw', kit.skin('hat', straw, *H, 0.012, 1700)), ('red', kit.skin('band', band, *H, 0.012, 420))]


def vr():
    def visor(p):
        q = mirror(p)
        hug = body.head(q) - 0.085
        lean = q[..., 1] + 0.16 * (q[..., 2] - 1.42)                            # a chunky box round the eyes
        region = np.maximum(np.abs(lean + 0.235) - 0.175, 1.265 - q[..., 2])
        return both(hug, region, 0.045)
    def led(p):
        q = mirror(p)
        lean = q[..., 1] + 0.16 * (q[..., 2] - 1.42)
        return both(body.head(q) - 0.092, np.maximum(np.abs(lean + 0.36) - 0.009, np.abs(q[..., 2] - 1.45) - 0.12), 0.004)
    def strap(p):
        q = mirror(p)
        return both(body.head(q) - 0.022, np.maximum(np.abs(q[..., 2] - 1.455) - 0.045, -0.08 - q[..., 1]), 0.012)
    gone = lambda p: body.whale(p) < -0.01
    return [('led', kit.skin('led', led, *H, 0.0075, 160, gone)), ('visor', kit.skin('visor', visor, *H, 0.018, 1000, gone)), ('rubber', kit.skin('strap', strap, *H, 0.018, 300, gone))]


def turtle_glasses():
    shades, shine = [], []
    for s in (1, -1):
        x = s * 0.405
        shades.append(plate([(0.40, 1.70), (-0.40, 1.74), (-0.68, 1.85), (-0.08, 1.21)], x, s * 0.035))
        shine.append(plate([(0.02, 1.665), (-0.10, 1.665), (-0.16, 1.40), (-0.11, 1.35)], x + s * 0.034, s * 0.006))
        shine.append(plate([(-0.17, 1.665), (-0.21, 1.665), (-0.22, 1.47), (-0.19, 1.44)], x + s * 0.034, s * 0.006))
    shades.append(bend([(0.42, -0.30, 1.72), (0.36, -0.33, 1.83), (0, -0.34, 1.845), (-0.36, -0.33, 1.83), (-0.42, -0.30, 1.72)], 0.024, 0.024))
    return [('gloss', merge(shades, 20)), ('shine', merge(shine, 20))]


def headphones():
    shell, pad, dot, arch = [], [], [], []
    for s in (1, -1):
        turn = (0, 90, 0)
        shell.append(prim('cylinder', (s * 0.435, 0.12, 1.40), turn, (1, 1, 1), vertices=24, radius=0.165, depth=0.10))
        pad.append(prim('cylinder', (s * 0.487, 0.12, 1.40), turn, (1, 1, 1), vertices=24, radius=0.125, depth=0.02))
        dot.append(prim('uv_sphere', (s * 0.492, 0.12, 1.40), (0, 0, 0), (0.035, 0.075, 0.075), segments=16, ring_count=10, radius=1))
    a = [(0.44 * math.cos(t), 0.12, 1.42 + 0.44 * math.sin(t)) for t in np.linspace(0, math.pi, 11)]
    arch.append(bend(a, 0.034, 0.034))
    return [('white', merge(shell + arch, 40)), ('navy', merge(pad, 40)), ('yellow', merge(dot, 60))]


def cigar():
    a, d = Vector((0.175, -0.64, 1.145)), Vector((0.42, -0.90, 0.02)).normalized()
    return [('cigar', merge([rod(a, a + d * 0.27, 0.040, 0.044, 14)], 40)), ('paper', rod(a + d * 0.06, a + d * 0.095, 0.046, 0.046, 14)), ('ember', merge([rod(a + d * 0.268, a + d * 0.30, 0.044, 0.034, 14)], 40))]


def hoop():
    ring = prim('torus', (0, -0.50, 1.865), (0, 90, 0), (1, 1, 1), major_segments=28, minor_segments=8, major_radius=0.115, minor_radius=0.0125)
    return [('gold', merge([ring, prim('uv_sphere', (0, -0.50, 1.98), (0, 0, 0), (0.028, 0.028, 0.028), segments=12, ring_count=8, radius=1)], 60))]


def tears():
    out = []
    for s in (1, -1):
        e = Vector(body.EYE) * Vector((s, 1, 1))
        look = (Vector(body.EYE_LOOK) * Vector((s, 1, 1))).normalized()
        out.append(prim('uv_sphere', e + look * 0.062 + Vector((0, 0, -0.10)), (0, 0, 0), (0.026, 0.026, 0.048), segments=12, ring_count=8, radius=1))
        out.append(prim('uv_sphere', e + look * 0.045 + Vector((s * 0.01, -0.02, -0.19)), (0, 0, 0), (0.019, 0.019, 0.034), segments=12, ring_count=8, radius=1))
    return [('tear', merge(out, 60))]


# ---------- in the right hand: pointing forwards in the T-pose ----------

def trident():
    x, z = -0.885, 0.865
    g = [rod((x, 0.62, z), (x, -0.70, z), 0.026, 0.026, 12), prim('uv_sphere', (x, 0.64, z), (0, 0, 0), (0.045, 0.06, 0.045), segments=12, ring_count=8, radius=1)]
    for y, r in ((-0.55, 0.044), (-0.62, 0.058), (-0.70, 0.072), (-0.78, 0.058)):
        g.append(prim('uv_sphere', (x, y, z), (0, 0, 0), (r, 0.04, r), segments=14, ring_count=8, radius=1))
    g.append(rod((x, -0.80, z), (x, -1.02, z), 0.030, 0.052, 10))                  # the middle spear
    g.append(rod((x, -1.02, z), (x, -1.22, z), 0.075, 0.0, 8))
    for s in (1, -1):
        g.append(bend([(x, -0.74, z), (x + s * 0.12, -0.74, z), (x + s * 0.21, -0.82, z), (x + s * 0.19, -0.98, z), (x + s * 0.165, -1.10, z)], 0.030, 0.034))
        g.append(rod((x + s * 0.165, -1.07, z), (x + s * 0.15, -1.21, z), 0.058, 0.0, 8))
        g.append(bend([(x + s * 0.03, -0.72, z - 0.03), (x + s * 0.10, -0.66, z - 0.05), (x + s * 0.12, -0.58, z - 0.02)], 0.018, 0.008))   # squid arms
    gem = prim('uv_sphere', (x, -0.90, z + 0.032), (0, 0, 0), (0.036, 0.052, 0.036), segments=12, ring_count=8, radius=1)
    return [('gold', merge(g, 50)), ('gem', merge([gem], 60))]


ALL = {'straw_hat': (straw_hat, 'head'), 'vr': (vr, 'head'), 'turtle_glasses': (turtle_glasses, 'head'), 'headphones': (headphones, 'head'),
       'cigar': (cigar, 'head'), 'hoop': (hoop, 'head'), 'tears': (tears, 'head'), 'trident': (trident, 'righthand')}
