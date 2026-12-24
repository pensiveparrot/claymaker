"""ClayMaker for AI clients: a stdio MCP server and a one-shot CLI.

Standard library only. The offline app does the work in one warm, headless
browser page. This file moves files in and out and speaks JSON-RPC.
"""
import argparse
import base64
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
import queue
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time

from clay_tools import MAX_BYTES, TOOLS, check, publish

ROOT = Path(__file__).resolve().parents[1]
VERSIONS = ('2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05')
MODELS = ('.obj', '.glb', '.fbx', '.gltf', '.usda', '.usd', '.usdc', '.usdz', '.ply', '.off', '.stl')
COMPANIONS = ('.mtl', '.bin', '.png', '.jpg', '.jpeg', '.webp', '.bmp', '.gif', '.usd', '.usda', '.usdc', '.usdz')
KINDS = {'.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript; charset=utf-8'}
OUTPUTS = {'image': 'preview.png', 'glb': 'scene.glb', 'project': 'scene.clay.obj'}
EXPORT = re.compile(r'model(-color|-motion)?(\.clay)?\.(obj|glb|fbx|usda|usdz|stl|ply|off)')


def find_browser():
    """An installed browser. Chrome comes first: on Ubuntu only it may use its sandbox."""
    names = ('google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge')
    places = [r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe', r'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
              r'C:\Program Files\Google\Chrome\Application\chrome.exe',
              *(f'/Applications/{name}.app/Contents/MacOS/{name}' for name in ('Google Chrome', 'Microsoft Edge', 'Chromium'))]
    return next(filter(None, map(shutil.which, names)), None) or next((p for p in places if Path(p).exists()), names[0])


class Studio:
    """One warm page of the offline app, reused by every job.

    Loopback serves the page under a random path, so models travel as raw
    bytes and no other page can reach them. Jobs share no state: each starts
    by loading its own model. The page never finishes loading on purpose. When
    this process ends, however it ends, that load ends with it and --dump-dom
    makes the browser quit. No window is left behind.
    """
    IDLE, LIMIT = 600, 120

    def __init__(self, browser):
        self.browser, self.process, self.server, self.timer = browser, None, None, None
        self.lock = threading.RLock()

    def open(self):
        page = (ROOT/'index.html').read_bytes()
        names = re.findall(r'<script src="([\w-]+\.js)"', page.decode('utf8'))
        self.files = {name: (ROOT/name).read_bytes() for name in ['workspace.css', *names]}
        # The page loads test.js when asked to. Here that is the job runner.
        self.files.update({'index.html': page, 'test.js': Path(__file__).with_name('job.js').read_bytes()})
        self.key = '/' + secrets.token_urlsafe(24) + '/'
        self.jobs, self.replies, self.closing = queue.Queue(), queue.Queue(), threading.Event()
        self.inputs, self.outputs = [], {}
        self.server = Loopback(('127.0.0.1', 0), page_handler(self))
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.profile = Path(tempfile.mkdtemp(prefix='clay-'))
        # What the browser complains about is the best hint when it quits.
        try:
            with (self.profile/'said.txt').open('wb') as said:
                self.process = subprocess.Popen(
                    [self.browser, '--headless', '--dump-dom', f'--user-data-dir={self.profile}', '--no-first-run', '--disable-extensions',
                     '--disable-background-networking', '--enable-unsafe-swiftshader',
                     f'http://127.0.0.1:{self.server.server_port}{self.key}index.html?test'], stdout=subprocess.DEVNULL, stderr=said)
        except OSError:
            self.close()
            raise ValueError(f'No browser at {self.browser}. Install Chrome, Chromium or Edge, or name one with --browser') from None

    def last_words(self):
        """Why the browser quit, as far as it says. Start-up chatter is left out."""
        lines = (self.profile/'said.txt').read_text(encoding='utf8', errors='replace').splitlines()
        telling = [line.split('] ')[-1].strip() for line in lines if re.search(r'FATAL|sandbox|unknown|error while|cannot|not found', line, re.I)]
        return ' It said: ' + ' / '.join(telling[-2:])[:300] if telling else ''

    def run(self, job, inputs):
        with self.lock:
            if self.timer:
                self.timer.cancel()
            if self.process is None or self.process.poll() is not None:
                self.close()
                self.open()
            self.inputs, self.outputs = inputs, {}
            self.jobs.put(json.dumps(job).encode())
            stop = time.monotonic() + self.LIMIT
            try:
                while True:
                    try:
                        report = json.loads(self.replies.get(timeout=.5))
                        break
                    except queue.Empty:
                        if self.process.poll() is not None:
                            reason = self.last_words()
                            self.close()
                            raise ValueError(f'The browser stopped during this job.{reason} It needs WebGL 2 and enough memory. '
                                             'Try a smaller model, or another browser with --browser') from None
                        if time.monotonic() > stop:
                            self.close()
                            raise ValueError(f'Stopped after {self.LIMIT} seconds. Try a smaller model or fewer steps') from None
                if report.pop('broken', False):
                    self.close()
                if 'error' in report:
                    raise ValueError(report['error'])
                return report, self.outputs
            finally:
                self.inputs = []
                self.timer = threading.Timer(self.IDLE, self.close)
                self.timer.daemon = True
                self.timer.start()

    def close(self):
        """End the browser now. Its profile is disposable, so nothing is lost."""
        with self.lock:
            if self.server is None:
                return
            if self.process is not None:
                # Its helpers notice and leave by themselves. On a busy computer
                # Windows may need a while to report the end. Do not depend on it.
                self.process.kill()
                try:
                    self.process.wait(5)
                except subprocess.TimeoutExpired:
                    pass
            self.closing.set()
            self.server.shutdown()
            self.server.server_close()
            for _ in range(30):  # A helper may hold a file for a moment longer.
                shutil.rmtree(self.profile, ignore_errors=True)
                if not self.profile.exists():
                    break
                time.sleep(.1)
            self.process = self.server = None


class Loopback(ThreadingHTTPServer):
    daemon_threads = True
    # On Windows this option would let another program share the port.
    allow_reuse_address = False

    def handle_error(self, *_):
        pass  # The browser drops its open requests when it quits.


def page_handler(studio):
    class Page(BaseHTTPRequestHandler):
        protocol_version = 'HTTP/1.1'

        def log_message(self, *_):
            pass

        def answer(self, data=b'', status=200, kind='application/octet-stream'):
            self.send_response(status)
            self.send_header('Content-Length', str(len(data)))
            self.send_header('Content-Type', kind)
            self.send_header('Cache-Control', 'no-store')
            # Nothing a model file says may reach another address.
            self.send_header('Content-Security-Policy', "default-src 'self' 'unsafe-inline' data: blob:")
            self.end_headers()
            self.wfile.write(data)

        def name(self):
            return self.path.split('?')[0].removeprefix(studio.key) if self.path.startswith(studio.key) else ''

        def do_GET(self):
            name = self.name()
            if name in studio.files:
                self.answer(studio.files[name], kind=KINDS[Path(name).suffix])
            elif name == 'job':
                try:
                    self.answer(studio.jobs.get(timeout=20), kind='application/json')
                except queue.Empty:
                    self.answer(status=204)
            elif name == 'hold':
                studio.closing.wait()
                self.answer(status=404)
            elif re.fullmatch(r'input/\d+', name) and int(name[6:]) < len(studio.inputs):
                self.answer(studio.inputs[int(name[6:])])
            else:
                self.answer(status=404)

        def do_POST(self):
            name, size = self.name(), int(self.headers.get('Content-Length', -1))
            if not name or not 0 <= size <= MAX_BYTES:
                return self.answer(status=404)
            data = self.rfile.read(size)
            if name == 'done':
                studio.replies.put(data)
            elif name.startswith('output/') and (name[7:] in OUTPUTS or EXPORT.fullmatch(name[7:])):
                studio.outputs[name[7:]] = data
            self.answer()
    return Page


def read_source(root, name, endings=MODELS):
    """Bytes of one workspace file. Links and names that lead outside fail."""
    if not re.fullmatch(r'(?:job-[a-z0-9_]+/)?[\w -][\w .-]*\.\w+', name, re.I) or not name.lower().endswith(endings):
        raise ValueError(f'{name[:80]}: expected a workspace file ending in {", ".join(endings)}')
    path = (root/name).resolve()
    if not path.is_relative_to(root):
        raise ValueError('That file is outside the workspace')
    if not path.is_file():
        raise ValueError(f'{name[:80]}: no such file in the workspace')
    with path.open('rb') as f:
        data = f.read(MAX_BYTES + 1)
    if not 0 < len(data) <= MAX_BYTES:
        raise ValueError(f'Expected a model of 1 byte to {MAX_BYTES // 1_000_000} MB')
    return data


def execute(config, tool, args):
    check(tool, args)
    inputs, job = [], dict(args, tool=tool)

    def attach(name, endings=MODELS):
        inputs.append(read_source(config.workspace, name, endings))
        return len(inputs) - 1

    if 'source' in args:
        job['input'] = attach(args['source'], ('.json',) if tool == 'clay_model' else MODELS)
        job['companions'] = [dict(name=name, input=attach(name, COMPANIONS)) for name in args.get('companions', [])]
    if 'shapeMix' in args:
        job['shapeMix'] = dict(args['shapeMix'], input=attach(args['shapeMix']['source']))
    report, outputs = config.studio.run(job, inputs)
    content = []
    if outputs:
        folder = Path(tempfile.mkdtemp(prefix='job-', dir=config.workspace))
        try:
            report['files'] = {}
            for key, data in outputs.items():
                file = OUTPUTS.get(key, key)
                (folder/file).write_bytes(data)
                report['files'][key] = folder.name + '/' + file
                if key == 'image':
                    content.append(dict(type='image', mimeType='image/png', data=base64.b64encode(data).decode()))
        except Exception:
            shutil.rmtree(folder)
            raise
    return [dict(type='text', text=json.dumps(report)), *content]


def listing():
    for name, tool in TOOLS.items():
        yield dict(name=name, title=tool['title'], description=tool['about'], inputSchema=publish(tool['schema']),
                   annotations=dict(readOnlyHint=tool['read'], destructiveHint=False, idempotentHint=tool['read'], openWorldHint=False))


PROMPTS = {
    'model-character': ('Model a character', 'The full method: proportions, body, clothes, face, joints and clips, with a look after every step.', [('request', 'Who or what to model, in your own words', True)]),
    'anime-character': ('Model an anime character', 'The rules that make a character read as anime: proportions, face, eyes, hair, colors for two-tone shading, lines and pose.', [('request', 'Who to model, in your own words', True)]),
    'rig-and-animate': ('Rig and animate a model', 'Give a model a skeleton and motion, for characters in one piece or in parts.', [('source', 'Workspace file, for example job-x/scene.clay.obj', True), ('request', 'What it should do', True)]),
    'review-model': ('Review and improve a model', 'Look at a model like an art director and fix its three weakest points.', [('source', 'Workspace file', True)])}
RESOURCES = {
    'clay://playbook': ('Playbook', 'How to get good characters out of these tools', 'text/markdown', 'tools/playbook.md'),
    'clay://guide': ('Tool guide', 'Every tool in detail, with examples', 'text/markdown', 'tools/README.md'),
    'clay://recipes/fox-spirit': ('Example recipe: fox spirit', 'A complete rigged character with 28 parts and 3 clips', 'application/json', 'recipes/fox-spirit.recipe.json'),
    'clay://recipes/snow-friend': ('Example recipe: snow friend', 'The smallest useful character: 6 parts, 4 joints', 'application/json', 'recipes/snow-friend.recipe.json')}


def prompt(name, given):
    if name not in PROMPTS:
        raise ValueError('Unknown prompt')
    title, _, wanted = PROMPTS[name]
    missing = [key for key, _, needed in wanted if needed and not isinstance(given.get(key), str)]
    if missing:
        raise ValueError('Missing argument: ' + ', '.join(missing))
    sections = (ROOT/'tools'/'playbook.md').read_text(encoding='utf8').split('\n## ')
    text = next(s for s in sections if s.startswith(name + '\n')).split('\n', 1)[1].strip()
    # Only the placeholders of the first line are filled in, once.
    text = re.sub(r'\{(source|request)\}', lambda m: given.get(m[1], '')[:2000], text)
    return dict(description=title, messages=[dict(role='user', content=dict(type='text', text=text))])


def respond(config, method, params):
    if method == 'initialize':
        version = params.get('protocolVersion')
        return dict(protocolVersion=version if version in VERSIONS else VERSIONS[0], capabilities={'tools': {}, 'prompts': {}, 'resources': {}},
                    serverInfo=dict(name='claymaker', title='ClayMaker', version='2.0.0'),
                    instructions='Model, rig, animate and render 3D characters. New character: read the prompt model-character or the resource clay://playbook, then use clay_model. '
                                 'Existing file: clay_inspect and clay_render first. Every tool that writes returns a new project path. Use it as source for the next step.')
    if method == 'ping':
        return {}
    if method == 'tools/list':
        return dict(tools=list(listing()))
    if method == 'tools/call':
        try:
            return dict(content=execute(config, params.get('name'), params.get('arguments', {})))
        except (ValueError, OSError, subprocess.SubprocessError, TypeError) as exc:
            return dict(isError=True, content=[dict(type='text', text=str(exc)[:600])])
    if method == 'prompts/list':
        return dict(prompts=[dict(name=name, title=title, description=about, arguments=[dict(name=key, description=what, required=needed) for key, what, needed in wanted])
                             for name, (title, about, wanted) in PROMPTS.items()])
    if method == 'prompts/get':
        return prompt(params.get('name'), params.get('arguments') or {})
    if method == 'resources/list':
        return dict(resources=[dict(uri=uri, name=uri.split('//')[1], title=title, description=about, mimeType=kind) for uri, (title, about, kind, _) in RESOURCES.items()])
    if method == 'resources/templates/list':
        return dict(resourceTemplates=[])
    if method == 'resources/read':
        if params.get('uri') not in RESOURCES:
            raise ValueError('Unknown resource')
        _, _, kind, path = RESOURCES[params['uri']]
        return dict(contents=[dict(uri=params['uri'], mimeType=kind, text=(ROOT/path).read_text(encoding='utf8'))])
    return None


def serve(config, lines=sys.stdin.buffer):
    for line in lines:
        reply = {'jsonrpc': '2.0', 'id': None}
        try:
            request = json.loads(line)
            if not isinstance(request, dict) or request.get('jsonrpc') != '2.0' or not isinstance(request.get('method'), str):
                raise ValueError('Invalid request')
            if 'id' not in request:
                continue
            reply['id'] = request['id']
            params = request.get('params', {})
            if not isinstance(params, dict):
                raise ValueError('Invalid params')
            result = respond(config, request['method'], params)
            reply.update({'error': dict(code=-32601, message='Method not found')} if result is None else {'result': result})
        except json.JSONDecodeError:
            reply['error'] = dict(code=-32700, message='Invalid JSON-RPC request')
        except (ValueError, RecursionError) as exc:
            named = reply['id'] is not None and str(exc).startswith(('Unknown', 'Missing'))
            reply['error'] = dict(code=-32602 if named else -32600, message=str(exc) if named else 'Invalid JSON-RPC request')
        print(json.dumps(reply), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--workspace', required=True, type=Path, help='Folder for models and results. Nothing outside it is read or written')
    parser.add_argument('--browser', default=os.environ.get('CLAY_BROWSER') or find_browser(), help='Browser that draws. Found by itself when it is Chrome, Chromium or Edge')
    parser.add_argument('--run', choices=TOOLS, help='Run one tool with a JSON object from stdin instead of serving MCP')
    config = parser.parse_args()
    config.workspace = config.workspace.resolve()
    config.workspace.mkdir(parents=True, exist_ok=True)
    config.studio = Studio(config.browser)
    try:
        if config.run:
            print(execute(config, config.run, json.load(sys.stdin))[0]['text'])
        else:
            serve(config)
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        parser.error(str(error))
    finally:
        config.studio.close()
