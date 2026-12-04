# The bare whale, for Mixamo's auto-rigger: one connected mesh in a T-pose.
#   blender -b -P tools/whale3d/for_mixamo.py
# It is saved in originals/, which is never committed or published.
import bpy, os, sys
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import body, kit

out = os.path.join(HERE, '..', '..', 'originals', 'whale3d')
os.makedirs(out, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.unit_settings.system = 'METRIC'
o = kit.skin('Whale', body.whale, body.LO, body.HI, 0.016, 6400)
o.data.vertices.foreach_set('co', body.stretch(kit.points(o)).ravel())
o.data.update()
o.data.materials.append(kit.colour('skin', kit.hexa('#8cc3d4')))
kit.only(o)
bpy.ops.export_scene.fbx(filepath=os.path.join(out, 'whale-for-mixamo.fbx'), use_selection=True, object_types={'MESH'}, apply_scale_options='FBX_SCALE_UNITS',
                         axis_forward='-Z', axis_up='Y', bake_space_transform=True, mesh_smooth_type='FACE', add_leaf_bones=False, path_mode='STRIP')
print('SAVED', kit.triangles(o), 'triangles', [round(v, 2) for v in o.dimensions], os.path.getsize(os.path.join(out, 'whale-for-mixamo.fbx')), 'bytes')

# a front view, to show where the markers go
sc = bpy.context.scene
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
w.node_tree.nodes['Background'].inputs[0].default_value = (0.78, 0.86, 0.90, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.6
for loc, p in (((-3, -6, 5), 500), ((4, -5, 2), 160)):
    l = bpy.data.lights.new('l', 'AREA'); l.energy, l.size = p, 3
    q = bpy.data.objects.new('l', l); q.location = loc; q.rotation_euler = (Vector((0, 0, 0.9)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(q)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2.9
c = bpy.data.objects.new('c', cam); c.location = (0, -8, 1.07); c.rotation_euler = (1.5707963, 0, 0); sc.collection.objects.link(c); sc.camera = c
sc.render.engine = 'BLENDER_EEVEE_NEXT'; sc.view_settings.view_transform = 'Standard'
sc.render.resolution_x, sc.render.resolution_y = 1250, 1060
sc.render.filepath = sys.argv[sys.argv.index('--') + 1]
bpy.ops.render.render(write_still=True)

# where each Mixamo marker belongs, as pixels on that picture
spots = {'Chin': [(0, 0, 0.985)], 'Wrists': [(0.765, 0, 0.87), (-0.765, 0, 0.87)], 'Elbows': [(0.52, 0, 0.878), (-0.52, 0, 0.878)], 'Knees': [(0.172, 0, 0.29), (-0.172, 0, 0.29)], 'Groin': [(0, 0, 0.415)]}
k = 1250 / cam.ortho_scale
for name, ps in spots.items():
    for p in ps:
        x, _, z = body.stretch(p)
        print('SPOT', name, round(625 + x * k), round(530 - (z - 1.07) * k))
