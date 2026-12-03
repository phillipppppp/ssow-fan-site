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
import os
import sys
import time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import body
import face
import items
import kit
import moves
import rig

args = sys.argv[sys.argv.index('--') + 1:]
out = os.path.abspath(args[0])
kit.DETAIL = float(args[1]) if len(args) > 1 else 1.0
t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
arm = rig.skeleton()
H = ((-0.5, -0.94, 0.86), (0.5, 0.5, 1.9))               # just the head
T = ((-1.0, -0.5, -0.03), (1.0, 0.62, 1.3))              # just the clothes
inside = lambda p: body.whale(p) < -0.012                # buried in the body: never seen
made = []


def piece(group, material, o, kind='body', shape=body.whale, cloth=None, zap=None):
    o.name = o.data.name = group + '__' + material
    o.data.materials.clear()
    o.data.materials.append(bpy.data.materials.get(material) or kit.colour(material, (0.8, 0.8, 0.8)))
    kit.finish(o, shape, cloth, zap)
    rig.attach(o, arm, kind)
    made.append((group, material, kit.triangles(o)))


# the whale itself
edge, core, near = face.bolts()
piece('body', 'skin', kit.quads('b', body.whale, body.LO, body.HI, 0.02, 6000), zap=near)
piece('bolts', 'spark', edge, shape=None)
piece('bolts', 'bolt', core, shape=None)

# the face
piece('mouth_line', 'line', kit.skin('m', body.mouth(0.0085, 0.004), *H, 0.007, 260, inside), 'head', None)
piece('grin', 'gum', kit.skin('m', body.mouth(0.042, 0.006), *H, 0.009, 380, inside), 'head', None)
piece('grin', 'teeth', kit.skin('m', body.mouth(0.031, 0.014, teeth=True), *H, 0.007, 800, inside), 'head', None)
piece('laugh', 'gum', kit.skin('m', body.mouth(0.066, 0.006, up=0.12), *H, 0.009, 380, inside), 'head', None)
piece('laugh', 'teeth', kit.skin('m', body.mouth(0.050, 0.014, up=0.12, teeth=True), *H, 0.0075, 800, inside), 'head', None)
piece('stubble', 'stubble', face.stubble(), 'head', None)
piece('eyes', 'eye', face.eye_part(1, 0, 0.8), 'head', None)
piece('eyes', 'pupil', face.eye_part(0.52, 0.62, 0.5, seg=10), 'head', None)
for name, lid, tip in (('half', 0.012, 0), ('sad', 0.030, 0.42), ('angry', 0.030, -0.42), ('sleepy', -0.018, 0), ('wide', 0.058, 0), ('closed', -0.064, 0)):
    piece('lid_' + name, 'skin', face.eye_part(1.1, 0.04, 0.86, lid, tip), 'head', None)


# clothes
def cloth(group, material, fn, step, target, kind='cloth', wrap=None, even=False, hide=True):
    make = kit.quads if even else kit.skin
    piece(group, material, make('c', fn, *T, step, target, inside if hide else None), kind, cloth=wrap)


cloth('long', 'cloth', body.top(sleeve=0.755, thick=0.038, hem=0.44), 0.02, 2600, wrap='top', even=True)
cloth('short', 'cloth', body.top(sleeve=0.545, thick=0.038, hem=0.44), 0.02, 2200, wrap='top', even=True)
cloth('tank', 'cloth', body.top(sleeve=0.335, thick=0.037, hem=0.44), 0.02, 1800, wrap='top', even=True)
cloth('trousers', 'cloth', body.bottoms(end=0.145, thick=0.021, wide=0.034), 0.02, 1900, wrap='legs', even=True)
cloth('shorts', 'cloth', body.bottoms(end=0.285, thick=0.020, wide=0.020), 0.02, 1500, wrap='legs', even=True)
cloth('skirt', 'cloth', body.skirt(), 0.02, 1100, 'skirt', 'legs')
cloth('mini', 'cloth', body.skirt(end=0.365, flare=0.03), 0.02, 800, 'skirt', 'legs')
cloth('hood', 'trim', body.hood, 0.019, 700, hide=False)
cloth('collar', 'trim', body.collar, 0.012, 420, hide=False)
cloth('rollneck', 'trim', body.rollneck, 0.016, 480)
cloth('cape', 'trim', body.cape, 0.0165, 1300, 'skirt')
cloth('pack', 'trim', body.pack, 0.022, 300)
cloth('shoes', 'shoe', body.shoes, 0.015, 700, 'shoe')
cloth('shoes', 'sole', body.soles, 0.012, 260, 'shoe', hide=False)

cords = []
for s in (1, -1):
    cords.append(items.bend([(s * 0.085, -0.268, 0.975), (s * 0.095, -0.288, 0.90), (s * 0.085, -0.296, 0.82), (s * 0.092, -0.292, 0.76)], 0.0115, 0.0115, 6, 3))
    cords.append(items.blob((s * 0.092, -0.293, 0.745), (0.020, 0.020, 0.027), 8))
piece('cords', 'gold', items.merge(cords, 60), 'cloth', None)
bow = [items.blob((0, -0.345, 0.965), (0.042, 0.036, 0.042), 10)] + [items.rod((0, -0.345, 0.965), (s * 0.19, -0.335, 0.975), 0.026, 0.095, 10) for s in (1, -1)]
piece('bow', 'trim', items.merge(bow, 50), 'cloth', None)
beads = []
for k in range(22):
    a = k / 22 * 6.2832
    beads.append(items.blob((0.335 * __import__('math').sin(a), 0.01 - 0.335 * __import__('math').cos(a), 0.985 - 0.03 * __import__('math').cos(a)), 0.040, 8))
piece('pearls', 'pearl', items.merge(beads, 70), 'cloth', None)

# Mega Bot: ear discs and a light on top
ears, rings = [], []
for s in (1, -1):
    ears.append(items.prim('cylinder', (s * 0.385, 0.16, 1.40), (0, 90, 0), vertices=18, radius=0.125, depth=0.09))
    rings.append(items.prim('cylinder', (s * 0.432, 0.16, 1.40), (0, 90, 0), vertices=18, radius=0.070, depth=0.02))
piece('robot', 'steel', items.merge(ears, 30), 'head', None)
piece('robot', 'led', items.merge(rings, 30), 'head', None)
piece('robot', 'red', items.merge([items.blob((0, 0.02, 1.775), (0.075, 0.095, 0.035), 12)], 60), 'head', None)

for group, make in items.ALL.items():
    for material, o in make():
        piece(group, material, o, 'righthand' if group in items.IN_HAND else 'head', None)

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
