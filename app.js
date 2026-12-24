'use strict';
const $=id=>document.getElementById(id);
let solo=null;
let mesh,n,rotation,scale,panX,panY,yaw=0,pitch=0,zoom=1;
// One bounding tree answers picks and brush lookups on the visible faces.
const view={tree:null,stale:true,moved:null};
function surface(){
  const faces=solo?.faces||mesh.faces;
  if(view.stale||view.tree?.faces!==faces){view.tree=plantTree(mesh.p,faces,view.tree);view.stale=false;view.moved=null}
  else if(view.moved){refitTree(view.tree,mesh.p,view.moved);view.moved=null}
  return view.tree;
}
// Defer the update until something asks. A Move drag reports the same points
// on every event, so it pays once per pick, not once per event.
function movedPoints(ids){
  if(view.stale||!view.tree)return;
  if(view.moved&&view.moved!==ids)refitTree(view.tree,mesh.p,view.moved);
  view.moved=ids;
}
// A stroke reads the surface it started from. These resting copies survive
// between strokes and are patched with the points that changed, so starting
// a stroke costs nothing on a dense mesh. Any other edit marks them stale.
const rests=new WeakMap(),channelWidth={positions:3,weights:1,paint:4};
function restOf(live){
  let rest=rests.get(live);
  if(!rest){rest={copy:live.slice(),fresh:true};rests.set(live,rest)}
  else if(!rest.fresh){rest.copy.set(live);rest.fresh=true}
  return rest.copy;
}
function staleRests(){for(const live of [mesh?.positions,mesh?.weights,mesh?.paint,n]){const rest=live&&rests.get(live);if(rest)rest.fresh=false}}
function syncRest(live,ids,width){
  const rest=rests.get(live);if(!rest?.fresh)return;
  for(let j=0;j<ids.length;j++)for(let k=ids[j]*width,end=k+width;k<end;k++)rest.copy[k]=live[k];
}
// Build what the next stroke needs while the user is still aiming. Every step
// returns at once when its table is current, so any idle frame may ask.
let idle=window.requestIdleCallback??(work=>setTimeout(work,40));
let warming='';
function warmUp(){
  if(warming){warming='again';return}
  warming='once';
  const steps=[surface,()=>faceIncidence(mesh.faces,mesh.mask.length),()=>restOf(mesh.positions),()=>restOf(n),()=>restOf(mesh.weights),()=>restOf(mesh.paint)];
  const next=()=>{
    if(steps.length&&!drag&&!preview){steps.shift()();idle(next);return}
    // The model may have changed between two steps.
    const again=warming==='again'&&!drag&&!preview;
    warming='';if(again)warmUp();
  };
  idle(next);
}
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
// Studio takes up to four light samples per frame, fewer when frames run late.
let effort=4,lastFrame=0;
function draw(){
  if(queued) return;
  queued=true;
  requestAnimationFrame(()=>{
    queued=false;
    if(preview?.transform) positionAxes();
    const w=canvas.clientWidth,h=canvas.clientHeight;
    // A saved picture waits for every Studio sample. The screen refines.
    const now=performance.now(),gap=now-lastFrame;lastFrame=now;
    if(gap<400)effort=Math.max(1,Math.min(4,effort+(gap>40?-1:gap<20?1:0)));
    renderModel(rotation,[2*scale/w,2*scale/h,2*panX/w,-2*panY/h],true,snapshotName?STUDIO_SAMPLES:effort);
    if(look==='Studio'&&studioCount<STUDIO_SAMPLES)draw();
    if(!drag&&!preview){window.recovery?.capture();warmUp()}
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
    if(lens){const was=seen(x,y,z),now=seen(x,y,z,next);panX+=scale*(was[0]-now[0]);panY-=scale*(was[1]-now[1])}
    else{
      const delta=i=>(rotation[i]-next[i])*x+(rotation[i+3]-next[i+3])*y+(rotation[i+6]-next[i+6])*z;
      panX+=scale*delta(0);panY-=scale*delta(1);
    }
  }
  rotation=next;
  scale=Math.min(canvas.clientWidth,canvas.clientHeight)*.36*zoom;
  draw();
}
// Where a model point shows in the view before zoom and pan, and how much the
// lens shrinks things at its depth: [across, up, shrink]. Flat never shrinks.
// The shaders and the pick search follow the same rule.
function seen(x,y,z,m=rotation){
  const w=1-lens*(m[2]*x+m[5]*y+m[8]*z);
  return [(m[0]*x+m[3]*y+m[6]*z)/w,(m[1]*x+m[4]*y+m[7]*z)/w,w];
}
// Screen pixels per model unit at the depth of one point.
const unitAt=([x,y,z])=>scale/(1-lens*(rotation[2]*x+rotation[5]*y+rotation[8]*z));
// The eye keeps its distance in model radii. It is measured when a lens is
// chosen, when a model is installed and when it is framed, never in the
// middle of a stroke.
let lensName='Flat';
function focusLens(){
  let far=0;const p=mesh.p;
  if(LENSES[lensName])for(let i=0;i<p.length;i+=3)far=Math.max(far,p[i]*p[i]+p[i+1]*p[i+1]+p[i+2]*p[i+2]);
  lens=far?1/(LENSES[lensName]*Math.sqrt(far)):0;
}
function frame(){
  panX=panY=0;yaw=pitch=0;
  let extent=.01;
  for(const x of mesh.p) extent=Math.max(extent,Math.abs(x));
  zoom=1/extent;focusLens();camera();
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
  if(!drag)staleRests();
  if(!keepProjection){if(patch?.vertices)movedPoints(patch.vertices);else view.stale=true}
  normals(mesh,n,patch);queueGeometry(patch?.ranges??null);
}
function queueGeometry(ranges){
  // Never narrow an already queued full upload or lose a previous drag's edits.
  pendingRanges=(dirty&GEOMETRY)&&pendingRanges!==ranges?null:ranges;
  dirty|=GEOMETRY;draw();
}
function refreshStroke(){
  queueGeometry(drag.edits.flush(n,pendingRanges));
  // Steady strokes aim at the surface they started on, which the tree already
  // bounds. Others search a little wider, and widen the boxes only when that
  // slack becomes noticeable against the brush.
  if(!view.tree||view.stale)return;
  (drag.waiting??=growing(Uint32Array,1024)).append(drag.edits.recent);
  if(view.tree.slack>.05*radius()/scale)catchUp();
}
function catchUp(){
  const waiting=drag?.waiting;
  if(waiting?.length){growTree(view.tree,mesh.p,waiting.data.subarray(0,waiting.length));waiting.clear()}
}
// Points of one channel changed outside a brush: undo, redo or a cancel.
function refreshPoints(channel,ids){
  if(channel==='positions'){
    const edits=normalEdits(mesh),count=mesh.mask.length;
    for(let j=0;j<ids.length;j++)if(ids[j]<count)edits.add(ids[j]);
    queueGeometry(edits.flush(n));
    if(edits.whole){view.stale=true;const rest=rests.get(n);if(rest)rest.fresh=false}
    else{movedPoints(edits.recent);syncRest(n,edits.shaded,3)}
  }else{
    const slot=channel==='paint'?3:2,changed=pendingAttributes[slot]??=attributeEdits(mesh.mask.length);
    for(let j=0;j<ids.length;j++)changed.add(ids[j]);
    draw();
  }
  syncRest(mesh[channel],ids,channelWidth[channel]);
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
  surfaceForecast();
  const reason=!$('higher').disabled?'Switch to the highest level.':!levels?`All ${MAX_LEVELS} levels in use.`:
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
  const rules=BRUSHES[brush];
  $('reverseStroke').hidden=regionActive()||!rules.reverse;
  $('steady').hidden=!rules.steady;
  $('brushHelp').hidden=!rules.help;$('brushHelp').textContent=rules.help??'';
  $('pinBorderHelp').hidden=$('pinBorder').hidden=!rules.pins;
  $('polishHelp').hidden=brush!=='Polish';
  if(brush==='Polish')$('polishHelp').textContent=reversed({},brush)?'Fill valleys below the local plane. Turn Reverse off to trim peaks.':'Trim peaks above the local plane. Reverse to fill valleys.';
  $('stayOnPart').hidden=$('frontOnly').hidden=regionActive();
  $('surfaceStroke').hidden=regionActive()||!rules.linked;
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
  view.stale=true;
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
  mesh=data;n=new Float32Array(mesh.p.length);staleRests();
  pendingAttributes.length=0;dirty=MASK|PAINT;
  // Another model may be another size. The eye must never end up inside it.
  focusLens();
  uploadFaces();refresh();controls();
}
// "Before" for one stroke: the live model with one channel at rest.
function strokeBackup(model,channel){return atLevel({...model,[channel]:restOf(model[channel])},model.level)}
// History keeps only the points a stroke really changed, in ascending order.
// `candidates` bounds the search; without it every point is compared.
function strokeStep(channel,rest,candidates=null){
  const live=mesh[channel],width=channelWidth[channel],ids=growing(Uint32Array,256),count=candidates?candidates.length:live.length/width;
  for(let j=0;j<count;j++){
    const v=candidates?candidates[j]:j;
    for(let k=v*width,end=k+width;k<end;k++)if(live[k]!==rest[k]){ids.push(v);break}
  }
  if(!ids.length)return null;
  const list=ids.done();if(candidates)list.sort();
  const values=new live.constructor(width*list.length);
  for(let j=0;j<list.length;j++)for(let k=0;k<width;k++)values[width*j+k]=rest[width*list[j]+k];
  return {channel,ids:list,values,levels:mesh.levels,level:mesh.level};
}
function swapPoints({channel,ids,values}){
  const live=mesh[channel],width=channelWidth[channel];
  for(let j=0;j<ids.length;j++)for(let k=0;k<width;k++){
    const i=width*ids[j]+k,q=width*j+k,old=live[i];live[i]=values[q];values[q]=old;
  }
}
function checkpoint(label,before=snapshot(mesh)){
  if(!before.ids)staleRests();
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
  // Brush steps exchange a few points in place and refresh only those.
  const touched=[];let whole=false,shown=null;
  for(let i=0;i<count;i++){
    const step=from.pop();
    if(step.ids){
      swapPoints(step);
      to.push({...step,levels:mesh.levels,level:mesh.level,edit:currentEdit});
      if(step.level!==mesh.level)whole=true;
      if(step.level!==mesh.level||step.levels!==mesh.levels)mesh=atLevel({...mesh,levels:step.levels},step.level);
      touched.push(step);
    }else{
      // Another model came with its own look and camera. Bring back both.
      const {seen,...next}=step;
      to.push({...mesh,edit:currentEdit,...(seen&&{seen:seenNow()})});mesh=next;whole=true;shown=seen??shown;
    }
    currentEdit=step.edit;
  }
  if(whole)install(mesh);
  else{
    if(recording)armRecording(false);
    for(const {channel,ids} of touched)refreshPoints(channel,ids);
    controls();
  }
  if(shown){({yaw,pitch,zoom,panX,panY}=shown);chooseLens(shown.lens,false);chooseLook(shown.look,false)}
  window.recovery?.changed();
}
const seenNow=()=>({look,lens:lensName,yaw,pitch,zoom,panX,panY});
function replace(data,label){checkpoint(label);past.at(-1).seen=seenNow();install(data);frame();showAsSaved()}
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
      if(drag||preview)return;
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
// On a phone a dialog that works on the model sits under the picture, in the
// room the page keeps for it. Here it learns where that room is.
function seatSheet(dialog){
  dialog.style.setProperty('--seat-top',canvas.getBoundingClientRect().bottom+'px');
  dialog.style.setProperty('--seat-bottom',innerHeight-document.querySelector('main').getBoundingClientRect().bottom+'px');
}
addEventListener('resize',()=>{if($('mixDialog').open)seatSheet($('mixDialog'))});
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
  dialog.showModal();seatSheet(dialog);slider.focus();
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
  if(!preview?.base)return;
  const factors=dimensions.map(input=>{
    input.previousElementSibling.querySelector('output').value=input.value+'%';
    input.style.setProperty('--progress',(input.value-25)/1.75+'%');
    return input.value/100;
  });
  for(let i=0;i<mesh.positions.length;i++) mesh.positions[i]=preview.base.positions[i]*factors[i%3];
  refresh();
}
// Shapes that plugins added, by the name on their button.
const shapeBuilders=new Map();
function addShape(name,build,icon){
  if([...$('shapes').children].some(b=>b.textContent===name))throw Error(`A shape named ${name} already exists.`);
  const button=document.createElement('button'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS('http://www.w3.org/2000/svg','path');
  svg.setAttribute('viewBox','0 0 36 36');path.setAttribute('d',icon);svg.append(path);button.append(svg,name);
  button.onclick=()=>{try{chooseShape(button)}catch(error){notify(error.message,true)}};
  shapeBuilders.set(name,build);$('shapes').append(button);
  return ()=>{shapeBuilders.delete(name);button.remove()};
}
function chooseShape(button){
  const base=shapeBuilders.get(button.textContent)?.()??primitive(button.textContent);
  for(const item of $('shapes').children) item.setAttribute('aria-pressed',item===button);
  preview.kind=button.textContent;preview.base=base;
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
// A built-in shape comes with three levels. A plugin's shape comes with one:
// the finer ones are made by plain splitting when they are asked for.
Array.from($('startLevel').children).forEach((button,level)=>{
  button.onclick=()=>{
    if(!preview?.base||drag)return;
    try{
      while(preview.base.levels.length<=level)preview.base=subdivide(atLevel(preview.base,preview.base.levels.length-1));
    }catch(error){notify(error.message,true);return}
    install(atLevel(snapshot(preview.base),level));previewScale();
  };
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
  preview=null;builderVisible(false);install(scene);frame();showAsSaved();
  if(scene.levels[0].rig){setPartLock(true);$('noSym').click()}
  $('brushes').firstElementChild.click();canvas.focus({preventScroll:true});
  notify(name+' · '+(scene.levels[0].rig?'Choose Animate to pose the figure.':'Undo to return to your sculpt.'));
}
$('figurineExample').onclick=()=>openExample(inkFigurine);
$('stormExample').onclick=()=>openExample(inkStorm);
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
// A look is a way of seeing, not an edit: no undo step, but projects keep it.
// The same three looks sit on the canvas and in the Animate panel.
const lookButtons=[...$('lookSwitch').children,...$('motionLooks').children];
function chooseLook(name,store=true){
  look=LOOKS.includes(name)?name:'Clay';
  for(const b of lookButtons)b.setAttribute('aria-pressed',b.textContent===look);
  if(store)mesh.levels[0].look=look==='Clay'?undefined:look;
  // The room behind the model belongs to the look: a drawing wants lighter paper.
  canvas.closest('section').dataset.look=look;
  draw();
}
for(const button of lookButtons)button.onclick=()=>{
  try{chooseLook(button.textContent)}catch(error){chooseLook('Clay');notify(error.message,true)}
};
// A lens is a way of seeing as well. The canvas and the Animate panel share it.
const lensMenus=[$('lens'),$('motionLens')];
function chooseLens(name,store=true){
  lensName=LENSES[name]?name:'Flat';
  for(const menu of lensMenus)menu.value=lensName;
  if(store)mesh.levels[0].lens=lensName==='Flat'?undefined:lensName;
  focusLens();camera();
}
for(const menu of lensMenus)menu.onchange=()=>chooseLens(menu.value);
// Open a model the way its author left it: look, lens and camera angle.
function showAsSaved(){
  const {view:angles}=mesh.levels[0];
  chooseLook(mesh.levels[0].look,false);chooseLens(mesh.levels[0].lens,false);
  if(angles){[yaw,pitch]=angles;camera()}
}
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
    if(drag||preview)return;
    if(action!=='invert'&&!(solo?solo.all.some(v=>mesh.weights[v]):mesh.weights.some(Boolean)))return;
    checkpoint($(action+'Mask').textContent+' mask');filterMask(mesh,action,solo?.all);controls();dirty|=MASK;draw();
  };
}
function changeLevel(step){
  if(drag||preview)return;
  install(atLevel(mesh,mesh.level+step));
  window.recovery?.changed();
}
$('lower').onclick=()=>changeLevel(-1);
$('higher').onclick=()=>changeLevel(1);
$('divide').onclick=()=>{
  if(drag||preview)return;
  let next;
  try{next=subdivide(mesh);if($('roundSplit').checked)smoothSplit(next)}catch(error){notify(error.message,true);return}
  checkpoint('Subdivide · Level '+(next.level+1));install(next);
};
// Remeshing and reducing start from the finest level and return one level.
const finest=()=>atLevel(mesh,mesh.levels.length-1);
// Surface area from at most 50,000 triangles, enough to predict a count.
function surfaceArea({p,faces}){
  const total=faces.length/3,step=Math.max(1,Math.floor(total/50000));let area=0,seen=0;
  for(let t=0;t<total;t+=step,seen++){
    const a=3*faces[3*t],b=3*faces[3*t+1],c=3*faces[3*t+2],ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
    area+=Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)/2;
  }
  return area*total/seen;
}
function surfaceForecast(){
  if(!$('surfaceTools').open)return;
  const model=finest(),total=model.faces.length/3,cells=Number($('remeshCells').value),parts=meshIslands(mesh).groups.length,fuse=$('fuseParts').checked||parts<2,{rig,locks,layers}=mesh.levels[0];
  // A grid cell on the surface averages three triangles.
  const expected=Math.round(3*surfaceArea(model)/(meshSpan(model.p)/cells)**2/1000)*1000;
  $('remeshCount').value=`≈ ${expected.toLocaleString()} triangles`;$('remeshCells').setAttribute('aria-valuetext',`${cells} cells across, about ${expected.toLocaleString()} triangles`);
  $('fuseLabel').hidden=parts<2;
  $('remesh').disabled=expected>MAX_TRIANGLES||fuse&&!!locks;
  $('remeshHelp').textContent=expected>MAX_TRIANGLES?'Too fine for this model. Choose fewer cells.':fuse&&locks?'Unlock every part before fusing them.':
    fuse&&parts>1&&(rig||layers)?'Fusing makes one shell and removes joints, part names and sculpt layers. Undo restores them.':
    layers?'Even triangles everywhere. Sculpt layers are baked in. Undo restores them.':parts>1&&!fuse?'Even triangles on every part. Names, joints and paint stay. Sheets without an inside stay as they are.':'Even triangles everywhere, on the same shape. Paint and masks stay.';
  const share=Number($('reduceShare').value),goal=Math.max(4,Math.round(total*share/100));
  $('reduceCount').value=`${share}% · ${goal.toLocaleString()} triangles`;$('reduceShare').setAttribute('aria-valuetext',$('reduceCount').value);
  for(const id of ['remeshCells','reduceShare']){const input=$(id);input.style.setProperty('--progress',100*(input.value-input.min)/(input.max-input.min)+'%')}
}
$('surfaceTools').ontoggle=surfaceForecast;
for(const id of ['remeshCells','fuseParts','reduceShare'])$(id).oninput=surfaceForecast;
function rebuildSurface(label,work){
  if(drag||preview||loading)return;
  const model=finest(),run=()=>{
    try{
      const next=work(model);leaveSolo();checkpoint(label);install(next);
      notify(`${label} · ${(model.faces.length/3).toLocaleString()} → ${(next.faces.length/3).toLocaleString()} triangles`);
    }catch(error){notify(error.message,true)}
    loading=false;surfaceForecast();
  };
  loading=true;
  // Large jobs block for a moment. Let the notice appear first.
  if(model.faces.length<600000&&Number($('remeshCells').value)<200)run();
  else{notify(label+'…');requestAnimationFrame(()=>setTimeout(run,0))}
}
$('remesh').onclick=()=>rebuildSurface('Remesh',model=>voxelRemesh(model,{cells:Number($('remeshCells').value),fuse:$('fuseParts').checked||meshIslands(mesh).groups.length<2}));
$('reduce').onclick=()=>rebuildSurface('Reduce',model=>reduceMesh(model,Math.max(4,Math.round(model.faces.length/3*$('reduceShare').value/100))));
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
  $('edgeDistance').disabled=!followSurface;$('elasticMove').disabled=followSurface;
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
$('elasticMove').onclick=()=>{
  const button=$('elasticMove'),enabled=button.getAttribute('aria-pressed')!=='true';button.setAttribute('aria-pressed',enabled);
  controls();notify(enabled?'Elastic Move · Clay squeezes and stretches like flesh, keeping its volume.':'Move stretches only what the brush touches.');
};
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
for(const [name,rules] of Object.entries(BRUSHES))addBrush(name,rules);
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
  if(drag||preview)return;
  if(solo&&mesh.levels[0].locks?.[solo.id]){notify('This part is locked. Unlock it in Island.',true);return}
  const ids=solo?.all??unlockedVertices(mesh,true),before=snapshot(mesh);
  paintDab(mesh,pigment,erase?-1:1,null,1,undefined,1,null,ids?()=>ids:null);
  if(mesh.paint.every((v,i)=>v===before.paint[i])) return;
  checkpoint(erase?'Clear paint':'Fill paint',before);dirty|=PAINT;draw();controls();
}
$('fillPaint').onclick=()=>fillPaint(false);
$('clearPaint').onclick=()=>fillPaint(true);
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
for(const [id,name] of [['stampAngle','stamp rotation'],['moveCore','Move core'],['layerHeight','layer height'],['radius','radius'],['power','strength'],['stabilize','stabilizer']]){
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
const sliderUnits={stampAngle:'°',moveCore:'% of radius',layerHeight:'% of radius',power:'%',radius:' px',stabilize:' px',copies:''};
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
  if(e.target.closest('.fineControl')&&e.target.id!=='stampAngle')editStrokeField(e.target.id);
  if(e.target.matches('input[type=range]'))sliders(e.target);
};
function hit(x,y,selection,reference=null,viewport=canvas){
  // Steady strokes aim at the surface they started on, not the raised one.
  const p=reference?.before.p||mesh.p,faces=solo?.faces||mesh.faces;
  if(!reference&&drag?.load)catchUp();
  return pick({p,faces},rotation,(x-viewport.clientWidth/2-panX)/scale,(viewport.clientHeight/2+panY-y)/scale,surface(),selection,lens);
}
// Project secondary brush centers once per frame instead of per pen sample.
let guideQueued=false;
function showCopies(){
  guideQueued=false;
  const layer=$('echoes'),ring=$('ring');
  layer.hidden=true;
  if(ring.hidden||!pointer||symmetry.matrices.length<2||(regionActive()&&maskShape==='Island'))return;
  const center=hit(parseFloat(ring.style.left),parseFloat(ring.style.top),null,drag?.load?drag:null);
  if(!center)return;
  layer.hidden=false;
  for(let j=1;j<symmetry.matrices.length;j++){
    const [u,v]=seen(...mapped(symmetry.matrices[j],center));
    const dot=layer.children[j-1];
    dot.style.left=canvas.clientWidth/2+panX+scale*u+'px';
    dot.style.top=canvas.clientHeight/2+panY-scale*v+'px';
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
const erasable=tool=>trait(tool,'erases');
function reversed(e,tool){
  if(penEraser(e)&&erasable(tool))return true;
  const latched=!e.ctrlKey&&!reverseStroke.hidden&&reverseStroke.getAttribute('aria-pressed')==='true';
  return trait(tool,'reverse')&&!!e.altKey!==latched;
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
// Even a gentle Pull should hold on; full strength never lets go.
const pullGrip=power=>1-(1-Math.min(1,power))**3;
function stamp(center,e,delta,pressure=strokePressure(e)){
  const power=pressure*Number($('power').value)/100;
  if(drag.log){
    const slot=drag.tool==='Paint'?3:2;
    drag.attribute=pendingAttributes[slot]??=attributeEdits(mesh.mask.length);
  }
  // With force on size, light contact narrows the footprint, not the height.
  const size=$('pressureSize').checked&&e.pointerType==='pen'&&!drag.grabbed?.35+.65*pressure:1,reach=radius()/unitAt(center)*size;
  if(drag.tool==='Paint')paintDab(mesh,pigment,power*drag.sign,center,reach,symmetry,falloff,null,drag.indexForStroke,drag);
  else{
    const width=drag.fixedRadius||reach;drag.reach=drag.fixedRadius&&!drag.grabbed?width*size:width;
    let farthest=0;
    if(trait(drag.tool,'settles')){
      // One pass moves a bump by a share of one edge, so finer meshes need
      // more passes for the same result under the brush.
      const stamps=symmetry.matrices.map(m=>mapped(m,center)),near=drag.indexForStroke(stamps,width).slice(),lookup=()=>near;
      lookup.owner=drag.indexForStroke.owner;
      const across=Math.sqrt(near.length/(Math.PI*stamps.length)),passes=Math.max(1,Math.min(near.length>60000?4:12,Math.round((across/11)**1.5)));
      for(let i=0;i<passes;i++)farthest+=dab(mesh,n,drag.tool,center,width,power,symmetry,null,falloff,null,lookup,drag);
    }else if(drag.tool==='Pull'){
      farthest=dab(mesh,n,'Pull',center,width,pullGrip(power),symmetry,delta,falloff,null,drag.indexForStroke,drag);
      // Even out what the pull stretched, or a long strand runs out of points.
      const passed=center.map((v,k)=>v+delta[k]*pullGrip(power));
      for(let i=0;i<2;i++)farthest+=dab(mesh,n,'Relax',passed,1.15*width,.6,symmetry,null,falloff,null,drag.indexForStroke,drag);
    }else farthest=dab(mesh,drag.baseNormals||n,drag.tool,center,width,power*drag.sign,symmetry,delta,falloff,null,drag.indexForStroke,drag);
    // The next dab may come before the boxes catch up. Search a little wider.
    if(drag.edits&&!drag.load&&view.tree)view.tree.slack+=farthest;
  }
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
    if(trait(tool,'pins'))drag.pinBorder=$('pinBorder').getAttribute('aria-pressed')==='true';
    drag.shift=BRUSHES[tool]?.shift;
    // Paint reaches hidden finer levels too, so it searches the finest cage.
    const target=tool==='Stamp'?stampTarget:tool,hidden=target==='Paint'&&mesh.level<mesh.levels.length-1;
    const geometry=target!=='Paint'&&target!=='Mask',points=hidden?mesh.weights.length:mesh.mask.length;
    let keep=null,members=null;
    if(partLock||solo||locks){
      const {groups,labels}=meshIslands(mesh),id=labels[selection.vertex];
      if(target!=='Mask'&&locks?.[id]){
        drag=null;notify(`Part ${id+1} is locked. Unlock it in Island.`,true);return;
      }
      if((partLock||solo)&&groups.length>1){
        drag.partPatch=islandPatch(mesh,id);members=hidden?groups[id]:drag.partPatch.vertices;
        drag.surface={id,labels};keep=v=>labels[v]===id;
      }else if(locks&&target!=='Mask'){
        drag.surface={locks,labels};keep=v=>!locks[labels[v]];
      }
    }
    drag.channel=target==='Paint'?'paint':target==='Mask'?'weights':'positions';
    drag.before=strokeBackup(mesh,drag.channel);
    drag.pressure=strokePressure(e);showForce(e);
    drag.lastX=e.clientX;drag.lastY=e.clientY;
    if(frontOnly){
      // Freeze facing once, so changing normals cannot switch sides mid-stroke.
      let facing=restOf(n),places=mesh.p;const own=keep,[,,x,,,y,,,z]=rotation;
      if(hidden){
        const fine=atLevel(mesh,mesh.levels.length-1);places=fine.p;
        facing=new Float32Array(fine.p.length);normals(fine,facing);
      }
      // Through a lens, front means facing the eye, not facing the screen.
      const eye=lens?unrotate(rotation,0,0,1/lens):null;
      drag.frontOnly=true;keep=eye?v=>(!own||own(v))&&facing[3*v]*(eye[0]-places[3*v])+facing[3*v+1]*(eye[1]-places[3*v+1])+facing[3*v+2]*(eye[2]-places[3*v+2])>0:
        v=>(!own||own(v))&&facing[3*v]*x+facing[3*v+1]*y+facing[3*v+2]*z>0;
    }
    const tree=hidden?plantTree(mesh.positions,mesh.levels.at(-1).faces):surface();
    // Flood fills need the eligible points spelled out. Other strokes ask.
    const listed=()=>{
      if(!keep)return null;
      if(members&&!frontOnly)return members;
      const ids=[];for(let j=0,count=members?.length??points;j<count;j++){const v=members?members[j]:j;if(keep(v))ids.push(v)}
      return ids;
    };
    drag.indexForStroke=(stamps,reach)=>nearPoints(tree,stamps,reach,keep);
    if(!geometry)drag.log=pointLog(points);
    if(tool==='Stamp'){beginStamp();return}
    if(trait(tool,'steady')&&$('steady').getAttribute('aria-pressed')==='true'){
      drag.load=new Float32Array(mesh.mask.length);
      drag.spacing=Math.max(1,radius()*Math.min(14,Number($('spacing').value))/100);
    }
    if(tool==='Move'||tool==='Layer'||drag.load)drag.fixedRadius=radius()/unitAt(center);
    drag.grabbed=tool==='Move'||undefined;
    if(tool==='Move'){
      drag.mode=moveMode;drag.gain=moveGain();drag.core=Number($('moveCore').value)/100;
      if(normalMove){
        const axis=[0,1,2].map(k=>sampleTriangle(selection,n,3,k)),length=Math.hypot(...axis);
        drag.contactNormal=length>1e-8?axis.map(x=>x/length):unrotate(rotation,0,0,1);
        if(moveMode==='moveNormal')drag.normal=drag.contactNormal;
      }
      drag.edgeDistance=edgeMode;
      drag.elastic=!followSurface&&$('elasticMove').getAttribute('aria-pressed')==='true';
      const caught=drag.fixedRadius*(drag.elastic?ELASTIC_REACH:1);
      drag.ids=followSurface?
        connectedMove(mesh.p,center,drag.fixedRadius,symmetry,listed(),drag,mesh.faces,[selection.vertex,selection.b,selection.c]):
        moveSelection(mesh.p,center,caught,symmetry,nearPoints(tree,symmetry.matrices.map(m=>mapped(m,center)),caught,keep).slice().sort(),drag);
      // Bound shading to the frozen selection's one-ring where that is smaller.
      drag.patch=normalPatch(mesh,drag.ids)??drag.partPatch??null;
    }
    if(tool==='Layer'||drag.load){drag.base=drag.before.p;drag.baseNormals=restOf(n)}
    if(tool==='Layer'){
      drag.peak=new Float32Array(mesh.mask.length);drag.height=Number($('layerHeight').value)/100;
    }
    if(linked){
      drag.surface=Object.assign(selection,drag.surface);
      drag.indexForStroke=surfaceDabs(hidden?mesh.positions:drag.base||mesh.p,
        hidden?mesh.levels.at(-1).faces:mesh.faces,listed(),selection,hidden?meshIslands(mesh):null,tree);
    }
    if(geometry&&tool!=='Move')drag.edits=normalEdits(mesh,drag.partPatch);
    if(tool!=='Move'&&tool!=='Pull'&&drag.pressure>0){stamp(center,e);if(drag.edits)refreshStroke()}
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
    const power=$('power').value,size=radius(),angle=$('stampAngle').value;
    if(angle===drag.stampAngle&&x===drag.stampX&&y===drag.stampY&&force===drag.pressure&&power===drag.power&&size===drag.stampSize&&
       drag.stampGroup===symmetry&&drag.stampScale===scale&&drag.stampRotation===rotation&&drag.stampColor===pigment){
      $('ring').style.left=drag.x+'px';$('ring').style.top=drag.y+'px';return;
    }
    drag.stampAngle=angle;drag.stampRotation=rotation;drag.stampColor=pigment;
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
    const unit=unitAt(drag.center),u=depth||drag.mode==='moveVertical'?0:dx*drag.gain/unit,v=drag.mode==='moveHorizontal'?0:-dy*drag.gain/unit;
    drag.pressure=force;drag.lastX=e.clientX;drag.lastY=e.clientY;
    stamp(drag.center,e,drag.normal?drag.normal.map(x=>x*v):unrotate(rotation,u,depth?0:v,depth?v:0),force);refresh(false,drag.patch);return;
  }else if(drag.tool==='Pull'){
    // The grip moves with the pointer, so clay can leave the body behind it.
    const length=Math.hypot(dx,dy),steps=Math.min(48,Math.ceil(length/Math.max(2,.2*radius())));
    for(let i=1;i<=steps;i++){
      const unit=unitAt(drag.center),pressure=drag.pressure+(force-drag.pressure)*i/steps,step=unrotate(rotation,dx/steps/unit,-dy/steps/unit,0);
      if(pressure>0)stamp(drag.center,e,step,pressure);
      const grip=pullGrip(pressure*Number($('power').value)/100);
      drag.center=drag.center.map((v,k)=>v+step[k]*grip);
    }
    drag.x=x;drag.y=y;drag.pressure=force;
    return steps>0;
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
    if(drag.load)drag.flow=Math.min(1,spacing/(drag.fixedRadius*unitAt(drag.center)*.14));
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
  const {before,tool,sign,imprint,ids,fixedRadius,channel,edits,log,patch}=drag;drag=null;
  $('ring').style.removeProperty('--force');
  if(imprint)sliders();
  else if(fixedRadius)$('ring').style.width=$('ring').style.height=radius()*2+'px';
  $('guide').hidden=true;
  if(e.type==='pointerup'){
    cursor(e);
    if(e.pointerType==='keyboard'&&before)showForce(e);
  }
  if(!before){draw();return}
  // Only these points can differ from the resting copy.
  const rest=before[channel],touched=ids??edits?.moved??log.ids;
  if(e.type==='pointercancel'){
    const live=mesh[channel],width=channelWidth[channel];
    for(let j=0;j<touched.length;j++)for(let k=touched[j]*width,end=k+width;k<end;k++)live[k]=rest[k];
    if(recording==='once')armRecording(false);
    refreshPoints(channel,touched);controls();return;
  }
  const coarse=channel!=='paint'&&mesh.level<mesh.levels.length-1;
  let step=strokeStep(channel,rest,touched);
  if(step&&coarse){propagate(mesh,before);step=strokeStep(channel,rest)}
  // Bring the resting copies up to date with what the stroke left behind.
  function settle(){
    if(channel==='positions'){
      if(edits?.whole||!edits&&!patch?.vertices){const own=rests.get(n);if(own)own.fresh=false}
      else syncRest(n,edits?edits.shaded:patch.vertices,3);
      movedPoints(edits?edits.moved.slice():touched);
    }
    syncRest(mesh[channel],step?step.ids:touched,channelWidth[channel]);
  }
  if(!step){settle();return}
  const label=imprint?`Stamp ${imprint.name} · ${tool}`:`${tool} · Level ${mesh.level+1}`;
  let edit=`${sign<0?'− ':''}${label}`;
  if(recording&&channel==='positions'){
    const multiple=recording==='series';
    if(!multiple)armRecording(false);
    const name=seriesLayer?.name||`${multiple?'Study':imprint?'Stamp':tool} · ${(mesh.levels[0].layers?.length||0)+1}`;
    try{
      const layer=recordLayer(mesh,rest,name,step.ids,seriesLayer);
      if(multiple)seriesLayer=layer;
    }
    catch(error){swapPoints(step);refreshPoints(channel,step.ids);controls();notify(`Stroke cancelled: ${error.message}`,true);return}
    edit=`Record · ${name}`;
    if(!multiple)notify(`Recorded ${name} at 100% · Adjust in History`);
  }
  settle();checkpoint(edit,step);controls();warmUp();
};
function zoomAt(factor,x=0,y=0){
  if(drag)return;
  const ratio=Math.min(25,Math.max(.08,zoom*factor))/zoom;
  panX=x-(x-panX)*ratio;panY=y-(y-panY)*ratio;
  zoom*=ratio;camera();
}
function brushDetail(){return brush==='Move'?'moveCore':brush==='Layer'?'layerHeight':''}
function announceBrushField(slider,deferred=false){
  const name={stampAngle:'Rotation',moveCore:'Core',layerHeight:'Height',radius:'Radius',power:'Strength',stabilize:'Stabilizer'}[slider.id];
  $('status').textContent=`${brush} · ${name} ${slider.getAttribute('aria-valuetext')}${deferred?' · next stroke':''}`;
}
let wheelField='',wheelRemainder=0,wheelTime=0;
canvas.onwheel=e=>{
  e.preventDefault();
  // Trackpads send pinches as Ctrl + wheel, so plain scrolling can orbit.
  if($('wheelMode').value==='orbit'&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){
    if(!drag){yaw-=e.deltaX*.005;pitch-=e.deltaY*.005;camera()}
    return;
  }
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
// `action` adds one button, such as a way back from a discarded change.
function notify(message,error=false,action=null){
  clearTimeout(noticeTimer);
  const notice=$('notice'),button=$('noticeAction');$('noticeText').textContent=message;notice.hidden=false;
  notice.classList.toggle('error',error);
  button.hidden=!action;button.textContent=action?.label??'';button.onclick=action?()=>{notice.hidden=true;action.run()}:null;
  noticeTimer=setTimeout(()=>notice.hidden=true,action?12000:error?6500:3000);
}
// Every export button and the part menu come from the format table.
function exportGeometry(data,format){
  const name=(data.levels[0].name||'Sculpt')+format.suffix;
  try{download(name,format.write(data,{base:clay}));notify('Download requested · '+name)}
  catch(error){notify('Export failed · '+error.message,true)}
}
function offerFormat(format){
  const list=[];
  if(!format.whole&&format.write){
    const button=document.createElement('button'),name=document.createElement('strong'),use=document.createElement('span'),suffix=document.createElement('small');
    button.id=format.button;name.textContent=format.title;use.textContent=format.use??'';suffix.textContent=format.suffix;
    button.append(name,use,suffix);$('exportList').append(button);list.push(button);
  }
  if(!format.write)return list;
  $(format.button).onclick=()=>exportGeometry(mesh,format);
  const option=new Option(format.whole?'Project · '+format.suffix:format.suffix.slice(1).toUpperCase(),format.suffix);
  $('partFormat').add(option);list.push(option);return list;
}
for(const format of Object.values(MODEL_FORMATS))offerFormat(format);
// One more row in the table, with everything that lists formats. Returns the way out.
function addFormat(key,format){
  MODEL_FORMATS[key]=format;
  const list=offerFormat(format),accept=$('file').accept;
  if(format.read)$('file').accept=accept+',.'+key;
  return ()=>{delete MODEL_FORMATS[key];for(const item of list)item.remove();$('file').accept=$('file').accept.replace(new RegExp(`,\\.${key}(?=,|$)`),'')};
}
const importDialog=$('importDialog');
let pendingImport=null,sewnImport=null,loading=false;
importDialog.onsubmit=e=>{
  if(e.submitter?.value==='import'&&pendingImport){
    const data=sewnImport&&$('joinPoints').checked?sewnImport:pendingImport;
    if(!$('keepColors').checked)data.paint.fill(0);
    delete data.owners;
    if($('keepBoth').checked&&!$('bothOption').hidden){addSculpt(data);return}
    replace(data,'Import · '+data.levels[0].name);notify('Mesh imported · '+mesh.levels[0].name);
  }
};
// The word that it closed arrives a moment later. By then the next model may be on review.
importDialog.onclose=()=>{if(!importDialog.open)pendingImport=sewnImport=reviewed=null};
// The import is put aside. What is picked joins the scene, and the import comes back whole.
$('addFiles').onclick=()=>{const scene=reviewed;importDialog.close('cancel');awaited=scene;$('file').click()};
function reviewImport(data,format='obj'){
  const {title,about,seams}=MODEL_FORMATS[format],{joined,model}=data.levels[0].rig?{joined:0}:joinSeams(data);
  pendingImport=data;sewnImport=joined?model:null;
  $('importFormat').textContent=title;$('importAbout').textContent=about;
  $('repairNote').hidden=!data.skippedFaces;
  $('repairNote').textContent=data.skippedFaces?`Skipped ${data.skippedFaces.toLocaleString()} ${data.skippedFaces===1?'face':'faces'} with repeated corners. Cancel to keep the original sculpt.`:'';
  const rig=data.levels[0].rig,notes=[...(rig?[`Editable animation · ${rig.joints.length} joints. Open Animate after import.`]:data.instances>1?[`${data.instances} objects in the scene.`]:[]),...(data.notes??[])];
  $('importNotes').replaceChildren(...notes.map(text=>{const item=document.createElement('li');item.textContent=text;return item}));$('importNotes').hidden=!notes.length;
  $('colorOption').hidden=!data.paint.some(Boolean);$('keepColors').checked=true;
  $('joinOption').hidden=!joined;$('joinPoints').checked=!!seams&&!data.own;$('joinCount').textContent=joined.toLocaleString();
  // A scene that opened in part offers to fetch the files it lacks.
  $('addFiles').hidden=!(data.missing?.length&&reviewed);
  $('joinPoints').onchange=()=>{$('vertexCount').value=(joined&&$('joinPoints').checked?model:data).mask.length.toLocaleString()};
  $('bothOption').hidden=!past.length;$('keepBoth').checked=adding;adding=false;
  $('importName').textContent=data.levels[0].name+'.'+format;
  $('joinPoints').onchange();
  $('triangleCount').value=(data.faces.length/3).toLocaleString();
  importDialog.showModal();
}
// Another sculpt joins the one on screen, as one undo step.
let adding=false;
function addSculpt(data){
  const name=data.levels[0].name||'Sculpt';
  try{
    const scene=combine(finest(),data);
    leaveSolo();checkpoint('Add · '+name);past.at(-1).seen=seenNow();install(scene);frame();notify(`Added · ${name}. Both keep their parts${scene.levels[0].rig?', joints and clips':''}.`);
  }catch(error){notify(error.message,true)}
}
$('file').oncancel=()=>{adding=false;awaited=null};
const extension=name=>name.split('.').pop().toLowerCase();
const formatFor=name=>Object.keys(MODEL_FORMATS).find(key=>key!=='clay'&&MODEL_FORMATS[key].read&&(key===extension(name)||MODEL_FORMATS[key].also?.includes(extension(name))));
const isProject=name=>/\.clay(\.obj)?$/i.test(name);
// ClayMaker's own files, projects and recipes, open straight away. Null means
// the file came from another program and is reviewed first.
function openOwn(name,bytes){
  if(isRecipe(bytes))return readRecipe(bytes);
  const start=asText(bytes.subarray(0,64)).trim();
  if(!isProject(name)&&!start.startsWith('# Claymaker')&&(!start.startsWith('{')||extension(name)==='gltf'))return null;
  try{return decode(bytes)}catch{throw Error('Invalid Claymaker project. Check the original file.')}
}
// A scene that waits for the files it builds on, while the file picker is open.
// `reviewed` is the scene whose import is on screen, in case it asks for more files.
let awaited=null,reviewed=null;
// `others` are files dropped along with it: materials, pictures and .bin data.
async function openModel(file,others=[]){
  if(!file||loading||drag||preview||document.querySelector('dialog[open]'))return;
  loading=true;
  try{
    if(file.size>MAX_FILE_BYTES)throw Error(`File exceeds the ${Math.round(MAX_FILE_BYTES/1e6)} MB limit.`);
    if(file.size>2e7)notify(`Opening ${file.name}…`);
    const bytes=new Uint8Array(await file.arrayBuffer()),companions={};
    for(const other of others)companions[other.name]=new Uint8Array(await other.arrayBuffer());
    if(preview||drag){notify('Finish the current edit, then reopen the file.',true);return}
    const own=openOwn(file.name,bytes),format=formatFor(file.name);
    let data=own;
    if(!own){
      if(!format)throw Error(OPENABLE);
      data=MODEL_FORMATS[format].read(bytes,companions);
      if(data.textures)await bakeTextures(data);
    }
    const recipe=isRecipe(bytes),name=recipe&&data.levels[0].name!=='Recipe'?data.levels[0].name:file.name.replace(/(\.clay|\.recipe)?\.[^.]+$/i,'')||'Sculpt';
    data.levels[0].name=name;
    if(own&&adding){adding=false;addSculpt(data)}
    else if(own){
      const both=past.length?{label:'Keep both',run(){if(mesh===data||currentEdit==='Open · '+name){$('undo').click();addSculpt(data)}}}:null;
      replace(data,'Open · '+name);notify(`${recipe?'Built from the recipe':'Opened'} · ${name}`,false,both);
    }
    else{reviewed={file,others};reviewImport(data,format)}
  }catch(error){
    // A scene that lacks files offers to fetch them. What is picked then joins what was opened.
    notify(error.message,true,error.missing?.length?{label:'Add its files',run(){awaited={file,others};$('file').click()}}:null);
  }
  finally{loading=false}
}
const OPENABLE='Choose a project, recipe, FBX, GLB, glTF, USD, OBJ, OFF, STL or PLY file.';
// One model at a time. Anything else in the drop belongs to it.
function openFiles(files){
  const list=[...files];
  if(list.length===1&&extension(list[0].name)==='js'){reviewPlugin(list[0]);return}
  const models=list.filter(f=>isProject(f.name)||formatFor(f.name)||extension(f.name)==='json');
  if(models.length>1&&models.every(f=>formatFor(f.name)==='usd')){
    // A USD scene may come as several files. The scene is the one no other builds on.
    Promise.all(models.map(async f=>[f.name,new Uint8Array(await f.arrayBuffer())])).then(named=>{
      const scene=usdRootOf(Object.fromEntries(named)),file=models.find(f=>f.name===scene);
      openModel(file,list.filter(f=>f!==file));
    }).catch(error=>notify(error.message,true));
    return;
  }
  if(models.length!==1){notify(models.length?'Drop one model at a time. Its .mtl, .bin and pictures may come along, and the files a USD scene builds on.':OPENABLE,true);return}
  openModel(models[0],list.filter(f=>f!==models[0]));
}
$('openFile').onclick=()=>{awaited=null;$('file').click()};
$('file').onchange=e=>{
  const files=[...e.target.files],scene=awaited;e.target.value='';awaited=null;
  if(scene)openModel(scene.file,[...scene.others,...files]);else openFiles(files);
};
// Copy a recipe out of an AI chat, or files out of a folder, and paste.
addEventListener('paste',e=>{
  if(e.target.matches?.('input,textarea')||document.querySelector('dialog[open]')||drag||loading)return;
  const text=e.clipboardData.getData('text').replace(/^\s*```\w*\s*|\s*```\s*$/g,''),{files}=e.clipboardData,recipe=!files.length&&isRecipe(new TextEncoder().encode(text));
  if(!files.length&&!recipe)return;
  e.preventDefault();if(!$('builder').hidden)finishPreview(false);
  if(recipe)openModel(new File([text],'Pasted.recipe.json'));else openFiles(files);
});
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
  openFiles(e.dataTransfer.files);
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
  const action=(e.ctrlKey||e.metaKey)?({z:e.shiftKey?'redo':'undo',y:'redo',i:'invertMask',s:'save',o:'openFile',d:'divide'})[key]:({i:'islandShape',v:'maskVisibility',x:'sym',y:'symY',z:'symZ',t:'transform',f:'frame',h:'focusMode',j:$('inspector').classList.contains('review')?'sculptMode':'historyMode',l:$('inspector').classList.contains('studio')?'sculptMode':'studioMode',w:'wire',k:'nextLook',1:'front',3:'side',5:'isoView',7:'topView',d:e.shiftKey?'lower':'higher'})[key];
  const wanted=!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&Object.keys(BRUSHES).find(name=>BRUSHES[name].key===key);
  if(wanted){e.preventDefault();if(!drag&&!e.repeat)[...$('brushes').children].find(b=>b.textContent===wanted).click();return}
  if(action==='nextLook'){e.preventDefault();if(!e.repeat)$('lookSwitch').children[(LOOKS.indexOf(look)+1)%3].click();return}
  if(action){e.preventDefault();if(!drag&&!e.repeat) $(action).click()}
  if(key==='r'&&e.target===canvas&&brush==='Stamp'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
    e.preventDefault();
    if(drag&&(!drag.imprint||drag.id!==-1))return;
    const slider=$('stampAngle'),angle=Number(slider.value)+(e.shiftKey?-15:15);
    slider.value=angle>180?angle-360:angle< -180?angle+360:angle;
    sliders(slider);
    if(drag)canvas.onpointermove(keyPointer(e,'pointermove'));
    announceBrushField(slider);return;
  }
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
