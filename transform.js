'use strict';
const axisNames=['X','Y','Z'];
function axisSliders(group,min,max,step,initial,unit){
  const title=$(group).querySelector('h2').firstChild.textContent.trim();
  return axisNames.map((axis,k)=>{
    const label=document.createElement('label');label.className='axisRow axis'+k;
    const input=document.createElement('input'),readout=document.createElement('output');
    Object.assign(input,{type:'range',min,max,step,defaultValue:initial,value:initial});
    input.setAttribute('aria-label',title+' '+axis);
    input.dataset.unit=unit;
    label.append(axis,input,readout);$(group).append(label);
    input.oninput=()=>{
      nudgeAxis.selectedIndex=transformSliders.indexOf(input);
      if(group==='scaleControls'&&linkedScale()) for(const slider of sizes) slider.value=input.value;
      updateTransform();
    };
    input.ondblclick=()=>{input.value=initial;input.oninput()};
    return input;
  });
}
const moves=axisSliders('translation',-2,2,.01,0,'');
const turns=axisSliders('rotationControls',-180,180,1,0,'°');
const sizes=axisSliders('scaleControls',10,300,1,100,'%');
const transformSliders=[...moves,...turns,...sizes];
const nudgeAxis=$('nudgeAxis');
transformSliders.forEach((input,i)=>nudgeAxis.add(new Option(input.getAttribute('aria-label'),i)));
function updateNudge(){
  const input=transformSliders[nudgeAxis.selectedIndex],unit=input.dataset.unit;
  $('nudgeValue').value=input.value+unit;
  for(const [id,direction] of [['nudgeMinus',-1],['nudgePlus',1]]){
    const label=(direction>0?'Increase ':'Decrease ')+input.getAttribute('aria-label')+' by '+input.step+unit;
    $(id).setAttribute('aria-label',label);$(id).title=label;
    $(id).disabled=input.value===(direction>0?input.max:input.min);
  }
}
nudgeAxis.onchange=updateNudge;
for(const id of ['nudgeMinus','nudgePlus'])$(id).onclick=()=>{
  const input=transformSliders[nudgeAxis.selectedIndex];
  if(id==='nudgePlus')input.stepUp();else input.stepDown();
  input.oninput();
};
const linkedScale=()=>$('linkScale').getAttribute('aria-pressed')==='true';
const deformInputs=['twist','taper','bulge','bend'].map($);
const shapes={Twist:[150,0,0,0],Vase:[0,48,42,0],Arch:[0,0,-15,110],Waist:[0,0,-55,0]};
let deformAxis=1;
function setDeformAxis(k){
  deformAxis=k;
  Array.from($('deformAxes').children).forEach((button,i)=>button.setAttribute('aria-pressed',i===k));
  $('bendDirection').replaceChildren(...axisNames.flatMap((name,i)=>i===k?[]:[new Option(name+' axis',i)]));
  updateTransform();
}
Array.from($('deformAxes').children).forEach((button,k)=>button.onclick=()=>setDeformAxis(k));
for(const button of $('deformPresets').children){
  button.onclick=()=>{
    deformInputs.forEach((input,i)=>input.value=shapes[button.textContent][i]);
    updateTransform();
  };
}
for(const input of deformInputs){
  input.oninput=updateTransform;
  input.ondblclick=()=>{input.value=0;updateTransform()};
}
$('bendDirection').onchange=updateTransform;
function transformTab(deform){
  $('deformTab').setAttribute('aria-pressed',deform);
  $('poseTab').setAttribute('aria-pressed',!deform);
  for(const id of ['translation','rotationControls','scaleControls','poseHint','nudgeControls'])$(id).hidden=deform;
  $('deformTools').hidden=!deform;
  preview.kind=deform?'Deform':'Transform';controls();
  $('axes').hidden=deform;
  $('transformPanel').scrollTop=0;
}
$('deformTab').onclick=()=>transformTab(true);
$('poseTab').onclick=()=>transformTab(false);

// Normalize the axial profile to the editable span, independent of object size.
// The same field is evaluated on every level, not just the visible cage.
function deformPoints({positions:p,weights},out,origin,axis,side,[twist,taper,bulge,bend]){
  let lo=Infinity,hi=-Infinity,fold=false;
  for(let i=0;i<weights.length;i++)if(weights[i]<1){
    const h=p[3*i+axis];lo=Math.min(lo,h);hi=Math.max(hi,h);
  }
  out.set(p);
  const span=hi-lo;
  if(span<1e-7)return 'No depth along this axis. Choose another axis.';
  const u=(axis+1)%3,v=(axis+2)%3;
  const turn=twist*Math.PI/180/span,curve=bend*Math.PI/180/span;
  for(let i=0;i<weights.length;i++){
    const j=3*i,w=1-weights[i];if(!w)continue;
    const h=p[j+axis]-origin[axis];
    const t=2*(p[j+axis]-lo)/span-1;
    const factor=(1-w*t*taper/100)*(1+w*(1-t*t)*bulge/100);
    const a=(p[j+u]-origin[u])*factor,b=(p[j+v]-origin[v])*factor;
    const c=Math.cos(turn*h*w),s=Math.sin(turn*h*w);
    out[j+u]=origin[u]+a*c-b*s;out[j+v]=origin[v]+a*s+b*c;
    if(curve){
      // Map the center line to a circular arc. Half-angle form avoids
      // cancellation for tiny bends near the edge of a soft mask.
      const angle=curve*h*w,radius=1/(curve*w),offset=out[j+side]-origin[side];
      if(offset*curve*w>=1)fold=true;
      out[j+axis]=origin[axis]+(radius-offset)*Math.sin(angle);
      out[j+side]=origin[side]+offset+2*(radius-offset)*Math.sin(angle/2)**2;
    }
  }
  return fold?'The inside of this bend can fold over. Reduce Bend or Bulge.':'';
}
function updateTransform(){
  if(!preview?.transform)return;
  for(const input of transformSliders){
    input.nextElementSibling.value=input.value+input.dataset.unit;
    input.style.setProperty('--progress',100*(input.value-input.min)/(input.max-input.min)+'%');
  }
  updateNudge();
  const scope=preview.scope,source=scope?.source??preview.source,target=scope?.working??mesh;
  const origin=$('pivot').value==='selection'?preview.center:[0,0,0];
  const move=moves.map(input=>Number(input.value));
  preview.pivot=origin.map((x,i)=>x+move[i]);
  const values=deformInputs.map((input,i)=>{
    input.previousElementSibling.querySelector('output').value=input.value+(i===0||i===3?'°':'%');
    input.style.setProperty('--progress',100*(input.value-input.min)/(input.max-input.min)+'%');
    return Number(input.value);
  });
  for(const button of $('deformPresets').children){
    button.setAttribute('aria-pressed',shapes[button.textContent].every((v,i)=>v===values[i]));
  }
  preview.deformed=values.some(Boolean);
  const warning=preview.deformed?deformPoints(source,target.positions,origin,deformAxis,Number($('bendDirection').value),values):'';
  $('deformHint').textContent=warning||'Masks protect the surface. Double-click a slider to reset it.';
  $('deformHint').classList.toggle('warning',!!warning);
  if(!preview.deformed)target.positions.set(source.positions);
  if(transformSliders.some(input=>input.value!==input.defaultValue)){
    transformPoints({positions:target.positions,weights:source.weights},target.positions,origin,move,turns.map(i=>Number(i.value)),sizes.map(i=>i.value/100));
  }
  scope?.write(mesh.positions);
  refresh(false,scope?.patch);
}
$('linkScale').onclick=()=>{
  const link=!linkedScale();
  $('linkScale').setAttribute('aria-pressed',link);$('linkScale').textContent=link?'Linked':'Independent';
  if(link){for(const input of sizes)input.value=sizes[0].value;updateTransform()}
};
$('pivot').onchange=updateTransform;
$('resetTransform').onclick=()=>{
  for(const input of [...transformSliders,...deformInputs])input.value=input.defaultValue;
  updateTransform();
};
function beginTransform(part=null){
  if(preview||drag)return;
  if(part!==null&&mesh.levels[0].locks?.[part])return;
  const scope=part===null?null:partPose(mesh,part);
  let source=mesh;
  if(!scope&&mesh.levels[0].locks){
    const weights=new Float32Array(mesh.weights.length).fill(1);
    for(const i of unlockedVertices(mesh,true))weights[i]=mesh.weights[i];
    source={positions:mesh.positions,weights};
  }
  const center=selectionCenter(scope?.source??source);
  if(!center){notify(scope?'This part is fully masked. Choose Remove mask first.':'Clear part of the mask before transforming.',true);return}
  if(document.body.classList.contains('focus'))$('focusMode').click();
  leaveSolo();
  preview={transform:true,kind:'Transform',original:mesh,source,center,yaw,pitch,panX,panY,zoom,wire,part,scope};
  $('poseScope').textContent=scope?`Part ${part+1} only`:source!==mesh?'Unlocked parts':'Whole mesh';
  nudgeAxis.selectedIndex=0;
  builderVisible(true);transformTab(false);
  install(snapshot(preview.original));$('resetTransform').click();
  if(scope)$('poseTab').focus();
}
$('transform').onclick=()=>beginTransform();
$('transformPart').onclick=()=>beginTransform($('partNumber').valueAsNumber-1);
$('applyTransform').onclick=()=>finishPreview(true);
$('cancelTransform').onclick=()=>finishPreview(false);

setDeformAxis(1);

// Project local axes through the same orthographic matrix used by the shader.
const handles=axisNames.map((axis,k)=>{
  const handle=document.createElement('button');
  handle.className='axis'+k;handle.tabIndex=-1;handle.type='button';
  handle.title='Drag to move along '+axis;
  const cap=document.createElement('span');cap.textContent=axis;handle.append(cap);
  handle.onpointerdown=e=>{
    if(drag||e.button!==0)return;
    e.preventDefault();handle.setPointerCapture(e.pointerId);
    drag={handle,id:e.pointerId,x:e.clientX,y:e.clientY,start:Number(moves[k].value)};
  };
  handle.onpointermove=e=>{
    if(drag?.handle!==handle||drag.id!==e.pointerId)return;
    const [dx,dy]=axisOnScreen(k);
    const distance=((e.clientX-drag.x)*dx+(e.clientY-drag.y)*dy)/(dx*dx+dy*dy);
    moves[k].value=drag.start+distance/scale;moves[k].oninput();
  };
  handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=e=>{
    if(drag?.handle!==handle||drag.id!==e.pointerId)return;
    if(e.type==='pointercancel'){moves[k].value=drag.start;updateTransform()}
    drag=null;
  };
  $('axes').append(handle);return handle;
});
// How far one unit along a model axis runs on screen from the pivot, before
// zoom. Through a lens an axis also leans toward or away from the middle.
function axisOnScreen(k){
  const [across,up,shrink]=seen(...preview.pivot),deep=lens*rotation[3*k+2];
  return [(rotation[3*k]+deep*across)/shrink,-(rotation[3*k+1]+deep*up)/shrink];
}
function positionAxes(){
  const [across,up]=seen(...preview.pivot);
  $('axes').style.left=canvas.clientWidth/2+panX+scale*across+'px';
  $('axes').style.top=canvas.clientHeight/2+panY-scale*up+'px';
  handles.forEach((handle,k)=>{
    const [dx,dy]=axisOnScreen(k),length=Math.hypot(dx,dy);
    handle.hidden=length<.18;
    handle.style.width=50+length*58+'px';
    handle.style.transform=`rotate(${Math.atan2(dy,dx)}rad)`;
    handle.firstChild.style.transform=`rotate(${-Math.atan2(dy,dx)}rad)`;
  });
}
