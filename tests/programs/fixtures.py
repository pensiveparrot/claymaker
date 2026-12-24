"""Write the files other programs will open, through the MCP server.

    python tests/programs/fixtures.py [--browser PATH]

Three characters, eleven formats each, plus the pose of three frames as plain
OBJ. Those posed files say where every corner must be when another program
plays the animation.
"""
import json
from pathlib import Path
import shutil
import subprocess
import sys

sys.path.insert(0, str(Path(__file__).parent))
from shared import FRAMES, OUT, SUBJECTS  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
FORMATS = ['clay', 'glb', 'motion', 'fbx', 'usd', 'usdz', 'obj', 'dyed', 'stl', 'ply', 'off']
OUT.mkdir(exist_ok=True)
server = subprocess.Popen([sys.executable, str(ROOT/'tools'/'clay_mcp.py'), '--workspace', str(OUT/'jobs'), *sys.argv[1:]],
                          text=True, encoding='utf8', stdin=subprocess.PIPE, stdout=subprocess.PIPE)


def call(tool, **arguments):
    print(json.dumps(dict(jsonrpc='2.0', id=1, method='tools/call', params=dict(name=tool, arguments=arguments))), file=server.stdin, flush=True)
    result = json.loads(server.stdout.readline())['result']
    text = result['content'][0]['text']
    if result.get('isError'):
        sys.exit(f'{tool}: {text}')
    return json.loads(text)


def recipe(name):
    return json.loads((ROOT/'recipes'/f'{name}.recipe.json').read_text(encoding='utf8'))


made = dict(fox=lambda: call('clay_model', recipe=recipe('fox-spirit')), snow=lambda: call('clay_model', recipe=recipe('snow-friend')),
            figurine=lambda: call('clay_build', demo='Ink Figurine'))
for subject in SUBJECTS:
    scene = made[subject]()
    source, folder = scene['files']['project'], OUT/subject
    folder.mkdir(exist_ok=True)
    for file in call('clay_export', source=source, formats=FORMATS)['files'].values():
        shutil.copyfile(OUT/'jobs'/file, folder/Path(file).name)
    for frame in FRAMES:
        file = call('clay_export', source=source, formats=['obj'], frame=frame)['files']['model.obj']
        shutil.copyfile(OUT/'jobs'/file, folder/f'frame-{frame}.obj')
    picture = call('clay_render', source=source, angle=[-20, 6], frame=FRAMES[0], size=720, look='Studio')['files']['image']
    shutil.copyfile(OUT/'jobs'/picture, folder/'claymaker.png')
    facts = {key: scene[key] for key in ('vertices', 'triangles', 'parts', 'clip', 'clips')}
    facts['joints'] = [j['name'] for j in scene['joints']]
    facts['layers'] = [l['name'] for l in scene['layers']]
    (folder/'facts.json').write_text(json.dumps(facts), encoding='utf8')
    print(subject, facts['triangles'], 'triangles,', len(facts['joints']), 'joints')
server.stdin.close()
server.wait(30)
