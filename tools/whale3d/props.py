# Packs the chosen Kenney props into one file for the game.
#   blender -b -P tools/whale3d/props.py -- out/props.glb
# The packs themselves (CC0) are in originals/packs.
import bpy, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.join(HERE, '..', '..', 'originals', 'packs', 'pirate-kit', 'Models', 'GLB format')
PROPS = ['palm-detailed-bend', 'palm-detailed-straight', 'palm-bend', 'barrel', 'crate', 'crate-bottles', 'chest', 'rocks-a', 'rocks-b', 'rocks-c',
         'rocks-sand-a', 'rocks-sand-b', 'rocks-sand-c', 'grass-plant', 'patch-grass-foliage', 'patch-sand-foliage', 'structure-platform-dock']

bpy.ops.wm.read_factory_settings(use_empty=True)
shared = None
for name in PROPS:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(KIT, name + '.glb'))
    new = [o for o in bpy.data.objects if o not in before]
    parts = [o for o in new if o.type == 'MESH']
    empties = [o.name for o in new if o.type != 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    if len(parts) > 1:
        bpy.ops.object.join()
    o = bpy.context.object
    bpy.ops.object.transform_apply()
    o.name = o.data.name = name.replace('-', '_')
    shared = shared or o.data.materials[0]                  # every Kenney prop uses the same colour sheet
    o.data.materials.clear()
    o.data.materials.append(shared)
    for x in empties:
        bpy.data.objects.remove(bpy.data.objects[x])
    print('PROP', o.name, [round(v, 2) for v in o.dimensions], sum(len(p.vertices) - 2 for p in o.data.polygons), 'triangles')
out = os.path.abspath(sys.argv[sys.argv.index('--') + 1])
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_animations=False)
print('PROPS', os.path.getsize(out))
