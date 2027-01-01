"""Makes the robot arm of the start page.

    PYTHONPATH=folder-with-bpy python3 scripts/arm.py FOLDER              writes src/robot/arm.bin

The arm was modelled in Claude 3D Builds. FOLDER holds one JSON file for each of its links, in the link's own frame:
{paint: {position, normal, index}}, in millimetres, z up, front toward -y. Blender works out how open each point lies.
Unlike the robot, the arm turns a long way, so the page works out the light on it while it moves (src/robot/shade.ts).

Here and on the page lengths are centimetres; x goes right, y up and z toward the viewer.
"""
import json
import os
import sys
import time
import numpy as np
import robot
from solid import *

# The paints of colours.ts that the arm uses, by the names they have in the model
NAMES = [*robot.PAINT, 'arm', 'brushed']
PAINTS = {'arm': 'arm', 'panel': 'paper', 'dark': 'dark', 'steel': 'brushed', 'accent': 'orange', 'rubber': 'rubber', 'glow': 'glow'}
LINKS = ['track', 'pinion', 'trolley', 'chain', 'shoulder', 'upper', 'fore', 'wrist', 'tool', 'cup', 'barrel', 'rod']
# The same numbers are in src/robot/arm.ts: the two links, where the cups sit, and the gear on its rack.
UPPER, FORE, PLATE, CUPS, GEAR = 12.5, 14.5, 5.9, (3.8, 2.35), (-6.6, -3.54, -6.9)


def read(folder, link):
    """The pieces of a link as (paint, mesh), with points close enough together to hold the shading."""
    out = []
    for paint, m in json.load(open(f'{folder}/{link}.json')).items():
        v, n = (np.array(m[k], float).reshape(-1, 3)[:, [0, 2, 1]] * [1, 1, -1] for k in ('position', 'normal'))
        v, f = v / 10, np.array(m['index'], int).reshape(-1, 3)
        n /= np.maximum(np.linalg.norm(n, axis=1), 1e-9)[:, None]
        a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
        f = f[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-7]
        for _ in range(4):
            v, f, n = robot.split(v, f, n, None, LONG.get(link, 1.7))
        out.append((PAINTS[paint], tidy(v, wound(v, f, n), n)))
    return out


LONG = {'track': 4}


def posed(links):
    """Where each link is while it is measured: the arm at rest, hanging from the track."""
    turn = lambda a: np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]])
    upper, fore = np.radians(-112), np.radians(10)
    shoulder = np.zeros(3)
    elbow = shoulder + [np.cos(upper) * UPPER, np.sin(upper) * UPPER, 0]
    wrist = elbow + [np.cos(fore) * FORE, np.sin(fore) * FORE, 0]
    flat = np.eye(3)
    # One piece of the track is used many times, so it is measured away from everything but its neighbours.
    for x in (0, -30, 30):
        yield 'track', flat, np.array([x, 300, 0])
    yield 'track', flat, np.zeros(3)
    yield 'trolley', flat, np.zeros(3)
    yield 'pinion', flat, np.array(GEAR)
    for k in range(3):
        yield 'chain', flat, np.array([12 - k * 1.4, 2.65, -6])
    yield 'shoulder', flat, np.zeros(3)
    yield 'upper', turn(upper - np.pi / 2), shoulder
    yield 'fore', turn(fore - np.pi / 2), elbow
    yield 'wrist', flat, wrist
    yield 'tool', flat, wrist
    for x in (-1, 1):
        for z in (-1, 1):
            yield 'cup', flat, wrist + [x * CUPS[0], -PLATE, z * CUPS[1]]


def export(folder, path, samples):
    import bpy
    links = {k: read(folder, k) for k in LINKS}
    s, mats = robot.stage(bpy, plain=True)
    s.cycles.samples, s.world.light_settings.distance = samples, 5
    mats['arm'] = mats['brushed'] = mats['ultra']
    open_, done = {}, []
    for k, r, at in posed(links):
        parts = [(p, (v @ r.T + at, f, n @ r.T)) for p, (v, f, n) in links[k]]
        o = robot.place(bpy, s, mats, k, parts)
        if k not in open_:
            o.data.color_attributes.new('AO', 'FLOAT_COLOR', 'POINT')
            open_[k] = None
            done.append((k, o))
    for k in ('barrel', 'rod'):
        open_[k] = np.ones(sum(len(m[0]) for _, m in links[k]))
    for k, o in done:
        o.data.color_attributes.active_color = o.data.color_attributes['AO']
        bpy.ops.object.select_all(action='DESELECT')
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
        c = np.empty(len(o.data.vertices) * 4, np.float32)
        o.data.color_attributes['AO'].data.foreach_get('color', c)
        open_[k] = c.reshape(-1, 4)[:, 0]
        if k == 'track':
            # Its front is long and flat, and has too few points to hold a shadow without smearing it. So every surface
            # there is one shade, and the deeper it lies, the darker.
            v, n = (np.concatenate([m[i] for _, m in links[k]]) for i in (0, 2))
            open_[k] = np.where(n[:, 2] > .85, np.clip(1 + (v[:, 2] + 5.2) * .55, .5, 1), open_[k])
    light = {k: (np.zeros((len(v), 3)), np.repeat(v[:, None], 3, 1)) for k, v in open_.items()}
    light = {k: robot.calmer(links[k], v) for k, v in light.items()}
    robot.write(path, links, light, NAMES)


if __name__ == '__main__':
    t = time.time()
    export(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'src/robot/arm.bin', int(os.environ.get('SAMPLES', 128)))
    print('done in', round(time.time() - t, 1), 's')
