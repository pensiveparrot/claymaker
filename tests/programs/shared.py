"""Shared pieces of the proof: reading ClayMaker's own numbers and comparing.

Every comparison is made per triangle corner, in the units of the file. A
program may renumber or regroup triangles, so triangles are matched by place.
"""
import json
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree

OUT = Path('out')
SUBJECTS = ('fox', 'figurine', 'snow')
FRAMES = (17, 43, 88)


def ours(subject, name='model.clay.obj'):
    """Corners and colors straight from the OBJ text, without any mesh library."""
    points, colors, faces = [], [], []
    for line in (OUT/subject/name).read_text(encoding='utf8').splitlines():
        kind, *rest = line.split()
        if kind == 'v':
            points.append([float(x) for x in rest[:3]])
            if len(rest) >= 6:
                colors.append([float(x) for x in rest[3:6]])
        elif kind == 'f':
            faces.append([int(x.split('/')[0]) - 1 for x in rest])
    faces = np.array(faces)
    return np.array(points)[faces], np.array(colors)[faces] if len(colors) == len(points) else None


def match(a, b, colors_a=None, colors_b=None):
    """Pair up triangles by place. Returns facts, or a reason for the failure."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    if len(a) != len(b):
        return dict(ok=False, why=f'{len(b):,} triangles instead of {len(a):,}')
    order = np.arange(len(a))
    size = float(np.ptp(a.reshape(-1, 3), axis=0).max())
    if np.abs(a - b).max() > 1e-5*size:
        distance, order = cKDTree(b.mean(axis=1)).query(a.mean(axis=1))
        # Two triangles can share one center. Then each must still be used once.
        if len(np.unique(order)) < len(a):
            pairs = cKDTree(b.mean(axis=1)).query(a.mean(axis=1), k=8)[1]
            used, order = np.zeros(len(b), bool), []
            for row, options in enumerate(pairs):
                fits = [o for o in options if not used[o]]
                best = min(fits, key=lambda o: min(np.abs(a[row] - np.roll(b[o], s, axis=0)).max() for s in range(3))) if fits else options[0]
                used[best] = True
                order.append(best)
            order = np.array(order)
    b = b[order]
    turns = np.stack([np.abs(a - np.roll(b, s, axis=1)).max(axis=(1, 2)) for s in range(3)])
    best = turns.argmin(axis=0)
    error = float(turns.min(axis=0).max())
    facts = dict(ok=error <= 2e-5*size, triangles=len(a), error=error, relative=error/size)
    if not facts['ok']:
        facts['why'] = f'a corner is off by {error:.3g} at size {size:.3g}'
    if colors_a is not None and colors_b is not None:
        rolled = np.stack([np.roll(np.asarray(colors_b, float)[order], s, axis=1) for s in range(3)])[best, np.arange(len(a))]
        facts['color'] = float(np.abs(np.asarray(colors_a, float) - rolled).max())
        if facts['color'] > 1.6/255:
            facts.update(ok=False, why=f'a color is off by {facts["color"]*255:.1f} of 255')
    return facts


def to_srgb(c):
    c = np.clip(np.asarray(c, float), 0, 1)
    return np.where(c <= .0031308, 12.92*c, 1.055*c**(1/2.4) - .055)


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
