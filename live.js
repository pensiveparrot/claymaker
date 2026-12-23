'use strict';
// The live test: Ink Storm at the limit. Open index.html?live and watch.
// Nothing here is a recording. Strokes are pointer events on the canvas, undo
// is the Undo button, files are the exporters' own bytes, and every "same as
// before" compares each number of each point.
(async()=>{
  const report={points:0,triangles:0,rows:[],checks:[],ok:false},wait=ms=>new Promise(done=>setTimeout(done,ms)),frameTick=()=>new Promise(done=>requestAnimationFrame(done));
  const box=document.createElement('section'),head=document.createElement('strong'),text=document.createElement('p'),bar=document.createElement('progress'),stop=document.createElement('button');
  box.id='live';box.setAttribute('aria-label','Live test');text.setAttribute('role','status');bar.max=9;bar.setAttribute('aria-label','Acts done');stop.textContent='Stop';box.append(head,text,bar,stop);document.body.append(box);
  let stopped=false;stop.onclick=()=>{stopped=true};
  const say=async(title,words)=>{if(stopped)throw Error('Stopped');head.textContent=title;text.textContent=words;await frameTick();await frameTick()};
  const row=(name,value,note='')=>{report.rows.push([name,value,note])};
  const check=(ok,name)=>{report.checks.push([name,!!ok]);if(!ok)console.error('Live test: '+name)};
  const ms=t=>t<10?t.toFixed(1)+' ms':t<1000?Math.round(t)+' ms':(t/1000).toFixed(1)+' s',count=n=>n.toLocaleString('en');
  const sorted=list=>list.slice().sort((a,b)=>a-b),middle=list=>sorted(list)[list.length>>1],late=list=>sorted(list)[Math.floor(.95*(list.length-1))];
  // Pictures for the README. A visitor has no camera and loses no time.
  const picture=async name=>{if(window.takePicture){await wait(1100);await window.takePicture(name)}};
  // Every bit of the sculpt in one number: places, masks and paint.
  function print(m=mesh){
    let h=0x811c9dc5;
    for(const list of [m.positions,m.weights,m.paint]){const words=new Uint32Array(list.buffer,list.byteOffset,list.byteLength>>2);for(let i=0;i<words.length;i++)h=Math.imul(h^words[i],0x01000193)^h>>>15}
    return h>>>0;
  }
  // A step, then the next frame with the graphics card finished.
  async function timed(work){const t=performance.now(),result=await work();draw();await frameTick();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));return [performance.now()-t,result]}
  const spot=q=>{const {left,top,width,height}=canvas.getBoundingClientRect(),along=k=>scale*(rotation[k]*q[0]+rotation[k+3]*q[1]+rotation[k+6]*q[2]);return [left+width/2+panX+along(0),top+height/2+panY-along(1)]};
  // Fly the camera. Returns how long each frame took.
  async function fly({yaw:y=yaw,pitch:p=pitch,zoom:z=zoom,at=null},frames=45){
    const from=[yaw,pitch,zoom,panX/zoom,panY/zoom],gaps=[];let to=[0,0];
    if(at){const m=viewMatrix(y,p),s=Math.min(canvas.clientWidth,canvas.clientHeight)*.36,along=k=>s*(m[k]*at[0]+m[k+3]*at[1]+m[k+6]*at[2]);to=[-along(0),along(1)]}
    let last=await frameTick();
    for(let i=1;i<=frames;i++){
      const t=i/frames,e=t*t*(3-2*t);yaw=mix(from[0],y,e);pitch=mix(from[1],p,e);zoom=from[2]*(z/from[2])**e;panX=mix(from[3],to[0],e)*zoom;panY=mix(from[4],to[1],e)*zoom;camera();
      const now=await frameTick();gaps.push(now-last);last=now;
    }
    if(stopped)throw Error('Stopped');return gaps;
  }
  const spine=dragonSpine(),along=(u,lift=0)=>{const [c,,up]=spine.at(u);return add3(c,up,lift)};
  // One stroke with the real brush: press, move once per frame, let go.
  async function stroke(name,path,{size=46,power=55,detail={}}={}){
    [...$('brushes').children].find(b=>b.textContent===name).click();for(const [id,value] of [['radius',size],['power',power]]){$(id).value=value;$(id).dispatchEvent(new Event('input',{bubbles:true}))}
    const send=(type,[x,y],pressure)=>canvas.dispatchEvent(new PointerEvent(type,{pointerId:1,isPrimary:true,button:type==='pointermove'?-1:0,buttons:type==='pointerup'?0:1,pressure,pointerType:'mouse',clientX:x,clientY:y,bubbles:true,cancelable:true,...detail}));
    const before=past.length,gaps=[],t=performance.now();send('pointerdown',path[0],.5);let last=await frameTick();const first=last-t;
    for(const at of path.slice(1)){send('pointermove',at,.5);const now=await frameTick();gaps.push(now-last);last=now}
    send('pointerup',path.at(-1),0);await frameTick();
    return {name,first,gaps,done:past.length===before+1};
  }
  const trail=(from,to,steps=26,lift=0,bend=0)=>Array.from({length:steps},(_,i)=>{const [x,y]=spot(along(mix(from,to,i/(steps-1)),lift));return [x,y+bend*Math.sin(Math.PI*i/(steps-1))]});
  try{
    // Real input checks capture; synthetic pointers have nothing to capture.
    canvas.setPointerCapture=()=>{};document.body.classList.add('watching');
    await say('1 · She paints a dragon','A figurine, a brush and a dragon, built from a few pages of code.');
    const [build,cage]=await timed(()=>{const m=inkStorm();replace(m,'Ink Storm');return m});
    row('Build the scene',ms(build),`${count(cage.weights.length)} points, ${cage.levels[0].partNames.length} parts, ${cage.levels[0].rig.joints.length} joints, two clips`);
    yaw=-.75;pitch=.12;camera();await fly({yaw:-.1,pitch:.04,zoom:zoom*1.35,at:[.05,.22,0]},70);bar.value=1;

    await say('2 · Sixteen times the detail','Every triangle becomes four, twice. This is the limit: 4.2 million points.');
    const [split]=await timed(()=>{install(subdivide(subdivide(mesh)))});report.points=mesh.weights.length;report.triangles=mesh.faces.length/3;
    row('Subdivide twice',ms(split),`${count(report.points)} points, ${count(report.triangles)} triangles`);check(report.points>4100000&&report.points<=MAX_POINTS,'The scene fills the point limit');
    const flank=along(.71);await fly({yaw:.12,pitch:.10,zoom:zoom*3.2,at:flank},45);bar.value=2;

    await say('3 · Scales','One height and one color for each point of the hide.');
    const [carve,carved]=await timed(()=>{const n=stormScales(mesh);install(mesh);return n});
    row('Carve and color the scales',ms(carve),`${count(carved)} points moved`);await picture('scales');
    const orbit=await fly({yaw:-.35,pitch:.02,at:along(.60)},50);await fly({yaw:.05,at:along(.66)},30);bar.value=3;

    await say('4 · Every brush, at full density','Real strokes on 8.3 million triangles. Watch the hide change.');
    await wait(400);chooseLook('Clay',false);$('noSym').click();const start=print(),strokes=[],names=Object.keys(BRUSHES).filter(n=>n!=='Stamp'),undoBase=past.length;
    for(const [i,name] of names.entries()){
      const u=.610+.0065*i,path=['Move','Pull'].includes(name)?Array.from({length:22},(_,k)=>{const [x,y]=spot(along(u+.02));return [x,y+3*k]}):trail(u,u+.028,22,0,i%2?26:-26);
      await say(`4 · Every brush, at full density`,`${name} · ${i+1} of ${names.length}`);strokes.push(await stroke(name,path,{size:name==='Move'?80:44,power:name==='Paint'?100:60}));
    }
    const gaps=strokes.flatMap(s=>s.gaps),firsts=strokes.map(s=>s.first);
    row('First touch of a stroke',ms(middle(firsts)),`slowest ${ms(Math.max(...firsts))} (${strokes[firsts.indexOf(Math.max(...firsts))].name})`);
    row('While drawing',(1000/middle(gaps)).toFixed(0)+' frames a second',`${count(gaps.length)} frames with ${names.length} brushes, 95% within ${ms(late(gaps))}`);
    check(strokes.every(s=>s.done),`All ${names.length} brushes leave one undo step each`);const changed=print();check(changed!==start,'The strokes changed the sculpt');
    const lit=[];for(const style of ['Anime','Studio']){await say('4 · Every brush, at full density',`Clay again, lit as ${style}`);chooseLook(style,false);await stroke('Clay',trail(.63,.66,12));const s=await stroke('Clay',trail(.64,.68,24));lit.push(`${style} ${(1000/middle(s.gaps)).toFixed(0)}`);$('undo').click();$('undo').click()}
    row('Drawing in a lit look',lit.join(' · ')+' frames a second','the same strokes with shadows, outlines or soft light');check(print()===changed,'Looking at it differently changes nothing');await picture('strokes');chooseLook('Clay',false);bar.value=4;

    await say('5 · Undo it all, redo it all','Then compare every number of every point.');
    const back=[],forth=[];
    for(let i=0;i<names.length;i++){back.push((await timed(()=>$('undo').click()))[0])}const undone=print();
    for(let i=0;i<names.length;i++){forth.push((await timed(()=>$('redo').click()))[0])}const redone=print();
    for(let i=0;i<names.length;i++)$('undo').click();
    check(past.length===undoBase&&undone===start,'Undo restores every point, mask and color exactly');check(redone===changed,'Redo brings every stroke back exactly');
    row('Undo or redo a stroke',ms(middle([...back,...forth])),`${2*names.length} steps, slowest ${ms(Math.max(...back,...forth))}`);bar.value=5;

    await say('6 · Three ways to see it','Clay, Anime and Studio, all with 8.3 million triangles.');
    const speeds={};for(const style of LOOKS){chooseLook(style,false);await fly({yaw:style==='Anime'?.35:-.35,pitch:.05,zoom:style==='Clay'?undefined:Math.min(zoom,1.1),at:[.05,.25,0]},14);speeds[style]=await fly({yaw:style==='Anime'?-.1:.1},36);if(style==='Anime')await picture('anime')}
    chooseLook('Studio');await fly({yaw:-.1,pitch:.04,zoom:.92,at:[.05,.27,0]},24);await picture('storm');
    row('Turn the scene',Object.entries(speeds).map(([k,g])=>`${k} ${(1000/middle(g)).toFixed(0)}`).join(' · ')+' frames a second',`all ${count(report.triangles)} triangles, orbit over the scales 95% within ${ms(late(orbit))}`);bar.value=6;

    await say('7 · The battle','The cage moves every joint. The detail stays with it, level by level.');
    const still=print(),played=[];
    for(const level of [2,1,0]){
      while(mesh.level>level)$('lower').click();while(mesh.level<level)$('higher').click();
      $('animate').click();if(mesh.levels[0].rig.clip!=='Flourish'){const {rig}=mesh.levels[0];if(rig.clip!=='Flourish'){$('motionClose').click();switchClip(mesh.levels[0].rig,mesh.levels[0].layers,mesh.levels[0].rig.clips.findIndex(c=>c.name==='Flourish'));install(mesh);$('animate').click()}}
      const time=$('timeline'),began=performance.now(),seen=new Set(),frames=[];$('playMotion').click();let last=await frameTick();
      while(performance.now()-began<(level===2?4200:2000)){const now=await frameTick();frames.push(now-last);last=now;seen.add(+time.value);if(level===2&&window.takePicture&&!seen.shot&&+time.value>=44&&+time.value<=62){seen.shot=true;$('playMotion').click();document.body.classList.add('bare');await picture('battle');document.body.classList.remove('bare');$('playMotion').click();last=await frameTick()}}
      $('playMotion').click();$('motionClose').click();played.push([count(mesh.levels[level].count??mesh.mask.length),1000/middle(frames),seen.size]);
    }
    while(mesh.level<mesh.levels.length-1)$('higher').click();
    check(print()===still,'Playing leaves the sculpt untouched');row('Play the battle',`${played[0][1].toFixed(0)} frames a second at ${played[0][0]} points`,`${played.slice(1).map(([n,f])=>`${f.toFixed(0)} at ${n}`).join(', ')}. In Studio light, with ${mesh.levels[0].rig.joints.length} joints, soft skin and shape keys`);bar.value=7;

    await say('8 · Save, reopen, compare','The whole project in one file, then glTF, FBX and four more.');
    const model=mesh;let bytes;const [save]=await timed(()=>{bytes=MODEL_FORMATS.clay.write(model)});let again;const [open]=await timed(()=>{again=decode(bytes)});
    check(print(again)===print(model)&&again.levels.length===3&&again.levels[0].rig.joints.length===model.levels[0].rig.joints.length,'The reopened project is identical, bit by bit');row('Save and reopen the project',`${ms(save)}, ${ms(open)}`,`${(bytes.length/1e6).toFixed(0)} MB with all three levels, joints, clips and layers`);again=bytes=null;
    const middleLevel=atLevel(model,1),files=[];
    for(const [key,format] of Object.entries(MODEL_FORMATS))if(!format.whole&&(!format.needs||model.levels[0][format.needs])){
      await say('8 · Save, reopen, compare',`${format.title} · ${count(middleLevel.faces.length/3)} triangles`);
      const t=performance.now(),data=format.write(middleLevel,{base:clay}),wrote=performance.now()-t,reader=MODEL_FORMATS[{motion:'glb',dyed:'obj'}[key]??key].read,u=performance.now(),copy=reader(new Uint8Array(data)),read=performance.now()-u;
      // STL has no point numbers, so triangles without an area vanish in it.
      check(copy.faces.length+3*(copy.skippedFaces??0)===middleLevel.faces.length,`${format.title} returns all ${count(middleLevel.faces.length/3)} triangles`);files.push(`${format.suffix.replace(/^-(\w+)/,'$1 ')} ${(data.byteLength/1e6).toFixed(0)} MB in ${ms(wrote)}, back in ${ms(read)}`);await frameTick();
    }
    row('Write and read other formats',`${files.length} files`,files.join(' · '));bar.value=8;

    await say('9 · Lighter for a game','Half the triangles, in the places that matter least.');
    const [reduce,light]=await timed(()=>{const cage=atLevel(model,0);return reduceMesh({...cage,positions:cage.p,weights:cage.mask,levels:[cage.levels[0]],level:0},cage.faces.length/6)});
    check(light.faces.length/3<=1.05*cage.faces.length/6,'Reducing reaches half the triangles');row('Halve the cage',ms(reduce),`${count(cage.faces.length/3)} → ${count(light.faces.length/3)} triangles`);bar.value=9;
    report.ok=report.checks.every(([,ok])=>ok);
  }catch(error){if(!stopped){report.checks.push([error.message,false]);console.error(error)}}
  // ---- The report ----
  document.body.classList.remove('watching');box.remove();
  const dialog=document.createElement('dialog'),title=document.createElement('h1'),sub=document.createElement('p'),table=document.createElement('table'),list=document.createElement('ul'),form=document.createElement('form'),copy=document.createElement('button'),keep=document.createElement('button');
  dialog.id='liveReport';dialog.setAttribute('aria-labelledby','liveTitle');title.id='liveTitle';title.textContent=stopped?'Stopped':report.ok?`All ${report.checks.length} checks passed`:'Something failed';
  const machine=gl.getExtension('WEBGL_debug_renderer_info'),card=machine?gl.getParameter(machine.UNMASKED_RENDERER_WEBGL).replace(/^ANGLE \(|\)$/g,''):'unknown';report.card=card;report.threads=navigator.hardwareConcurrency;
  sub.textContent=`${count(report.points)} points, ${count(report.triangles)} triangles · ${card} · ${report.threads} threads`;
  for(const [name,value,note] of report.rows){const line=table.insertRow(),label=document.createElement('th');label.scope='row';label.textContent=name;line.append(label);const cell=line.insertCell(),strong=document.createElement('strong'),small=document.createElement('small');strong.textContent=value;small.textContent=note;cell.append(strong,small)}
  for(const [name,ok] of report.checks){const item=document.createElement('li');item.textContent=(ok?'✓ ':'✗ ')+name;list.append(item)}
  copy.type='button';copy.textContent='Copy report';copy.onclick=async()=>{const words=[title.textContent,sub.textContent,...report.rows.map(r=>`${r[0]}: ${r[1]} (${r[2]})`),...report.checks.map(([n,ok])=>(ok?'PASS ':'FAIL ')+n)].join('\n');try{await navigator.clipboard.writeText(words);notify('Report copied')}catch{notify('Copying is not allowed here.',true)}};
  form.method='dialog';keep.textContent='Keep sculpting';form.append(copy,keep);dialog.append(title,sub,table,list,form);document.body.append(dialog);dialog.showModal();keep.focus({preventScroll:true});dialog.scrollTop=0;
  window.liveReport=report;document.title=stopped?'Stopped':report.ok?'PASS':'FAIL';
})();
