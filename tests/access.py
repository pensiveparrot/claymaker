"""Audit every screen of the app, and the guide, with axe-core against WCAG 2.2 AA.

    python tests/access.py [--verbose]

The library is downloaded once, kept in the temporary folder, and must match
its pinned SHA-256 on every run.
Nothing about the project is sent anywhere. Needs Playwright and Edge.
"""
from concurrent.futures import ThreadPoolExecutor
import hashlib
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.request import urlopen
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
AXE = ('https://cdn.jsdelivr.net/npm/axe-core@4.10.3/axe.min.js', '880970c081707360e64f34cea25ff91892f5bc95675b0776925b9709dd8a68bb')
OPEN = "document.querySelectorAll('details').forEach(d=>{if(d.checkVisibility())d.open=true})"
BRUSH = "[...$('brushes').children].find(b=>b.textContent==='%s').click()"
# Each screen: name, setup script, window size.
WIDE, TALL, PHONE = (1440, 900), (820, 1180), (390, 844)
LACKING = ("reviewed={};reviewImport(importUSD(new TextEncoder().encode('#usda 1.0\\ndef Xform \"World\" (\\n references = [@props/chair.usd@, @look/wood.mtlx@]\\n)\\n{\\n def SkelRoot \"Hero\"\\n {\\n  def Skeleton \"Bones\"\\n  {\\n  }\\n }\\n"
           " def Mesh \"Body\"\\n {\\n  int[] faceVertexCounts = [3]\\n  int[] faceVertexIndices = [0, 1, 2]\\n  point3f[] points = [(0, 0, 0), (1, 0, 0), (0, 1, 0)]\\n }\\n}\\n')),'usd')")
SCREENS = [('Start', '', WIDE), ('Start, tablet', '', TALL), ('Start, phone', '', PHONE), ('Options, phone', "$('panelToggle').click()", PHONE)]
SCREENS += [('Brush ' + b, BRUSH % b + ';' + OPEN, WIDE) for b in ('Move', 'Pull', 'Layer', 'Smooth', 'Mask', 'Polish', 'Stamp', 'Paint')]
SCREENS += [
    ('Mask by island', BRUSH % 'Mask' + ";$('islandShape').click();" + OPEN, WIDE),
    ('Studio panel', "$('studioMode').click()", WIDE), ('History panel', "$('historyMode').click()", WIDE),
    ('New sculpt', "$('newMesh').click();" + OPEN, WIDE), ('Transform', "$('transform').click();" + OPEN, WIDE),
    ('New sculpt, phone', "$('newMesh').click();" + OPEN, PHONE), ('Transform, phone', "$('transform').click();" + OPEN, PHONE),
    ('Export', "$('exportMenu').click()", WIDE), ('Command search', "$('commands').click()", WIDE), ('Command search, no match', "$('commands').click();commandText.value='zzz';commandText.oninput()", WIDE),
    ('Input and access', "$('preferences').click()", WIDE), ('Drafts', "$('drafts').click()", WIDE), ('About', "$('about').click()", WIDE), ('Model sheet', "$('openSheet').click()", WIDE),
    ('Plugins, asking first', "ClayMaker.plugin({name:'Bells',about:'One bell',setup:clay=>clay.command('Ring',()=>{})});reviewPlugin(new File(['// Makes bells.'],'bells.js'))", WIDE), ('Plugins, phone', "openPlugins()", PHONE),
    ('Import beside a sculpt', "checkpoint('Edit');reviewImport(importSTL(binarySTL(primitive('Box',1))),'stl')", WIDE),
    ('Import review', "reviewImport(importOBJ('v 0 0 0\\nv 1 0 0\\nv 0 1 0\\nf 1 2 3'))", WIDE),
    # A USD scene that opened in part: its notes, and the offer to fetch the files it lacks.
    ('Import of a scene that lacks files', LACKING, WIDE), ('Import of a scene that lacks files, phone', LACKING, PHONE),
    ('Animate', "$('newMesh').click();$('figurineExample').click();$('animate').click();" + OPEN, WIDE),
    ('Animate, phone', "$('newMesh').click();$('figurineExample').click();$('animate').click();" + OPEN, PHONE),
    ('Large controls', "$('largeUI').checked=true;applyInputOptions(false);" + OPEN, WIDE), ('High contrast', "$('contrastUI').checked=true;applyInputOptions(false);" + OPEN, WIDE),
    ('Left-handed', "$('leftHand').checked=true;applyInputOptions(false)", WIDE), ('Forced colors', OPEN, WIDE), ('Remesh tools', "$('surfaceTools').open=true", TALL),
    # The guide is a page of its own.
    ('Guide', '', WIDE), ('Guide, phone', '', PHONE),
]
RUN = """async()=>{const r=await axe.run(document,{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'],resultTypes:['violations']});
  return {passes:r.passes.length,violations:r.violations.map(v=>({id:v.id,impact:v.impact,help:v.help,nodes:v.nodes.map(n=>n.target.join(' ')+' | '+(n.any[0]?.message||n.all[0]?.message||n.none[0]?.message||''))}))}}"""


def audit(screens, library):
    out = []
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='msedge', headless=True, args=['--use-angle=d3d11', '--ignore-gpu-blocklist'])
        for name, setup, (width, height) in screens:
            page = browser.new_page(viewport=dict(width=width, height=height), reduced_motion='reduce', color_scheme='dark', forced_colors='active' if name == 'Forced colors' else 'none')
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)[:200]))
            page.goto(ROOT.as_uri() + ('/guide.html' if name.startswith('Guide') else '/index.html'))
            page.wait_for_timeout(200)
            if setup:
                page.evaluate('()=>{' + setup + '}')
                page.wait_for_timeout(300)
            page.evaluate(library)
            out.append((name, page.evaluate(RUN), errors))
            page.close()
        browser.close()
    return out


if __name__ == '__main__':
    kept = Path(tempfile.gettempdir())/'claymaker-fixtures'/AXE[1]
    kept.parent.mkdir(exist_ok=True)
    if not kept.exists():
        try:
            with urlopen(AXE[0], timeout=45) as response:
                kept.write_bytes(response.read())
        except OSError:  # Some networks let curl through, but not Python.
            subprocess.run(['curl', '-fsSL', '--max-time', '60', '-o', str(kept), AXE[0]], check=True)
    data = kept.read_bytes()
    if hashlib.sha256(data).hexdigest() != AXE[1]:
        kept.unlink()
        sys.exit('Unexpected content: ' + AXE[0])
    groups = [SCREENS[i::4] for i in range(4)]
    with ThreadPoolExecutor(4) as pool:
        results = {name: (r, e) for part in pool.map(lambda g: audit(g, data.decode()), groups) for name, r, e in part}
    bad = 0
    for name, _, (width, height) in SCREENS:
        result, errors = results[name]
        found = result['violations']
        bad += len(found) + len(errors)
        print(f"{'FAIL' if found or errors else 'ok':4} {name} ({width} x {height}): {result['passes']} rules passed" + (f", {len(found)} broken" if found else ''))
        for v in found:
            print(f"       {v['impact']}: {v['help']} [{v['id']}] x{len(v['nodes'])}")
            for node in v['nodes'][:None if '--verbose' in sys.argv else 3]:
                print('         ' + node[:220].replace('\n', ' '))
        for e in errors:
            print('       script error: ' + e)
    print(f"{len(SCREENS)} screens, {bad} problems. {'FAIL' if bad else 'PASS'}")
    sys.exit(bool(bad))
