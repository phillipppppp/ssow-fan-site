# Quick looks at the whale while sculpting: dressed, in a T-pose.
#   blender -b -P tools/whale3d/look.py -- out.png
import bpy, sys, os, time
from mathutils import Vector
sys.path.insert(0, os.path.dirname(__file__))
import numpy as np
import clay, body, kit

out = sys.argv[sys.argv.index('--') + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
t0 = time.time()

H = ((-0.5, -0.94, 0.86), (0.5, 0.5, 1.9))               # just the head
T = ((-1.0, -0.5, 0.0), (1.0, 0.62, 1.3))                # just the clothes
inside = lambda p: body.whale(p) < -0.012                # buried in the body: never seen

PARTS = {
    'body': ('#8fb9c8', kit.skin('body', body.whale, body.LO, body.HI, 0.018, 6400)),
    'line': ('#33424a', kit.skin('line', body.mouth(0.0085, 0.004), *H, 0.007, 260, inside)),
    'gum': ('#2a2024', kit.skin('gum', body.mouth(0.042, 0.006), *H, 0.009, 420, inside)),
    'teeth': ('#f6f4ec', kit.skin('teeth', body.mouth(0.031, 0.014, teeth=True), *H, 0.007, 900, inside)),
    'hoodie': ('#23252e', kit.skin('hoodie', body.top(sleeve=0.75, thick=0.034, hem=0.47), *T, 0.02, 1700, inside)),
    'hood': ('#2a2c37', kit.skin('hood', body.hood, *T, 0.02, 700)),
    'trousers': ('#17a08c', kit.skin('trousers', body.bottoms(), *T, 0.018, 1100, inside)),
    'shoes': ('#17181d', kit.skin('shoes', body.shoes, *T, 0.016, 700, inside)),
    'soles': ('#e9e6de', kit.skin('soles', body.soles, *T, 0.012, 300)),
    'shirt': ('#b8322f', kit.skin('shirt', body.top(sleeve=0.56, thick=0.028, hem=0.48, v=0.10), *T, 0.02, 1400, inside)),
    'collar': ('#a32a28', kit.skin('collar', body.collar, *T, 0.013, 420)),
}
for name, (rgb, o) in PARTS.items():
    o.data.materials.append(kit.colour(name, kit.hexa(rgb), 0.55))
    o.hide_render = True
    print('PART', name, kit.triangles(o), 'triangles')

white, black = kit.colour('white', (0.95, 0.95, 0.93), 0.2), kit.colour('black', (0.01, 0.01, 0.015), 0.08)
eyes = []
for side in (1, -1):
    flip = Vector((side, 1, 1))
    at, look = Vector(body.EYE) * flip, (Vector(body.EYE_LOOK) * flip).normalized()
    for size, push, mat, squash, lid in ((1, 0, white, 0.8, 0), (0.52, 0.62, black, 0.5, 0), (1.1, 0.04, PARTS['body'][1].data.materials[0], 0.86, 1)):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, radius=1)
        b = bpy.context.object
        s = body.EYE_SIZE * size
        b.matrix_world = __import__('mathutils').Matrix.LocRotScale(at + look * body.EYE_SIZE * push, look.to_track_quat('Z', 'Y'), Vector((s, s, s * squash)))
        bpy.ops.object.transform_apply()
        if lid:
            import bmesh
            bm = bmesh.new(); bm.from_mesh(b.data)
            bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=at + Vector((0, 0, 0.012)), plane_no=(0, 0, -1), clear_outer=True)
            bm.to_mesh(b.data); bm.free()
        b.data.materials.append(mat)
        b.data.shade_smooth()
        b.hide_render = True
        eyes.append(b)

SETS = [['body', 'line'], ['body', 'line', 'hoodie', 'hood', 'trousers', 'shoes', 'soles'], ['body', 'gum', 'teeth', 'shirt', 'collar', 'trousers'], ['body', 'gum', 'teeth']]
for i, (turn, names) in enumerate(zip((25, 25, 25, 90), SETS)):
    place = __import__('mathutils').Matrix.Translation(((i - 1.5) * 2.05, 0, 0)) @ __import__('mathutils').Matrix.Rotation(turn * 3.14159 / 180, 4, 'Z')
    for o in [PARTS[n][1] for n in names] + eyes:
        d = o.copy()
        d.hide_render = False
        sc.collection.objects.link(d)
        d.matrix_world = place

w = bpy.data.worlds.new('w')
sc.world = w
w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.75, 0.86, 0.92, 1)
w.node_tree.nodes['Background'].inputs[1].default_value = 0.5
for loc, power, size in (((-4, -6, 6), 620, 3), ((5, -3, 3), 160, 4), ((0, 6, 5), 300, 3)):
    l = bpy.data.lights.new('l', 'AREA')
    l.energy, l.size = power, size
    lo = bpy.data.objects.new('l', l)
    lo.location = loc
    lo.rotation_euler = (Vector((0, 0, 0.9)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(lo)
cam = bpy.data.cameras.new('c')
cam.type = 'ORTHO'
cam.ortho_scale = 8.0
co = bpy.data.objects.new('c', cam)
co.location = (0, -10, 2.6)
co.rotation_euler = (Vector((0, 0, 0.92)) - co.location).to_track_quat('-Z', 'Y').to_euler()
sc.collection.objects.link(co)
sc.camera = co
sc.render.engine = 'BLENDER_EEVEE_NEXT'
sc.render.resolution_x, sc.render.resolution_y = 1800, 560
sc.render.filepath = out
sc.view_settings.view_transform = 'Standard'
bpy.ops.render.render(write_still=True)
print('LOOK done in', round(time.time() - t0), 's')
