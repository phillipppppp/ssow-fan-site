# ============================================================
#  newwhale.py - the new bare base whale (shape only, no traits).
#
#  Our own model: smooth cross-sections swept along the body
#  ("lofts"), melted together like clay.py's shapes. The sizes were
#  chosen by measuring the owner's style reference and comparing
#  outlines; nothing of the reference itself is used or stored.
#
#  Units: metres at the reference's size (1.63 tall); the game
#  rescales later. Z is up, the whale looks towards -Y, T-pose.
#      whale(p, head=1.0)   distance to the skin (negative inside)
#      eyes(head)           where the two eyeballs go
#  head=1.25 is the same whale with a 25% bigger head, for phones.
# ============================================================

import numpy as np
from clay import join, cut, ball, tube


# ---------- smooth tables ----------

class Table:
    """Numbers given at a few stations along an axis, joined smoothly (no overshoot)."""

    def __init__(self, rows, smooth=0.012):
        a = np.array(rows, float)
        t = a[:, 0]
        self.t0, self.t1 = t[0], t[-1]
        self.t = np.arange(t[0], t[-1] + 0.0005, 0.001)
        cols = [np.interp(self.t, t, a[:, k]) for k in range(1, a.shape[1])]
        n = max(1, int(smooth / 0.001))
        out = []
        for c in cols:
            for _ in range(3):                                    # three box blurs ~ a gaussian
                pad = np.r_[np.full(n, c[0]), c, np.full(n, c[-1])]
                c = np.convolve(pad, np.ones(2 * n + 1) / (2 * n + 1), 'valid')
            out.append(c)
        self.cols = out

    def __call__(self, t):
        t = np.clip(t, self.t0, self.t1)
        return [np.interp(t, self.t, c) for c in self.cols]


def rmax(a, b, r):
    """the overlap of two shapes, with the edge where they meet rounded off (radius r)"""
    r = np.asarray(r, float)
    if np.all(r <= 0):
        return np.maximum(a, b)
    qa, qb = a + r, b + r
    return np.sqrt(np.maximum(qa, 0) ** 2 + np.maximum(qb, 0) ** 2) + np.minimum(np.maximum(qa, qb), 0) - r


def egg(p, axis, sym, table, mirror=False, caps=(0, 0)):
    """A loft along `axis`. At each station the cross-section is symmetric about `c` across axis `sym`
    (half-width w) and runs from lo to hi along the third axis, widest at mid, with roundness
    n_lo below mid and n_hi above it (2 = elliptical, higher = boxier).
    table columns: c, w, lo, mid, hi, n_lo, n_hi
    caps: how each end is closed: 0 flat, a radius to round its edge off, None to leave it open."""
    third = 3 - axis - sym
    t = p[..., axis]
    c, w, lo, mid, hi, n_lo, n_hi = table(t)
    s = np.abs(p[..., sym]) if mirror else p[..., sym]
    mid = np.clip(mid, lo + 1e-4, hi - 1e-4)
    q = p[..., third]
    up = q >= mid
    h = np.where(up, hi - mid, mid - lo)
    n = np.where(up, n_hi, n_lo)
    w = np.maximum(w, 1e-4)
    h = np.maximum(h, 1e-4)
    u = np.abs(s - c) / w
    v = np.abs(q - mid) / h
    k = (u ** n + v ** n) ** (1 / n)
    kk = np.maximum(k, 1e-6) ** (1 - n)
    gu = u ** (n - 1) * kk / w
    gv = v ** (n - 1) * kk / h
    d = (k - 1) / np.maximum(np.sqrt(gu * gu + gv * gv), 0.6)       # roughly metres, near the skin
    if caps[0] is not None:
        d = rmax(d, table.t0 - t, caps[0])
    if caps[1] is not None:
        d = rmax(d, t - table.t1, caps[1])
    return d


# ---------- the parts (measured in metres; n columns are roundness) ----------

# The upper head, front to back. Its front is closed by a gently curved face (FRONT below).
#                y      c   w      lo     mid    hi     n_lo n_hi
CRANIUM = Table([(-0.370, 0, 0.106, 1.378, 1.450, 1.582, 2.7, 2.25),
                 (-0.340, 0, 0.116, 1.378, 1.450, 1.587, 2.7, 2.25),
                 (-0.320, 0, 0.127, 1.378, 1.450, 1.592, 2.7, 2.25),
                 (-0.300, 0, 0.137, 1.379, 1.450, 1.599, 2.7, 2.25),
                 (-0.260, 0, 0.149, 1.383, 1.450, 1.611, 2.7, 2.25),
                 (-0.220, 0, 0.162, 1.387, 1.450, 1.619, 3.0, 2.25),
                 (-0.180, 0, 0.167, 1.393, 1.450, 1.625, 3.4, 2.25),
                 (-0.150, 0, 0.169, 1.360, 1.450, 1.627, 3.0, 2.25),
                 (-0.120, 0, 0.170, 1.320, 1.450, 1.627, 2.6, 2.25),
                 (-0.080, 0, 0.171, 1.305, 1.450, 1.626, 2.4, 2.25),
                 (-0.040, 0, 0.166, 1.300, 1.450, 1.620, 2.3, 2.25),
                 (0.000, 0, 0.158, 1.300, 1.450, 1.608, 2.3, 2.25),
                 (0.040, 0, 0.147, 1.300, 1.440, 1.588, 2.3, 2.25),
                 (0.080, 0, 0.131, 1.300, 1.430, 1.558, 2.3, 2.25),
                 (0.100, 0, 0.117, 1.300, 1.420, 1.529, 2.3, 2.25),
                 (0.120, 0, 0.094, 1.300, 1.400, 1.487, 2.3, 2.2),
                 (0.135, 0, 0.070, 1.300, 1.380, 1.440, 2.3, 2.2),
                 (0.148, 0, 0.030, 1.320, 1.360, 1.390, 2.3, 2.2)], smooth=0.006)
FRONT_Y, FRONT_BEND_X = -0.380, 1.1


def front_face(p):
    """how far in front of the curved front face a point is (the face bows back towards its edges,
    more above its middle than below)"""
    dz = p[..., 2] - 1.465
    return FRONT_Y + np.where(dz > 0, 2.0, 1.4) * dz ** 2 + FRONT_BEND_X * p[..., 0] ** 2 - p[..., 1]


def plate(p):
    """1 on the raised plate over the front-top corner of the head (the melon), 0 off it, soft at its edge.
    It is wider at the top than at its lower edge, and wraps over onto the top of the head."""
    x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    sm = lambda a, e: np.clip(0.5 + a / (2 * e), 0, 1) ** 2 * (3 - 2 * np.clip(0.5 + a / (2 * e), 0, 1))
    half = 0.068 + 0.029 * np.clip((z - 1.50) / 0.09, 0, 1)
    return sm(half - x, 0.022) * sm(z - 1.500, 0.014) * sm(-0.306 - y, 0.016)


PLATE = 0.005


def front_round(p):
    """the front face's edge: a tight lip edge below, a broad soft edge at the top"""
    t = np.clip((p[..., 2] - 1.39) / (1.50 - 1.39), 0, 1)
    top = np.clip((p[..., 2] - 1.54) / (1.60 - 1.54), 0, 1)
    return 0.016 + 0.026 * t * t * (3 - 2 * t) - 0.012 * top * top * (3 - 2 * top)


JAW = Table([(-0.323, 0, 0.012, 1.330, 1.345, 1.360, 2.2, 2.4),
             (-0.316, 0, 0.045, 1.320, 1.350, 1.378, 2.2, 3.0),
             (-0.300, 0, 0.078, 1.313, 1.360, 1.390, 2.2, 3.0),
             (-0.280, 0, 0.099, 1.305, 1.365, 1.392, 2.2, 3.0),
             (-0.260, 0, 0.110, 1.302, 1.368, 1.394, 2.2, 3.0),
             (-0.220, 0, 0.124, 1.300, 1.370, 1.396, 2.2, 3.0),
             (-0.200, 0, 0.130, 1.295, 1.372, 1.397, 2.2, 3.0),
             (-0.160, 0, 0.140, 1.285, 1.372, 1.400, 2.2, 3.0),
             (-0.120, 0, 0.147, 1.280, 1.370, 1.400, 2.2, 3.0),
             (-0.060, 0, 0.153, 1.280, 1.360, 1.390, 2.2, 3.0),
             (0.000, 0, 0.155, 1.280, 1.350, 1.380, 2.2, 3.0),
             (0.040, 0, 0.150, 1.280, 1.340, 1.370, 2.2, 3.0)], smooth=0.006)

#                z      c   w      front  mid    back   n_front n_back
NECK = Table([(1.040, 0, 0.195, -0.160, -0.015, 0.125, 2.2, 2.4),
              (1.080, 0, 0.212, -0.163, -0.012, 0.140, 2.2, 2.4),
              (1.140, 0, 0.212, -0.163, -0.010, 0.150, 2.2, 2.4),
              (1.180, 0, 0.203, -0.168, -0.012, 0.153, 2.2, 2.4),
              (1.220, 0, 0.184, -0.183, -0.018, 0.150, 2.2, 2.4),
              (1.260, 0, 0.164, -0.188, -0.025, 0.139, 2.2, 2.4),
              (1.280, 0, 0.157, -0.198, -0.030, 0.135, 2.2, 2.4),
              (1.320, 0, 0.158, -0.200, -0.032, 0.124, 2.2, 2.4),
              (1.400, 0, 0.153, -0.170, -0.025, 0.117, 2.2, 2.4)])

TORSO = Table([(0.500, 0, 0.160, -0.108, -0.020, 0.068, 2.1, 2.2),
               (0.560, 0, 0.172, -0.126, -0.020, 0.086, 2.1, 2.2),
               (0.620, 0, 0.176, -0.142, -0.020, 0.102, 2.1, 2.2),
               (0.700, 0, 0.194, -0.162, -0.020, 0.122, 2.1, 2.2),
               (0.780, 0, 0.200, -0.172, -0.020, 0.127, 2.1, 2.2),
               (0.860, 0, 0.203, -0.177, -0.020, 0.128, 2.1, 2.2),
               (0.940, 0, 0.210, -0.178, -0.020, 0.131, 2.1, 2.2),
               (1.000, 0, 0.217, -0.177, -0.018, 0.134, 2.1, 2.2),
               (1.060, 0, 0.222, -0.174, -0.015, 0.140, 2.1, 2.2),
               (1.120, 0, 0.220, -0.170, -0.012, 0.146, 2.1, 2.2),
               (1.170, 0, 0.208, -0.170, -0.012, 0.150, 2.1, 2.2)], smooth=0.02)

#               z      cx     w      front  mid     back   n_front n_back
LEG = Table([(0.080, 0.149, 0.036, -0.044, 0.001, 0.046, 2.2, 2.2),
             (0.120, 0.148, 0.040, -0.045, 0.002, 0.049, 2.2, 2.2),
             (0.160, 0.146, 0.047, -0.049, 0.003, 0.055, 2.2, 2.2),
             (0.220, 0.141, 0.057, -0.060, 0.002, 0.065, 2.2, 2.2),
             (0.280, 0.134, 0.062, -0.071, -0.002, 0.069, 2.2, 2.2),
             (0.340, 0.127, 0.065, -0.086, -0.012, 0.063, 2.2, 2.2),
             (0.400, 0.119, 0.069, -0.104, -0.027, 0.052, 2.2, 2.2),
             (0.460, 0.112, 0.074, -0.111, -0.027, 0.058, 2.2, 2.2),
             (0.520, 0.102, 0.077, -0.112, -0.025, 0.064, 2.2, 2.2),
             (0.600, 0.093, 0.080, -0.112, -0.020, 0.072, 2.2, 2.2)], smooth=0.02)

#                y      cx     w      sole   mid    top    n_sole n_top
FOOT = Table([(-0.175, 0.169, 0.006, 0.015, 0.024, 0.032, 4.0, 1.9),
              (-0.168, 0.169, 0.021, 0.004, 0.024, 0.040, 4.0, 1.9),
              (-0.150, 0.167, 0.034, 0.000, 0.025, 0.052, 4.0, 1.9),
              (-0.120, 0.164, 0.041, 0.000, 0.028, 0.066, 4.0, 1.9),
              (-0.080, 0.160, 0.044, 0.000, 0.032, 0.085, 4.0, 1.9),
              (-0.040, 0.156, 0.043, 0.000, 0.038, 0.105, 4.0, 1.9),
              (-0.010, 0.153, 0.041, 0.000, 0.042, 0.118, 4.0, 1.9),
              (0.020, 0.151, 0.038, 0.000, 0.045, 0.113, 4.0, 1.9),
              (0.045, 0.150, 0.031, 0.000, 0.045, 0.095, 4.0, 1.9),
              (0.062, 0.150, 0.018, 0.005, 0.040, 0.070, 4.0, 1.9)], smooth=0.006)

# The arms reach out along X; the flipper hands are flat (thin up-down, wide front-back).
#               x      cz      half-height  front  mid    back   n n
ARM = Table([(0.200, 1.080, 0.085, -0.080, 0.012, 0.100, 2.2, 2.2),
             (0.260, 1.090, 0.080, -0.075, 0.015, 0.105, 2.2, 2.2),
             (0.320, 1.095, 0.072, -0.069, 0.020, 0.110, 2.2, 2.2),
             (0.400, 1.109, 0.069, -0.063, 0.033, 0.130, 2.2, 2.2),
             (0.480, 1.113, 0.067, -0.055, 0.035, 0.126, 2.2, 2.2),
             (0.560, 1.1335, 0.070, -0.052, 0.031, 0.114, 2.2, 2.2),
             (0.600, 1.139, 0.074, -0.053, 0.025, 0.103, 2.2, 2.2),
             (0.640, 1.145, 0.066, -0.053, 0.023, 0.099, 2.2, 2.2),
             (0.680, 1.146, 0.056, -0.042, 0.025, 0.093, 2.2, 2.2),
             (0.720, 1.144, 0.046, -0.036, 0.025, 0.087, 2.2, 2.2),
             (0.760, 1.148, 0.034, -0.026, 0.024, 0.075, 2.2, 2.2),
             (0.800, 1.1515, 0.0245, -0.018, 0.023, 0.064, 2.2, 2.2),
             (0.840, 1.1535, 0.0165, -0.018, 0.018, 0.054, 2.2, 2.2),
             (0.880, 1.152, 0.0125, -0.012, 0.014, 0.040, 2.2, 2.2),
             (0.905, 1.152, 0.009, -0.004, 0.011, 0.026, 2.2, 2.2),
             (0.918, 1.152, 0.004, 0.006, 0.009, 0.012, 2.2, 2.2)], smooth=0.01)

EYE = np.array((0.145, -0.086, 1.489))          # centre of the +X eye (reference size)
EYE_OPEN = (0.029, 0.019)                      # the opening: half its length and half its height
BLOWHOLE = np.array((0.0, -0.345, 1.585))       # a small dent on top of the head, at the front
PIVOT = np.array((0.0, -0.06, 1.28))           # the bigger head grows about this point
LO, HI = np.array((-0.95, -0.50, -0.01)), np.array((0.95, 0.25, 1.75))


def bounded(fn, p, lo, hi, pad=0.07):
    """only work out a part near where it is; elsewhere it is simply 'far outside'"""
    lo, hi = np.asarray(lo) - pad, np.asarray(hi) + pad
    near = np.all((p >= lo) & (p <= hi), axis=-1)
    out = np.full(p.shape[:-1], 1.0)
    if near.any():
        out[near] = fn(p[near])
    return out


def mirror(p):
    q = p.copy()
    q[..., 0] = np.abs(q[..., 0])
    return q


def head_raw(p):
    """the head before the mouth line and eye sockets are carved"""
    cr = bounded(lambda q: rmax(egg(q, 1, 0, CRANIUM, caps=(None, 0)), front_face(q), front_round(q)), p, (-0.18, -0.39, 1.29), (0.18, 0.16, 1.64))
    cr = cr - PLATE * plate(p)
    jw = bounded(lambda q: egg(q, 1, 0, JAW), p, (-0.18, -0.33, 1.27), (0.18, 0.05, 1.41))
    return join(cr, jw, 0.02)


def surface(fn, start, direction, reach=0.3):
    """where a ray from inside the shape comes out through its skin"""
    start, direction = np.asarray(start, float), np.asarray(direction, float)
    direction = direction / np.linalg.norm(direction, axis=-1, keepdims=True)
    a, b = np.zeros(start.shape[:-1]), np.full(start.shape[:-1], reach)
    for _ in range(40):
        m = (a + b) / 2
        inside = fn(start + direction * m[..., None]) < 0
        a, b = np.where(inside, m, a), np.where(inside, b, m)
    return start + direction * ((a + b) / 2)[..., None]


_cache = {}


def mouth_line():
    """the line of the closed mouth, as points on the skin: across the front and back along each side
    to a little upturned corner. Returns the +X half (front middle first)."""
    if 'mouth' not in _cache:
        th = np.radians(np.linspace(0, 72, 30))
        z = 1.381 + 0.011 * (th / th[-1]) ** 2
        o = np.stack([np.zeros_like(th), np.full_like(th, -0.10), z], -1)
        d = np.stack([np.sin(th), -np.cos(th), np.zeros_like(th)], -1)
        pts = surface(head_raw, o, d)
        corner = pts[-1]
        hook = np.array([corner + (0.0, 0.010, 0.006), corner + (0.0, 0.017, 0.016)])
        hook = surface(head_raw, hook - (0.06, 0, 0), np.tile((1.0, 0, 0), (2, 1)))
        _cache['mouth'] = np.concatenate([pts, hook])
    return _cache['mouth']


def eye_spot():
    """where the +X eye opening sits on the skin"""
    if 'eye' not in _cache:
        _cache['eye'] = surface(head_raw, EYE - (0.06, 0, 0), np.array((1.0, 0, 0)))
    return _cache['eye']


def blowhole():
    """the blowhole, on the skin"""
    if 'hole' not in _cache:
        _cache['hole'] = surface(head_raw, BLOWHOLE - (0, 0, 0.1), np.array((0, 0, 1.0)))
    return _cache['hole']


def head(p):
    h = head_raw(p)
    m = mirror(p)
    line = mouth_line()

    def groove(q):
        g = np.full(q.shape[:-1], 1.0)
        for a, b in zip(line[:-1], line[1:]):
            g = np.minimum(g, tube(q, a, b, 0.0045))
        return g
    lo, hi = line.min(0) - 0.02, line.max(0) + 0.02
    h = cut(h, bounded(groove, m, (0, lo[1], lo[2]), hi, 0.03), 0.004)
    s = eye_spot()
    sock = bounded(lambda q: ball(q, s, (0.016, EYE_OPEN[0], EYE_OPEN[1])), m, s - 0.04, s + 0.04, 0.03)
    rn = np.sqrt(((m[..., 1] - s[1]) / EYE_OPEN[0]) ** 2 + ((m[..., 2] - s[2]) / EYE_OPEN[1]) ** 2)
    near = np.clip(1 - np.abs(m[..., 0] - s[0]) / 0.03, 0, 1)
    h = h - 0.0025 * np.exp(-((rn - 1.25) / 0.28) ** 2) * near          # a soft lid all round
    h = cut(h, sock, 0.005)
    b = blowhole()
    hole = bounded(lambda q: ball(q, b + (0, 0, 0.003), (0.011, 0.006, 0.008)), p, b - 0.03, b + 0.03, 0.02)
    return cut(h, hole, 0.004)


def body(p):
    m = mirror(p)
    d = bounded(lambda q: egg(q, 2, 0, NECK, caps=(0.04, 0)), p, (-0.23, -0.23, 1.0), (0.23, 0.17, 1.41))
    d = join(d, bounded(lambda q: egg(q, 2, 0, TORSO, caps=(0.06, 0.06)), p, (-0.23, -0.19, 0.49), (0.23, 0.16, 1.18)), 0.05)
    d = join(d, bounded(lambda q: egg(q, 0, 2, ARM), m, (0.19, -0.09, 0.99), (0.93, 0.14, 1.24)), 0.05)
    d = join(d, bounded(lambda q: egg(q, 2, 0, LEG, mirror=True), p, (-0.2, -0.12, 0.07), (0.2, 0.08, 0.61)), 0.065)
    d = join(d, bounded(lambda q: egg(q, 1, 0, FOOT, mirror=True), p, (-0.23, -0.18, -0.01), (0.23, 0.07, 0.13)), 0.03)
    return d


def grow(p, head_scale):
    """the bigger-head version: the head and the top of the neck scaled up about PIVOT, fading
    out down the neck and towards the shoulders, so the head stays seated on the same body"""
    if head_scale == 1.0:
        return p
    z, x = p[..., 2], np.abs(p[..., 0])
    t = np.clip((z - 1.16) / (1.36 - 1.16), 0, 1)
    t = t * t * (3 - 2 * t)
    f = np.clip((x - 0.22) / 0.08, 0, 1)
    t = t * (1 - f * f * (3 - 2 * f))
    s = 1 + (head_scale - 1) * t
    return PIVOT + (p - PIVOT) / s[..., None]


def whale(p, head_scale=1.0):
    p = np.asarray(p, float)
    q = grow(p, head_scale)
    d = join(head(q), body(q), 0.03)
    if head_scale != 1.0:                       # distances in the scaled region are smaller by the scale
        z = p[..., 2]
        t = np.clip((z - 1.16) / 0.2, 0, 1)
        d = d * (1 + (head_scale - 1) * t * t * (3 - 2 * t))
    return d


def eyes(head_scale=1.0):
    """centre and half-sizes (x, y, z) of the +X eyeball; the other is its mirror image"""
    s = eye_spot()
    r = np.array((0.012, 0.034, 0.025))
    c = s - np.array((0.0025 + r[0], 0, 0))
    if head_scale != 1.0:
        c = PIVOT + (c - PIVOT) * head_scale
        r = r * head_scale
    return c, r
