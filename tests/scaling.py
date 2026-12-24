"""Measure how the cost of every operation grows with the model.

    python tests/scaling.py [--save]

Each operation runs in the real editor on one sphere at 65,538, 262,146 and
1,048,578 points, and the ones a stroke needs also at 4,194,306. From the
times it fits the growth: 0 means the size of the model does not matter, 1
means twice the model takes twice as long, 2 would mean four times as long.

Two promises are checked. Brushes, picking and undo cost what they touch,
never what the model holds. Everything that must visit the whole model visits
it a fixed number of times. An operation that grows faster fails the run.
"""
from math import log
from pathlib import Path
import os
import sys
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).parent))
from browser import free_processors

ROOT = Path(__file__).resolve().parents[1]
SIZES = [65538, 262146, 1048578, 4194306]
# The fitted growth may be this large. Memory that no longer fits the cache
# makes an honest single pass look like 1.2, sorting adds 0.1.
LIMITS = {'touched': .4, 'whole': 1.4}

MEASURE = '''async ([target,whole])=>{
  const rows=[],best=(work,tries=3)=>{let low=Infinity;for(let i=0;i<tries;i++){const t=performance.now();work();low=Math.min(low,performance.now()-t)}return low};
  const add=(name,kind,ms,note='')=>rows.push([name,kind,ms,note]),tries=target>600000?2:3;
  let parent=sphere();while(4*(parent.mask.length-2)+2<target)parent=subdivide(parent);
  let ball;const split=best(()=>{ball=subdivide(parent)},tries);parent=null;
  install(ball);frame();$('noSym').click();
  await new Promise(done=>setTimeout(done,60));while(warming)await new Promise(done=>setTimeout(done,20));
  const count=mesh.mask.length;
  if(whole){
    add('Subdivide to this size','whole',split);
    add('Build the search tree','whole',best(()=>plantTree(mesh.p,mesh.faces),tries));
    const copies=[0,1,2].map(()=>mesh.faces.slice());let next=0;
    add('Build the neighbor table','whole',best(()=>faceIncidence(copies[next++],count),tries));
    const fresh=new Float32Array(n.length);add('Compute every normal','whole',best(()=>normals(mesh,fresh),tries));
    add('Find the separate parts','whole',best(()=>{delete faceIncidence(mesh.levels.at(-1).faces,count).islands;meshIslands(mesh)},tries));
  }
  // Strokes: the ring shrinks as the model grows, so each dab touches about as many points.
  const radius=Math.round(64*Math.sqrt(65538/count)),slider=$('radius');slider.value=radius;slider.dispatchEvent(new Event('input',{bubbles:true}));
  const box=canvas.getBoundingClientRect(),at=(x,y)=>({pointerId:-1,button:0,pointerType:'keyboard',preventDefault(){},clientX:box.left+box.width/2+x,clientY:box.top+box.height/2+y});
  const middle=list=>list.slice().sort((a,b)=>a-b)[list.length>>1];
  for(const [k,tool] of ['Standard','Clay','Smooth','Move','Crease','Flatten','Paint','Mask'].entries()){
    [...$('brushes').children].find(b=>b.textContent===tool).click();
    const y=-70+20*k,moves=[];let t=performance.now();canvas.onpointerdown(at(-60,y));const touch=performance.now()-t;
    for(let i=1;i<=24;i++){t=performance.now();canvas.onpointermove(at(-60+i*radius/3,y+(i%2)*radius/8));moves.push(performance.now()-t)}
    t=performance.now();canvas.onpointerup({...at(-60+8*radius,y),type:'pointerup'});const lift=performance.now()-t,step=past.at(-1),touched=step.ids?.length??0;
    const seen=new Set();let kept=0;for(const value of Object.values(step))if(ArrayBuffer.isView(value)&&!seen.has(value.buffer)&&value.buffer!==mesh.positions.buffer){seen.add(value.buffer);kept+=value.byteLength}
    add(tool+': first touch','touched',touch);add(tool+': each further dab','touched',middle(moves),touched+' points');add(tool+': lift and store the undo step','touched',lift,Math.round(kept/1024)+' KB');
  }
  const steps=past.length;
  add('Undo one stroke','touched',best(()=>$('undo').click(),1));add('Redo one stroke','touched',best(()=>$('redo').click(),1));
  // One pick is shorter than the clock can tell: time 400 across the model, after a turn.
  yaw+=.3;camera();add('Find the point under the cursor','touched',best(()=>{for(let i=0;i<400;i++)hit(box.width/2+(i%20-10)*9,box.height/2+((i/20|0)-10)*9)},3)/400);
  if(whole){
    for(const [id,name] of [['growMask','Grow the mask'],['shrinkMask','Shrink the mask'],['blurMask','Blur the mask'],['sharpMask','Sharpen the mask'],['invertMask','Invert the mask'],['clearMask','Clear the mask'],['fillPaint','Fill with paint']])add(name,'whole',best(()=>$(id).click(),1));
    add('Step down a level','whole',best(()=>$('lower').click(),1));add('Step up a level','whole',best(()=>$('higher').click(),1));
    const flat=singleLevel(mesh.p.slice(),mesh.mask.slice(),mesh.faces.slice());
    for(const [key,format] of Object.entries(MODEL_FORMATS)){
      if(format.needs)continue;
      let bytes;add('Save as '+format.title,'whole',best(()=>{bytes=format.write(mesh,{base:clay})},1),(bytes.byteLength/1e6).toFixed(0)+' MB');
      if(format.read)add('Open '+format.title,'whole',best(()=>format.read(bytes),1));
      bytes=null;
    }
    add('Join points that a file split','whole',best(()=>joinSeams(flat),1));
    add('Put two sculpts in one scene','whole',best(()=>combine(flat,flat),1));
    let rig;add('Fit a chain of joints','whole',best(()=>{rig=fitChain(flat,6)},1));
    add('Skin every point to the joints','whole',best(()=>skinToJoints(flat,rig),1));
    add('Remesh on an even grid of 96','whole',best(()=>voxelRemesh(flat,{cells:96}),1));
    add('Reduce to half the triangles','whole',best(()=>reduceMesh(flat,flat.faces.length/6),1));
  }
  return {points:count,rows};
}'''


def growth(sizes, times):
    """Slope of log time over log size. The clock ticks in tenths of a millisecond: shorter single times all count as one tick."""
    xs = [log(n) for n in sizes]
    ys = [log(max(t, .1)) for t in times] if max(times) >= .1 else [log(max(t, 1e-4)) for t in times]
    mx, my = sum(xs) / len(xs), sum(ys) / len(ys)
    return sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)


def show(ms):
    return f'{ms:.3f}' if ms < .1 else f'{ms:.2f}' if ms < 10 else f'{ms:.0f}'


def measure(browser, whole, table):
    """One pass over every size. Times only ever get shorter: the rest of the computer can add time, never take it away."""
    for size in SIZES:
        # A new page per size: nothing is left over from the size before.
        page = browser.new_page(viewport=dict(width=1440, height=900))
        page.on('pageerror', lambda e: print('page error:', str(e)[:300], file=sys.stderr))
        page.goto(ROOT.as_uri() + '/index.html')
        page.wait_for_timeout(300)
        result = page.evaluate(MEASURE, [size, whole and size <= SIZES[2]])
        for name, kind, ms, note in result['rows']:
            row = table.setdefault(name, dict(kind=kind, times={}, notes={}))
            row['times'][size] = min(ms, row['times'].get(size, ms))
            row['notes'][size] = note
        page.close()
        print(f'{time.time() - start:4.0f} s  {size:,} points', file=sys.stderr, flush=True)


def slow(table):
    return {row['kind'] for row in table.values() if growth(list(row['times']), list(row['times'].values())) >= LIMITS[row['kind']]}


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf8')
    free = [free_processors()]
    table, start = {}, time.time()
    with sync_playwright() as play:
        browser = play.chromium.launch(channel='msedge', headless=True, args=['--use-angle=d3d11', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=8192'])
        measure(browser, True, table)
        again = slow(table)
        # A busy computer adds time, and adds most to the largest model. Each further pass can only
        # shorten a time, so what is still too slow after three more is slow in earnest.
        for _ in range(3):
            if not slow(table):
                break
            print('Measuring again: ' + ', '.join(sorted(slow(table))), file=sys.stderr, flush=True)
            measure(browser, 'whole' in slow(table), table)
        browser.close()
    free.append(free_processors())
    lines = [f'Milliseconds at {", ".join(f"{n:,}" for n in SIZES)} points, then the fitted growth: 0 = the size of the model does not matter, 1 = twice the model takes twice as long.',
             f'Free processors before and after: {free[0]:.0f} and {free[1]:.0f} of {os.cpu_count()}.' + (' Measured again where the first pass was too slow.' if again else '')]
    for kind, title in (('touched', 'Costs what it touches. Growth must stay under ' + str(LIMITS['touched']) + '.'), ('whole', 'Visits the whole model a fixed number of times. Growth must stay under ' + str(LIMITS['whole']) + '.')):
        lines.append(title)
        for name, row in table.items():
            if row['kind'] != kind:
                continue
            slope = growth(list(row['times']), list(row['times'].values()))
            notes = [str(note) for note in row['notes'].values() if note != '']
            note = f' ({" / ".join(n.split()[0] for n in notes)} {notes[0].split(maxsplit=1)[1]})' if notes else ''
            lines.append(f'{"ok  " if slope < LIMITS[kind] else "FAIL"} {name}: {" / ".join(show(t) for t in row["times"].values())} ms; growth {slope:.2f}{note}')
    failed = sum(line.startswith('FAIL') for line in lines)
    lines.append(f'{len(table)} operations, {failed} grow faster than promised. ' + ('FAIL' if failed else 'PASS'))
    print('\n'.join(lines))
    if '--save' in sys.argv and not failed:
        (ROOT/'tests'/'scaling-results.txt').write_text('\n'.join(lines) + '\n', encoding='utf8', newline='\n')
    elif '--save' in sys.argv:
        # The record is proof of a run that passed. A run that failed is shown, not kept.
        print('Not recorded: the run failed.', file=sys.stderr)
    sys.exit(bool(failed))
