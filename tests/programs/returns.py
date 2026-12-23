"""The way back: open what other programs wrote in ClayMaker, corner by corner."""
import json
from pathlib import Path
import shutil
import subprocess
import sys

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from shared import OUT, attempt, match, ours  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
jobs = OUT/'jobs'
server = subprocess.Popen([sys.executable, str(ROOT/'tools'/'clay_mcp.py'), '--workspace', str(jobs), *sys.argv[1:]],
                          text=True, encoding='utf8', stdin=subprocess.PIPE, stdout=subprocess.PIPE)


def call(tool, **arguments):
    print(json.dumps(dict(jsonrpc='2.0', id=1, method='tools/call', params=dict(name=tool, arguments=arguments))), file=server.stdin, flush=True)
    result = json.loads(server.stdout.readline())['result']
    if result.get('isError'):
        raise ValueError(result['content'][0]['text'])
    return json.loads(result['content'][0]['text'])


# Some programs store Z as up in these formats, or turn the model on export.
TURNS = [lambda t: t, lambda t: np.stack([t[..., 0], t[..., 2], -t[..., 1]], -1)]
for path in sorted((OUT/'returned').glob('*/*/model.*')):
    if path.suffix not in ('.glb', '.fbx', '.usda', '.usdc', '.usdz', '.obj', '.ply', '.stl', '.off'):
        continue
    program, subject = path.parts[-3:-1]
    name = f'{program}-{subject}{path.suffix}'.replace(' ', '-')
    shutil.copyfile(path, jobs/name)

    def work():
        made = call('clay_export', source=name, formats=['clay'], joinSeams=False)['files']['model.clay.obj']
        (OUT/'back').mkdir(exist_ok=True)
        shutil.copyfile(jobs/made, OUT/'back'/'model.clay.obj')
        found = ours('back')[0]
        mine, first = ours(subject)[0], None
        for turn in TURNS:
            facts = match(mine, turn(found))
            if facts['ok']:
                return facts
            first = first or facts
        return first
    attempt(f'{program} → ClayMaker', '', subject, path.name, work)
server.stdin.close()
server.wait(30)
