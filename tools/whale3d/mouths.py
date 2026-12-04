# ============================================================
#  mouths.py - smiles, grills and what hangs out of them, made
#  after the NFT art, tooth by tooth.
#
#  Places on the mouth are (u, z): u runs from the middle of the
#  lips (0) round to the corner of the smile (1), z is the height.
# ============================================================

import math
import numpy as np
from mathutils import Matrix, Vector
import body
import items
import kit
from clay import ball, both, join, mirror, tube
from items import H, bend, blob, merge, prim, rod, settle

PATH = np.array([(0, -0.80), (0.10, -0.80), (0.20, -0.785), (0.28, -0.740), (0.335, -0.66), (0.356, -0.55), (0.363, -0.40), (0.365, -0.25), (0.360, -0.12), (0.350, -0.02)])
FAR = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(PATH, axis=0), axis=1))])
FAR /= FAR[-1]
step = body.step
head = lambda p: body.head(mirror(p))


def along(u):
    at = np.stack([np.interp(u, FAR, PATH[:, k]) for k in (0, 1)], -1)
    d = np.stack([np.interp(u + 0.04, FAR, PATH[:, k]) - np.interp(u - 0.04, FAR, PATH[:, k]) for k in (0, 1)], -1)
    d[u < 0.04] = (1, 0)
    n = np.stack([d[..., 1], -d[..., 0]], -1)
    return at, n / np.linalg.norm(n, axis=-1, keepdims=True)


def cast(u, z, off):
    """(u, z) -> the place that far off the skin, found by coming in from outside"""
    u, z, off = (np.broadcast_to(np.asarray(a, float), np.broadcast(u, z, off).shape).ravel() for a in (u, z, off))
    at, n = along(u)
    t = np.linspace(0.16, -0.20, 73)
    q = np.stack([at[:, None, 0] + n[:, None, 0] * t, at[:, None, 1] + n[:, None, 1] * t, np.repeat(z[:, None], len(t), 1)], -1)
    d = head(q) - off[:, None]
    i = np.maximum(1, np.argmax(d < 0, axis=1))
    k = np.arange(len(u))
    a, b = d[k, i - 1], d[k, i]
    s = t[i - 1] + (t[i] - t[i - 1]) * a / np.where(np.abs(a - b) < 1e-9, 1, a - b)
    return np.stack([at[:, 0] + n[:, 0] * s, at[:, 1] + n[:, 1] * s, z], -1)


def middle(u, more=0.0):
    """how high the mouth is there; more: how much further up the corner curls"""
    y = along(np.atleast_1d(u))[0][..., 1]
    return 1.141 + body.smile(y) + more * step(0.55, 1.0, np.atleast_1d(u)) ** 1.5


def sheets(grids):
    """grids of places (rows x columns, from the right half of the mouth) -> one mesh, with their mirror images"""
    pts, faces = [], []
    for g in grids:
        r, c = g.shape[:2]
        for s in (1, -1):
            a = len(pts)
            pts += [(x * s, y, z) for x, y, z in g.reshape(-1, 3)]
            for i in range(r - 1):
                for j in range(c - 1):
                    q = (a + i * c + j, a + i * c + j + 1, a + i * c + c + j + 1, a + i * c + c + j)
                    faces.append(q if s > 0 else q[::-1])
    return kit.obj('mouth', pts, faces)


def lining(top, low, a=0.0, b=1.0, n=19, off=0.013):
    """the dark inside of a mouth, from u = a to b: its edges go into the skin"""
    u = np.linspace(a, b, n)
    t, l = top(u), low(u)
    rows = [cast(u, l + (t - l) * k, o) for k, o in ((0.0, -0.006), (0.08, off), (0.5, off + 0.002), (0.92, off), (1.0, -0.006))]
    return sheets([np.stack(rows)])


def tooth(a, b, la, lb, ta, tb, off, plump):
    """one rounded tooth between u = a and b, with the heights of its corners"""
    k = np.array((0.0, 0.5, 1.0))
    u = a + (b - a) * k
    rows = []
    for i, v in enumerate(k):
        z = la + (lb - la) * k + v * ((ta - la) + ((tb - lb) - (ta - la)) * k)
        rows.append(cast(u, z, off + plump * np.array((0.15, 1, 0.15) if i != 1 else (0.7, 1.35, 0.7))))
    return np.stack(rows)


def row(top, low, edges, gap=0.0035, off=0.013, plump=0.009):
    at = lambda f, v: float(f(np.array([v]))[0])
    return [tooth(a + gap, b - gap, at(low, a), at(low, b), at(top, a), at(top, b), off, plump) for a, b in zip(edges, edges[1:])]


def grin():
    m = lambda u: middle(u, 0.060)
    h = lambda u: 0.046 * (1 - 0.95 * step(0.84, 1.0, u)) + 0.004
    edges = np.linspace(0, 0.84, 11)
    g = 0.0028
    teeth = row(lambda u: m(u) + h(u) - 0.008, lambda u: m(u) + g, edges) + row(lambda u: m(u) - g, lambda u: m(u) - h(u) + 0.008, edges)
    return [('gum', lining(lambda u: m(u) + h(u), lambda u: m(u) - h(u))), ('teeth', sheets(teeth))]


def cheeky():
    """lips pulled open at the side"""
    m = lambda u: middle(u) + 0.004
    h = lambda u: 0.031 + 0.048 * step(0.38, 0.78, u) * (1 - step(0.90, 1.0, u) ** 2) - 0.010 * step(0.94, 1.0, u)
    edges = np.concatenate([np.linspace(0, 0.50, 7), np.linspace(0.50, 0.915, 6)[1:]])
    teeth = row(lambda u: m(u) + h(u) - 0.010, lambda u: m(u) + 0.002, edges) + row(lambda u: m(u) - 0.003, lambda u: m(u) - h(u) + 0.010, edges)
    return [('gumpink', lining(lambda u: m(u) + h(u), lambda u: m(u) - h(u), 0, 0.97)), ('gum', lining(lambda u: m(u) + h(u) - 0.010, lambda u: m(u) - h(u) + 0.008, 0, 0.985, off=0.0150)), ('teeth', sheets(teeth))]


def lip_bite():
    """big upper teeth over the lower lip"""
    low = lambda u: middle(u) - 0.030 * (1 - step(0.60, 0.86, u))
    top = lambda u: middle(u) + 0.006 + 0.058 * (1 - step(0.15, 0.86, u))
    edges = np.array((0, 0.135, 0.270, 0.395, 0.510, 0.610, 0.700, 0.775))
    return [('gum', lining(lambda u: top(u) + 0.006, lambda u: low(u) - 0.005, 0, 0.90, 16)), ('bigteeth', sheets(row(top, low, edges, 0.004, 0.017, 0.013)))]


def laugh():
    """a wide open mouth full of pointed teeth"""
    top = lambda u: middle(u, 0.070) + 0.022
    low = lambda u: top(u) - 0.020 - 0.125 * (1 - step(0.45, 1.0, u)) * (0.75 + 0.25 * step(0.0, 0.3, u))
    def spikes(edge, way, edges, tall):
        out = []
        for a, b in zip(edges, edges[1:]):
            u = np.array((a, (a + b) / 2, b))
            z = edge(u)
            root = cast(u, z + way * -0.002, np.array((0.016, 0.022, 0.016)))
            tip = cast(np.full(3, (a + b) / 2), np.full(3, float(z[1]) + way * tall * (1 - 0.5 * step(0.5, 0.95, np.array(a)))), 0.017)
            out.append(np.stack([tip, root]) if way < 0 else np.stack([root, tip]))
        return out
    edges = np.linspace(0, 0.86, 9)
    tongue = lining(lambda u: low(u) + 0.080 * (1 - step(0.35, 0.72, u)) + 0.010, lambda u: low(u) + 0.008, 0, 0.72, 12, 0.0165)
    return [('gum', lining(top, low)), ('mouthpink', lining(lambda u: top(u) - 0.008, lambda u: low(u) + 0.006, 0, 0.90, 16, 0.0145)), ('tongue', tongue),
            ('teeth', sheets(spikes(lambda u: top(u) - 0.004, -1, edges, 0.056) + spikes(lambda u: low(u) + 0.004, 1, edges[:-1] + 0.045, 0.046)))]


def grill():
    """two rows of big blocks, every one its own colour"""
    m = lambda u: middle(u, 0.060) + 0.010
    h = lambda u: 0.074 * (1 - 0.62 * step(0.35, 0.80, u)) * (1 - 0.92 * step(0.78, 1.0, u)) + 0.005
    edges = np.array((0, 0.135, 0.275, 0.415, 0.545, 0.665, 0.770))
    up, down = row(lambda u: m(u) + h(u) - 0.009, lambda u: m(u) + 0.003, edges, 0.0062, 0.018, 0.020), row(lambda u: m(u) - 0.003, lambda u: m(u) - h(u) + 0.009, edges, 0.0062, 0.018, 0.018)
    return [('gum', lining(lambda u: m(u) + h(u), lambda u: m(u) - h(u)))] + [('grill' + str(k), sheets([up[k], down[k]])) for k in range(6)]


# ---------- in the mouth. The art shows the whale's right side: -X ----------

def tongue_out():
    x = -0.135
    f = lambda p: join(join(ball(p, (x, -0.775, 1.115), (0.110, 0.130, 0.036)), tube(p * (1, 1, 1), (x - 0.005, -0.845, 1.085), (x - 0.020, -0.905, 0.965), 0.066, 0.076), 0.05), ball(p, (x - 0.022, -0.905, 0.940), (0.098, 0.056, 0.092)), 0.05)
    line = bend([(x - 0.002, -0.885, 1.105), (x - 0.012, -0.945, 1.045), (x - 0.018, -0.968, 0.975)], [0.004, 0.009, 0.003], None, 4, 3)
    return [('tongue', kit.skin('t', f, (-0.40, -1.05, 0.80), (0.15, -0.55, 1.22), 0.013, 520)), ('tongue2', line)]


def cigar():
    a, d = Vector((-0.200, -0.700, 1.135)), Vector((-0.04, -1.0, -0.03)).normalized()
    return [('cigar', merge([rod(a - d * 0.02, a + d * 0.300, 0.056, 0.071, 14)], 40)), ('wrap', merge([rod(a + d * k, a + d * (k + 0.011), 0.0580 + k * 0.047, 0.0585 + k * 0.047, 14) for k in (0.075, 0.170)], 40)),
            ('ember', merge([rod(a + d * 0.299, a + d * 0.316, 0.066, 0.052, 14)], 40))]


def toothpick():
    a = Vector((-0.215, -0.700, 1.135))
    return [('twig', rod(a, a + Vector((-0.02, -0.300, 0.010)), 0.0135, 0.004, 6))]


def pipe():
    a = Vector((-0.195, -0.715, 1.135))
    stem = bend([tuple(a), tuple(a + Vector((-0.005, -0.105, 0.012))), tuple(a + Vector((-0.008, -0.185, -0.050))), tuple(a + Vector((-0.010, -0.205, -0.150)))], [0.020, 0.028, 0.034, 0.034], None, 8, 4)
    b = a + Vector((-0.010, -0.205, -0.150))
    joint = rod(b + Vector((0, 0, 0.006)), b + Vector((0, 0, -0.006)), 0.040, 0.040, 12)
    shank = bend([tuple(b), tuple(b + Vector((-0.002, -0.010, -0.075))), tuple(b + Vector((-0.020, -0.075, -0.115))), tuple(b + Vector((-0.030, -0.135, -0.080)))], 0.040, 0.046, 8, 3)
    c = b + Vector((-0.032, -0.140, -0.060))
    bowl = rod(c + Vector((0, 0, -0.060)), c + Vector((0, 0, 0.085)), 0.074, 0.080, 14)
    return [('jet', stem), ('briar', merge([shank, bowl, blob(c + Vector((0, 0, -0.058)), (0.074, 0.074, 0.048), 12)], 50)),
            ('silver', merge([joint, prim('torus', c + Vector((0, 0, 0.087)), major_segments=16, minor_segments=6, major_radius=0.074, minor_radius=0.0085)], 60)), ('ink', rod(c + Vector((0, 0, 0.080)), c + Vector((0, 0, 0.0885)), 0.068, 0.068, 14))]


def fish():
    """a fish that didn't get away"""
    m = Matrix.Translation((-0.235, -0.880, 1.165)) @ Matrix.Rotation(math.radians(-14), 4, 'Z') @ Matrix.Rotation(math.radians(30), 4, 'X') @ Matrix.Scale(1.22, 4)
    put = lambda o: settle(o, m @ o.matrix_world)
    body_ = put(prim('uv_sphere', (0, 0, -0.020), size=(0.062, 0.085, 0.165), segments=14, ring_count=10, radius=1))
    back = put(prim('uv_sphere', (0, -0.030, -0.018), size=(0.050, 0.068, 0.150), segments=12, ring_count=9, radius=1))
    fins = [put(prim('cone', (0, 0.048 * s, -0.232), (s * 34, 0, 0), (0.32, 1, 1), vertices=8, radius1=0.056, radius2=0.010, depth=0.115)) for s in (1, -1)]
    fins.append(put(prim('cone', (0, -0.100, 0.010), (70, 0, 0), (0.28, 1, 1), vertices=8, radius1=0.050, radius2=0.008, depth=0.07)))
    fins += [put(prim('cone', (s * 0.062, 0.020, -0.010), (0, s * 130, 0), (1, 0.6, 1), vertices=6, radius1=0.034, radius2=0.006, depth=0.06)) for s in (1, -1)]
    return [('fishgrey', body_), ('fishteal', merge([back] + fins, 60))]


items.ALL.update({'grin': grin, 'cheeky': cheeky, 'lip_bite': lip_bite, 'laugh': laugh, 'grill': grill, 'tongue_out': tongue_out, 'cigar': cigar, 'toothpick': toothpick, 'pipe': pipe, 'fish': fish})
items.NEAT |= {'tongue_out', 'cigar', 'toothpick', 'pipe', 'fish'}
items.TINY |= {'grin', 'cheeky', 'lip_bite', 'laugh', 'grill'}
