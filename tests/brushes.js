'use strict';
// How brushes and input devices behave in the hand, measured on real strokes.
(async()=>{
  let checks=0;
  const check=(ok,label)=>{if(!ok)throw Error(label);checks++};
  idle=work=>setTimeout(work,0);warming='';
  const settle=()=>{warmUp();while(warming==='once')break};
  const choose=name=>[...$('brushes').children].find(b=>b.textContent===name).click();
  const box=()=>canvas.getBoundingClientRect(),spot=([x,y],more={})=>{const r=box();return {pointerId:1,button:0,pointerType:'mouse',pressure:.5,preventDefault(){},clientX:r.left+r.width/2+x,clientY:r.top+r.height/2+y,...more}};
  canvas.setPointerCapture=()=>{};
  function drawn(points,more={}){
    canvas.onpointerdown(spot(points[0],more));for(const q of points.slice(1))canvas.onpointermove(spot(q,more));
    canvas.onpointerup({...spot(points.at(-1),more),type:'pointerup'});
  }
  const line=(a,b,n=12)=>Array.from({length:n+1},(_,i)=>a.map((v,k)=>v+(b[k]-v)*i/n));
  const load=m=>{past.length=future.length=0;install(m);frame();$('noSym').click();$('radius').value=64;$('power').value=45;sliders();controls()};
  const same=(a,b)=>a.every((v,i)=>v===b[i]);
  const volume=({p,faces})=>{let s=0;for(let i=0;i<faces.length;i+=3){const [a,b,c]=[0,1,2].map(k=>3*faces[i+k]);s+=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c])}return s/6};
  try{
    // Pull draws a horn that follows the pointer out of the body.
    load(sphere());const rest=mesh.p.slice(),edge=.98*scale;
    choose('Pull');$('power').value=100;drawn(line([edge-30,0],[edge+130,-40],20));
    let tip=0;for(let i=0;i<mesh.p.length;i+=3)tip=Math.max(tip,mesh.p[i]*scale);
    check(tip>edge+95&&tip<edge+175,'the tip stays with the pointer: '+(tip-edge).toFixed(0)+' px of 130');
    check(mesh.p.filter((v,i)=>v!==rest[i]).length<mesh.p.length/4,'the rest of the body holds still');
    const horn=mesh.p.slice();$('undo').click();check(same(mesh.p,rest),'undo Pull exactly');$('redo').click();check(same(mesh.p,horn),'redo Pull exactly');$('undo').click();
    choose('Move');drawn(line([edge-30,0],[edge+130,-40],20));let pulled=0;for(let i=0;i<mesh.p.length;i+=3)if(mesh.p[i]*scale>edge+60)pulled++;
    let long=0;for(let i=0;i<horn.length;i+=3)if(horn[i]*scale>edge+60)long++;
    check(long>pulled,'Pull reaches farther with more clay than Move: '+[long,pulled]);$('undo').click();
    $('mirrorMode').click();if($('sym').getAttribute('aria-pressed')!=='true')$('sym').click();choose('Pull');drawn(line([edge-30,0],[edge+60,30],12));
    const right=[],left=[];for(let i=0;i<mesh.p.length;i+=3){if(mesh.p[i]>1.02)right.push([mesh.p[i],mesh.p[i+1],mesh.p[i+2]]);if(mesh.p[i]<-1.02)left.push([-mesh.p[i],mesh.p[i+1],mesh.p[i+2]])}
    const key=list=>list.map(q=>q.map(v=>v.toFixed(4)).join()).sort().join(';');check(right.length>10&&key(right)===key(left),'mirrored Pull matches');$('undo').click();$('noSym').click();
    // Elastic Move carries the center all the way and keeps the volume.
    choose('Move');$('power').value=100;$('radius').value=90;sliders();const v0=volume(mesh),start=[0,-.62*scale],end=[0,-.62*scale-45];
    const centerTravel=()=>{let best=9,at=0;for(let i=0;i<rest.length;i+=3){const d=(rest[i])**2+(rest[i+1]-.62)**2+(rest[i+2]-Math.sqrt(1-.62**2))**2;if(d<best){best=d;at=i}}return (mesh.p[at+1]-rest[at+1])*scale};
    drawn(line(start,end));const plain=Math.abs(volume(mesh)-v0),went=centerTravel();$('undo').click();
    check($('elasticMove').getAttribute('aria-pressed')==='false','elastic is a choice');$('elasticMove').click();drawn(line(start,end));const kept=Math.abs(volume(mesh)-v0),carried=centerTravel();
    check(Math.abs(went-45)<3&&Math.abs(carried-45)<4,'both carry the grabbed point '+[went.toFixed(1),carried.toFixed(1)]);
    check(kept<.45*plain,`elastic keeps volume: ${kept.toFixed(4)} against ${plain.toFixed(4)}`);
    const elastic=mesh.p.slice();$('undo').click();check(same(mesh.p,rest),'undo elastic exactly');$('redo').click();check(same(mesh.p,elastic),'redo elastic exactly');$('undo').click();$('elasticMove').click();
    // Smooth has the same reach on screen however dense the mesh is.
    const fade=[];
    for(const splits of [0,1,2]){
      let m=sphere();for(let i=0;i<splits;i++)m=subdivide(m,true);load(m);
      for(let i=0;i<mesh.p.length;i+=3){const r=1+.03*Math.sin(34*mesh.p[i])*Math.sin(34*mesh.p[i+1]);for(let k=0;k<3;k++)mesh.positions[i+k]*=r}
      refresh();const rough=()=>{let s=0,n=0;for(let i=0;i<mesh.p.length;i+=3)if(mesh.p[i+2]>0&&Math.hypot(mesh.p[i],mesh.p[i+1])<.12){const r=Math.hypot(mesh.p[i],mesh.p[i+1],mesh.p[i+2]);s+=(r-1)**2;n++}return Math.sqrt(s/n)};
      const a=rough();choose('Smooth');$('power').value=60;drawn(line([-40,0],[40,0]).concat(line([40,0],[-40,0])));fade.push(rough()/a);
    }
    check(fade.every(f=>f<.75)&&Math.max(...fade)-Math.min(...fade)<.22,'Smooth works alike at 16k, 65k and 262k points: '+fade.map(f=>f.toFixed(2)));
    // Pen force can steer size as well as strength.
    load(sphere());choose('Standard');const width=p=>{drawn(line([-60,0],[60,0]),{pointerType:'pen',pressure:p});let top=0;for(let i=0;i<mesh.p.length;i+=3)if(Math.abs(mesh.p[i])<.1&&mesh.p[i+2]>0&&Math.abs(mesh.p[i+2]-rest[i+2])>1e-4)top=Math.max(top,Math.abs(mesh.p[i+1])*scale);$('undo').click();return top};
    const fixed=[width(.2),width(1)];$('pressureSize').checked=true;const sized=[width(.2),width(1)];$('pressureSize').checked=false;
    check(Math.abs(fixed[0]-fixed[1])<12&&sized[0]<.72*sized[1],'light pen strokes are finer: '+[...fixed,...sized].map(v=>v.toFixed(0)));
    // A mouse has no pressure. Speed can stand in for it.
    const speed=(ms,on)=>{$('speedForce').checked=on;let t=1000;canvas.onpointerdown(spot([-80,0],{timeStamp:t,type:'pointerdown'}));for(const q of line([-80,0],[80,0],16).slice(1)){t+=ms;canvas.onpointermove(spot(q,{timeStamp:t,type:'pointermove'}))}canvas.onpointerup({...spot([80,0],{timeStamp:t}),type:'pointerup'});let high=0;for(let i=0;i<mesh.p.length;i+=3)high=Math.max(high,Math.hypot(mesh.p[i],mesh.p[i+1],mesh.p[i+2])-1);$('undo').click();$('speedForce').checked=false;return high};
    const even=[speed(30,false),speed(3,false)],felt=[speed(30,true),speed(3,true)];check(Math.abs(even[0]-even[1])<1e-6&&felt[1]<.8*felt[0],'fast strokes turn lighter: '+felt.map(v=>v.toFixed(3)));
    // Trackpads: two fingers orbit, pinch zooms. A mouse wheel still zooms.
    const wheel=more=>canvas.onwheel({preventDefault(){},deltaMode:0,deltaX:0,deltaY:0,offsetX:100,offsetY:100,ctrlKey:false,...more}),z0=zoom,y0=yaw;
    wheel({deltaY:-40});check(zoom>z0&&yaw===y0,'wheel zooms by default');zoom=z0;camera();
    $('wheelMode').value='orbit';wheel({deltaX:30,deltaY:12});check(zoom===z0&&yaw!==y0,'two fingers orbit');wheel({deltaY:-20,ctrlKey:true});check(zoom>z0,'pinch zooms');$('wheelMode').value='zoom';yaw=pitch=0;zoom=z0;camera();
    // Two-finger tap undoes, three-finger tap redoes.
    drawn(line([-40,0],[40,0]));const inked=mesh.p.slice(),tap=n=>{const ev=(type,id)=>canvas.dispatchEvent(new PointerEvent(type,{pointerType:'touch',pointerId:id,isPrimary:id===11,clientX:box().left+200+30*id%90,clientY:box().top+200,bubbles:true,cancelable:true}));for(let i=0;i<n;i++)ev('pointerdown',11+i);for(let i=0;i<n;i++)ev('pointerup',11+i)};
    tap(2);check(same(mesh.p,rest)&&!drag,'two-finger tap undoes');tap(3);check(same(mesh.p,inked)&&!drag,'three-finger tap redoes');$('undo').click();
    // Gamepads and adaptive controllers: aim, press to sculpt, release to end.
    const pad={connected:true,id:'Test pad',mapping:'standard',axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
    const press=(i,value)=>{pad.buttons[i]={pressed:value>.1,value}};
    gamepadStep(pad,16);pad.axes[0]=1;for(let i=0;i<10;i++)gamepadStep(pad,16);pad.axes[0]=0;const aimed=aim[0]-canvas.clientWidth/2;check(aimed>20,'left stick aims: '+aimed.toFixed(0));
    press(7,.5);gamepadStep(pad,16);check(drag?.center,'right trigger starts a stroke');pad.axes[0]=-1;for(let i=0;i<8;i++)gamepadStep(pad,16);pad.axes[0]=0;press(7,0);gamepadStep(pad,16);
    check(!drag&&!same(mesh.p,rest)&&past.at(-1)&&$('status').textContent,'and release ends it');press(1,1);gamepadStep(pad,16);press(1,0);gamepadStep(pad,16);check(same(mesh.p,rest),'B undoes');
    const yaw1=yaw;pad.axes[2]=.8;gamepadStep(pad,16);pad.axes[2]=0;check(yaw!==yaw1,'right stick orbits');const was=brush;press(15,1);gamepadStep(pad,16);press(15,0);gamepadStep(pad,16);check(brush!==was,'D-pad changes the brush');
    // Plugins can add a brush with its own shape rule.
    addBrush('Dome',{icon:'M4 20h16',help:'Test brush',shift(out,q){out.x=q.nx*q.radius*.2;out.y=q.ny*q.radius*.2;out.z=q.nz*q.radius*.2}});
    load(sphere());choose('Dome');const near=mesh.p.slice();drawn(line([-20,0],[20,0]));check(!same(mesh.p,near)&&past.at(-1).ids.length<mesh.mask.length/6,'an added brush sculpts through the same pipeline');$('undo').click();check(same(mesh.p,near),'and undoes');
    document.body.dataset.brushes=`${checks} checks / Pull tip ${(tip-edge).toFixed(0)} of 130 px / Move volume change ${(plain/v0*100).toFixed(2)}%, elastic ${(kept/v0*100).toFixed(2)}% / Smooth keeps ${fade.map(f=>Math.round(100*f)+'%').join(', ')} of the roughness at 16k, 65k, 262k points`;
    document.title='PASS';
  }catch(e){document.title='FAIL: '+e.message+' '+(e.stack||'').split('\n').slice(1,3).join(' ')}
})();
