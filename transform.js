'use strict';
// Keep a fixed pivot and source while previewing, so moving a slider back to
// its starting value does not accumulate rounding errors across the sculpt.
function selectionCenter({positions,weights}){
  const center=[0,0,0];let total=0;
  for(let i=0;i<weights.length;i++){
    const influence=1-weights[i];
    total+=influence;
    for(let k=0;k<3;k++) center[k]+=positions[3*i+k]*influence;
  }
  return total?center.map(x=>x/total):null;
}
function transformPoints(source,out,origin,move,angles,factors){
  const {positions,weights}=source;
  const radians=angles.map(a=>a*Math.PI/180);
  const trig=w=>radians.flatMap(a=>[Math.cos(a*w),Math.sin(a*w)]);
  const full=trig(1);
  for(let v=0;v<weights.length;v++){
    const i=3*v,w=1-weights[v];
    if(!w)continue;
    // Interpolate the rotation itself, rather than collapsing partially masked
    // points toward the axis when the requested angle approaches 180 degrees.
    const [cx,sx,cy,sy,cz,sz]=w===1?full:trig(w);
    const x=(positions[i]-origin[0])*(1+(factors[0]-1)*w);
    const y=(positions[i+1]-origin[1])*(1+(factors[1]-1)*w);
    const z=(positions[i+2]-origin[2])*(1+(factors[2]-1)*w);
    const y1=y*cx-z*sx,z1=y*sx+z*cx;
    const x2=x*cy+z1*sy,z2=z1*cy-x*sy;
    out[i]=x2*cz-y1*sz+origin[0]+move[0]*w;
    out[i+1]=x2*sz+y1*cz+origin[1]+move[1]*w;
    out[i+2]=z2+origin[2]+move[2]*w;
  }
}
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
const linkedScale=()=>$('linkScale').getAttribute('aria-pressed')==='true';
function updateTransform(){
  if(!preview?.transform)return;
  for(const input of transformSliders){
    input.nextElementSibling.value=input.value+input.dataset.unit;
    input.style.setProperty('--progress',100*(input.value-input.min)/(input.max-input.min)+'%');
  }
  const origin=$('pivot').value==='selection'?preview.center:[0,0,0];
  const move=moves.map(input=>Number(input.value));
  preview.pivot=origin.map((x,i)=>x+move[i]);
  if(transformSliders.every(input=>input.value===input.defaultValue)) mesh.positions.set(preview.original.positions);
  else transformPoints(preview.original,mesh.positions,origin,move,turns.map(i=>Number(i.value)),sizes.map(i=>i.value/100));
  refresh();
}
$('linkScale').onclick=()=>{
  const link=!linkedScale();
  $('linkScale').setAttribute('aria-pressed',link);$('linkScale').textContent=link?'Linked':'Independent';
  if(link){for(const input of sizes)input.value=sizes[0].value;updateTransform()}
};
$('pivot').onchange=updateTransform;
$('resetTransform').onclick=()=>{
  for(const input of transformSliders)input.value=input.defaultValue;
  updateTransform();
};
$('transform').onclick=()=>{
  if(preview||drag)return;
  const center=selectionCenter(mesh);
  if(!center){notify('Clear part of the mask before transforming.',true);return}
  if(document.body.classList.contains('focus'))$('focusMode').click();
  preview={transform:true,kind:'Transform',original:mesh,center,yaw,pitch,panX,panY,zoom,wire};
  builderVisible(true);$('transformPanel').scrollTop=0;
  install(snapshot(preview.original));$('resetTransform').click();
};
$('applyTransform').onclick=()=>finishPreview(true);
$('cancelTransform').onclick=()=>finishPreview(false);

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
    const dx=rotation[3*k],dy=-rotation[3*k+1];
    const distance=((e.clientX-drag.x)*dx+(e.clientY-drag.y)*dy)/(dx*dx+dy*dy);
    moves[k].value=drag.start+distance/scale;updateTransform();
  };
  handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=e=>{
    if(drag?.handle!==handle||drag.id!==e.pointerId)return;
    if(e.type==='pointercancel'){moves[k].value=drag.start;updateTransform()}
    drag=null;
  };
  $('axes').append(handle);return handle;
});
function positionAxes(){
  const [x,y,z]=preview.pivot;
  const project=i=>scale*(x*rotation[i]+y*rotation[i+3]+z*rotation[i+6]);
  $('axes').style.left=canvas.clientWidth/2+panX+project(0)+'px';
  $('axes').style.top=canvas.clientHeight/2+panY-project(1)+'px';
  handles.forEach((handle,k)=>{
    const dx=rotation[3*k],dy=-rotation[3*k+1],length=Math.hypot(dx,dy);
    handle.hidden=length<.18;
    handle.style.width=50+length*58+'px';
    handle.style.transform=`rotate(${Math.atan2(dy,dx)}rad)`;
    handle.firstChild.style.transform=`rotate(${-Math.atan2(dy,dx)}rad)`;
  });
}
