'use strict';
const $=id=>document.getElementById(id), canvas=document.querySelector('canvas');
const gl=canvas.getContext('webgl2',{antialias:true});
if(!gl) { $('status').textContent='WebGL 2 unavailable. Enable graphics acceleration.'; throw Error('WebGL 2 required') }
const program=gl.createProgram();
function shader(type,source){
  const s=gl.createShader(type);
  gl.shaderSource(s,'#version 300 es\n'+source);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s);
}
shader(gl.VERTEX_SHADER,`
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float mask;
layout(location=3) in vec4 paint;
out vec4 pigment;
uniform mat3 rotation;
uniform vec4 viewport;
out vec3 N;
out float masked;
uniform bool showMask;
void main(){
  vec3 p=rotation*position;
  gl_Position=vec4(p.xy*viewport.xy+viewport.zw,-p.z/100.0,1.0);
  N=rotation*normal;
  masked=showMask?mask:0.;
  pigment=paint;
}`);
shader(gl.FRAGMENT_SHADER,`
precision highp float;
in vec3 N;
in float masked;
in vec4 pigment;
uniform bool showPaint;
uniform vec3 clay;
uniform vec3 light;
uniform vec2 finish;
out vec4 color;
void main(){
  vec3 n=normalize(N);
  float diffuse=max(0.,dot(n,light)*.78+.22);
  float spec=pow(max(0.,dot(n,normalize(light+vec3(0,0,1)))),24.);
  float rim=pow(1.-clamp(n.z,0.,1.),3.);
  vec3 base=showPaint?pigment.rgb+clay*(1.-pigment.a):clay;
  vec3 lit=base*(finish.x+.76*diffuse)+vec3(finish.y*spec)+vec3(.24,.28,.33)*rim;
  color=vec4(lit*(1.-.73*masked),1.);
}`);
gl.linkProgram(program);
if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);
const uniform=name=>gl.getUniformLocation(program,name);
const buffers=[3,3,1,4].map((size,i)=>{
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);
  gl.enableVertexAttribArray(i);
  gl.vertexAttribPointer(i,size,i===3?gl.UNSIGNED_BYTE:gl.FLOAT,i===3,0,0);return b;
});
const triangles=gl.createBuffer(),edges=gl.createBuffer();
let wire=false,edgeSource=null,solo=null;
function drawWire(faces){
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,edges);
  if(edgeSource!==faces){
    const indices=new Uint32Array(faces.length*2);
    for(let i=0;i<faces.length;i++){
      indices[2*i]=faces[i];
      indices[2*i+1]=faces[i%3===2?i-2:i+1];
    }
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    edgeSource=faces;
  }
  gl.uniform1i(uniform('showPaint'),0);
  gl.uniform3f(uniform('clay'),.1,.09,.08);
  gl.drawElements(gl.LINES,faces.length*2,gl.UNSIGNED_INT,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles);
}
gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles);
let mesh,n,view,rotation,scale,panX,panY,yaw=0,pitch=0,zoom=1;
// Bits follow the vertex attribute buffer order: position, normal, mask, RGBA.
const GEOMETRY=3,MASK=4,PAINT=8;
// Full-channel dirtiness always overrides pending freehand spans.
const pendingAttributes=[];
let brush='Standard',drag=null,queued=false,dirty=0,pendingRanges=null,partLock=false,frontOnly=false;
let mirrors=1,radial=false,radialAxis=2,symmetry=symmetryGroup(1);
let maskShape='Brush',subtractMask=false,maskVisible=true;
let stampTarget='Relief';
const regionActive=()=>brush==='Mask'&&maskShape!=='Brush'&&!preview;
const past=[],future=[],pins=[];
let currentEdit='Starting sphere';
let light,finish,snapshotName=null;
function renderModel(matrix,viewport,overlays){
  gl.viewport(0,0,canvas.width,canvas.height);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  if(dirty||pendingAttributes.length){
    [mesh.p,n,preview?.highlight??mesh.mask,mesh.paint.subarray(0,mesh.mask.length*4)].forEach((data,i)=>{
      const full=dirty&(1<<i),local=pendingAttributes[i];
      if(!full&&!local)return;
      const spans=i<2?pendingRanges:full?null:local.ranges();
      gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);
      if(spans){
        const width=i===3?4:1;
        for(const {start,length} of spans)gl.bufferSubData(gl.ARRAY_BUFFER,start*4,data,start*width,length*width);
      }else gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
    });dirty=0;pendingRanges=null;pendingAttributes.length=0;
  }
  gl.uniform4fv(uniform('viewport'),viewport);
  gl.uniformMatrix3fv(uniform('rotation'),false,matrix);
  gl.uniform1i(uniform('showMask'),overlays&&(maskVisible||!!preview?.highlight));
  gl.uniform1i(uniform('showPaint'),1);
  gl.uniform3fv(uniform('clay'),clay);
  gl.uniform3fv(uniform('light'),light);
  gl.uniform2fv(uniform('finish'),finish);
  if(overlays&&wire){gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1)}
  const faces=solo?.faces||mesh.faces;
  gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_INT,0);
  if(overlays&&wire){gl.disable(gl.POLYGON_OFFSET_FILL);drawWire(faces)}
}
function draw(){
  if(queued) return;
  queued=true;
  requestAnimationFrame(()=>{
    queued=false;
    if(preview?.transform) positionAxes();
    const w=canvas.clientWidth,h=canvas.clientHeight;
    renderModel(rotation,[2*scale/w,2*scale/h,2*panX/w,-2*panY/h],true);
    if(!drag&&!preview)window.recovery?.capture();
    // Read the drawing buffer before WebGL discards it after compositing.
    if(snapshotName){
      const name=snapshotName;snapshotName=null;
      canvas.toBlob(blob=>{
        if(!blob){notify('Could not capture this view.',true);return}
        download(name,blob);notify('Download requested · '+name);
      },'image/png');
    }
  });
}
const views={front:[0,0],side:[-Math.PI/2,0],topView:[0,Math.PI/2],backView:[Math.PI,0],
  leftView:[Math.PI/2,0],bottomView:[0,-Math.PI/2],isoView:[-Math.PI/4,Math.asin(1/Math.sqrt(3))]};
$('cameraMenu').onbeforetoggle=e=>{
  if(e.newState!=='open')return;
  const rect=$('moreViews').getBoundingClientRect();
  $('cameraMenu').style.left=Math.max(4,rect.right-164)+'px';
  $('cameraMenu').style.top=Math.min(rect.bottom+8,innerHeight-178)+'px';
};
for(const [id,angles] of Object.entries(views)){
  $(id).onclick=()=>{[yaw,pitch]=angles;camera();$('cameraMenu').hidePopover()};
}
function viewMatrix(yaw,pitch){
  const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),d=Math.sin(pitch);
  return [a,b*d,-b*c,0,c,d,b,-a*d,a*c];
}
function camera(){
  for(const [id,[y,p]] of Object.entries(views)) $(id).classList.toggle('selected',yaw===y&&pitch===p);
  const next=viewMatrix(yaw,pitch);
  if(solo?.pivot){
    // Keep the part's rest-space pivot stationary during orbit, including
    // when the user has deliberately panned it away from the center.
    const [x,y,z]=solo.pivot;
    const delta=i=>(rotation[i]-next[i])*x+(rotation[i+3]-next[i+3])*y+(rotation[i+6]-next[i+6])*z;
    panX+=scale*delta(0);panY-=scale*delta(1);
  }
  rotation=next;
  scale=Math.min(canvas.clientWidth,canvas.clientHeight)*.36*zoom;
  draw();
}
function frame(){
  panX=panY=0;yaw=pitch=0;
  let extent=.01;
  for(const x of mesh.p) extent=Math.max(extent,Math.abs(x));
  zoom=1/extent;camera();
}
function resize(){
  // Pan is measured in CSS pixels. Preserve its model-space equivalent.
  const ratio=Math.min(canvas.clientWidth,canvas.clientHeight)*.36*zoom/scale;
  if(Number.isFinite(ratio)&&ratio>0&&!preview){
    panX*=ratio;panY*=ratio;
    if(solo){solo.camera.panX*=ratio;solo.camera.panY*=ratio}
  }
  canvas.width=canvas.clientWidth*devicePixelRatio;canvas.height=canvas.clientHeight*devicePixelRatio;
  $('resolution').value=`${canvas.width} × ${canvas.height} px`;
  camera();
}
function refresh(keepProjection=false,patch=null){
  if(!keepProjection)view.matrix=null;
  normals(mesh,n,patch);queueGeometry(patch?.ranges??null);
}
function queueGeometry(ranges){
  // Never narrow an already queued full upload or lose a previous drag's edits.
  pendingRanges=(dirty&GEOMETRY)&&pendingRanges!==ranges?null:ranges;
  dirty|=GEOMETRY;draw();
}
function refreshStroke(){
  if(drag.edits)queueGeometry(drag.edits.flush(n,pendingRanges));
  else refresh(true,drag.partPatch);
}
function controls(){
  $('undo').disabled=!past.length;$('redo').disabled=!future.length;
  $('undo').title=past.length?`Undo ${currentEdit} · Ctrl+Z`:'Undo · Ctrl+Z';
  $('redo').title=future.length?`Redo ${future.at(-1).edit} · Ctrl+Y`:'Redo · Ctrl+Y';
  if(!preview&&$('inspector').classList.contains('review')) renderSteps();
  $('level').value=`${mesh.level+1} / ${mesh.levels.length}`;
  if(preview) Array.from($('startLevel').children).forEach((button,i)=>button.setAttribute('aria-pressed',i===mesh.level));
  $('lower').disabled=mesh.level===0;
  $('higher').disabled=mesh.level===mesh.levels.length-1;
  const {points:room,triangles:trianglesLeft,levels}=remainingCapacity(mesh);
  const reason=!$('higher').disabled?'Switch to the highest level.':!levels?'Four levels in use.':
    !room?'Point limit. Export a part to work separately.':trianglesLeft<3?'Triangle limit. Export a part to work separately.':
    mesh.faces.length>trianglesLeft?'Triangle limit. Try Refine part.':!splitFitsPoints(mesh)?'Point limit. Try Refine part.':'';
  $('divide').disabled=!!reason;
  const next=reason||`After split: ${(4*mesh.faces.length/3).toLocaleString()} triangles.`;
  const budget=`Room: ${room.toLocaleString()} points · ${trianglesLeft.toLocaleString()} triangles. ${next}`;
  if($('capacity').textContent!==budget)$('capacity').textContent=budget;
  const count=symmetry.matrices.length;
  const symLabel=radial?`${count}× radial ${'XYZ'[radialAxis]}`:Array.from('XYZ').filter((_,k)=>mirrors&(1<<k)).join('')+' mirror';
  $('copyCount').value=count>1?`${count} strokes`:'Off';
  $('radialSettings').hidden=!radial;
  $('copiesValue').value=$('copies').value;
  $('noSym').setAttribute('aria-pressed',count===1);
  $('mirrorMode').setAttribute('aria-pressed',!!mirrors&&!radial);
  $('radialMode').setAttribute('aria-pressed',radial);
  Array.from($('symAxes').children).forEach((button,k)=>button.setAttribute('aria-pressed',radial?radialAxis===k:!!(mirrors&(1<<k))));
  $('currentBrush').textContent=brush;
  $('reverseStroke').hidden=regionActive()||brush==='Move'||brush==='Smooth'||brush==='Relax';
  $('steady').hidden=brush!=='Standard'&&brush!=='Clay';
  $('relaxHelp').hidden=brush!=='Relax';
  $('pinBorderHelp').hidden=$('pinBorder').hidden=!['Move','Smooth','Relax'].includes(brush);
  $('polishHelp').hidden=brush!=='Polish';
  if(brush==='Polish')$('polishHelp').textContent=reversed({},brush)?'Fill valleys below the local plane. Turn Reverse off to trim peaks.':'Trim peaks above the local plane. Reverse to fill valleys.';
  $('stayOnPart').hidden=$('frontOnly').hidden=regionActive();
  $('surfaceStroke').hidden=regionActive()||brush==='Move'||brush==='Stamp';
  for(const item of $('brushes').children)item.setAttribute('aria-pressed',item.textContent===brush);
  $('stampTools').hidden=brush!=='Stamp';
  $('paintTools').hidden=brush!=='Paint'&&!(brush==='Stamp'&&stampTarget==='Paint');
  if($('paintTools').hidden||preview)$('sampleColor').setAttribute('aria-pressed','false');
  $('maskTools').hidden=brush!=='Mask';
  $('layerOptions').hidden=brush!=='Layer';
  $('moveOptions').hidden=brush!=='Move';
  const island=regionActive()&&maskShape==='Island';
  $('regionOptions').hidden=maskShape==='Brush'||island;
  $('islandOptions').hidden=!island;
  $('symmetryPanel').hidden=island;
  if(island)updatePartControls();
  $('strokeSettings').hidden=brush==='Mask'&&maskShape!=='Brush';
  $('maskVisibility').textContent=maskVisible?'Visible':'Hidden';
  $('maskVisibility').setAttribute('aria-pressed',maskVisible);
  for(const button of $('picker').children) button.setAttribute('aria-pressed',button.textContent===brush);
  $('modelName').textContent=preview?preview.kind:mesh.levels[0].name||'Sculpt';
  $('stats').textContent=(solo?'Solo · ':'')+`${(solo?.vertices.length??mesh.mask.length).toLocaleString()} points  ·  ${((solo?.faces||mesh.faces).length/3).toLocaleString()} triangles`;
  $('stlCount').textContent=(mesh.faces.length/3).toLocaleString()+' triangles';
  let mode=brush+(reversed({},brush)?' · Reverse':'');
  if(brush==='Polish')mode=reversed({},brush)?'Polish · Fill valleys':'Polish · Trim peaks';
  if(regionActive())mode=`${maskShape} · ${subtractMask?'Subtract':'Add'}`;
  if(island)mode='Island · '+$('partAction').selectedOptions[0].textContent;
  if(brush==='Move')mode=(edgeMode?'Edge Move · ':followSurface?'Connected Move · ':'Move · ')+$(moveMode).textContent+(fineMove?' · '+$('precisionGain').value+'% travel':'')+(+$('moveCore').value?` · ${$('moveCore').value}% core`:'');
  if(solo)mode+=' · Solo '+(solo.id+1);
  else if(!regionActive()&&partLock)mode+=' · One part';
  if(!$('pinBorder').hidden&&$('pinBorder').getAttribute('aria-pressed')==='true')mode+=' · Pinned borders';
  if(!regionActive()&&frontOnly)mode+=' · Front';
  if(!$('surfaceStroke').hidden&&$('surfaceStroke').getAttribute('aria-pressed')==='true')mode+=' · Surface';
  if(mesh.levels[0].locks)mode+=' · Locks active';
  if(recording)mode=(recording==='series'?'Recording layer · ':'Recording next sculpt stroke · ')+mode;
  $('status').textContent=preview?'Preview  /  '+preview.kind:mode+(count>1&&!island?'  /  '+symLabel:'')+(maskVisible?'':'  /  Mask hidden');
}
function uploadFaces(){
  // Face lists of different sizes cannot share projected bounds.
  if(view?.length!==mesh.p.length)view=new Float32Array(mesh.p.length);
  else view.matrix=view.bounds=view.clusters=null;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,solo?.faces||mesh.faces,gl.STATIC_DRAW);
  $('exitSolo').hidden=!solo;
}
let recording=false,seriesLayer=null;
function armRecording(mode){
  recording=mode;seriesLayer=null;
  $('recordStroke').setAttribute('aria-pressed',mode==='once');
  $('recordStroke').textContent=mode==='once'?'Cancel recording':'Record next stroke';
  $('recordSeries').setAttribute('aria-pressed',mode==='series');
  $('recordSeries').textContent=mode==='series'?'Stop recording':'Record multiple strokes';
}
for(const [id,mode] of [['recordStroke','once'],['recordSeries','series']])$(id).onclick=()=>{
  if(drag||preview)return;
  armRecording(recording===mode?false:mode);controls();
  if(recording){
    canvas.focus({preventScroll:true});
    notify(mode==='series'?'Geometry strokes share one layer. Escape stops recording.':'Next geometry stroke becomes a layer. Escape cancels.');
  }
};
function install(data){
  if(recording)armRecording(false);
  if(solo&&(preview||data.faces!==solo.source))solo=null;
  mesh=data;n=new Float32Array(mesh.p.length);
  pendingAttributes.length=0;dirty=MASK|PAINT;
  uploadFaces();refresh();controls();
}
// A brush changes only one channel. Transfer that array between history
// stacks, retaining the level and immutable metadata (including sculpt layers).
function brushState(model,channel){
  return {channel,values:model[channel],levels:model.levels,level:model.level};
}
// Move's selection is immutable and unique. Keep a full channel only if
// propagation/recording needs it or a packed XYZ + ID would cost as much.
function strokeBackup(model,channel,ids){
  if(ids&&!recording&&model.level===model.levels.length-1&&ids.length*16<model.positions.byteLength){
    const p=new Float32Array(3*ids.length);
    for(let j=0;j<ids.length;j++)for(let k=0;k<3;k++)p[3*j+k]=model.p[3*ids[j]+k];
    return {packed:true,p};
  }
  return atLevel({...model,[channel]:model[channel].slice()},model.level);
}
function swapPull(positions,ids,values){
  for(let j=0;j<ids.length;j++)for(let k=0;k<3;k++){
    const i=3*ids[j]+k,q=3*j+k,old=positions[i];
    positions[i]=values[q];values[q]=old;
  }
}
function checkpoint(label,before=snapshot(mesh)){
  past.push({...before,edit:currentEdit});
  if(past.length>32) past.shift();
  future.length=0;currentEdit=label;
  window.recovery?.changed();
}
function jumpTo(index){
  if(drag||preview||index===past.length||index<0||index>past.length+future.length)return;
  // Transfer ownership between stacks without cloning meshes or rendering intermediate steps.
  const [from,to]=index<past.length?[past,future]:[future,past];
  const count=Math.abs(index-past.length);
  for(let i=0;i<count;i++){
    const step=from.pop(),{channel}=step;
    if(step.ids){
      swapPull(mesh.positions,step.ids,step.values);
      to.push({...step,level:mesh.level,edit:currentEdit});
      mesh=atLevel(mesh,step.level);
    }else{
      to.push({...(channel?brushState(mesh,channel):mesh),edit:currentEdit});
      mesh=channel?atLevel({...mesh,[channel]:step.values,levels:step.levels},step.level):step;
    }
    currentEdit=step.edit;
  }
  install(mesh);window.recovery?.changed();
}
function replace(data,label){checkpoint(label);install(data);frame()}
$('undo').onclick=()=>jumpTo(past.length-1);
$('redo').onclick=()=>jumpTo(past.length+1);
$('scrub').oninput=e=>jumpTo(Number(e.target.value));
function renderLayers(){
  const layers=mesh.levels[0].layers||[];
  $('flattenLayers').hidden=!layers.length;
  $('recordStroke').disabled=recording==='series'||(!recording&&layers.length>=8);
  $('recordSeries').disabled=recording==='once'||(!recording&&layers.length>=8);
  const list=$('sculptLayers');
  list.replaceChildren(...layers.flatMap(({name,amount,restoreAmount,delta},index)=>{
    const button=document.createElement('button'),toggle=document.createElement('button');
    const hidden=restoreAmount!==undefined,percent=Number(((restoreAmount??amount)*100).toFixed(6));
    button.disabled=hidden;button.textContent=`${name} · ${percent}%`;
    button.setAttribute('aria-label',`${hidden?'Hidden':'Adjust'} ${name}, ${percent}%, ${delta.length/4} layer points`);
    button.onclick=()=>mixPin(name,null,button,index);
    toggle.className='layerVisibility';toggle.textContent=hidden?'Show':'Hide';
    toggle.setAttribute('aria-label',`${toggle.textContent} layer ${name}`);
    toggle.onclick=()=>{
      if(drag||preview)return;
      const before=snapshot(mesh);
      let ids;
      try{ids=setLayerVisible(mesh,index,hidden)}catch(error){notify(error.message,true);return}
      armRecording(false);checkpoint(`${toggle.textContent} · ${name}`,before);
      refresh(false,normalPatch(mesh,ids.filter(v=>v<mesh.mask.length)));controls();
      list.children[2*index+1].focus({preventScroll:true});notify(`${name} · ${hidden?'Shown':'Hidden'}`);
    };
    return [button,toggle];
  }));
}
$('flattenLayers').onclick=()=>{
  if(drag||preview||!mesh.levels[0].layers)return;
  armRecording(false);checkpoint('Flatten sculpt layers');storeLayers(mesh,undefined);controls();$('pinName').focus();
};
function renderSteps(){
  renderLayers();
  const labels=[...past.map(s=>s.edit),currentEdit,...future.map(s=>s.edit).reverse()];
  const slider=$('scrub'),steps=$('steps');
  slider.max=labels.length-1;slider.value=past.length;slider.disabled=labels.length===1;
  slider.style.setProperty('--progress',100*past.length/(labels.length-1||1)+'%');
  slider.setAttribute('aria-valuetext',currentEdit);
  $('stepCount').value=`${past.length+1} / ${labels.length}`;
  const buttons=labels.map((label,i)=>{
    const button=document.createElement('button');
    const number=document.createElement('small'),title=document.createElement('span');
    number.textContent=String(i+1).padStart(2,'0');title.textContent=label;
    button.append(number,title);button.title=label;button.onclick=()=>jumpTo(i);
    if(i===past.length) button.setAttribute('aria-current','step');
    if(i>past.length) button.className='later';
    return button;
  });
  const current=buttons[past.length];
  steps.replaceChildren(...buttons.reverse());
  const delta=current.getBoundingClientRect().top-steps.getBoundingClientRect().top;
  if(delta<0||delta+current.offsetHeight>steps.clientHeight) steps.scrollTop+=delta;
}
function renderPins(){
  $('pinCount').value=`${pins.length} / 5`;
  $('pinMesh').disabled=$('pinName').disabled=pins.length>=5;
  $('pins').replaceChildren(...pins.map(({name,data},i)=>{
    const row=document.createElement('div'),load=document.createElement('button'),remove=document.createElement('button');
    load.textContent=name;load.title='Restore '+name;
    load.onclick=()=>{
      const sameModel=mesh.levels[0]===data.levels[0];
      checkpoint('Restore · '+name);install(snapshot(data));
      if(!sameModel) frame();
    };
    remove.textContent='×';remove.title='Unpin '+name;remove.setAttribute('aria-label',remove.title);
    remove.onclick=()=>{pins.splice(i,1);renderPins()};
    const mix=document.createElement('button');mix.className='mixPin';mix.textContent='Mix';
    mix.setAttribute('aria-label','Mix shape from '+name);mix.onclick=()=>mixPin(name,data,mix);
    row.append(load,mix,remove);return row;
  }));
}
function mixPin(name,target,opener,index=null){
  if(preview||drag||loading)return;
  let mix;
  const editing=index!==null;
  try{mix=editing?layerMixer(mesh,index):shapeMixer(mesh,target)}catch(error){notify(error.message,true);return}
  if(!mix.count){notify('No unprotected shape differences.');return}
  armRecording(false);leaveSolo();
  const dialog=$('mixDialog'),slider=$('mixAmount'),original=mesh;
  const active=mix.ids.filter(v=>v<mesh.mask.length),patch=normalPatch(mesh,active);
  preview={kind:'Shape mix',original};mesh=snapshot(original);
  $('mixTitle').textContent=editing?'Sculpt layer':'Mix pinned shape';
  $('mixLabel').textContent=editing?'Layer strength':'Pinned share';
  $('keepLayer').hidden=editing;$('bakeLayer').hidden=!editing;
  $('mixHelp').textContent=editing?'0% removes this offset. 100% applies it fully. Masks were captured when the layer was made.':'0% keeps this shape. 100% uses the pin where masks and locks allow. Keep as layer saves an adjustable offset.';
  $('applyMix').textContent=editing?'Apply':'Apply mix';
  const label=$('layerName'),resume=$('resumeLayer');
  resume.hidden=!editing||mix.amount!==1;
  $('layerNaming').hidden=!editing;label.value=name;label.removeAttribute('aria-invalid');
  $('mixName').hidden=editing;$('mixName').textContent=name;slider.value=editing?Math.round(mix.amount*100):50;
  let amount=editing?mix.amount:.5,count=0;
  function checkLabel(){
    let changed=false;
    resume.disabled=amount!==1||label.value!==name;
    if(editing){
      try{changed=layerLabel(label.value)!==name;label.removeAttribute('aria-invalid')}
      catch(error){label.setAttribute('aria-invalid','true');$('mixCount').textContent=error.message;$('applyMix').disabled=true;return}
    }
    $('mixCount').textContent=count.toLocaleString()+' points changed across all levels';
    $('applyMix').disabled=$('bakeLayer').disabled||(!count&&!changed);
  }
  label.oninput=checkLabel;
  slider.oninput=()=>{
    amount=Number(slider.value)/100;
    try{count=mix.apply(mesh,amount)}catch(error){
      mix.apply(mesh,mix.amount);refresh(false,patch);$('mixCount').textContent=error.message;$('bakeLayer').disabled=$('applyMix').disabled=true;return;
    }
    $('mixValue').value=slider.value+'%';slider.style.setProperty('--progress',slider.value+'%');
    slider.setAttribute('aria-valuetext',slider.value+(editing?'% layer strength':'% pinned shape'));
    $('bakeLayer').disabled=false;checkLabel();refresh(false,patch);
  };
  function finish(apply,keep=false,bake=false){
    if(keep){
      try{keepLayer(mesh,mix,name,amount)}catch(error){$('mixCount').textContent=error.message;return}
    }else if(bake)bakeLayer(mesh,index);
    else if(editing&&apply){name=layerLabel(label.value);mix.save(mesh,amount,name)}
    dialog.close();preview=null;
    if(apply)checkpoint((bake?'Bake layer · ':keep?'Keep layer · ':editing?'Layer strength · ':'Mix · ')+name,original);else{mesh=original;refresh(false,patch)}
    resume.onclick=label.oninput=slider.oninput=dialog.oncancel=$('cancelMix').onclick=$('applyMix').onclick=$('keepLayer').onclick=$('bakeLayer').onclick=null;
    controls();(editing?$('sculptLayers').children[2*index]||$('sculptLayers').lastElementChild||$('pinName'):opener).focus({preventScroll:true});
  }
  resume.onclick=()=>{
    finish(false);armRecording('series');seriesLayer=mesh.levels[0].layers[index];
    controls();canvas.focus({preventScroll:true});notify(`Recording into ${name} · Escape stops`);
  };
  dialog.oncancel=e=>{e.preventDefault();finish(false)};
  $('keepLayer').onclick=()=>finish(true,true);
  $('bakeLayer').onclick=()=>finish(true,false,true);
  $('cancelMix').onclick=()=>finish(false);$('applyMix').onclick=()=>finish(true);
  controls();
  if(editing){
    const percent=Number((amount*100).toFixed(6))+'%';
    $('mixValue').value=percent;slider.style.setProperty('--progress',percent);
    slider.setAttribute('aria-valuetext',percent+' layer strength');$('bakeLayer').disabled=false;checkLabel();
  }else slider.oninput();
  dialog.showModal();slider.focus();
}
$('pinForm').onsubmit=e=>{
  e.preventDefault();if(preview||drag||pins.length>=5)return;
  const name=$('pinName').value.trim()||currentEdit;
  pins.unshift({name,data:snapshot(mesh)});
  $('pinName').value='';$('pinName').blur();renderPins();
};
let preview=null;
const dimensions=Array.from($('dimensions').querySelectorAll('input'));
function builderVisible(on){
  const transforming=!!preview?.transform;
  $('builder').hidden=!on||transforming;$('inspector').hidden=on;
  $('transformPanel').hidden=$('axes').hidden=!transforming;
  $('transform').hidden=on;
  document.body.classList.toggle('building',on);
  for(const node of [document.querySelector('header'),$('brushes'),$('quick'),$('focusMode')]) node.inert=on;
  $('ring').hidden=true;
}
function previewScale(){
  const factors=dimensions.map(input=>{
    input.previousElementSibling.querySelector('output').value=input.value+'%';
    input.style.setProperty('--progress',(input.value-25)/1.75+'%');
    return input.value/100;
  });
  for(let i=0;i<mesh.positions.length;i++) mesh.positions[i]=preview.base.positions[i]*factors[i%3];
  refresh();
}
function chooseShape(button){
  for(const item of $('shapes').children) item.setAttribute('aria-pressed',item===button);
  preview.kind=button.textContent;
  preview.base=primitive(preview.kind);
  install(snapshot(preview.base));previewScale();
  panX=panY=0;yaw=-.52;pitch=.32;zoom=.86;camera();
}
$('newMesh').onclick=()=>{
  if(preview||drag)return;
  leaveSolo();
  preview={original:mesh,yaw,pitch,zoom,panX,panY,wire};
  builderVisible(true);
  for(const input of dimensions) input.value=100;
  chooseShape($('shapes').firstElementChild);
  $('shapes').firstElementChild.focus();
};
for(const button of $('shapes').children) button.onclick=()=>chooseShape(button);
$('dimensions').oninput=previewScale;
$('resetScale').onclick=()=>{for(const input of dimensions) input.value=100;previewScale()};
Array.from($('startLevel').children).forEach((button,level)=>{
  button.onclick=()=>install(atLevel(mesh,level));
});
function finishPreview(create){
  if(!preview||drag)return;
  const result=mesh,saved=preview;
  preview=null;builderVisible(false);
  mesh=saved.original;
  if(create&&saved.transform){
    if(result.positions.some(v=>!Number.isFinite(v)||Math.abs(v)>=10000)){
      install(mesh);notify('Transform exceeds the project coordinate limit.',true);return;
    }
    if(result.positions.some((v,i)=>v!==mesh.positions[i])){
      const action=saved.deformed?'Deform':'Transform';
      checkpoint(saved.scope?`${action} part ${saved.part+1}`:action,saved.original);
    }
    install(result);
  }
  else if(create){result.levels[0].name=saved.kind;checkpoint('New · '+saved.kind);install(result)}
  else {
    ({yaw,pitch,zoom,panX,panY,wire}=saved);
    $('wire').setAttribute('aria-pressed',wire);
    install(mesh);camera();
  }
  if(saved.scope)$('transformPart').focus();
}
function openExample(make){
  if(!preview||preview.transform||drag)return;
  const scene=make(),name=scene.levels[0].name;
  checkpoint('Example · '+name,preview.original);
  preview=null;builderVisible(false);install(scene);frame();
  if(scene.levels[0].rig){setPartLock(true);$('noSym').click()}
  $('brushes').firstElementChild.click();canvas.focus({preventScroll:true});
  notify(name+' · '+(scene.levels[0].rig?'Choose Animate to pose the figure.':'Undo to return to your sculpt.'));
}
$('atelierExample').onclick=()=>openExample(()=>inkDancer(true,false,true));
$('bowExample').onclick=()=>openExample(atelierBow);
$('turnExample').onclick=()=>openExample(atelierTurn);
$('filigreeExample').onclick=()=>openExample(()=>atelierTurn(true));
$('denseBowExample').onclick=()=>openExample(()=>refinePart(refinePart(atelierBow(),86),86));
$('figureExample').onclick=()=>openExample(inkDancer);
$('expressionExample').onclick=()=>openExample(()=>inkDancer(true));
$('kingfisherExample').onclick=()=>openExample(()=>inkDancer(true,true));
$('createMesh').onclick=()=>finishPreview(true);
$('cancelMesh').onclick=()=>finishPreview(false);
$('frame').onclick=()=>solo?$('framePart').click():frame();
$('wire').onclick=()=>{wire=!wire;$('wire').setAttribute('aria-pressed',wire);draw()};
const palette={Terracotta:[.85,.49,.35],Porcelain:[.8,.8,.79],Slate:[.42,.55,.66],Bronze:[.65,.49,.33],Graphite:[.35,.38,.43]};
let clay=palette.Terracotta;
for(const [name,color] of Object.entries(palette)){
  const button=document.createElement('button');button.title=name;button.setAttribute('aria-label',name);
  button.style.setProperty('--clay',`rgb(${color.map(x=>Math.round(x*255)).join(',')})`);
  button.onclick=()=>{
    for(const item of $('materials').children) item.setAttribute('aria-pressed',item===button);
    clay=color;$('materialName').textContent=name;draw();
  };
  $('materials').append(button);
}
$('about').onclick=()=>$('author').showModal();
for(const mode of $('modes').children){
  mode.onclick=()=>{
    $('inspector').classList.toggle('studio',mode.id==='studioMode');
    $('inspector').classList.toggle('review',mode.id==='historyMode');
    for(const button of $('modes').children) button.setAttribute('aria-pressed',button===mode);
    $('inspector').scrollTop=0;
    if(mode.id==='historyMode') renderSteps();
  };
}
const presets=[[33,57,34,13],[-90,78,24,19],[0,74,29,8],[58,85,9,32]];
const lamps=Array.from($('lighting').querySelectorAll('input'));
function updateLighting(){
  const values=lamps.map((input,i)=>{
    const v=Number(input.value);
    input.previousElementSibling.querySelector('output').value=v+(i<2?'°':'%');
    input.style.setProperty('--progress',100*(v-input.min)/(input.max-input.min)+'%');
    return v;
  });
  const [a,t]=values.map(v=>v*Math.PI/180);
  light=[-Math.sin(a)*Math.sin(t),Math.cos(a)*Math.sin(t),Math.cos(t)];
  finish=[values[2]/100,values[3]/100];
  Array.from($('presets').children).forEach((button,i)=>{
    button.setAttribute('aria-pressed',presets[i].every((v,j)=>v===values[j]));
  });
  draw();
}
Array.from($('presets').children).forEach((button,i)=>{
  button.onclick=()=>{lamps.forEach((input,j)=>input.value=presets[i][j]);updateLighting()};
});
$('lighting').oninput=updateLighting;
$('savePNG').onclick=()=>{snapshotName=(mesh.levels[0].name||'Sculpt')+'.png';draw()};
function updateSymmetry(){
  symmetry=symmetryGroup(mirrors,radialAxis,radial?Number($('copies').value):1);
  $('echoes').replaceChildren(...symmetry.matrices.slice(1).map(()=>document.createElement('i')));
  $('echoes').hidden=true;
  controls();sliders();
}
$('noSym').onclick=()=>{radial=false;mirrors=0;updateSymmetry()};
$('mirrorMode').onclick=()=>{radial=false;mirrors=mirrors||1;updateSymmetry()};
$('radialMode').onclick=()=>{radial=true;updateSymmetry()};
$('copies').oninput=updateSymmetry;
Array.from($('symAxes').children).forEach((button,k)=>{
  button.onclick=()=>{
    if(radial)radialAxis=k;
    else mirrors^=1<<k;
    updateSymmetry();
  };
});
for(const action of ['clear','invert','grow','shrink','blur','sharp']){
  $(action+'Mask').onclick=()=>{
    if(action!=='invert'&&!(solo?solo.all.some(v=>mesh.weights[v]):mesh.weights.some(Boolean)))return;
    checkpoint($(action+'Mask').textContent+' mask');filterMask(mesh,action,solo?.all);controls();dirty|=MASK;draw();
  };
}
function changeLevel(step){
  install(atLevel(mesh,mesh.level+step));
  window.recovery?.changed();
}
$('lower').onclick=()=>changeLevel(-1);
$('higher').onclick=()=>changeLevel(1);
$('divide').onclick=()=>{
  let next;
  try{next=subdivide(mesh)}catch(error){notify(error.message,true);return}
  checkpoint('Subdivide · Level '+(next.level+1));install(next);
};
// Keep a second pointer from changing the active cage mid-stroke.
document.addEventListener('click',e=>{if(drag&&e.target.closest('button')) e.stopPropagation()},true);
let moveMode='moveFree',fineMove=false,followSurface=false,edgeMode=false;
$('edgeDistance').onclick=()=>{
  edgeMode=!edgeMode;
  $('edgeDistance').setAttribute('aria-pressed',edgeMode);
  controls();notify(edgeMode?'Move measures distance along mesh edges.':'Move measures straight-line distance.');
};
$('connectedMove').onclick=()=>{
  followSurface=!followSurface;
  $('connectedMove').setAttribute('aria-pressed',followSurface);
  $('edgeDistance').disabled=!followSurface;
  if(!followSurface){edgeMode=false;$('edgeDistance').setAttribute('aria-pressed',false)}
  controls();notify(followSurface?'Move follows connected points inside the brush.':'Move reaches all eligible points in range.');
};
function moveGain(){return fineMove?Number($('precisionGain').value)/100:1}
function toggleMovePrecision(){
  fineMove=!fineMove;
  $('movePrecision').setAttribute('aria-pressed',fineMove);
  if(drag?.id===-1&&drag.tool==='Move'){
    drag.gain=moveGain();drag.power=null;
    canvas.onpointermove(keyPointer({},'pointermove'));
  }
  controls();notify(fineMove?'Move precision · '+$('precisionGain').value+'% travel':'Move precision off · full speed');
}
$('movePrecision').onclick=toggleMovePrecision;
function selectMoveMode(button){
  $(moveMode).setAttribute('aria-pressed',false);
  moveMode=button.id;button.setAttribute('aria-pressed',true);
  $('moveHelp').textContent=moveMode==='moveNormal'?'Up pulls along the starting surface normal. Down pushes inward.':moveMode==='moveDepth'?'Up pulls toward you. Down pushes away. Sideways motion is ignored.':moveMode==='moveFree'?'Drag in any direction.':`${button.textContent} only in the current view. Select Free to unlock.`;
  if(drag?.id===-1&&drag.tool==='Move'){
    drag.mode=moveMode;drag.normal=moveMode==='moveNormal'?drag.contactNormal:null;
    drag.power=null;canvas.onpointermove(keyPointer({},'pointermove'));
  }
  controls();
}
for(const button of $('moveModes').children)button.onclick=()=>selectMoveMode(button);
const brushIcons={
  Standard:'M4 20l5-1L21 7l-4-4L5 15z M5 15l4 4 M14 6l4 4',
  Move:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',
  Clay:'M2 9l10-5 10 5-10 5z M2 13l10 5 10-5 M2 17l10 5 10-5',
  Layer:'M2 17h4V9h12v8h4 M2 21h20 M6 5h12 M12 2v6',
  Crease:'M2 6h5l5 14 5-14h5 M12 3v8',
  Smooth:'M2 8q5-5 10 0t10 0 M2 13q5-5 10 0t10 0 M2 18q5-5 10 0t10 0',
  Relax:'M2 17Q12 6 22 17M3 8h18M7 4 3 8l4 4m10-8 4 4-4 4',
  Mask:'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M12 3v18 M5 7h7M3 11h9M4 15h8M7 19h5',
  Pinch:'M2 12h7l-4-4m4 4-4 4M22 12h-7l4-4m-4 4 4 4M12 4v16',
  Flatten:'M3 18h18M5 14h14M12 3v8m-4-4 4 4 4-4',
  Polish:'M2 19l5-6h10l5 6M2 10h20M9 7l3-4 3 4',
  Stamp:'M4 18v-3q0-2 3-2h3V9a4 4 0 1 1 4 0v4h3q3 0 3 2v3zM5 21h14',
  Paint:'M12 2C6 2 2 6 2 12s4 10 10 10c3 0 4-2 2-4s0-4 2-4h2c6 0 5-12-6-12z M7 11h1M10 7h1M15 7h1M18 10h1'
};
for(const [name,path] of Object.entries(brushIcons)){
  const button=document.createElement('button');
  button.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${name}`;
  if(name==='Stamp'){button.id='stampBrush';button.title='Stamp · A'}
  if(name==='Paint'){button.id='paintBrush';button.title='Vertex paint · P'}
  if(name==='Mask'){button.id='maskBrush';button.title='Mask tools · M'}
  if(name==='Move'){button.id='moveBrush';button.title='Move · Free or constrained drag'}
  if(name==='Polish'){button.id='polishBrush';button.title='Polish · Trim peaks or fill valleys';button.setAttribute('aria-describedby','polishHelp')}
  if(name==='Smooth')button.id='smoothBrush';
  if(name==='Relax'){button.id='relaxBrush';button.title='Relax · Even out spacing along the surface';button.setAttribute('aria-describedby','relaxHelp')}
  if(name==='Layer'){button.id='layerBrush';button.title='Layer · Limit buildup within each stroke · B';button.setAttribute('aria-describedby','layerHelp')}
  button.classList.toggle('active',name===brush);
  button.onclick=()=>{
    $('brushes').querySelector('.active').classList.remove('active');button.classList.add('active');brush=name;controls();
    button.scrollIntoView({block:'nearest',inline:'nearest'});
    $('navDraw').click();
    if(['Stamp','Paint','Mask','Layer','Move','Relax','Polish'].includes(brush))$('sculptMode').click();
  };
  $('brushes').append(button);
  const shortcut=button.cloneNode(true);shortcut.removeAttribute('id');
  shortcut.onclick=()=>button.click();
  $('picker').append(shortcut);
}
let pigment;
const sampling=()=>$('sampleColor').getAttribute('aria-pressed')==='true';
function armSample(on){
  $('sampleColor').setAttribute('aria-pressed',on);
  $('status').textContent=on?'Tap a surface or press C at the cursor. Escape cancels.':brush+' · Sampling off';
}
$('sampleColor').onclick=()=>{if(!drag){armSample(!sampling());canvas.focus({preventScroll:true})}};
function sampleSurface(x,y){
  const face={sample:true};
  if(!hit(x,y,face)){ $('status').textContent='No surface here. Aim at the model.';return }
  const hex='#'+sampleRGB(face,mesh.paint,clay).map(v=>v.toString(16).padStart(2,'0')).join('');
  choosePigment(hex);armSample(false);
  $('ring').style.borderColor=hex;$('status').textContent='Sampled '+hex.toUpperCase();
}
function choosePigment(hex){
  $('pigment').value=hex;$('hex').value=hex.toUpperCase();
  pigment=hex.slice(1).match(/../g).map(pair=>parseInt(pair,16));
  for(const swatch of $('pigments').children)swatch.setAttribute('aria-pressed',swatch.dataset.hex===hex);
  $('paintBrush').style.setProperty('--pigment',hex);
}
for(const [name,hex] of Object.entries({Ivory:'#faf1db',Ink:'#262535',Umber:'#9b5443',Coral:'#e45650',Amber:'#f4ac43',Leaf:'#78ae63',Teal:'#289d9b',Blue:'#4273c1',Violet:'#835baa',Rose:'#cf6998'})){
  const button=document.createElement('button');button.dataset.hex=hex;
  button.title=`${name} · ${hex.toUpperCase()}`;button.setAttribute('aria-label',button.title);
  button.style.background=hex;
  button.onclick=()=>{choosePigment(hex);$('status').textContent='Paint · '+button.title};
  $('pigments').append(button);
}
$('pigments').onkeydown=e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
  const items=$('pigments').children,i=Array.prototype.indexOf.call(items,e.target);
  const next={ArrowRight:i+1,ArrowLeft:i-1,ArrowDown:i+5,ArrowUp:i-5,Home:0,End:items.length-1}[e.key];
  if(i<0||next===undefined)return;
  e.preventDefault();e.stopPropagation();items[(next+items.length)%items.length].focus();
};
$('pigment').oninput=e=>choosePigment(e.target.value);
choosePigment($('pigment').value);
function fillPaint(erase){
  if(solo&&mesh.levels[0].locks?.[solo.id]){notify('This part is locked. Unlock it in Island.',true);return}
  const ids=solo?.all??unlockedVertices(mesh,true),before=snapshot(mesh);
  paintDab(mesh,pigment,erase?-1:1,null,1,undefined,1,null,ids?()=>ids:null);
  if(mesh.paint.every((v,i)=>v===before.paint[i])) return;
  checkpoint(erase?'Clear paint':'Fill paint',before);dirty|=PAINT;draw();controls();
}
$('fillPaint').onclick=()=>fillPaint(false);
$('clearPaint').onclick=()=>fillPaint(true);
$('colorOBJ').onclick=()=>{
  const name=(mesh.levels[0].name||'Sculpt')+'-color.obj';
  download(name,obj(mesh,clay));notify('Color OBJ · Requires vertex RGB support');
};
let falloff=1;
for(const button of $('falloff').children){
  button.onclick=()=>{
    if(falloff!==Number(button.dataset.curve))$('strokePreset').value='custom';
    falloff=Number(button.dataset.curve);
    for(const item of $('falloff').children) item.setAttribute('aria-pressed',item===button);
  };
}
const popup=$('popup');
let pointer=null;
function showQuick(point){
  if(drag) return;
  if(popup.matches(':popover-open')){popup.hidePopover();return}
  const rect=canvas.getBoundingClientRect();
  const [x,y]=point||[rect.left+rect.width/2,rect.top+rect.height/2];
  popup.showPopover();
  popup.style.left=Math.max(4,Math.min(x-110,innerWidth-popup.offsetWidth-6))+'px';
  popup.style.top=Math.max(4,Math.min(y-160,innerHeight-popup.offsetHeight-6))+'px';
}
// Move the actual sliders so quick edits and the inspector share one state.
popup.onbeforetoggle=e=>{
  const opening=e.newState==='open';
  $('dock').style.height=opening?$('dock').offsetHeight+'px':'';
  $('dock').classList.toggle('undocked',opening);
  (opening?popup:$('dock')).append($('settings'));
  $('ring').hidden=true;
};
$('quick').onclick=()=>showQuick(null);
$('focusMode').onclick=()=>{
  const on=document.body.classList.toggle('focus');
  $('focusMode').textContent=on?'Exit focus':'Focus';
  $('focusMode').setAttribute('aria-pressed',on);
  $('ring').hidden=true;
};
const radius=() => Number($('radius').value);
for(const [id,name] of [['moveCore','Move core'],['layerHeight','layer height'],['radius','radius'],['power','strength'],['stabilize','stabilizer']]){
  const input=$(id),row=document.createElement('div');
  row.className='fineControl';input.before(row);
  function stepButton(up){
    const button=document.createElement('button');
    button.id=id+(up?'Plus':'Minus');button.textContent=up?'+':'−';
    button.setAttribute('aria-label',(up?'Increase ':'Decrease ')+name);
    button.onclick=()=>{if(up)input.stepUp();else input.stepDown();input.dispatchEvent(new Event('input',{bubbles:true}))};
    return button;
  }
  row.append(stepButton(false),input,stepButton(true));
}
const sliderUnits={moveCore:'% of radius',layerHeight:'% of radius',power:'%',radius:' px',stabilize:' px',copies:''};
function sliders(changed=null){
  for(const input of changed?[changed]:$('settings').querySelectorAll('input[type=range]')){
    const value=input.labels[0]?.querySelector('output');
    if(value){
      const id=input.id,off=(id==='moveCore'||id==='stabilize')&&!Number(input.value);
      if(id in sliderUnits)value.value=off?'Off':input.value+sliderUnits[id];
      input.setAttribute('aria-valuetext',value.value);
    }
    input.style.setProperty('--progress',100*(input.value-input.min)/(input.max-input.min)+'%');
  }
  if((!changed||changed.id==='radius')&&!drag?.imprint&&!drag?.fixedRadius)$('ring').style.width=$('ring').style.height=radius()*2+'px';
}
$('settings').oninput=e=>{
  if(e.target.closest('.fineControl'))editStrokeField(e.target.id);
  if(e.target.matches('input[type=range]'))sliders(e.target);
};
function hit(x,y,selection,reference=null,viewport=canvas){
  const model=reference?.before||mesh;
  return pick(solo?{p:model.p,faces:solo.faces,vertices:solo.vertices}:model,rotation,(x-viewport.clientWidth/2-panX)/scale,(viewport.clientHeight/2+panY-y)/scale,reference?.frozenView||view,selection);
}
// Project secondary brush centers once per frame instead of per pen sample.
let guideQueued=false;
function showCopies(){
  guideQueued=false;
  const layer=$('echoes'),ring=$('ring');
  layer.hidden=true;
  if(ring.hidden||!pointer||symmetry.matrices.length<2||(regionActive()&&maskShape==='Island'))return;
  const center=hit(parseFloat(ring.style.left),parseFloat(ring.style.top));
  if(!center)return;
  layer.hidden=false;
  for(let j=1;j<symmetry.matrices.length;j++){
    const [x,y,z]=mapped(symmetry.matrices[j],center);
    const project=k=>scale*(rotation[k]*x+rotation[k+3]*y+rotation[k+6]*z);
    const dot=layer.children[j-1];
    dot.style.left=canvas.clientWidth/2+panX+project(0)+'px';
    dot.style.top=canvas.clientHeight/2+panY-project(1)+'px';
  }
}
function setPartLock(enabled){
  partLock=enabled;
  $('stayOnPart').setAttribute('aria-pressed',partLock);
  $('stayOnPart').firstElementChild.textContent=partLock?'On':'Off';
}
$('steady').onclick=()=>{
  const enabled=$('steady').getAttribute('aria-pressed')!=='true';
  $('steady').setAttribute('aria-pressed',enabled);
  $('steady').firstElementChild.textContent=enabled?'On':'Off';
  notify(enabled?'Steady buildup · Lift to add another pass.':'Classic buildup · Retracing continues to raise the surface.');
};
$('pinBorder').onclick=()=>{
  const button=$('pinBorder'),enabled=button.getAttribute('aria-pressed')!=='true';
  button.setAttribute('aria-pressed',enabled);button.firstElementChild.textContent=enabled?'On':'Off';
  controls();notify(enabled?'Move, Smooth and Relax hold open borders in place.':'Move, Smooth and Relax can move borders.');
};
$('surfaceStroke').onclick=()=>{
  const button=$('surfaceStroke'),enabled=button.getAttribute('aria-pressed')!=='true';
  button.setAttribute('aria-pressed',enabled);button.firstElementChild.textContent=enabled?'On':'Off';
  controls();notify(enabled?'Each dab follows linked points inside the radius.':'Freehand dabs reach all eligible points in range.');
};
$('frontOnly').onclick=()=>{
  frontOnly=!frontOnly;
  $('frontOnly').setAttribute('aria-pressed',frontOnly);
  $('frontOnly').firstElementChild.textContent=frontOnly?'On':'Off';
  controls();notify(frontOnly?'Back-facing points protected. This does not hide overlapping parts.':'Strokes can reach both sides.');
};
$('stayOnPart').onclick=()=>{
  setPartLock(!partLock);
  controls();notify(partLock?'Strokes affect only the connected part where they start.':'Strokes can affect nearby parts.');
};
const reverseStroke=$('reverseStroke');
reverseStroke.onclick=()=>{
  const enabled=reverseStroke.getAttribute('aria-pressed')!=='true';
  reverseStroke.setAttribute('aria-pressed',enabled);
  reverseStroke.firstElementChild.textContent=enabled?'On':'Off';controls();
};
// Pointer Events button 5 is the inverted pen tip; mouse side buttons stay navigation.
function penEraser(e){return e.pointerType==='pen'&&(e.button===5||!!(e.buttons&32))}
function erasable(tool){return tool==='Paint'||tool==='Mask'||tool==='Stamp'||tool==='Standard'||tool==='Clay'||tool==='Layer'||tool==='Crease'||tool==='Pinch'}
function reversed(e,tool){
  if(penEraser(e)&&erasable(tool))return true;
  const latched=!e.ctrlKey&&!reverseStroke.hidden&&reverseStroke.getAttribute('aria-pressed')==='true';
  return tool!=='Move'&&tool!=='Smooth'&&tool!=='Relax'&&!!e.altKey!==latched;
}
function cursor(e,rect=canvas.getBoundingClientRect()){
  pointer=[e.clientX,e.clientY];
  const x=e.clientX-rect.left,y=e.clientY-rect.top;
  // Switching to keyboard input must not jump back to a stale target.
  if(!preview&&document.activeElement===canvas&&(e.pointerType==='mouse'||e.pointerType==='pen')){
    // Escape can end a pointer stroke without another hover or release.
    aim??=[0,0];aim[0]=x;aim[1]=y;
  }
  if(!guideQueued){guideQueued=true;requestAnimationFrame(showCopies)}
  const ring=$('ring');ring.hidden=!!preview||navMode!=='Draw'||(regionActive()&&!e.ctrlKey&&e.pointerType!=='keyboard');ring.style.left=x+'px';ring.style.top=y+'px';
  ring.style.borderColor=e.ctrlKey?'#fff':e.shiftKey?'#7edbff':reversed(e,brush)?'#ff6767':brush==='Paint'?$('pigment').value:'#ffab80';
  return [x,y];
}
function showForce(e){
  $('ring').style.setProperty('--force',strokePressure(e)*Number($('power').value)/100);
}
// Only one drag can own this scratch buffer. For an isolated stroke every
// lookup is constrained to partIds, so stale entries outside it are unused.
let isolatedNormals;
function freezeNormals(ids){
  if(!ids||ids.length*3>=n.length*.75)return n.slice();
  if(isolatedNormals?.length!==n.length)isolatedNormals=new Float32Array(n.length);
  for(const v of ids){
    const i=3*v;
    isolatedNormals[i]=n[i];isolatedNormals[i+1]=n[i+1];isolatedNormals[i+2]=n[i+2];
  }
  return isolatedNormals;
}
function stamp(center,e,delta,pressure=strokePressure(e)){
  const power=pressure*Number($('power').value)/100;
  if(drag.tool==='Paint'||drag.tool==='Mask'||drag.base){
    // Paint affects all levels. Layer and Steady query the stroke-start surface.
    const points=drag.tool==='Paint'?mesh.positions:drag.base||mesh.p;
    const count=drag.partIds?.length??points.length/3;
    if(!drag.indexForStroke?.owner&&drag.hasDab&&!drag.grid&&count>=4096){
      const r=drag.fixedRadius||radius()/scale;
      if(gridWorthwhile(count,r,symmetry.matrices.length))drag.indexForStroke=drag.grid=strokeIndex(points,drag.partIds,r);
    }
    drag.hasDab=true;
  }
  if(drag.tool==='Paint'||drag.tool==='Mask'){
    const channel=drag.tool==='Paint'?3:2;
    drag.attribute=pendingAttributes[channel]??=attributeEdits(mesh.mask.length);
  }
  if(drag.tool==='Paint')paintDab(mesh,pigment,power*drag.sign,center,radius()/scale,symmetry,falloff,null,drag.indexForStroke,drag);
  else dab(mesh,drag.baseNormals||n,drag.tool,center,drag.fixedRadius||radius()/scale,power*drag.sign,symmetry,delta,falloff,null,view,drag.indexForStroke,drag);
  // Geometry uploads are queued by refresh after normal reconstruction.
  if(drag.attribute)draw();
}
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerleave=()=>{$('ring').hidden=true;pointer=null};
canvas.onpointerdown=e=>{
  if(drag||popup.matches(':popover-open')||$('cameraMenu').matches(':popover-open')) return;
  // A new contact ends fine wheel accumulation even if no wheel event
  // arrives during the stroke and contact lasts less than 400 ms.
  wheelRemainder=0;
  if(e.pointerType!=='keyboard')canvas.focus({preventScroll:true});
  e.preventDefault();
  if(e.pointerType!=='keyboard')canvas.setPointerCapture(e.pointerId);
  const [x,y]=cursor(e);
  const erase=penEraser(e)&&(e.ctrlKey||erasable(brush));
  const primary=e.button===0||erase;
  if(sampling()&&primary&&!preview&&!(e.pointerType==='touch'&&$('touchNav').checked)){
    drag={id:e.pointerId,tool:'Sample'};return;
  }
  if((navMode!=='Draw'||(e.pointerType==='touch'&&$('touchNav').checked))&&primary){
    drag={id:e.pointerId,x,y,tool:navMode==='Pan'?'Pan':'Orbit'};
    $('ring').hidden=true;return;
  }
  if(regionActive()&&primary&&!e.ctrlKey&&!erase){
    if(e.shiftKey)drag={id:e.pointerId,x,y,tool:'Orbit'};
    else beginRegion(e,x,y);
    return;
  }
  // A keyboard pull may switch to Surface normal after the mesh has moved.
  const normalMove=brush==='Move'&&(moveMode==='moveNormal'||e.pointerType==='keyboard');
  const linked=!$('surfaceStroke').hidden&&$('surfaceStroke').getAttribute('aria-pressed')==='true';
  const locks=mesh.levels[0].locks,selection=linked||normalMove||(brush==='Move'&&followSurface)?{sample:true}:partLock||solo||locks?{}:null;
  const center=!preview&&primary?hit(x,y,selection):null;
  if(erase&&!center)return;
  if(!preview&&primary&&!center&&e.ctrlKey){
    // Commit only on a completed tap. A second touch or capture loss can cancel it.
    drag={id:e.pointerId,tool:'Clear mask',x,y};return;
  }
  const tool=center?(e.ctrlKey?'Mask':e.shiftKey&&!erase?'Smooth':brush):(e.button||e.altKey?'Pan':'Orbit');
  drag={id:e.pointerId,x,y,center,tool,leash:Number($('stabilize').value),sign:reversed(e,tool)?-1:1};
  if(center){
    if(tool==='Move'||tool==='Smooth'||tool==='Relax')drag.pinBorder=$('pinBorder').getAttribute('aria-pressed')==='true';
    const target=tool==='Stamp'?stampTarget:tool,allLevels=target==='Paint';
    if(partLock||solo||locks){
      const {groups,labels}=meshIslands(mesh),id=labels[selection.vertex];
      if(target!=='Mask'&&locks?.[id]){
        drag=null;notify(`Part ${id+1} is locked. Unlock it in Island.`,true);return;
      }
      if((partLock||solo)&&groups.length>1){
        drag.partPatch=islandPatch(mesh,id);
        drag.surface={id,labels};
        drag.partIds=allLevels?groups[id]:drag.partPatch.vertices;
      }else if(locks&&target!=='Mask'){
        drag.partIds=unlockedVertices(mesh,allLevels);drag.surface={locks,labels};
      }
    }
    drag.channel=target==='Paint'?'paint':target==='Mask'?'weights':'positions';
    if(tool!=='Move')drag.before=strokeBackup(mesh,drag.channel);
    drag.pressure=strokePressure(e);showForce(e);
    drag.lastX=e.clientX;drag.lastY=e.clientY;
    if(frontOnly){
      // Freeze facing once, so changing normals cannot switch sides mid-stroke.
      let facing=n;
      if(allLevels&&mesh.level!==mesh.levels.length-1){
        const fine=atLevel(mesh,mesh.levels.length-1);
        facing=new Float32Array(fine.p.length);
        normals(fine,facing,drag.partPatch?islandPatch(fine,drag.surface.id):null);
      }
      drag.frontOnly=true;drag.partIds=frontSelection(facing,rotation,drag.partIds);
    }
    if(drag.partIds)drag.indexForStroke=()=>drag.partIds;
    if(tool==='Stamp'){beginStamp();return}
    if((tool==='Standard'||tool==='Clay')&&$('steady').getAttribute('aria-pressed')==='true'){
      // Keep the initial pick index separate from the evolving viewport.
      drag.frozenView=view;view=new Float32Array(mesh.p.length);
      drag.load=new Float32Array(mesh.mask.length);
      drag.spacing=Math.max(1,radius()*Math.min(14,Number($('spacing').value))/100);
    }
    if(tool==='Move'||tool==='Layer'||drag.load)drag.fixedRadius=radius()/scale;
    if(tool==='Move'){
      drag.mode=moveMode;drag.gain=moveGain();drag.core=Number($('moveCore').value)/100;
      if(normalMove){
        const axis=[0,1,2].map(k=>sampleTriangle(selection,n,3,k)),length=Math.hypot(...axis);
        drag.contactNormal=length>1e-8?axis.map(x=>x/length):unrotate(rotation,0,0,1);
        if(moveMode==='moveNormal')drag.normal=drag.contactNormal;
      }
      drag.edgeDistance=edgeMode;
      drag.ids=followSurface?
        connectedMove(mesh.p,center,drag.fixedRadius,symmetry,drag.partIds,drag,mesh.faces,[selection.vertex,selection.b,selection.c]):
        moveSelection(mesh.p,center,drag.fixedRadius,symmetry,drag.partIds,drag);
      drag.before=strokeBackup(mesh,drag.channel,drag.ids);
      // Stay on part restricts selection, not the size of the shading update.
      // For small pulls bound the update to the frozen selection's one-ring.
      const partSize=drag.partPatch?.vertices.length;
      const local=partSize>=4096&&drag.ids.length*8<partSize&&drag.ids.length*24<mesh.mask.length;
      drag.patch=!partSize||local?normalPatch(mesh,drag.ids,drag.partPatch):drag.partPatch;
    }
    if(tool==='Layer'||drag.load){drag.base=drag.before.p;drag.baseNormals=freezeNormals(drag.partIds)}
    if(tool==='Layer'){
      drag.peak=new Float32Array(mesh.mask.length);drag.height=Number($('layerHeight').value)/100;
    }
    if(linked){
      drag.surface=Object.assign(selection,drag.surface);
      const fine=allLevels&&mesh.level<mesh.levels.length-1;
      drag.indexForStroke=surfaceDabs(allLevels?mesh.positions:drag.base||mesh.p,
        fine?mesh.levels.at(-1).faces:mesh.faces,drag.partIds,selection,fine?meshIslands(mesh):null,allLevels||tool==='Mask'||!!drag.base);
    }
    const geometry=tool!=='Move'&&tool!=='Paint'&&tool!=='Mask';
    if(geometry&&(drag.partPatch?.vertices.length??mesh.mask.length)>=4096)drag.edits=normalEdits(mesh,drag.partPatch);
    if(tool!=='Move'&&drag.pressure>0){stamp(center,e);if(geometry)refreshStroke()}
  }
};
canvas.onpointermove=e=>{
  if(drag&&drag.id!==e.pointerId)return;
  if(drag?.center||e.pointerType==='keyboard')showForce(e);
  else if(!drag)$('ring').style.removeProperty('--force');
  const clearTap=drag?.tool==='Clear mask'&&!drag.moved;
  const freehand=drag?.center&&!drag.imprint&&drag.tool!=='Move';
  const samples=clearTap||freehand?e.getCoalescedEvents?.():null;
  // Preserve the sampled path but only recompute normals once per event.
  let changed=false;
  if(samples?.length){
    // Read layout once before cursor style writes; keep each pressure sample.
    const {left,top}=canvas.getBoundingClientRect();
    const viewport={left,top,clientWidth:canvas.clientWidth,clientHeight:canvas.clientHeight};
    if(clearTap){
      // A pen can leave the tap radius and return in one browser event.
      drag.moved=samples.some(p=>Math.hypot(p.clientX-left-drag.x,p.clientY-top-drag.y)>6);
      movePointer(e,1,viewport);
    }else{
      // Replay the full path, but publish only the final cursor and leash.
      const last=samples.at(-1),same=last.clientX===e.clientX&&last.clientY===e.clientY&&last.pressure===e.pressure;
      const historyCount=samples.length-Number(same);
      for(let i=0;i<historyCount;i++){
        const point=samples[i];
        if(movePointer(point,strokePressure(point),viewport,true))changed=true;
      }
      if(movePointer(e,strokePressure(e),viewport))changed=true;
    }
  }else changed=movePointer(e);
  if(changed)refreshStroke();
};
function movePointer(e,force=strokePressure(e),viewport,historical=false){
  let x,y;
  if(historical){x=e.clientX-viewport.left;y=e.clientY-viewport.top}
  else [x,y]=cursor(e,viewport);
  if(!drag)return;
  if(drag.tool==='Clear mask'){
    if(Math.hypot(x-drag.x,y-drag.y)>6)drag.moved=true;
    return;
  }
  if(drag.tool==='Sample')return;
  if(drag.region){traceRegion(x,y);return}
  if(drag.imprint){
    const power=$('power').value,size=radius();
    if(x===drag.stampX&&y===drag.stampY&&force===drag.pressure&&power===drag.power&&size===drag.stampSize&&
       drag.stampGroup===symmetry&&drag.stampScale===scale&&drag.stampRotation===rotation&&drag.stampColor===pigment){
      $('ring').style.left=drag.x+'px';$('ring').style.top=drag.y+'px';return;
    }
    drag.stampRotation=rotation;drag.stampColor=pigment;
    drag.stampX=x;drag.stampY=y;drag.power=power;drag.stampSize=size;drag.stampGroup=symmetry;drag.stampScale=scale;
    drag.pressure=force;drag.lastX=e.clientX;drag.lastY=e.clientY;
    previewStamp(force,x,y);return;
  }
  if(drag.center&&drag.tool!=='Move'&&drag.leash){
    const dx=x-drag.x,dy=y-drag.y,distance=Math.hypot(dx,dy);
    const length=Math.min(drag.leash,distance);
    const ratio=distance?length/distance:0;
    x-=ratio*dx;y-=ratio*dy;
    if(!historical){
      const guide=$('guide');guide.hidden=false;
      guide.style.width=length+'px';guide.style.transform=`rotate(${Math.atan2(dy,dx)}rad)`;
      guide.style.left=$('ring').style.left=x+'px';guide.style.top=$('ring').style.top=y+'px';
    }
    // While the tip is held still, track pressure without depositing clay.
    if(distance<=drag.leash){drag.pressure=force;return}
  }
  const dx=x-drag.x,dy=y-drag.y;
  if(!dx&&!dy&&(drag.tool==='Orbit'||drag.tool==='Pan'))return;
  if(drag.tool==='Orbit'){yaw+=dx*.009;pitch+=dy*.009;camera()}
  else if(drag.tool==='Pan'){panX+=dx;panY+=dy;camera()}
  else if(drag.tool==='Move'){
    // Apply total displacement to the original selection, not to a moving falloff.
    const depth=drag.mode==='moveDepth';
    const ignoreX=depth||drag.normal||drag.mode==='moveVertical';
    const same=(ignoreX||e.clientX===drag.lastX)&&(drag.mode==='moveHorizontal'||e.clientY===drag.lastY);
    const power=$('power').value;
    if(same&&force===drag.pressure&&power===drag.power&&falloff===drag.lastFalloff&&drag.weightCore===drag.core){drag.lastX=e.clientX;drag.lastY=e.clientY;return}
    drag.power=power;drag.lastFalloff=falloff;
    view.matrix=null;
    const u=depth||drag.mode==='moveVertical'?0:dx*drag.gain/scale,v=drag.mode==='moveHorizontal'?0:-dy*drag.gain/scale;
    drag.pressure=force;drag.lastX=e.clientX;drag.lastY=e.clientY;
    stamp(drag.center,e,drag.normal?drag.normal.map(x=>x*v):unrotate(rotation,u,depth?0:v,depth?v:0),force);refresh(false,drag.patch);return;
  } else {
    const distance=Math.hypot(dx,dy),spacing=drag.spacing||Math.max(2,radius()*Number($('spacing').value)/100);
    const pressure=force;
    // Sum the sampled path, not the chord from the last dab. Even a turn
    // shorter than one spacing contributes to every freehand brush.
    // Keep the completed fraction of a spacing interval across size edits.
    // Old pixel carry can exceed the new spacing and produce negative t.
    if(!distance){drag.pressure=pressure;return}
    let carry=drag.travel||0;
    if(carry&&spacing!==drag.lastSpacing)carry*=spacing/drag.lastSpacing;
    drag.lastSpacing=spacing;
    const total=carry+distance,steps=Math.floor(total/spacing);
    const count=Math.min(steps,drag.load?256:128),surface=drag.surface;
    if(drag.load)drag.flow=Math.min(1,spacing/(drag.fixedRadius*scale*.14));
    let changed=false;
    for(let i=1;i<=count;i++){
      // On very long jumps thin the scheduled dabs, not the spacing grid.
      // Always include the last due dab, never deposit early at the endpoint.
      const step=steps>count?Math.ceil(i*steps/count):i;
      const t=(step*spacing-carry)/distance;
      const forceAtDab=drag.pressure+(pressure-drag.pressure)*t;
      if(forceAtDab<=0)continue; // Preserve spacing, skip picking and brush work.
      const point=hit(drag.x+dx*t,drag.y+dy*t,surface,drag.load?drag:null,viewport);
      if(!point)continue;
      if(surface?.labels){
        const id=surface.labels[surface.vertex];
        if(surface.locks?surface.locks[id]:id!==surface.id)continue;
      }
      stamp(point,e,null,forceAtDab);changed=true;
    }
    drag.travel=total-steps*spacing;
    drag.x=x;drag.y=y;drag.pressure=pressure;
    return changed&&drag.tool!=='Mask'&&drag.tool!=='Paint';
  }
  drag.x=x;drag.y=y;
}
canvas.onlostpointercapture=e=>canvas.onpointercancel({pointerId:e.pointerId,type:'pointercancel'});
canvas.onpointerup=canvas.onpointercancel=e=>{
  if(!drag||drag.id!==e.pointerId) return;
  if(drag.tool==='Clear mask'){
    if(e.type==='pointerup')movePointer(e);
    const clear=e.type==='pointerup'&&!drag.moved;drag=null;
    if(clear)$('clearMask').click();
    return;
  }
  if(drag.tool==='Sample'){
    drag=null;
    if(e.type==='pointerup')sampleSurface(...cursor(e));else armSample(false);
    return;
  }
  if(drag.region){finishRegion(e);return}
  // A quick flick can end beyond the final move. Pen-up reports zero
  // pressure, so interpolate that last segment at the last contact force.
  const anchored=drag.tool==='Move'||drag.imprint;
  const moved=!anchored||drag.lastX!==e.clientX||drag.lastY!==e.clientY;
  const navigate=drag.tool==='Orbit'||drag.tool==='Pan';
  if(e.type==='pointerup'&&(drag.center||navigate)&&moved&&Number.isFinite(e.clientX)&&Number.isFinite(e.clientY)){
    if(movePointer(e,drag.pressure))refreshStroke();
  }
  const {before,tool,sign,imprint,ids,partIds,fixedRadius,channel}=drag;drag=null;
  $('ring').style.removeProperty('--force');
  if(imprint)sliders();
  else if(fixedRadius)$('ring').style.width=$('ring').style.height=radius()*2+'px';
  $('guide').hidden=true;
  if(e.type==='pointerup'){
    cursor(e);
    if(e.pointerType==='keyboard'&&before)showForce(e);
  }
  if(!before){draw();return}
  if(e.type==='pointercancel'){
    if(before.packed){swapPull(mesh.positions,ids,before.p);install(mesh)}
    else install(before);
    return;
  }
  const field=tool==='Paint'?'paint':tool==='Mask'?'mask':'p';
  // No stroke can write outside its frozen eligibility. Compare before
  // propagation, which can change additional levels after a real edit.
  const eligible=ids??partIds,after=mesh[field],prior=before[field];
  if(eligible){
    const width=field==='paint'?4:field==='mask'?1:3;
    if(eligible.every((v,j)=>{
      const base=before.packed?j:v;
      for(let k=0;k<width;k++)if(after[v*width+k]!==prior[base*width+k])return false;
      return true;
    }))return;
  }else if(after.every((v,i)=>v===prior[i]))return;
  if(tool!=='Paint'&&!before.packed)propagate(mesh,before);
  const label=imprint?`Stamp ${imprint.name} · ${tool}`:`${tool} · Level ${mesh.level+1}`;
  let edit=`${sign<0?'− ':''}${label}`;
  if(recording&&field==='p'){
    const multiple=recording==='series';
    if(!multiple)armRecording(false);
    const name=seriesLayer?.name||`${multiple?'Study':imprint?'Stamp':tool} · ${(mesh.levels[0].layers?.length||0)+1}`;
    try{
      const layer=recordLayer(mesh,before.positions,name,mesh.level===mesh.levels.length-1?eligible:null,seriesLayer);
      if(multiple)seriesLayer=layer;
    }
    catch(error){install(before);notify(`Stroke cancelled: ${error.message}`,true);return}
    edit=`Record · ${name}`;
    if(!multiple)notify(`Recorded ${name} at 100% · Adjust in History`);
  }
  checkpoint(edit,before.packed?{ids:Uint32Array.from(ids),values:before.p,level:mesh.level}:brushState(before,channel));controls();
};
function zoomAt(factor,x=0,y=0){
  if(drag)return;
  const ratio=Math.min(25,Math.max(.08,zoom*factor))/zoom;
  panX=x-(x-panX)*ratio;panY=y-(y-panY)*ratio;
  zoom*=ratio;camera();
}
function brushDetail(){return brush==='Move'?'moveCore':brush==='Layer'?'layerHeight':''}
function announceBrushField(slider,deferred=false){
  const name={moveCore:'Core',layerHeight:'Height',radius:'Radius',power:'Strength',stabilize:'Stabilizer'}[slider.id];
  $('status').textContent=`${brush} · ${name} ${slider.getAttribute('aria-valuetext')}${deferred?' · next stroke':''}`;
}
let wheelField='',wheelRemainder=0,wheelTime=0;
canvas.onwheel=e=>{
  e.preventDefault();
  const units=e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1;
  const detail=e.shiftKey&&e.altKey&&brushDetail();
  const field=!preview&&!e.ctrlKey&&!e.metaKey&&(detail||(e.shiftKey?'radius':e.altKey?'power':''));
  const now=e.timeStamp??performance.now();
  if(field!==wheelField||drag||now-wheelTime>400||now<wheelTime)wheelRemainder=0;
  wheelField=field;wheelTime=now;
  if(drag)return;
  if(field){
    // Some browsers remap Shift+wheel to horizontal scrolling. Preserve
    // sub-step trackpad travel without writing the controls on every event.
    const pixels=(e.deltaY||(e.shiftKey&&e.deltaX)||0)*units;
    const slider=$(field),old=slider.value;
    // Do not bank outward trackpad travel against a hard limit.
    if((old===slider.max&&pixels<0)||(old===slider.min&&pixels>0)){wheelRemainder=0;return}
    wheelRemainder-=pixels;
    const steps=Math.trunc(wheelRemainder/20);
    if(!steps)return;
    wheelRemainder-=20*steps;
    slider.value=Number(old)+steps;
    if(slider.value===slider.min||slider.value===slider.max)wheelRemainder=0;
    if(slider.value===old)return;
    editStrokeField(field);
    sliders(slider);
    if(field==='power'&&$('ring').style.getPropertyValue('--force'))showForce({pointerType:'keyboard'});
    announceBrushField(slider);
    return;
  }
  if(e.deltaY)zoomAt(Math.exp(-e.deltaY*units*.001),e.offsetX-canvas.clientWidth/2,e.offsetY-canvas.clientHeight/2);
};
function download(name,data){
  const link=document.createElement('a');link.download=name;
  link.href=URL.createObjectURL(data instanceof Blob?data:new Blob([data]));link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
let noticeTimer;
function notify(message,error=false){
  clearTimeout(noticeTimer);
  const notice=$('notice');notice.textContent=message;notice.hidden=false;
  notice.classList.toggle('error',error);
  noticeTimer=setTimeout(()=>notice.hidden=true,error?6500:3000);
}
// Writers consume the same mesh contract; project writers can use all levels.
const geometryWriters=[['save','.clay.obj',encode],['exportObj','.obj',obj],
  ['exportOFF','.off',off],['exportSTL','.stl',binarySTL],['exportPLY','.ply',data=>binaryPLY(data,clay)],
  ['exportGLB','.glb',data=>binaryGLB(data,clay)]];
function exportGeometry(data,[,suffix,write]){
  const name=(data.levels[0].name||'Sculpt')+suffix;
  try{download(name,write(data));notify('Download requested · '+name)}
  catch(error){notify('Export failed · '+error.message,true)}
}
for(const writer of geometryWriters){
  const [id,suffix]=writer;
  $(id).onclick=()=>exportGeometry(mesh,writer);
  $('partFormat').add(new Option(suffix==='.clay.obj'?'Project · .clay.obj':suffix.slice(1).toUpperCase(),suffix));
}
const importDialog=$('importDialog');
let pendingImport=null,loading=false;
importDialog.onsubmit=e=>{
  if(e.submitter?.value==='import'&&pendingImport){
    if(!$('keepColors').checked)pendingImport.paint.fill(0);
    replace(pendingImport,'Import · '+pendingImport.levels[0].name);notify('Mesh imported · '+mesh.levels[0].name);
  }
};
importDialog.onclose=()=>{pendingImport=null};
const meshReaders={
  glb:{title:'Binary glTF 2.0',read:importGLB,binary:true},
  obj:{title:'Wavefront OBJ',read:importOBJ},
  off:{title:'Object File Format · OFF',read:importOFF},
  stl:{title:'STL',read:importSTL,binary:true},
  ply:{title:'PLY 1.0',read:importPLY,binary:true}
};
function reviewImport(data,format='obj'){
  pendingImport=data;
  $('repairNote').hidden=!data.skippedFaces;
  $('repairNote').textContent=data.skippedFaces?`Skipped ${data.skippedFaces.toLocaleString()} STL ${data.skippedFaces===1?'triangle':'triangles'} with repeated corners. Cancel to keep the original sculpt.`:'';
  $('importFormat').textContent=meshReaders[format].title;
  const rig=data.levels[0].rig;
  $('glbCount').textContent=rig?`Editable animation · ${rig.joints.length} joints. Open Animate after import.`:format==='glb'?`${data.instances} mesh instance${data.instances===1?'':'s'} in the default scene.`:'';
  for(const id of Object.keys(meshReaders))$(id+'Notes').hidden=id!==format;
  $('colorOption').hidden=!data.paint.some(Boolean);
  $('keepColors').checked=true;
  $('importName').textContent=data.levels[0].name+'.'+format;
  $('vertexCount').value=data.mask.length.toLocaleString();
  $('triangleCount').value=(data.faces.length/3).toLocaleString();
  importDialog.showModal();
}
async function openModel(file){
  if(!file||loading||drag||preview||document.querySelector('dialog[open]'))return;
  loading=true;
  try{
    if(file.size>MAX_FILE_BYTES) throw Error('File exceeds the 32 MB limit.');
    const format=file.name.split('.').pop().toLowerCase();
    const reader=Object.hasOwn(meshReaders,format)?meshReaders[format]:null;
    const bytes=reader?.binary?await file.arrayBuffer():null;
    const text=bytes?'':(await file.text()).trim();
    if(preview||drag){notify('Finish the current edit, then reopen the file.',true);return}
    const project=text.startsWith('{')||text.startsWith('# Claymaker')||/\.clay(\.obj)?$/i.test(file.name);
    let data;
    if(project){
      try{data=decode(text)}catch{throw Error('Invalid Claymaker project. Check the original file.')}
    }else{
      if(!reader)throw Error('Choose a project, OBJ, GLB, OFF, STL or PLY file.');
      data=reader.read(bytes??text);
    }
    const name=file.name.replace(/(\.clay)?\.[^.]+$/i,'')||'Sculpt';
    data.levels[0].name=name;
    if(project){replace(data,'Open · '+name);notify('Opened · '+name)}
    else reviewImport(data,format);
  }catch(error){notify(error.message,true)}
  finally{loading=false}
}
$('openFile').onclick=()=>$('file').click();
$('file').onchange=e=>{openModel(e.target.files[0]);e.target.value=''};
window.ondragover=e=>{
  if(!e.dataTransfer.types.includes('Files'))return;
  e.preventDefault();
  const blocked=preview||drag||loading||document.querySelector('dialog[open]');
  e.dataTransfer.dropEffect=blocked?'none':'copy';
  $('dropHint').hidden=!!blocked;
};
window.ondragleave=e=>{if(!e.relatedTarget)$('dropHint').hidden=true};
window.ondrop=e=>{
  e.preventDefault();$('dropHint').hidden=true;
  const files=e.dataTransfer.files;
  if(files.length!==1){notify('Drop one file at a time.',true);return}
  openModel(files[0]);
};
window.onkeydown=e=>{
  const key=e.key.toLowerCase();
  if(document.querySelector('dialog[open]')||e.defaultPrevented)return;
  if(e.target===canvas&&(!preview||!['Escape','Enter'].includes(e.key))&&canvasKey(e))return;
  // Never undo an entire sculpt while editing a part name, search, or numeric field.
  if((e.ctrlKey||e.metaKey)&&['y','z'].includes(key)&&e.target.matches('input:not([type=range],[type=checkbox]),textarea'))return;
  if(e.target.matches('input,select')&&key!=='escape'&&!e.ctrlKey&&!e.metaKey)return;
  if(!e.ctrlKey&&!e.metaKey&&!$('hotkeys').checked&&key.length===1)return;
  if(e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!drag&&e.target!==$('pinName')){
    const reverse={Digit1:'backView',Digit3:'leftView',Digit7:'bottomView'}[e.code];
    if(reverse){e.preventDefault();$(reverse).click();return}
  }
  if(e.target===$('pinName')){if(key==='escape')e.target.blur();return}
  if(key==='escape'&&sampling()){
    if(drag?.tool==='Sample')drag=null;
    armSample(false);return;
  }
  if(key==='c'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!drag&&!preview&&!$('paintTools').hidden){
    const rect=canvas.getBoundingClientRect();
    const point=pointer?[pointer[0]-rect.left,pointer[1]-rect.top]:aim;
    if(point)sampleSurface(...point);else armSample(true);
    return;
  }
  if(key==='escape'&&!drag&&recording){armRecording(false);controls();return}
  if(key==='escape'&&!drag&&solo){$('exitSolo').click();return}
  if(key==='escape'&&drag?.region){finishRegion(null);return}
  if(key==='escape'&&(drag?.center||drag?.tool==='Clear mask')){
    canvas.onpointercancel({pointerId:drag.id,type:'pointercancel'});$('ring').hidden=true;return;
  }
  if(key==='g'&&!e.ctrlKey&&!e.metaKey&&!drag&&!e.repeat){
    if(!preview)$('transform').click();
    if(preview?.transform)$('deformTab').click();
    return;
  }
  if(preview){
    if(preview.transform&&key==='enter'&&!e.target.matches('button,select')){e.preventDefault();finishPreview(true)}
    if(key==='escape') finishPreview(false);
    if((e.ctrlKey||e.metaKey)&&['s','o','d'].includes(key)) e.preventDefault();
    return;
  }
  if(key===' '&&!e.ctrlKey&&!e.metaKey&&!e.target.matches('select,button:focus-visible')){
    e.preventDefault();if(!e.repeat) showQuick(pointer);return;
  }
  const action=(e.ctrlKey||e.metaKey)?({z:e.shiftKey?'redo':'undo',y:'redo',i:'invertMask',s:'save',o:'openFile',d:'divide'})[key]:({a:'stampBrush',b:'layerBrush',i:'islandShape',m:'maskBrush',v:'maskVisibility',p:'paintBrush',x:'sym',y:'symY',z:'symZ',t:'transform',f:'frame',h:'focusMode',j:$('inspector').classList.contains('review')?'sculptMode':'historyMode',l:$('inspector').classList.contains('studio')?'sculptMode':'studioMode',w:'wire',1:'front',3:'side',5:'isoView',7:'topView',d:e.shiftKey?'lower':'higher'})[key];
  if(action){e.preventDefault();if(!drag&&!e.repeat) $(action).click()}
  if((key==='r'||key==='q'&&!e.shiftKey)&&e.target===canvas&&brush==='Move'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    e.preventDefault();
    if(e.repeat||drag&&(drag.id!==-1||drag.tool!=='Move'))return;
    if(key==='q')toggleMovePrecision();
    else{
      const buttons=$('moveModes').children,i=Array.prototype.indexOf.call(buttons,$(moveMode));
      selectMoveMode(buttons[(i+buttons.length+(e.shiftKey?-1:1))%buttons.length]);
      notify('Move · '+$(moveMode).textContent+' · '+$('moveHelp').textContent);
    }
    return;
  }
  const anchoredKey=drag?.id===-1&&(drag.tool==='Move'||drag.imprint);
  const bracket=key.length===1&&'[]{}'.includes(key);
  const detail=e.altKey&&e.target===canvas&&(bracket?brushDetail():'stabilize');
  const trail=detail==='stabilize';
  const deferred=drag?.id===-1&&(trail||drag.fixedRadius&&bracket&&!(detail&&drag.tool==='Move'));
  const keyboardEdit=drag?.id===-1&&drag.center&&(!drag.imprint||'.,<>'.includes(key));
  if((!drag||keyboardEdit)&&!e.ctrlKey&&!e.metaKey&&(!e.altKey||detail)&&key.length===1&&'[]{}.,<>'.includes(key)){
    e.preventDefault();
    const slider=$(detail||(bracket?'radius':'power'));
    const step=e.shiftKey?1:5;
    slider.value=Number(slider.value)+('[{,<'.includes(key)?-step:step);
    editStrokeField(slider.id);
    sliders(slider);
    if(detail==='moveCore'&&drag?.tool==='Move')drag.core=Number(slider.value)/100;
    if(anchoredKey&&!deferred)canvas.onpointermove(keyPointer(e,'pointermove'));
    else if(!bracket&&!trail&&e.target===canvas)showForce({pointerType:'keyboard'});
    announceBrushField(slider,deferred);
  }
};
install(sphere());frame();updateSymmetry();updateLighting();$('materials').firstElementChild.click();resize();new ResizeObserver(resize).observe(canvas);
