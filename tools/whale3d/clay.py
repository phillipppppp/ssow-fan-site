# ============================================================
#  clay.py - smooth modelling from simple volumes.
#
#  Every shape is a function that says how far a point is from its
#  surface (negative = inside). Blending those numbers melts shapes
#  together like clay, and mesh() wraps the result in one skin.
#
#  Units: the whale is about 1.8 tall. Z is up, it looks towards -Y.
# ============================================================

import numpy as np


# ---------- shapes: p is (..., 3) points, the answer is a distance ----------

def ball(p, c, r):
    """An ellipsoid; r is one number or three."""
    r = np.broadcast_to(np.asarray(r, float), 3)
    q = p - np.asarray(c, float)
    k0 = np.linalg.norm(q / r, axis=-1)
    k1 = np.linalg.norm(q / (r * r), axis=-1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-9)


def tube(p, a, b, ra, rb=None):
    """A round-ended tube from a to b that can taper."""
    rb = ra if rb is None else rb
    a, b = np.asarray(a, float), np.asarray(b, float)
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(p - (a + t[..., None] * ab), axis=-1) - (ra + (rb - ra) * t)


def box(p, c, half, soft):
    """A box with soft corners."""
    q = np.abs(p - np.asarray(c, float)) - (np.asarray(half, float) - soft)
    return np.linalg.norm(np.maximum(q, 0), axis=-1) + np.minimum(q.max(axis=-1), 0) - soft


class Drawn:
    """A flat shape drawn as points, its corners rounded off. drawn(a, b): how far (a, b) is from its edge."""

    def __init__(self, pts, times=3, cell=0.004, room=0.45):
        v = np.array(pts, float)
        for _ in range(times):
            w = np.roll(v, -1, axis=0)
            v = np.stack([v * 0.75 + w * 0.25, v * 0.25 + w * 0.75], axis=1).reshape(-1, 2)
        self.lo, self.cell = v.min(axis=0) - room, cell                       # worked out once on a grid, then looked up
        n = ((v.max(axis=0) + room - self.lo) / cell).astype(int) + 2
        a, b = np.meshgrid(self.lo[0] + np.arange(n[0]) * cell, self.lo[1] + np.arange(n[1]) * cell, indexing='ij')
        far, inside = np.full(a.shape, 1e9), np.zeros(a.shape, bool)
        for (x0, y0), (x1, y1) in zip(v, np.roll(v, -1, axis=0)):
            dx, dy = x1 - x0, y1 - y0
            t = np.clip(((a - x0) * dx + (b - y0) * dy) / (dx * dx + dy * dy), 0, 1)
            far = np.minimum(far, (a - x0 - dx * t) ** 2 + (b - y0 - dy * t) ** 2)
            if dy:
                inside ^= ((b < y0) != (b < y1)) & (a < x0 + dx * (b - y0) / dy)
        self.grid = np.where(inside, -1, 1) * np.sqrt(far)

    def __call__(self, a, b):
        u, v = (a - self.lo[0]) / self.cell, (b - self.lo[1]) / self.cell
        i = np.clip(u.astype(int), 0, self.grid.shape[0] - 2)
        j = np.clip(v.astype(int), 0, self.grid.shape[1] - 2)
        s, t, g = np.clip(u - i, 0, 1), np.clip(v - j, 0, 1), self.grid
        near = (g[i, j] * (1 - t) + g[i, j + 1] * t) * (1 - s) + (g[i + 1, j] * (1 - t) + g[i + 1, j + 1] * t) * s
        off = np.hypot(np.maximum(np.maximum(-u, u - self.grid.shape[0] + 1), 0), np.maximum(np.maximum(-v, v - self.grid.shape[1] + 1), 0))
        return near + off * self.cell * 0.8                                   # far outside: only roughly


# ---------- putting them together: k is how much they melt ----------

def join(a, b, k=0.0):
    if np.ndim(k) == 0 and k <= 0:
        return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def cut(a, b, k=0.0):
    """a with b taken away"""
    return -join(-a, b, k)


def both(a, b, k=0.0):
    return -join(-a, -b, k)


def tilt(p, c, degrees):
    """Points turned about the X axis through c (so a shape can lean forwards)."""
    t = np.radians(degrees)
    q = p - np.asarray(c, float)
    out = q.copy()
    out[..., 1] = np.cos(t) * q[..., 1] - np.sin(t) * q[..., 2]
    out[..., 2] = np.sin(t) * q[..., 1] + np.cos(t) * q[..., 2]
    return out + np.asarray(c, float)


def mirror(p):
    """Both sides at once: build the +X half only."""
    q = p.copy()
    q[..., 0] = np.abs(q[..., 0])
    return q


# ---------- the skin ----------

def mesh(fn, lo, hi, step):
    """Wrap a shape in quads. Returns (points, quads)."""
    axes = [np.arange(l, h + step, step) for l, h in zip(lo, hi)]
    grid = np.stack(np.meshgrid(*axes, indexing='ij'), axis=-1)
    v = np.empty(grid.shape[:3])
    for i in range(0, grid.shape[0], 24):              # in slices, to keep memory small
        v[i:i + 24] = fn(grid[i:i + 24])
    inside = v < 0
    n = np.array(v.shape)
    # one point per cell that the surface passes through
    corners = [(a, b, c) for a in (0, 1) for b in (0, 1) for c in (0, 1)]
    cell = np.zeros(n - 1, int)
    for a, b, c in corners:
        cell += inside[a:n[0] - 1 + a, b:n[1] - 1 + b, c:n[2] - 1 + c]
    active = np.argwhere((cell > 0) & (cell < 8))
    index = -np.ones(n - 1, int)
    index[tuple(active.T)] = np.arange(len(active))
    total, count = np.zeros((len(active), 3)), np.zeros(len(active))
    for i, e0 in enumerate(corners):
        for e1 in corners[i + 1:]:
            if sum(abs(x - y) for x, y in zip(e0, e1)) != 1:
                continue
            p0, p1 = active + e0, active + e1
            v0, v1 = v[tuple(p0.T)], v[tuple(p1.T)]
            hit = (v0 < 0) != (v1 < 0)
            t = np.where(hit, v0 / np.where(v0 == v1, 1, v0 - v1), 0)
            total += np.where(hit[:, None], p0 + t[:, None] * (np.array(e1) - e0), 0)
            count += hit
    pts = total / count[:, None] * step + np.array([a[0] for a in axes])
    # one quad per grid edge that the surface crosses
    quads = []
    for d in range(3):
        u, w = (d + 1) % 3, (d + 2) % 3
        s0, s1 = [slice(None)] * 3, [slice(None)] * 3
        s0[d], s1[d] = slice(0, -1), slice(1, None)
        e = np.argwhere(inside[tuple(s0)] != inside[tuple(s1)])
        e = e[(e[:, u] > 0) & (e[:, w] > 0) & (e[:, u] < n[u] - 1) & (e[:, w] < n[w] - 1)]
        du, dw = np.eye(3, dtype=int)[u], np.eye(3, dtype=int)[w]
        q = np.stack([index[tuple((e - a).T)] for a in (du + dw, dw, 0 * du, du)], axis=1)
        out = inside[tuple(e.T)]
        quads.append(np.where(out[:, None], q, q[:, ::-1]))
    return pts, np.concatenate(quads)
