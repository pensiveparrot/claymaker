"""Shared pieces of the proof: reading ClayMaker's own numbers and comparing.

Every comparison is made per triangle corner, in the units of the file. A
program may renumber or regroup triangles, so triangles are matched by place.
"""
import json
from pathlib import Path
import sys

import numpy as np

sys.stdout.reconfigure(encoding='utf8')

OUT = Path('out')
SUBJECTS = ('fox', 'figurine', 'snow')
FRAMES = (17, 43, 88)


def ours(subject, name='model.clay.obj'):
    """Corners and colors straight from the OBJ text, without any mesh library."""
    lines = (OUT/subject/name).read_bytes().splitlines()
    table = lambda kind: np.array(b' '.join(line[2:] for line in lines if line.startswith(kind)).split(), float)
    rows, faces = table(b'v ').reshape(sum(line.startswith(b'v ') for line in lines), -1), table(b'f ').astype(int).reshape(-1, 3) - 1
    return rows[:, :3][faces], rows[:, 3:6][faces] if rows.shape[1] >= 6 else None


def solid(triangles):
    """Without triangles that cover nothing, or the same three points again."""
    corners = np.unique(np.asarray(triangles, np.float32).reshape(-1, 3), axis=0, return_inverse=True)[1].reshape(-1, 3)
    corners.sort(axis=1)
    flat = (corners[:, 0] == corners[:, 1]) | (corners[:, 1] == corners[:, 2])
    first = np.zeros(len(corners), bool)
    first[np.unique(corners, axis=0, return_index=True)[1]] = True
    return triangles[first & ~flat]


def match(a, b, colors_a=None, colors_b=None):
    """Pair up triangles by place. Returns facts, or a reason for the failure."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    dropped = len(a) - len(b)
    if dropped > 0 and colors_b is None:
        # Some readers leave out triangles without an area. Then both sides do.
        a, b = solid(a), solid(b)
    if len(a) != len(b):
        return dict(ok=False, why=f'{len(b):,} triangles instead of {len(a):,}')
    order = np.arange(len(a))
    size = float(np.ptp(a.reshape(-1, 3), axis=0).max())
    if np.abs(a - b).max() > 1e-5*size:
        from scipy.spatial import cKDTree
        distance, order = cKDTree(b.mean(axis=1)).query(a.mean(axis=1))
        if distance.max() > 1e-3*size:
            return dict(ok=False, why=f'a triangle has no partner within {distance.max():.3g} at size {size:.3g}')
        # Triangles can share one center. Then each must still be used once.
        shared = np.bincount(order, minlength=len(b))[order] > 1
        if shared.any():
            free = np.ones(len(b), bool)
            free[order[~shared]] = False
            rows = np.flatnonzero(shared)
            for row, options in zip(rows, cKDTree(b.mean(axis=1)).query(a[rows].mean(axis=1), k=min(8, len(b)))[1]):
                fits = [o for o in options if free[o]]
                if fits:
                    order[row] = min(fits, key=lambda o: min(np.abs(a[row] - np.roll(b[o], s, axis=0)).max() for s in range(3)))
                    free[order[row]] = False
    b = b[order]
    turns = np.stack([np.abs(a - np.roll(b, s, axis=1)).max(axis=(1, 2)) for s in range(3)])
    best = turns.argmin(axis=0)
    error = float(turns.min(axis=0).max())
    facts = dict(ok=error <= 2e-5*size, triangles=len(a), error=error, relative=error/size)
    if dropped > 0:
        facts['dropped'] = dropped
    if not facts['ok']:
        facts['why'] = f'a corner is off by {error:.3g} at size {size:.3g}'
    if colors_a is not None and colors_b is not None:
        rolled = np.stack([np.roll(np.asarray(colors_b, float)[order], s, axis=1) for s in range(3)])[best, np.arange(len(a))]
        facts['color'] = float(np.abs(np.asarray(colors_a, float) - rolled).max())
        if facts['color'] > 1.6/255:
            facts.update(ok=False, why=f'a color is off by {facts["color"]*255:.1f} of 255')
    return facts


def same_surface(mine, theirs):
    """Two ways of cutting one surface into triangles: the same corners and the same area.

    A polygon may be cut along another diagonal, so triangles are not paired here.
    """
    from scipy.spatial import cKDTree
    mine, theirs = np.asarray(mine, float), np.asarray(theirs, float)
    if not len(mine) or not len(theirs):
        return dict(ok=False, why=f'{len(mine):,} triangles for {len(theirs):,}')
    area = lambda t: float(np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1).sum()/2)
    size = float(np.ptp(theirs.reshape(-1, 3), axis=0).max())
    error = float(max(cKDTree(theirs.reshape(-1, 3)).query(mine.reshape(-1, 3))[0].max(), cKDTree(mine.reshape(-1, 3)).query(theirs.reshape(-1, 3))[0].max()))
    a, b = area(mine), area(theirs)
    facts = dict(ok=error <= 2e-5*size and abs(a - b) <= 1e-4*b and len(mine) <= len(theirs), triangles=len(mine), error=error, relative=error/size)
    if not facts['ok']:
        facts['why'] = f'corners off by {error:.3g} at size {size:.3g}, area {a:.6g} for {b:.6g}, {len(mine):,} triangles for {len(theirs):,}'
    return facts


def part_names(subject):
    """Names as the glTF file stores them, one per object."""
    data = (OUT/subject/'model.glb').read_bytes()
    scene = json.loads(data[20:20 + int.from_bytes(data[12:16], 'little')])
    return [node['name'] for node in scene['nodes'] if 'mesh' in node]


def to_srgb(c):
    c = np.clip(np.asarray(c, float), 0, 1)
    return np.where(c <= .0031308, 12.92*c, 1.055*c**(1/2.4) - .055)


def note(text):
    """Something a reader of the proof should know that is not a check of ClayMaker."""
    with (OUT/'notes.txt').open('a', encoding='utf8') as f:
        f.write(text + '\n')
    print('note:', text)


def record(program, version, subject, file, facts, **more):
    row = dict(program=program, version=str(version), subject=subject, file=file, **facts, **more)
    with (OUT/'results.jsonl').open('a', encoding='utf8') as f:
        f.write(json.dumps(row, default=float) + '\n')
    print('ok  ' if row['ok'] else 'FAIL', program, subject, file, row.get('why', ''), f"{row.get('triangles', 0):,} triangles, error {row.get('error', 0):.2g}")


def attempt(program, version, subject, file, work):
    """One broken reader must not hide the others."""
    try:
        record(program, version, subject, file, *(lambda r: r if isinstance(r, tuple) else (r,))(work()))
    except Exception as error:  # noqa: BLE001 - the report shows it
        record(program, version, subject, file, dict(ok=False, why=f'{type(error).__name__}: {error}'[:300]))
