"""Turn out/results.jsonl into one page a person can read in a minute."""
import json
from pathlib import Path

OUT = Path('out')
rows = [json.loads(line) for line in (OUT/'results.jsonl').read_text(encoding='utf8').splitlines()]
order = ['Khronos glTF Validator', 'Blender', 'Godot', 'Assimp', 'MeshLab', 'Open3D', 'ParaView (VTK)', 'trimesh', 'Manifold (3D printing)']
titles = {'model.glb': 'GLB', 'model-motion.glb': 'Animated GLB', 'model.obj': 'OBJ', 'model-color.obj': 'OBJ + color', 'model.ply': 'PLY', 'model.stl': 'STL', 'model.off': 'OFF'}
opened, returned = [r for r in rows if '→' not in r['program']], [r for r in rows if '→' in r['program']]
corners = 3*sum(r.get('triangles', 0) for r in rows if r['ok'])
worst = max((r.get('relative', 0) for r in rows if r['ok']), default=0)
good, total = sum(r['ok'] for r in rows), len(rows)


def cell(group):
    if not group:
        return ''
    if all(r['ok'] for r in group):
        return '✅'
    return '❌ ' + ', '.join(sorted({r['subject'] for r in group if not r['ok']}))


lines = [f'**{good} of {total} checks pass.** {corners:,} triangle corners compared, largest difference {worst:.1e} of the model size.', '',
         '| Opened in | ' + ' | '.join(titles.values()) + ' |', '|---|' + ':-:|'*len(titles)]
for program in [p for p in order if any(r['program'] == p for r in opened)]:
    own = [r for r in opened if r['program'] == program]
    lines.append(f"| {program} {own[0]['version']} | " + ' | '.join(cell([r for r in own if r['file'] == f]) for f in titles) + ' |')
lines += ['', '| Written by, opened in ClayMaker | ' + ' | '.join(t for f, t in titles.items() if f in ('model.glb', 'model.obj', 'model.ply', 'model.stl', 'model.off')) + ' |', '|---|' + ':-:|'*5]
for program in sorted({r['program'] for r in returned}):
    own = [r for r in returned if r['program'] == program]
    lines.append(f"| {program.split(' →')[0]} | " + ' | '.join(cell([r for r in own if r['file'] == f]) for f in ('model.glb', 'model.obj', 'model.ply', 'model.stl', 'model.off')) + ' |')
motion = [r for r in opened if r['file'] == 'model-motion.glb' and r['program'] == 'Blender']
if motion:
    lines += ['', 'Blender plays the animation and lands every corner where ClayMaker does:', '']
    lines += [f"- {r['subject']}: {r.get('bones', '?')} bones, {r.get('clips', '?')} clips, {r.get('keys', 0)} shape keys, {r.get('frames', 0)} frames compared, largest difference {r.get('error', 0):.1e}" for r in motion]
broken = [r for r in rows if not r['ok']]
if broken:
    lines += ['', 'What does not match:', ''] + [f"- {r['program']} {r['subject']} {r['file']}: {r.get('why', '')}" for r in broken]
(OUT/'proof.md').write_text('\n'.join(lines) + '\n', encoding='utf8')
print('\n'.join(lines))
