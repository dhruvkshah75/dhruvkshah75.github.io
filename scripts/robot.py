"""Makes the robot of the second site.

    PYTHONPATH=folder-with-bpy python3 scripts/robot.py              writes src/robot/robot.bin
    PYTHONPATH=folder-with-bpy python3 scripts/robot.py look.png     only takes a picture of it

It needs Blender as a Python library (pip install bpy scikit-image scipy); the site itself does not. The two sides are
alike, so only the right one is stored. Blender also works out how much light reaches every point.

Lengths are about centimetres. The middle of the head is at 0; x goes right, y up and z toward the viewer.
Each group moves as one piece: the head, the faceplate on it, the two camera eyes behind it, the fan, the neck, the body.
"""
import json
import os
import struct
import sys
import time
import zlib
import numpy as np
from solid import *

PAINT = {'ultra': '#1d22c9', 'paper': '#eaf1ff', 'orange': '#ff5a1f', 'dark': '#0d1050', 'rubber': '#090b33', 'steel': '#cdd8ee', 'copper': '#ff9a5c',
         'glass': '#05062a', 'board': '#141a86', 'glow': '#ff5a1f', 'lens': '#05062a'}
FINE = float(os.environ.get('FINE', .11))
FACE_Y, EYE = -.3, np.array([4.15, .35, 4.0])


# --------------------------------------------------------------------------------------------- the head
def skull(p):
    q = p.copy()
    q[:, 0] /= 1 + .010 * p[:, 1]
    return superegg(q, (11.2, 9.3, 10.2), 2.7)


def ahead(z, d):
    """d for what lies in front; far outside for the rest."""
    return np.where(z > 0, d, 9)


def shell(p):
    x, y, z = p.T
    a = skull(p)
    d = most(a, -(a + .95), .15)
    d = most(d, -ahead(z, pane(x, y - FACE_Y, 9.25, 6.35, 3.6)), .3)
    d = most(d, -np.where(y < 0, np.hypot(x, z + .4) - 4.9, 9), .25)
    # Gaps between the panels: beside the stripe on top, around the ears, and along the jaw
    gap = np.where(y > -2, np.abs(x) - 2.26, 9)
    ring = np.maximum(np.abs(np.hypot(y - .3, z + .6) - 4.95) - .09, np.where(np.abs(x) > 6, -(a + .32), 9))
    jaw = np.maximum(np.abs(y + 5.2 + .12 * z) - .08, -(a + .3))
    return most(most(most(d, -gap, .16), -ring, .1), -jaw, .1)


def lining(p):
    """A dark layer under the gaps, so that nobody looks through them."""
    x, y, z = p.T
    a = skull(p)
    d = most(a + .5, -(a + .8), .1)
    round_face = ahead(z, most(pane(x, y - FACE_Y, 9.7, 6.8, 3.6), -pane(x, y - FACE_Y, 8.75, 5.85, 3.6), .1))
    over_top = np.maximum(np.maximum(np.abs(x) - 2.7, -1 - y), np.where(z > 0, -pane(x, y - FACE_Y, 8.75, 5.85, 3.6), -9))
    return most(d, np.minimum(round_face, over_top), .1)


def stripe(p):
    x, y, z = p.T
    a = skull(p)
    d = most(most(a - .06, -(a + .95), .2), np.abs(x) - 2.08, .2)
    d = most(d, -ahead(z, pane(x, y - FACE_Y, 9.25, 6.35, 3.6)), .3)
    return np.maximum(d, -2 - y)


def frame(p):
    x, y, z = p.T
    a, y = skull(p), y - FACE_Y
    d = most(most(a - .5, -(a + .7), .35), most(pane(x, y, 9.05, 6.15, 3.6), -pane(x, y, 7.95, 5.05, 3.6), .35), .35)
    return ahead(z, d)


def seal(p):
    x, y, z = p.T
    a, y = skull(p), y - FACE_Y
    return ahead(z, most(most(a - .42, -(a + .5), .12), most(pane(x, y, 8.02, 5.12, 3.6), -pane(x, y, 7.72, 4.82, 3.6), .1), .12))


def visor(p):
    x, y, z = p.T
    a, y = skull(p), y - FACE_Y
    return ahead(z, most(most(a - .22, -(a + .45), .2), pane(x, y, 8.3, 5.4, 3.6), .06))


def front(x, y, out=0.0, shape=skull):
    """How far forward a surface is at a spot, seen from the front."""
    x, y = np.atleast_1d(np.asarray(x, float)), np.atleast_1d(np.asarray(y, float))
    z = np.full_like(x, 12.0)
    for _ in range(60):
        z -= (shape(np.stack([x, y, z], 1)) - out) * .8
    return z


def oval(cx, cy, w, h, out=.27, n=2.6, rings=7, around=40, shape=skull, spin=0.):
    """A rounded patch that follows the curve of a surface."""
    a = np.linspace(0, 2 * np.pi, around, endpoint=False)
    c, s = np.cos(a), np.sin(a)
    ux, uy = np.sign(c) * np.abs(c) ** (2 / n) * w, np.sign(s) * np.abs(s) ** (2 / n) * h
    ux, uy = ux * np.cos(spin) - uy * np.sin(spin), ux * np.sin(spin) + uy * np.cos(spin)
    v = np.concatenate([np.stack([cx + ux * q, cy + uy * q], 1) for q in np.linspace(1, 0.001, rings)])
    v = np.c_[v, front(v[:, 0], v[:, 1], out, shape)]
    n_ = slope(shape, v)
    n_ /= np.linalg.norm(n_, axis=1)[:, None]
    return v, wound(v, grid(rings, around), n_), n_


def slot(cx, cy, w, h, shape, spin=0.):
    """A dark opening with a rounded rim."""
    a = np.linspace(0, 2 * np.pi, 21)[:-1]
    c, s = np.cos(a), np.sin(a)
    x, y = np.sign(c) * np.abs(c) ** .5 * w, np.sign(s) * np.abs(s) ** .5 * h
    x, y = cx + x * np.cos(spin) - y * np.sin(spin), cy + x * np.sin(spin) + y * np.cos(spin)
    line = np.stack([x, y, front(x, y, .02, shape)], 1)
    return [('rubber', oval(cx, cy, w, h, .05, 4, 3, 16, shape, spin)), ('dark', tube(np.r_[line, line[:1]], .085, 5, 25, caps=False))]


def ear():
    at, out = (0, .3, -.6), []
    out.append(('paper', turned([(3.0, 8.8), (4.4, 8.8), (4.4, 11.0), (3.9, 11.55), (3.05, 11.55), (3.05, 10.9)], 40, 'x', at, radii=[0, 0, .45, .3, .15, 0])))
    out.append(('orange', turned([(3.05, 10.8), (3.05, 11.95), (2.6, 11.95), (2.6, 11.2)], 40, 'x', at, radii=.18)))
    out.append(('ultra', turned([(2.6, 11.2), (2.6, 12.35), (2.0, 12.85), (.001, 12.95)], 40, 'x', at, radii=[0, .35, .7, 0])))
    out.append(('steel', turned([(1.05, 12.7), (1.05, 13.15), (.001, 13.15)], 24, 'x', at, radii=.12)))
    out.append(('glow', turned([(.5, 13.1), (.5, 13.24), (.001, 13.24)], 20, 'x', at, radii=.06)))
    for k in range(6):
        t = np.pi / 6 + k * np.pi / 3
        out.append(('steel', turned([(.26, 11.4), (.26, 11.68), (.001, 11.68)], 10, 'x', (0, at[1] + 3.5 * np.cos(t), at[2] + 3.5 * np.sin(t)), radii=.08)))
    # The antenna leans outward and back a little.
    lean = [(2, -.2), (0, -.22)]
    base = np.array([10.35, 4.1, -.9])
    for paint, line, r, k in (('dark', [(.95, -.6), (.95, .9), (.7, 1.3), (.001, 1.3)], .2, 20), ('steel', [(.22, 1.2), (.22, 6.3)], 0, 10), ('orange', [(.001, 5.9), (.62, 5.95), (.78, 6.65), (.62, 7.35), (.001, 7.45)], .35, 20)):
        out.append((paint, move(turned(line, k, radii=r or None), base, lean)))
    return out


def strip(points, w=.13, z=2.86):
    """A line on the circuit board."""
    out = []
    for (x0, y0), (x1, y1) in zip(points[:-1], points[1:]):
        d = np.array([x1 - x0, y1 - y0], float)
        l = np.linalg.norm(d)
        d /= l
        s = np.array([-d[1], d[0]]) * w / 2
        a, b = np.array([x0, y0]) - d * w * .2, np.array([x1, y1]) + d * w * .2
        v = np.array([[*(a - s), z], [*(b - s), z], [*(b + s), z], [*(a + s), z]])
        out.append((v, np.array([[0, 1, 2], [0, 2, 3]]), np.tile([0, 0, 1.0], (4, 1))))
    return out


def slab(outline, z0, z1, r=.12):
    """A flat plate with a convex outline."""
    p = np.asarray(outline, float)
    d = np.roll(p, -1, 0) - np.roll(p, 1, 0)
    o = np.stack([d[:, 1], -d[:, 0]], 1)
    o /= np.linalg.norm(o, axis=1)[:, None]
    if (o * (p - p.mean(0))).sum() < 0:
        o = -o
    rows = profile([(0, z0), (0, z1), (-r * 2, z1)], [0, r, 0], arc=3, step=5)
    k = len(p)
    v = np.concatenate([np.c_[p + o * a, np.full(k, b)] for a, b, _, _ in rows])
    n = np.concatenate([np.c_[o * c, np.full(k, e)] for _, _, c, e in rows])
    f = grid(len(rows), k)
    m = len(v)
    v, n = np.r_[v, v[-k:], [[*p.mean(0), z1]]], np.r_[n, np.tile([0, 0, 1.0], (k + 1, 1))]
    f = np.r_[f, np.stack([m + np.arange(k), m + (np.arange(k) + 1) % k, np.full(k, m + k)], 1)]
    return v, wound(v, f, n), n


def inside():
    """What the faceplate hides: a circuit board with a processor, coolers, wires and the sockets of the eyes."""
    a = np.linspace(0, 2 * np.pi, 72, endpoint=False)
    c, s = np.cos(a), np.sin(a)
    out = [('board', slab(np.stack([np.sign(c) * np.abs(c) ** (2 / 3.6) * 9.3, np.sign(s) * np.abs(s) ** (2 / 3.6) * 6.5 + FACE_Y], 1), 2.3, 2.8))]
    # Lines from the processor to everything else, the same on both sides
    lines = [[(1.4, -2.6), (2.1, -1.9), (2.1, -.4)], [(1.0, -1.9), (1.0, 1.2), (1.9, 2.1)], [(.5, -1.9), (.5, 2.0)], [(2.2, -3.0), (4.6, -3.0), (5.4, -3.8), (7.6, -3.8)], [(2.2, -3.4), (4.4, -3.4), (5.2, -4.2), (7.2, -4.2)],
             [(2.2, -3.8), (4.2, -3.8), (5.0, -4.6), (6.6, -4.6)], [(2.2, -4.2), (4.0, -4.2), (4.8, -5.0), (6.0, -5.0)], [(1.4, -5.0), (1.8, -5.4), (4.2, -5.4), (4.7, -5.9)], [(.9, -5.0), (.9, -5.6), (1.3, -6.0), (3.4, -6.0)],
             [(7.5, -3.4), (7.5, .4), (8.1, 1.0), (8.1, 2.4)], [(7.9, -3.0), (7.9, -.2), (8.5, .4), (8.5, 1.6)], [(7.4, 1.6), (7.4, 3.0), (6.6, 3.8), (4.6, 3.8)], [(7.8, 2.8), (6.4, 4.4), (3.6, 4.4)], [(2.6, 3.4), (3.4, 4.2), (3.4, 5.6)], [(2.2, 5.6), (6.0, 5.6), (7.6, 4.0)]]
    for l in lines:
        out += [('copper', m) for m in both(*strip(l))]
        for q in (l[0], l[-1]):
            out += [('copper', m) for m in both(turned([(.17, 2.84), (.17, 2.9), (.001, 2.9)], 10, 'z', (q[0], q[1], 0)))]
    # Processor
    out += [('dark', block((3.9, 2.9, .35), (0, -3.45, 2.95), .08)), ('steel', block((2.7, 1.9, .5), (0, -3.45, 3.25), .14)), ('glow', block((1.5, .16, .06), (0, -3.95, 3.5), .02))]
    for k in range(9):
        out += [('copper', block((.16, .3, .12), (-1.6 + k * .4, y, 2.86), .03)) for y in (-1.9, -5.0)]
    # Memory, coolers, capacitors and small parts
    for m in range(3):
        out += [('dark', q) for q in both(block((.42, 2.0, .75), (3.0 + m * .62, -2.05 - .0 * m, 3.15), .06))]
        out += [('orange', q) for q in both(block((.44, 1.7, .16), (3.0 + m * .62, -2.05, 3.58), .04))]
    for k in range(6):
        out += [('steel', q) for q in both(block((.14, 1.5, 1.0), (4.4 + k * .34, 4.85, 3.3), .03))]
    out += [('steel', q) for q in both(block((2.1, 1.6, .2), (5.25, 4.85, 2.9), .05))]
    for x, y, r, h in [(8.1, -1.5, .42, 1.0), (8.1, -2.5, .42, 1.0), (7.3, 3.2, .36, .8), (1.75, -1.0, .34, .8), (2.9, 5.2, .3, .7)]:
        out += [('ultra', q) for q in both(turned([(r, 2.8), (r, 2.8 + h), (.001, 2.8 + h)], 16, 'z', (x, y, 0), radii=.08))]
        out += [('steel', q) for q in both(turned([(r * .72, 2.8 + h), (r * .72, 2.84 + h), (.001, 2.84 + h)], 16, 'z', (x, y, 0), radii=.02))]
    for x, y, w, t in [(6.6, -2.3, .9, .5), (6.3, -5.4, 1.4, .8), (2.6, -5.0, .7, .5), (8.3, 2.9, .5, .9), (.0, 1.4, .7, .7), (5.6, -3.1, .4, .3), (6.9, -.0, .0, .0)]:
        if w:
            out += [('dark', q) for q in (both(block((w, t, .34), (x, y, 2.95), .06)) if x else [block((w, t, .34), (x, y, 2.95), .06)])]
    for x, y in [(7.0, -5.2), (7.5, -4.85), (8.6, -.6), (3.5, -4.75), (4.0, -4.75)]:
        out += [('paper', q) for q in both(block((.3, .18, .16), (x, y, 2.88), .03))]
    for x, y in [(7.2, -2.9), (3.2, 2.9)]:
        out += [('glow', q) for q in both(block((.26, .26, .2), (x, y, 2.9), .05))]
    # Sockets for the eyes
    x, y, _ = EYE
    out += [('steel', q) for q in both(turned([(3.15, 2.8), (3.15, 4.5), (2.95, 4.9), (2.62, 4.9), (2.62, 3.1)], 40, 'z', (x, y, 0), radii=.16))]
    out += [('dark', q) for q in both(turned([(3.4, 2.8), (3.4, 3.4), (3.1, 3.5)], 40, 'z', (x, y, 0), radii=.1))]
    for k in range(6):
        t = k * np.pi / 3
        out += [('dark', q) for q in both(turned([(.17, 4.8), (.17, 5.0), (.001, 5.0)], 8, 'z', (x + 2.79 * np.cos(t), y + 2.79 * np.sin(t), 0), radii=.05))]
    # Wires
    for paint, r, line in [('orange', .17, [(1.5, -2.3, 3.0), (1.7, -1.6, 4.0), (2.0, -.9, 4.3), (2.5, -.6, 3.6)]), ('orange', .17, [(1.1, -2.3, 3.0), (1.1, -1.2, 4.3), (1.5, -.1, 4.5), (1.9, .3, 3.8)]),
                           ('paper', .15, [(6.4, -1.9, 3.4), (7.0, -2.8, 4.3), (7.6, -3.6, 4.1), (8.2, -4.2, 3.0)]), ('orange', .15, [(6.0, -2.3, 3.4), (6.4, -3.2, 4.4), (6.8, -4.0, 4.3), (7.2, -4.5, 3.0)]),
                           ('paper', .15, [(2.4, 2.4, 3.4), (1.9, 3.0, 4.2), (1.9, 3.9, 4.3), (2.0, 4.7, 3.1)])]:
        out += [(paint, q) for q in both(tube(line, r, 7, 16))]
    out.append(('dark', turned([(2.05, 2.8), (2.05, 3.8), (1.8, 3.9), (1.68, 3.8), (1.68, 2.9)], 32, 'z', (0, 4.0, 0), radii=.08)))
    return out


def eye():
    """A camera that can look around. It turns about its own middle, which is at 0 here."""
    z = -EYE[2]
    return [('dark', turned([(2.42, 3.3 + z), (2.42, 5.9 + z), (2.2, 6.2 + z), (1.92, 6.2 + z), (1.8, 5.6 + z)], 32, 'z', radii=.14)),
            ('orange', turned([(2.44, 5.0 + z), (2.52, 5.05 + z), (2.52, 5.4 + z), (2.44, 5.45 + z)], 32, 'z', radii=.03)),
            ('steel', turned([(1.93, 6.15 + z), (1.93, 6.3 + z), (1.76, 6.3 + z), (1.7, 5.7 + z)], 32, 'z', radii=.05)),
            ('glow', turned([(1.45, 5.62 + z), (1.05, 5.5 + z)], 32, 'z')),
            ('lens', turned([(1.76, 5.5 + z), (1.46, 5.6 + z)], 32, 'z')), ('lens', turned([(1.05, 5.5 + z), (.7, 5.2 + z), (.001, 5.1 + z)], 32, 'z'))]


def fan():
    out = [('orange', turned([(.55, -.35), (.55, .5), (.001, .55)], 20, 'z', radii=.15))]
    for k in range(7):
        b = block((.62, 1.15, .07), (0, 0, 0), .03, .6, 1)
        out.append(('paper', move(move(b, (0, 1.05, .05)), spin=[(2, k * 2 * np.pi / 7)])))
    return out


# ------------------------------------------------------------------------------------- neck and body
def neck():
    y = np.linspace(-8.2, -14.9, 50)
    t = (y + 8.2) / 6.7 * -7 * 2 * np.pi
    r, dr = 3.55 + .36 * np.cos(t), -.36 * np.sin(t) * -7 * 2 * np.pi / 6.7
    k = np.hypot(1, dr)
    out = [('rubber', turned(None, 32, rows=np.stack([r, y, 1 / k, -dr / k], 1)))]
    rod = lambda a, b, r, n=14: tube([np.array(a) + (np.array(b) - a) * s for s in (0, .33, .67, 1)], r, n, 7)
    a, b = np.array([4.9, -7.4, .9]), np.array([6.1, -15.2, 1.1])
    m = a + (b - a) * .5
    out += [('steel', q) for q in both(rod(a, b, .36))]
    out += [('orange', q) for q in both(rod(m, b, .62))]
    out += [('dark', q) for q in both(rod(m + (a - m) * .1, m - (a - m) * .04, .74))]
    out += [('dark', q) for q in both(turned([(.001, -.85), (.8, -.3), (.8, .3), (.001, .85)], 18, at=tuple(a + [0, .1, 0]), radii=.5))]
    for x, z, s in ((2.5, -2.9, 1.0), (1.0, -3.5, .8)):
        out += [('orange' if s == 1 else 'paper', q) for q in both(tube([(x, -8.2, z), (x + 2.3 * s, -10.4, z - .9), (x + 2.6 * s, -12.9, z - .8), (x + 1.4 * s, -15.4, z)], .3, 8, 20))]
    return out


CHEST = np.array([0, -28.4, -1.2])


def torso_(p):
    return superegg(p, (13.0, 13.4, 9.2), 2.7, CHEST)


def torso(p):
    x, y, z = p.T
    a = torso_(p)
    d = most(a, -np.where(y > -26, np.hypot(x, z + .4) - 5.4, 9), .3)
    d = most(d, -np.maximum(ahead(z, pane(x, y + 25.6, 7.35, 8.4, 4.2)), -(a + .7)), .25)
    return most(d, -np.maximum(np.abs(np.abs(x) - 11.1) - .08, -(a + .3)), .1)


def plate(p):
    x, y, z = p.T
    a = torso_(p)
    d = most(most(a - .42, -(a + .8), .4), pane(x, y + 25.6, 7.15, 8.2, 4.2), .4)
    # A round seat for the core, and a line across
    d = most(d, -(np.hypot(x, y + 22.3) - 2.95), .15)
    d = most(d, -np.maximum(np.abs(y + 27.2) - .07, -(a + .05)), .1)
    return ahead(z, d)


def cap(p):
    x, y, z = p.T
    q = np.stack([np.abs(x), y, z], 1)
    a = superegg(q, (4.7, 5.4, 5.9), 2.7, (15.7, -21.3, -1.2))
    d = most(a, -23.4 - y + .12 * (np.abs(x) - 15.7), .3)
    return most(d, -np.maximum(np.abs(np.abs(x) - 17.4) - .08, -(a + .25)), .1)


def body():
    out = [('paper', turned([(6.75, -16.4), (6.75, -14.75), (6.2, -14.2), (5.2, -14.2), (4.7, -14.9), (4.7, -16.4)], 64, at=(0, 0, -.4), radii=[0, .4, .3, .35, .3, 0])),
           ('orange', turned([(7.05, -16.9), (7.05, -16.05), (6.6, -15.9)], 64, at=(0, 0, -.4), radii=.18))]
    # The core: a ring of light under glass
    tilt = [(0, -.16)]
    at = (0, -22.3, 7.05)
    for paint, line, r in [('dark', [(2.85, -.8), (2.85, .8), (2.5, 1.05), (2.2, .75)], .14), ('glow', [(2.2, .72), (1.72, .72)], None), ('dark', [(1.72, .6), (1.72, .95), (1.45, 1.05), (1.3, .9)], .08), ('glass', [(1.32, .85), (.9, 1.1), (.001, 1.2)], [0, .8, 0]), ('steel', [(3.02, -.6), (3.02, .42), (2.8, .5)], .08)]:
        out.append((paint, move(turned(line, 48, 'z', radii=r), at, tilt)))
    for k in range(3):
        out.append(('glow' if k == 0 else 'dark', block((.9, .34, .3), (-1.2 + k * 1.2, -28.6, 8.35), .1)))
    for sx in (-1, 1):
        for y in (-18.7, -26.2):
            z = 7.0 if y > -20 else 8.05
            out.append(('steel', turned([(.33, -.3), (.33, .2), (.001, .2)], 12, 'z', (sx * 6.0 if y < -20 else sx * 5.4, y, z - .1), radii=.08)))
    for k in range(4):
        out += [(p, q) for p, m in slot(9.25, -21.5 - k * 1.3, 1.0, .26, torso_, -.26) for q in both(m)]
    # Shoulders and arms
    out += [('dark', q) for q in both(turned([(.001, -4.0), (4.0, -2.2), (4.0, 2.2), (.001, 4.0)], 24, at=(14.4, -22.6, -1.2), radii=3.2))]
    out += [('orange', q) for q in both(turned([(3.4, -.5), (3.75, -.4), (3.75, .4), (3.4, .5)], 32, at=(15.9, -25.4, -1.2), radii=.15))]
    y = np.linspace(-25.8, -29.4, 29)
    t = (y + 25.8) / 3.6 * -4 * 2 * np.pi
    r, dr = 2.75 + .26 * np.cos(t), -.26 * np.sin(t) * -4 * 2 * np.pi / 3.6
    k = np.hypot(1, dr)
    out += [('rubber', q) for q in both(turned(None, 26, rows=np.stack([r, y, 1 / k, -dr / k], 1), at=(16.1, 0, -1.2)))]
    out += [('paper', q) for q in both(turned([(3.35, -46), (3.35, -29.5), (2.6, -29.2)], 32, at=(16.2, 0, -1.2), radii=[0, .35, 0], step=1.5))]
    return out


class Thin(tuple):
    """A mesh that still knows the shape it came from, and how many triangles half of it may have in the end."""
    def __new__(cls, mesh, f, keep):
        m = super().__new__(cls, mesh)
        m.f, m.keep = f, keep
        return m


def build():
    """All groups: a list of (paint, mesh) for each."""
    t = time.time()
    def n(f, box, k=1.0, keep=1500):
        v, t, m = net(f, *box, FINE * k)
        return Thin((v, t, m), f, keep)
    head = ((-12.2, -10.2, -11.2), (12.2, 10.6, 11.2))
    face = ((-10, -7.4, 0), (10, 7.2, 11.6))
    groups = {
        'head': [('ultra', n(shell, head, 1, 5600)), ('paper', n(stripe, ((-2.8, -2.2, -11.2), (2.8, 10.4, 11.2)), 1, 600)), ('rubber', n(lining, head, 1.6, 700)), *[(p, q) for p, m in ear() for q in both(m)], *[s for k in range(-2, 3) for s in slot(k * .8, -7.6, .17, .7, skull)]],
        'inside': inside(),
        'face': [('paper', n(frame, face, 1, 2400)), ('orange', n(seal, face, .8, 900)), ('glass', n(visor, face, 1.4, 700)),
                 *[('steel', turned([(.24, -.2), (.24, .1), (.001, .1)], 10, 'z', (x, y + FACE_Y, front(x, y + FACE_Y, .5)[0] - .02), radii=.06)) for x in (-6.6, 6.6) for y in (-5.05, 5.05)],
                 ('dark', turned([(.42, -.3), (.42, .1), (.3, .16), (.001, .16)], 16, 'z', (0, 5.55 + FACE_Y, front(0, 5.55 + FACE_Y, .5)[0]), radii=.05)), ('glow', turned([(.16, .1), (.16, .2), (.001, .2)], 10, 'z', (0, 5.55 + FACE_Y, front(0, 5.55 + FACE_Y, .5)[0]), radii=.04))],
        'eye': eye(), 'fan': fan(), 'neck': neck(),
        'body': [('ultra', n(torso, ((-14, -46, -11.4), (14, -13, 9.4)), 1, 3800)), ('paper', n(plate, ((-8, -36, 0), (8, -16, 9.6)), 1, 1700)),
                 ('ultra', n(cap, ((10, -27.5, -8), (21, -15, 6)), 1.1, 1200)), *body()],
    }
    print('built in', round(time.time() - t, 1), 's:', sum(len(m[1]) for g in groups.values() for _, m in g), 'triangles')
    return groups


# ----------------------------------------------------------------------------------------- a picture of it
def linear(colour):
    c = np.array([int(colour[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return tuple(np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4))


def pose(groups, yaw=0., pitch=0., lift=0., gaze=(0, 0)):
    """The meshes in place, for the head turned by some angles and the faceplate lifted by a share of its way."""
    out = []
    hinge = np.array([0, 1.2, -1.0])
    spin = [(0, -pitch), (1, yaw)]
    neck_at = np.array([0, -8.0, -.5])

    def head(m):
        v, f, n = m
        return move((v - neck_at, f, n), neck_at, spin)
    for paint, m in groups['head'] + groups['inside']:
        out.append((paint, head(m)))
    for paint, (v, f, n) in groups['face']:
        # It comes forward first, swings up in a wide circle, and settles on top of the head.
        go, up = np.interp(lift, [0, .22, .7, 1], [0, 1.5, 1.5, -1.9]), lift * np.radians(84)
        q = move((v - hinge + [0, 0, go], f, n), hinge, [(0, -up)])
        out.append((paint, head(q)))
    for sx in (-1, 1):
        for paint, m in groups['eye']:
            out.append((paint, head(move(m, EYE * [sx, 1, 1], [(0, -gaze[1]), (1, gaze[0])]))))
    for paint, m in groups['fan']:
        out.append((paint, head(move(m, (0, 4.0, 3.4)))))
    for g in ('neck', 'body'):
        out += groups[g]
    out += [('ultra', mirrored(tuple(m))) for p, m in groups['body'] if getattr(m, 'f', None) is cap]
    if lift < .05:
        for sx in (-1, 1):
            out.append(('glow', head(oval(sx * 3.5 + gaze[0] * 2.2, FACE_Y + .35 + gaze[1] * 2, 1.35, 1.95))))
    return out


LAMPS = [((0, 74, 70), 86, 40, 88000, (1, 1, 1))]
for _x in (-1, 1):
    LAMPS += [((_x * 92, 14, 26), 16, 84, 30000, (.9, .95, 1)), ((_x * 50, 30, -70), 40, 60, 42000, (.75, .85, 1))]
SKY = .42


def stage(bpy, plain=False):
    """An empty scene with the lamps, the glow of the page, and the materials."""
    from mathutils import Vector
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine, s.view_settings.view_transform = 'CYCLES', 'Standard'
    s.cycles.max_bounces, s.cycles.glossy_bounces = 6, 4
    mats = {}
    for k, c in PAINT.items():
        m = mats[k] = bpy.data.materials.new(k)
        m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF'].inputs
        b['Base Color'].default_value = (*linear(c), 1)
        if plain:
            b['Roughness'].default_value, b['Specular IOR Level'].default_value = 1, 0
            continue
        b['Metallic'].default_value = float(k in ('steel', 'copper'))
        b['Roughness'].default_value = {'ultra': .38, 'paper': .4, 'orange': .36, 'dark': .42, 'rubber': .62, 'steel': .24, 'copper': .3, 'glass': .06, 'board': .5, 'glow': .5, 'lens': .05}[k]
        b['Coat Weight'].default_value = {'ultra': 1, 'paper': .8, 'orange': .9, 'glass': 1, 'lens': 1}.get(k, 0)
        b['Coat Roughness'].default_value = .06
        if k == 'glow':
            b['Emission Color'].default_value, b['Emission Strength'].default_value = (*linear('#ff5a1f'), 1), 1.6
    for p, w, h, power, colour in LAMPS:
        l = bpy.data.lights.new('lamp', 'AREA')
        l.shape, l.size, l.size_y, l.energy, l.color = 'RECTANGLE', w, h, power, colour
        o = bpy.data.objects.new('lamp', l)
        o.location = across(p)
        o.rotation_euler = (Vector(across((0, -8, 0))) - o.location).to_track_quat('-Z', 'Y').to_euler()
        s.collection.objects.link(o)
    w = s.world = bpy.data.worlds.new('page')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (*linear('#c3d9ff'), 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = SKY
    return s, mats


def across(q):
    """From here to Blender, where z points up."""
    return (q[0], -q[2], q[1])


def place(bpy, s, mats, name, parts):
    """One object out of several (paint, mesh)."""
    v, f, n = merge([m for _, m in parts])
    me = bpy.data.meshes.new(name)
    me.from_pydata((v[:, [0, 2, 1]] * [1, -1, 1]).tolist(), [], f.tolist())
    me.shade_smooth()
    me.normals_split_custom_set_from_vertices((n[:, [0, 2, 1]] * [1, -1, 1]).tolist())
    paints = sorted({p for p, _ in parts})
    for p in paints:
        me.materials.append(mats[p])
    me.polygons.foreach_set('material_index', np.concatenate([np.full(len(m[1]), paints.index(p)) for p, m in parts]).astype(np.int32))
    o = bpy.data.objects.new(name, me)
    s.collection.objects.link(o)
    return o


def shoot(path, meshes, size=(900, 760), samples=48, tall=47., mid=-9.5, pitch=3., fov=18.):
    import bpy
    from mathutils import Vector
    s, mats = stage(bpy)
    place(bpy, s, mats, 'robot', meshes)
    s.cycles.samples, s.cycles.use_denoising, s.render.film_transparent = samples, True, True
    s.render.resolution_x, s.render.resolution_y = size
    c = bpy.data.cameras.new('camera')
    c.sensor_fit, c.sensor_height, c.clip_end = 'VERTICAL', 24, 3000
    c.lens = 12 / np.tan(np.radians(fov / 2))
    o = bpy.data.objects.new('camera', c)
    s.collection.objects.link(o)
    s.camera = o
    far, b = tall / 2 / np.tan(np.radians(fov / 2)), np.radians(pitch)
    o.location = across((0, mid + np.sin(b) * far, np.cos(b) * far))
    o.rotation_euler = (Vector(across((0, mid, 0))) - o.location).to_track_quat('-Z', 'Y').to_euler()
    s.render.filepath = os.path.abspath(path)
    bpy.ops.render.render(write_still=True)


# ------------------------------------------------------------------------------------ the file for the site
def thinned(bpy, mesh):
    """Half of a melted shape with few triangles, whose points and normals still lie exactly on the shape."""
    v, f, n = halved(mesh)
    me = bpy.data.meshes.new('thin')
    me.from_pydata(v.tolist(), [], f.tolist())
    o = bpy.data.objects.new('thin', me)
    bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new('thin', 'DECIMATE')
    m.ratio, m.use_collapse_triangulate = min(1, mesh.keep / len(f)), True
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    v = np.array([p.co for p in e.vertices], np.float32)
    f = np.array([p.vertices[:] for p in e.polygons])
    bpy.data.objects.remove(o)
    middle = np.abs(v[:, 0]) < .02
    g = slope(mesh.f, v)
    v = v - g / np.maximum((g * g).sum(1), .04)[:, None] * np.clip(mesh.f(v), -.05, .05)[:, None]
    v[middle, 0] = 0
    g = slope(mesh.f, v)
    g[middle, 0] = 0
    g /= np.maximum(np.linalg.norm(g, axis=1), 1e-6)[:, None]
    v, f, g = tidy(v.astype(float), wound(v, f, g), g.astype(float))
    # Even triangles, so that the light, which is kept in the points, is even too
    for _ in range(3):
        v, f, g = split(v, f, g, mesh.f, 1.5)
    return v, wound(v, f, g), g


def split(v, f, n, shape, long):
    """Halves edges that are too long. If there is a shape, the new points are moved onto it."""
    e = np.sort(np.stack([f, np.roll(f, -1, 1)], -1).reshape(-1, 2), 1)
    edges, which = np.unique(e, axis=0, return_inverse=True)
    which = which.reshape(-1, 3)
    cut = np.linalg.norm(v[edges[:, 0]] - v[edges[:, 1]], axis=1) > long
    if not cut.any():
        return v, f, n
    new = np.full(len(edges), -1)
    new[cut] = len(v) + np.arange(cut.sum())
    m = v[edges[cut]].mean(1).astype(np.float32)
    g = n[edges[cut]].mean(1)
    if shape:
        middle = m[:, 0] < 1e-6
        for _ in range(2):
            g = slope(shape, m)
            m = m - g / np.maximum((g * g).sum(1), .04)[:, None] * np.clip(shape(m), -.1, .1)[:, None]
            m[middle, 0] = 0
        g = slope(shape, m)
        g[middle, 0] = 0
    g /= np.maximum(np.linalg.norm(g, axis=1), 1e-6)[:, None]
    out = []
    for (a, b, c), (x, y, z) in zip(f, new[which]):
        k = int(x >= 0) + 2 * int(y >= 0) + 4 * int(z >= 0)
        out += {0: [(a, b, c)], 1: [(a, x, c), (x, b, c)], 2: [(a, b, y), (a, y, c)], 4: [(a, b, z), (z, b, c)], 3: [(x, b, y), (a, x, y), (a, y, c)], 6: [(y, c, z), (a, b, y), (a, y, z)],
                5: [(a, x, z), (x, b, c), (x, c, z)], 7: [(a, x, z), (x, b, y), (z, y, c), (x, y, z)]}[k]
    return np.r_[v, m], np.array(out), np.r_[n, g]


def seen(mesh, reach):
    """Without the triangles that face away however the part turns (reach: by how many degrees it may turn)."""
    v, f, n = mesh
    m = n[f]
    away = np.degrees(np.arctan2(np.abs(m[:, :, 0]), m[:, :, 2]))
    steep = np.abs(m[:, :, 1]) > .82
    return tidy(v, f[((away < 90 + reach) | steep).any(1)], n)


def buried(mesh):
    """Without the inner side of the shell behind the circuit board."""
    v, f, n = mesh
    deep = (skull(v) < -.55) & (v[:, 2] < 1.6)
    return tidy(v, f[~deep[f].all(1)], n)


GROUPS = ['body', 'neck', 'head', 'face', 'inside', 'eye', 'fan']


def export(path, samples=192):
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    groups, half = build(), {}
    for k in GROUPS:
        half[k] = [(p, thinned(bpy, m) if hasattr(m, 'keep') else m if k in ('eye', 'fan') else halved(m)) for p, m in groups[k]]
        if k == 'head':
            half[k] = [(p, m if p == 'rubber' else buried(m)) for p, m in half[k]]
        reach = {'body': 16, 'neck': 45, 'head': 48, 'face': 180, 'inside': 48}.get(k, 60)
        half[k] = [(p, seen(m, reach)) for p, m in half[k] if len(m[1])]
        half[k] = [(p, m) for p, m in half[k] if len(m[1])]
    light = {}
    # The light for what is seen with the faceplate closed, then for what it hides
    for names, lift in (('body', 'neck', 'head', 'face'), 0.), (('inside', 'eye', 'fan'), 1.):
        s, mats = stage(bpy, plain=True)
        s.cycles.samples, s.world.light_settings.distance = samples, 6
        hinge, wanted = np.array([0, 1.2, -1.0]), []
        for k in GROUPS:
            parts = half[k]
            if k == 'face' and lift:
                parts = [(p, move((v - hinge + [0, 0, -1.9], f, n), hinge, [(0, -np.radians(84))])) for p, (v, f, n) in parts]
            if k == 'eye':
                parts = [(p, move(m, EYE)) for p, m in parts]
            if k == 'fan':
                parts = [(p, move(m, (0, 4.0, 3.4))) for p, m in parts]
            # Bolts and other small things take light but throw no shadow, or they would leave smudges around them.
            small = [np.ptp(m[0], 0).max() < 1.3 and k != 'inside' for _, m in parts]
            for tiny in (False, True):
                some = [q for q, t in zip(parts, small) if t == tiny]
                if not some:
                    continue
                o = place(bpy, s, mats, f'{k} {tiny}', some)
                o.visible_shadow = o.visible_diffuse = not tiny
                if k != 'fan' and not tiny:
                    place(bpy, s, mats, f'{k} left', [(p, mirrored(m)) for p, m in some])
                if k in names:
                    wanted.append((k, tiny, o.name))
                    for kind in ('DIFFUSE', 'AO'):
                        o.data.color_attributes.new(kind, 'FLOAT_COLOR', 'POINT')
            if k in names:
                light[k] = [np.zeros((sum(len(m[0]) for _, m in parts), 3)) for _ in range(2)], np.repeat(small, [len(m[0]) for _, m in parts])
        for k, tiny, name in wanted:
            o = bpy.data.objects[name]
            for kind, into, options in (('DIFFUSE', 0, dict(pass_filter={'DIRECT', 'INDIRECT'})), ('AO', 1, {})):
                o.data.color_attributes.active_color = o.data.color_attributes[kind]
                bpy.ops.object.select_all(action='DESELECT')
                o.select_set(True)
                bpy.context.view_layer.objects.active = o
                bpy.ops.object.bake(type=kind, target='VERTEX_COLORS', **options)
                c = np.empty(len(o.data.vertices) * 4, np.float32)
                o.data.color_attributes[kind].data.foreach_get('color', c)
                light[k][0][into][light[k][1] == tiny] = c.reshape(-1, 4)[:, :3]
    light = {k: calmer(half[k], v[0]) for k, v in light.items()}
    write(path, half, light)


def calmer(parts, light):
    """Evens out the grain of the measured light a little, along the edges of the triangles."""
    v, f, _ = merge([m for _, m in parts])
    e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]
    e = np.r_[e, e[:, ::-1]]
    out = []
    for c in light:
        for _ in range(2):
            total, count = np.zeros_like(c), np.zeros(len(c))
            w = 1 / (.3 + np.linalg.norm(v[e[:, 0]] - v[e[:, 1]], axis=1))
            np.add.at(total, e[:, 0], c[e[:, 1]] * w[:, None])
            np.add.at(count, e[:, 0], w)
            c = np.where(count[:, None] > 0, c * .6 + total / np.maximum(count, 1e-9)[:, None] * .4, c)
        out.append(c)
    return out


def write(path, half, light, names=tuple(PAINT)):
    """The layout is explained in src/robot/model.ts, which reads it. `names` are the paints, in the order of colours.ts."""
    head, planes = [], []
    for k in half:
        v, f, n = merge([m for _, m in half[k]])
        paint = np.concatenate([np.full(len(m[0]), names.index(p)) for p, m in half[k]])
        # Points in the order in which the triangles use them, so that neighbours in the file are neighbours in space
        _, first = np.unique(f, return_index=True)
        order = f.reshape(-1)[np.sort(first)]
        back = np.empty(len(v), int)
        back[order] = np.arange(len(order))
        f, v, n, paint, light_, open_ = back[f], v[order], n[order], paint[order], light[k][0][order], light[k][1][order, 0]
        unit = np.abs(v).max() / 32767
        # The normal as two bytes: folded onto an octahedron and flattened
        n = np.where(np.abs(n).sum(1, keepdims=True) > 1e-6, n, [0, 0, 1])
        q = n / np.abs(n).sum(1)[:, None]
        fold = (1 - np.abs(q[:, [1, 0]])) * np.where(q[:, :2] >= 0, 1, -1)
        q = np.where(q[:, 2:] < 0, fold, q[:, :2])
        assert len(v) < 65536
        # Only the step from one point to the next is kept, low and high bytes apart. That packs far better.
        for c in np.round(v / unit).astype(np.int64).T:
            d = np.diff(c, prepend=0)
            d = np.where(d >= 0, d * 2, -d * 2 - 1).astype(np.uint32)
            planes += [d & 255, d >> 8 & 255, d >> 16]
        for c in [*np.round(q * 127).astype(np.int64).T, np.round(np.clip(open_, 0, 1) * 255).astype(np.int64), paint, *np.round(np.sqrt(np.clip(light_ / 2, 0, 1)) * 255).astype(np.int64).T]:
            planes.append(np.diff(c, prepend=0) & 255)
        # A corner is kept as how far back its point was first used.
        corner = f.reshape(-1)
        newest = np.maximum.accumulate(np.r_[-1, corner])[:-1] + 1
        d = newest - corner
        planes += [d & 255, d >> 8]
        head.append(dict(name=k, unit=unit, vertices=len(v), indices=f.size))
    text = json.dumps(head, separators=(',', ':')).encode()
    data = struct.pack('<I', len(text)) + text + b''.join(np.asarray(p).astype(np.uint8).tobytes() for p in planes)
    packed = zlib.compress(data, 9)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(packed)
    print(path, len(packed) // 1024, 'KB, unpacked', len(data) // 1024, 'KB;', {h['name']: h['indices'] // 3 for h in head})


if __name__ == '__main__' and len(sys.argv) > 1 and sys.argv[1].endswith('.png'):
    g = build()
    name = sys.argv[1][:-4]
    t = time.time()
    view = dict(size=(1000, 900), tall=57.7, mid=-3.2, samples=int(os.environ.get('SAMPLES', 40)))
    for i, k in enumerate([dict(), dict(lift=1.), dict(yaw=np.radians(32), pitch=np.radians(-6), gaze=(.3, -.1))]):
        if os.environ.get('ONLY', str(i)) == str(i):
            shoot(f'{name}-{i}.png', pose(g, **k), **view)
    print('pictures in', round(time.time() - t, 1), 's')

elif __name__ == '__main__':
    t = time.time()
    export('src/robot/robot.bin', int(os.environ.get('SAMPLES', 192)))
    print('done in', round(time.time() - t, 1), 's')
