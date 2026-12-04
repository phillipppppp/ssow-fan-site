# ============================================================
#  rig.py - the skeleton, how the skin follows it, and the
#  look-test movements (Mixamo's animations replace these later).
#  Bones are named like Mixamo's. Left is +X; it looks towards -Y.
# ============================================================

import bpy
import math
import numpy as np
from mathutils import Matrix, Quaternion, Vector
import body
from body import step

P = 'mixamorig:'
SPINE = [('Hips', (0, 0.02, 0.50), (0, 0.02, 0.60), None), ('Spine', (0, 0.02, 0.60), (0, 0.02, 0.71), 'Hips'),
         ('Spine1', (0, 0.02, 0.71), (0, 0.02, 0.82), 'Spine'), ('Spine2', (0, 0.02, 0.82), (0, 0.03, 0.95), 'Spine1'),
         ('Neck', (0, 0.03, 0.95), (0, 0.03, 1.08), 'Spine2'), ('Head', (0, 0.03, 1.08), (0, 0.03, 1.78), 'Neck')]
SIDE = [('Shoulder', (0.06, 0.02, 0.90), (0.26, 0.02, 0.885), 'Spine2'), ('Arm', (0.26, 0.02, 0.885), (0.52, 0.02, 0.878), 'Shoulder'),
        ('ForeArm', (0.52, 0.02, 0.878), (0.77, 0.015, 0.87), 'Arm'), ('Hand', (0.77, 0.015, 0.87), (0.98, 0.0, 0.865), 'ForeArm'),
        ('UpLeg', (0.150, 0.012, 0.49), (0.172, 0.016, 0.29), 'Hips'), ('Leg', (0.172, 0.016, 0.29), (0.184, 0.02, 0.11), 'UpLeg'),
        ('Foot', (0.184, 0.02, 0.11), (0.192, -0.14, 0.045), 'Leg'), ('ToeBase', (0.192, -0.14, 0.045), (0.192, -0.28, 0.04), 'Foot')]


def skeleton():
    arm = bpy.data.objects.new('Whale', bpy.data.armatures.new('Whale'))
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    bones = [(n, a, b, p) for n, a, b, p in SPINE]
    for tag, s in (('Left', 1), ('Right', -1)):
        for n, a, b, p in SIDE:
            parent = p if p in ('Hips', 'Spine2') else tag + p
            bones.append((tag + n, (a[0] * s, a[1], a[2]), (b[0] * s, b[1], b[2]), parent))
    for n, a, b, p in bones:
        a = body.stretch(a, 'head' if n == 'Head' else 'cloth')
        b = body.stretch(b, 'head' if n in ('Neck', 'Head') else 'cloth')
        e = arm.data.edit_bones.new(P + n)
        e.head, e.tail = a, b
        if p:
            e.parent = arm.data.edit_bones[P + p]
    bpy.ops.object.mode_set(mode='OBJECT')
    return arm


# ---------- which bones move which bit of skin ----------

STUCK = {'head': 'Head', 'righthand': 'RightHand', 'chest': 'Spine2'}      # these move as one piece

def weights(p, kind='body'):
    """kind: body, cloth (never follows the head), shoe, skirt, or one of STUCK."""
    n = len(p)
    if kind in STUCK:
        return {STUCK[kind]: np.ones(n)}
    q = body.mirror(p)
    x, y, z = q[:, 0], q[:, 1], q[:, 2]
    left = step(-0.045, 0.045, p[:, 0]) if kind != 'skirt' else step(-0.24, 0.24, p[:, 0])
    out = {}

    def add(name, w):
        out[name] = out.get(name, 0) + w

    rest = np.ones(n)
    if kind == 'body':
        h = body.headness(p)
        add('Head', h)
        rest = rest - h
    a = step(0.235, 0.375, x) * step(0.62, 0.72, z) * rest
    rest = rest - a
    elbow, wrist = step(0.37, 0.67, x), step(0.735, 0.80, x)
    shoulder = 1 - step(0.27, 0.36, x)
    for tag, s in (('Left', left), ('Right', 1 - left)):
        add(tag + 'Shoulder', a * s * shoulder * 0.6)
        add(tag + 'Arm', a * s * (1 - elbow) * (1 - shoulder * 0.6))
        add(tag + 'ForeArm', a * s * elbow * (1 - wrist))
        add(tag + 'Hand', a * s * wrist)
    l = (1 - step(0.40, 0.55, z)) * rest * (0.62 if kind == 'skirt' else 1)
    rest = rest - l
    knee, ankle = 1 - step(0.21, 0.34, z), 1 - step(0.085, 0.17, z)
    if kind == 'skirt':
        knee = knee * 0
    ankle = np.maximum(ankle, step(-0.12, -0.19, y) * (z < 0.25))
    toe = 1 - step(-0.22, -0.12, y)
    if kind == 'cloth':                                                # trouser legs end above the foot
        ankle = ankle * 0
    for tag, s in (('Left', left), ('Right', 1 - left)):
        add(tag + 'UpLeg', l * s * (1 - knee))
        add(tag + 'Leg', l * s * knee * (1 - ankle))
        add(tag + 'Foot', l * s * knee * ankle * (1 - toe))
        add(tag + 'ToeBase', l * s * knee * ankle * toe)
    cuts = [0.56, 0.68, 0.79, 0.93 if kind == 'body' else 9]          # clothes stop at the chest
    names = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck']
    prev = np.ones(n)
    for i, c in enumerate(cuts):
        now = step(c - 0.07, c + 0.07, z)
        add(names[i], rest * (prev - now))
        prev = now
    add('Neck', rest * prev)
    return out


def attach(o, arm, kind='body', fn=None):
    """fn: the true shape. Few triangles, but shaded as smoothly as that."""
    pts = np.array([o.matrix_world @ v.co for v in o.data.vertices])
    w = weights(pts, kind)
    names, vals = list(w), np.stack([np.broadcast_to(v, len(pts)) for v in w.values()])
    keep = np.sort(vals, axis=0)[-4:][0] if len(names) > 4 else 0      # at most four bones a point
    vals = np.where(vals >= np.maximum(keep, 0.004), vals, 0)
    vals = vals / vals.sum(axis=0)
    for i, name in enumerate(names):
        g = o.vertex_groups.new(name=P + name)
        for v in np.nonzero(vals[i])[0]:
            g.add([int(v)], float(vals[i][v]), 'REPLACE')
    long = body.stretch(pts, kind)                                    # only now does the whale get its height
    o.data.vertices.foreach_set('co', long.ravel())
    o.data.update()
    if fn:
        e = 0.002
        n = np.stack([fn(pts + np.eye(3)[k] * e) - fn(pts - np.eye(3)[k] * e) for k in range(3)], axis=1)
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        u = np.cross(n, np.where(np.abs(n[:, 2:]) < 0.8, (0, 0, 1), (1, 0, 0)))
        u /= np.linalg.norm(u, axis=1, keepdims=True)
        w = np.cross(n, u)
        n = np.cross(body.stretch(pts + u * e, kind) - long, body.stretch(pts + w * e, kind) - long)
        o.data.normals_split_custom_set_from_vertices([tuple(v) for v in n / np.linalg.norm(n, axis=1, keepdims=True)])
    o.parent = arm
    o.modifiers.new('rig', 'ARMATURE').object = arm


# ---------- movement ----------

def turns(*steps):
    """Turns about the whale's own axes, one after another: ('y', 70), ('x', -20)"""
    m = Matrix.Identity(3)
    for axis, deg in steps:
        m = Matrix.Rotation(math.radians(deg), 3, axis.upper()) @ m
    return m.to_quaternion()


def both_arms(down=0, forward=0, elbow=0, spread=0):
    """Left and right arm poses, mirrored."""
    return {'LeftArm': turns(('y', down), ('x', -forward), ('z', spread)), 'RightArm': turns(('y', -down), ('x', -forward), ('z', -spread)),
            'LeftForeArm': turns(('z', -elbow)), 'RightForeArm': turns(('z', elbow))}


def animate(arm, name, frames, pose):
    """pose(t) with t from 0 to 1 -> { bone: turn, 'lift': (x, y, z) }"""
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data_create()
    arm.animation_data.action = act
    last = {}
    for f in range(0, frames + 1, 2):
        now = pose((f % frames) / frames)
        lift = Vector(now.pop('lift', (0, 0, 0)))
        for b in arm.pose.bones:
            b.rotation_mode = 'QUATERNION'
            rest = b.bone.matrix_local.to_quaternion()
            q = rest.inverted() @ now.get(b.name[len(P):], Quaternion()) @ rest
            if b.name in last and last[b.name].dot(q) < 0:
                q.negate()
            last[b.name] = q.copy()
            b.rotation_quaternion = q
            b.keyframe_insert('rotation_quaternion', frame=f)
            if b.name == P + 'Hips':
                b.location = rest.inverted() @ lift
                b.keyframe_insert('location', frame=f)
    return act


def movements(arm):
    S, C, TAU = math.sin, math.cos, math.tau

    def idle(t):
        a = t * TAU
        p = both_arms(down=62 + 2 * S(a), forward=4, elbow=22)
        p.update({'Spine': turns(('x', 1.5 * S(a))), 'Spine1': turns(('x', 1.5 * S(a))), 'Head': turns(('x', -2.5 * S(a - 0.5)), ('z', 5 * S(a)), ('y', 1.5 * S(a))),
                  'LeftUpLeg': turns(('y', -5)), 'RightUpLeg': turns(('y', 5)), 'LeftLeg': turns(('y', 5)), 'RightLeg': turns(('y', -5)), 'lift': (0, 0, 0.006 * S(a))})
        return p

    def hold(t):                                                # idle, with something tall upright in the right hand
        a = t * TAU
        p = idle(t)
        p['RightArm'] = turns(('y', -52 - 1.5 * S(a)), ('x', -14))
        p['RightForeArm'] = turns(('x', -50), ('y', 34 + 1.5 * S(a)), ('z', 12))
        p['RightHand'] = turns(('x', -34), ('y', 8))
        return p

    def run(t):
        a = t * TAU
        p = {}
        for tag, s, ph in (('Left', 1, 0), ('Right', -1, math.pi)):
            f = S(a + ph)
            p[tag + 'UpLeg'] = turns(('x', -46 * f - 10))
            p[tag + 'Leg'] = turns(('x', 14 + 62 * max(0, C(a + ph))))
            p[tag + 'Foot'] = turns(('x', -14 * f))
            p[tag + 'Arm'] = turns(('y', s * 60), ('x', 44 * f))
            p[tag + 'ForeArm'] = turns(('z', -s * 72))
        p.update({'Hips': turns(('x', 7), ('z', 9 * S(a)), ('y', 4 * C(a))), 'Spine': turns(('x', 5), ('z', -8 * S(a))), 'Spine1': turns(('z', -8 * S(a))),
                  'Head': turns(('x', -12 + 3 * C(2 * a)), ('z', 6 * S(a)), ('y', -4 * C(a))), 'lift': (0, 0, 0.03 + 0.045 * C(2 * a + 0.5))})
        return p

    def aim(kick):
        p = {'RightArm': turns(('y', -12 + 5 * kick), ('z', 78)), 'RightForeArm': turns(('z', 10 + 10 * kick)), 'RightHand': turns(('y', -6 * kick)),
             'LeftArm': turns(('y', 20 - 5 * kick), ('z', -58)), 'LeftForeArm': turns(('z', -44 - 8 * kick)),
             'Spine1': turns(('x', 3 - 4 * kick)), 'Spine2': turns(('x', 2 - 4 * kick)), 'Head': turns(('x', -13 + 5 * kick))}
        p.update({'LeftUpLeg': turns(('x', -14), ('y', -6)), 'LeftLeg': turns(('x', 16)), 'RightUpLeg': turns(('x', 10), ('y', 6)), 'RightLeg': turns(('x', 10)), 'lift': (0, 0.0, -0.012)})
        return p

    def shoot(t):                                               # one shot: a quick kick, then settling
        return aim(0 if t < 0.02 else math.exp(-t * 5.5))

    animate(arm, 'idle', 90, idle)
    animate(arm, 'hold', 90, hold)
    animate(arm, 'run', 18, run)
    animate(arm, 'shoot', 12, shoot)
    arm.animation_data.action = None
    for b in arm.pose.bones:
        b.rotation_quaternion = Quaternion()
        b.location = (0, 0, 0)
