'use strict';
// Run in the normal workspace, with test-mode storage isolation. Leave the
// original duel on screen so the viewer can carry on sculpting after the run.
async function liveDuel(report){
  function verifyGPU(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    renderModel(rotation,[2*scale/w,2*scale/h,2*panX/w,-2*panY/h],true);
    const full=n.slice();normals(mesh,full);
    if(!full.every((x,j)=>x===n[j]))throw Error('normal mismatch');
    return [mesh.p,full,mesh.mask,mesh.paint].every((cpu,i)=>{
      const gpu=new cpu.constructor(cpu.length);
      gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);gl.getBufferSubData(gl.ARRAY_BUFFER,0,gpu);
      return gpu.every((x,j)=>x===cpu[j]);
    })&&gl.getError()===gl.NO_ERROR;
  }
  const checks=[];
  function verify(ok,message){if(!ok)throw Error(message);checks.push(message)}
  $('newMesh').click();openExample(dragonDuel);
  const baseline=encode(mesh),points=mesh.mask.length,triangles=mesh.faces.length/3;
  verify(points>=64000&&points<=65538&&triangles>=127000&&triangles<=131072,'near-limit geometry');
  verify(meshIslands(mesh).groups.length>=80&&mesh.paint.every((v,i)=>i%4!==3||v===255),'painted parts');
  verify(encode(decode(baseline))===baseline,'editable source');
  const rect=canvas.getBoundingClientRect();
  const pointer=(u,v,p)=>({pointerType:'pen',pointerId:17,button:0,pressure:p,preventDefault(){},
    clientX:rect.left+rect.width/2+panX+u*scale,clientY:rect.top+rect.height/2+panY-v*scale});
  const capture=canvas.setPointerCapture;
  canvas.setPointerCapture=()=>{};
  try{
    $('noSym').click();if(!partLock)$('stayOnPart').click();
    $('radius').value=36;sliders();
    const choose=name=>Array.from($('brushes').children).find(b=>b.textContent===name).click();
    const start=past.length;
    verify(verifyGPU(),'initial WebGL data');
    let changed=0;
    // Exercise tentative input without adding history or leaving GPU edits.
    aim=[rect.width/2-.64*scale,rect.height/2-.13*scale];
    const key=key=>canvasKey({key,preventDefault(){}});
    key('Enter');key('ArrowRight');verify(!!drag?.partPatch,'keyboard started');key('Escape');
    verify(!drag&&past.length===start&&encode(mesh)===baseline&&verifyGPU(),'keyboard Escape rollback');
    const touch=(type,id)=>canvas.dispatchEvent(new PointerEvent(type,{...pointer(-.64,.13,.5),pointerType:'touch',pointerId:id,bubbles:true}));
    touch('pointerdown',21);verify(!!drag?.partPatch,'touch started');touch('pointerdown',22);
    verify(drag?.tool==='Gesture','two-finger takeover');touch('pointerup',21);touch('pointerup',22);
    verify(!drag&&past.length===start&&encode(mesh)===baseline&&verifyGPU(),'touch rollback');
    $('frontOnly').click();
    verify($('frontOnly').getAttribute('aria-pressed')==='true','front filtering enabled');
    // Replay pressure changes and repeated reversals on the same near-limit mesh.
    for(const name of ['Standard','Clay']){
      choose(name);
      const events=Array.from({length:96},(_,i)=>pointer(-.64+.09*Math.sin(i*.25),.13+.025*Math.sin(i*.5),.6+.4*Math.cos(i*.2)));
      function trace(batch){
        canvas.onpointerdown(pointer(-.64,.13,1));
        if(batch)canvas.onpointermove({...events.at(-1),getCoalescedEvents:()=>events});
        else events.forEach(e=>canvas.onpointermove(e));
        const p=mesh.p.slice();canvas.onpointercancel({...events.at(-1),type:'pointercancel'});return p;
      }
      const individual=trace(false),grouped=trace(true);
      verify(individual.some((v,i)=>v!==mesh.p[i]),name+' pressure stress edits');
      verify(individual.every((v,i)=>v===grouped[i]),name+' identical batched stroke');
      verify(individual.every((v,i)=>Math.abs(v-mesh.p[i])<=.35*radius()/scale),name+' retracing limit');
      verify(encode(mesh)===baseline&&verifyGPU()&&past.length===start,name+' stress rollback');
    }
    const brushes=Array.from($('brushes').children,b=>b.textContent).filter(name=>name!=='Mask');
    brushes.push('Mask');
    verify(brushes.includes('Polish'),'Polish available');
    for(const name of brushes){
      choose(name);report.textContent=`Dragon Duel · ${changed+1}/${brushes.length} · ${name}`;
      await new Promise(resolve=>setTimeout(resolve,220));
      const before=snapshot(mesh),startNormals=n.slice();
      const sample=(x,y,p)=>({...pointer(x,y,p),pointerType:name==='Stamp'?'mouse':'pen'});
      canvas.onpointerdown(sample(-.64,.13,.3));
      verify(!!drag?.partPatch,name+' locked start');
      const selected=drag.partPatch.vertices;
      const front=new Set(selected.filter(v=>startNormals[3*v+2]>0));
      verify(front.size>0&&front.size<selected.length,name+' tests both orientations');
      for(let i=1;i<=12;i++)canvas.onpointermove(sample(-.64+i*.009,.13+i*.002,.3+i*.05));
      canvas.onpointerup({...sample(-.532,.154,.9),type:'pointerup'});
      const ids=front,stride=name==='Paint'?4:name==='Mask'?1:3;
      const field=name==='Paint'?'paint':name==='Mask'?'weights':'positions';
      let edits=0;
      for(let i=0;i<mesh[field].length;i++)if(mesh[field][i]!==before[field][i]){
        if(!Number.isFinite(mesh[field][i])||!ids.has(Math.floor(i/stride)))throw Error(name+' escaped its part');
        edits++;
      }
      verify(edits>0,name+' changed only the target');
      verify(verifyGPU(),name+' WebGL data');changed++;
    }
    verify(past.length===start+changed,'one undo step per stroke');
    report.textContent='Dragon Duel · Checking project, GLB, PLY, STL, OFF and OBJ…';
    await new Promise(resolve=>setTimeout(resolve,220));
    const edited=encode(mesh);
    verify(encode(decode(edited))===edited,'edited project');
    for(const [name,write,read] of [['GLB',binaryGLB,importGLB],['PLY',binaryPLY,importPLY],['STL',binarySTL,importSTL],['OBJ',obj,importOBJ],['OFF',off,importOFF]]){
      const file=write(mesh,name==='OBJ'?null:clay),back=read(file);
      const xyz=sourceCoordinates(back.p,back.levels);
      verify(back.faces.length===mesh.faces.length&&mesh.faces.every((v,i)=>{
        const j=3*back.faces[i];
        for(let k=0;k<3;k++)if(Math.abs(xyz(j+k)-mesh.p[3*v+k])>1e-6)return false;
        return true;
      }),name+' all corners');
    }
    jumpTo(start);verify(encode(mesh)===baseline,'undo all');jumpTo(start+changed);verify(encode(mesh)===edited,'redo all');
    jumpTo(start);choose('Standard');
    verify(verifyGPU(),'restored WebGL data');
    verify(partCapacity(mesh,0)&&$('divide').disabled,'room for component but not global split');
    const largest=meshIslands(mesh).groups.reduce((best,g,i,all)=>g.length>all[best].length?i:best,0);
    replace(duplicatePart(mesh,largest,'+X'),'Stress copy');
    verify(mesh.mask.length>65538&&verifyGPU(),'expanded assembly WebGL data');
    $('undo').click();verify(encode(mesh)===baseline&&verifyGPU(),'undo expanded assembly');
    return `${checks.length} checks · ${points} vertices · ${triangles} triangles · ${meshIslands(mesh).groups.length} parts · ${edited.length} project bytes`;
  }finally{canvas.setPointerCapture=capture}
}
const report=document.createElement('output');report.id='duelReport';report.setAttribute('role','status');
document.body.append(report);
const locked=[...document.querySelectorAll('main,header,footer')];
locked.forEach(node=>node.inert=true);
liveDuel(report).then(result=>{
  document.body.dataset.duel=result;document.title='PASS';report.textContent='PASS · '+result;
}).catch(e=>{report.textContent=document.title='FAIL: '+e.message}).finally(()=>{
  locked.forEach(node=>node.inert=false);
  const close=document.createElement('button');close.textContent='Dismiss';close.onclick=()=>report.remove();report.append(' ',close);
});
