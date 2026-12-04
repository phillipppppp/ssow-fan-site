# ============================================================
#  hats.py - more hats, each made after its NFT art.
#  (A few more are in items.py, with the tools they share.)
# ============================================================

import math
import bpy
import numpy as np
from mathutils import Matrix, Vector
import body
import items
import kit
from clay import ball, tube, join, cut, both, mirror
from items import CAP, H, ON_HEAD, around, bend, blob, cap_shape, crown, hat, hidden, merge, on_seat, on_skin, out_of, prim, put, rod, settle

TALL = ((-0.78, -0.98, 0.9), (0.78, 1.02, 2.50))        # room for the big ones
E = np.clip


def stick(shape, guess, off=0.006):
    """Where to pin a badge: the nearest place on a shape, facing out. x is to the right as you look at it, y is up."""
    p, n = kit.onto([tuple(guess)], shape)
    n = Vector(n[0])
    up = (Vector((0, 0, 1)) - n * n.z).normalized()
    return Matrix.Translation(Vector(p[0]) + n * off) @ Matrix((up.cross(n), up, n)).transposed().to_4x4()


def flat(pts, m, lift=0.0):
    """a flat drawing (points on its edge) pinned somewhere, its middle raised a bit"""
    c, n = np.mean(pts, axis=0), len(pts)
    if sum(pts[i - 1][0] * pts[i][1] - pts[i][0] * pts[i - 1][1] for i in range(n)) < 0:              # it has to face out
        pts = pts[::-1]
    return settle(kit.obj('flat', [(c[0], c[1], lift)] + [(x, y, 0) for x, y in pts], [(0, i + 1, (i + 1) % n + 1) for i in range(n)]), m)


def decal(pts, shape, guess, off=0.005, rings=4):
    """a flat drawing printed on a shape"""
    m, n, c = stick(shape, guess, 0), len(pts), np.mean(pts, axis=0)
    if sum(pts[i - 1][0] * pts[i][1] - pts[i][0] * pts[i - 1][1] for i in range(n)) < 0:
        pts = pts[::-1]
    v = [c] + [c + (np.array(p) - c) * k / rings for k in range(1, rings + 1) for p in pts]
    at, up = kit.onto([tuple(m @ Vector((x, y, 0))) for x, y in v], shape)
    f = [(0, i + 1, (i + 1) % n + 1) for i in range(n)] + [(1 + k * n + i, 1 + k * n + n + i, 1 + k * n + n + (i + 1) % n, 1 + k * n + (i + 1) % n) for k in range(rings - 1) for i in range(n)]
    return kit.obj('decal', at + up * off, f)


def star(r, r2=None, n=5):
    return [((r if k % 2 == 0 else r2 or r * 0.40) * math.sin(k * math.pi / n), (r if k % 2 == 0 else r2 or r * 0.40) * math.cos(k * math.pi / n)) for k in range(2 * n)]


def ssow_cap():
    def top(x, y, z, r, a, p):
        dome = crown(np.sqrt(x * x + (y * 0.95) ** 2), z, 0.318, 0.262, 0.275, 0.13)
        return join(cap_shape(0.038, 0.06, 0.0)(x, y, z, r, a, p), dome, 0.04)
    def f(x, y, z, r, a, p):
        bill = np.maximum(np.abs(z - 0.075 + 1.35 * x * x - 0.10 * E(-y - 0.30, 0, 1)) - 0.014, np.sqrt((x / 0.240) ** 2 + ((y + 0.27) / 0.310) ** 2) * 0.27 - 0.27)
        return join(top(x, y, z, r, a, p), bill, 0.02)
    panel, at = on_seat(f, CAP), ON_HEAD @ Vector((0, -0.36, 0.215))
    whale = decal([(-0.095, 0.0), (-0.085, 0.04), (-0.045, 0.062), (0.0, 0.052), (0.045, 0.016), (0.065, 0.022), (0.070, 0.062), (0.040, 0.082), (0.078, 0.082), (0.100, 0.102), (0.102, 0.070), (0.098, 0.010), (0.065, -0.035), (0.0, -0.052), (-0.065, -0.040)], panel, at)
    return [('cap', hat(f, 1100, 0.0125, CAP)), ('logo', whale)]


def commie():
    fuzz = lambda a, z: 0.008 * np.sin(a * 31 + z * 60) + 0.007 * np.sin(a * 19 - z * 85 + 1)
    def f(x, y, z, r, a, p):
        front = E(-y / 0.3, 0, 1)
        band = both(np.abs(r - 0.320 - 0.02 * front) - 0.060, np.abs(z - 0.105 - 0.025 * front) - 0.125 - 0.030 * front, 0.045)
        split = np.abs(x) - 0.235                                                     # between the front flap and the ear flaps
        band = band + 0.030 * np.exp(-(split / 0.018) ** 2) * front
        return band + fuzz(a, z)
    top = lambda x, y, z, r, a, p: crown(r, z, 0.285, 0.265, 0.200, 0.05)
    shape = on_seat(f)
    m = stick(shape, ON_HEAD @ Vector((0, -0.42, 0.14)), 0.018)
    leaves = [settle(prim('uv_sphere', (math.sin(t) * 0.076, -math.cos(t) * 0.076 + 0.004, 0), (0, 0, math.degrees(t) + s * 24), (0.034, 0.018, 0.010), segments=8, ring_count=5, radius=1), m)
              for s in (1, -1) for t in (s * 0.25, s * 0.80, s * 1.35, s * 1.90, s * 2.45)]
    return [('fur', hat(f, 1500, 0.0135, room=TALL)), ('felt', hat(top, 260, 0.02)), ('brass', merge(leaves, 60)), ('red', flat(star(0.074), m @ Matrix.Translation((0, 0.004, 0.010)), 0.016))]


def winged_helmet():
    dome = cap_shape(0.036, 0.03, 0, 0.24)
    edge = lambda x, y, z, r, a, p: both(body.head(mirror(p)) - 0.062 - 0.10 * E(z, 0, 0.1), np.maximum(np.abs(z - 0.012 - 0.10 * E(-y / 0.3, 0, 1)) - 0.030, -y - 0.35), 0.015)
    ridge = lambda x, y, z, r, a, p: np.maximum(dome(x, y, z, r, a, p) - 0.014, np.maximum(np.abs(x) - 0.024, -z + 0.02))
    feathers, knobs = [], []
    for s in (1, -1):
        root = Vector((s * 0.325, -0.02, 0.10))
        for deg, long, wide, out in ((-62, 0.30, 0.050, 0.02), (-40, 0.37, 0.056, 0.05), (-18, 0.41, 0.058, 0.08), (4, 0.39, 0.056, 0.09), (26, 0.33, 0.050, 0.08), (48, 0.25, 0.044, 0.05),
                                      (-50, 0.19, 0.046, 0.055), (-22, 0.22, 0.050, 0.085), (6, 0.22, 0.050, 0.095), (34, 0.18, 0.046, 0.08)):
            d = Vector((s * 0.30, math.cos(math.radians(deg)), math.sin(math.radians(deg)))).normalized()
            side = d.cross(Vector((s, 0, 0))).normalized()
            m = Matrix((side, d, side.cross(d))).transposed().to_4x4()
            feathers.append(put(settle(prim('uv_sphere', segments=8, ring_count=8, radius=1), Matrix.Translation(root + Vector((s * out, 0, 0)) + d * long / 2) @ m @ Matrix.Diagonal((wide, long / 2, 0.016, 1)))))
        knobs.append(put(blob(root + Vector((s * 0.06, -0.02, 0)), (0.030, 0.045, 0.045), 12)))
    return [('helmet', hat(dome, 800, low=CAP)), ('gilt', merge([hat(edge, 600, 0.012, CAP), hat(ridge, 260, 0.011, CAP)] + knobs, 60)), ('feather', merge(feathers, 60))]


def hooded(thick, forward=0.0):
    """a hood that hugs the head and leaves the face open"""
    def fn(p):
        d, x, y, z = around(p)
        opening = 0.035 - forward - 0.40 * body.step(1.54, 1.83, z) * body.step(0.40, 0.0, x) - 0.10 * body.step(1.14, 1.02, z)
        return both(d - thick, np.maximum(opening - y, 1.03 - z), 0.022)
    return fn


def bunny_ears():
    ears, pink = [], []
    for s in (1, -1):
        base, d = Vector((s * 0.150, 0.05, 1.79)), Vector((s * 0.26, 0.16, 1)).normalized()
        face = Vector((0, 1, 0))
        face = (face - d * face.dot(d)).normalized()                                      # the back of the ear
        m = Matrix.Translation(base + d * 0.300) @ Matrix((face.cross(d), face, d)).transposed().to_4x4()
        ears.append(settle(prim('uv_sphere', segments=14, ring_count=12, radius=1), m @ Matrix.Diagonal((0.128, 0.062, 0.370, 1))))
        pink.append(settle(prim('uv_sphere', segments=12, ring_count=10, radius=1), m @ Matrix.Translation((0, -0.036, 0.015)) @ Matrix.Diagonal((0.074, 0.038, 0.275, 1))))
    return [('bunny', merge([kit.skin('b', hooded(0.034), *H, 0.015, 900, hidden)] + ears, 60)), ('earpink', merge(pink, 60))]


def wizard_hat():
    def cone(x, y, z, more=0.0):
        q = np.stack([x, y, z], -1)
        c = join(tube(q, (0, 0.0, 0.0), (0, 0.03, 0.20), 0.290, 0.225), tube(q, (0, 0.03, 0.20), (0.01, 0.10, 0.42), 0.215, 0.135), 0.05)
        c = join(c, tube(q, (0.01, 0.10, 0.42), (0.0, 0.25, 0.530), 0.125, 0.075), 0.05)
        return np.maximum(join(c, tube(q, (0.0, 0.25, 0.530), (-0.01, 0.40, 0.440), 0.070, 0.020), 0.03) - more, -z - 0.02)
    def f(x, y, z, r, a, p):
        wave = 0.022 * np.sin(a * 3 + 0.6) * E((r - 0.28) / 0.2, 0, 1)
        brim = np.maximum(np.abs(z - 0.020 - 0.30 * E(-y - 0.22, 0, 1) + 0.50 * E(y - 0.22, 0, 1) + 0.22 * E(np.abs(x) - 0.26, 0, 1) - wave) - 0.017, np.sqrt((x / 0.52) ** 2 + (y / 0.63) ** 2) * 0.57 - 0.57)
        return join(brim, cone(x, y, z) + 0.007 * np.sin(z * 34 + y * 14) * E(z * 6 - 0.6, 0, 1), 0.03)
    band = lambda x, y, z, r, a, p: np.maximum(np.maximum(cone(x, y, z, 0.013), np.abs(z - 0.085 - 0.10 * y) - 0.036), 0.16 - r)
    return [('wizard', hat(f, 1500, 0.0145, room=TALL)), ('wizard2', hat(band, 420, 0.012))]


def spots(shape, at, size=0.021):
    """dark leopard spots lying on a shape"""
    p, n = kit.onto([tuple(a) for a in at], shape)
    pts, faces = [], []
    for k, (c, up) in enumerate(zip(p, n)):
        u = np.cross(up, (0.3, 0.1, 0.9))
        u /= np.linalg.norm(u)
        w, r = np.cross(up, u), size * (0.75 + 0.5 * (math.sin(k * 12.9) * 0.5 + 0.5))
        faces.append(range(len(pts), len(pts) + 6))
        pts += [c + up * 0.0045 + (u * math.cos(t) * (1.35 if i % 2 else 1) + w * math.sin(t)) * r for i, t in enumerate(np.linspace(0, math.tau, 7)[:6])]
    return kit.obj('spots', pts, faces)


def pimp_hat():
    edge = lambda x, y: np.sqrt((x / 0.50) ** 2 + (y / 0.64) ** 2) * 0.57 - 0.57
    lie = lambda x, y, z: z - 0.018 - 0.40 * E(-y - 0.28, 0, 1) ** 1.1 + 0.62 * E(y - 0.28, 0, 1) + 0.30 * E(np.abs(x) - 0.28, 0, 1)
    tall = lambda x, y, z, more: crown(np.sqrt((x / 0.96) ** 2 + (y / 1.06) ** 2) - more, z, 0.290, 0.265, 0.290, 0.035)
    f = lambda x, y, z, r, a, p: join(np.maximum(np.abs(lie(x, y, z)) - 0.015, edge(x, y)), cut(tall(x, y, z, 0), ball(np.stack([x, y, z], -1), (0, 0.0, 0.345), (0.20, 0.22, 0.080)), 0.03), 0.025)
    rim = lambda x, y, z, r, a, p: np.maximum(np.abs(lie(x, y, z)) - 0.023, np.abs(edge(x, y) + 0.008) - 0.024)
    band = lambda x, y, z, r, a, p: np.maximum(np.maximum(tall(x, y, z, 0.016), np.abs(z - 0.085) - 0.046), 0.2 - r)
    turn = np.linspace(0, math.tau, 37)[:-1]
    dots = [ON_HEAD @ Vector((math.cos(t) * 0.31, math.sin(t) * 0.34, 0.085 + (0.022 if k % 2 else -0.022))) for k, t in enumerate(turn)]
    for k, t in enumerate(np.linspace(0, math.tau, 45)[:-1]):
        x, y = math.cos(t) * 0.485, math.sin(t) * 0.625
        z = -float(lie(np.array(x), np.array(y), np.array(0.0)))
        dots += [ON_HEAD @ Vector((x, y, z + s * 0.03)) for s in (1, -1)]
    return [('purple', hat(f, 1500, 0.0135, room=TALL)), ('leopard', merge([hat(rim, 1000, 0.0115, room=TALL), hat(band, 300, 0.012)], 60)),
            ('spots', spots(lambda p: np.minimum(on_seat(rim)(p), on_seat(band)(p)), dots))]


def mouse_ears():
    ears = []
    for s in (1, -1):
        ears.append(put(prim('uv_sphere', (s * 0.235, 0.02, 0.290), (0, 0, s * 12), (0.205, 0.090, 0.205), segments=20, ring_count=14, radius=1)))
    cord = lambda p: both(body.head(mirror(p)) - 0.012, np.maximum(np.abs(p[..., 1] - 0.075 + 0.42 * (1.60 - p[..., 2])) - 0.0110, p[..., 2] - 1.62), 0.004)
    return [('jet', merge([hat(cap_shape(0.026, -0.01, 0.0), 700, low=CAP)] + ears, 60)), ('cord', kit.skin('c', cord, *H, 0.0085, 420, hidden))]


def knight_helmet():
    C = np.array((0.0, 0.06, 1.47))
    def ray(p):
        q = p - C
        shell = np.sqrt((q[..., 0] / 0.455) ** 2 + (q[..., 1] / 0.640) ** 2 + (q[..., 2] / 0.600) ** 2)
        return shell, np.degrees(np.arctan2(q[..., 2], -q[..., 1]))
    def visor(p):
        shell, deg = ray(p)
        return both((np.abs(shell - 1) - 0.040) * 0.5, np.maximum(34 - deg, deg - 79) * 0.010, 0.012)
    def slots(p):
        shell, deg = ray(p)
        cuts = np.minimum(np.abs(deg - 49), np.abs(deg - 63)) - 2.6
        return np.maximum(np.maximum((np.abs(shell - 1.034) - 0.020) * 0.5, cuts * 0.010), np.abs(p[..., 0]) - 0.36)
    bolts = [prim('cylinder', (s * 0.425, 0.06, 1.47), (0, 90, 0), vertices=14, radius=0.085, depth=0.09) for s in (1, -1)]
    heads = [prim('cylinder', (s * 0.478, 0.06, 1.47), (0, 90, 0), vertices=12, radius=0.050, depth=0.025) for s in (1, -1)]
    return [('iron', merge([kit.skin('k', hooded(0.040), *H, 0.015, 900, hidden), kit.skin('v', visor, *TALL, 0.0145, 900)] + bolts, 40)), ('iron2', merge(heads, 40)), ('ink', kit.skin('s', slots, *TALL, 0.010, 420))]


def top_hat():
    def f(x, y, z, r, a, p):
        curl = 0.85 * E(np.abs(x) - 0.235, 0, 1) ** 1.15 - 0.16 * E(np.abs(y) - 0.28, 0, 1)
        brim = np.maximum(np.abs(z - 0.018 - curl) - 0.017, np.sqrt((x / 0.405) ** 2 + (y / 0.455) ** 2) * 0.43 - 0.43)
        return join(brim, crown(r, z, 0.262, 0.290, 0.330, 0.022), 0.02)
    band = lambda x, y, z, r, a, p: np.maximum(np.maximum(r - 0.274 - 0.08 * E(z, 0, 1), np.abs(z - 0.070) - 0.036), 0.2 - r)
    return [('silk', hat(f, 1300, 0.0125, low=-0.018, room=TALL)), ('silk2', hat(band, 360, 0.011, low=-0.018))]


def spinner():
    cap, part = cap_shape(0.034, 0.02, 0.0, 0.22), {}
    for k, c in enumerate(('red', 'green', 'grape', 'red', 'green', 'grape')):
        mid = math.radians(60 * k + 30)
        wedge = lambda x, y, z, r, a, p, mid=mid: np.maximum(cap(x, y, z, r, a, p), np.abs((a - mid + math.pi) % math.tau - math.pi) * np.maximum(r, 0.02) - math.radians(30) * np.maximum(r, 0.02) - 0.002)
        part.setdefault(c, []).append(hat(wedge, 180, 0.0145, CAP))
    blades = []
    for s in (1, -1):
        blades.append(put(prim('uv_sphere', (0, s * 0.215, 0.310), (0, s * 16, 0), (0.066, 0.212, 0.015), segments=10, ring_count=8, radius=1)))
    hub = [put(rod((0, 0, 0.17), (0, 0, 0.31), 0.016, 0.016, 8)), put(blob((0, 0, 0.315), 0.033, 10))]
    return [(c, merge(o, 60)) for c, o in part.items()] + [('propeller', merge(blades, 60)), ('yellow', merge(hub, 60))]


def halo():
    ring = lambda r, w, up: put(prim('torus', (0, -0.02, 0.345 + up), (0, 0, 0), (1, 1.08, 1), major_segments=28, minor_segments=8, major_radius=r, minor_radius=w))
    return [('halo', ring(0.235, 0.031, 0)), ('halo2', merge([ring(0.235, 0.0185, 0.0165), ring(0.235, 0.0185, -0.0165)], 80))]


def flames():
    at = Vector((0, -0.10, 1.775))
    def tongue(x, y, tall, w, lean):
        side = Vector((-y, x, 0)).normalized() * lean if x or y else Vector((0, lean, 0))
        out = Vector((x, y, 0))
        pts = (out + Vector((0, 0, -0.04)), out * 1.30 + side * 0.4 + Vector((0, 0, tall * 0.28)), out * 1.28 - side + Vector((0, 0, tall * 0.62)), out * 1.02 - side * 0.2 + Vector((0, 0, tall * 0.84)), out * 1.10 + side * 1.3 + Vector((0, 0, tall)))
        return bend([at + p for p in pts], [w * 0.8, w, w * 0.72, w * 0.36, 0.003], None, 8, 2)
    ring = lambda n, r, tall, w, turn=0.0: [tongue(math.sin(turn + k / n * math.tau) * r, math.cos(turn + k / n * math.tau) * r * 1.3, tall * (1 if k % 2 else 0.76), w, 0.050 if k % 2 else -0.050) for k in range(n)]
    return [('flame', merge([tongue(0, 0, 0.52, 0.140, 0.05)] + ring(6, 0.120, 0.44, 0.120) + ring(7, 0.180, 0.270, 0.080, 0.4), 80))]


def hologram_hat():
    lie = lambda x, y, z: z - 0.022 - 0.75 * E(np.abs(x) - 0.26, 0, 1) ** 1.2 + 0.30 * E(-y - 0.26, 0, 1)
    edge = lambda x, y: np.sqrt((x / 0.44) ** 2 + (y / 0.50) ** 2) * 0.47 - 0.47
    top = lambda x, y, z: cut(crown(np.sqrt((x / 0.94) ** 2 + (y / 1.06) ** 2), z, 0.300, 0.245, 0.280, 0.07), ball(np.stack([x, y, z], -1), (0, -0.03, 0.325), (0.055, 0.21, 0.085)), 0.05)
    f = lambda x, y, z, r, a, p: join(np.maximum(np.abs(lie(x, y, z)) - 0.016, edge(x, y)), top(x, y, z), 0.03)
    def lines(x, y, z, r, a, p):
        rim = np.sqrt(lie(x, y, z) ** 2 + (edge(x, y) + 0.004) ** 2) - 0.0135
        band = np.sqrt((top(x, y, z) - 0.004) ** 2 + (np.abs(z - 0.085) - 0.0) ** 2) - 0.0110
        base = np.sqrt((top(x, y, z) - 0.004) ** 2 + (z - 0.035) ** 2) - 0.0095
        return np.minimum(np.minimum(rim, band), base)
    return [('holo', hat(f, 1100, 0.014, room=TALL)), ('hololine', hat(lines, 1000, 0.0095, room=TALL))]


def laurel():
    leaves = []
    for s in (1, -1):
        for k in range(7):
            a = math.radians(84 - k * 23)                                                # from the back round to the front
            for up in (1, -1):
                at = ON_HEAD @ Vector((s * math.cos(a) * 0.30, math.sin(a) * 0.30, -0.055 + 0.010 * k))
                p = on_skin(at, 0.030)
                n = out_of(p)
                along = (ON_HEAD.to_3x3() @ Vector((s * math.sin(a), -math.cos(a), 0.10))).normalized()
                along = (along - n * along.dot(n)).normalized()
                d = (along + n.cross(along) * s * up * 0.72 + n * 0.24).normalized()
                side = d.cross(n).normalized()
                m = Matrix.Translation(p + d * 0.085) @ Matrix((side, d, side.cross(d))).transposed().to_4x4()
                leaves.append(settle(prim('cone', vertices=5, radius1=0.074, radius2=0.0, depth=0.14), m @ Matrix.Translation((0, 0.055, 0)) @ Matrix.Rotation(math.radians(-90), 4, 'X') @ Matrix.Diagonal((1, 0.42, 1, 1))))
                leaves.append(settle(prim('cone', vertices=5, radius1=0.074, radius2=0.0, depth=0.060), m @ Matrix.Translation((0, -0.045, 0)) @ Matrix.Rotation(math.radians(90), 4, 'X') @ Matrix.Diagonal((1, 0.42, 1, 1))))
    return [('leafgold', merge(leaves, 50))]


def neptune():
    g, dome = [], hat(lambda x, y, z, r, a, p: np.maximum(ball(np.stack([x, y, z], -1), (0, 0, 0.11), (0.290, 0.290, 0.195)), 0.03 - z), 420)
    g.append(hat(lambda x, y, z, r, a, p: both(np.abs(r - 0.300 - 0.14 * E(z, 0, 1)) - 0.020, np.abs(z - 0.055) - 0.060, 0.012), 620, 0.0125))
    for z in (0.004, 0.108):
        g.append(put(prim('torus', (0, 0, z), major_segments=22, minor_segments=6, major_radius=0.318 + 0.11 * z, minor_radius=0.019)))
    gems = {'red': [], 'sapphire2': [], 'green': []}
    for k in range(12):
        a = k / 12 * math.tau
        gems[('red', 'sapphire2', 'green', 'sapphire2')[k % 4]].append(put(blob((math.sin(a) * 0.330, -math.cos(a) * 0.330, 0.056), (0.024, 0.024, 0.024), 8)))
    for k in range(8):
        a = k / 8 * math.tau
        s, c = math.sin(a), -math.cos(a)
        at = lambda out, up: Vector((s * out, c * out, up))
        if k % 2 == 0:                                                                   # arches up to the top
            g.append(put(bend([at(0.325, 0.11), at(0.385, 0.22), at(0.330, 0.355), at(0.160, 0.375), at(0.02, 0.325)], [0.026, 0.024, 0.022, 0.020, 0.018], None, 6, 3)))
            g.append(put(blob(at(0.345, 0.150), (0.052, 0.052, 0.058), 8)))
            gems['sapphire2'].append(put(blob(at(0.385, 0.150), 0.024, 8)))
        else:
            g.append(put(rod(at(0.325, 0.11), at(0.360, 0.225), 0.052, 0.0, 6)))
            gems['red'].append(put(blob(at(0.365, 0.140), 0.021, 8)))
    g.append(put(blob((0, 0, 0.350), 0.048, 10)))
    g += [put(rod((0, 0, 0.38), (0, 0, 0.495), 0.015, 0.015, 6)), put(rod((-0.042, 0, 0.450), (0.042, 0, 0.450), 0.015, 0.015, 6))]
    return [('gold', merge(g, 45)), ('velvet', dome)] + [(c, merge(o, 60)) for c, o in gems.items()]


def fish_bowl():
    C, r, LOW = (0, -0.215, 1.490), 0.835, 1.015
    sphere = lambda p: np.maximum(ball(p, C, (r, r, r)), LOW - p[..., 2])
    big = ((-0.90, -1.12, 0.84), (0.90, 0.68, 2.40))
    bowl = kit.skin('b', sphere, *big, 0.035, 900)
    kit.trim(bowl, kit.points(bowl)[:, 2] < LOW + 0.005)                                        # open at the bottom
    water = kit.skin('w', lambda p: np.maximum(ball(p, C, (r - 0.03,) * 3), np.maximum(LOW + 0.02 - p[..., 2], p[..., 2] - 1.95 - 0.025 * np.sin(p[..., 0] * 9 + p[..., 1] * 7))), *big, 0.035, 900)
    kit.trim(water, kit.points(water)[:, 2] < LOW + 0.025)
    lip = math.sqrt(r * r - (C[2] - LOW) ** 2)
    rims = [prim('torus', (C[0], C[1], LOW), major_segments=32, minor_segments=6, major_radius=lip, minor_radius=0.030)]
    fish, black, white, bubbles = [], [], [], []
    for s in (1, -1):
        m = Matrix.Translation((s * 0.565, -0.22, 1.27 if s < 0 else 1.62)) @ Matrix.Scale(1.45, 4) @ Matrix.Rotation(math.radians(-s * 6), 4, 'Z')
        add = lambda to, o: to.append(settle(o, m @ o.matrix_world))
        add(fish, blob((0, 0, 0), (0.050, 0.105, 0.072), 12))
        for up in (1, -1):
            add(fish, prim('cone', (0, 0.135, up * 0.035), (90 + up * 28, 0, 0), (0.35, 1, 1), vertices=8, radius1=0.0, radius2=0.052, depth=0.11))
        add(fish, prim('cone', (0, 0.0, 0.080), (-24, 0, 0), (0.30, 1, 1), vertices=8, radius1=0.060, radius2=0.012, depth=0.06))
        for e in (1, -1):
            add(white, blob((e * 0.040, -0.058, 0.018), 0.021, 8))
            add(black, blob((e * 0.054, -0.064, 0.018), 0.012, 6))
    for x, y, z, w in ((0.52, 0.02, 1.62, 0.030), (0.57, -0.42, 1.18, 0.024), (-0.50, 0.12, 1.66, 0.034), (-0.58, -0.46, 1.52, 0.022), (-0.42, -0.75, 1.80, 0.030), (0.40, -0.80, 1.70, 0.036), (0.0, 0.50, 1.55, 0.034), (0.2, 0.46, 1.25, 0.024)):
        bubbles.append(blob((x, y, z), w, 8))
    return [('bowl', bowl), ('water', water), ('rim', merge(rims, 60)), ('goldfish', merge(fish, 60)), ('white', merge(white, 60)), ('ink', merge(black, 60)), ('bubble', merge(bubbles, 60))]


# ---------- patterns: the same little drawing again and again ----------

def on_cap(p, edge=0.006, low=CAP, back=0.0, front=0.0):
    """is this place on the outside of a soft cap (see cap_shape)?"""
    q = items.seat(p)
    hem = back * np.clip(q[:, 1] / 0.3, 0, 1) + front * np.clip(-q[:, 1] / 0.3, 0, 1)
    return (q[:, 2] + low + hem > edge) & (body.head(mirror(p)) > 0.02)


def over(shape, v, u):
    """where a soft cap is, seen from inside the head. v: 0 at the back to pi at the front, u: 0 at one ear to pi at the other"""
    d = np.stack([np.sin(v) * np.cos(u), np.cos(v), np.sin(v) * np.sin(u)], -1) @ np.array(ON_HEAD.to_3x3().normalized()).T
    c = np.array(ON_HEAD @ Vector((0, 0, -0.22)))
    far = np.full(len(d), 0.80)
    for step in [0.02] * 40:                                                # come in from outside until the cap is there
        far = np.where(shape(c + d * far[:, None]) > 0, far - step, far)
    return kit.onto(c + d * far[:, None], shape)


def along(p, gap, shift=0.0):
    """numbers of the points that are this far apart along a row"""
    far = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    return np.searchsorted(far, np.arange(shift * gap, far[-1], gap))


def rows(shape, gap, offset=0.0):
    """places in even rows over a soft cap. offset: every other row moved along by this much"""
    t, out = np.linspace(0.12, math.pi - 0.12, 400), []
    for k, i in enumerate(along(over(shape, t, np.full(400, math.pi / 2))[0], gap)):
        for side in (1, -1):
            u = math.pi / 2 + side * np.linspace(0, math.pi / 2, 300)
            p = over(shape, np.full(300, t[i]), u)[0]
            m = along(p, gap, offset * (k % 2))
            out.append(p[m if side > 0 or offset * (k % 2) else m[1:]])
    return np.concatenate(out)


def checks(shape, gap, w, off=0.005):
    """two sets of crossing lines drawn on a soft cap"""
    v, f = [], []
    a = np.linspace(0.12, math.pi - 0.12, 24)
    for l in [(np.full(24, t), a) for t in np.arange(0.25, 3.0, gap)] + [(a, np.full(24, t)) for t in np.arange(0.25, 3.0, gap)]:
        p, n = over(shape, *l)
        side = np.cross(n, np.gradient(p, axis=0))
        side /= np.maximum(np.linalg.norm(side, axis=1, keepdims=True), 1e-6)
        ok = on_cap(p)
        f += [(len(v) + 2 * k, len(v) + 2 * k + 1, len(v) + 2 * k + 3, len(v) + 2 * k + 2) for k in range(len(p) - 1) if ok[k] and ok[k + 1]]
        v += [q for k in range(len(p)) for q in (p[k] + n[k] * off + side[k] * w, p[k] + n[k] * off - side[k] * w)]
    return kit.obj('lines', v, f)


def printed(shape, at, pts, faces, off=0.0045, **cap):
    """a flat drawing printed on a soft cap at many places; what runs past the edge is cut off"""
    p, n = kit.onto(at, shape)
    u = np.cross(n, np.where(np.abs(n[:, 2:]) < 0.9, (0, 0, 1), (0, 1, 0)))
    u /= np.linalg.norm(u, axis=1, keepdims=True)
    w = np.cross(n, u)
    d = np.array(pts, float)
    v = (p[:, None] + u[:, None] * d[None, :, :1] + w[:, None] * d[None, :, 1:]).reshape(-1, 3)
    v, up = kit.onto(v, shape)
    ok = on_cap(v, **cap)
    f = [tuple(i + k * len(d) for i in f) for k in range(len(p)) for f in faces]
    return kit.obj('print', v + up * off, [q for q in f if all(ok[i] for i in q)])


def ring_drawing(r, w, n=12):
    c = [(math.cos(t), math.sin(t)) for t in np.linspace(0, math.tau, n + 1)[:-1]]
    return [(x * r, y * r) for x, y in c] + [(x * (r - w), y * (r - w)) for x, y in c], [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]


def flower_drawing(r, petals=8):
    s = star(r, r * 0.36, petals)
    return [(0, 0)] + s[::-1], [(0, i + 1, (i + 1) % len(s) + 1) for i in range(len(s))]


def knot(at, size, tails):
    out = [blob(at, (size, size * 0.8, size * 0.8), 12)]
    for t in tails:
        a = Vector(at)
        out.append(bend([a, a + Vector((t[0] * 0.4, 0.05, t[2] * 0.4)), a + Vector(t)], size * 0.75, size * 0.35, 6, 3))
    return out


def sushi_chef():
    f = cap_shape(0.044, 0.03, 0, 0.34)
    roll = lambda x, y, z, r, a, p: both(body.head(mirror(p)) - 0.058 - 0.34 * E(z, 0, 0.05), np.maximum(np.abs(z - 0.026) - 0.026, -y - 0.32), 0.015)
    whole = lambda *q: np.minimum(f(*q), roll(*q))
    cap = hat(whole, 1300, 0.0125, low=CAP)
    cloth_ = merge([cap] + knot((-0.03, 0.452, 1.55), 0.060, [(0.10, 0.05, 0.07), (-0.12, 0.05, -0.04), (-0.02, 0.06, -0.13)]), 60)
    return [('seanavy', cloth_), ('seawhite', printed(on_seat(whole, CAP), rows(on_seat(whole, CAP), 0.098), *ring_drawing(0.066, 0.0105, 12)))]


def bandana():
    f = cap_shape(0.036, 0.15, 0.06, 0.06)
    cap, hem = hat(f, 1100, low=CAP), dict(back=0.15, front=0.06)
    return [('bandana', merge([cap] + knot((0.0, 0.448, 1.40), 0.054, [(0.11, 0.08, -0.20), (-0.09, 0.10, -0.25)]), 60)), ('seanavy', printed(on_seat(f, CAP), rows(on_seat(f, CAP), 0.115, 0.5), *flower_drawing(0.062), **hem))]


def beanie():
    def f(x, y, z, r, a, p):
        fold = 0.011 * np.abs(np.sin(z * 26 + y * 5)) * E(1.2 - z * 3, 0, 1)                      # soft folds
        return cap_shape(0.044, 0.02, 0, 0.30)(x, y, z, r, a, p) - fold
    return [('plaid', hat(f, 1200, 0.0125, CAP)), ('plaid2', checks(on_seat(f, CAP), 0.21, 0.0055))]


def seaman_hat():
    """a white sailor's cup: a soft top inside a turned-up brim"""
    wall = lambda r, z: r - 0.318 - 0.20 * z
    def f(x, y, z, r, a, p):
        dome = join(crown(r, z, 0.312, 0.300, 0.212, 0.075), both(body.head(mirror(p)) - 0.026, np.maximum(r - 0.31, 0.0 - z), 0.02), 0.03)
        return join(dome, both(np.abs(wall(r, z)) - 0.020, np.abs(z - 0.068) - 0.092, 0.012), 0.012)
    stripe = lambda x, y, z, r, a, p: np.maximum(np.minimum(np.abs(z - 0.094), np.abs(z - 0.128)) - 0.0085, np.abs(wall(r, z)) - 0.0245)
    return [('white', hat(f, 1300, 0.0125, CAP)), ('seanavy', hat(stripe, 640, 0.0085, CAP))]


def graduation_cap():
    f = lambda x, y, z, r, a, p: join(cap_shape(0.034, 0.02, 0)(x, y, z, r, a, p), crown(r, z, 0.302, 0.270, 0.245, 0.02), 0.03)
    board = put(settle(prim('cube', (0, 0, 0), (0, 0, 45), (0.385, 0.385, 0.015)), Matrix.Translation((0, -0.02, 0.205)) @ Matrix.Diagonal((0.94, 1.06, 1, 1))))
    corner = Vector((-0.455, 0.070, 0.205))                                               # a corner of the board: the tassel hangs there
    string = put(bend([(0, -0.02, 0.232), (-0.22, 0.02, 0.232), corner + Vector((0, 0, 0.022)), corner + Vector((-0.030, 0.01, -0.02)), corner + Vector((-0.030, 0.012, -0.08))], 0.011, 0.011, 6, 3))
    tassel = put(rod(corner + Vector((-0.030, 0.012, -0.07)), corner + Vector((-0.034, 0.05, -0.34)), 0.021, 0.036, 10))
    band = put(rod(corner + Vector((-0.030, 0.012, -0.065)), corner + Vector((-0.031, 0.018, -0.115)), 0.031, 0.031, 10))
    return [('seanavy', merge([hat(f, 900, low=CAP), board, put(blob((0, -0.02, 0.222), (0.03, 0.03, 0.018), 10)), string, tassel], 30)), ('yellow', band)]


def pirate_hat():
    """a black felt hat, its brim turned up on both sides and edged with white"""
    lie = lambda x, y, z: z - 0.015 - 1.05 * E(np.abs(x) * (1 - 0.35 * E(-y / 0.5, 0, 1)) - 0.245, 0, 1) ** 0.95 + 0.10 * E(np.abs(y) - 0.28, 0, 1)
    edge = lambda x, y: np.sqrt((x / 0.405) ** 2 + (y / 0.540) ** 2) * 0.46 - 0.46
    top = lambda x, y, z: crown(np.sqrt((x / 0.96) ** 2 + (y / 1.05) ** 2), z, 0.288, 0.250, 0.285, 0.10)
    f = lambda x, y, z, r, a, p: join(np.maximum(np.abs(lie(x, y, z)) * 0.72 - 0.015, edge(x, y)), top(x, y, z), 0.03)
    trim = lambda x, y, z, r, a, p: np.maximum(np.abs(lie(x, y, z)) * 0.72 - 0.022, np.abs(edge(x, y) + 0.004) - 0.018)
    m = stick(on_seat(lambda x, y, z, r, a, p: top(x, y, z)), ON_HEAD @ Vector((-0.10, -0.34, 0.185)), 0.004)
    add = lambda o: settle(o, m @ o.matrix_world)
    bones = [add(rod((-s * 0.105, -0.088, 0.010), (s * 0.105, -0.030, 0.014), 0.0135, 0.0135, 6)) for s in (1, -1)]
    for s in (1, -1):
        for e in (1, -1):
            bones += [add(blob((s * 0.110, (-0.088 if e > 0 else -0.030) + d, 0.012), 0.0185, 6)) for d in (0.013, -0.013)]
    skull = [add(blob((0, 0.028, 0.006), (0.074, 0.066, 0.030), 14)), add(blob((0, -0.030, 0.010), (0.042, 0.034, 0.024), 10))]
    eyes = [add(blob((s * 0.029, 0.018, 0.026), (0.0195, 0.0215, 0.013), 8)) for s in (1, -1)] + [add(blob((0, -0.012, 0.032), (0.008, 0.012, 0.008), 6))]
    return [('piratefelt', hat(f, 1500, 0.0135, room=TALL)), ('white', hat(trim, 900, 0.0115, room=TALL)), ('bone', merge(skull + bones, 60)), ('ink', merge(eyes, 60))]


def mohawk():
    def f(p):
        q = p - np.array((0, 0.02, 1.40))
        a = np.arctan2(q[..., 2], q[..., 1])                                           # 0 = straight back, 90 = straight up
        d = np.sqrt(q[..., 1] ** 2 + q[..., 2] ** 2)
        along = E((a - 0.10) / 1.85, 0, 1)
        notch = 0.045 * np.maximum(0, 1 - np.abs((a * 3.1 + 0.4) % 1 - 0.5) * 12)         # torn here and there
        tall = 0.470 + 0.420 * along ** 0.85 - notch
        side = np.abs(q[..., 0]) - 0.062 + 0.050 * E((d - 0.36) / 0.45, 0, 1)
        return both(side, np.maximum(d - tall, np.maximum(0.30 - d, np.abs(a - 1.04) * 0.45 - 0.43)), 0.012)
    return [('mohawk', kit.skin('m', f, *TALL, 0.0135, 1100, hidden))]


items.ALL.update({'sushi_chef': sushi_chef, 'bandana': bandana, 'beanie': beanie, 'seaman_hat': seaman_hat, 'graduation_cap': graduation_cap, 'pirate_hat': pirate_hat, 'mohawk': mohawk,
                  'ssow_cap': ssow_cap, 'commie': commie, 'winged_helmet': winged_helmet, 'bunny_ears': bunny_ears, 'wizard_hat': wizard_hat, 'pimp_hat': pimp_hat, 'mouse_ears': mouse_ears,
                  'knight_helmet': knight_helmet, 'top_hat': top_hat, 'spinner': spinner, 'halo': halo, 'flames': flames, 'hologram_hat': hologram_hat, 'laurel': laurel, 'neptune': neptune, 'fish_bowl': fish_bowl})
items.NEAT |= {'sushi_chef', 'bandana', 'beanie', 'seaman_hat', 'graduation_cap', 'pirate_hat', 'mohawk', 'ssow_cap', 'commie', 'winged_helmet', 'bunny_ears', 'wizard_hat', 'pimp_hat', 'mouse_ears', 'knight_helmet', 'top_hat', 'spinner', 'halo', 'flames', 'hologram_hat', 'laurel', 'neptune', 'fish_bowl'}
