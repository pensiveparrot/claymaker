"""Run isolated, version-pinned third-party importer checks. No app dependencies.

python tests/interop.py [BROWSER]            eight exporters and importers, both ways
python tests/interop.py [BROWSER] --models   462 files that other programs wrote

Downloads are checked against their SHA-256 and kept in the temporary folder,
so a second run needs no network.
"""
import base64
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Event, Thread
import re
import subprocess
import sys
import tempfile
import time
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
sys.stdout.reconfigure(encoding='utf8')  # Part names may be in any script.
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
SCRIPTS = {
    'assimpjs@0.0.10/dist/assimpjs.js': 'b9a7702a2156c2b060fb2ba1cf67a25bd2105b7f63774ff9e66ad91ce3e98ff1',
    'assimpjs@0.0.10/dist/assimpjs.wasm': '4dec0cd7963531ff8df7f3e99665473454ad47e612a643c3c58f9602d2f08a41',
    'three@0.128.0/build/three.min.js': '9274bbcec8d96168626c732b5d31c775aa8cfb7eaa0599bec0c175908a2c1ce2',
    'three@0.128.0/examples/js/exporters/STLExporter.js': 'f4d66fe588a813ec6eda415ef965553dd290bf7b27222698fbc1da076fb9865d',
    'three@0.128.0/examples/js/exporters/GLTFExporter.js': 'a228cae09518e5034600a1aec65c3b3453f706f8943e542721c63c5e5727499c',
    'three@0.128.0/examples/js/loaders/GLTFLoader.js': '5c15967ba830918a9caea6338712c994c354bccd4edc4569bde411c3ec06a3e6',
    'three@0.128.0/examples/js/libs/fflate.min.js': '798b397d482f2ff743452362e880f1be4b683c43d7b2db3e8751f7412e7d5f4b',
    'three@0.128.0/examples/js/curves/NURBSUtils.js': '775f543054208238176c9471c67015b68e24c45c2e60de9d2c59e3eadb5c47ee',
    'three@0.128.0/examples/js/curves/NURBSCurve.js': '6bea9d35591160847730a5c799716b87f49ba012ebd9dc5d355bc7c7fe1abeb3',
    'three@0.128.0/examples/js/loaders/FBXLoader.js': 'a5732b0dcdf530ecfd5ff21eb96e9343fc8e40dd75e548730352e6cfb79342b1',
    'three@0.128.0/examples/js/loaders/OBJLoader.js': 'e3c4cf3a6b061b6956e8e8d5cc360cf95da456dcced32961f859c8be6849a579',
    'three@0.128.0/examples/js/exporters/PLYExporter.js': 'dad11e24faa76f989286bd547d5a619b8f68b3a6b59bb2b12ee0ed6e8aaf06ff',
    'three@0.128.0/examples/js/loaders/PLYLoader.js': '0a75d83753f655fb8c1ab50ef2eacb1e31cd685aadfce31a9c5f6dc60a275961',
    'three@0.128.0/examples/js/loaders/STLLoader.js': 'c392b93d1331e64082cbd76deb850fe5de11385472a3f4c5b7fe82ba216cb49e',
    'babylonjs@6.49.0/babylon.js': 'cde237d73d415597e1dd9a2d7d0d983d1be2eaa194cd26776301caf0b6b4084d',
    'babylonjs-loaders@6.49.0/babylonjs.loaders.min.js': '4365319782f7bc89036c501c23551698b87360e0d789b7199309ec21d0dcdfc2',
}

CACHE = Path(tempfile.gettempdir()) / 'claymaker-fixtures'
CACHE.mkdir(exist_ok=True)
# What a program calls itself inside the files it writes.
AUTHORS = {'Blender': 'blender', 'MeshLab': 'vcg|meshlab', 'Maya': 'maya|uses centimeters as units', '3ds Max': '3ds ?max|max2obj|guruware',
    'Rhino': 'rhino', 'Unity': 'gltf tools for unity|unigltf', 'three.js': r'three\.gltfexporter', 'trueSpace': 'truespace',
    'MilkShape 3D': 'milkshape', 'Stanford zipper': 'zipper|plyop', 'Open Cascade': 'open ?cascade|_occ', 'VTK': r'\bvtk\b|visualization toolkit',
    'Assimp': 'assimp|open asset import', 'COLLADA2GLTF and obj2gltf': 'collada2gltf|obj2gltf', 'JglTF': 'jgltf', 'Khronos tools': 'khronos',
    'MotionBuilder': 'motionbuilder', 'ZBrush': 'zbrush', 'Revit': 'revit', 'Mixamo': 'mixamo', 'Cinema 4D': 'cinema ?4d'}


def author(name, data):
    """Name the program from the text its exporter leaves: a glTF generator, an STL header or a comment."""
    head = data[:4096]
    if name.endswith('.fbx'):
        # FBX names the program in its header. Many samples carry it in their own name.
        at = data.find(b'ApplicationName')
        head = data[at:at + 110] + b' ' + re.sub(r'.*/max', '3ds max ', name).encode()
    elif name.endswith('.glb'):
        head = json.dumps(json.loads(data[20:20 + int.from_bytes(data[12:16], 'little')]).get('asset', {})).encode()
    elif name.endswith('.ply'):
        head = data[:data.find(b'end_header')]
    elif name.endswith('.stl') and not (data[:5] == b'solid' and b'facet' in data[:1024]):
        head = data[:80]
    elif not name.endswith('.stl'):
        head = b'\n'.join(line for line in head.splitlines() if line.startswith(b'#'))
    else:
        head = data.splitlines()[0]
    words = head.decode('latin1').lower()
    return next((program for program, pattern in AUTHORS.items() if re.search(pattern, words)), None)


def corpus(reports, files, written):
    """Put the pages' lines back in download order and add up what they counted."""
    broken = [text for text in reports.values() if not text.startswith('{')]
    if broken:
        return '\n'.join(broken)
    parts = [json.loads(reports[page]) for page in ('?0/2', '?1/2')]
    lines = [line for _, line in sorted((entry for part in parts for entry in part['lines']), key=lambda entry: entry[0])]
    total = lambda key: sum(part[key] for part in parts)
    programs = Counter(program for program in written.values() if program)
    lines.append(f"Downloaded models with new keyed root: {total('passed')} GLB returns; {total('points')} Three.js posed "
                 f"vertices; max normalized error {max(part['rootError'] for part in parts):.3g}")
    lines.append(f"Assimp OFF cross-check: max AssJSON error {max(part['offError'] for part in parts):.3g} vs raw OFF coordinates")
    lines += json.loads(reports['?rigs'])['lines']
    fbx = json.loads(reports['?fbx'])
    lines += fbx['lines']
    lines.append('Programs that signed their files: ' + ', '.join(f'{name} {count}' for name, count in programs.most_common())
                 + f'; {len(written) - programs.total()} unsigned')
    whole = total('passed') + total('rejected') == len(files) and total('rejected') == 2 and fbx['passed'] == fbx['files']
    lines.append(f"{total('passed')} models; {5 * total('passed')} geometry comparisons; {total('rejected')} expected rejections; "
                 f"{fbx['passed']} of {fbx['files']} FBX files. "
                 + ('PASS' if whole else 'FAIL'))
    return '\n'.join(lines)


with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
    temp = Path(folder) / 'fixtures'
    temp.mkdir()
    page = temp / 'index.html'
    scripts = []
    models = '--models' in sys.argv
    if models:
        sys.argv.remove('--models')

    def download(url, digest):
        kept = CACHE / digest
        if kept.exists() and hashlib.sha256(kept.read_bytes()).hexdigest() == digest:
            return kept.read_bytes()
        # Use Python TLS for pinned CDN scripts: Windows curl can fail on
        # offline revocation lookups. Both paths still require the SHA-256.
        if url.startswith('https://cdn.jsdelivr.net/'):
            with urlopen(url, timeout=45) as response:
                data = response.read()
        else:
            try:
                data = subprocess.check_output(['curl', '-fsSL', '--retry', '2', '--max-time', '45', url])
            except subprocess.CalledProcessError:
                # Retry a transient raw GitHub failure through Python TLS.
                # The manifest digest is mandatory on both paths.
                with urlopen(url + '?raw=1', timeout=45) as response:
                    data = response.read()
        if hashlib.sha256(data).hexdigest() != digest:
            sys.exit('Unexpected content: ' + url)
        partial = kept.with_name(digest + '.' + str(id(data)))
        partial.write_bytes(data)
        try:
            partial.replace(kept)
        except PermissionError:
            partial.unlink()  # Another thread has just stored the same file.
        return data

    if not models:
        (temp / 'porcelain.clay.obj').write_bytes((ROOT / 'porcelain.clay.obj').read_bytes())
    if models:
        for clip in ('ink-dancer.glb','glance.glb','kingfisher.glb','atelier.glb'):
            (temp / clip).write_bytes((ROOT / clip).read_bytes())
        written = {}

        def fixture(record, signed=True):
            digest, path = record.split()
            # Namespace fixtures by content so e.g. two different bunny.ply
            # downloads never overwrite one another in the temporary server.
            name = digest[:12] + '/' + Path(path).name.replace('%20', '-')
            data = download('https://raw.githubusercontent.com/' + path, digest)
            if signed:
                written[name] = author(name.lower(), data)
            (temp / name).parent.mkdir(exist_ok=True)
            (temp / name).write_bytes(data)
            return name

        # Preserve manifest order (including the rotating axis assignment).
        with ThreadPoolExecutor(max_workers=4) as pool:
            files = list(pool.map(fixture, (ROOT / 'tests/models.txt').read_text().splitlines()))
        if len(files) != len(set(files)):
            sys.exit('Sample filenames collide: references would silently test the same download twice')
        (temp / 'files.json').write_text(json.dumps(files))

        # FBX samples, most with the geometry their own program saved beside them.
        def sample(record):
            fields = record.split()
            fbx = fixture(' '.join(fields[:2]))
            return [fbx] + ([fixture(' '.join(fields[2:]), signed=False)] if len(fields) > 2 else [])
        with ThreadPoolExecutor(max_workers=4) as pool:
            samples = list(pool.map(sample, (ROOT / 'tests/fbx-models.txt').read_text().splitlines()))
        (temp / 'fbx.json').write_text(json.dumps(samples))
    for package, digest in SCRIPTS.items():
        if models and (package.startswith('babylon') or '/exporters/' in package):
            continue
        data = download('https://cdn.jsdelivr.net/npm/' + package, digest)
        path = temp / Path(package).name
        if path.suffix == '.wasm':
            # Supply the verified WebAssembly bytes directly to Assimp.
            path = temp / 'wasm.js'
            data = b'const wasmBinary=Uint8Array.from(atob("' + base64.b64encode(data) + b'"),c=>c.charCodeAt(0));'
        path.write_bytes(data)
        scripts.append(path.name)
    for path in [ROOT / 'mesh.js', ROOT / 'formats.js', ROOT / 'tree.js', ROOT / 'figure.js', ROOT / 'pose.js', ROOT / 'rig.js', ROOT / 'model.js', ROOT / 'figurine.js', ROOT / 'glb.js', ROOT / 'glb-import.js', ROOT / 'fbx.js', ROOT / 'fbx-import.js', ROOT / ('tests/models.js' if models else 'tests/interop.js')]:
        (temp / path.name).write_bytes(path.read_bytes())
        scripts.append(path.name)
    # A script that is missing or broken must fail at once, not time out.
    page.write_text('''<!doctype html><meta charset=utf-8><pre id="report"></pre><script>
const fail=reason=>fetch('/report'+location.search,{method:'POST',body:'FAIL '+reason});
onerror=(text,file,line)=>{fail(`${text} ${file}:${line}`)};
</script>''' + ''.join(f'<script src="{name}" onerror="fail(this.src+\' did not load\')"></script>' for name in scripts))
    # --dump-dom can return while GLTFExporter is still writing its Blob.
    # Serve only the disposable fixtures, never the project or browser profile.
    # The corpus runs in independent pages: every other model, and the rigs.
    done, pages, reports = Event(), ['?0/2', '?1/2', '?rigs', '?fbx'] if models else [''], {}

    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *args):
            super().__init__(*args, directory=str(temp))

        def log_message(self, *args):
            pass

        def do_POST(self):
            size, page = int(self.headers.get('Content-Length', 0)), self.path.removeprefix('/report')
            if page not in pages or self.headers.get('Origin') != origin or not 0 < size <= 200000:
                self.send_error(400)
                return
            reports[page] = self.rfile.read(size).decode().strip()
            print(f'Page {len(reports)} of {len(pages)} finished after {time.monotonic() - began:.0f} s', file=sys.stderr, flush=True)
            self.send_response(204)
            self.end_headers()
            if len(reports) == len(pages) or reports[page].startswith('FAIL'):
                done.set()

    class Server(ThreadingHTTPServer):
        # The browsers open about twenty connections at once. The default
        # queue of five refuses some, and a script goes missing.
        request_queue_size = 128

    with Server(('127.0.0.1', 0), Handler) as server:
        origin, began = 'http://127.0.0.1:' + str(server.server_port), time.monotonic()
        Thread(target=server.serve_forever, daemon=True).start()
        browsers = [subprocess.Popen([sys.argv[1] if len(sys.argv)>1 else EDGE, '--headless',
            '--user-data-dir=' + str(Path(folder) / f'profile{i}'), '--no-first-run', '--disable-extensions',
            origin + '/index.html' + page], stderr=subprocess.DEVNULL) for i, page in enumerate(pages)]
        try:
            # The rigs page poses nine complete rigs 120 times. A computer that
            # is busy with other work gets three times as long.
            sys.path.insert(0, str(Path(__file__).parent))
            from browser import free_processors
            if not done.wait((180 if models else 80) * (1 if free_processors() > 3 else 3)):
                sys.exit('Timed out waiting for the browser report ' + ', '.join(set(pages) - set(reports)))
            report = reports[''] if not models else corpus(reports, files, written)
            print(report)
            if not report.endswith('PASS'):
                sys.exit(1)
        finally:
            server.shutdown()
            for browser in browsers:
                if browser.poll() is None:
                    browser.terminate()
                browser.wait(timeout=10)
