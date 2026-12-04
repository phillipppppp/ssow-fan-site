# ============================================================
#  fins.py - crystal hands, and the treasure held in them, made
#  after the NFT art. Treasure is held in front of the chest (the
#  'carry' way of standing, in moves.py), so it's built there.
#  The trident and the staff are in items.py.
# ============================================================

import math
import random
import bpy
import numpy as np
from mathutils import Matrix, Vector
import body
import items
import kit
from clay import ball, both, cut, join, mirror, tube
from items import bend, blob, merge, prim, rod, settle

UP = body.LEGS + body.WAIST                              # the whale gets this much taller after it's built
Z = 1.035 - UP                                           # how high the treasure is held
AT = Vector((0, -0.455, Z))
ROOM = ((-0.50, -0.80, 0.40), (0.50, -0.10, 1.15))


def crystal(side):
    """a hand and forearm cut like a gem: flat facets in three shades"""
    fn = lambda p: both(body.arm(mirror(p)) - 0.014 - 0.008 * body.step(0.72, 0.80, mirror(p)[..., 0]), 0.690 - mirror(p)[..., 0], 0.01)      # starts inside a long sleeve
    o = kit.skin('c', fn, (0.58 if side > 0 else -1.14, -0.30, 0.66), (1.14 if side > 0 else -0.58, 0.22, 1.06), 0.02, 260)
    r, pts = random.Random(7), kit.points(o)
    out = []
    shade = [r.choice((0, 0, 1, 1, 2)) for _ in o.data.polygons]
    for k in range(3):
        v, f = [], []
        for p in o.data.polygons:
            if shade[p.index] == k:
                f.append(tuple(range(len(v), len(v) + len(p.vertices))))
                v += [pts[i] for i in p.vertices]
        m = kit.obj('c', v, f)
        for p in m.data.polygons:
            p.use_smooth = False
        out.append(('crystal' + str(k), m))
    bpy.data.objects.remove(o)
    return out


def dollar(m, big):
    """a painted $ sign"""
    s = [(0.55, 0.55), (0.20, 0.78), (-0.40, 0.72), (-0.55, 0.32), (0.0, 0.02), (0.55, -0.30), (0.42, -0.72), (-0.20, -0.80), (-0.58, -0.52)]
    strokes = [bend([tuple(m @ Vector((x * big, y * big, 0))) for x, y in s], big * 0.13, None, 4, 3)]
    strokes.append(bend([tuple(m @ Vector((0, y * big, 0.001))) for y in (-1.12, 0, 1.12)], big * 0.09, None, 4, 1))
    return strokes


def ahead(p):
    """drawn on a flat place that faces forwards (and a little up): x to the right as you look at it, y up"""
    n = Vector((0, -1, 0.10)).normalized()
    up = (Vector((0, 0, 1)) - n * n.z).normalized()
    return Matrix.Translation(p) @ Matrix((up.cross(n), up, n)).transposed().to_4x4()


def bag_holder():
    """an empty bag, and the fly that lives in it"""
    def f(p):
        q = p - np.array(AT)
        a = np.arctan2(q[..., 1], q[..., 0])
        r = np.sqrt(q[..., 0] ** 2 + (q[..., 1] * 1.15) ** 2)
        sack = join(ball(q, (0, 0, -0.090), (0.168, 0.130, 0.135)), tube(q, (0, 0, -0.02), (0, 0, 0.070), 0.105, 0.085), 0.05)
        lip = np.sqrt((r - 0.118 - 0.012 * np.sin(a * 5)) ** 2 + ((q[..., 2] - 0.098 - 0.020 * np.sin(a * 2 + 1)) / 1.15) ** 2) - 0.034
        return cut(join(sack, lip, 0.04), ball(q, (0, 0, 0.125), (0.088, 0.075, 0.070)), 0.02)
    fly = [blob(AT + Vector((-0.235, -0.030, 0.130)), (0.016, 0.026, 0.016), 8)]
    wings = [prim('uv_sphere', AT + Vector((-0.235 + s * 0.020, -0.012, 0.152)), (0, s * 40, 0), (0.012, 0.028, 0.004), segments=8, ring_count=5, radius=1) for s in (1, -1)]
    return [('sack', kit.skin('b', f, *ROOM, 0.0135, 900)), ('ink', merge([prim('uv_sphere', AT + Vector((0, 0, 0.070)), size=(0.082, 0.068, 0.020), segments=12, ring_count=6, radius=1)] + fly, 60)),
            ('paleshine', merge(wings, 60)), ('dollar', merge(dollar(ahead(AT + Vector((0, -0.133, -0.085))), 0.084), 60))]


def money_bags():
    bags, signs, ties = [], [], []
    for s in (1, -1):
        c = AT + Vector((s * 0.172, 0.045, -0.015))
        def f(p):
            q = p - np.array(c)
            a = np.arctan2(q[..., 1], q[..., 0])
            r = np.sqrt(q[..., 0] ** 2 + q[..., 1] ** 2)
            frill = both(r - 0.048 - 0.55 * np.clip(q[..., 2] - 0.075, 0, 1) - 0.010 * np.sin(a * 7), np.maximum(q[..., 2] - 0.152 - 0.010 * np.sin(a * 5), 0.05 - q[..., 2]), 0.012)
            return join(join(ball(q, (0, 0, -0.075), (0.150, 0.132, 0.130)), tube(q, (0, 0, 0), (0, 0, 0.08), 0.085, 0.045), 0.04), frill, 0.02)
        bags.append(kit.skin('b', f, *ROOM, 0.0135, 620))
        ties.append(prim('torus', c + Vector((0, 0, 0.074)), major_segments=14, minor_segments=6, major_radius=0.053, minor_radius=0.013))
        signs += dollar(ahead(c + Vector((0, -0.136, -0.072))), 0.076)
    return [('sack', merge(bags, 60)), ('leather2', merge(ties, 60)), ('dollar', merge(signs, 60))]


def gem(at, r, turn):
    top = prim('cone', (0, 0, r * 0.28), vertices=6, radius1=r, radius2=r * 0.55, depth=r * 0.56)
    low = prim('cone', (0, 0, -r * 0.55), (180, 0, 0), vertices=6, radius1=r, radius2=0, depth=r * 1.1)
    return settle(merge([top, low], 5), Matrix.Translation(at) @ Matrix.Rotation(turn, 4, 'X') @ Matrix.Rotation(turn * 2.3, 4, 'Z'))


def jewels():
    out, r = {}, random.Random(3)
    colours = ('redgem', 'greengem', 'bluegem', 'purplegem')
    for s in (1, -1):
        for k in range(11):
            a, d = k * 2.4, 0.030 * math.sqrt(k)
            at = AT + Vector((s * 0.215 + math.cos(a) * d * 1.15, 0.060 + math.sin(a) * d, 0.075 + 0.040 * (1 - k / 11) + r.uniform(-0.006, 0.006)))
            out.setdefault(colours[(k + (s > 0)) % 4], []).append(gem(at, r.uniform(0.034, 0.045), r.uniform(-0.8, 0.8)))
    return [(c, merge(o, 5)) for c, o in out.items()]


def diamond_hands():
    """one huge diamond"""
    at = AT + Vector((0, 0.010, 0.040))
    shapes = [((0, 0, 0.062), 0.165, 0.098, 0.062, 'ice1'), ((0, 0, -0.058), 0.0, 0.165, 0.180, 'ice2')]
    out = []
    for c, r1, r2, deep, m in shapes:
        o = prim('cone', vertices=8, radius1=r1, radius2=r2, depth=deep)
        o.data.transform(Matrix.Translation(at + Vector(c)))
        for p in o.data.polygons:
            p.use_smooth = False
        out.append((m, o))
    out.append(('halo2', merge([rod(at + Vector((0.07, -0.14, 0.10)) - d * 0.062, at + Vector((0.07, -0.14, 0.10)) + d * 0.062, 0.007, 0.007, 4) for d in (Vector((1, 0, 0)), Vector((0, 0, 1)), Vector((0.5, 0, 0.5)), Vector((0.5, 0, -0.5)))], 60)))
    return out


def punks_comic():
    """an open comic, with our own cover: a whale in a mohawk"""
    parts = {'comic': [], 'page': [], 'comicpink': [], 'comicgreen': [], 'comicgold': []}
    for s in (1, -1):
        m = Matrix.Translation(AT + Vector((0, -0.060, 0.050))) @ Matrix.Rotation(math.radians(-14), 4, 'X') @ Matrix.Rotation(math.radians(s * 30), 4, 'Z')
        box = lambda to, x0, z0, x1, z1, y, t: parts[to].append(settle(prim('cube', (s * (x0 + x1) / 2, y, (z0 + z1) / 2), size=(abs(x1 - x0) / 2, t, (z1 - z0) / 2)), m))
        box('comic', 0.0, -0.150, 0.205, 0.150, 0.0, 0.006)
        box('page', 0.004, -0.138, 0.195, 0.140, 0.017, 0.010)
        if s < 0:                                                                        # the front cover
            box('comicpink', 0.020, -0.130, 0.185, 0.075, -0.0072, 0.0012)
            box('comicgreen', 0.022, 0.090, 0.183, 0.130, -0.0072, 0.0012)
            parts['comicgold'].append(settle(blob((s * 0.105, -0.008, -0.045), (0.060, 0.004, 0.050), 12), m))
            parts['comicgreen'].append(settle(prim('cone', (s * 0.100, -0.008, 0.028), (0, 0, 0), (1, 0.06, 1), vertices=6, radius1=0.042, radius2=0.010, depth=0.055), m))
            parts['comic'].append(settle(blob((s * 0.125, -0.012, -0.035), (0.009, 0.004, 0.011), 8), m))
    return [(k, merge(o, 30)) for k, o in parts.items()]


items.ALL.update({'crystal_r': lambda: crystal(-1), 'crystal_l': lambda: crystal(1), 'bag_holder': bag_holder, 'money_bags': money_bags, 'jewels': jewels, 'diamond_hands': diamond_hands, 'punks_comic': punks_comic})
items.NEAT |= {'crystal_r', 'crystal_l', 'bag_holder', 'money_bags', 'jewels', 'diamond_hands', 'punks_comic'}
items.KIND.update({'crystal_r': 'body', 'crystal_l': 'body', 'bag_holder': 'chest', 'money_bags': 'chest', 'jewels': 'chest', 'diamond_hands': 'chest', 'punks_comic': 'chest'})
