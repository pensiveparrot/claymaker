"""Measure real strokes in the app at growing sizes.

    python tests/dense.py [--points 262146 1048578 4194306] [--json FILE]
                          [--root OTHER_CHECKOUT] [--no-files]

Each size opens the actual editor, splits a sphere, then sends trusted mouse
events through the browser. Reported times are main-thread work per pointer
event, frame intervals while drawing, and one-off setup costs.
"""
import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SETUP = '''(target)=>{
  const t0=performance.now();let m=sphere();while(m.levels.at(-1).count<target)m=subdivide(m);
  const split=performance.now()-t0,t1=performance.now();install(m);frame();$('noSym').click();
  window.__log=[];window.__frames=[];
  for(const type of ['pointerdown','pointermove','pointerup']){
    const own=canvas['on'+type];canvas['on'+type]=e=>{const t=performance.now();own.call(canvas,e);window.__log.push([type,performance.now()-t])};
  }
  let last=0;const tick=now=>{if(last)window.__frames.push(now-last);last=now;requestAnimationFrame(tick)};requestAnimationFrame(tick);
  return {split,install:performance.now()-t1,points:m.mask.length,triangles:m.faces.length/3};
}'''


FILES = '''()=>{
  const out={},time=(name,work)=>{const t=performance.now();try{const v=work();out[name]=+(performance.now()-t).toFixed(0);return v}catch(e){out[name]='failed: '+String(e.message).slice(0,120)}};
  for(const [key,f] of Object.entries(MODEL_FORMATS)){
    const bytes=time(key+' save',()=>f.write(mesh,{base:clay}));if(!bytes)continue;
    out[key+' MB']=+(bytes.byteLength/1e6).toFixed(1);
    const back=time(key+' open',()=>f.read(bytes));if(back&&back.faces.length!==mesh.faces.length)out[key+' open']='lost faces';
  }
  return out;
}'''


def stats(values):
    v = sorted(values)
    return dict(n=len(v), median=round(v[len(v)//2], 2), p95=round(v[int(.95*(len(v)-1))], 2), max=round(v[-1], 2)) if v else None


def measure(points, files=True, root=ROOT):
    with sync_playwright() as p:
        b = p.chromium.launch(channel='msedge', headless=True, args=['--use-angle=d3d11', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=8192'])
        page = b.new_page(viewport=dict(width=1440, height=900))
        page.goto(root.as_uri() + '/index.html')
        page.wait_for_timeout(300)
        out = page.evaluate(SETUP, points)
        page.wait_for_timeout(800)
        box = page.locator('#viewport').bounding_box()
        cx, cy = box['x'] + box['width']/2, box['y'] + box['height']/2
        for brush in ['Standard', 'Move', 'Smooth']:
            page.evaluate("b=>{[...$('brushes').children].find(x=>x.textContent===b).click();window.__log.length=0;window.__frames.length=0}", brush)
            for k in range(2):
                page.mouse.move(cx - 90, cy - 60 + 70*k)
                page.mouse.down()
                for i in range(40):
                    page.mouse.move(cx - 90 + 4.4*i, cy - 60 + 70*k + 14*((i//8) % 2))
                page.mouse.up()
                page.wait_for_timeout(250)
            log, frames = page.evaluate('()=>[window.__log,window.__frames]')
            pick = lambda t: stats([v for k, v in log if k == t])
            each = lambda t: [round(v, 1) for k, v in log if k == t]
            out[brush] = dict(touch=each('pointerdown'), move=pick('pointermove'), lift=each('pointerup'), frame=stats(frames))
        out['orbitThenPick'] = page.evaluate("()=>{yaw+=.3;camera();const t=performance.now();hit(canvas.clientWidth/2,canvas.clientHeight/2);return +(performance.now()-t).toFixed(2)}")
        out['undo'] = page.evaluate("()=>{const t=performance.now();$('undo').click();return +(performance.now()-t).toFixed(2)}")
        out['historyMB'] = page.evaluate("()=>{const seen=new Set();let n=0;for(const s of [...past,...future])for(const v of Object.values(s))if(ArrayBuffer.isView(v)&&!seen.has(v.buffer)&&v.buffer!==mesh.positions.buffer&&v.buffer!==mesh.weights.buffer&&v.buffer!==mesh.paint.buffer){seen.add(v.buffer);n+=v.buffer.byteLength}return +(n/1e6).toFixed(2)}")
        out['steps'] = page.evaluate('()=>past.length')
        if files:
            out['files'] = page.evaluate(FILES)
        b.close()
        return out


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--points', type=int, nargs='+', default=[262146, 1048578, 4194306])
    ap.add_argument('--json')
    ap.add_argument('--root', type=Path, default=ROOT, help='another checkout, to compare versions')
    ap.add_argument('--no-files', action='store_true', help='skip save and open timings')
    args = ap.parse_args()
    # One at a time: parallel runs would compete for the GPU and skew timings.
    results = []
    for n in args.points:
        try:
            r = measure(n, not args.no_files, args.root.resolve())
        except Exception as error:
            r = dict(points=n, failed=str(error).split('\n')[0][:200])
        results.append(r)
        print(json.dumps(r))
    if args.json:
        Path(args.json).write_text(json.dumps(results, indent=1), encoding='utf-8')
