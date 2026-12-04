# ============================================================
#  body.py - the shape of the base whale, as one connected skin,
#  and the pieces that hug it: mouths and clothes.
#  Standing in a T-pose, 1.8 tall, looking towards -Y.
# ============================================================

import numpy as np
from clay import Drawn, ball, tube, box, join, cut, both, mirror

LO, HI = (-1.14, -0.66, -0.04), (1.14, 0.50, 1.66)      # room for the whole whale

# where things sit on the head (the +X side)
EYE = (0.314, -0.205, 1.415)
EYE_SIZE = 0.120
EYE_LOOK = (0.80, -0.59, 0.10)                          # which way the eyeball bulges out


# ---------- proportions ----------
# Everything is modelled on one short, stocky whale, then stretched by these numbers,
# so clothes and the skeleton always follow. The head, and whatever goes on it, is
# modelled big and then seated on the shoulders.
LEGS, WAIST, ARMS = 0.20, 0.03, -0.07           # how much longer each gets
SHOULDERS = 0.085                               # how much further out each shoulder sits
HEAD, SINK = 0.74, -0.030                       # the head's size, and how low it sits
NECK = np.array((0.0, 0.03, 1.0))               # where the head meets the body
FIST = (-0.885, 0.0, 0.865)


def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def seat(p):
    """a point on the big head -> where that is on the whale"""
    return (np.asarray(p, float) - NECK) * HEAD + NECK - (0, 0, SINK)


def unseat(p):
    return (p + (0, 0, SINK) - NECK) / HEAD + NECK


def stretch(p, kind='body'):
    """Points on the stocky whale -> where they end up. Things on the head or in the hand move as one piece."""
    p = np.array(p, float)
    if kind == 'head':
        return seat(p) + (0, 0, LEGS + WAIST)
    if kind == 'righthand':
        return (p - FIST) * 0.78 + stretch(FIST)
    out = p.copy()
    x, y, z = np.abs(p[..., 0]), p[..., 1], p[..., 2]
    out[..., 2] += LEGS * step(0.12, 0.47, z) + WAIST * step(0.48, 0.76, z)
    wide = SHOULDERS * step(0.16, 0.37, x) * step(0.52, 0.80, z) * (1 - step(0.97, 1.10, z)) * step(-0.34, -0.24, y)
    long = ARMS * step(0.37, 0.77, x) * step(0.60, 0.70, z)
    out[..., 0] += np.sign(p[..., 0]) * (wide + long)
    return out


def headness(p):
    """1 on the head, 0 on the body, blending in the neck"""
    q = mirror(np.asarray(p, float))
    other = np.minimum(torso(q), arm(q))
    return step(-0.01, 0.105, other - head(unseat(q)) * HEAD) * step(0.90, 0.98, q[..., 2])


# the head from the side, as (y, z) points
SKULL = Drawn([(0.40, 1.02), (0.425, 1.34), (0.34, 1.64), (0.10, 1.795), (-0.20, 1.820), (-0.54, 1.770), (-0.720, 1.65), (-0.755, 1.40), (-0.760, 1.10), (-0.42, 1.06), (0.10, 1.02)])
NOSE = Drawn([(-0.30, 1.62), (-0.32, 1.790), (-0.56, 1.800), (-0.750, 1.720), (-0.825, 1.56), (-0.800, 1.43), (-0.66, 1.42), (-0.42, 1.50)])
JAW = Drawn([(0.05, 1.17), (-0.40, 1.15), (-0.710, 1.165), (-0.715, 1.085), (-0.600, 1.005), (-0.36, 0.985), (0.05, 0.96)])
LIP = Drawn([(0.05, 1.085), (0.05, 1.155), (-0.710, 1.160), (-0.742, 1.115), (-0.705, 1.075)])


def smile(y):
    """how much higher the mouth is towards its corner"""
    return 0.085 * step(-0.46, -0.03, y) ** 1.5


def face(q):
    """The three parts of the head: a blunt wedge, widest at the cheeks; the big nose on top at the front; the jaw.
    The mouth, where the jaw meets the rest, gets an ink line (face.py)."""
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    wide = 0.388 - 0.125 * step(1.22, 1.88, z) - 0.022 * step(-0.15, -0.75, y)
    skull = both(SKULL(y, z), (x - wide) * 0.97, 0.22)
    skull = both(skull, 1.150 + smile(y) - z - 0.4 * step(-0.10, 0.10, y), 0.030)              # ends at the mouth
    nose = both(NOSE(y, z), x - 0.195 - 0.20 * (z - 1.47), 0.15)
    r = z - smile(y)
    side = 0.366 - 0.034 * step(-0.2, -0.66, y)
    jaw = both(JAW(y, r), (x - side + 0.016) * 0.97, 0.11)
    lip = both(LIP(y, r), x - side, 0.05)
    return skull, nose, join(jaw, lip, 0.035)


def head(q):
    """q is already mirrored"""
    skull, nose, jaw = face(q)
    h = join(join(skull, nose, 0.12), ball(q, (0.298, -0.215, 1.545), (0.070, 0.125, 0.040)), 0.10)      # with a brow
    return join(join(h, jaw, 0.012), ball(q, (0.275, 0.02, 1.235), (0.115, 0.120, 0.125)), 0.06)          # and a cheek at the corner of the smile


def torso(q):
    t = ball(q, (0, 0.02, 0.865), (0.325, 0.215, 0.185))                                       # chest
    t = join(t, tube(q, (0, 0.010, 0.60), (0, 0.015, 0.76), 0.196, 0.206), 0.13)               # waist
    t = join(t, ball(q, (0, -0.020, 0.600), (0.226, 0.205, 0.160)), 0.08)                      # belly
    t = join(t, ball(q, (0.285, 0.02, 0.895), (0.128, 0.130, 0.116)), 0.08)                    # shoulders
    t = join(t, tube(q, (0.02, 0.06, 0.970), (0.28, 0.03, 0.920), 0.125, 0.108), 0.07)         # up to the neck
    return join(t, tube(q, (0, 0.060, 0.92), (0, 0.050, 1.10), 0.235, 0.228), 0.09)            # a short, thick neck


def arm(q):
    a = tube(q, (0.28, 0.02, 0.892), (0.77, 0.015, 0.87), 0.120, 0.084)
    hand = ball(q, (0.875, 0.0, 0.865), (0.140, 0.112, 0.082))
    thumb = tube(q, (0.805, -0.065, 0.865), (0.865, -0.155, 0.86), 0.050, 0.041)
    return join(a, join(hand, thumb, 0.035), 0.045)


def shin(q):
    l = tube(q, (0.146, 0.005, 0.49), (0.162, 0.015, 0.27), 0.150, 0.112)
    return join(l, tube(q, (0.162, 0.020, 0.27), (0.172, 0.020, 0.12), 0.112, 0.084), 0.02)


def leg(q):
    l = shin(q)
    foot = ball(q, (0.182, -0.07, 0.075), (0.112, 0.190, 0.095))
    return join(l, foot, 0.06)


def whale(p):
    q = mirror(p)
    w = join(head(unseat(q)) * HEAD, torso(q), 0.045 + 0.050 * step(-0.05, 0.20, q[..., 1]))
    w = join(w, arm(q), 0.07)
    w = join(w, leg(q), 0.045)
    return np.maximum(w, -p[..., 2])                       # flat soles


# ---------- clothes: the body's own shape, a little bigger ----------

def neck_hole(q, wider=0.0):
    return ball(q, (0, 0.01, 1.215 + wider), (0.262, 0.285, 0.235))


def top(sleeve=0.74, hem=0.50, thick=0.024, neck=1.0, v=0.0):
    """A shirt, jumper or jacket. sleeve: where it ends along the arm. v: how deep the neckline dips."""
    def fn(p):
        q = mirror(p)
        b = np.maximum(join(join(torso(q), arm(q), 0.07), leg(q), 0.045), -1) - thick
        hole = neck_hole(q, neck - 1.0)
        if v:
            hole = join(hole, tube(q, (0, -0.30, 1.02), (0, -0.30, 1.02 - v), 0.13, 0.02), 0.03)
        region = np.maximum(np.maximum(hem - q[..., 2], q[..., 2] - 1.095), q[..., 0] - sleeve)
        return cut(both(b, region, 0.02), hole, 0.02)
    return fn


def tank(p):
    """Sleeveless: straps over the shoulders, bare arms."""
    q = mirror(p)
    b = join(join(torso(q), arm(q), 0.07), leg(q), 0.045) - 0.037
    region = np.maximum(np.maximum(0.44 - q[..., 2], q[..., 2] - 1.095), q[..., 0] - armhole(q[..., 2]))
    return cut(both(b, region, 0.006), neck_hole(q), 0.02)


def armhole(z):
    return 0.252 + 0.060 * step(0.90, 0.74, z)


def tank_edge(p):
    q = mirror(p)
    return (np.abs(q[..., 0] - armhole(q[..., 2])) < 0.012) * (q[..., 2] > 0.74) * 0.55


def bottoms(end=0.15, waist=0.56, thick=0.018, wide=0.0):
    """Trousers or shorts."""
    def fn(p):
        q = mirror(p)
        flare = wide * step(0.42, 0.15, q[..., 2])
        b = join(torso(q), shin(q), 0.045) - thick - flare              # no feet: trousers end above them
        return both(b, np.maximum(end - q[..., 2], q[..., 2] - waist), 0.016)
    return fn


def shoes(p):
    q = mirror(p)
    foot = ball(q, (0.183, -0.075, 0.082), (0.130, 0.210, 0.116))
    ankle = tube(q, (0.172, 0.02, 0.18), (0.176, 0.015, 0.07), 0.104, 0.112)
    return np.maximum(join(foot, ankle, 0.05), np.maximum(-q[..., 2], q[..., 2] - 0.172))


def soles(p):
    q = mirror(p)
    return both(ball(q, (0.183, -0.075, 0.06), (0.143, 0.224, 0.16)), np.abs(q[..., 2] - 0.022) - 0.024, 0.012)


BAG = Drawn([(0.10, 1.00), (0.12, 1.085), (0.34, 1.135), (0.555, 1.125), (0.520, 1.00), (0.34, 0.67), (0.27, 0.62), (0.20, 0.86)], 2)      # the hood from the side


def round_neck(p, ring=False):
    """Where a point of a collar is on its strip of the outfit's picture: how far round from the front, and how far down from the neck (metres)."""
    q = mirror(p)
    down = neck_hole(q) + 0.02
    if ring:                                             # a fold round the neck: from its top edge
        down = 1.175 + 0.035 * step(0.0, 0.25, q[..., 1]) - 0.10 * step(0.0, -0.22, q[..., 1]) - q[..., 2]
    return np.clip(np.arctan2(q[..., 0], 0.03 - q[..., 1]) * 0.27, 0, 0.848), np.clip(down, 0.004, 0.196)


def neck_ring(q, r, thick, dip):
    """a soft ring lying round the neck, higher behind. dip: how far it drops to a V in front"""
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    front = step(0.0, -0.22, y)
    lie = 1.075 + 0.035 * step(0.0, 0.25, y) - front * (0.050 + dip * (1 - step(0.0, 0.17, x)))
    return np.sqrt((np.sqrt(x ** 2 + (y - 0.045) ** 2) - r + 0.010 * front) ** 2 + ((z - lie) / 1.25) ** 2) - thick


def hood(p):
    """A wide collar that dips at the front, and the hood hanging behind in a point."""
    q = mirror(p)
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    ring = neck_ring(q, 0.272, 0.042, 0.110)
    point = 0.300 * step(0.60, 0.98, z) ** 0.8 + 0.015
    bag = both(BAG(y + 0.75 * x ** 2, z), x - point, 0.07)
    return join(ring, bag, 0.05)


def shawl(p):
    """The turned-over edge of a robe or a soft coat, crossing low in front."""
    q = mirror(p)
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    over = join(join(torso(q), arm(q), 0.07), leg(q), 0.045) - 0.062
    down = np.clip(1.02 - z, 0, 1)
    band = np.abs(x - 0.215 + 0.62 * down) - 0.050 + 2 * step(-0.10, 0.02, y)
    front = both(over, np.maximum(band, 0.66 - z), 0.016)
    return join(cut(front, neck_hole(q), 0.01), neck_ring(q, 0.284, 0.056, 0.090), 0.03)


def cowl(p):
    """A big, soft fold round the neck: chain mail, fur."""
    return neck_ring(mirror(p), 0.312, 0.074, 0.050)


def skirt(end=0.24, start=0.60, thick=0.030, flare=0.055):
    """Dresses, robes, aprons and coat tails."""
    def fn(p):
        q = mirror(p)
        k = step(start, end, q[..., 2])
        a, b = 0.300 + flare * k, 0.262 + 0.8 * flare * k
        cone = (np.sqrt((q[..., 0] / a) ** 2 + ((q[..., 1] + 0.01) / b) ** 2) - 1) * 0.28
        return both(join(torso(q) - thick, cone, 0.04), np.maximum(end - q[..., 2], q[..., 2] - start), 0.016)
    return fn


def rollneck(p):
    """A high, soft neck ring: wetsuits, space suits, scarves."""
    return neck_ring(mirror(p), 0.282, 0.058, 0.0)


def scarf(p):
    """the end of a hood: round the neck, with a point hanging in front"""
    q = mirror(p)
    x, y, z = q[..., 0], q[..., 1], q[..., 2]
    point = both(join(join(torso(q), arm(q), 0.07) - 0.078, neck_ring(q, 0.30, 0.03, 0.05), 0.03), np.maximum(0.74 + 1.05 * x - z, np.maximum(z - 1.02, y + 0.02)), 0.025)
    return join(neck_ring(q, 0.292, 0.072, 0.035), point, 0.045)


def mantle(p):
    """The part of a cape that lies on the shoulders."""
    q = mirror(p)
    low = 0.74 + 0.80 * np.clip(0.30 - q[..., 0], 0, 1) * step(0.05, -0.05, q[..., 1]) - 0.08 * step(0.05, 0.20, q[..., 1])
    return cut(both(join(torso(q), arm(q), 0.07) - 0.062, np.maximum(low - q[..., 2], q[..., 0] - 0.46), 0.012), neck_hole(q) - 0.045, 0.02)


def mantle_edge(p):
    """1 along its lower edge and the ends of the sleeves"""
    q = mirror(p)
    low = 0.74 + 0.80 * np.clip(0.30 - q[..., 0], 0, 1) * step(0.05, -0.05, q[..., 1]) - 0.08 * step(0.05, 0.20, q[..., 1])
    return np.where(q[..., 0] > 0.42, 0.85, 0.6 * (np.abs(q[..., 2] - low) < 0.045))


def pack(p):
    return box(mirror(p), (0, 0.345, 0.74), (0.20, 0.12, 0.215), 0.08)
