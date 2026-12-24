"""Run the offline UI and geometry checks in disposable Chromium profiles.

    python tests/browser.py [BROWSER] [--only TEXT] [--bench]

Pages are independent, so they run side by side, as many as the computer has
room for right now. A page that ran out of time gets a second try on its own.
Results print in a fixed order, whichever page finishes first. --bench runs
the speed comparisons instead. Each one also proves its fast path returns the
slow path's result.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import html
import os
import re
import subprocess
import sys
import tempfile
import time

root = Path(__file__).resolve().parents[1].as_uri()
PAGES = [('tests/model.html', '900,700'), ('tests/rig.html', '900,700'), ('tests/tree.html', '900,700'), ('tests/formats.html', '900,700'), ('tests/remesh.html', '900,700'), ('tests/autorig.html', '900,700'), ('tests/recipe.html', '900,700'), ('tests/fbx.html', '900,700'), ('tests/usd.html', '900,700'), ('tests/picture.html', '900,700'), ('index.html?test#studio', '1280,820'), ('index.html?test#dense', '1280,820'), ('index.html?test#brushes', '1280,820'), ('index.html?test#workspace', '1280,820'), ('index.html?test#rigging', '1280,820'), ('index.html?test#plugins', '1280,820'), ('index.html?test#lens', '1280,820'), ('index.html?test#monkey', '1280,820'), ('index.html?test#phone', '390,780'), ('index.html?test#figure', '1280,820'), ('index.html?test#figure', '660,760'),
         ('tests/exchange.html', '1280,820'), ('index.html?test', '1280,820'),
         ('index.html?test', '660,760'), ('index.html?test#ridges', '1280,820')]
# Each page reports measurements as data attributes on the document.
FACTS = [('data-pull', 'Move history bytes (IDs + XYZ/full XYZ)'),
         ('data-standard', 'standard inward or flat (classic/steady)'),
         ('data-clay', 'clay inward or flat (classic/steady)'), ('data-figure', ''), ('data-model', ''), ('data-rig', ''), ('data-tree', ''), ('data-formats', ''), ('data-remesh', ''), ('data-studio', ''), ('data-dense', ''), ('data-brushes', ''), ('data-workspace', ''), ('data-lens', ''), ('data-monkey', ''), ('data-phone', ''), ('data-autorig', ''), ('data-rigging', ''), ('data-recipe', ''), ('data-fbx', ''), ('data-usd', ''), ('data-picture', ''),
         ('data-backups', 'Stroke backup bytes (Mask/Paint/geometry/full)'),
         ('data-tint-bytes', 'Attribute bytes (Mask/Paint/full)'),
         ('data-sculpt-bytes', 'Standard bytes (partial/full)'), ('data-move-bytes', 'Move bytes (partial/full)')]


def free_processors(seconds=.6):
    """How many processors nobody is using right now."""
    count = os.cpu_count() or 2
    if os.name != 'nt':
        return max(0, count - os.getloadavg()[0])
    from ctypes import byref, c_ulonglong, windll

    def times():
        idle, kernel, user = c_ulonglong(), c_ulonglong(), c_ulonglong()
        windll.kernel32.GetSystemTimes(byref(idle), byref(kernel), byref(user))
        return idle.value, kernel.value + user.value  # Kernel time includes idle time.
    first = times()
    time.sleep(seconds)
    last = times()
    return count * (last[0] - first[0]) / max(1, last[1] - first[1])


def run(job, limit=75):
    page, size = job
    bench = page.endswith('-benchmark.html')
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as profile:
        try:
            result = subprocess.run([browser, '--headless', '--user-data-dir=' + profile,
                '--no-first-run', '--disable-extensions', '--enable-unsafe-swiftshader', '--window-size=' + size,
                '--virtual-time-budget=20000', '--dump-dom', root + '/' + page],
                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, timeout=limit).stdout.decode()
        except subprocess.TimeoutExpired:
            result = f'<title>No verdict within {limit} seconds</title>'
    title = re.search(r'<title>(.*?)</title>', result, re.S)
    title = title[1] if title else 'Missing title'
    if bench:
        text = re.search(r'<pre[^>]*>(.*?)</pre>', result, re.S)
        text = html.unescape(text[1]).strip() if text else ''
        return bool(text), f'{page} ' + ('OK\n' + text if text else 'FAIL: no result')
    lines = [f'{page} {size} {title}']
    for name, label in FACTS:
        fact = re.search(name + r'="([^"]+)"', result)
        if fact:
            lines.append((label + ': ' if label else '') + fact[1].replace('·', '/'))
    return title == 'PASS', '\n'.join(lines)


if __name__ == '__main__':
    args = sys.argv[1:]
    only = args.pop(args.index('--only') + 1) if '--only' in args else ''
    bench = '--bench' in args
    paths = [a for a in args if a not in ('--only', '--bench')]
    browser = paths[0] if paths else r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
    pages = [('tests/' + p.name, '1280,820') for p in sorted(Path(__file__).parent.glob('*-benchmark.html'))] if bench else PAGES
    jobs = [job for job in pages if only in ' '.join(job)]
    if not jobs:
        sys.exit('No page matches ' + only)
    # Leave half the free processors to everyone else; one page mostly uses one.
    with ThreadPoolExecutor(max(1, min(len(jobs), int(free_processors() // 2)))) as pool:
        results = list(pool.map(run, jobs))
    for at, (ok, text) in enumerate(results):
        if not ok and not text.split('\n')[0].endswith(' FAIL') and not bench:
            # It never finished, as happens on a very busy computer.
            ok, text = run(jobs[at], 150)
            results[at] = ok, text.replace('\n', ' (second try, alone)\n', 1) if '\n' in text else text + ' (second try, alone)'
    print('\n'.join(text for _, text in results))
    sys.exit(not all(ok for ok, _ in results))
