'use strict';
// Run index.html?test#rigbench in a normal browser, without virtual time.
function benchmarkRig(){
  const model=inkDancer(),posed=snapshot(model),rig=model.levels[0].rig;
  const base=new Float32Array(model.p.length),rotated=base.slice(),rebuilt=base.slice();
  normals(model,base);rotated.set(base);
  const timings=[[],[]];let error=0;
  for(let run=0;run<8;run++)for(let full=0;full<=1;full++){
    const blank=new Float32Array(0),start=performance.now();
    for(let frame=0;frame<120;frame++){
      poseRig(rig,frame,model.p,posed.p,full?blank:base,full?blank:rotated,model.faces);
      if(full)normals(posed,rebuilt);
    }
    if(run)timings[full].push(performance.now()-start);
  }
  for(let frame=0;frame<120;frame++){
    poseRig(rig,frame,model.p,posed.p,base,rotated,model.faces);normals(posed,rebuilt);
    for(let i=0;i<rotated.length;i++)error=Math.max(error,Math.abs(rotated[i]-rebuilt[i]));
  }
  const report=`120 frames: rotated vs rebuilt normals ${timings.map(t=>t.sort((a,b)=>a-b)[3].toFixed(2)).join(' / ')} ms; maximum component difference ${error}`;
  document.title=report;document.body.textContent=report;
}
benchmarkRig();
