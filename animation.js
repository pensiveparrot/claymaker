'use strict';
// The Animate workspace: timeline, skeleton handles, clips and export.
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
      const shrink=1-lens*projected[2];
      return [rect.left+rect.width/2+panX+scale*projected[0]/shrink,rect.top+rect.height/2+panY-scale*projected[1]/shrink,parent];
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
    const own=matrices[start.index],unit=unitAt(own?[0,4,8].map(k=>own[k]*start.x+own[k+1]*start.y+own[k+2]*start.z+own[k+3]):[start.x,start.y,start.z]);
    const delta=unrotate(rotation,dx/unit,-dy/unit,0),m=start.parent;
    const step=k=>m?m[k]*delta[0]+m[4+k]*delta[1]+m[8+k]*delta[2]:delta[k];
    const x=start.x+step(0),y=start.y+step(1),z=start.z+step(2);
    if(Math.max(Math.abs(x),Math.abs(y),Math.abs(z))>10000)return;
    if(x===start.joint[2]&&y===start.joint[3]&&z===(rig.hinges?.[start.index][1]??0))return;
    joint.selectedIndex=start.index;start.joint[2]=x;start.joint[3]=y;
    if(rig.hinges||z)hinge()[1]=z;
    updatePivotFields();refreshHinge();
  }
  // The model stays in reach while the panel is open. A tap selects a joint,
  // a drag orbits, a right or Shift drag pans, and the wheel zooms. Two
  // fingers zoom and move the view, as they do on the canvas while sculpting.
  let glide=null,spread=null;
  const fingers=new Map;
  const between=()=>{
    const [a,b]=fingers.values(),rect=canvas.getBoundingClientRect();
    return {x:(a.x+b.x)/2-rect.left-rect.width/2,y:(a.y+b.y)/2-rect.top-rect.height/2,distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  };
  const lift=e=>{if(fingers.delete(e.pointerId)&&fingers.size<2)spread=null};
  const onStage=e=>{
    if(e.target!==dialog)return null;
    const panel=dialog.getBoundingClientRect(),rect=canvas.getBoundingClientRect(),inside=r=>e.clientX>=r.left&&e.clientX<r.right&&e.clientY>=r.top&&e.clientY<r.bottom;
    return inside(rect)&&!inside(panel)?rect:null;
  };
  function moved(){
    $('motionView').value='current';
    if(preview.wide&&closeUp.getAttribute('aria-pressed')==='true'){rotation=viewMatrix(yaw,pitch);refit()}else{camera();updateOverlay()}
  }
  dialog.onpointerdown=e=>{
    if(e.pointerType==='touch'&&!grab&&onStage(e)){
      fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      // The second finger ends the turn that the first one began.
      if(fingers.size===2){e.preventDefault();glide=null;spread=between();return}
    }
    if(grab||glide||!e.isPrimary||!onStage(e))return;
    e.preventDefault();glide={id:e.pointerId,x:e.clientX,y:e.clientY,pan:e.button!==0||e.shiftKey,still:true};
    if(e.isTrusted)dialog.setPointerCapture(e.pointerId);
  };
  dialog.addEventListener('pointermove',e=>{
    const finger=fingers.get(e.pointerId);
    if(finger){
      finger.x=e.clientX;finger.y=e.clientY;
      if(spread&&fingers.size===2){
        const next=between(),size=Math.max(.08,Math.min(25,zoom*next.distance/spread.distance));
        panX=next.x-(spread.x-panX)*size/zoom;panY=next.y-(spread.y-panY)*size/zoom;
        // As with the wheel: the view is the hand's now, also in a close-up that would fit itself again.
        spread=next;zoom=size;$('motionView').value='current';camera();updateOverlay();return;
      }
    }
    if(glide?.id!==e.pointerId)return;
    const dx=e.clientX-glide.x,dy=e.clientY-glide.y;
    if(glide.still&&Math.hypot(dx,dy)<5)return;
    glide.still=false;glide.x=e.clientX;glide.y=e.clientY;
    if(glide.pan){panX+=dx;panY+=dy}else{yaw+=dx*.009;pitch+=dy*.009}
    moved();
  });
  dialog.addEventListener('pointerup',e=>{
    lift(e);
    if(glide?.id!==e.pointerId)return;
    const tap=glide.still&&!glide.pan;glide=null;if(!tap)return;
    const rect=canvas.getBoundingClientRect(),face={};
    if(!hit(e.clientX-rect.left,e.clientY-rect.top,face))return;
    pause();joint.selectedIndex=partJoint(rig,face.vertex);joint.onchange();joint.focus({preventScroll:true});
    $('pickHint').textContent='Selected · '+current()[0];
  });
  dialog.addEventListener('pointercancel',e=>{lift(e);if(glide?.id===e.pointerId)glide=null});
  dialog.addEventListener('contextmenu',e=>{if(e.target===dialog)e.preventDefault()});
  dialog.addEventListener('wheel',e=>{
    const rect=onStage(e);if(!rect)return;
    e.preventDefault();zoomAt(Math.exp(-e.deltaY*(e.deltaMode===1?16:1)*.001),e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2);
    $('motionView').value='current';updateOverlay();
  },{passive:false});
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
  // A new lens moves every dot. The choice itself is handled with the looks.
  $('motionLens').addEventListener('change',()=>{if(!dialog.open)return;if(preview?.wide)refit();else updateOverlay()});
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
    if(request!==null&&(playback.on||beginPlayback(rig,preview.original.p,restNormals,preview.pulses))){
      matrices=playbackFrame(frame);if(preview.tracking)track();updateOverlay();draw();return;
    }
    endPlayback();
    matrices=poseRig(rig,frame,preview.original.positions,mesh.positions,restNormals,n,mesh.faces,preview.pulses);
    if(preview.tracking)track();
    updateOverlay();
    dirty|=GEOMETRY;pendingRanges=null;view.stale=true;draw();
  }
  function pause(){
    cancelAnimationFrame(request);request=null;play.textContent='Play';play.setAttribute('aria-pressed','false');
    // The exact pose of this frame, for every tool that touches the points.
    if(playback.on)show();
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
  // The key strip, slider and curve always edit one lane: the selected joint
  // on the selected axis. A lane with no motion reads as a still zero.
  let editAxis=2,wide=false;
  const mainAxis=()=>rig.hinges?.[joint.selectedIndex]?.[0]??2;
  const lane=(create=false)=>axisTrack(rig,joint.selectedIndex,editAxis,create);
  const laneKeys=()=>{const l=lane();return l?.track[l.at+1]||null};
  const turning=()=>{
    const f=Number(time.value);
    return jointAngle(current(),f)||rig.turns?.[joint.selectedIndex]?.some(t=>trackAngle(t,f,1));
  };
  function markAxes(){
    for(const tab of $('axisTabs').children){
      const axis=Number(tab.dataset.axis),l=axisTrack(rig,joint.selectedIndex,axis),moving=!!l&&!isStill(l.track,l.at);
      tab.dataset.keyed=moving;tab.setAttribute('aria-pressed',axis===editAxis);
      tab.setAttribute('aria-label',tab.textContent+(moving?' · has motion':' · still'));
    }
  }
  for(const tab of $('axisTabs').children)tab.onclick=()=>{
    pause();editAxis=Number(tab.dataset.axis);
    // A joint that never moved simply adopts the axis you pick first.
    if(editAxis!==mainAxis()&&isStill(current(),4)&&!rig.turns?.[joint.selectedIndex]){hinge()[0]=editAxis;updatePivotFields()}
    rebuildKeys();updateCurve();keyControls(Number(time.value));
  };
  $('wideRange').onclick=()=>{wide=!wide;keyControls(Number(time.value))};
  const strip=$('keyStrip');
  let activeKey=null;
  function labelKey(button,frame){
    button.textContent=frame;button.setAttribute('aria-label','Go to keyframe '+frame);
  }
  function keyButton(frame){
    const button=document.createElement('button');labelKey(button,frame);
    button.onclick=()=>{time.value=button.textContent;time.oninput()};return button;
  }
  // Small marks under the frame slider show where this joint has keys.
  function markTimeline(){
    $('keyMarks').replaceChildren(...(laneKeys()||[]).map(([frame])=>{const mark=document.createElement('i');mark.style.left=frame/1.2+'%';return mark}));
  }
  function rebuildKeys(){
    activeKey=null;strip.replaceChildren(...(laneKeys()||[]).map(([frame])=>keyButton(frame)));markTimeline();
  }
  let intervalStart,intervalEnd;
  $('loopKeys').onclick=()=>setLoop(intervalStart,intervalEnd);
  function updateCurve(){
    const l=lane(),keyed=!!laneKeys(),mode=l?.track[l.at+2]||'Smooth',selector=$('keyCurve');
    markAxes();
    selector.disabled=!keyed;selector.value=mode;
    $('curveHelp').textContent=!keyed?'Add a key to choose timing.':mode==='Hold'?'Stay at each pose until the next key.':mode==='Linear'?'Rotate at constant speed between keys.':mode==='Flow'?'Pass through each key without stopping. Best for hair, cloth and loops.':'Ease in and out of each key.';
  }
  $('keyCurve').onchange=()=>{pause();setKeyCurve(lane().track,$('keyCurve').value,lane().at);updateCurve();show()};
  function keyControls(frame){
    const l=lane(),keys=laneKeys()||[],i=keyIndex(keys,frame),at=keys[i]?.[0]===frame;
    // Reuse the timeline's lower bound. At a key, preview the outgoing interval.
    const nextIndex=i+Number(at);
    intervalStart=keys[nextIndex-1]?.[0]??0;
    intervalEnd=keys[nextIndex]?.[0]??119;
    $('loopKeys').disabled=!keys.length||frame===120||intervalStart>=intervalEnd;
    $('prevKey').disabled=i===0;
    $('nextKey').disabled=nextIndex>=keys.length;
    $('retime').hidden=!keys.length;
    $('earlierKey').disabled=!at||frame-1<=(keys[i-1]?.[0]??-1);
    $('laterKey').disabled=!at||frame+1>=(keys[i+1]?.[0]??120);
    $('setKey').disabled=!!at||frame===120;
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
    const angle=at?keys[i][1]:keys.length?Number(trackAngle(l.track,frame,l.at).toFixed(3)):l?.track[l.at]??0;
    exact.disabled=swing.disabled;
    exact.value=angle;exact.setAttribute('aria-label',keys.length?'Exact degrees · key angle':'Exact degrees · swing');
    if(Math.abs(angle)>45)wide=true;
    const reach=wide?180:45;swing.min=-reach;swing.max=reach;$('wideRange').setAttribute('aria-pressed',wide);
    swing.value=angle;swing.style.setProperty('--progress',50+50*angle/reach+'%');$('swingValue').value=angle+'°';
    swing.setAttribute('aria-valuetext',angle+' degrees');
  }
  for(const forward of [true,false])$(forward?'nextKey':'prevKey').onclick=()=>{
    const frame=Number(time.value),keys=laneKeys();
    const i=keyIndex(keys,frame);
    time.value=keys[forward?i+Number(keys[i]?.[0]===frame):i-1][0];time.oninput();
  };
  for(const step of [-1,1])$(step<0?'earlierKey':'laterKey').onclick=()=>{
    const button=$(step<0?'earlierKey':'laterKey'),focused=document.activeElement===button;
    pause();const frame=Number(time.value),keys=laneKeys(),i=keyIndex(keys,frame);
    // A single empty frame never changes the ordering or the angle.
    keys[i][0]=frame+step;labelKey(strip.children[i],frame+step);
    time.value=frame+step;show();
    if(focused&&button.disabled)strip.children[i].focus();
  };
  $('setKey').onclick=()=>{
    pause();const {track,at}=lane(true),frame=Number(time.value),angle=trackAngle(track,frame,at);
    const first=!track[at+1],keys=track[at+1]??=[],i=keyIndex(keys,frame);
    if(first)updateCurve();
    keys.splice(i,0,[frame,Math.round(angle*2)/2]);
    strip.insertBefore(keyButton(frame),strip.children[i]??null);show();swing.focus();
  };
  $('removeKey').onclick=()=>{
    pause();const {track,at}=lane(),keys=track[at+1],i=keyIndex(keys,Number(time.value));
    keys.splice(i,1);strip.children[i].remove();
    if(!keys.length){track.length=at+1;updateCurve()}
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
    const [x,y,z]=trackedCenter(preview.tracking,matrices[joint.selectedIndex],rotation),shrink=1-lens*z;
    panX=preview.tracking.offset-magnification*x/shrink;panY=magnification*y/shrink;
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
      const bounds=follow.checked?trackingSphere(preview.original.p,vertices):sheetBounds(mesh.p,rotation,vertices,lens);
      // A followed part is as large on screen as the lens shows it where it stands now.
      const {x,y}=bounds,span=bounds.span/(follow.checked?1-lens*trackedCenter(bounds,matrices[joint.selectedIndex],rotation)[2]:1);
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
    if([...menu.options].some((o,i)=>o.textContent!==`${i} · ${rig.joints[i]?.[0]}`)||menu.options.length!==rig.joints.length){
      menu.replaceChildren(...rig.joints.map(([name],i)=>new Option(`${i} · ${name}`,i)));delete menu.dataset.previous;
    }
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
  joint.onchange=()=>{editAxis=mainAxis();wide=false;updateJoint();keyControls(Number(time.value));if(preview.wide)refit();else updateOverlay()};
  const exact=$('exactAngle');
  exact.onfocus=pause;
  exact.onchange=()=>{
    if(!exact.value||!exact.validity.valid){keyControls(Number(time.value));$('pickHint').textContent='Enter an angle from −180° to 180°.';return}
    changeAngle(exact.valueAsNumber);
  };
  exact.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();exact.blur()}};
  swing.oninput=()=>changeAngle(Number(swing.value));
  function changeAngle(value){
    const {track,at}=lane(true),frame=Number(time.value),keys=track[at+1];
    if(keys){
      pause();keys[keyIndex(keys,frame)][1]=value;
    }else{
      if(request===null&&frame%60===0)time.value=30;
      track[at]=value;markAxes();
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
    joint.selectedIndex=index;editAxis=mainAxis();updateJoint();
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
    if(!turning())updateOverlay();else show();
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
    // Trade places if the other axis already has keys of its own.
    pause();const next=Number($('hingeAxis').value),taken=rig.turns?.[joint.selectedIndex]?.find(t=>t[0]===next);
    if(taken){taken[0]=mainAxis();rig.turns[joint.selectedIndex].sort((a,b)=>a[0]-b[0])}
    hinge()[0]=editAxis=next;rebuildKeys();updateCurve();keyControls(Number(time.value));refreshHinge();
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
    const id=$('motionView').value;if(id==='current')return;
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
  // ---- Clips ----
  const clipSelect=$('clipSelect'),clipTitle=$('clipTitle'),clipStatus=$('clipStatus');
  function listClips(message=''){
    // Alphabetical, because switching trades places inside the project.
    const names=[rig.clip||'Sway',...(rig.clips||[]).map(c=>c.name)].sort((a,b)=>a.localeCompare(b));
    clipSelect.replaceChildren(...names.map(name=>new Option(name,name)));clipSelect.value=rig.clip||'Sway';
    $('clipDelete').disabled=names.length<2;clipStatus.textContent=message;
  }
  function editClips(work){
    pause();
    let message;
    try{message=work(mesh.levels[0].layers)}catch(error){clipStatus.textContent=error.message;clipTitle.focus();return}
    preview.pulses=activePulses(mesh);if(layerMenu.length)pulseFields();
    time.value=firstFrame;returning=false;listClips(message);rebuildKeys();updateCurve();show();
  }
  clipSelect.onchange=()=>editClips(layers=>{
    switchClip(rig,layers,rig.clips.findIndex(c=>c.name===clipSelect.value));return `Editing ${rig.clip}.`;
  });
  $('clipNew').onclick=()=>editClips(layers=>{addClip(rig,layers,clipTitle.value);return `${rig.clip} starts from the rest pose.`});
  $('clipCopy').onclick=()=>editClips(layers=>{const from=rig.clip||'Sway';addClip(rig,layers,clipTitle.value,true);return `Copied ${from} to ${rig.clip}.`});
  $('clipRename').onclick=()=>editClips(()=>{const from=rig.clip||'Sway';rig.clip=clipName(rig,clipTitle.value);return `${from} is now ${rig.clip}.`});
  $('clipDelete').onclick=()=>editClips(layers=>{const from=rig.clip||'Sway';removeClip(rig,layers);return `Deleted ${from}. Cancel restores it.`});
  $('applySway').onclick=()=>{
    pause();const fields=['swayDegrees','swayLag','swayGrowth'].map($);
    if(!fields.every(f=>f.reportValidity()))return;
    const [degrees,lag,growth]=fields.map(f=>f.valueAsNumber);
    let count;
    try{count=swayChain(rig,joint.selectedIndex,{axis:editAxis,degrees,lag,growth:growth/100,cycles:Number($('swayCycles').value)})}
    catch(error){$('swayStatus').textContent=error.message;return}
    rebuildKeys();updateCurve();show();
    $('swayStatus').textContent=`${count} joint${count===1?'':'s'} swaying on ${'XYZ'[editAxis]}. Press Play, then Save motion to keep it.`;
  };
  // ---- Skeleton and skin ----
  const skinStatus=$('skinStatus'),softness=$('skinSoftness');
  softness.oninput=()=>{
    const value=Number(softness.value);softness.style.setProperty('--progress',value/2+'%');
    $('softnessValue').value=value?value+'%':'Rigid';softness.setAttribute('aria-valuetext',$('softnessValue').value);
  };
  // Work on a copy, so a refusal leaves the skeleton as it was. The layers are
  // the model's own: what a refused edit took from them, it gives back.
  function editSkeleton(work,select=()=>joint.selectedIndex){
    pause();const next=structuredClone(rig),layers=mesh.levels[0].layers||[],kept=layers.map(layer=>layer.pulse);
    let message;
    try{message=work(next)}catch(error){
      layers.forEach((layer,i)=>{if(kept[i]===undefined)delete layer.pulse;else layer.pulse=kept[i]});
      preview.pulses=activePulses(mesh);skinStatus.textContent=error.message;return;
    }
    const id=select();rig=next;overlay.replaceChildren();toggle.setAttribute('aria-pressed','true');
    listJoints(Math.min(id,rig.joints.length-1));listClips();if(layerMenu.length)pulseFields();show();refit();skinStatus.textContent=message;
  }
  const skinNow=next=>skinToJoints(preview.original,next,{softness:Number(softness.value)/100});
  const replaceSkeleton=fitted=>editSkeleton(next=>{
    const found=fitted();
    for(const key of Object.keys(next))delete next[key];
    Object.assign(next,found);skinNow(next);
    return `${next.joints.length} joints fitted and skinned. Drag any dot that is off, then skin again.`;
  },()=>0);
  $('fitPerson').onclick=()=>replaceSkeleton(()=>fitPerson(preview.original));
  $('fitChain').onclick=()=>{if($('chainJoints').reportValidity())replaceSkeleton(()=>fitChain(preview.original,$('chainJoints').valueAsNumber))};
  $('skinJoints').onclick=()=>editSkeleton(next=>{
    const {shared,loose}=skinNow(next);
    return `${shared.toLocaleString()} points share two joints.${loose?` ${loose.toLocaleString()} have no body around them and follow the nearest piece.`:''}`;
  });
  $('addJointHere').onclick=()=>editSkeleton(next=>{
    const id=joint.selectedIndex,[name,parent,x,y]=next.joints[id],z=next.hinges?.[id][1]??0,from=next.joints[parent],back=from?[from[2],from[3],next.hinges[parent][1]]:[x,y-.2/zoom,z];
    addJoint(next,id,[x+.4*(x-back[0]),y+.4*(y-back[1]),z+.4*(z-back[2])],name.slice(0,42)+' tip');
    return 'Drag the new dot into place, then skin to joints.';
  },()=>rig.joints.length);
  $('removeJoint').onclick=()=>{
    const id=joint.selectedIndex,[name,parent]=current();
    editSkeleton(next=>{removeJoint(next,id);return `${name} removed. Its points follow ${parent<0?'the next joint':rig.joints[parent][0]}.`},()=>Math.max(0,parent));
  };
  $('addPreset').onclick=()=>editSkeleton(next=>{
    const name=$('motionPreset').value,layers=mesh.levels[0].layers,still=!captureClip(next,layers).motion.length;
    // An empty clip becomes the motion. Anything else is kept beside it.
    if(!still)addClip(next,layers,'New motion '+(next.clips?.length??0));
    const count=applyMotion(next,name);preview.pulses=activePulses(mesh);
    return `${next.clip} moves ${count} joints. Press Play.`;
  });
  $('animate').onclick=()=>openMotion();
  $('inspectJoint').onclick=()=>{
    if(!$('inspectJoint').hidden)openMotion(Number($('inspectJoint').dataset.joint));
  };
  // Sit over the inspector, with the timeline along the bottom of the canvas.
  const phone=matchMedia('(max-width:560px)');
  function dock(){
    const stage=canvas.getBoundingClientRect(),panel=$('inspector').getBoundingClientRect(),set=(key,v)=>dialog.style.setProperty(key,v+'px');
    // On a phone the panel lies under the picture, in the room the page keeps for it.
    dialog.classList.remove('onLeft');
    if(phone.matches){set('--top',stage.bottom);set('--bottom',innerHeight-document.querySelector('main').getBoundingClientRect().bottom);set('--side',innerWidth);set('--left',0);set('--right',0);return}
    // The options are on the right, or on the left for a left hand. The panel sits over them wherever they are.
    const left=panel.width>0&&panel.right<=stage.left+1;
    dialog.classList.toggle('onLeft',left);
    set('--top',stage.top);set('--bottom',innerHeight-stage.bottom);set('--side',left?panel.right:innerWidth-panel.left);set('--left',stage.left);set('--right',innerWidth-stage.right);
  }
  addEventListener('resize',()=>{if(dialog.open)dock()});
  let baseline='';
  const edits=()=>JSON.stringify([rig,(mesh.levels[0].layers||[]).map(l=>l.pulse??null)]);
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
    listClips();$('clipTools').open=$('swayTools').open=false;skinStatus.textContent='';
    // Without joints of its own, a model needs a skeleton before anything else.
    $('skeletonTools').open=rig.joints.length<2&&!rig.joints[0][5];softness.oninput();clipTitle.value=$('swayStatus').textContent='';
    direction.value='forward';time.value=0;setLoop(0,119);$('motionView').value='current';dialog.showModal();dock();$('motionBody').scrollTop=0;glide=spread=null;fingers.clear();
    camera();show();baseline=edits();
    if(inspecting)joint.focus({preventScroll:true});
  }
  function finish(mode){
    pause();tidyTurns(rig);const saved=preview,bake=mode==='bake',focus=mode==='focus'||mode==='weights';
    const result=bake?mesh:focus?snapshot(saved.original):saved.original;
    if(bake&&result.positions.some(v=>!Number.isFinite(v)||Math.abs(v)>=10000)){
      $('rigTitle').textContent='Pose exceeds coordinate limits.';return;
    }
    const lost=!mode&&edits()!==baseline?{rig,layers:mesh.levels[0].layers,joint:joint.selectedIndex,axis:editAxis,frame:time.value,view:[yaw,pitch,zoom,panX,panY]}:null;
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
    if(lost)notify('Animation changes discarded.',false,{label:'Restore them',run:()=>{
      if(mesh!==result){notify('The sculpt has changed since then.',true);return}
      openMotion();rig=lost.rig;if(lost.layers)storeLayers(mesh,lost.layers);
      preview.pulses=activePulses(mesh);[yaw,pitch,zoom,panX,panY]=lost.view;listJoints(lost.joint);listClips();
      editAxis=lost.axis;time.value=lost.frame;rebuildKeys();updateCurve();camera();show();
    }});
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
        const shrink=1-lens*mesh.p[i+2],x=mesh.p[i]/shrink,y=mesh.p[i+1]/shrink;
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
