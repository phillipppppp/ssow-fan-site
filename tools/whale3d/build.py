# ============================================================
#  build.py - makes the whale and everything it can wear, and
#  saves one game file with one skeleton for all 10,000 whales.
#      blender -b -P tools/whale3d/build.py -- out/whale.glb [detail]
#  detail: 1 for normal, 0.4 for the Low graphics setting.
#
#  Every piece is called  set__material , e.g. long__cloth. The
#  game picks the sets a whale needs, and paints the materials.
# ============================================================

import bpy
import math
import os
import sys
import time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import body
import collar
import eyewear
import face
import fins
import hats
import items
import kit
import mouths
import moves
import rig

args = sys.argv[sys.argv.index('--') + 1:]
out = os.path.abspath(args[0])
kit.DETAIL = float(args[1]) if len(args) > 1 else 1.0
t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
arm = rig.skeleton()
H = ((-0.5, -0.94, 0.86), (0.5, 0.5, 1.9))               # just the head
T = ((-1.0, -0.5, -0.03), (1.0, 0.70, 1.3))              # just the clothes
inside = lambda p: body.whale(p) < -0.012                # buried in the body: never seen
buried = lambda p: body.head(body.mirror(p)) < -0.012    # the same, for things on the head
made = []


def piece(group, material, o, kind='body', shape=body.whale, cloth=None, zap=None, fn=None, under=None):
    o.name = o.data.name = group + '__' + material
    o.data.materials.clear()
    o.data.materials.append(bpy.data.materials.get(material) or kit.colour(material, (0.8, 0.8, 0.8)))
    kit.finish(o, shape, cloth, zap, under, fn)
    rig.attach(o, arm, kind, fn)
    made.append((group, material, kit.triangles(o)))


# clothes that hide the skin under them. The game (UNDER in whale3d.js) counts on this order.
TOPS = {'long': body.top(sleeve=0.755, thick=0.038, hem=0.44), 'short': body.top(sleeve=0.545, thick=0.038, hem=0.44), 'tank': body.tank}
LEGS = {'trousers': body.bottoms(end=0.145, thick=0.021, wide=0.016), 'shorts': body.bottoms(end=0.285, thick=0.020, wide=0.016)}
UNDER = list(TOPS.values()) + list(LEGS.values()) + [body.shoes]

# the whale itself
edge, core, near = face.bolts()
piece('body', 'skin', kit.skin('b', body.whale, body.LO, body.HI, 0.013, 4700, bends='body'), zap=near, fn=body.whale, under=UNDER)
piece('bolts', 'spark', edge, shape=None, under=UNDER)
piece('bolts', 'bolt', core, shape=None, under=UNDER)

# the face
piece('mouth_line', 'line', face.mouth_line(), 'head', None)
piece('blowhole', 'ink', face.blowhole(), 'head', None)
piece('stubble', 'stubble', face.stubble(), 'head', None)
piece('eyes', 'eye', face.eye_part(1, 0, 0.8), 'head', None)
piece('eyes', 'line', face.eye_rims(), 'head', None)
piece('pupil', 'pupil', face.eye_part(0.52, 0.62, 0.5, seg=12), 'head', None)
piece('pupil_front', 'pupil', face.eye_part(0.46, 0.66, 0.5, seg=12, turn=0.52), 'head', None)
piece('spiral', 'spiral', face.spiral(), 'head', None)
#                          upper lid: how open, slant;   lower lid: how open, slant
for name, lid, tip, low, dip in (('half', 0.012, 0, None, 0), ('haughty', 0.016, 0.36, -0.052, 0.12), ('skeptical', 0.014, 0.10, -0.034, 0.10), ('angry', 0.026, -0.46, None, 0),
                                 ('sleepy', -0.016, 0.04, -0.066, 0), ('sad', 0.026, 0.40, None, 0), ('wide', 0.058, 0, None, 0), ('shut', -0.14, 0, None, 0)):
    piece('lid_' + name, 'skin', face.eye_part(1.1, 0.04, 0.86, lid, tip), 'head', None)
    if low is not None:
        piece('lid_' + name, 'skin', face.eye_part(1.1, 0.04, 0.86, tip=-dip, low=low), 'head', None)
piece('lash_closed', 'ink', face.lash(False), 'head', None)
piece('lash_shy', 'ink', face.lash(True), 'head', None)


# clothes. With fewer triangles they're a little roomier, so that nothing pokes through
def cloth(group, material, shape, step, target, kind='cloth', wrap=None, hide=True, edges=None):
    fn = shape if kit.DETAIL == 1 else lambda p: shape(p) - {'short': 0.0075}.get(group, 0.011)
    if kit.DETAIL < 1:
        target *= {'tank': 1.6, 'cape': 2.6}.get(group, 1)
    piece(group, material, kit.skin('c', fn, *T, step, target, inside if hide else None, kind if kind in ('cloth', 'skirt') else None, edges), kind, cloth=wrap, fn=fn)


for name, fn in TOPS.items():
    cloth(name, 'cloth', fn, 0.0125 if name == 'tank' else 0.015, {'long': 1300, 'short': 1100, 'tank': 1150}[name], wrap='top', hide=name == 'tank', edges=body.tank_edge if name == 'tank' else None)
for name, fn in LEGS.items():
    cloth(name, 'cloth', fn, 0.015, {'trousers': 800, 'shorts': 640}[name], wrap='legs', hide=False)
cloth('skirt', 'cloth', body.skirt(), 0.02, 700, 'skirt', 'legs')
cloth('mini', 'cloth', body.skirt(end=0.365, flare=0.03), 0.02, 560, 'skirt', 'legs')
cloth('hood', 'cloth', body.hood, 0.017, 420, 'chest', 'neck', hide=False)
piece('collar', 'cloth', collar.collar(), 'chest', None, cloth='neck')
cloth('shawl', 'cloth', body.shawl, 0.014, 460, 'chest', 'neck')
cloth('rollneck', 'cloth', body.rollneck, 0.016, 360, 'chest', 'ring')
cloth('cowl', 'cloth', body.cowl, 0.016, 420, 'chest', 'ring')
cloth('scarf', 'scarf', body.scarf, 0.016, 620, 'chest')
piece('cape', 'trim', collar.cape(), 'skirt')
cloth('cape', 'trim', body.mantle, 0.0150, 900, edges=body.mantle_edge)
cloth('pack', 'trim', body.pack, 0.022, 300)
cloth('shoes', 'shoe', body.shoes, 0.015, 440, 'shoe')
cloth('shoes', 'sole', body.soles, 0.012, 200, 'shoe', hide=False)

cords = []
for s in (1, -1):
    cords.append(items.bend([(s * 0.085, -0.268, 0.975), (s * 0.095, -0.288, 0.90), (s * 0.085, -0.296, 0.82), (s * 0.092, -0.292, 0.76)], 0.0115, 0.0115, 4, 2))
    cords.append(items.blob((s * 0.092, -0.293, 0.745), (0.020, 0.020, 0.027), 6))
piece('cords', 'gold', items.merge(cords, 60), 'cloth', None)
bow = [items.blob((0, -0.345, 0.965), (0.042, 0.036, 0.042), 10)] + [items.rod((0, -0.345, 0.965), (s * 0.19, -0.335, 0.975), 0.026, 0.095, 10) for s in (1, -1)]
piece('bow', 'trim', items.merge(bow, 50), 'cloth', None)
beads = []
for k in range(20):
    a = k / 20 * 6.2832
    at, up = kit.onto([(0.235 * math.sin(a), 0.03 - 0.30 * math.cos(a), 0.995 - 0.055 * math.cos(a))], TOPS['long'])
    beads.append(items.blob(at[0] + up[0] * 0.018, 0.042, 8))
piece('pearls', 'pearl', items.merge(beads, 70), 'chest', None)

# Mega Bot: ear discs and a light on top
ears, rings = [], []
for s in (1, -1):
    ears.append(items.prim('cylinder', (s * 0.385, 0.16, 1.40), (0, 90, 0), vertices=18, radius=0.125, depth=0.09))
    rings.append(items.prim('cylinder', (s * 0.432, 0.16, 1.40), (0, 90, 0), vertices=18, radius=0.070, depth=0.02))
piece('robot', 'steel', items.merge(ears, 30), 'head', None)
piece('robot', 'earlight', items.merge(rings, 30), 'head', None)
piece('robot', 'red', items.merge([items.blob((0, 0.02, 1.800), (0.075, 0.095, 0.035), 12)], 60), 'head', None)

low, kit.DETAIL = kit.DETAIL < 1, 1.0 if kit.DETAIL == 1 else 0.68                       # things on the head are small already
for group, make in items.ALL.items():
    for material, o in make():

        if group in items.RINGS:
            kit.trim(o, items.hidden(kit.points(o)))
        n = kit.triangles(o)
        if group in items.NEAT:
            if low and n > 400 and material != 'bowl':
                kit.apply(o, 'DECIMATE', ratio=max(0.8, 400 / n))
        elif n > 220 and group not in items.TINY:                                         # these are small on screen
            kit.apply(o, 'DECIMATE', ratio=max(0.45, 220 / n))
        piece(group, material, o, items.KIND.get(group, 'head'), None)

if moves.ready():
    moves.from_mixamo(arm)
else:
    print('NOTE no Mixamo files here: using the simple built-in movements')
    rig.movements(arm)
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_animations=True, export_animation_mode='ACTIONS',
                          export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_tangents=False, export_morph=False,
                          export_optimize_animation_size=True, export_image_format='NONE')
for g, m, t in made:
    print('PIECE', (g + '__' + m).ljust(28), t)
print('BUILT', len(made), 'pieces,', sum(t for _, _, t in made), 'triangles,', os.path.getsize(out), 'bytes in', round(time.time() - t0), 's')
