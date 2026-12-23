"""Run the live test in a real browser window's engine and keep what it reports.

    python tests/live.py [--save FOLDER]     pictures and tests/live-results.txt

Uses the graphics card, like a visitor would. Needs Playwright and Edge.
The first line of the report says how busy the computer was: frame rates
measured beside other heavy programs come out lower.
"""
from pathlib import Path
import json
import sys
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
from browser import free_processors

ROOT = Path(__file__).resolve().parents[1]
sys.stdout.reconfigure(encoding='utf8')  # The report has arrows and dots. A pipe on Windows would refuse them.
folder = Path(sys.argv[sys.argv.index('--save') + 1]) if '--save' in sys.argv else None
free = [free_processors()]
with sync_playwright() as play:
    browser = play.chromium.launch(channel='msedge', headless=True, args=['--use-angle=d3d11', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=8192'])
    page = browser.new_page(viewport=dict(width=1440, height=960))
    broken = []
    page.on('pageerror', lambda e: (broken.append(1), print('page error:', str(e)[:400], file=sys.stderr)))
    page.on('console', lambda m: m.type == 'error' and print('console:', m.text[:600], file=sys.stderr))
    if folder:
        folder.mkdir(parents=True, exist_ok=True)
        page.expose_function('takePicture', lambda name: page.screenshot(path=folder/f'{name}.png') and None)
    page.goto(ROOT.as_uri() + '/index.html?live')
    end, last = time.time() + 170, ''
    while time.time() < end and not broken and page.title() not in ('PASS', 'FAIL', 'Stopped'):
        page.wait_for_timeout(500)
        now = page.evaluate("document.querySelector('#live strong')?.textContent??''")
        if now != last:
            print(f'{170 - (end - time.time()):5.0f} s  {now}', file=sys.stderr, flush=True)
            last = now
    verdict, report = page.title(), page.evaluate('window.liveReport??null')
    if folder:
        page.screenshot(path=folder/'report.png')
    browser.close()
free.append(free_processors())
if not report:
    sys.exit('No report. The last act was: ' + last)
lines = [f"{report['points']:,} points, {report['triangles']:,} triangles. {report['card']}, {report['threads']} threads. Free processors before and after: {free[0]:.0f} and {free[1]:.0f}."]
lines += [f'{name}: {value} ({note})' for name, value, note in report['rows']] + [('ok   ' if ok else 'FAIL ') + name for name, ok in report['checks']] + [verdict]
print('\n'.join(lines))
if folder:
    (ROOT/'tests'/'live-results.txt').write_text('\n'.join(lines) + '\n', encoding='utf8', newline='\n')
sys.exit(verdict != 'PASS')
