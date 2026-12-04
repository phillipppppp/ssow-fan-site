# ============================================================
#  eyewear.py - everything worn over the eyes, made after its NFT
#  art. The eyes are on the sides of the head, so a pair of
#  glasses is joined by a bar over the top of it.
#  In the art you see the whale's right side (-X): things worn on
#  one eye only go there.
# ============================================================

import math
import bpy
import numpy as np
from mathutils import Matrix, Vector
import body
import face
import items
import kit
from clay import ball, both, cut, join, mirror, tube
from items import H, around, bend, blob, facing, hidden, merge, on_skin, out_of, prim, rod, settle

RIGHT = -1
head = lambda p: body.head(mirror(p))
WIDE = ((-0.62, -1.10, 0.9), (0.62, 0.72, 2.2))


def lens_at(side, out=0.0, big=1.30):
    """the flat place in front of an eye, for things drawn on paper: x towards the front, y up, z out"""
    look = Vector((side * 0.955, -0.285, 0.085)).normalized()
    across = look.cross(Vector((0, 0, 1))).normalized() * side
    return Matrix.Translation(Vector((side * 0.440, -0.232, 1.425)) + look * out) @ Matrix((across * big, look.cross(across) * -side * big, look)).transposed().to_4x4()


def disc(pts, side, out, lift=0.012, rings=1):
    """a lens: its edge, and some points inside it"""
    m, c, n = lens_at(side, out), np.mean(pts, axis=0), len(pts)
    v, f = [(c[0], c[1], lift)], []
    for k in range(1, rings + 1):
        t = k / rings
        v += [(c[0] + (x - c[0]) * t, c[1] + (y - c[1]) * t, lift * (1 - t * t)) for x, y in pts]
    for i in range(n):
        j = (i + 1) % n
        f.append((0, i + 1, j + 1))
        for k in range(rings - 1):
            a = 1 + k * n
            f.append((a + i, a + n + i, a + n + j, a + j))
    if (sum(pts[i - 1][0] * pts[i][1] - pts[i][0] * pts[i - 1][1] for i in range(n)) < 0) != (m.determinant() < 0):
        f = [q[::-1] for q in f]
    o = kit.obj('lens', v, f)
    o.data.transform(m)
    return o


def rim(pts, side, out, r):
    m = lens_at(side, out)
    loop = [m @ Vector((x, y, 0)) for x, y in pts]
    return bend([tuple(p) for p in loop + loop[:3]], r, r, 6, 2)


def joined(top, r=0.014, back=(-0.130, 0.0), out=0.0, up=0.018):
    """the bar over the head from lens to lens, and the arms that go back. top: where the bar starts on a lens"""
    parts, over = [], []
    for s in (1, -1):
        m = lens_at(s, out)
        a, b = m @ Vector((*top, 0)), m @ Vector((*back, 0))
        over.append([a, on_skin((s * 0.325, a.y - 0.01, 1.72), up + 0.012), on_skin((s * 0.17, a.y - 0.02, 1.812), up)])
        parts.append(bend([tuple(b), (s * 0.470, b.y + 0.06, b.z + 0.005), (s * 0.410, b.y + 0.16, b.z), (s * 0.355, b.y + 0.18, b.z - 0.03)], r, r, 6, 3))
    mid = on_skin((0, over[0][0].y - 0.05, 1.822), up)
    parts.append(bend([tuple(p) for p in over[0] + [mid] + over[1][::-1]], r * 1.15, r * 1.15, 6, 4))
    return parts


def pair(pts, out=0.0, r=0.017, rings=1, **bar):
    frame, lens = joined(out=out, **bar), []
    for s in (1, -1):
        frame.append(rim(pts, s, out, r))
        lens.append(disc(pts, s, out, rings=rings))
    return merge(frame, 60), merge(lens, 80)


def round_one(r, n=18):
    return [(r * math.cos(k / n * math.tau), r * math.sin(k / n * math.tau)) for k in range(n)]


def glint(side, out, stripes, tall=0.085):
    """slanted reflections on a lens"""
    return merge([disc([(x - w - 0.035, -tall), (x + w - 0.035, -tall), (x + w + 0.035, tall), (x - w + 0.035, tall)], side, out, 0.0) for x, w in stripes], 80)


def glasses():
    d = [(-0.138, 0.070), (-0.135, 0.010), (-0.115, -0.060), (-0.060, -0.112), (0.010, -0.120), (0.078, -0.095), (0.122, -0.035), (0.138, 0.035), (0.140, 0.085), (0.07, 0.082), (0, 0.078), (-0.07, 0.074)]
    frame, lens = pair(d, r=0.018, top=(0.115, 0.085), back=(-0.135, 0.045))
    return [('rubber', frame), ('pane', lens), ('shine2', merge([glint(s, 0.018, [(0.035, 0.013), (0.072, 0.007)], 0.060) for s in (1, -1)], 80))]


def heart_eyes():
    heart = [(0.0, -0.165), (-0.065, -0.100), (-0.130, -0.025), (-0.146, 0.045), (-0.118, 0.105), (-0.062, 0.118), (-0.018, 0.090), (0, 0.052), (0.018, 0.090), (0.062, 0.118), (0.118, 0.105), (0.146, 0.045), (0.130, -0.025), (0.065, -0.100)]
    frame, lens = pair(heart, r=0.021, top=(0.120, 0.100), back=(-0.145, 0.030))
    return [('heartframe', frame), ('heartlens', lens), ('shine2', merge([glint(s, 0.020, [(-0.055, 0.010), (-0.025, 0.006)], 0.055) for s in (1, -1)], 80))]


def colored_lenses():
    frame, lens = pair(round_one(0.140), r=0.021, rings=3, top=(0.100, 0.098), back=(-0.138, 0.015))
    return [('navyframe', frame), ('galaxy', lens), ('shine2', merge([glint(s, 0.020, [(0.045, 0.010)], 0.070) for s in (1, -1)], 80))]


def circle_shades():
    frame, lens = pair(round_one(0.140), r=0.021, top=(0.100, 0.098), back=(-0.138, 0.015))
    return [('navyframe', frame), ('shade', lens), ('shine3', merge([glint(s, 0.020, [(0.020, 0.022), (0.068, 0.009)], 0.075) for s in (1, -1)], 80))]


def pimp_glasses():
    d = [(-0.145, 0.095), (-0.145, 0.0), (-0.120, -0.080), (-0.060, -0.125), (0.020, -0.130), (0.090, -0.100), (0.135, -0.030), (0.150, 0.060), (0.135, 0.118), (0.05, 0.116), (-0.05, 0.106)]
    frame, lens = pair(d, r=0.020, rings=2, top=(0.130, 0.110), back=(-0.145, 0.060))
    return [('gilt', frame), ('pinklens', lens), ('shine2', merge([glint(s, 0.020, [(0.070, 0.009)], 0.055) for s in (1, -1)], 80))]


def glasses_3d():
    """white card, one blue window and one red one"""
    card, windows = [], []
    plate = [(-0.210, 0.085), (-0.165, -0.100), (-0.140, -0.125), (0.130, -0.095), (0.215, 0.085), (0.205, 0.150), (-0.10, 0.118)]
    for s in (1, -1):
        for out in (0.007, -0.007):
            card.append(disc(plate, s, out, 0.0))
        card[-1].data.flip_normals()
        edge = rim(plate, s, 0.0, 0.0085)
        card.append(edge)
        windows.append(disc([(-0.110, 0.085), (-0.085, -0.078), (0.105, -0.055), (0.095, 0.108)], s, 0.0125, 0.0))
    for s in (1, -1):                                                                     # the arms, and the strip over the top
        m = lens_at(s)
        a, b = m @ Vector((-0.200, 0.055, 0)), m @ Vector((-0.165, -0.080, 0))
        back = [Vector((s * 0.415, 0.15, a.z - 0.005)), Vector((s * 0.415, 0.15, a.z - 0.085))]
        for off in (0.006, -0.006):
            q = [a, back[0], back[1], b]
            card.append(kit.obj('arm', [p + Vector((s * off, 0, 0)) for p in q], [(0, 1, 2, 3) if (off > 0) == (s > 0) else (3, 2, 1, 0)]))
    strip = lambda p: both(body.head(mirror(p)) - 0.020, np.maximum(np.abs(p[..., 1] + 0.390) - 0.070, 1.555 - p[..., 2]), 0.006)
    card.append(kit.skin('s', strip, *H, 0.016, 260, hidden))
    return [('card', merge(card, 40)), ('redray', windows[0]), ('blueray', windows[1])]


def turtle_glasses():
    """two big, sharp black triangles with a sparkle"""
    tri, black, grey, star = [(-0.285, 0.152), (0.315, 0.152), (0.010, -0.280)], joined((0.170, 0.142), 0.020, (-0.180, 0.100)), [], []
    for s in (1, -1):
        for out in (0.010, -0.010):
            black.append(disc(tri, s, out, 0.0))
        black[-1].data.flip_normals()
        black.append(rim(tri, s, 0.0, 0.011))
        for q in ([(-0.095, 0.140), (0.015, 0.140), (0.065, -0.150), (0.010, -0.225), (-0.035, -0.160)], [(0.060, 0.140), (0.085, 0.140), (0.118, -0.040), (0.100, -0.080)]):
            grey.append(disc(q, s, 0.0135, 0.0))
        at = (-0.085, 0.090)
        star.append(disc([(at[0] + math.cos(k * math.pi / 8) * r, at[1] + math.sin(k * math.pi / 8) * r) for k, r in enumerate([0.085, 0.016, 0.040, 0.016] * 4)], s, 0.0165, 0.0))
    return [('gloss', merge(black, 40)), ('greyshine', merge(grey, 60)), ('shine', merge(star, 60))]


def groucho():
    frame, lens = pair(round_one(0.142), r=0.026, top=(0.095, 0.110), back=(-0.140, 0.020))
    nose = lambda p: join(join(ball(mirror(p), (0.0, -0.880, 1.405), (0.165, 0.140, 0.130)), ball(mirror(p), (0.135, -0.820, 1.365), (0.092, 0.090, 0.078)), 0.04), tube(p, (0, -0.765, 1.66), (0, -0.830, 1.44), 0.075, 0.120), 0.06)
    tash = lambda p: both(join(tube(mirror(p), (0.04, -0.825, 1.255), (0.200, -0.795, 1.225), 0.068, 0.066), tube(mirror(p), (0.200, -0.795, 1.225), (0.300, -0.725, 1.150), 0.058, 0.026), 0.03) + 0.006 * np.sin(p[..., 0] * 70), -0.60 + p[..., 1], 0.01)
    brows = []
    for s in (1, -1):
        m = lens_at(s, 0.010)
        for k in range(6):
            a = m @ Vector((-0.125 + k * 0.045, 0.130 + 0.006 * math.sin(k * 2.1), 0.0))
            brows.append(rod(a, a + Vector((0, (k - 2.5) * -0.010, 0.085 + 0.018 * math.sin(k * 2.7))), 0.040, 0.004, 6))
    return [('jet', merge([frame, kit.skin('t', tash, *WIDE, 0.014, 520)] + brows, 60)), ('pane', lens), ('flesh', kit.skin('n', nose, *WIDE, 0.018, 620))]


def ski_mask():
    lean = lambda y, z: y + 0.10 * (z - 1.42)
    def edge(p):
        d, x, y, z = around(p)
        bridge = 0.055 * body.step(0.22, 0.0, x)                                          # cut out over the nose
        top = 0.085 * body.step(1.52, 1.80, z)                                            # narrower over the head: that's where a hat starts
        return both(np.abs(lean(y, z) + 0.225 + top - bridge * 0.5) - 0.205 + top + bridge * 0.5, 1.275 + 0.16 * np.clip(-y - 0.20, 0, 1) - z, 0.05)
    lens = lambda p: both(around(p)[0] - 0.070, edge(p) + 0.012, 0.018)
    frame = lambda p: both(np.maximum(around(p)[0] - 0.084, 0.004 - around(p)[0]), np.abs(edge(p) - 0.010) - 0.026, 0.010)
    def shine(p):
        d, x, y, z = around(p)
        k = y - 0.40 * (z - 1.5)
        return both(d - 0.0755, np.maximum(np.minimum(np.abs(k + 0.145) - 0.030, np.abs(k + 0.335) - 0.016), edge(p) + 0.030), 0.004)
    strap = lambda p: both(around(p)[0] - 0.018, np.maximum(np.abs(p[..., 2] - 1.40) - 0.058, -0.06 - p[..., 1]), 0.008)
    return [('amber', kit.skin('l', lens, *H, 0.0165, 900, hidden)), ('rubber', merge([kit.skin('f', frame, *H, 0.0125, 1000, hidden), kit.skin('s', strap, *H, 0.018, 260, hidden)], 60)), ('paleshine', kit.skin('g', shine, *H, 0.0095, 320, hidden))]


def eyepatch():
    s = RIGHT
    at, look, across, up = face.gaze(s)
    def patch(p):
        q = p - np.array(at)
        u, v = q @ np.array(across), q @ np.array(up)                                     # narrow at the back, wide at the front
        shape = both(np.maximum(u - 0.175, -0.215 - u), np.abs(v - 0.10 * (u + 0.05)) - 0.118 - 0.52 * u, 0.07)
        return both(join(head(p), face.eyeball(p), 0.06) - 0.024, np.maximum(shape, -(q @ np.array(look)) - 0.03), 0.018)
    ring = []
    for t in np.linspace(0, math.tau, 33)[:-1]:                                           # up over the head, and down behind
        p = Vector((0, -0.10, 1.40)) + Vector((-math.cos(t) * 0.40, 0, 0)) + Vector((0, -0.42, 0.50)) * math.sin(t) * 0.62
        ring.append(on_skin((p.x, p.y, p.z - 0.10 * math.cos(t) * -1 * s), 0.009))
    return [('patch', merge([kit.skin('p', patch, *H, 0.0125, 420, hidden), bend([tuple(p) for p in ring + ring[:3]], 0.0105, 0.0105, 4, 2)], 60))]


def battle_scar():
    s = RIGHT
    at, look, across, up = face.gaze(s)
    place = lambda u, v, off=0.011: on_skin(at + look * 0.05 + across * u + up * v, off)
    cut_, stitches = [], []
    for a, b, lean in ((0.128, 0.300, 0.14), (-0.125, -0.222, -0.04)):
        line = [(lean * (v - a), v) for v in np.linspace(a, b, 6)]
        cut_.append(bend([tuple(place(u, v)) for u, v in line], [0.004, 0.014, 0.017, 0.016, 0.012, 0.003], None, 4, 2))
        for u, v in line[1:5]:
            stitches.append(bend([tuple(place(u + d, v + d * 0.25, 0.022 - abs(d) * 0.22)) for d in (-0.040, 0, 0.040)], 0.0062, 0.0062, 3, 1))
    return [('scar', merge(cut_, 60)), ('stitch', merge(stitches, 60))]


def monocle():
    """a golden kraken holding a lens, on a chain"""
    s, out = RIGHT, 0.0
    m = lens_at(s, out)
    oval = [(0.118 * math.cos(t), 0.142 * math.sin(t)) for t in np.linspace(0, math.tau, 17)[:-1]]
    g = [rim(oval, s, out, 0.020)]
    for k, (x, y) in enumerate(oval):                                                     # twisted like a rope
        g.append(blob(m @ Vector((x * 1.05, y * 1.05, 0.004)), 0.0245 if k % 2 else 0.018, 6))
    top = m @ Vector((0.035, 0.200, 0.012))
    g.append(blob(top, 0.060, 12))
    for d in (-0.085, 0.020, 0.095):
        g.append(bend([tuple(m @ Vector(v)) for v in ((0.035, 0.170, 0.01), (0.035 + d * 0.7, 0.175, 0.012), (0.035 + d, 0.140, 0.010))], 0.022, 0.010, 6, 2))
    chain = [m @ Vector((-0.122 - 0.014 * math.sin(k * 0.6), -0.030 - k * 0.030, -0.010 - k * 0.004)) for k in range(6)]
    g += [blob(p, 0.0135, 6) for p in chain]
    eyes = [blob(m @ Vector((0.035 + d, 0.205, 0.064)), 0.013, 6) for d in (-0.022, 0.022)]
    return [('leafgold', merge(g, 60)), ('pane', disc(oval, s, out)), ('shine2', glint(s, out + 0.018, [(-0.015, 0.012), (0.032, 0.007)], 0.080)), ('ink', merge(eyes, 60))]


def cyborg():
    """a red lens in a steel socket"""
    s = RIGHT
    at, look, across, up = face.gaze(s)
    def plate(p):
        q = p - np.array(at)
        u, v = q @ np.array(across), q @ np.array(up)
        shape = both(np.abs(u) * 0.72 - v * 0.70 - 0.150, np.maximum(v - 0.035, np.abs(u) - 0.185), 0.03)          # a pointed collar under the eye
        return both(head(p) - 0.030, np.maximum(shape, -(q @ np.array(look)) - 0.17), 0.012)
    hood = face.eye_part(1.40, 0.36, 0.90, 0.050, 0.06, seg=18, sides=(s,))
    bolts = [blob(on_skin(at + across * u + up * v, 0.030), 0.0145, 6) for u, v in ((-0.145, 0.0), (0.145, 0.0), (-0.085, -0.088), (0.085, -0.088))]
    lens = face.eye_part(1.24, 0.40, 0.90, seg=18, sides=(s,))
    spark = blob(Vector(face.on_eye(s, [(0.045, -0.005)], 0.0, 1.24, 0.40, 0.90)[0]), (0.020, 0.020, 0.040), 8)
    return [('socket', merge([kit.skin('p', plate, *H, 0.012, 420, hidden), hood] + bolts, 60)), ('redlens', lens), ('halo2', merge([spark], 60))]


def beam(way, long):
    core, mid, glow = [], [], []
    for s in (1, -1):
        at, look, across, up = face.gaze(s)
        a = at + look * 0.086 + across * 0.030
        d = Vector((s * way[0], way[1], way[2])).normalized()
        for to, r, start in ((core, 0.023, 0.0), (mid, 0.039, 0.012), (glow, 0.060, 0.012)):
            if to is core:
                core.append(blob(a + d * 0.015, 0.038, 10))                                   # the flash at the eye
            to.append(bend([tuple(a + d * k) for k in (start, 0.09, 0.24, long * 0.6, long - start)], [0.012, 0.021, r, r, r * 0.6], None, 8, 1))
    for o in mid + glow:                                                                 # inside out: a band of light round the beam, never in front of it
        o.data.flip_normals()
    return merge(core, 60), merge(mid, 60), merge(glow, 60)


def laser():
    core, mid, glow = beam((0.10, -1, -0.005), 1.30)
    return [('beam', core), ('beamred', mid), ('glowred', glow)]


def green_lasers():
    core, mid, glow = beam((0.22, -0.80, 0.62), 1.30)
    return [('beam', core), ('beamgreen', mid), ('glowgreen', glow)]


items.ALL.update({'glasses': glasses, 'heart_eyes': heart_eyes, 'colored_lenses': colored_lenses, 'circle_shades': circle_shades, 'pimp_glasses': pimp_glasses, 'glasses_3d': glasses_3d, 'groucho': groucho,
                  'ski_mask': ski_mask, 'eyepatch': eyepatch, 'battle_scar': battle_scar, 'monocle': monocle, 'cyborg': cyborg, 'laser': laser, 'green_lasers': green_lasers, 'turtle_glasses': turtle_glasses})
items.NEAT |= {'glasses', 'heart_eyes', 'colored_lenses', 'circle_shades', 'pimp_glasses', 'glasses_3d', 'groucho', 'ski_mask', 'eyepatch', 'battle_scar', 'monocle', 'cyborg', 'laser', 'green_lasers', 'turtle_glasses'}
