# ============================================================
#  body.py - the shape of the base whale, as one connected skin,
#  and the pieces that hug it: mouths and clothes.
#  Standing in a T-pose, 1.8 tall, looking towards -Y.
# ============================================================

import numpy as np
from clay import ball, tube, box, join, cut, both, tilt, mirror

LO, HI = (-1.14, -0.94, -0.04), (1.14, 0.60, 1.94)      # room for the whole whale

# where things sit on the head (the +X side)
EYE = (0.318, -0.212, 1.415)
EYE_SIZE = 0.110
EYE_LOOK = (0.70, -0.70, 0.12)                          # which way the eyeball bulges out


# ---------- proportions ----------
# Everything is modelled on a short, stocky whale. These make it taller:
# how much longer the legs, the body and each arm get. The head never changes.
LEGS, WAIST, ARMS, NECK = 0.30, 0.10, 0.19, 0.055


def step(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def stretch(p, kind='body'):
    """Points on the stocky whale -> where they end up. Things on the head or in the hand move as one piece."""
    p = np.array(p, float)
    out = p.copy()
    if kind in ('head', 'righthand'):
        out[..., 2] += LEGS + WAIST + (NECK if kind == 'head' else 0)
        if kind == 'righthand':
            out[..., 0] -= ARMS
        return out
    x, z = np.abs(p[..., 0]), p[..., 2]
    out[..., 2] += LEGS * step(0.12, 0.47, z) + WAIST * step(0.48, 0.76, z)
    out[..., 0] += np.sign(p[..., 0]) * ARMS * step(0.33, 0.77, x) * step(0.60, 0.70, z) * (1 - step(1.06, 1.12, z))
    if kind == 'body':
        out[..., 2] += NECK * headness(p)
    return out


def headness(p):
    """1 on the head, 0 on the body, blending in the neck"""
    q = mirror(np.asarray(p, float))
    other = np.minimum(torso(q), arm(q))
    return step(0.02, 0.12, other - head(q)) * step(0.95, 1.03, q[..., 2])


def head(q):
    """q is already mirrored."""
    skull = ball(q, (0, 0.02, 1.40), (0.385, 0.39, 0.375))
    snout = box(tilt(q, (0, -0.30, 1.39), -5), (0, -0.335, 1.405), (0.31, 0.395, 0.315), 0.20)
    h = join(skull, snout, 0.10)
    pad = ball(tilt(q, (0, -0.50, 1.66), -12), (0, -0.50, 1.66), (0.225, 0.19, 0.105))    # the nose on top
    h = join(h, pad, 0.028)
    jaw = box(tilt(q, (0, -0.2, 1.07), 4), (0, -0.262, 1.075), (0.262, 0.395, 0.105), 0.098)
    h = join(h, jaw, 0.022)
    cheek = ball(q, (0.25, -0.02, 1.17), (0.135, 0.19, 0.13))
    return join(h, cheek, 0.11)


def torso(q):
    t = ball(q, (0, 0.02, 0.83), (0.325, 0.225, 0.27))                                     # chest
    t = join(t, tube(q, (0, 0.0, 0.635), (0, 0.01, 0.74), 0.245, 0.245), 0.12)              # waist
    t = join(t, ball(q, (0, -0.05, 0.615), (0.262, 0.232, 0.175)), 0.09)                    # belly
    t = join(t, ball(q, (0.275, 0.02, 0.885), (0.155, 0.15, 0.135)), 0.09)                 # shoulders
    return join(t, tube(q, (0, 0.04, 0.88), (0, 0.01, 1.16), 0.25, 0.285), 0.12)           # a thick neck


def arm(q):
    a = tube(q, (0.28, 0.02, 0.885), (0.76, 0.015, 0.87), 0.132, 0.104)
    hand = ball(q, (0.875, 0.0, 0.865), (0.155, 0.128, 0.092))
    thumb = tube(q, (0.805, -0.075, 0.865), (0.865, -0.17, 0.86), 0.055, 0.046)
    return join(a, join(hand, thumb, 0.035), 0.045)


def shin(q):
    return tube(q, (0.163, 0.01, 0.50), (0.182, 0.02, 0.15), 0.145, 0.118)


def leg(q):
    l = shin(q)
    foot = ball(q, (0.192, -0.08, 0.08), (0.132, 0.22, 0.108))
    return join(l, foot, 0.06)


def whale(p):
    q = mirror(p)
    w = join(head(q), torso(q), 0.05)
    w = join(w, arm(q), 0.07)
    w = join(w, leg(q), 0.045)
    return np.maximum(w, -p[..., 2])                       # flat soles


# ---------- mouths: thin pieces laid on the face ----------

def mouth(half, out, up=0.075, back=-0.055, teeth=False):
    """A band along the mouth: half = half its height, out = how far it stands off the skin."""
    def fn(p):
        q = mirror(p)
        along = step(-0.42, back, q[..., 1])                        # 0 at the front, 1 at the corner
        middle = 1.15 + up * along ** 1.6
        h = half * (1 - 0.85 * step(back - 0.22, back, q[..., 1]))  # thinner towards the corner
        band = np.maximum(np.abs(q[..., 2] - middle) - h, q[..., 1] - back)
        skin = head(q) - out
        if teeth:                                                   # little gaps between the teeth
            run = np.where(q[..., 1] < -0.62, q[..., 0], 0.26 + (q[..., 1] + 0.62))
            skin = skin + 0.010 * np.exp(-((np.mod(run, 0.078) - 0.039) / 0.007) ** 2)
        return both(skin, band, 0.006)
    return fn


# ---------- clothes: the body's own shape, a little bigger ----------

def top(sleeve=0.74, hem=0.50, thick=0.024, neck=1.0, v=0.0):
    """A shirt, jumper or jacket. sleeve: where it ends along the arm. v: how deep the neckline dips."""
    def fn(p):
        q = mirror(p)
        b = np.maximum(join(join(torso(q), arm(q), 0.07), leg(q), 0.045), -1) - thick
        hole = ball(q, (0, -0.02, 1.23 + (neck - 1.0)), (0.315, 0.34, 0.27))
        if v:
            hole = join(hole, tube(q, (0, -0.30, 1.02), (0, -0.30, 1.02 - v), 0.13, 0.02), 0.03)
        region = np.maximum(hem - q[..., 2], q[..., 0] - sleeve)
        return cut(both(b, region, 0.02), hole, 0.02)
    return fn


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
    foot = ball(q, (0.194, -0.085, 0.085), (0.149, 0.238, 0.122))
    ankle = tube(q, (0.182, 0.02, 0.16), (0.182, 0.02, 0.06), 0.137, 0.132)
    return np.maximum(join(foot, ankle, 0.05), np.maximum(-q[..., 2], q[..., 2] - 0.150))


def soles(p):
    q = mirror(p)
    return both(ball(q, (0.194, -0.085, 0.06), (0.163, 0.254, 0.16)), np.abs(q[..., 2] - 0.022) - 0.024, 0.012)


def hood(p):
    """Bunched up behind the neck."""
    q = mirror(p)
    ring = np.sqrt((np.sqrt((q[..., 0] / 0.95) ** 2 + (q[..., 1] - 0.01) ** 2) - 0.31) ** 2 + ((q[..., 2] - 1.0 - 0.16 * (q[..., 1] - 0.01)) / 1.1) ** 2)
    ring = ring - (0.058 + 0.05 * step(-0.1, 0.3, q[..., 1]))
    bag = ball(q, (0, 0.335, 0.97), (0.22, 0.12, 0.165))
    return join(ring, bag, 0.09)


def collar(p):
    """A turned-down shirt collar, open at the front."""
    q = mirror(p)
    r = np.sqrt((q[..., 0] / 0.98) ** 2 + (q[..., 1] - 0.02) ** 2)
    c = np.sqrt((r - 0.315 - 0.06 * (1.05 - q[..., 2])) ** 2) - 0.020
    band = np.maximum(np.abs(q[..., 2] - 1.0 - 0.10 * (q[..., 1])) - 0.075, -(q[..., 1] + 0.20 + 0.55 * (0.16 - q[..., 0])))
    return both(c, band, 0.015)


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
    q = mirror(p)
    r = np.sqrt((q[..., 0] / 0.97) ** 2 + (q[..., 1] - 0.01) ** 2)
    return np.sqrt((r - 0.318) ** 2 + ((q[..., 2] - 1.0) / 1.5) ** 2) - 0.046


def cape(p):
    q = mirror(p)
    fall = np.clip(1.0 - q[..., 2], 0, 1)
    back = np.maximum(np.abs(q[..., 1] - 0.285 - 0.13 * fall + 0.35 * q[..., 0] ** 2) - 0.018, np.maximum(q[..., 0] - 0.31 - 0.12 * fall, np.maximum(0.16 - q[..., 2], q[..., 2] - 1.0)))
    wrap = both(join(torso(q), arm(q), 0.07) - 0.060, np.maximum(0.80 + 0.35 * np.clip(0.2 - q[..., 1], 0, 1) * (0.42 - q[..., 0]) - q[..., 2], q[..., 0] - 0.42), 0.02)
    return join(back, cut(wrap, ball(q, (0, -0.02, 1.23), (0.315, 0.34, 0.27)), 0.02), 0.05)


def pack(p):
    return box(mirror(p), (0, 0.345, 0.74), (0.20, 0.12, 0.215), 0.08)
