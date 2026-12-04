# ============================================================
#  moves.py - puts the Mixamo animations onto our skeleton.
#
#  The downloaded files live in originals/whale3d/mixamo, which is
#  never committed or published (Mixamo doesn't allow sharing them).
#  Only the finished movements, inside the game's model, are.
#
#  Mixamo guessed the shoulders wrong (the head is so big), but the
#  directions its arms point in are right, so those are copied.
# ============================================================

import bpy
import math
import os
from mathutils import Matrix, Quaternion, Vector
from rig import P

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'originals', 'whale3d', 'mixamo')
# ours: (Mixamo's name, first and last frame or None for all, every how many frames, does it stay on the spot)
CLIPS = {
    'idle': ('Breathing Idle', None, 3, True), 'rifle': ('Rifle Idle', None, 3, True), 'run': ('Rifle Run', None, 1, True), 'back': ('Backwards Rifle Run', None, 1, True),
    'left': ('Left Strafe', None, 1, True), 'right': ('Right Strafe', None, 1, True), 'fire': ('Firing Rifle', None, 1, True), 'reload': ('Reloading', None, 2, True),
    'slap': ('Hook Punch', None, 2, True), 'throw': ('Toss Grenade', None, 2, True), 'pickup': ('Picking Up', None, 3, True), 'hit': ('Hit Reaction', None, 2, True),
    'die': ('Dying', None, 2, False), 'surf': ('Skateboarding', None, 1, True),
    'dance1': ('Wave Hip Hop Dance', None, 3, True), 'dance2': ('Step Hip Hop Dance', None, 3, True), 'dance3': ('Chicken Dance', None, 3, True), 'dance4': ('Snake Hip Hop Dance', None, 3, True)
}


def ready():
    return all(os.path.exists(os.path.join(HERE, c[0] + '.fbx')) for c in CLIPS.values())


def swing(a, b):
    """the smallest turn from direction a to direction b"""
    return Vector(a).normalized().rotation_difference(Vector(b).normalized())


def sample(name, span, every, still, hips):
    """one Mixamo file -> [ ({bone: turn from its T-pose}, where the hips went) ] """
    before = set(bpy.data.objects), set(bpy.data.actions)
    bpy.ops.import_scene.fbx(filepath=os.path.join(HERE, name + '.fbx'))
    new = [o for o in bpy.data.objects if o not in before[0]]
    src = next(o for o in new if o.type == 'ARMATURE')
    turn = src.matrix_world.to_3x3().normalized().to_quaternion()
    size = src.matrix_world.to_scale()[0]
    first, last = span or [int(v) for v in src.animation_data.action.frame_range]
    rest = {b.name: turn @ b.matrix_local.to_quaternion() for b in src.data.bones}
    point = {b.name: turn @ (b.tail_local - b.head_local) for b in src.data.bones}
    home = src.data.bones[P + 'Hips'].head_local.copy()
    legs = hips / (turn @ (home * size)).z                             # our legs are shorter than the whale Mixamo saw
    frames = []
    for f in list(range(first, last, every)) + [last]:
        bpy.context.scene.frame_set(f)
        turns = {b.name: turn @ b.matrix.to_quaternion() @ rest[b.name].inverted() for b in src.pose.bones}
        # such a big snout hides the face when it nods: keep half of the nodding, chin a little up
        turns[P + 'Head'] = Quaternion((1, 0, 0), math.radians(-7)) @ Quaternion().slerp(turns[P + 'Head'], 0.5)
        frames.append((f - first, turns, turn @ ((src.pose.bones[P + 'Hips'].matrix.translation - home) * size) * legs))
    if still:                                                          # take out the walking away
        a, b, n = frames[0][2].copy(), frames[-1][2].copy(), frames[-1][0]
        for f, _, at in frames:
            k = f / n
            at.x -= a.x * 0 + (b.x - a.x) * k
            at.y -= a.y * 0 + (b.y - a.y) * k
    for o in new:
        bpy.data.objects.remove(o)
    for act in [x for x in bpy.data.actions if x not in before[1]]:
        bpy.data.actions.remove(act)
    return frames, point


def write(arm, name, frames, point, change=None):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    arm.animation_data_create()
    arm.animation_data.action = act
    bones = list(arm.pose.bones)                                       # parents come before children
    rest = {b.name: b.bone.matrix_local.to_quaternion() for b in bones}
    fix = {}
    for b in bones:
        fix[b.name] = Quaternion()
        if b.name.endswith(('LeftArm', 'RightArm')):                   # ours are straight out, Mixamo's slope down
            fix[b.name] = swing(b.bone.tail_local - b.bone.head_local, point[b.name])
    last = {}
    for f, turns, at in frames:
        world = {}
        for b in bones:
            world[b.name] = turns[b.name] @ fix[b.name] @ rest[b.name]
        if change:
            change(world, rest, turns, f)
        for b in bones:
            up = b.parent
            local = world[up.name].inverted() @ world[b.name] if up else world[b.name]
            base = rest[up.name].inverted() @ rest[b.name] if up else rest[b.name]
            q = base.inverted() @ local
            if b.name in last and last[b.name].dot(q) < 0:
                q.negate()
            last[b.name] = q.copy()
            b.rotation_mode = 'QUATERNION'
            b.rotation_quaternion = q
            b.keyframe_insert('rotation_quaternion', frame=f)
            if not up:
                b.location = rest[b.name].inverted() @ at
                b.keyframe_insert('location', frame=f)


def hold_upright(world, rest, turns, f):
    """the right arm holds something tall, upright, beside the whale"""
    sway = math.sin(f / 298 * math.tau * 3) * 0.02
    # the turn at the wrist is shared along the arm, so the sleeve doesn't wring
    for name, way, roll in (('RightArm', (-0.80, 0.06, -0.60), -18), ('RightForeArm', (-0.60, -0.72, 0.34 + sway), -58)):
        n = P + name
        world[n] = swing((-1, 0, 0), way) @ Quaternion((1, 0, 0), math.radians(roll)) @ rest[n]
    world[P + 'RightHand'] = Matrix.Rotation(math.radians(38), 3, 'Z').to_quaternion() @ Matrix.Rotation(math.radians(-90), 3, 'X').to_quaternion() @ rest[P + 'RightHand']


def carry(world, rest, turns, f):
    """both hands hold something in front of the chest"""
    sway = math.sin(f / 298 * math.tau * 3) * 0.015
    for side, s in (('Left', 1), ('Right', -1)):
        for name, way, roll in (('Arm', (s * 0.34, -0.22, -0.90), -25), ('ForeArm', (s * -0.42, -0.86, 0.30 + sway), -62), ('Hand', (s * -0.30, -0.90, 0.32 + sway), -80)):
            n = P + side + name
            world[n] = swing((s, 0, 0), way) @ Quaternion((1, 0, 0), math.radians(roll)) @ rest[n]


def from_mixamo(arm):
    for ours, (name, span, every, still) in CLIPS.items():
        frames, point = sample(name, span, every, still, arm.data.bones[P + 'Hips'].head_local.z)
        write(arm, ours, frames, point)
        if ours == 'idle':
            write(arm, 'hold', frames, point, hold_upright)
            write(arm, 'carry', frames, point, carry)
    arm.animation_data.action = None
    for b in arm.pose.bones:
        b.rotation_quaternion = Quaternion()
        b.location = (0, 0, 0)
