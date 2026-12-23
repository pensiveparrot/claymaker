'use strict';
// Parent-first rigid transforms. Each row stores three rotation terms and
// one translation. A local hinge mixes only two columns of its parent.
// Cache by immutable binding runs. Radius and pivot edits need no new patch
// unless the set of softened joints changes.
const blendPatches=new WeakMap();
function blendPatch(rig,faces,p,layers=null){
  const selected=rig.hinges?.map(h=>Number(!!h[2]))||[],key=selected.join('');
  const old=blendPatches.get(rig.runs);
  if(old?.faces===faces&&old.key===key&&old.layers===layers)return old.patch;
  const ids=jointVertices(rig.runs,p.length/3,selected);
  if(layers)for(const {delta} of layers)for(let i=0;i<delta.length&&delta[i]*3<p.length;i+=4)ids.push(delta[i]);
  const patch=normalPatch({faces,p},ids);
  blendPatches.set(rig.runs,{faces,key,layers,patch});return patch;
}
function poseRig(rig,frame,rest,out,restNormals,normalsOut,faces,layers=null){
  if(layers){
    out.set(rest);
    for(const {delta,amount,pulse:[peak,target,start,end,keys]} of layers){
      const scale=(target-amount)*pulseWeight(peak,frame,start,end,keys);
      if(!scale)continue;
      for(let i=0;i<delta.length&&delta[i]*3<out.length;i+=4){
        const j=delta[i]*3;
        for(let k=0;k<3;k++)out[j+k]+=scale*delta[i+k+1];
      }
    }
    // Add all offsets before skinning. Keep weights bound to rest.
    return skinPose(rig,frame,out,out,restNormals,normalsOut,faces,rest,layers);
  }
  return skinPose(rig,frame,rest,out,restNormals,normalsOut,faces,rest);
}
function skinPose(rig,frame,rest,out,restNormals,normalsOut,faces,bind,layers){
  const world=[],identity=[1,0,0,0,0,1,0,0,0,0,1,0];
  let moving=false;
  for(const joint of rig.joints){
    const [,parent,x,y]=joint,angle=jointAngle(joint,frame)*Math.PI/180;
    const base=world[parent]||identity;
    if(!angle){world.push(base);continue}
    moving=true;
    const [axis,z]=rig.hinges?.[world.length]||[2,0],pivot=[x,y,z];
    const u=(axis+1)%3,v=(axis+2)%3,c=Math.cos(angle),s=Math.sin(angle),m=base.slice();
    for(let row=0;row<12;row+=4){
      const a=row+u,b=row+v;
      m[a]=base[a]*c+base[b]*s;m[b]=base[b]*c-base[a]*s;
      m[row+3]+=(base[a]-m[a])*pivot[u]+(base[b]-m[b])*pivot[v];
    }
    world.push(m);
  }
  if(!moving&&!layers){out.set(rest);normalsOut.set(restNormals);return world}
  let i=0,soft=false;
  for(const [end,id] of rig.runs){
    const hinge=rig.hinges?.[id],joint=rig.joints[id];
    if(hinge?.[2]){
      soft=true;
      const parent=world[joint[1]],child=world[id];
      for(;i<end*3;i+=3){
        const w=hingeWeight(bind,i,joint,hinge,rig.parentWeights),x=rest[i],y=rest[i+1],z=rest[i+2];
        for(let row=0;row<3;row++){
          const r=row*4;
          const a=parent[r]*x+parent[r+1]*y+parent[r+2]*z+parent[r+3];
          const b=child[r]*x+child[r+1]*y+child[r+2]*z+child[r+3];
          out[i+row]=a+(b-a)*w;
        }
      }
      continue;
    }
    const [a,b,c,tx,d,e,f,ty,g,h,k,tz]=world[id];
    for(;i<end*3;i+=3){
      const x=rest[i],y=rest[i+1],z=rest[i+2];
      out[i]=a*x+b*y+c*z+tx;out[i+1]=d*x+e*y+f*z+ty;out[i+2]=g*x+h*y+k*z+tz;
      if(i<restNormals.length){
        const u=restNormals[i],v=restNormals[i+1],w=restNormals[i+2];
        normalsOut[i]=a*u+b*v+c*w;normalsOut[i+1]=d*u+e*v+f*w;normalsOut[i+2]=g*u+h*v+k*w;
      }
    }
  }
  if((soft||layers)&&restNormals.length){
    const p=out.subarray(0,restNormals.length);
    normals({p,faces},normalsOut,blendPatch(rig,faces,p,layers));
  }
  return world;
}
// Resolve a batch of rigid groups in one pass over all subdivision levels.
// Later assignments win; earlier joints remain available as parents.
function bindingBatch(model,rig){
  const {labels,groups}=meshIslands(model),pending=new Map();
  function add(ids,parent,name){
    if(!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!groups[id])||!rig.joints[parent]||rig.joints.length>=128)return false;
    let x=0,y=0,z=0,count=0;
    for(const id of ids){
      pending.set(id,rig.joints.length);
      for(const v of groups[id]){x+=model.positions[3*v];y+=model.positions[3*v+1];z+=model.positions[3*v+2];count++}
    }
    rig.hinges??=rig.joints.map(()=>[2,0]);
    rig.hinges.push([2,z/count]);
    rig.joints.push([name||`Part ${ids[0]+1}`,parent,x/count,y/count,0]);
    return true;
  }
  function commit(){
    if(!pending.size)return;
    const runs=[];let v=0;
    for(const [end,bone] of rig.runs)for(;v<end;v++){
      const joint=pending.get(labels[v])??bone;
      if(runs.at(-1)?.[1]===joint)runs.at(-1)[0]=v+1;
      else runs.push([v+1,joint]);
    }
    rig.runs=runs;pending.clear();
  }
  return {add,commit};
}
// Parent-first joint order makes the entire branch a single forward pass.
function jointBranch(joints,id,children){
  const selected=new Uint8Array(joints.length);selected[id]=1;
  if(children)for(let i=id+1;i<joints.length;i++)if(selected[joints[i][1]])selected[i]=1;
  return selected;
}
// Skip unrelated binding runs without scanning their vertices. Active cages
// are a prefix of the rest mesh; a run can straddle that boundary.
function jointVertices(runs,count,selected){
  const vertices=[];let start=0;
  for(const [end,id] of runs){
    if(selected[id])for(let v=start;v<Math.min(end,count);v++)vertices.push(v);
    if(end>=count)break;
    start=end;
  }
  return vertices;
}
// A sphere around the rest bounds follows a rigid joint through every
// rotation without zoom pumping or a second scan of the posed vertices.
function trackingSphere(p,ids){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const v of ids)for(let k=0;k<3;k++){
    const x=p[3*v+k];lo[k]=Math.min(lo[k],x);hi[k]=Math.max(hi[k],x);
  }
  const center=lo.map((x,k)=>(x+hi[k])/2);
  let radius2=0;
  for(const v of ids){
    const i=3*v;
    radius2=Math.max(radius2,(p[i]-center[0])**2+(p[i+1]-center[1])**2+(p[i+2]-center[2])**2);
  }
  return {center,span:Math.max(.00001,2*Math.sqrt(radius2))};
}
function trackedCenter({center:[x,y,z]},m,r){
  const a=m[0]*x+m[1]*y+m[2]*z+m[3],b=m[4]*x+m[5]*y+m[6]*z+m[7],c=m[8]*x+m[9]*y+m[10]*z+m[11];
  return [r[0]*a+r[3]*b+r[6]*c,r[1]*a+r[4]*b+r[7]*c];
}
// Parent-first IDs keep existing bindings stable and rule out cycles in O(1).
function reviseJoint(rig,id,{name,parent}){
  const j=rig.joints[id];
  if(!j)throw Error('Choose an existing joint.');
  if(parent!==undefined&&(!Number.isInteger(parent)||parent< -1||parent>=id))throw Error('Choose an earlier joint or no parent.');
  if(name!==undefined&&(!name.trim()||name.length>48||/[\x00-\x1f]/.test(name)))throw Error('Enter a joint name of 1–48 characters.');
  if(parent===-1&&rig.hinges?.[id][2])setBlend(rig,id,0);
  if(parent!==undefined)j[1]=parent;
  if(name!==undefined)j[0]=name.trim();
}
function transferTrack(rig,to,from,invert=false,offset=0){
  const target=rig.joints[to],source=rig.joints[from];
  if(!target||!source||to===from)throw Error('Select two different joints.');
  if(!Number.isInteger(offset))throw Error('Enter a whole number of frames.');
  const keys=source[5],sign=invert?-1:1;
  if(offset&&!keys?.length)throw Error('Add keys to the source before shifting motion.');
  if(offset&&(keys[0][0]+offset<1||keys.at(-1)[0]+offset>119))
    throw Error(`Keep keys in frames 1–119. Use an offset from ${1-keys[0][0]} to ${119-keys.at(-1)[0]}.`);
  target.length=5;target[4]=sign*source[4];
  if(keys)target.push(keys.map(([frame,angle])=>[frame+offset,sign*angle]));
  if(source[6])target.push(source[6]);
}
function bindIsland(model,rig,id,parent,name){
  const batch=bindingBatch(model,rig);
  if(!batch.add(Array.isArray(id)?id:[id],parent,name))return false;
  batch.commit();return true;
}
(()=>{
  const dialog=$('motion'),time=$('timeline'),joint=$('joint'),swing=$('swing'),play=$('playMotion');
  let rig,restNormals,request=null;
  const overlay=$('bones'),toggle=$('showRig');
  let matrices,grab=null;
  function skeleton(world){
    const rect=canvas.getBoundingClientRect();
    const points=rig.joints.map(([,parent,x,y],i)=>{
      const [a,b,c,u,d,e,f,v,g,h,k,w]=world[i],z=rig.hinges?.[i][1]??0;
      const projected=[];
      projectPoint([a*x+b*y+c*z+u,d*x+e*y+f*z+v,g*x+h*y+k*z+w],rotation,projected,0);
      return [rect.left+rect.width/2+panX+scale*projected[0],rect.top+rect.height/2+panY-scale*projected[1],parent];
    });
    let index=0;
    const element=(name,attrs)=>{
      const item=overlay.children[index++]||document.createElementNS('http://www.w3.org/2000/svg',name);
      for(const [key,value] of Object.entries(attrs))item.setAttribute(key,value);
      if(!item.parentNode)overlay.append(item);
    };
    for(const [x,y,parent] of points)if(parent>=0)element('line',{x1:x,y1:y,x2:points[parent][0],y2:points[parent][1]});
    points.forEach(([cx,cy],i)=>element('circle',{cx,cy,r:i===joint.selectedIndex?7:5,
      class:i===joint.selectedIndex?'selected':'',role:'button',tabindex:0,'data-id':i,
      'aria-label':rig.joints[i][0]+' pivot','aria-pressed':i===joint.selectedIndex,'aria-describedby':'pivotHelp'}));
  }
  // The pivot itself only follows its ancestors. Invert camera rotation,
  // then transpose the parent's orthonormal matrix (ignore translation).
  function selectPivot(node){
    pause();joint.selectedIndex=Number(node.dataset.id);joint.onchange();
    const [,parent,x,y]=current();
    return {joint:current(),x,y,z:rig.hinges?.[joint.selectedIndex][1]??0,parent:matrices[parent],index:joint.selectedIndex};
  }
  function shiftPivot(start,dx,dy){
    const delta=unrotate(rotation,dx/scale,-dy/scale,0),m=start.parent;
    const step=k=>m?m[k]*delta[0]+m[4+k]*delta[1]+m[8+k]*delta[2]:delta[k];
    const x=start.x+step(0),y=start.y+step(1),z=start.z+step(2);
    if(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))>10000)return;
    if(x===start.joint[2]&&y===start.joint[3]&&z===(rig.hinges?.[start.index][1]??0))return;
    joint.selectedIndex=start.index;start.joint[2]=x;start.joint[3]=y;
    if(rig.hinges||z)hinge()[1]=z;
    updatePivotFields();refreshHinge();
  }
  // A modal backdrop targets its dialog. Ignore panel padding, controls and
  // skeleton dots, which have their own capture and drag behavior.
  dialog.onpointerdown=e=>{
    if(grab||e.target!==dialog||e.button!==0||!e.isPrimary)return;
    const panel=dialog.getBoundingClientRect(),rect=canvas.getBoundingClientRect();
    const inside=r=>e.clientX>=r.left&&e.clientX<r.right&&e.clientY>=r.top&&e.clientY<r.bottom;
    if(inside(panel)||!inside(rect))return;
    const face={};
    if(!hit(e.clientX-rect.left,e.clientY-rect.top,face))return;
    e.preventDefault();pause();
    joint.selectedIndex=partJoint(rig,face.vertex);joint.onchange();joint.focus({preventScroll:true});
    $('pickHint').textContent='Selected · '+current()[0];
  };
  overlay.onpointerdown=e=>{
    if(grab||e.button!==0||!e.target.hasAttribute('data-id'))return;
    e.preventDefault();e.target.focus({preventScroll:true});
    grab={...selectPivot(e.target),id:e.pointerId,left:e.clientX,top:e.clientY};
    if(e.isTrusted)e.target.setPointerCapture(e.pointerId);
  };
  overlay.onpointermove=e=>{
    if(grab?.id===e.pointerId)shiftPivot(grab,e.clientX-grab.left,e.clientY-grab.top);
  };
  overlay.onpointerup=e=>{
    if(grab?.id!==e.pointerId)return;
    overlay.onpointermove(e);grab=null;
  };
  function cancelGrab(){if(grab){shiftPivot(grab,0,0);grab=null}}
  overlay.onlostpointercapture=overlay.onpointercancel=e=>{if(grab?.id===e.pointerId)cancelGrab()};
  overlay.onkeydown=e=>{
    if(e.key==='Escape'&&grab){e.preventDefault();cancelGrab();return}
    if(grab||!e.target.hasAttribute('data-id'))return;
    const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(!delta&&e.key!=='Enter'&&e.key!==' ')return;
    e.preventDefault();const start=selectPivot(e.target),gain=e.shiftKey?10:1;
    if(delta)shiftPivot(start,delta[0]*gain,delta[1]*gain);
  };
  toggle.onclick=()=>{
    toggle.setAttribute('aria-pressed',toggle.getAttribute('aria-pressed')!=='true');updateOverlay();
  };
  function updateOverlay(){
    const visible=toggle.getAttribute('aria-pressed')==='true';
    $('pivotHelp').hidden=!visible;
    if(visible)skeleton(matrices);else if(overlay.firstChild)overlay.replaceChildren();
  }
  new ResizeObserver(()=>{if(dialog.open)updateOverlay()}).observe(canvas);
  // Frame 120 is the closing copy of frame zero, not another playback sample.
  const direction=$('playDirection');
  let firstFrame=0,lastFrame=119,returning=false;
  function describeLoop(){
    const mode=direction.selectedOptions[0].textContent;
    $('loopStatus').textContent=`· ${mode} · ${firstFrame}–${lastFrame}`;
  }
  function setLoop(start,end){
    pause();firstFrame=start;lastFrame=end;returning=false;
    describeLoop();
    $('loopRange').textContent=`${start}–${end} · ${end-start+1} frames`;
    $('clearLoop').disabled=start===0&&end===119;
    loopControls(Number(time.value));
  }
  function loopControls(frame){
    $('loopIn').disabled=frame>=lastFrame;
    $('loopOut').disabled=frame<=firstFrame||frame===120;
  }
  $('loopIn').onclick=()=>setLoop(Number(time.value),lastFrame);
  $('loopOut').onclick=()=>setLoop(firstFrame,Number(time.value));
  $('clearLoop').onclick=()=>{setLoop(0,119);time.focus()};
  function show(){
    const frame=Number(time.value);
    loopControls(frame);
    keyControls(frame);
    if(layerMenu.length)pulseKeyFields(frame);
    time.style.setProperty('--progress',frame/1.2+'%');
    $('frameValue').value=frame+' / 120';time.setAttribute('aria-valuetext',frame+' of 120');
    matrices=poseRig(rig,frame,preview.original.positions,mesh.positions,restNormals,n,mesh.faces,preview.pulses);
    if(preview.tracking)track();
    updateOverlay();
    dirty|=GEOMETRY;pendingRanges=null;view.matrix=null;draw();
  }
  function pause(){
    cancelAnimationFrame(request);request=null;play.textContent='Play';play.setAttribute('aria-pressed','false');
  }
  play.onclick=()=>{
    if(request!==null){pause();return}
    const reverse=direction.value==='reverse',bounce=direction.value==='bounce';
    if(+time.value<firstFrame||+time.value>lastFrame){time.value=reverse?lastFrame:firstFrame;returning=false;show()}
    const start=performance.now(),rate=Number($('playRate').value),span=lastFrame-firstFrame;
    const period=bounce?2*span:span+1,position=Number(time.value)-firstFrame;
    // Keep the return leg across pauses and speed changes. Clock-based phase
    // also handles dropped frames without replaying every skipped pose.
    const offset=reverse?span-position:bounce&&returning?period-position:position;
    play.textContent='Pause';play.setAttribute('aria-pressed','true');
    function tick(now){
      const phase=(offset+Math.floor(Math.max(0,now-start)*.03*rate))%period;
      returning=bounce&&phase>=span;
      const frame=firstFrame+(reverse?span-phase:returning?period-phase:phase);
      if(frame!==Number(time.value)){time.value=frame;show()}
      request=requestAnimationFrame(tick);
    }
    request=requestAnimationFrame(tick);
  };
  function restartPreview(){
    // Restart the preview clock at the displayed frame, not at frame zero.
    if(request!==null){pause();play.onclick()}
  }
  $('playRate').onchange=restartPreview;
  direction.onchange=()=>{returning=false;describeLoop();restartPreview()};
  time.oninput=()=>{pause();returning=false;show()};
  $('prevFrame').onclick=()=>{time.stepDown();time.oninput()};
  $('nextFrame').onclick=()=>{time.stepUp();time.oninput()};
  const current=()=>rig.joints[joint.selectedIndex];
  const strip=$('keyStrip');
  let activeKey=null;
  function labelKey(button,frame){
    button.textContent=frame;button.setAttribute('aria-label','Go to keyframe '+frame);
  }
  function keyButton(frame){
    const button=document.createElement('button');labelKey(button,frame);
    button.onclick=()=>{time.value=button.textContent;time.oninput()};return button;
  }
  function rebuildKeys(){
    activeKey=null;strip.replaceChildren(...(current()[5]||[]).map(([frame])=>keyButton(frame)));
  }
  let intervalStart,intervalEnd;
  $('loopKeys').onclick=()=>setLoop(intervalStart,intervalEnd);
  function updateCurve(){
    const j=current(),mode=j[6]||'Smooth',selector=$('keyCurve');
    selector.disabled=!j[5];selector.value=mode;
    $('curveHelp').textContent=!j[5]?'Add a key to choose timing.':mode==='Hold'?'Stay at each pose until the next key.':mode==='Linear'?'Rotate at constant speed between keys.':'Ease in and out of each key.';
  }
  $('keyCurve').onchange=()=>{pause();setKeyCurve(current(),$('keyCurve').value);updateCurve();show()};
  function keyControls(frame){
    const j=current(),keys=j[5]||[],i=keyIndex(keys,frame),at=keys[i]?.[0]===frame;
    // Reuse the timeline's lower bound. At a key, preview the outgoing interval.
    const nextIndex=i+Number(at);
    intervalStart=keys[nextIndex-1]?.[0]??0;
    intervalEnd=keys[nextIndex]?.[0]??119;
    $('loopKeys').disabled=!keys.length||frame===120||intervalStart>=intervalEnd;
    $('prevKey').disabled=i===0;
    $('nextKey').disabled=nextIndex>=keys.length;
    $('retime').hidden=!keys.length;
    $('earlierKey').disabled=!at||frame-1<=(keys[i-1]?.[0]??0);
    $('laterKey').disabled=!at||frame+1>=(keys[i+1]?.[0]??120);
    $('setKey').disabled=!!at||frame===0||frame===120;
    $('removeKey').hidden=!keys.length;
    const next=at?strip.children[i]:null;
    if(activeKey!==next){
      activeKey?.removeAttribute('aria-current');activeKey=next;
      activeKey?.setAttribute('aria-current','true');
      // Scroll only the strip, not the dialog. Avoid layout reads on playback.
      if(activeKey&&request===null&&keys.length>5){
        const top=activeKey.offsetTop,bottom=top+activeKey.offsetHeight;
        if(top<strip.scrollTop)strip.scrollTop=top;
        else if(bottom>strip.scrollTop+strip.clientHeight)strip.scrollTop=bottom-strip.clientHeight;
      }
    }
    $('removeKey').disabled=!at;
    $('angleLabel').textContent=!keys.length?'Swing':at?'Key angle':'Between keys';
    swing.disabled=!!keys.length&&!at;
    const angle=at?keys[i][1]:keys.length?Number(jointAngle(j,frame).toFixed(3)):j[4];
    exact.disabled=swing.disabled;
    exact.value=angle;exact.setAttribute('aria-label',keys.length?'Exact degrees · key angle':'Exact degrees · swing');
    swing.value=angle;swing.style.setProperty('--progress',(angle+45)/.9+'%');$('swingValue').value=angle+'°';
    swing.setAttribute('aria-valuetext',angle+' degrees');
  }
  for(const forward of [true,false])$(forward?'nextKey':'prevKey').onclick=()=>{
    const frame=Number(time.value),keys=current()[5];
    const i=keyIndex(keys,frame);
    time.value=keys[forward?i+Number(keys[i]?.[0]===frame):i-1][0];time.oninput();
  };
  for(const step of [-1,1])$(step<0?'earlierKey':'laterKey').onclick=()=>{
    const button=$(step<0?'earlierKey':'laterKey'),focused=document.activeElement===button;
    pause();const frame=Number(time.value),keys=current()[5],i=keyIndex(keys,frame);
    // A single empty frame never changes the ordering or the angle.
    keys[i][0]=frame+step;labelKey(strip.children[i],frame+step);
    time.value=frame+step;show();
    if(focused&&button.disabled)strip.children[i].focus();
  };
  $('setKey').onclick=()=>{
    pause();const j=current(),frame=Number(time.value),angle=jointAngle(j,frame);
    const keys=j[5]??=[],i=keyIndex(keys,frame);
    if(!keys.length)updateCurve();
    keys.splice(i,0,[frame,Math.round(angle*2)/2]);
    strip.insertBefore(keyButton(frame),strip.children[i]??null);show();swing.focus();
  };
  $('removeKey').onclick=()=>{
    pause();const j=current(),i=keyIndex(j[5],Number(time.value));
    j[5].splice(i,1);strip.children[i].remove();
    if(!j[5].length){j.length=5;updateCurve()}
    show();$('setKey').focus();
  };
  function updatePivotFields(){
    const [axis,z]=rig.hinges?.[joint.selectedIndex]||[2,0];
    $('hingeAxis').value=axis;$('pivotZ').value=z.toFixed(4);
    $('pivotX').value=current()[2].toFixed(4);$('pivotY').value=current()[3].toFixed(4);
  }
  // Recount bindings only on open and rebind. Parent-first ordering lets
  // a single pass over the joints include every descendant when browsing.
  let activeCounts;
  function jointScope(){
    const selected=jointBranch(rig.joints,joint.selectedIndex,$('includeChildren').checked);
    let count=0;
    for(let i=0;i<selected.length;i++)if(selected[i])count+=activeCounts[i];
    $('jointCount').value=count?count.toLocaleString()+' active points':'No points at this level';
    $('frameJoint').disabled=$('lockJoint').disabled=$('sculptJoint').disabled=!count;
    return selected;
  }
  const showingWeights=()=>$('showInfluence').getAttribute('aria-pressed')==='true';
  function previewScope(){
    const selected=jointScope(),weights=showingWeights();
    if(weights||$('spotlight').getAttribute('aria-pressed')==='true'){
      // Borrow only the GPU mask channel, never the editable weights.
      const light=preview.highlight??=new Float32Array(mesh.mask.length);
      let start=0;
      for(const [end,id] of rig.runs){
        if(weights&&id===joint.selectedIndex&&rig.hinges?.[id][2]){
          for(let v=start;v<Math.min(end,light.length);v++)light[v]=1-hingeWeight(preview.original.p,3*v,rig.joints[id],rig.hinges[id],rig.parentWeights);
        }else light.fill((weights?id===joint.selectedIndex:selected[id])?0:1,start,end);
        if(end>=light.length)break;
        start=end;
      }
    }else if(preview.highlight)delete preview.highlight;
    else return;
    dirty|=MASK;draw();
  }
  for(const id of ['spotlight','showInfluence'])$(id).onclick=()=>{
    const button=$(id);
    $(id==='spotlight'?'showInfluence':'spotlight').setAttribute('aria-pressed','false');
    button.setAttribute('aria-pressed',button.getAttribute('aria-pressed')!=='true');previewScope();
  };
  const closeUp=$('frameJoint'),follow=$('followJoint');
  function track(magnification=scale){
    const [x,y]=trackedCenter(preview.tracking,matrices[joint.selectedIndex],rotation);
    panX=preview.tracking.offset-magnification*x;panY=magnification*y;
  }
  follow.onchange=refit;
  function refit(){
    if(!preview?.wide)return;
    delete preview.tracking;
    const off=closeUp.disabled||closeUp.getAttribute('aria-pressed')!=='true';
    $('followLabel').hidden=follow.hidden=off;
    if(off){
      follow.checked=false;closeUp.setAttribute('aria-pressed','false');
      ({zoom,panX,panY}=preview.wide);delete preview.wide;
    }else{
      const vertices=jointVertices(rig.runs,mesh.mask.length,jointScope());
      const bounds=follow.checked?trackingSphere(preview.original.p,vertices):sheetBounds(mesh.p,rotation,vertices);
      const {span,x,y}=bounds;
      const w=canvas.clientWidth,h=canvas.clientHeight;
      const available=Math.max(1,Math.min(w,dialog.getBoundingClientRect().left-canvas.getBoundingClientRect().left));
      const unit=Math.min(w,h)*.36;
      zoom=Math.min(25,.82*Math.min(available,h)/(unit*Math.max(.00001,span)));
      if(follow.checked){
        preview.tracking={...bounds,offset:(available-w)/2};
        track(unit*zoom);
      }else{panX=(available-w)/2-unit*zoom*x;panY=unit*zoom*y;}
    }
    camera();updateOverlay();
  }
  closeUp.onclick=()=>{
    pause();const on=!preview.wide;
    if(on)preview.wide={zoom,panX,panY};
    closeUp.setAttribute('aria-pressed',on);refit();
  };
  $('includeChildren').onchange=()=>{previewScope();refit()};
  function updateJoint(){
    $('pickHint').textContent='Tap a surface to pause and select its joint.';
    previewScope();
    rebuildKeys();updateCurve();updatePivotFields();const parent=current()[1];
    blendFields();
    $('parentJoint').disabled=parent<0;
    $('parentJoint').textContent=parent<0?'Root joint':'Go to parent · '+rig.joints[parent][0];
    if($('editJoint').open)editFields();
    const menu=$('motionSource'),to=joint.selectedIndex;
    $('copyResult').textContent='';$('copyMotion').disabled=rig.joints.length<2;
    if(menu.options.length!==rig.joints.length)menu.replaceChildren(...rig.joints.map(([name],i)=>new Option(`${i} · ${name}`,i)));
    if(menu.dataset.previous!==undefined)menu.options[+menu.dataset.previous].disabled=false;
    menu.options[to].disabled=true;menu.dataset.previous=to;
    if(menu.selectedIndex===to||menu.selectedIndex<0)menu.selectedIndex=rig.joints.length===1?-1:to===0?1:0;
  }
  $('transferMotion').ontoggle=()=>{if($('transferMotion').open)pause()};
  $('copyMotion').onclick=()=>{
    pause();const from=$('motionSource').selectedIndex;
    const offset=$('copyOffset').valueAsNumber;
    try{transferTrack(rig,joint.selectedIndex,from,$('invertMotion').checked,offset)}
    catch(error){$('copyResult').textContent=error.message;return}
    rebuildKeys();updateCurve();show();
    $('copyResult').textContent=`Copied ${rig.joints[from][0]} to ${current()[0]}${offset?` (${offset>0?'+':''}${offset} frames)`:''}. Save motion to keep it.`;
  };
  function editFields(){
    $('editName').value=current()[0];$('editResult').textContent='';
    const choices=rig.joints.slice(0,joint.selectedIndex).map(([name],id)=>new Option(`${id} · ${name}`,id));
    $('editParent').replaceChildren(new Option('No parent · independent',-1),...choices);
    $('editParent').value=current()[1];axisFields();
  }
  function axisFields(){
    const axis=rig.hinges?.[joint.selectedIndex]?.[0]??2;
    for(const option of $('extraAxis').options)option.disabled=+option.value===axis;
    $('extraAxis').value=axis===0?1:0;
    $('insertAxis').disabled=rig.joints.length>=128;
  }
  $('editJoint').ontoggle=()=>{if($('editJoint').open){pause();editFields()}};
  $('applyJoint').onclick=()=>{
    pause();const id=joint.selectedIndex,parent=Number($('editParent').value),old=current()[1];
    try{reviseJoint(rig,id,{name:$('editName').value,parent})}
    catch(error){$('editResult').textContent=error.message;$('editName').focus();return}
    joint.options[id].textContent=current()[0];$('motionSource').options[id].textContent=`${id} · ${current()[0]}`;updateJoint();
    if(old!==parent){
      // Lines precede the cached pivot buttons. Shift only the connector
      // prefix when crossing the root boundary; retain every pivot node.
      if(overlay.firstChild){
        if(parent<0)overlay.firstChild.remove();
        else if(old<0)overlay.prepend(document.createElementNS('http://www.w3.org/2000/svg','line'));
      }
      show();refit();
    }else updateOverlay();
    $('editResult').textContent=`${current()[0]} updated. Save motion to keep changes.`;
  };
  $('insertAxis').onclick=()=>{
    pause();const id=joint.selectedIndex;
    try{insertAxis(rig,id,Number($('extraAxis').value))}
    catch(error){$('editResult').textContent=error.message;return}
    overlay.replaceChildren();$('includeChildren').checked=true;
    $('showInfluence').setAttribute('aria-pressed','false');
    listJoints(id);show();refit();joint.focus();
    $('editResult').textContent=`${current()[0]} added. Adjust Swing or keys. Original joint is now ${id+1}.`;
  };
  $('parentJoint').onclick=()=>{
    joint.selectedIndex=current()[1];joint.onchange();joint.focus();
  };
  joint.onchange=()=>{updateJoint();keyControls(Number(time.value));if(preview.wide)refit();else updateOverlay()};
  const exact=$('exactAngle');
  exact.onfocus=pause;
  exact.onchange=()=>{
    if(!exact.value||!exact.validity.valid){keyControls(Number(time.value));$('pickHint').textContent='Enter an angle from −45° to 45°.';return}
    changeAngle(exact.valueAsNumber);
  };
  exact.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();exact.blur()}};
  swing.oninput=()=>changeAngle(Number(swing.value));
  function changeAngle(value){
    const j=current(),frame=Number(time.value);
    if(j[5]){
      pause();j[5][keyIndex(j[5],frame)][1]=value;
    }else{
      if(request===null&&frame%60===0)time.value=30;
      j[4]=value;
    }
    show();
  };
  function listJoints(index){
    activeCounts=new Uint32Array(rig.joints.length);
    let start=0;
    for(const [end,id] of rig.runs){
      activeCounts[id]+=Math.min(end,mesh.mask.length)-start;
      if(end>=mesh.mask.length)break;
      start=end;
    }
    $('rigTitle').textContent=(mesh.levels[0].name||'Sculpt')+' · '+rig.joints.length+' joint'+(rig.joints.length===1?'':'s');
    joint.replaceChildren(...rig.joints.map(([name])=>new Option(name)));
    joint.selectedIndex=index;updateJoint();
  }
  $('addJoint').onclick=()=>{
    pause();const part=$('bindPart'),status=$('bindStatus');
    part.max=meshIslands(mesh).groups.length;
    if(!part.reportValidity())return;
    const extra=$('alsoBind'),list=extra.value.trim(),ids=[part.valueAsNumber-1];
    if(list)ids.push(...list.split(',').map(token=>/^\d+$/.test(token.trim())?Number(token)-1:-1));
    if(rig.joints.length>=128){status.textContent='Limit: 128 joints.';return}
    if(!bindIsland(preview.original,rig,ids,joint.selectedIndex,$('jointName').value.trim())){
      extra.setAttribute('aria-invalid','true');status.textContent=`Enter distinct part numbers from 1 to ${part.max}, separated by commas.`;
      extra.focus();return;
    }
    extra.removeAttribute('aria-invalid');extra.value='';
    overlay.replaceChildren();toggle.setAttribute('aria-pressed','true');
    time.value=0;listJoints(rig.joints.length-1);show();refit();
    status.textContent=`${ids.length===1?'Part '+part.value:ids.length+' parts'} bound to ${current()[0]}. Adjust the pivot below, then set Swing or add keys.`;
    $('jointName').value='';
  };
  function hinge(){
    rig.hinges??=rig.joints.map(()=>[2,0]);return rig.hinges[joint.selectedIndex];
  }
  function refreshHinge(){
    if(showingWeights())previewScope();
    // Zero local rotation inherits the parent matrix regardless of pivot or axis.
    if(jointAngle(current(),Number(time.value))===0)updateOverlay();else show();
  }
  function blendFields(){
    const mode=rig.hinges?.[joint.selectedIndex][2],painted=mode==='mask';
    $('maskBlend').disabled=$('blendRadius').disabled=current()[1]<0;
    $('blendRadius').value=painted?'':mode??0;
    $('blendRadius').placeholder=painted?'Painted':'0';
    $('clearBlend').disabled=!mode;
    $('editWeights').disabled=!mode||!activeCounts[joint.selectedIndex];
    $('blendInfo').textContent=painted?'Painted parent weights':mode?'Radial parent blend':'Rigid attachment';
  }
  $('maskBlend').onclick=()=>{
    pause();const count=captureWeights(rig,joint.selectedIndex,preview.original.weights);
    blendFields();refreshHinge();
    $('blendInfo').textContent=`Painted · ${count.toLocaleString()} point${count===1?'':'s'} with parent influence across all levels.`;
  };
  $('clearBlend').onclick=()=>{
    pause();setBlend(rig,joint.selectedIndex,0);blendFields();refreshHinge();$('blendRadius').focus();
  };
  $('blendRadius').onchange=()=>{
    pause();const field=$('blendRadius'),id=joint.selectedIndex;
    if(!field.value||!field.validity.valid){blendFields();$('pickHint').textContent='Enter a radius from 0 to 20.';return}
    setBlend(rig,id,field.valueAsNumber);blendFields();refreshHinge();
    $('pickHint').textContent=field.valueAsNumber?'Blending with parent near the pivot.':'Rigid joint restored.';
  };
  $('hingeAxis').onchange=()=>{
    pause();hinge()[0]=Number($('hingeAxis').value);refreshHinge();
    if($('editJoint').open)axisFields();
  };
  for(const [axis,id] of ['pivotX','pivotY','pivotZ'].entries())$(id).onchange=()=>{
    pause();const field=$(id),value=field.valueAsNumber;
    const target=axis===2?hinge():current(),index=axis===2?1:2+axis;
    if(Number.isFinite(value)&&Math.abs(value)<=10000)target[index]=value;
    else field.value=target[index];
    toggle.setAttribute('aria-pressed','true');refreshHinge();
  };
  $('motionView').onchange=()=>{
    const id=$('motionView').value;
    [yaw,pitch]=id==='angle'?[-Math.PI/6,Math.PI/24]:views[id];
    if(preview.wide){rotation=viewMatrix(yaw,pitch);refit()}else{camera();updateOverlay()}
  };
  const layerMenu=$('pulseLayer'),peak=$('pulseFrame'),target=$('pulseAmount');
  const begin=$('pulseStart'),end=$('pulseEnd'),togglePulse=$('togglePulse'),hint=$('pulseHint');
  const pausedTracks=new WeakMap(),keyValue=$('pulseKey'),addKey=$('setPulseKey'),dropKey=$('removePulseKey');
  const previousLayerKey=$('prevPulseKey'),nextLayerKey=$('nextPulseKey');
  for(const button of [previousLayerKey,nextLayerKey])button.onclick=()=>{
    time.value=button.value;time.oninput();
    const layer=mesh.levels[0].layers[+layerMenu.value];
    hint.textContent=`${layer.name} · Frame ${time.value} · ${keyValue.value}% of effect`;
    if(button.disabled)time.focus({preventScroll:true});
  };
  function pulseKeyFields(frame){
    const track=mesh.levels[0].layers[+layerMenu.value].pulse;
    const [f,,start=0,finish=120,keys]=track||[];
    const fixed=!track||frame===0||frame===120||frame===f||frame===start||frame===finish;
    $('pulseAt').textContent=frame;
    keyValue.disabled=addKey.disabled=fixed;
    const i=keys?keyIndex(keys,frame):0,exact=keys?.[i]?.[0]===frame;
    dropKey.disabled=!exact;
    // Merge adjacent extra keys with the three anchors, not the closing copies.
    const prev=Math.max(keys?.[i-1]?.[0]??0,frame>finish?finish:frame>f?f:frame>start?start:0);
    const next=Math.min(keys?.[i+Number(exact)]?.[0]??120,frame<start?start:frame<f?f:frame<finish?finish:120);
    previousLayerKey.disabled=!track||!prev;nextLayerKey.disabled=!track||next===120;
    previousLayerKey.value=prev;nextLayerKey.value=next;
    keyValue.value=track?Number((100*pulseWeight(f,frame,start,finish,keys)).toFixed(8)):0;
  }
  function editPulseKey(remove){
    pause();
    if(!remove&&!keyValue.reportValidity())return;
    const layers=mesh.levels[0].layers,index=+layerMenu.value,frame=+time.value;
    const [f,amount,start,end,old=[]]=layers[index].pulse;
    const keys=old.slice(),i=keyIndex(keys,frame);
    if(remove)keys.splice(i,1);
    else keys.splice(i,Number(keys[i]?.[0]===frame),[frame,+keyValue.value/100]);
    setPulse(layers,index,f,amount,start,end,keys.length?keys:undefined);
    pulseFields();show();addKey.focus({preventScroll:true});
    hint.textContent=`${layers[index].name} · ${remove?'Removed':'Set'} key at ${frame}. Save motion to keep.`;
  }
  keyValue.onfocus=pause;
  keyValue.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();addKey.click()}};
  addKey.onclick=()=>editPulseKey(false);dropKey.onclick=()=>editPulseKey(true);
  function pulseFields(){
    const layer=mesh.levels[0].layers[+layerMenu.value],track=layer.pulse||pausedTracks.get(layer);
    pulseKeyFields(+time.value);
    $('pulseKeys').textContent='Extra keys: '+(track?.[4]?.map(k=>k[0]).join(', ')||'none')+'. Jump between interior anchors and keys. Scrub to a non-anchor frame to edit.';
    togglePulse.setAttribute('aria-pressed',!!layer.pulse);
    begin.disabled=end.disabled=peak.disabled=target.disabled=!layer.pulse;
    begin.value=track?.[2]??0;end.value=track?.[3]??120;
    peak.value=track?.[0]??60;target.value=(track?.[1]??(layer.amount>=.5?0:1))*100;
    hint.textContent=`${layer.name} · ${layer.pulse?'On':'Off'} · ${preview.pulses?.length||0} active. Save motion to keep.`;
  }
  layerMenu.onchange=()=>{pause();pulseFields()};
  togglePulse.onclick=()=>{
    const layer=mesh.levels[0].layers[+layerMenu.value];
    if(layer.pulse){
      pause();pausedTracks.set(layer,layer.pulse);delete layer.pulse;
      preview.pulses=activePulses(mesh);pulseFields();show();
    }else peak.onchange();
  };
  begin.onchange=end.onchange=peak.onchange=target.onchange=()=>{
    pause();
    if(![begin,peak,end,target].every(field=>field.reportValidity()))return;
    const layer=mesh.levels[0].layers[+layerMenu.value];
    const keys=(layer.pulse||pausedTracks.get(layer))?.[4];
    try{setPulse(mesh.levels[0].layers,+layerMenu.value,+peak.value,+target.value/100,+begin.value,+end.value,keys)}
    catch(error){pulseFields();hint.textContent=error.message;return}
    if(!preview.pulses?.includes(mesh.levels[0].layers[+layerMenu.value]))preview.pulses=activePulses(mesh);
    pulseFields();show();
  };
  $('animate').onclick=()=>openMotion();
  $('inspectJoint').onclick=()=>{
    if(!$('inspectJoint').hidden)openMotion(Number($('inspectJoint').dataset.joint));
  };
  function openMotion(bound=null){
    if(preview||drag||loading)return;
    leaveSolo();
    const inspecting=bound!==null;
    preview={original:mesh,kind:'Animate',yaw,pitch,panX,panY,zoom,opener:inspecting?'inspectJoint':'animate'};
    rig=structuredClone(mesh.levels[0].rig||{joints:[['Whole sculpt',-1,0,0,12]],runs:[[mesh.weights.length,0]]});
    restNormals=n.slice();install(snapshot(mesh));
    const layers=mesh.levels[0].layers?.map(l=>({...l}));
    if(layers)storeLayers(mesh,layers);
    preview.pulses=activePulses(mesh);
    layerMenu.replaceChildren();
    layers?.forEach((l,i)=>{if(l.restoreAmount===undefined)layerMenu.add(new Option(l.name,i))});
    $('pulseTools').hidden=!layerMenu.length;$('pulseTools').open=false;
    if(preview.pulses)layerMenu.value=layers.indexOf(preview.pulses[0]);
    if(layerMenu.length)pulseFields();
    $('jointFocus').open=false;$('includeChildren').checked=false;
    closeUp.setAttribute('aria-pressed','false');
    $('followLabel').hidden=follow.hidden=true;follow.checked=false;
    $('weightTools').open=false;$('showInfluence').setAttribute('aria-pressed','false');
    $('spotlight').setAttribute('aria-pressed',inspecting);
    toggle.setAttribute('aria-pressed',inspecting);
    $('transferMotion').open=false;$('invertMotion').checked=false;$('copyOffset').value=0;
    $('motionSource').replaceChildren();delete $('motionSource').dataset.previous;
    $('editJoint').open=false;$('rigTools').open=false;$('bindPart').removeAttribute('max');
    $('alsoBind').value='';$('alsoBind').removeAttribute('aria-invalid');
    $('bindPart').value=$('partNumber').value||1;$('jointName').value=$('bindStatus').textContent='';
    listJoints(bound??Math.min(1,rig.joints.length-1));
    direction.value='forward';time.value=0;setLoop(0,119);$('motionView').value='front';dialog.showModal();dialog.scrollTop=0;frame();
    const overlap=Math.max(0,canvas.getBoundingClientRect().right-dialog.getBoundingClientRect().left);
    panX=-overlap/2;zoom*=1.15*Math.max(.2,1-overlap/canvas.clientWidth);camera();show();
    if(inspecting)joint.focus({preventScroll:true});
  }
  function finish(mode){
    pause();const saved=preview,bake=mode==='bake',focus=mode==='focus'||mode==='weights';
    const result=bake?mesh:focus?snapshot(saved.original):saved.original;
    if(bake&&result.positions.some(v=>!Number.isFinite(v)||Math.abs(v)>=10000)){
      $('rigTitle').textContent='Pose exceeds coordinate limits.';return;
    }
    grab=null;dialog.close();overlay.replaceChildren();toggle.setAttribute('aria-pressed','false');preview=null;
    if(mode){
      if(mode==='weights')maskFromJoint(result,rig,joint.selectedIndex);
      const label=mode==='weights'?'Edit weights · '+current()[0]:mode==='lock'?'Lock · '+current()[0]:focus?'Sculpt · '+current()[0]:bake?'Bake pose':'Save motion';
      checkpoint(label,saved.original);
      if(bake)setPulse(mesh.levels[0].layers,-1);
      const levels=result.levels.slice();levels[0]={...levels[0],layers:mesh.levels[0].layers,rig:bake?undefined:rig};
      if(mode==='lock'){
        const {groups,labels}=meshIslands(result),selected=jointScope();
        const locks=levels[0].locks?.slice()||Array(groups.length).fill(false);
        // Protect entire components, including fine points. Do not clear
        // locks outside this branch, even on a previously edited rig.
        let start=0;
        for(const [end,id] of rig.runs){
          if(selected[id])for(let i=start;i<end;i++)if(labels[i]>=0)locks[labels[i]]=true;
          start=end;
        }
        levels[0].locks=locks;
      }
      install({...result,levels});
    }else install(result);
    ({yaw,pitch,zoom,panX,panY}=saved);camera();
    const opener=$(saved.opener);(opener.hidden?$('animate'):opener).focus();
  }
  $('lockJoint').onclick=()=>{
    finish('lock');notify('Motion saved · '+mesh.levels[0].locks.filter(Boolean).length+' parts locked. I to unlock.');
  };
  $('editWeights').onclick=()=>startEditing(true);
  $('sculptJoint').onclick=()=>startEditing(false);
  function startEditing(weights){
    const selected=weights?{[joint.selectedIndex]:true}:jointScope(),name=current()[0];
    if($(weights?'editWeights':'sculptJoint').disabled)return;
    finish(weights?'weights':'focus');
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity,start=0;
    for(const [end,id] of rig.runs){
      if(!weights)mesh.weights.fill(selected[id]?0:1,start,end);
      if(selected[id])for(let i=start*3;i<Math.min(end*3,mesh.p.length);i+=3){
        const x=mesh.p[i],y=mesh.p[i+1];
        left=Math.min(left,x);right=Math.max(right,x);bottom=Math.min(bottom,y);top=Math.max(top,y);
      }
      start=end;
    }
    maskVisible=true;dirty|=MASK;yaw=pitch=0;
    zoom=Math.min(25,2/Math.max(.01,right-left,top-bottom));
    camera();panX=-scale*(left+right)/2;panY=scale*(bottom+top)/2;
    $(weights?'maskShapes':'brushes').firstElementChild.click();controls();draw();canvas.focus({preventScroll:true});
    notify(name+(weights?' · Edit the mask, then Animate → Use mask as weights.':' · Other joints masked. F frames the full sculpt.'));
  }
  $('exportMotion').onclick=()=>{
    pause();
    try{download((mesh.levels[0].name||'Sculpt')+'-motion.glb',animatedGLB({...preview.original,levels:mesh.levels},clay,rig))}
    catch(error){$('rigTitle').textContent=error.message}
  };
  $('saveMotion').onclick=()=>finish('save');$('bakeMotion').onclick=()=>finish('bake');
  $('motionClose').onclick=$('cancelMotion').onclick=()=>finish();dialog.oncancel=e=>{e.preventDefault();finish()};
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&dialog.open)pause()});
})();
