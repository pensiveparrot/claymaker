"""Sweep the layout: twelve window sizes, with a mouse and with touch, ten settings each.

    python tests/layout.py

In each of the 240 layouts nothing that floats over the picture may lie on
another floating thing, stick out of the picture, or make the page scroll
sideways. Where a panel is at work (New, Transform, Animate with either hand)
it may not cover the picture, and its main button must be in sight.
Touch matters: on a touch screen every button is taller.
Needs Playwright and Edge.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SIZES = [(320, 568), (360, 640), (390, 780), (540, 720), (600, 800), (660, 760), (720, 900), (940, 800), (1100, 800), (1200, 800), (1280, 820), (1600, 900)]
LARGE = "$('largeUI').checked=%s;applyInputOptions(false);"
SOLO = ("$('newMesh').click();$('olderStudies').open=true;$('kingfisherExample').click();"
        "[...$('brushes').children].find(b=>b.textContent==='Mask').click();$('islandShape').click();$('soloPart').click();")
LEFT = "$('leftHand').checked=%s;applyInputOptions(false);"
FIGURE = "$('newMesh').click();$('olderStudies').open=true;$('figureExample').click();"
# Each setting builds on the one before it, in one page per window. The third
# entry names the panel at work and the button that must stay in sight.
SETTINGS = [('as it opens', '', None), ('a model with a long name', "mesh.levels[0].name='Long name '.repeat(7);controls();", None), ('large controls', LARGE % 'true', None),
            ('left-handed', LARGE % 'false' + LEFT % 'true', None),
            ('Solo on one part', LEFT % 'false' + SOLO, None), ('Solo with large controls', LARGE % 'true', None),
            ('New', LARGE % 'false' + "$('exitSolo').click();$('newMesh').click();", ('builder', 'createMesh')),
            ('Transform', "$('cancelMesh').click();$('transform').click();", ('transformPanel', 'applyTransform')),
            ('Animate', "$('cancelTransform').click();" + FIGURE + "$('animate').click();", ('motion', 'playMotion')),
            ('Animate, left-handed', "$('cancelMotion').click();" + LEFT % 'true' + "$('animate').click();", ('motion', 'playMotion'))]
LOOK = """(()=>{
  const seen=el=>el.checkVisibility({visibilityProperty:true}),stage=canvas.getBoundingClientRect(),out=[];
  const afloat=['.views','.viewportTools','#navBar','#display','#exitSolo','#modelInfo'].map(s=>document.querySelector(s)).filter(seen).map(el=>[el.id||el.className,el.getBoundingClientRect()]).filter(([,r])=>r.width&&r.height);
  for(let i=0;i<afloat.length;i++){
    const [a,ra]=afloat[i];
    if(ra.left<stage.left-1||ra.right>stage.right+1||ra.top<stage.top-1||ra.bottom>stage.bottom+1)out.push(a+' sticks out of the picture');
    for(let j=i+1;j<afloat.length;j++){
      const [b,rb]=afloat[j],wide=Math.min(ra.right,rb.right)-Math.max(ra.left,rb.left),tall=Math.min(ra.bottom,rb.bottom)-Math.max(ra.top,rb.top);
      if(wide>1&&tall>1)out.push(`${a} lies on ${b} by ${Math.round(wide)} x ${Math.round(tall)} px`);
    }
  }
  if(document.documentElement.scrollWidth>innerWidth)out.push('the page scrolls sideways');
  return {count:afloat.length,found:out};
})()"""
WORK = """(([panel,button])=>{
  const stage=canvas.getBoundingClientRect(),box=$(panel).getBoundingClientRect(),key=$(button).getBoundingClientRect(),out=[];
  const wide=Math.min(stage.right,box.right)-Math.max(stage.left,box.left),tall=Math.min(stage.bottom,box.bottom)-Math.max(stage.top,box.top);
  if(!$(panel).checkVisibility()||!box.width)out.push('the panel did not open');
  else if(wide>1&&tall>1)out.push(`the panel covers ${Math.round(wide)} x ${Math.round(tall)} px of the picture`);
  if(stage.width<140||stage.height<140)out.push(`the picture is ${Math.round(stage.width)} x ${Math.round(stage.height)} px`);
  if(!(key.width>0&&key.left>=-1&&key.right<=innerWidth+1&&key.top>=-1&&key.bottom<=innerHeight+1))out.push(button+' is out of sight');
  if(document.documentElement.scrollWidth>innerWidth)out.push('the page scrolls sideways');
  return {count:3,found:out};
})"""


def sweep(jobs):
    out = []
    with sync_playwright() as p:
        browser = p.chromium.launch(channel='msedge', headless=True, args=['--use-angle=d3d11', '--ignore-gpu-blocklist'])
        for touch, (width, height) in jobs:
            page = browser.new_page(viewport=dict(width=width, height=height), has_touch=touch, is_mobile=touch)
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)[:200]))
            page.goto(ROOT.as_uri() + '/index.html')
            page.wait_for_timeout(300)
            for name, setup, work in SETTINGS:
                if setup:
                    page.evaluate('()=>{' + setup + '}')
                    page.wait_for_timeout(200)
                out.append((touch, width, height, name, page.evaluate(WORK, list(work)) if work else page.evaluate(LOOK), list(errors)))
                errors.clear()
            page.close()
        browser.close()
    return out


if __name__ == '__main__':
    jobs = [(touch, size) for touch in (False, True) for size in SIZES]
    with ThreadPoolExecutor(4) as pool:
        results = [r for part in pool.map(sweep, [jobs[i::4] for i in range(4)]) for r in part]
    results.sort(key=lambda r: (r[0], r[1]))
    bad = 0
    for touch in (False, True):
        for width, height in SIZES:
            rows = [r for r in results if r[0] == touch and (r[1], r[2]) == (width, height)]
            found = [f'{name}: {problem}' for _, _, _, name, look, errors in rows for problem in look['found'] + ['script error: ' + e for e in errors]]
            # A sweep that sees nothing floating has looked at the wrong page.
            found += [f'{name}: only {look["count"]} floating controls seen' for _, _, _, name, look, _ in rows if look['count'] < 3]
            bad += len(found)
            print(f"{'FAIL' if found else 'ok':4} {width} x {height}, {'touch' if touch else 'mouse'}: {len(rows)} settings")
            for line in found:
                print('       ' + line)
    print(f"{len(results)} layouts, {bad} problems. {'FAIL' if bad else 'PASS'}")
    sys.exit(bool(bad))
