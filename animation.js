'use strict';
// Parent-first planar rigid transforms. All pivots are in rest space. Rotate
// normals with the same matrix instead of rebuilding adjacency every frame.
function poseRig(rig,frame,rest,out,restNormals,normalsOut){
  const phase=frame%60?Math.sin(frame*Math.PI/60)*Math.PI/180:0,world=[];
  for(const [,parent,x,y,angle] of rig.joints){
    const [a,b,u,v]=world[parent]||[1,0,0,0];
    const c=Math.cos(angle*phase),s=Math.sin(angle*phase),r=a*c-b*s,t=a*s+b*c;
    world.push([r,t,u+(a-r)*x-(b-t)*y,v+(b-t)*x+(a-r)*y]);
  }
  if(!phase){out.set(rest);normalsOut.set(restNormals);return world}
  let i=0;
  for(const [end,id] of rig.runs){
    const [a,b,x,y]=world[id];
    for(;i<end*3;i+=3){
      out[i]=a*rest[i]-b*rest[i+1]+x;out[i+1]=b*rest[i]+a*rest[i+1]+y;
      if(i<restNormals.length){
        normalsOut[i]=a*restNormals[i]-b*restNormals[i+1];normalsOut[i+1]=b*restNormals[i]+a*restNormals[i+1];
      }
    }
  }
  return world;
}
(()=>{
  const dialog=$('motion'),time=$('timeline'),joint=$('joint'),swing=$('swing'),play=$('playMotion');
  let rig,restNormals,request=null;
  const overlay=$('bones'),toggle=$('showRig');
  function skeleton(world){
    const rect=canvas.getBoundingClientRect();
    const points=rig.joints.map(([,parent,x,y],i)=>{
      const [a,b,u,v]=world[i];
      return [rect.left+rect.width/2+panX+scale*(a*x-b*y+u),rect.top+rect.height/2+panY-scale*(b*x+a*y+v),parent];
    });
    const element=(name,attrs)=>{
      const item=document.createElementNS('http://www.w3.org/2000/svg',name);
      for(const [key,value] of Object.entries(attrs))item.setAttribute(key,value);
      overlay.append(item);
    };
    overlay.replaceChildren();
    for(const [x,y,parent] of points)if(parent>=0)element('line',{x1:x,y1:y,x2:points[parent][0],y2:points[parent][1]});
    points.forEach(([cx,cy],i)=>element('circle',{cx,cy,r:i===joint.selectedIndex?7:4,class:i===joint.selectedIndex?'selected':''}));
  }
  toggle.onclick=()=>{
    toggle.setAttribute('aria-pressed',toggle.getAttribute('aria-pressed')!=='true');show();
  };
  function show(){
    const frame=Number(time.value);
    time.style.setProperty('--progress',frame/1.2+'%');
    $('frameValue').value=frame+' / 120';time.setAttribute('aria-valuetext',frame+' of 120');
    const world=poseRig(rig,frame,preview.original.positions,mesh.positions,restNormals,n);
    if(toggle.getAttribute('aria-pressed')==='true')skeleton(world);else overlay.replaceChildren();
    dirty|=GEOMETRY;pendingRanges=null;view.matrix=null;draw();
  }
  function pause(){
    cancelAnimationFrame(request);request=null;play.textContent='Play';play.setAttribute('aria-pressed','false');
  }
  play.onclick=()=>{
    if(request!==null){pause();return}
    const start=performance.now()-Number(time.value)*1000/30;
    play.textContent='Pause';play.setAttribute('aria-pressed','true');
    function tick(now){
      const frame=Math.floor(Math.max(0,now-start)*.03)%120;
      if(frame!==Number(time.value)){time.value=frame;show()}
      request=requestAnimationFrame(tick);
    }
    request=requestAnimationFrame(tick);
  };
  time.oninput=()=>{pause();show()};
  $('prevFrame').onclick=()=>{time.stepDown();time.oninput()};
  $('nextFrame').onclick=()=>{time.stepUp();time.oninput()};
  joint.onchange=()=>{
    const [,parent,,,angle]=rig.joints[joint.selectedIndex];
    $('parentJoint').textContent=parent<0?'Root joint':'Parent · '+rig.joints[parent][0];
    swing.value=angle;swing.style.setProperty('--progress',(angle+45)/.9+'%');$('swingValue').value=angle+'°';
    if(dialog.open)show();
  };
  swing.oninput=()=>{
    if(request===null&&Number(time.value)%60===0)time.value=30;
    rig.joints[joint.selectedIndex][4]=Number(swing.value);joint.onchange();
  };
  $('animate').onclick=()=>{
    if(preview||drag||loading)return;
    preview={original:mesh,kind:'Animate',yaw,pitch,panX,panY,zoom};
    rig=structuredClone(mesh.levels[0].rig||{joints:[['Whole sculpt',-1,0,0,12]],runs:[[mesh.weights.length,0]]});
    restNormals=n.slice();install(snapshot(mesh));
    $('rigTitle').textContent=(mesh.levels[0].name||'Sculpt')+' · '+rig.joints.length+' joint'+(rig.joints.length===1?'':'s');
    joint.replaceChildren(...rig.joints.map(([name])=>new Option(name)));
    joint.selectedIndex=Math.min(1,rig.joints.length-1);joint.onchange();
    time.value=0;dialog.showModal();frame();
    const overlap=Math.max(0,canvas.getBoundingClientRect().right-dialog.getBoundingClientRect().left);
    panX=-overlap/2;zoom*=1.15*Math.max(.2,1-overlap/canvas.clientWidth);camera();show();
  };
  function finish(mode){
    pause();const saved=preview,bake=mode==='bake',result=bake?mesh:saved.original;
    if(bake&&result.positions.some(v=>!Number.isFinite(v)||Math.abs(v)>=10000)){
      $('rigTitle').textContent='Pose exceeds coordinate limits.';return;
    }
    dialog.close();overlay.replaceChildren();toggle.setAttribute('aria-pressed','false');preview=null;
    if(mode){
      checkpoint(bake?'Bake pose':'Save motion',saved.original);
      const levels=result.levels.slice();levels[0]={...levels[0],rig:bake?undefined:rig};
      install({...result,levels});
    }else install(result);
    ({yaw,pitch,zoom,panX,panY}=saved);camera();$('animate').focus();
  }
  $('exportMotion').onclick=()=>{
    pause();
    try{download((mesh.levels[0].name||'Sculpt')+'-motion.glb',animatedGLB(preview.original,clay,rig))}
    catch(error){$('rigTitle').textContent=error.message}
  };
  $('saveMotion').onclick=()=>finish('save');$('bakeMotion').onclick=()=>finish('bake');
  $('cancelMotion').onclick=()=>finish();dialog.oncancel=e=>{e.preventDefault();finish()};
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&dialog.open)pause()});
})();
