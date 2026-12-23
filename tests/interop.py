"""Run isolated, version-pinned third-party importer checks. No app dependencies."""
import base64
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Event, Thread
import subprocess
import sys
import tempfile
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
EDGE = r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
SCRIPTS = {
    'assimpjs@0.0.10/dist/assimpjs.js': 'b9a7702a2156c2b060fb2ba1cf67a25bd2105b7f63774ff9e66ad91ce3e98ff1',
    'assimpjs@0.0.10/dist/assimpjs.wasm': '4dec0cd7963531ff8df7f3e99665473454ad47e612a643c3c58f9602d2f08a41',
    'three@0.128.0/build/three.min.js': '9274bbcec8d96168626c732b5d31c775aa8cfb7eaa0599bec0c175908a2c1ce2',
    'three@0.128.0/examples/js/exporters/STLExporter.js': 'f4d66fe588a813ec6eda415ef965553dd290bf7b27222698fbc1da076fb9865d',
    'three@0.128.0/examples/js/exporters/GLTFExporter.js': 'a228cae09518e5034600a1aec65c3b3453f706f8943e542721c63c5e5727499c',
    'three@0.128.0/examples/js/loaders/GLTFLoader.js': '5c15967ba830918a9caea6338712c994c354bccd4edc4569bde411c3ec06a3e6',
    'three@0.128.0/examples/js/loaders/OBJLoader.js': 'e3c4cf3a6b061b6956e8e8d5cc360cf95da456dcced32961f859c8be6849a579',
    'three@0.128.0/examples/js/exporters/PLYExporter.js': 'dad11e24faa76f989286bd547d5a619b8f68b3a6b59bb2b12ee0ed6e8aaf06ff',
    'three@0.128.0/examples/js/loaders/PLYLoader.js': '0a75d83753f655fb8c1ab50ef2eacb1e31cd685aadfce31a9c5f6dc60a275961',
    'three@0.128.0/examples/js/loaders/STLLoader.js': 'c392b93d1331e64082cbd76deb850fe5de11385472a3f4c5b7fe82ba216cb49e',
    'babylonjs@6.49.0/babylon.js': 'cde237d73d415597e1dd9a2d7d0d983d1be2eaa194cd26776301caf0b6b4084d',
    'babylonjs-loaders@6.49.0/babylonjs.loaders.min.js': '4365319782f7bc89036c501c23551698b87360e0d789b7199309ec21d0dcdfc2',
}

with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
    temp = Path(folder) / 'fixtures'
    temp.mkdir()
    page = temp / 'index.html'
    scripts = []
    models = '--models' in sys.argv
    if models:
        sys.argv.remove('--models')

    def download(url, digest):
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
        return data

    if not models:
        (temp / 'porcelain.clay.obj').write_bytes((ROOT / 'porcelain.clay.obj').read_bytes())
    if models:
        for clip in ('ink-dancer.glb','glance.glb','kingfisher.glb','atelier.glb'):
            (temp / clip).write_bytes((ROOT / clip).read_bytes())
        def fixture(record):
            digest, path = record.split()
            # Namespace fixtures by content so e.g. two different bunny.ply
            # downloads never overwrite one another in the temporary server.
            name = digest[:12] + '/' + Path(path).name
            data = download('https://raw.githubusercontent.com/' + path, digest)
            (temp / name).parent.mkdir(exist_ok=True)
            (temp / name).write_bytes(data)
            return name

        # Preserve manifest order (including the rotating axis assignment).
        with ThreadPoolExecutor(max_workers=4) as pool:
            files = list(pool.map(fixture, (ROOT / 'tests/models.txt').read_text().splitlines()))
        if len(files) != len(set(files)):
            sys.exit('Sample filenames collide: references would silently test the same download twice')
        (temp / 'files.json').write_text(json.dumps(files))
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
    for path in [ROOT / 'mesh.js', ROOT / 'formats.js', ROOT / 'tree.js', ROOT / 'figure.js', ROOT / 'pose.js', ROOT / 'rig.js', ROOT / 'model.js', ROOT / 'figurine.js', ROOT / 'glb.js', ROOT / 'glb-import.js', ROOT / ('tests/models.js' if models else 'tests/interop.js')]:
        (temp / path.name).write_bytes(path.read_bytes())
        scripts.append(path.name)
    page.write_text('<!doctype html><meta charset=utf-8><pre id="report"></pre>' + ''.join(
        f'<script src="{name}"></script>' for name in scripts))
    # --dump-dom can return while GLTFExporter is still writing its Blob.
    # Serve only the disposable fixtures, never the project or browser profile.
    done = Event()

    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *args):
            super().__init__(*args, directory=str(temp))

        def log_message(self, *args):
            pass

        def do_POST(self):
            size = int(self.headers.get('Content-Length', 0))
            if self.path != '/report' or self.headers.get('Origin') != origin or not 0 < size <= 100000:
                self.send_error(400)
                return
            self.server.report = self.rfile.read(size).decode().strip()
            self.send_response(204)
            self.end_headers()
            done.set()

    with ThreadingHTTPServer(('127.0.0.1', 0), Handler) as server:
        origin = 'http://127.0.0.1:' + str(server.server_port)
        Thread(target=server.serve_forever, daemon=True).start()
        browser = subprocess.Popen([sys.argv[1] if len(sys.argv)>1 else EDGE, '--headless',
            '--user-data-dir=' + str(Path(folder) / 'profile'), '--no-first-run', '--disable-extensions',
            origin + '/index.html'], stderr=subprocess.DEVNULL)
        try:
            # The downloaded corpus now also poses nine complete rigs 120 times.
            if not done.wait(360 if models else 80):
                sys.exit('Timed out waiting for the browser report')
            print(server.report)
            if not server.report.endswith('PASS'):
                sys.exit(1)
        finally:
            server.shutdown()
            if browser.poll() is None:
                browser.terminate()
            browser.wait(timeout=10)
