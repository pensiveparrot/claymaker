'use strict';
// Editor checks that matter most on heavy meshes: strokes start without
// building anything, cost what they touch, and undo returns every bit.
(async()=>{
  let checks=0;
  const check=(ok,label)=>{if(!ok)throw Error(label);checks++};
  const settled=async()=>{warmUp();while(warming)await new Promise(done=>setTimeout(done,0))};
  const hash=()=>{let h=2166136261;for(const channel of [mesh.positions,mesh.weights,mesh.paint])for(const v of new Uint32Array(channel.buffer,channel.byteOffset,channel.byteLength>>2))h=Math.imul(h^v,16777619);return `${h>>>0} ${mesh.level} ${mesh.mask.length}`};
  let seed=11;const random=()=>(seed=seed*16807%2147483647)/2147483647;
  const choose=name=>[...$('brushes').children].find(b=>b.textContent===name).click();
  function drawStroke(tool,points,extra={}){
    choose(tool);const box=canvas.getBoundingClientRect(),at=([x,y])=>({pointerId:-1,button:0,pointerType:'keyboard',preventDefault(){},clientX:box.left+box.width/2+x,clientY:box.top+box.height/2+y,...extra});
    canvas.onpointerdown(at(points[0]));for(const point of points.slice(1))canvas.onpointermove(at(point));
    canvas.onpointerup({...at(points.at(-1)),type:extra.type||'pointerup'});
  }
  // Rebuild every cached copy and compare it with the live one.
  function coherent(label){
    const copy=[mesh.positions,mesh.weights,mesh.paint,n].every(live=>{const rest=rests.get(live);return !rest?.fresh||rest.copy.every((v,i)=>v===live[i])});
    check(copy,label+': resting copies match the model');
    const fresh=new Float32Array(n.length);normals(mesh,fresh);
    check(fresh.every((v,i)=>Math.abs(v-n[i])<1e-5),label+': normals match a full rebuild');
    const now=surface(),check2=plantTree(mesh.p,mesh.faces);
    check(now.boxes.every((v,i)=>v===check2.boxes[i]),label+': tree matches a new one');
  }
  // A virtual test clock starves real idle callbacks. Plain tasks behave alike.
  idle=work=>setTimeout(work,0);warming='';
  try{
    let ball=sphere();while(ball.mask.length<200000)ball=subdivide(ball);
    install(ball);frame();$('noSym').click();
    // Drawing one frame is enough to start the preparation.
    for(let i=0;i<2;i++)await new Promise(requestAnimationFrame);while(warming)await new Promise(done=>setTimeout(done,0));
    check(view.tree&&!view.stale&&incidenceCache.has(mesh.faces)&&rests.get(mesh.positions)?.fresh&&rests.get(n)?.fresh,'idle time prepares the first stroke '+[!!view.tree,view.stale,incidenceCache.has(mesh.faces),rests.get(mesh.positions)?.fresh,rests.get(n)?.fresh,warming,!!preview,!!drag]);
    // Paint and Mask start from resting copies too. Their first stroke must find them made, not copy the model.
    check(rests.get(mesh.weights)?.fresh&&rests.get(mesh.paint)?.fresh,'idle time prepares the first Paint and Mask stroke '+[rests.get(mesh.weights)?.fresh,rests.get(mesh.paint)?.fresh]);
    {
      const sliced=[0],own=Float32Array.prototype.slice,ownBytes=Uint8Array.prototype.slice,ownClamped=Uint8ClampedArray.prototype.slice,count=mesh.mask.length;
      const watch=original=>function(...a){if(this.length>=count&&!a.length)sliced[0]++;return original.apply(this,a)};
      Float32Array.prototype.slice=watch(own);Uint8Array.prototype.slice=watch(ownBytes);Uint8ClampedArray.prototype.slice=watch(ownClamped);
      try{for(const channel of ['weights','paint','positions'])strokeBackup(mesh,channel)}
      finally{Float32Array.prototype.slice=own;Uint8Array.prototype.slice=ownBytes;Uint8ClampedArray.prototype.slice=ownClamped}
      check(sliced[0]===0,'starting a stroke copies no whole channel: '+sliced[0]);
    }
    // The first dab builds nothing and later costs stay local.
    const own=[plantTree,faceIncidence,normals],built=[0,0,0];
    plantTree=(...a)=>{built[0]++;return own[0](...a)};faceIncidence=(f,s)=>{if(!incidenceCache.has(f))built[1]++;return own[1](f,s)};normals=(m,out,patch)=>{if(!patch)built[2]++;return own[2](m,out,patch)};
    const before=hash();
    try{for(const tool of ['Standard','Smooth','Move','Clay','Crease'])drawStroke(tool,[[-30,-20],[-10,-14],[12,-8]])}
    finally{[plantTree,faceIncidence,normals]=own}
    check(!built.some(Boolean),'five strokes rebuild nothing: '+built);
    check(past.length>=5&&past.slice(-5).every(s=>s.ids.length&&s.ids.length<mesh.mask.length/20),'history keeps only touched points');
    coherent('after strokes');
    for(let i=0;i<5;i++)$('undo').click();
    check(hash()===before,'undo returns the exact starting surface');coherent('after undo');
    // Random work with idle moments in between, then all the way back and forth.
    install(sphere());frame();await settled();
    const states=[hash()],edits=()=>past.length;let depth=edits();
    const tools=['Standard','Clay','Layer','Smooth','Move','Pinch','Crease','Flatten','Polish','Relax','Paint','Mask'];
    for(let i=0;i<40;i++){
      const kind=random();
      if(kind<.74){const p=()=>[130*random()-65,130*random()-65];drawStroke(tools[Math.floor(random()*tools.length)],[p(),p(),p()],random()<.12?{type:'pointercancel'}:{})}
      else if(kind<.82)$('invertMask').click();
      else if(kind<.88)$('clearMask').click();
      else if(kind<.94)$('lower').click();
      else $('higher').click();
      if(random()<.5)await settled();
      if(edits()!==depth){depth=edits();states.push(hash())}
      else check(hash().split(' ')[0]===states.at(-1).split(' ')[0],'a cancelled or empty edit changes nothing, step '+i);
    }
    check(states.length>15,'enough edits recorded: '+states.length);coherent('after random work');
    const shape=s=>s.split(' ')[0];
    for(let i=states.length-2;i>=0;i--){$('undo').click();if(random()<.3)await settled();check(shape(hash())===shape(states[i]),'undo reaches state '+i)}
    coherent('after undoing everything');
    for(let i=1;i<states.length;i++){$('redo').click();if(random()<.3)await settled();check(shape(hash())===shape(states[i]),'redo reaches state '+i)}
    coherent('after redoing everything');
    // Rebuilding the surface from the panel: forecast, result, undo.
    install(sphere());frame();$('surfaceTools').open=true;surfaceForecast();
    const forecast=()=>Number($('remeshCount').value.replace(/\D/g,'')),round=hash();
    $('remeshCells').value=96;$('remeshCells').oninput();const promised=forecast();$('remesh').click();
    check(Math.abs(mesh.faces.length/3/promised-1)<.12&&mesh.levels.length===1,'the forecast is honest: '+[promised,mesh.faces.length/3]);
    $('undo').click();check(hash()===round,'undo remesh');
    $('reduceShare').value=25;$('reduceShare').oninput();$('reduce').click();check(mesh.faces.length/3===8192,'reduce to a quarter');coherent('after reducing');
    drawStroke('Clay',[[-30,0],[30,0]]);$('undo').click();$('undo').click();check(hash()===round,'undo reduce');
    $('roundSplit').checked=false;$('divide').click();const flatSplit=mesh.p.slice();$('undo').click();$('roundSplit').checked=true;$('divide').click();check(mesh.p.length===flatSplit.length&&mesh.p.some((v,i)=>v!==flatSplit[i]),'round split is a choice');$('undo').click();
    document.body.dataset.dense=checks+' checks';document.title='PASS';
  }catch(e){document.title='FAIL: '+e.message+' '+(e.stack||'').split('\n').slice(1,3).join(' ')}
})();
