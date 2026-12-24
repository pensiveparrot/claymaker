"""Turn out/results.jsonl into one page a person can read in a minute.

Fails when a check failed, so the workflow's badge tells the truth.
"""
import json
from pathlib import Path
import sys

OUT = Path('out')
sys.stdout.reconfigure(encoding='utf8')
if not (OUT/'results.jsonl').exists():
    (OUT/'proof.md').write_text('No results. The logs say why.\n', encoding='utf8')
    sys.exit('No results')
rows = [json.loads(line) for line in (OUT/'results.jsonl').read_text(encoding='utf8').splitlines()]
order = ['Khronos glTF Validator', 'Blender', 'OpenUSD', 'Godot', 'Assimp', 'MeshLab', 'Open3D', 'ParaView (VTK)', 'trimesh', 'Manifold (3D printing)']
# On the way back USD comes in its three forms: text, binary, and a package of files.
RETURNS = {'model.glb': 'GLB', 'model.fbx': 'FBX', 'model.usda': 'USD text', 'model.usdc': 'USD binary', 'model.usdz': 'USD package', 'model.obj': 'OBJ', 'model.ply': 'PLY', 'model.stl': 'STL', 'model.off': 'OFF'}
titles = {'model.glb': 'GLB', 'model-motion.glb': 'Animated GLB', 'model.fbx': 'FBX', 'model.usda': 'USD', 'model.usda in motion': 'USD in motion', 'model.usdz': 'USDZ, paint as a picture', 'model.obj': 'OBJ', 'model-color.obj': 'OBJ + color', 'model.ply': 'PLY', 'model.stl': 'STL', 'model.off': 'OFF'}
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
lines += ['', '| Written by, opened in ClayMaker | ' + ' | '.join(RETURNS.values()) + ' |', '|---|' + ':-:|'*len(RETURNS)]
for program in sorted({r['program'] for r in returned}):
    own = [r for r in returned if r['program'] == program]
    lines.append(f"| {program.split(' →')[0]} | " + ' | '.join(cell([r for r in own if r['file'] == f]) for f in RETURNS) + ' |')
ruled = [r for r in opened if r['program'] == 'OpenUSD' and r.get('rules')]
if ruled:
    lines += ['', f"OpenUSD {ruled[0]['version']} also held each of ClayMaker's USD scenes to its own rules ({ruled[0]['rules']}): " + ('no errors.' if all(r['ok'] for r in ruled) else 'see below.')]
foreign = [r for r in returned if r['program'].startswith('usd-wg samples')]
if foreign:
    lines += ['', f'USD files that other programs wrote, from the [usd-wg asset library](https://github.com/usd-wg/assets). OpenUSD {foreign[0]["version"]} says where each corner stands. ClayMaker must agree, or refuse the file with the right reason:', '']
    lines += [f"- {'✅' if r['ok'] else '❌'} `{r['subject']}`{' with ' + str(r['files']) + ' files it builds on' if r.get('files') else ''}: " + (f"refused: {r['refused']}" if r.get('refused') else f"{r.get('triangles', 0):,} triangles, largest difference {r.get('relative', 0):.1e}" if r['ok'] else r.get('why', '')) for r in foreign]
played = {'model-motion.glb': 'GLB', 'model.fbx': 'FBX', 'model.usda in motion': 'USD'}
motion = [r for r in opened if r['file'] in played and r['program'] == 'Blender']
if motion:
    lines += ['', 'Blender plays the animation and lands every corner where ClayMaker does:', '']
    lines += [f"- {r['subject']}, {played[r['file']]}: {r.get('bones', '?')} bones, {r.get('clips', '?')} actions, {r.get('keys', 0)} shape keys, {r.get('frames', 0)} frames compared, largest difference {r.get('error', 0):.1e}" for r in motion]
    lines += ['', 'Blender counts actions. From an FBX it makes one for the bones and one for the shape keys of each clip. From a USD scene it plays the clip the skeleton is bound to.']
skinned = [r for r in opened if r['file'] == 'model.usda in motion' and r['program'] == 'OpenUSD']
if skinned:
    lines += ['', "OpenUSD moves the points of ClayMaker's USD scenes itself, blend shapes first and then the joints, and lands every corner where ClayMaker does:", '']
    lines += [f"- {r['subject']}: {r.get('bones', '?')} joints, {r.get('clips', '?')} animations, {r.get('keys', 0)} blend shapes, {r.get('frames', 0)} frames compared, largest difference {r.get('error', 0):.1e}" for r in skinned]
painted = [r for r in opened if r['file'] == 'model.usdz' and 'color' in r]
if painted:
    lines += ['', "The USDZ package carries the paint as a picture. Each program follows the mesh's material to that picture, reads it where each corner points, and finds the color ClayMaker painted there:", '']
    lines += [f"- {r['program']}, {r['subject']}: {3*r.get('triangles', 0):,} corners read from a picture of {r.get('dots', '?')} dots, largest difference {255*r['color']:.1f} of 255" + (f", package of {r['megabytes']} MB" if r.get('megabytes') else '') for r in painted]
if (OUT/'notes.txt').exists():
    lines += ['', 'Also seen in this run:', ''] + ['- ' + line for line in (OUT/'notes.txt').read_text(encoding='utf8').splitlines() if line.strip()]
broken = [r for r in rows if not r['ok']]
if broken:
    lines += ['', 'What does not match:', ''] + [f"- {r['program']} {r['subject']} {r['file']}: {r.get('why', '')}" for r in broken]
# ClayMaker's own picture beside Blender's, of one and the same file.
pairs = [(OUT/s/'claymaker.png', OUT/s/'blender.png') for s in ('fox', 'figurine', 'snow')]
pairs = [pair for pair in pairs if all(p.exists() for p in pair)]
if pairs:
    from PIL import Image
    for pair in pairs:
        both = Image.new('RGB', (1440, 720), 'white')
        for i, path in enumerate(pair):
            image = Image.open(path).convert('RGBA').resize((720, 720))
            both.paste(image, (720*i, 0), image)
        both.save(OUT/f'{pair[0].parent.name}.jpg', quality=86, optimize=True)
    lines += ['', 'One animated GLB, drawn by ClayMaker (left) and by Blender (right):', ''] + [f'![{p[0].parent.name}]({p[0].parent.name}.jpg)' for p in pairs]
(OUT/'proof.md').write_text('\n'.join(lines) + '\n', encoding='utf8')
print('\n'.join(lines))
sys.exit(bool(broken))
