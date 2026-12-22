"""Run the offline UI and geometry checks in disposable Chromium profiles."""
from pathlib import Path
import re
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1].as_uri()
browser = sys.argv[1] if len(sys.argv) > 1 else r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
failed = False
for page, size in [('index.html?test#figure','1280,820'), ('index.html?test#figure','660,760'), ('tests/exchange.html', '1280,820'), ('index.html?test', '1280,820'), ('index.html?test', '660,760'),
                   ('index.html?test#ridges', '1280,820'), ('index.html?test#duel', '1280,820'), ('index.html?test#duel', '660,760')]:
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        result = subprocess.check_output([browser, '--headless', '--user-data-dir=' + profile,
            '--no-first-run', '--disable-extensions', '--enable-unsafe-swiftshader', '--window-size=' + size,
            '--virtual-time-budget=9000', '--dump-dom', root + '/' + page], stderr=subprocess.PIPE, timeout=60)
        title = re.search(r'<title>(.*?)</title>', result.decode(), re.S)
        print(page, size, title[1] if title else 'Missing title')
        pull = re.search(rb'data-pull="(\d+/\d+)"', result)
        if pull:
            print('Move history bytes (IDs + XYZ/full XYZ):', pull[1].decode())
        transfer = re.search(rb'data-move-bytes="(\d+/\d+)"', result)
        duel = re.search(r'data-duel="([^"]+)"', result.decode())
        for brush, counts in re.findall(rb'data-(standard|clay)="([0-9/]+)"', result):
            print(brush.decode(), 'inward or flat (classic/steady):', counts.decode())
        figure = re.search(r'data-figure="([^"]+)"', result.decode())
        if figure:
            print(figure[1])
        if duel:
            print(duel[1].replace('·', '/'))
        backups = re.search(rb'data-backups="([0-9/]+)"', result)
        if backups:
            print('Stroke backup bytes (Mask/Paint/geometry/full):', backups[1].decode())
        sculpt = re.search(rb'data-sculpt-bytes="(\d+/\d+)"', result)
        tint = re.search(rb'data-tint-bytes="([0-9/]+)"', result)
        if tint:
            print('Attribute bytes (Mask/Paint/full):', tint[1].decode())
        if sculpt:
            print('Standard bytes (partial/full):', sculpt[1].decode())
        if transfer:
            print('Move bytes (partial/full):', transfer[1].decode())
        if not title or title[1] != 'PASS':
            failed = True
sys.exit(int(failed))
