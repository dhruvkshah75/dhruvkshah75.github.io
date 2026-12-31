"""Shapes for scripts/robot.py: lofts and blocks with rounded edges and exact normals, tubes, and melted shapes.

Every function returns points, triangles and normals. x goes right, y up and z toward the viewer.
"""
import numpy as np
from scipy.interpolate import CubicSpline
from skimage.measure import marching_cubes


# ------------------------------------------------------------------------------- lofts, blocks and tubes
def profile(points, radii=None, step=2.4, arc=3):
    """A line through (out, along) with rounded corners. Returns out, along and the direction the surface faces."""
    p, rows, ends = np.asarray(points, float), [], []
    radii = [0] * len(p) if radii is None else [0, *([radii] * (len(p) - 2)), 0] if np.isscalar(radii) else radii
    for i in range(len(p)):
        if i in (0, len(p) - 1) or not radii[i]:
            ends.append((p[i], p[i], None))
            continue
        a, b = p[i - 1] - p[i], p[i + 1] - p[i]
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        a, b = a / la, b / lb
        half = np.arccos(np.clip(a @ b, -1, 1)) / 2
        cut = min(radii[i] / np.tan(half), la * .499, lb * .499)
        m = a + b
        ends.append((p[i] + a * cut, p[i] + b * cut, p[i] + m / np.linalg.norm(m) * cut * np.tan(half) / np.sin(half)))
    for i in range(len(p)):
        start, stop, c = ends[i]
        if c is not None:
            u, v = start - c, stop - c
            r = np.linalg.norm(u)
            full = np.arctan2(u[0] * v[1] - u[1] * v[0], u @ v)
            for k in range(arc + 1):
                t = full * k / arc
                q = np.array([u[0] * np.cos(t) - u[1] * np.sin(t), u[0] * np.sin(t) + u[1] * np.cos(t)])
                rows.append([*(c + q), *(q / r * (1 if full > 0 else -1))])
        if i < len(p) - 1:
            a, b = ends[i][1], ends[i + 1][0]
            l = np.linalg.norm(b - a)
            if l < 1e-6:
                continue
            n = np.array([b[1] - a[1], a[0] - b[0]]) / l
            m = max(1, int(np.ceil(l / step)))
            for k in range(0 if c is None else 1, m + 1 if ends[i + 1][2] is None else m):
                rows.append([*(a + (b - a) * k / m), *n])
    return np.array(rows)


def turned(line, around=36, axis='y', at=(0, 0, 0), step=2.4, arc=3, radii=None, rows=None):
    """A round part: a line (radius, along) turned about an axis."""
    r = profile(line, radii, step, arc) if rows is None else rows
    a = np.linspace(0, 2 * np.pi, around, endpoint=False)
    c, s = np.cos(a), np.sin(a)
    v = np.stack([np.outer(r[:, 0], c), np.repeat(r[:, 1:2], around, 1), np.outer(r[:, 0], s)], -1)
    n = np.stack([np.outer(r[:, 2], c), np.repeat(r[:, 3:4], around, 1), np.outer(r[:, 2], s)], -1)
    v, n = v.reshape(-1, 3), n.reshape(-1, 3)
    f = grid(len(r), around)
    if axis == 'x':
        v, n = v[:, [1, 0, 2]] * [1, -1, 1], n[:, [1, 0, 2]] * [1, -1, 1]
    if axis == 'z':
        v, n = v[:, [0, 2, 1]] * [1, -1, 1], n[:, [0, 2, 1]] * [1, -1, 1]
    return v + at, wound(v, f, n), n


def grid(m, k, closed=True):
    i, j = np.meshgrid(np.arange(m - 1), np.arange(k if closed else k - 1), indexing='ij')
    q = np.stack([i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j], -1).reshape(-1, 4)
    return np.r_[q[:, [0, 1, 2]], q[:, [0, 2, 3]]]


def block(size, at=(0, 0, 0), r=.15, spin=0, axis=2):
    """A box whose edges look rounded: 24 points and 44 triangles."""
    h = np.asarray(size, float) / 2
    r = min(r, *(h * .95))
    v, n = [], []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                s = np.array([sx, sy, sz])
                for k in range(3):
                    q = s * (h - r)
                    q[k] = s[k] * h[k]
                    v.append(q), n.append(np.eye(3)[k] * s[k])
    v, n = np.array(v), np.array(n)
    at_ = lambda s, k: ((s[0] > 0) * 4 + (s[1] > 0) * 2 + (s[2] > 0)) * 3 + k
    f = []
    for k in range(3):
        a, b = [(1, 2), (2, 0), (0, 1)][k]
        for side in (-1, 1):
            c = []
            for u, w in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                s = [0, 0, 0]
                s[k], s[a], s[b] = side, u, w
                c.append(at_(s, k))
            f += [[c[0], c[1], c[2]], [c[0], c[2], c[3]]]
        for u in (-1, 1):  # the edge between the faces a and b
            for w in (-1, 1):
                s0, s1 = [0, 0, 0], [0, 0, 0]
                s0[a], s0[b], s0[k] = u, w, -1
                s1[a], s1[b], s1[k] = u, w, 1
                c = [at_(s0, a), at_(s1, a), at_(s1, b), at_(s0, b)]
                f += [[c[0], c[1], c[2]], [c[0], c[2], c[3]]]
    for i in range(8):
        f.append([i * 3, i * 3 + 1, i * 3 + 2])
    f = wound(v, np.array(f), n)
    if spin:
        v, n = rotate(v, axis, spin), rotate(n, axis, spin)
    return v + at, f, n


def rotate(v, axis, angle):
    c, s = np.cos(angle), np.sin(angle)
    a, b = [(1, 2), (2, 0), (0, 1)][axis]
    q = v.copy()
    q[:, a], q[:, b] = v[:, a] * c - v[:, b] * s, v[:, a] * s + v[:, b] * c
    return q


def move(mesh, at=(0, 0, 0), spin=None):
    v, f, n = mesh
    for axis, angle in spin or []:
        v, n = rotate(v, axis, angle), rotate(n, axis, angle)
    return v + at, f, n


def tube(points, r, ring=8, steps=None, caps=True):
    """A round cord along a smooth curve."""
    p = np.asarray(points, float)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1) ** .5)]
    m = steps or len(p) * 5
    t = np.linspace(0, s[-1], m)
    line = CubicSpline(s, p)
    c, d = line(t), line(t, 1)
    d /= np.linalg.norm(d, axis=1)[:, None]
    up = np.cross(d[0], [0, 1, 0] if abs(d[0][1]) < .9 else [1, 0, 0])
    ups = []
    for q in d:
        up = up - q * (up @ q)
        up /= np.linalg.norm(up)
        ups.append(up)
    ups = np.array(ups)
    side = np.cross(d, ups)
    a = np.linspace(0, 2 * np.pi, ring, endpoint=False)
    n = ups[:, None] * np.cos(a)[None, :, None] + side[:, None] * np.sin(a)[None, :, None]
    v = c[:, None] + n * r
    v, n = v.reshape(-1, 3), n.reshape(-1, 3)
    f = grid(m, ring)
    if caps:
        for e, q in ((0, -d[0]), (m - 1, d[-1])):
            k = len(v)
            v, n = np.r_[v, v[e * ring:(e + 1) * ring]], np.r_[n, np.tile(q, (ring, 1))]
            f = np.r_[f, [[k, k + j, k + j + 1] for j in range(1, ring - 1)]]
    return v, wound(v, f, n), n


def wound(v, f, n):
    """Turns triangles so that they face the way their normals do."""
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    back = (np.cross(b - a, c - a) * n[f].sum(1)).sum(1) < 0
    f = f.copy()
    f[back] = f[back][:, ::-1]
    return f


def merge(meshes):
    v, f, n, at = [], [], [], 0
    for a, b, c in meshes:
        v.append(a), f.append(np.asarray(b) + at), n.append(c)
        at += len(a)
    return np.concatenate(v), np.concatenate(f), np.concatenate(n)


def mirrored(mesh):
    v, f, n = mesh
    return v * [-1, 1, 1], f[:, ::-1], n * [-1, 1, 1]


def halved(mesh):
    """What lies right of the middle. Triangles across the middle are cut there."""
    v, f, n = mesh
    v, n, f, x = list(v), list(n), np.asarray(f), v[:, 0]
    right = x > -1e-5
    k = right[f].sum(1)
    out, made = f[k == 3].tolist(), {}

    def between(a, b):
        key = (min(a, b), max(a, b))
        if key not in made:
            t = x[a] / (x[a] - x[b])
            made[key] = len(v)
            v.append(v[a] + (v[b] - v[a]) * t)
            m = n[a] + (n[b] - n[a]) * t
            n.append(m / max(np.linalg.norm(m), 1e-9))
        return made[key]
    for t in f[(k > 0) & (k < 3)]:
        line = []
        for a, b in ((0, 1), (1, 2), (2, 0)):
            if right[t[a]]:
                line.append(t[a])
            if right[t[a]] != right[t[b]]:
                line.append(between(t[a], t[b]))
        out += [[line[0], line[i], line[i + 1]] for i in range(1, len(line) - 1)]
    v, n, out = np.array(v), np.array(n), np.array(out, int).reshape(-1, 3)
    a, b, c = v[out[:, 0]], v[out[:, 1]], v[out[:, 2]]
    return tidy(v, out[np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-7], n)


def tidy(v, f, n):
    """Without points that no triangle uses."""
    used, f = np.unique(f, return_inverse=True)
    return v[used], f.reshape(-1, 3), n[used]


def both(*meshes):
    """The parts and their mirror images."""
    return [*meshes, *map(mirrored, meshes)]


# --------------------------------------------------------------- shapes given by their distance to the surface
def least(a, b, k):
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * h * k / 6


def most(a, b, k=.12):
    """Where both are inside; the edge between them is rounded over about k."""
    return -least(-a, -b, k)


def superegg(p, r, n, at=(0, 0, 0)):
    """Between an ellipsoid (n = 2) and a box (n large)."""
    r = np.asarray(r, p.dtype)
    q = np.abs((p - np.asarray(at, p.dtype)) / r) + 1e-6
    s = (q ** n).sum(1)
    g = s ** (1 / n)
    slope = np.sqrt(((q ** (n - 1) * (s ** (1 / n - 1))[:, None] / r) ** 2).sum(1))
    return (g - 1) / np.maximum(slope, 1e-3)


def pane(x, y, a, b, n):
    """The same in the plane."""
    u, v = np.abs(x / a) + 1e-6, np.abs(y / b) + 1e-6
    s = u ** n + v ** n
    slope = s ** (1 / n - 1) * np.sqrt((u ** (n - 1) / a) ** 2 + (v ** (n - 1) / b) ** 2)
    return (s ** (1 / n) - 1) / np.maximum(slope, 1e-3)


def slope(f, p, e=.03):
    g = np.empty_like(p)
    for i in range(3):
        s = np.zeros(3, p.dtype)
        s[i] = e
        g[:, i] = (f(p + s) - f(p - s)) / (2 * e)
    return g


def net(f, lo, hi, h, block=10):
    """The surface of a shape given by its distance, which is negative inside."""
    lo, hi = np.asarray(lo, np.float32), np.asarray(hi, np.float32)
    n, size = np.ceil((hi - lo) / (h * block)).astype(int), h * block
    cells = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1).reshape(-1, 3)
    middle = f((lo + (cells + .5) * size).astype(np.float32))
    volume = np.where(middle < 0, -9, 9).reshape(n).astype(np.float32)
    for k in range(3):
        volume = np.repeat(volume, block, k)
    near = cells[np.abs(middle) < size * 1.3 + .2]
    cell = np.stack(np.meshgrid(*[np.arange(block)] * 3, indexing='ij'), -1).reshape(-1, 3)
    at = (near[:, None] * block + cell[None]).reshape(-1, 3)
    for i in range(0, len(at), 400_000):
        a = at[i:i + 400_000]
        volume[a[:, 0], a[:, 1], a[:, 2]] = f((lo + a * np.float32(h)).astype(np.float32))
    v, t, _, _ = marching_cubes(volume, 0.0)
    v = (lo + v * h).astype(np.float32)
    g = slope(f, v)
    v = v - g / np.maximum((g * g).sum(1), .04)[:, None] * np.clip(f(v), -h, h)[:, None]
    g = slope(f, v)
    g /= np.maximum(np.linalg.norm(g, axis=1), 1e-6)[:, None]
    return v.astype(float), wound(v, t, g), g.astype(float)
