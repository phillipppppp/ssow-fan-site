# ============================================================
#  collar.py - a shirt collar: a strip laid round the neck, over
#  the clothes, turned down and cut to a point on each side of
#  the opening in front.
# ============================================================

import numpy as np
import body
import kit
from clay import join


def lie(turn, down, up):
    """Points round the neck: turn = angle from the front, down = how far from the neck, up = how high above the skin."""
    s, c = np.sin(turn), np.cos(turn)
    at = lambda r, z: np.stack([r * s, 0.03 - r * c, z], axis=-1)

    def miss(r, z):
        q = body.mirror(at(r, z))
        skin = join(join(body.torso(q), body.arm(q), 0.07), body.leg(q), 0.045)
        return skin - up, body.neck_hole(q) - down

    r, z = np.full(turn.shape, 0.27), np.full(turn.shape, 0.99)
    e = 0.002
    for _ in range(30):                                  # where both are right
        a, b = miss(r, z)
        ar, br = miss(r + e, z)
        az, bz = miss(r, z + e)
        ar, br, az, bz = (ar - a) / e, (br - b) / e, (az - a) / e, (bz - b) / e
        k = ar * bz - az * br
        k = np.where(np.abs(k) < 0.08, np.where(k < 0, -0.08, 0.08), k)
        r = r - 0.6 * np.clip((a * bz - az * b) / k, -0.04, 0.04)
        z = z - 0.6 * np.clip((ar * b - a * br) / k, -0.04, 0.04)
    return at(r, z)


def rim(turn, room, z):
    """Round the back of the neck, just clear of it."""
    r0, r1 = np.full(turn.shape, 0.15), np.full(turn.shape, 0.55)
    for _ in range(24):
        r = (r0 + r1) / 2
        out = body.whale(np.stack([r * np.sin(turn), 0.03 - r * np.cos(turn), z], axis=-1)) > room
        r1, r0 = np.where(out, r, r1), np.where(out, r0, r)
    return np.stack([r1 * np.sin(turn), 0.03 - r1 * np.cos(turn), z], axis=-1)


def collar(wide=0.125, tip=0.215, gap=0.12, slant=0.42, around=22):
    #        how far across it, how high above the skin
    rows = [(0.02, 0.046), (0.10, 0.056), (0.50, 0.070), (0.93, 0.066), (1.0, 0.052), (0.96, 0.034)]
    u = np.linspace(0, 1, around + 1)
    u = u + 0.06 * np.sin(u * 2 * np.pi) * -1                                             # closer together at the points
    pts = []
    for d, up in rows:
        first = gap + slant * max(d, 0)
        turn = first + (2 * np.pi - 2 * first) * np.clip(u, 0, 1)
        front = np.clip(np.cos(turn), 0, 1) ** 3
        flap = lie(turn, d * (wide + (tip - wide) * front), np.full(turn.shape, up))
        if d < 0.2:                                                                       # it stands up a little behind
            back = body.step(-0.45, 0.55, -np.cos(turn))[:, None]
            flap = flap * (1 - back) + rim(turn, -0.012 if d < 0.05 else 0.020, 1.030 + 0.035 * back[:, 0] - (0.02 if d < 0.05 else 0)) * back
        pts.append(flap)
    n, m = len(rows), around + 1
    faces = [(i * m + k, i * m + k + 1, (i + 1) * m + k + 1, (i + 1) * m + k) for i in range(n - 1) for k in range(around)]
    flat = np.concatenate(pts)
    for k, turned in ((0, False), (around, True)):                                        # close the ends
        under = []
        for i in range(n - 2):
            p = flat[i * m + k]
            under.append(len(flat))
            flat = np.concatenate([flat, [p - 0.030 * out(p)]])
        for i in range(n - 3):
            f = (i * m + k, (i + 1) * m + k, under[i + 1], under[i])
            faces.append(f[::-1] if turned else f)
    return kit.obj('collar', flat, [f[::-1] for f in faces])


def out(p):
    g = kit.slope(p[None], body.whale)[0]
    return g / max(np.linalg.norm(g), 1e-6)


def cape(wide=11, tall=7):
    """the part of a cape that hangs down the back, in soft folds"""
    pts, faces, n = [], [], wide * 2
    for z in np.linspace(0.87, 0.16, tall):
        fall = 1 - z
        x = np.linspace(-1, 1, wide) * (0.30 + 0.12 * fall)
        y = 0.210 + 0.22 * fall - 0.75 * x ** 2 + 0.022 * min(max((0.82 - z) / 0.14, 0), 1) + 0.020 * fall * np.cos(x * 24)
        pts += [(a, b + 0.015, z) for a, b in zip(x, y)] + [(a, b - 0.015, z) for a, b in zip(x[::-1], y[::-1])]
    for r in range(tall - 1):
        faces += [(r * n + k, r * n + (k + 1) % n, (r + 1) * n + (k + 1) % n, (r + 1) * n + k) for k in range(n)]
    for k in range(wide - 1):                                                             # its top and bottom edges
        a, b = (tall - 1) * n + k, (tall - 1) * n + n - 1 - k
        faces += [(k + 1, k, n - 1 - k, n - 2 - k), (a, a + 1, b - 1, b)]
    return kit.obj('cape', pts, faces)
