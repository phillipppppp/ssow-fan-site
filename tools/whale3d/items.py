# ============================================================
#  items.py - trait models worn on the head or held in the hand.
#  Each one is built where it sits on the (stocky) whale in its
#  T-pose. An item is a list of (material name, object).
# ============================================================

import bpy
import bmesh
import math
import numpy as np
from mathutils import Euler, Matrix, Vector
import body
import kit
from clay import ball, tube, box, join, cut, both, tilt, mirror

H = ((-0.62, -0.95, 0.9), (0.62, 0.72, 2.2))
hidden = lambda p: body.head(mirror(p)) < -0.012


# ---------- simple solid shapes ----------

def settle(o, matrix):
    o.matrix_world = matrix
    kit.only(o)
    bpy.ops.object.transform_apply()
    return o


def prim(kind, at=(0, 0, 0), turn=(0, 0, 0), size=(1, 1, 1), **kw):
    getattr(bpy.ops.mesh, 'primitive_' + kind + '_add')(**kw)
    return settle(bpy.context.object, Matrix.LocRotScale(Vector(at), Euler([math.radians(t) for t in turn]), Vector(size)))


def blob(at, r, seg=14):
    r = (r, r, r) if isinstance(r, (int, float)) else r
    return prim('uv_sphere', at, (0, 0, 0), r, segments=seg, ring_count=max(6, seg * 2 // 3), radius=1)


def rod(a, b, r0, r1=None, sides=10):
    """a cylinder or cone from a to b"""
    a, b = Vector(a), Vector(b)
    bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=r0, radius2=r0 if r1 is None else r1, depth=(b - a).length)
    return settle(bpy.context.object, Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4())


def bend(points, r, r_end=None, sides=8, smooth=4):
    """a smooth bent tube through points, that can thin out (r can also be a list, one for each point)"""
    c = bpy.data.curves.new('c', 'CURVE')
    c.dimensions = '3D'
    c.bevel_depth, c.bevel_resolution, c.resolution_u, c.use_fill_caps = 1.0, sides // 4, smooth, True
    s = c.splines.new('NURBS')
    s.points.add(len(points) - 1)
    for i, p in enumerate(points):
        s.points[i].co = (*p, 1)
        s.points[i].radius = r[i] if isinstance(r, list) else r + ((r if r_end is None else r_end) - r) * i / (len(points) - 1)
    s.use_endpoint_u, s.order_u = True, 3
    o = bpy.data.objects.new('c', c)
    bpy.context.scene.collection.objects.link(o)
    kit.only(o)
    bpy.ops.object.convert(target='MESH')
    return bpy.context.object


def merge(objs, smooth=45):
    if len(objs) > 1:
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
    else:
        kit.only(objs[0])
    o = bpy.context.object
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth))
    return o


# ---------- the hat socket: the back of the head, tipped back like in the art ----------

SEAT, LEAN = (0.0, 0.092, 1.668), 20
BIG = 1.10                                              # hats are a little oversized, to be seen from the game's camera
ON_HEAD = Matrix.Translation(SEAT) @ Matrix.Rotation(math.radians(-LEAN), 4, 'X') @ Matrix.Scale(BIG, 4)


def seat(p):
    """points -> the hat's own space: middle of the head opening at 0, up is +Z, the front is -Y"""
    return (tilt(p, SEAT, LEAN) - np.array(SEAT)) / BIG


def put(o):
    """a solid built in the hat's own space -> onto the head"""
    return settle(o, ON_HEAD @ o.matrix_world)


def hat(fn, target, step=0.014, low=0.0):
    """a soft shape given in the hat's own space: fn(x, y, z, r, angle, points). low: pulled down this far"""
    def shape(p):
        q = seat(p)
        return fn(q[..., 0], q[..., 1], q[..., 2] + low, np.sqrt(q[..., 0] ** 2 + q[..., 1] ** 2), np.arctan2(q[..., 1], q[..., 0]), p)
    return kit.skin('hat', shape, *H, step, target, hidden)


def crown(r, z, r0, r1, height, soft=0.05):
    """an upright, slightly tapered, rounded cylinder"""
    side = r - (r0 + (r1 - r0) * np.clip(z / height, 0, 1))
    return both(side, np.maximum(z - height, -z - 0.05), soft)


def straw_hat():
    def straw(x, y, z, r, a, p):
        edge = 0.475 + 0.010 * np.sin(a * 23) + 0.006 * np.sin(a * 37 + 1)          # frayed
        brim = np.maximum(np.abs(z - 0.02 - 0.16 * np.clip(r - 0.28, 0, 1) ** 1.5 - 0.010 * np.sin(a * 3)) - 0.015, r - edge)
        return join(brim, crown(r, z, 0.292, 0.250, 0.205, 0.06), 0.03)
    band = lambda x, y, z, r, a, p: np.maximum(np.maximum(r - 0.303 + 0.20 * np.clip(z, 0, 1), np.abs(z - 0.073) - 0.040), 0.2 - r)
    return [('straw', hat(straw, 1500, 0.012)), ('red', hat(band, 420, 0.011))]


def fisherman_hat():
    def f(x, y, z, r, a, p):
        wave = 0.030 * np.sin(a * 2 + 0.5) + 0.016 * np.sin(a * 5)
        droop = 0.50 * (0.12 + 0.88 * body.step(-0.16, 0.20, y))                                    # down at the back, flat over the face
        brim = np.maximum(np.abs(z - 0.015 + droop * np.clip(r - 0.29, 0, 1) + wave * np.clip((r - 0.28) / 0.2, 0, 1)) - 0.015, r - 0.475)
        return join(brim, crown(r, z, 0.300, 0.235, 0.175, 0.08), 0.04)
    cord = lambda p: both(body.head(mirror(p)) - 0.009, np.maximum(np.abs(p[..., 1] - 0.10 + 0.42 * (1.60 - p[..., 2])) - 0.0095, p[..., 2] - 1.62), 0.004)
    return [('khaki', hat(f, 1200, 0.013)), ('cord', kit.skin('c', cord, *H, 0.0085, 420, hidden))]


def seaman_hat():
    cup = lambda x, y, z, r, a, p: join(crown(r, z, 0.262, 0.215, 0.165, 0.08), np.maximum(np.abs(r - 0.285 - 0.10 * z) - 0.020, np.abs(z - 0.065) - 0.070), 0.02)
    lines = [np.array([0.085, 0.108])]
    stripe = lambda x, y, z, r, a, p: np.maximum(np.minimum(np.abs(z - 0.088), np.abs(z - 0.113)) - 0.0055, np.abs(r - 0.287 - 0.10 * z) - 0.024)
    return [('white', hat(cup, 1000, 0.013)), ('navy', hat(stripe, 520, 0.0075))]


CAP = 0.055                                             # soft caps are pulled down over the head


def cap_shape(thick, low_back=0.0, low_front=0.0, grow=0.0):
    """a soft cap that hugs the back of the head"""
    def f(x, y, z, r, a, p):
        edge = low_back * np.clip(y / 0.3, 0, 1) + low_front * np.clip(-y / 0.3, 0, 1)
        return both(body.head(mirror(p)) - thick - grow * np.clip(z, 0, 0.3), np.maximum(-z - edge, -y - 0.34), 0.02)
    return f


def beanie():
    cuff = lambda x, y, z, r, a, p: both(body.head(mirror(p)) - 0.060, np.maximum(np.abs(z - 0.028) - 0.036, -y - 0.33), 0.02)
    return [('charcoal', hat(cap_shape(0.040, 0.02, 0, 0.14), 900, low=CAP)), ('charcoal2', hat(cuff, 600, 0.013, CAP))]


def cowboy_hat():
    def f(x, y, z, r, a, p):
        lift = 1.30 * np.clip(np.abs(x) - 0.22, 0, 1) ** 1.35 - 0.10 * np.clip(np.abs(y) - 0.25, 0, 1)
        brim = np.maximum(np.abs(z - 0.015 - lift) - 0.016, np.sqrt((x / 0.50) ** 2 + (y / 0.56) ** 2) * 0.5 - 0.5)
        top = crown(np.sqrt((x / 0.94) ** 2 + (y / 1.06) ** 2), z, 0.290, 0.225, 0.245, 0.07)
        dent = ball(np.stack([x, y, z], -1), (0, 0.02, 0.30), (0.062, 0.21, 0.085))
        return join(brim, cut(top, dent, 0.05), 0.03)
    band = lambda x, y, z, r, a, p: np.maximum(np.maximum(np.sqrt((x / 0.94) ** 2 + (y / 1.06) ** 2) - 0.303 + 0.26 * np.clip(z, 0, 1), np.abs(z - 0.055) - 0.022), 0.2 - r)
    return [('leather', hat(f, 1500, 0.012)), ('leather2', hat(band, 360, 0.011))]


def knot(at, size, tails):
    out = [blob(at, (size, size * 0.8, size * 0.8), 12)]
    for t in tails:
        a = Vector(at)
        out.append(bend([a, a + Vector((t[0] * 0.4, 0.05, t[2] * 0.4)), a + Vector(t)], size * 0.75, size * 0.35, 6, 3))
    return out


def sushi_chef():
    roll = lambda x, y, z, r, a, p: both(body.head(mirror(p)) - 0.056, np.maximum(np.abs(z - 0.030) - 0.034, -y - 0.31), 0.02)
    return [('navy', merge([hat(cap_shape(0.036, 0.03, 0, 0.18), 900, low=CAP)] + knot((0, 0.440, 1.53), 0.060, [(0.10, 0.05, -0.05), (-0.10, 0.05, -0.05)]), 60)), ('indigo', hat(roll, 560, 0.013, CAP))]


def bandana():
    return [('blue', merge([hat(cap_shape(0.028, 0.16, 0.07), 1000, low=CAP)] + knot((0.0, 0.440, 1.40), 0.052, [(0.11, 0.08, -0.20), (-0.07, 0.10, -0.24)]), 60)),
            ('sky', hat(lambda x, y, z, r, a, p: both(body.head(mirror(p)) - 0.033, np.maximum(np.abs(z + 0.035 + 0.12 * np.clip(y / 0.3, 0, 1)) - 0.011, -y - 0.33), 0.004), 420, 0.0085, CAP))]


def graduation_cap():
    board = put(prim('cube', (0, 0, 0.142), (0, 0, 45), (0.335, 0.335, 0.014)))
    button = put(blob((0, 0, 0.160), (0.03, 0.03, 0.018), 10))
    string = put(bend([(0, 0, 0.19), (0.20, 0.14, 0.195), (0.36, 0.26, 0.17), (0.375, 0.28, 0.02)], 0.010, 0.010, 6, 3))
    tassel = put(rod((0.375, 0.28, 0.03), (0.378, 0.285, -0.13), 0.018, 0.038, 10))
    return [('navy', merge([hat(cap_shape(0.030, 0.02, 0, 0.42), 700, low=CAP), board, button], 30)), ('gold', merge([string, tassel]))]


def fez():
    cone = hat(lambda x, y, z, r, a, p: crown(r, z, 0.225, 0.172, 0.285, 0.022), 700)
    t = [put(bend([(0, 0, 0.29), (0.06, 0.10, 0.31), (0.11, 0.20, 0.22), (0.115, 0.215, 0.12)], 0.009, 0.009, 6, 3)), put(rod((0.115, 0.215, 0.13), (0.118, 0.222, 0.0), 0.014, 0.030, 10))]
    return [('maroon', cone), ('black', merge(t))]


def jesters_hat():
    horns = [('green', [(0, 0.10, 0.02), (0.02, 0.26, 0.20), (0.05, 0.42, 0.20), (0.06, 0.48, 0.02)]),
             ('red', [(0, 0, 0.04), (-0.03, -0.02, 0.26), (0.02, -0.12, 0.40), (0.05, -0.24, 0.28)]),
             ('blue', [(0.05, 0.04, 0.03), (0.16, 0.06, 0.26), (0.34, 0.03, 0.36), (0.46, 0.0, 0.22)]),
             ('green', [(-0.05, 0.04, 0.03), (-0.16, 0.06, 0.26), (-0.34, 0.03, 0.36), (-0.46, 0.0, 0.22)])]
    out, bells = {}, []
    for c, pts in horns:
        out.setdefault(c, []).append(put(bend(pts, 0.135, 0.036, 12, 5)))
        bells.append(put(blob(Vector(pts[-1]) + Vector((0, 0, -0.02)), 0.042, 12)))
    return [(c, merge(o, 60)) for c, o in out.items()] + [('gold', merge(bells, 60))]


def pirate_hat():
    def f(x, y, z, r, a, p):
        flap = np.abs(y + 0.215 - 0.10 * (z / 0.3) + 0.50 * x * x) - 0.022                           # the front, folded up
        back = np.abs(y - 0.200 + 0.06 * (z / 0.3) - 0.35 * x * x) - 0.022
        edge = np.maximum(np.abs(x) - 0.47, z - 0.27 + 0.75 * x * x)
        sides = np.maximum(np.minimum(flap, back), np.maximum(edge, -z - 0.03))
        return join(sides, crown(r, z, 0.270, 0.205, 0.19, 0.06), 0.03)
    trim = lambda x, y, z, r, a, p: np.maximum(np.minimum(np.abs(y + 0.215 - 0.10 * (z / 0.3) + 0.50 * x * x), np.abs(y - 0.200 + 0.06 * (z / 0.3) - 0.35 * x * x)) - 0.030, np.maximum(np.abs(z - 0.262 + 0.75 * x * x) - 0.014, np.abs(x) - 0.46))
    skull = [put(blob((0, -0.222, 0.155), (0.052, 0.020, 0.048), 12)), put(blob((0, -0.222, 0.108), (0.030, 0.018, 0.024), 10))]
    for s in (1, -1):
        skull.append(put(rod((-s * 0.095, -0.215, 0.055), (s * 0.095, -0.205, 0.125), 0.011, 0.011, 6)))
    return [('black', hat(f, 1800, 0.0115)), ('white', merge([hat(trim, 420, 0.0105)] + skull, 60))]


def mohawk():
    def f(p):
        q = p - np.array((0, 0.03, 1.40))
        a = np.arctan2(q[..., 2], q[..., 1])                                           # 0 = straight back, 90 = straight up
        d = np.sqrt(q[..., 1] ** 2 + q[..., 2] ** 2)
        along = np.clip((a - 0.15) / 1.75, 0, 1)
        tall = 0.415 + 0.335 * along ** 0.75 + 0.010 * np.abs(np.sin(a * 14))
        side = np.abs(q[..., 0]) - 0.052 + 0.035 * np.clip((d - 0.38) / 0.3, 0, 1)
        return both(side, np.maximum(d - tall, np.maximum(0.30 - d, np.abs(a - 1.02) * 0.45 - 0.40)), 0.02)
    return [('red', kit.skin('m', f, *H, 0.014, 900, hidden))]


def headphones():
    shell, pad, dot = [], [], []
    for s in (1, -1):
        shell.append(prim('cylinder', (s * 0.430, 0.13, 1.39), (0, 90, 0), (1, 1, 1), vertices=20, radius=0.165, depth=0.11))
        pad.append(prim('cylinder', (s * 0.487, 0.13, 1.39), (0, 90, 0), (1, 1, 1), vertices=20, radius=0.125, depth=0.022))
        dot.append(blob((s * 0.492, 0.13, 1.39), (0.036, 0.076, 0.076), 14))
    arch = bend([(0.44 * math.cos(t), 0.13 - 0.04 * math.sin(t), 1.42 + 0.450 * math.sin(t)) for t in np.linspace(0, math.pi, 9)], 0.034, 0.034, 8, 3)
    return [('white', merge(shell + [arch], 40)), ('navy', merge(pad, 40)), ('yellow', merge(dot, 60))]


# ---------- over the eyes ----------

def around(p):
    """distance from the head, and where along it: y runs front to back, z up"""
    q = mirror(p)
    return body.head(q), q[..., 0], q[..., 1], q[..., 2]


def vr():
    def visor(p):
        d, x, y, z = around(p)
        lean = y + 0.16 * (z - 1.42)
        return both(d - 0.074, np.maximum(np.abs(lean + 0.235) - 0.175, 1.265 - z), 0.045)
    def led(p):
        d, x, y, z = around(p)
        return both(d - 0.081, np.maximum(np.abs(y + 0.16 * (z - 1.42) + 0.36) - 0.009, np.abs(z - 1.45) - 0.12), 0.004)
    strap = lambda p: both(around(p)[0] - 0.026, np.maximum(np.abs(p[..., 2] - 1.455) - 0.045, -0.08 - p[..., 1]), 0.012)
    return [('visor', kit.skin('v', visor, *H, 0.018, 1000, hidden)), ('led', kit.skin('l', led, *H, 0.0075, 160, hidden)), ('rubber', kit.skin('s', strap, *H, 0.018, 320, hidden))]


def turtle_glasses():
    """big dark triangles, wrapped round the face and meeting over the nose"""
    def lens(p):
        d, x, y, z = around(p)
        v = 1.235 + 0.86 * np.clip(y + 0.20, 0, 1) + 0.92 * np.clip(-0.20 - y, 0, 1)      # the V, lowest under the eye
        region = np.maximum(v - z, z - 1.665)
        return np.maximum(both(d - 0.070, region, 0.026), -(d - 0.004))
    def bar(p):
        d, x, y, z = around(p)
        return both(d - 0.046, np.maximum(np.abs(y + 0.450) - 0.050, 1.585 - z), 0.02)
    def shine(p):
        d, x, y, z = around(p)
        k = y - 0.42 * (z - 1.5)
        return both(d - 0.077, np.maximum(np.minimum(np.abs(k + 0.13) - 0.036, np.abs(k + 0.215) - 0.015), np.abs(z - 1.530) - 0.110), 0.004)
    return [('gloss', merge([kit.skin('t', lens, *H, 0.0145, 1500, hidden), kit.skin('b', bar, *H, 0.016, 300, hidden)], 60)), ('shine', kit.skin('s', shine, *H, 0.0085, 320, hidden))]


def glasses():
    frame, lens, glint = [], [], []
    for s in (1, -1):
        at, look = Vector(body.EYE) * Vector((s, 1, 1)), (Vector(body.EYE_LOOK) * Vector((s, 1, 1))).normalized()
        m = Matrix.LocRotScale(at + look * 0.118, look.to_track_quat('Z', 'Y'), Vector((1.12, 0.94, 1)))
        bpy.ops.mesh.primitive_torus_add(major_segments=24, minor_segments=6, major_radius=0.132, minor_radius=0.017)
        frame.append(settle(bpy.context.object, m))
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=0.130, depth=0.010)
        lens.append(settle(bpy.context.object, m))
        bpy.ops.mesh.primitive_cube_add(size=1)
        glint.append(settle(bpy.context.object, m @ Matrix.Translation((-0.035, 0.02, 0.006)) @ Matrix.Rotation(0.6, 4, 'Z') @ Matrix.Diagonal((0.022, 0.15, 0.004, 1))))
        frame.append(bend([at + look * 0.115 + Vector((s * 0.09, 0.10, 0.02)), (s * 0.445, -0.02, 1.45), (s * 0.405, 0.16, 1.45)], 0.013, 0.013, 6, 3))
    over = [(0.345, -0.36, 1.50), (0.325, -0.40, 1.70), (0.17, -0.42, 1.812), (0, -0.42, 1.822), (-0.17, -0.42, 1.812), (-0.325, -0.40, 1.70), (-0.345, -0.36, 1.50)]
    frame.append(bend([on_skin(p, 0.018) for p in over], 0.013, 0.013, 6, 4))
    for o in lens + glint:                                  # open frames: the eye has to show
        bpy.data.objects.remove(o)
    return [('rubber', merge(frame, 60))]


# ---------- at the mouth ----------

def cigar():
    a, d = Vector((0.175, -0.69, 1.145)), Vector((0.42, -0.90, 0.02)).normalized()
    return [('cigar', merge([rod(a, a + d * 0.27, 0.040, 0.044, 14)], 40)), ('paper', rod(a + d * 0.06, a + d * 0.095, 0.046, 0.046, 14)), ('ember', merge([rod(a + d * 0.268, a + d * 0.30, 0.044, 0.034, 14)], 40))]


def toothpick():
    a = Vector((0.20, -0.67, 1.145))
    return [('wood', rod(a, a + Vector((0.16, -0.24, -0.02)), 0.0115, 0.004, 6))]


def on_skin(p, off=0.0):
    """the nearest place on the head's skin"""
    return Vector(kit.onto(np.array([tuple(p)], float), lambda q: body.head(mirror(q)) - off)[0][0])


def out_of(p):
    """which way is out of the skin there"""
    return Vector(kit.onto(np.array([tuple(p)], float), lambda q: body.head(mirror(q)))[1][0])


# ---------- pierced through the blowhole ----------

HOLE = on_skin((0.0, -0.625, 1.80))                     # on top of the head, towards the front


def on_top(x, y, off=0.0):
    """a place beside the blowhole. y: towards the back"""
    return on_skin(HOLE + Vector((x, y, 0)), off)


def front_line():
    """places every 0.01 from the blowhole down the front of the head"""
    line = [HOLE]
    while len(line) < 45:
        n = out_of(line[-1])
        line.append(on_skin(line[-1] + Vector((0, -n.z, n.y)) * 0.01))
    return line


FRONT = front_line()


def down(v, u=0.0, off=0.0):
    """a place v down the front of the head from the blowhole, and u to the side"""
    return on_skin(FRONT[round(v * 100)] + Vector((u, 0, 0)), off)


def pierced(r, wide, turn, thick, parts=14):
    """A ring that goes into the blowhole, under the skin, and comes back out `wide` further on. Only the part you
    can see is made. Also gives the hole it comes out of, and a way to find places on the ring, from there up."""
    a = on_top(0, -0.016)
    b = on_skin(a + Vector((math.cos(math.radians(turn)), -math.sin(math.radians(turn)), 0)) * wide)
    along = (b - a).normalized()
    up = out_of(a) + out_of(b)
    up = (up - along * up.dot(along)).normalized()
    half = (b - a).length / 2
    c, gone = (a + b) / 2 + up * math.sqrt(r * r - half * half), math.asin(half / r)
    at = lambda t: c + (along * math.sin(t + gone) - up * math.cos(t + gone)) * r
    ring = bend([at(-0.25 + (math.tau - 2 * gone + 0.50) * k / parts) for k in range(parts + 1)], thick, thick, 4, 1)
    n = out_of(b)
    bpy.ops.mesh.primitive_circle_add(vertices=10, radius=thick * 1.8, fill_type='NGON')
    return ring, settle(bpy.context.object, Matrix.Translation(b + n * 0.0035) @ n.to_track_quat('Z', 'Y').to_matrix().to_4x4()), at


def stud():
    return [('ring', merge([blob(on_top(0, -0.014, 0.012), 0.046, 14)], 60))]


def hoop():
    ring, exit, at = pierced(0.150, 0.195, 35, 0.0185, 16)
    return [('ring', merge([ring, blob(at(1.75), 0.041, 10)], 80)), ('ink', exit)]


def hanging():
    """the little gold ring that the charms hang from, with a short chain"""
    ring, exit, at = pierced(0.056, 0.066, 62, 0.0145, 10)
    return [ring] + [blob(p, 0.0185, 6) for p in (at(0.55), down(0.122, 0.034, 0.018))], exit


def facing(p):
    """a flat thing lying on the skin there"""
    return Matrix.Translation(p) @ out_of(p).to_track_quat('Z', 'Y').to_matrix().to_4x4()


def diamond():
    gold, exit = hanging()
    a, b = down(0.140, 0.034, 0.026), down(0.270, 0.034, 0.030)
    d, n = (b - a).normalized(), out_of(a)
    flat = Matrix.Translation(a) @ Matrix.Scale(0.55, 4, n) @ Matrix.Translation(-a)                   # so it lies against the head
    cut_gem = lambda more: [rod(a + d * (0.010 - more / 2), a + d * 0.042, 0.054 + more, 0.088 + more, 8), rod(a + d * 0.042, a + d * (0.145 + more * 1.5), 0.088 + more, 0.0, 8)]
    cap, gem, edge = rod(a - d * 0.010, a + d * 0.012, 0.036, 0.060, 8), merge(cut_gem(0), 10), merge(cut_gem(0.013))
    for o in (cap, gem, edge):
        o.data.transform(flat)
    edge.data.flip_normals()                                                                           # its outline: a bigger gem, inside out
    return [('trinket', merge(gold + [cap], 60)), ('sapphire', gem), ('ink', merge([exit, edge]))]


def round_diamond():
    gold, exit = hanging()
    m = facing(down(0.205, 0.034, 0.014))
    gold.append(settle(prim('torus', major_segments=16, minor_segments=6, major_radius=0.070, minor_radius=0.016), m))
    return [('trinket', merge(gold, 60)), ('sapphire', merge([settle(rod((0, 0, -0.01), (0, 0, 0.026), 0.068, 0.042, 8), m)], 10)), ('ink', exit)]


def cross():
    gold, exit = hanging()
    a, b, c = (down(v, 0.034, 0.022) for v in (0.130, 0.310, 0.195))
    out = out_of(c)
    for p, q, w in ((a, b, 0.021), (c - Vector((0.064, 0, 0)), c + Vector((0.064, 0, 0)), 0.021)):          # two flat bars
        d = (q - p).normalized()
        m = Matrix((out.cross(d), out - d * out.dot(d), d)).transposed().to_4x4()
        gold.append(settle(prim('cube'), Matrix.Translation((p + q) / 2) @ m @ Matrix.Diagonal((w, 0.016, (q - p).length / 2, 1))))
    return [('trinket', merge(gold, 100)), ('ink', exit)]


def chandelier():
    gold, exit = hanging()
    curl = lambda pts, r=0.0135: gold.append(bend([down(v, 0.034 + u, 0.016) for u, v in pts], r, r, 0, 3))
    drops = []
    for s in (1, -1):
        curl([(0, 0.130), (s * 0.048, 0.150), (s * 0.044, 0.190), (0, 0.200)])
        curl([(0, 0.200), (s * 0.05, 0.270), (s * 0.13, 0.265), (s * 0.150, 0.205), (s * 0.105, 0.185)], 0.0155)
        curl([(s * 0.10, 0.262), (s * 0.06, 0.312), (0, 0.325)])
        for u, v in ((0.160, 0.262), (0.103, 0.318), (0.040, 0.362)):
            drops.append(blob(down(v, 0.034 + s * u, 0.016), (0.022, 0.022, 0.033), 6))
    return [('trinket', merge(gold, 180)), ('bead', merge(drops, 60)), ('ink', exit)]


def third_eye():
    """a golden eye set into the blowhole"""
    m = facing(on_top(0, -0.014))
    lie = lambda *a: settle(blob(*a), m)
    gold = [lie((0, 0, 0.008), (0.140, 0.092, 0.030), 16)] + [lie((s * 0.140, t * 0.025, 0.010), 0.030, 6) for s in (1, -1) for t in (1, -1)]
    return [('trinket', merge(gold, 60)), ('ink', merge([lie((0, 0, 0.014), (0.108, 0.069, 0.032), 12)])),
            ('cream', merge([lie((0, 0, 0.018), (0.097, 0.058, 0.034), 12)], 60)), ('emerald', merge([lie((0, 0, 0.034), (0.052, 0.046, 0.026), 10)], 60))]


def tears():
    out = []
    for s in (1, -1):
        e, look = Vector(body.EYE) * Vector((s, 1, 1)), (Vector(body.EYE_LOOK) * Vector((s, 1, 1))).normalized()
        out.append(blob(on_skin(e + look * 0.062 + Vector((0, 0, -0.125)), 0.010), (0.026, 0.026, 0.048), 12))
        out.append(blob(on_skin(e + look * 0.045 + Vector((s * 0.01, -0.02, -0.215)), 0.008), (0.019, 0.019, 0.034), 12))
    return [('tear', merge(out, 60))]


# ---------- in the right hand. Built upright (Z up, facing -Y), then laid in the fist ----------

FIST = Matrix.Translation((-0.885, 0.0, 0.865)) @ Matrix.Rotation(math.radians(90), 4, 'X') @ Matrix.Rotation(math.radians(-38), 4, 'Z')


def held(parts):
    out = []
    for material, objs in parts:
        o = merge(objs, 50)
        out.append((material, settle(o, FIST @ o.matrix_world)))
    return out


def shaft(top):
    g = [rod((0, 0, -0.90), (0, 0, top), 0.025, 0.025, 12), blob((0, 0, -0.93), (0.045, 0.045, 0.06), 12)]
    for z in (-0.40, 0.30):
        g.append(rod((0, 0, z - 0.016), (0, 0, z + 0.016), 0.036, 0.036, 12))
    return g


def trident():
    """the NFT's squid: arms wrapped round the shaft, eyes, a tall mantle with the gem, and two barbed prongs"""
    g = shaft(0.62)
    for k in range(6):                                                                  # arms, curling down and out
        a = k / 6 * math.tau
        c, s = math.cos(a), math.sin(a)
        g.append(bend([(c * 0.03, s * 0.03, 0.70), (c * 0.085, s * 0.085, 0.62), (c * 0.062, s * 0.062, 0.52), (c * 0.105, s * 0.105, 0.45), (c * 0.135, s * 0.135, 0.50)], 0.025, 0.008, 6, 3))
    g.append(blob((0, 0, 0.72), (0.078, 0.066, 0.062), 14))                             # head
    for s in (1, -1):
        g.append(blob((s * 0.068, -0.030, 0.735), 0.031, 12))                           # eyes
    g.append(rod((0, 0, 0.76), (0, 0, 0.96), 0.052, 0.098, 14))                         # mantle, widening upwards
    g.append(rod((0, 0, 0.955), (0, 0, 1.19), 0.104, 0.0, 14))
    for s in (1, -1):
        g.append(rod((s * 0.045, 0, 1.02), (s * 0.155, 0, 0.965), 0.060, 0.012, 8))     # the squid's fins
        g.append(bend([(s * 0.04, 0, 0.705), (s * 0.17, 0, 0.70), (s * 0.285, 0, 0.80), (s * 0.265, 0, 0.97), (s * 0.215, 0, 1.08)], 0.034, 0.042, 8, 5))
        g.append(rod((s * 0.220, 0, 1.06), (s * 0.250, 0, 1.25), 0.052, 0.0, 10))       # points
        g.append(rod((s * 0.232, 0, 1.09), (s * 0.150, 0, 1.015), 0.030, 0.0, 8))       # barbs
    for s in (1, -1):                                                                   # a bezel on each side
        g.append(prim('torus', (0, s * 0.082, 0.905), (90, 0, 0), (0.80, 1.18, 1), major_segments=18, minor_segments=6, major_radius=0.044, minor_radius=0.012))
    return held([('gold', g), ('gem', [blob((0, s * 0.084, 0.905), (0.034, 0.022, 0.050), 12) for s in (1, -1)])])


def staff():
    """a golden kraken gripping an amethyst"""
    g = shaft(0.66)
    g.append(blob((0, 0.035, 0.84), (0.150, 0.130, 0.165), 16))                          # the kraken's head, behind the gem
    for s in (1, -1):
        g.append(blob((s * 0.095, -0.055, 0.93), 0.030, 10))
    for k in range(7):
        a = k / 7 * math.tau + 0.2
        c, s = math.cos(a), math.sin(a)
        g.append(bend([(c * 0.04, s * 0.04, 0.66), (c * 0.155, s * 0.155, 0.70), (c * 0.225, s * 0.195, 0.84), (c * 0.180, s * 0.165, 0.985), (c * 0.235, s * 0.205, 1.07)], 0.036, 0.011, 6, 4))
    return held([('gold', g), ('gem', [blob((0, -0.095, 0.835), (0.078, 0.062, 0.088), 14)])])


ALL = {'straw_hat': straw_hat, 'fisherman_hat': fisherman_hat, 'seaman_hat': seaman_hat, 'beanie': beanie, 'cowboy_hat': cowboy_hat, 'sushi_chef': sushi_chef, 'bandana': bandana,
       'graduation_cap': graduation_cap, 'fez': fez, 'jesters_hat': jesters_hat, 'pirate_hat': pirate_hat, 'mohawk': mohawk, 'headphones': headphones, 'vr': vr,
       'turtle_glasses': turtle_glasses, 'glasses': glasses, 'cigar': cigar, 'toothpick': toothpick, 'stud': stud, 'hoop': hoop, 'round_diamond': round_diamond, 'diamond': diamond, 'cross': cross, 'chandelier': chandelier,
       'third_eye': third_eye, 'tears': tears, 'trident': trident, 'staff': staff}
IN_HAND = {'trident', 'staff'}
TINY = {'stud', 'hoop', 'diamond', 'round_diamond', 'cross', 'chandelier', 'third_eye'}          # already as simple as they can be
