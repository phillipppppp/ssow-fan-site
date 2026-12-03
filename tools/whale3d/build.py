# ============================================================
#  build.py - makes the whale and everything it wears, and saves
#  one game file.
#      blender -b -P tools/whale3d/build.py -- out/whale.glb
#
#  Every piece is called  set__material , e.g. hoodie__cloth. The
#  game shows the sets a whale needs and paints the materials.
# ============================================================

import bpy
import bmesh
import os
import sys
import time
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(__file__))
import body
import items
import kit
import rig

out = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
arm = rig.skeleton()
H = ((-0.5, -0.94, 0.86), (0.5, 0.5, 1.9))               # just the head
T = ((-1.0, -0.5, -0.03), (1.0, 0.62, 1.3))              # just the clothes
inside = lambda p: body.whale(p) < -0.012                # buried in the body: never seen
made = []


def piece(group, material, o, kind='body', crease=True):
    o.name = o.data.name = group + '__' + material
    o.data.materials.clear()
    o.data.materials.append(bpy.data.materials.get(material) or kit.colour(material, (0.8, 0.8, 0.8)))
    if not o.data.color_attributes:
        kit.finish(o, body.whale if crease else (lambda p: 10 + 0 * p[..., 0]))
    rig.attach(o, arm, kind)
    made.append((group, material, kit.triangles(o)))


piece('body', 'skin', kit.skin('b', body.whale, body.LO, body.HI, 0.017, 6400))

# mouths
piece('mouth_line', 'line', kit.skin('m', body.mouth(0.0085, 0.004), *H, 0.007, 260, inside), 'head', False)
piece('grin', 'gum', kit.skin('m', body.mouth(0.042, 0.006), *H, 0.009, 420, inside), 'head', False)
piece('grin', 'teeth', kit.skin('m', body.mouth(0.031, 0.014, teeth=True), *H, 0.007, 900, inside), 'head', False)

# eyes: a ball, a pupil and a heavy lid (tipped for a sad look)
def eye_part(size, push, squash, lid=None, tip=0.0):
    parts = []
    for side in (1, -1):
        flip = Vector((side, 1, 1))
        at, look = Vector(body.EYE) * flip, (Vector(body.EYE_LOOK) * flip).normalized()
        s = body.EYE_SIZE * size
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=1)
        b = bpy.context.object
        b.matrix_world = Matrix.LocRotScale(at + look * body.EYE_SIZE * push, look.to_track_quat('Z', 'Y'), Vector((s, s, s * squash)))
        kit.only(b)
        bpy.ops.object.transform_apply()
        if lid is not None:
            bm = bmesh.new()
            bm.from_mesh(b.data)
            across = look.cross(Vector((0, 0, 1))).normalized() * side
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=at + Vector((0, 0, lid)), plane_no=(Vector((0, 0, -1)) + across * tip).normalized(), clear_outer=True)
            bm.to_mesh(b.data)
            bm.free()
        parts.append(b)
    return items.merge(parts, 70)

piece('eyes', 'eye', eye_part(1, 0, 0.8), 'head', False)
piece('eyes', 'pupil', eye_part(0.52, 0.62, 0.5), 'head', False)
piece('lids', 'skin', eye_part(1.1, 0.04, 0.86, 0.012), 'head', False)
piece('lids_sad', 'skin', eye_part(1.1, 0.04, 0.86, 0.030, 0.42), 'head', False)

# clothes
def cloth(group, material, fn, step, target, hide=True):
    piece(group, material, kit.skin('c', fn, *T, step, target, inside if hide else None), 'cloth')

cloth('hoodie', 'top', body.top(sleeve=0.75, thick=0.040, hem=0.46), 0.018, 1900)
cloth('hoodie', 'top2', body.hood, 0.019, 800, False)
cloth('shirt', 'top', body.top(sleeve=0.56, thick=0.034, hem=0.47, v=0.10), 0.018, 1600)
cloth('shirt', 'top2', body.collar, 0.012, 420, False)
cloth('suit', 'top', body.top(sleeve=0.75, thick=0.037, hem=0.43, neck=1.085), 0.018, 1700)
cloth('trousers', 'legs', body.bottoms(end=0.125, thick=0.027), 0.017, 1200)
cloth('shoes', 'shoe', body.shoes, 0.015, 800)
cloth('shoes', 'sole', body.soles, 0.012, 300, False)
strings = []
for s in (1, -1):
    strings.append(items.bend([(s * 0.085, -0.262, 0.975), (s * 0.095, -0.285, 0.90), (s * 0.085, -0.292, 0.82), (s * 0.092, -0.288, 0.76)], 0.0105, 0.0105))
    strings.append(items.prim('uv_sphere', (s * 0.092, -0.289, 0.745), (0, 0, 0), (0.019, 0.019, 0.026), segments=10, ring_count=6, radius=1))
piece('hoodie', 'gold', items.merge(strings, 60), 'cloth', False)

for group, (make, kind) in items.ALL.items():
    for material, o in make():
        piece(group, material, o, kind, False)

rig.movements(arm)
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_animations=True, export_animation_mode='ACTIONS',
                          export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_tangents=False, export_morph=False,
                          export_optimize_animation_size=True, export_image_format='NONE')
for g, m, t in made:
    print('PIECE', (g + '__' + m).ljust(28), t)
print('BUILT', os.path.getsize(out), 'bytes in', round(time.time() - t0), 's')
