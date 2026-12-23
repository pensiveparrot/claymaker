'use strict';
// A camera lens. What the picture shows, what a click hits, how wide a brush
// reaches and where every handle sits must all follow one rule.
(async()=>{
  let checks=0;
  const check=(ok,label)=>{if(!ok)throw Error(label);checks++};
  idle=work=>setTimeout(work,0);warming='';
  const choose=name=>[...$('brushes').children].find(b=>b.textContent===name).click();
  const box=()=>canvas.getBoundingClientRect();
  const spot=([x,y],more={})=>({pointerId:1,button:0,pointerType:'mouse',pressure:.5,preventDefault(){},clientX:box().left+x,clientY:box().top+y,...more});
  canvas.setPointerCapture=()=>{};
  const drawn=(points,more={})=>{canvas.onpointerdown(spot(points[0],more));for(const q of points.slice(1))canvas.onpointermove(spot(q,more));canvas.onpointerup({...spot(points.at(-1),more),type:'pointerup'})};
  const load=m=>{past.length=future.length=0;install(m);frame();$('noSym').click();$('radius').value=64;$('power').value=45;sliders();controls()};
  const through=name=>{$('lens').value=name;$('lens').dispatchEvent(new Event('change',{bubbles:true}))};
  // Where a model point lands on the canvas, in CSS pixels from its corner.
  const place=p=>{const [u,v]=seen(p[0],p[1],p[2]);return [canvas.clientWidth/2+panX+scale*u,canvas.clientHeight/2+panY-scale*v]};
  const reachOf=p=>{let r=0;for(let i=0;i<p.length;i+=3)r=Math.max(r,Math.hypot(p[i],p[i+1],p[i+2]));return r};
  const view=()=>[2*scale/canvas.clientWidth,2*scale/canvas.clientHeight,2*panX/canvas.clientWidth,-2*panY/canvas.clientHeight];
  const middle=()=>[canvas.clientWidth/2,canvas.clientHeight/2];
  // One row of the picture through the middle of the canvas.
  const row=(samples)=>{renderModel(rotation,view(),true,samples);const w=canvas.width,data=new Uint8Array(4*w);gl.readPixels(0,canvas.height>>1,w,1,gl.RGBA,gl.UNSIGNED_BYTE,data);return data};
  // The last drawn pixel right of the middle, as a distance in CSS pixels.
  const edge=samples=>{const data=row(samples),w=canvas.width;let last=0;for(let x=0;x<w;x++)if(data[4*x+3]>128)last=x+1;return last*canvas.clientWidth/w-canvas.clientWidth/2};
  // The farthest spot right of the middle where a click still lands on clay.
  const rim=()=>{const [cx,cy]=middle();let lo=0,hi=cx;for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(hit(cx+mid,cy))lo=mid;else hi=mid}return lo};
  const moved=(before,from)=>{let far=0,count=0;for(let i=0;i<before.length;i+=3)if(mesh.p[i]!==before[i]||mesh.p[i+1]!==before[i+1]||mesh.p[i+2]!==before[i+2]){count++;far=Math.max(far,Math.hypot(before[i]-from[0],before[i+1]-from[1],before[i+2]-from[2]))}return {far,count}};
  const nearest=(p,q)=>{let best=0,least=Infinity;for(let i=0;i<p.length;i+=3){const d=(p[i]-q[0])**2+(p[i+1]-q[1])**2+(p[i+2]-q[2])**2;if(d<least){least=d;best=i}}return best};
  try{
    // The view starts flat, and flat is exactly the view from before lenses.
    load(sphere());const menu=$('lens'),R=reachOf(mesh.p),start=encode(mesh);
    check(menu?.tagName==='SELECT'&&[...menu.options].map(o=>o.value).join()==='Flat,Long,Normal,Wide'&&menu.value==='Flat'&&lens===0,'the view starts flat, with four lenses to choose from');
    check(menu.labels.length===1&&/Lens/.test(menu.labels[0].textContent)&&menu.getBoundingClientRect().width>0,'the choice is on screen and named Lens');
    yaw=.4;pitch=-.3;camera();
    const q=[.3,-.2,.5],old=k=>rotation[k]*q[0]+rotation[k+3]*q[1]+rotation[k+6]*q[2],flat=seen(...q);
    check(flat[0]===old(0)&&flat[1]===old(1)&&flat[2]===1&&unitAt(q)===scale,'flat: every point lands where it always did');
    const flatRim=rim(),flatEdge=edge();
    check(Math.abs(flatRim-scale*R)<1.5&&Math.abs(flatEdge-flatRim)<1.5,'flat: a ball is as wide as its radius: '+[flatRim,flatEdge,scale*R]);
    // Each lens stands a known number of model radii from the middle.
    check(LENSES.Flat===0&&LENSES.Long>LENSES.Normal&&LENSES.Normal>LENSES.Wide&&LENSES.Wide>=2,'a wider lens stands closer, and never inside the model');
    for(const name of ['Long','Normal','Wide']){
      through(name);
      check(Math.abs(lens*LENSES[name]*R-1)<1e-9&&mesh.levels[0].lens===name,name+': the eye is '+LENSES[name]+' radii away');
      // Sight lines touch a ball in front of its middle, so it looks wider.
      const wide=scale*R/Math.sqrt(1-(R*lens)**2),hitRim=rim(),drawnEdge=edge();
      check(Math.abs(hitRim-wide)<1.5&&hitRim>flatRim+2,name+': clicks reach the ball as far as geometry says: '+[hitRim,wide]);
      check(Math.abs(drawnEdge-hitRim)<1.5,name+': and the picture ends where clicks do: '+[drawnEdge,hitRim]);
      check(gl.getError()===0,name+' draws without an error');
      for(const [dx,dy] of [[0,0],[.5,.2],[-.6,.55],[.1,-.85],[-.95,0]]){
        const [cx,cy]=middle(),x=cx+dx*hitRim*.98,y=cy+dy*hitRim*.98,p=hit(x,y),back=p&&place(p);
        check(p&&Math.hypot(back[0]-x,back[1]-y)<1e-6,name+': what a click hits lies under the pointer');
        check(Math.abs(Math.hypot(...p)-R)<.01*R&&seen(...p)[2]<1,name+': and on the near side of the ball');
      }
    }
    // A lens is a way of seeing. It never edits, and Flat brings the old view back.
    through('Flat');check(lens===0&&mesh.levels[0].lens===undefined&&encode(mesh)===start,'a lens leaves the model alone');
    check(Math.abs(edge()-flatEdge)<.01&&Math.abs(rim()-flatRim)<1e-9,'and Flat is the view from before');
    check(!past.length,'choosing a lens is not an undo step');
    // Command search knows every lens by name.
    {const found=commandList().filter(c=>c.name.startsWith('Lens: '));check(found.map(c=>c.name).join()==='Lens: Flat,Lens: Long,Lens: Normal,Lens: Wide'&&found.every(c=>c.group==='View'),'command search lists the lenses');
      found[3].run();check(menu.value==='Wide'&&lens>0,'and choosing one there changes the view');found[0].run();check(lens===0&&mesh.levels[0].lens===undefined,'back to Flat');}
    // Near things look larger, by exactly as much as their distance says.
    const ball=sphere(3),kit=assembly(),at=(x,z,s)=>({p:Float32Array.from(ball.p,(v,i)=>v*s+(i%3===0?x:i%3===2?z:0)),faces:ball.faces});
    kit.joint('Base',-1,[0,0,0]);kit.add(at(0,1.4,1),{name:'Near',color:[230,30,30]});kit.add(at(0,-1.4,1),{name:'Far',color:[30,60,230]});
    load(kit.build('Two balls'));yaw=-Math.PI/3;pitch=0;camera();
    const widths=()=>{const data=row();let red=0,blue=0;for(let x=0;x<canvas.width;x++){const i=4*x;if(data[i+3]<128)continue;if(data[i]>data[i+2]+40)red++;else if(data[i+2]>data[i]+40)blue++}return [red,blue].map(v=>v*canvas.clientWidth/canvas.width)};
    // How wide a ball at (x, depth) looks: the gap between its two sight lines.
    const looks=(x,z,r)=>{if(!lens)return 2*r*scale;const D=1/lens,a=Math.atan2(x,D-z),b=Math.asin(r/Math.hypot(x,D-z));return scale*D*(Math.tan(a+b)-Math.tan(a-b))};
    const centre=z=>seen(0,0,z),r1=reachOf(ball.p);
    for(const name of ['Flat','Normal','Wide']){
      through(name);const [red,blue]=widths(),near=centre(1.4),far=centre(-1.4);
      const wantRed=looks(near[0]*near[2],1.4*rotation[8],r1),wantBlue=looks(far[0]*far[2],-1.4*rotation[8],r1);
      check(Math.abs(red-wantRed)<3&&Math.abs(blue-wantBlue)<3,name+': each ball is as wide as its distance says: '+[red,wantRed,blue,wantBlue]);
      check(name==='Flat'?Math.abs(red-blue)<2:red>blue*1.15,name+': the near ball looks '+(name==='Flat'?'the same size':'larger'));
    }
    // What is in front hides what is behind, and a click picks the part that is drawn.
    const pair=assembly();pair.joint('Base',-1,[0,0,0]);pair.add(at(0,.6,1),{name:'Near',color:[230,30,30]});pair.add(at(.5,-.3,1.3),{name:'Far',color:[30,60,230]});
    load(pair.build('Crossing balls'));const {labels}=meshIslands(mesh);
    for(const name of ['Flat','Wide'])for(const turn of [0,.5,-.9]){
      through(name);yaw=turn;pitch=.2;camera();
      const data=row(),w=canvas.width,cy=canvas.clientHeight/2;let wrong=0,seenBoth=new Set();
      for(let x=2;x<w;x+=3){
        const i=4*x,face={},p=hit((x+.5)*canvas.clientWidth/w,cy,face),shown=data[i+3]<128?-1:data[i]>data[i+2]+40?0:data[i+2]>data[i]+40?1:2;
        const picked=p?labels[face.vertex]:-1;if(shown===2)continue;seenBoth.add(shown);if(picked!==shown)wrong++;
      }
      check(seenBoth.has(0)&&seenBoth.has(1)&&wrong<=4,name+' at '+turn+': the part under the pointer is the part in the picture, '+wrong+' wrong');
    }
    // A brush reaches as far as its ring shows, at the depth it touches.
    load(sphere(5));through('Wide');choose('Standard');
    const front=hit(...middle()),before=mesh.p.slice(),sized=unitAt(front);
    check(sized>1.3*scale,'the near side of the ball is drawn larger: '+sized/scale);
    drawn([middle()]);const dab=moved(before,front),want=64/sized;
    check(dab.count>20&&dab.far<=want*1.001&&dab.far>.85*want,'a dab covers its ring and no more: '+[dab.far,want,64/scale]);
    $('undo').click();
    // Move carries the clay as far on screen as the pointer went.
    choose('Move');$('power').value=100;sliders();
    const carried=()=>{const id=nearest(mesh.p,hit(...middle())),was=place(mesh.p.subarray(id,id+3));drawn([middle(),[middle()[0]+20,middle()[1]],[middle()[0]+40,middle()[1]]]);const now=place(mesh.p.subarray(id,id+3));$('undo').click();return now[0]-was[0]};
    const lensCarry=carried();through('Flat');const flatCarry=carried();
    check(flatCarry>20&&Math.abs(lensCarry-flatCarry)<1.5,'Move follows the pointer the same with a lens: '+[lensCarry,flatCarry]);
    // Pull draws the clay out along the pointer's path.
    through('Wide');choose('Pull');const tipBefore=mesh.p.slice(),grab=hit(...middle());
    drawn(Array.from({length:9},(_,i)=>[middle()[0]+8*i,middle()[1]]));
    const tip=nearest(tipBefore,grab),pulled=place(mesh.p.subarray(tip,tip+3))[0]-place(tipBefore.subarray(tip,tip+3))[0];
    check(pulled>30&&pulled<70,'Pull moves the grabbed clay about as far as the pointer: '+pulled);$('undo').click();
    // With Front on, a dab at the edge spares what faces away from the eye. Seen
    // from 2.2 radii, that is everything behind 1/2.2 of the ball's depth.
    load(sphere(5));through('Wide');choose('Standard');$('frontOnly').click();$('radius').value=140;sliders();
    {const [cx,cy]=middle(),x=cx+rim()*.985,centre=hit(x,cy),was=mesh.p.slice(),far=140/unitAt(centre),limit=1/LENSES.Wide;let changed=0,behind=0,spared=0;
      drawn([[x,cy]]);
      for(let i=0;i<was.length;i+=3){
        const back=was[i+2]<limit-.02;
        if(mesh.p[i]!==was[i]||mesh.p[i+1]!==was[i+1]||mesh.p[i+2]!==was[i+2]){changed++;if(back)behind++}
        else if(back&&Math.hypot(was[i]-centre[0],was[i+1]-centre[1],was[i+2]-centre[2])<.8*far)spared++;
      }
      check(changed>10&&!behind&&spared>3,'Front protects what faces away from the eye: '+[changed,behind,spared]);
      $('frontOnly').click();$('undo').click();$('radius').value=64;sliders();}
    // Zooming keeps the clay under the pointer where it was.
    through('Normal');choose('Standard');
    {const [cx,cy]=middle(),x=cx+90,y=cy-40,anchor=hit(x,y),zoomed=zoom;
      canvas.onwheel({preventDefault(){},offsetX:x,offsetY:y,deltaY:-150});
      check(zoom>zoomed&&hit(x,y).every((v,i)=>Math.abs(v-anchor[i])<1e-6),'zooming keeps the clay under the pointer');frame();}
    // Mirror dots sit on the mirrored clay.
    $('mirrorMode').click();
    {const [cx,cy]=middle(),x=cx+70,y=cy-30,ring=$('ring');
      canvas.onpointermove(spot([x,y]));showCopies();
      const dot=$('echoes').children[0],here=hit(x,y),there=place([-here[0],here[1],here[2]]);
      check(!$('echoes').hidden&&Math.hypot(parseFloat(dot.style.left)-there[0],parseFloat(dot.style.top)-there[1])<.01,'the mirror dot sits on the mirrored clay: '+[dot.style.left,dot.style.top,there]);
      $('noSym').click();}
    // A box mask takes the points inside the box on screen.
    load(sphere(4));through('Wide');yaw=.3;pitch=.2;camera();
    $('maskBrush').click();$('maskShapes').children[1].click();$('maskDepth').value='through';
    {const [cx,cy]=middle(),a=[cx+12,cy-70],b=[cx+140,cy+50];drawn([a,[(a[0]+b[0])/2,(a[1]+b[1])/2],b]);
      let wrong=0,inside=0;
      for(let v=0;v<mesh.weights.length;v++){
        const [x,y]=place(mesh.p.subarray(3*v,3*v+3)),dx=Math.min(x-a[0],b[0]-x),dy=Math.min(y-a[1],b[1]-y),deep=Math.min(dx,dy);
        if(Math.abs(deep)<1.5)continue;if(deep>0)inside++;if((deep>0)!==(mesh.weights[v]===1))wrong++;
      }
      check(inside>30&&!wrong,'a box mask takes the points inside the box on screen: '+[inside,wrong]);
      $('undo').click();
      // Front-facing means facing the eye, which a lens moves closer.
      $('maskDepth').value='front';drawn([a,[(a[0]+b[0])/2,(a[1]+b[1])/2],b]);
      const normal=new Float32Array(mesh.p.length);normals(mesh,normal);const eye=unrotate(rotation,0,0,1/lens);let faced=0,bad=0;
      for(let v=0;v<mesh.weights.length;v++){
        const i=3*v,[x,y]=place(mesh.p.subarray(i,i+3)),deep=Math.min(x-a[0],b[0]-x,y-a[1],b[1]-y);if(deep<1.5)continue;
        const toward=normal[i]*(eye[0]-mesh.p[i])+normal[i+1]*(eye[1]-mesh.p[i+1])+normal[i+2]*(eye[2]-mesh.p[i+2]);
        if(Math.abs(toward)<.02)continue;if(toward>0)faced++;if((toward>0)!==(mesh.weights[v]===1))bad++;
      }
      check(faced>20&&!bad,'front-facing means facing the eye: '+[faced,bad]);$('undo').click();$('maskDepth').value='through';$('maskShapes').firstElementChild.click();}
    // The transform handle sits on its pivot and moves it as far as the pointer goes.
    choose('Standard');$('transform').click();positionAxes();
    {const there=place(preview.pivot);check(Math.abs(parseFloat($('axes').style.left)-there[0])<.01&&Math.abs(parseFloat($('axes').style.top)-there[1])<.01,'the transform handle sits on its pivot');
      // Off the middle and nearer the eye, a handle still carries its pivot as far as the pointer goes.
      moves[2].value=.5;moves[2].oninput();moves[0].value=.4;moves[0].oninput();positionAxes();
      const from=place(preview.pivot),[ax,ay]=axisOnScreen(0),long=Math.hypot(ax,ay),down={pointerId:7,button:0,clientX:300,clientY:300,preventDefault(){}};
      check(Math.abs(parseFloat($('axes').style.left)-from[0])<.01&&Math.abs(ax-rotation[0])>.01,'the handle follows its pivot, and its axis leans as the lens draws it');
      handles[0].setPointerCapture=()=>{};handles[0].onpointerdown(down);handles[0].onpointermove({...down,clientX:300+40*ax/long,clientY:300+40*ay/long});handles[0].onpointerup(down);
      const to=place(preview.pivot),went=Math.hypot(to[0]-from[0],to[1]-from[1]);
      check(Math.abs(went-40)<1.5,'a handle carries its pivot as far as the pointer went: '+went);
      $('cancelTransform').click();}
    // Model sheets stay flat: they are drawings to measure from.
    through('Flat');$('openSheet').click();const sheetFlat=sheet.toDataURL();$('closeSheet').click();
    through('Wide');$('openSheet').click();const sheetLens=sheet.toDataURL(),during=lens;$('closeSheet').click();
    check(sheetFlat===sheetLens&&during>0&&lens===during,'model sheets stay flat, and the view keeps its lens');
    // Frame measures the model again, so the eye keeps its distance in model radii.
    {const was=lens,wasEdge=edge();for(const a of mesh.p.buffer===mesh.positions.buffer?[mesh.positions]:[mesh.p,mesh.positions])for(let i=0;i<a.length;i++)a[i]*=2;refresh();frame();
      check(Math.abs(lens-was/2)<1e-9&&Math.abs(edge()-wasEdge)<1.5,'Frame measures the model again: '+[lens,was/2,edge(),wasEdge]);}
    // Another model, another size: the eye moves with it, also before anything frames it.
    {const big=sphere();for(let i=0;i<big.positions.length;i++)big.positions[i]*=5;
      install(big);check(Math.abs(lens*LENSES.Wide*reachOf(mesh.p)-1)<1e-9,'a newly installed model moves the eye to its own distance: '+lens*reachOf(mesh.p));
      $('newMesh').click();check(Math.abs(lens*LENSES.Wide*reachOf(mesh.p)-1)<1e-9&&edge()>20,'a shape in the New panel is seen from outside');$('cancelMesh').click();frame();}
    // Solo frames one part through the lens and turns around it.
    {const kit2=assembly();kit2.joint('Base',-1,[0,0,0]);kit2.add(at(-.4,1.1,1),{name:'Near',color:[230,30,30]});kit2.add(at(.9,-1.2,.7),{name:'Far',color:[30,60,230]});
      load(kit2.build('Two parts'));through('Wide');yaw=.6;pitch=.2;camera();
      $('maskBrush').click();$('islandShape').click();$('partNumber').value=2;$('partNumber').oninput();$('soloPart').click();
      const fits=()=>{const b=sheetBounds(mesh.p,rotation,solo.vertices,lens);return [Math.hypot(panX+b.x*scale,panY-b.y*scale),b.span*scale/Math.min(canvas.clientWidth,canvas.clientHeight)]};
      check(solo&&fits()[0]<.01&&fits()[1]>.5&&fits()[1]<.8,'Solo centers the part as the lens shows it: '+fits());
      const held=place(solo.pivot);yaw+=.5;pitch-=.3;camera();const turned=place(solo.pivot);
      check(Math.hypot(turned[0]-held[0],turned[1]-held[1])<1e-6,'and orbiting turns around the part: '+[held,turned]);
      $('exitSolo').click();check(!solo,'leaving Solo');$('maskShapes').firstElementChild.click();choose('Standard');}
    // Projects keep the lens, and open the way their author left them.
    {const saved=encode(mesh),opened=decode(saved);check(opened.levels[0].lens==='Wide'&&encode(opened)===saved,'a project keeps its lens');
      through('Flat');check(encode(mesh).length<saved.length&&decode(encode(mesh)).levels[0].lens===undefined,'and a flat one says nothing about it');
      install(opened);frame();showAsSaved();check(menu.value==='Wide'&&lens>0&&$('motionLens').value==='Wide','a project opens with its lens: '+menu.value);
      check(attachMetadata(sphere(),{lens:'Long'}).levels[0].lens==='Long'&&attachMetadata(sphere(),{lens:'Fisheye'}).levels[0].lens===undefined,'an unknown lens in a file is ignored');}
    // Undo brings back the lens a step was seen through.
    {through('Normal');choose('Standard');drawn([middle()]);through('Wide');$('undo').click();check(menu.value==='Wide','undoing a stroke leaves the lens alone: '+menu.value);}
    // The other looks draw through the lens too.
    load(sphere());through('Wide');const clayEdge=edge();
    chooseLook('Anime');const inked=edge();check(gl.getError()===0&&inked>=clayEdge-.5&&inked<clayEdge+5,'Anime: the ink line hugs the outline: '+[inked,clayEdge]);
    chooseLook('Studio');const lit=edge(8);check(gl.getError()===0&&Math.abs(lit-clayEdge)<2.5,'Studio draws the same shape: '+[lit,clayEdge]);
    chooseLook('Clay');
    // The skeleton's dots sit on its joints, and a dragged pivot follows the pointer.
    await new Promise((done,fail)=>{const s=document.createElement('script');s.src='tests/mannequin.js';s.onload=done;s.onerror=()=>fail(Error('mannequin.js is missing'));document.body.append(s)});
    const {model}=person({arm:60});model.levels[0].name='Figure';install(model);frame();showAsSaved();
    check(menu.value==='Flat'&&lens===0,'a model without a lens opens flat');
    $('animate').click();$('fitPerson').click();$('showRig').getAttribute('aria-pressed')==='true'||$('showRig').click();
    const read=()=>{const r=box();return [...$('bones').querySelectorAll('circle')].map(c=>[Number(c.getAttribute('cx'))-r.left,Number(c.getAttribute('cy'))-r.top])};
    const redrawn=()=>{$('showRig').click();$('showRig').click();return read()};
    // Flat views from the front and from the side say where each joint stands.
    yaw=0;pitch=0;camera();const ahead=redrawn();yaw=Math.PI/2;camera();const aside=redrawn();
    const joints=ahead.map(([x,y],i)=>[(x-canvas.clientWidth/2-panX)/scale,(canvas.clientHeight/2+panY-y)/scale,(aside[i][0]-canvas.clientWidth/2-panX)/scale]);
    check(joints.length===17&&joints.every(j=>j.every(Number.isFinite)),'seventeen joints, each with a place: '+joints.length);
    yaw=.5;pitch=.15;camera();const flatDots=redrawn();
    $('motionLens').value='Wide';$('motionLens').dispatchEvent(new Event('change',{bubbles:true}));
    check(lens>0&&menu.value==='Wide'&&$('motionLens').labels.length===1,'Animate has the same lens choice');
    {const now=read();let worst=0,shift=0;joints.forEach((j,i)=>{const there=place(j);worst=Math.max(worst,Math.hypot(now[i][0]-there[0],now[i][1]-there[1]));shift=Math.max(shift,Math.hypot(now[i][0]-flatDots[i][0],now[i][1]-flatDots[i][1]))});
      check(worst<.01&&shift>3,'every joint dot moves onto its joint as the lens changes: '+[worst,shift]);}
    $('motionClose').click();
    document.body.dataset.lens=checks+' checks';document.title='PASS';
  }catch(e){document.title='FAIL: '+e.message+' '+(e.stack||'').split('\n').slice(1,3).join(' ')}
})();
