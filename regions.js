'use strict';
// Screen-space selection uses a separate canvas so guides never enter PNGs
// or recovery thumbnails. Only the completed shape changes the mesh.
const outline=$('outline'),ink=outline.getContext('2d',{willReadFrequently:true});
for(const button of $('maskShapes').children){
  button.onclick=()=>{
    if(brush!=='Mask'||navMode!=='Draw')$('maskBrush').click();
    maskShape=button.textContent;
    for(const item of $('maskShapes').children)item.setAttribute('aria-pressed',item===button);
    controls();
  };
}
for(const button of $('maskOp').children){
  button.onclick=()=>{
    subtractMask=button.textContent==='Subtract';
    for(const item of $('maskOp').children)item.setAttribute('aria-pressed',item===button);
    controls();
  };
}
$('maskVisibility').onclick=()=>{maskVisible=!maskVisible;controls();draw()};
const partNumber=$('partNumber');
const partResults=$('partResults'),partSearch=$('partSearch'),partName=$('partName');
let catalogBase,catalogGroups,catalog,previousQuery;
function listParts(){
  if(!$('partBrowser').open)return;
  const base=mesh.levels[0],{groups}=meshIslands(mesh);
  if(base!==catalogBase||groups!==catalogGroups){
    if(catalogGroups&&groups!==catalogGroups)partSearch.value='';
    catalogBase=base;catalogGroups=groups;previousQuery=null;
    // Seeds increase in vertex order, so scan the sorted binding runs once.
    let row=0;
    catalog=groups.map(([seed],i)=>{
      const rig=base.rig;
      if(rig)while(rig.runs[row][0]<=seed)row++;
      const joint=rig?.joints[rig.runs[row][1]][0],name=base.partNames?.[i];
      const label=`${i+1} · ${base.locks?.[i]?'Locked · ':''}${name||joint||'Part'}`;
      return {label,search:(label+' '+(joint||'')).toLowerCase()};
    });
  }
  const query=partSearch.value.trim().toLowerCase();
  if(previousQuery!==query){
    previousQuery=query;const options=[];let matches=0;
    catalog.forEach(({label,search},i)=>{
      if(!search.includes(query))return;
      matches++;
      if(options.length<100){const option=new Option(label,i);option.title=label;options.push(option)}
    });
    partResults.replaceChildren(...options);partResults.disabled=!matches;
    $('matchCount').value=matches>100?`100 / ${matches}`:matches.toLocaleString();
  }
  partResults.value=partNumber.valueAsNumber-1;
}
$('partBrowser').ontoggle=listParts;
partSearch.oninput=listParts;
partResults.onchange=()=>{
  if(partResults.selectedIndex<0)return;
  partNumber.value=Number(partResults.value)+1;showPartSize();
};
$('renamePart').onclick=()=>{
  const id=partNumber.valueAsNumber-1,{groups}=meshIslands(mesh),name=partName.value.trim();
  if(drag||preview||!groups[id]||name.length>48||/[\x00-\x1f]/.test(name))return;
  const levels=mesh.levels.slice(),base=levels[0],partNames=base.partNames?.slice()||Array(groups.length).fill('');
  if(partNames[id]===name)return;
  checkpoint(`Rename part ${id+1}`);partNames[id]=name;
  levels[0]={...base,partNames:partNames.some(Boolean)?partNames:undefined};
  mesh.levels=levels;controls();notify(`Part ${id+1} · ${name||'Automatic name'}`);
};
partName.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('renamePart').click()}};
$('framePart').onclick=()=>{
  const id=partNumber.valueAsNumber-1;
  if(drag||preview||!meshIslands(mesh).groups[id])return;
  const {x,y,span}=sheetBounds(mesh.p,rotation,islandPatch(mesh,id).vertices,lens);
  zoom=Math.min(25,2/Math.max(.01,span));camera();
  panX=-scale*x;panY=scale*y;draw();
  notify(`Part ${id+1} framed · F for full sculpt`);
};
// Keep the editable assembly intact. Only the viewport and brush scope
// switch to the selected component's original vertex indices.
function leaveSolo(){
  if(!solo||drag)return;
  ({yaw,pitch,panX,panY,zoom}=solo.camera);
  solo=null;uploadFaces();camera();
}
$('exitSolo').onclick=()=>{
  leaveSolo();controls();canvas.focus({preventScroll:true});notify('All parts visible.');
};
$('soloPart').onclick=()=>{
  if(drag||preview)return;
  if(solo){$('exitSolo').click();return}
  const id=partNumber.valueAsNumber-1,all=meshIslands(mesh).groups[id];
  if(!all)return;
  const {vertices,offsets}=islandPatch(mesh,id),faces=new Uint32Array(offsets.length*3);
  let j=0;
  for(const offset of offsets)for(let k=0;k<3;k++)faces[j++]=mesh.faces[offset+k];
  const front=sheetBounds(mesh.p,viewMatrix(0,0),vertices);
  const pivot=[front.x,front.y,sheetBounds(mesh.p,viewMatrix(Math.PI/2,0),vertices).x];
  solo={id,source:mesh.faces,vertices,all,faces,pivot,camera:{yaw,pitch,panX,panY,zoom}};
  $('exitSolo').textContent=`Exit Solo · Part ${id+1}`;
  uploadFaces();$('framePart').click();$('brushes').firstElementChild.click();canvas.focus({preventScroll:true});
  notify(`Solo · Part ${id+1}. Escape shows all parts.`);
};
function updatePartControls(){
  const {groups}=meshIslands(mesh);
  $('islandExample').hidden=groups.length!==1;
  $('partExport').hidden=groups.length===1;
  partNumber.max=groups.length;
  if(!partNumber.value||!partNumber.validity.valid)partNumber.value=1;
  $('partCount').value='of '+groups.length.toLocaleString();
  showPartSize();
}
for(const finish of PART_FINISHES)$('partFinish').add(new Option(finish));
$('partFinish').onchange=()=>{
  const id=partNumber.valueAsNumber-1,{groups}=meshIslands(mesh);
  if(drag||preview||!groups[id])return;
  const levels=mesh.levels.slice(),base=levels[0],finishes=base.finishes?.slice()||Array(groups.length).fill('Matte');
  finishes[id]=$('partFinish').value;checkpoint(`Finish part ${id+1} · ${finishes[id]}`);
  levels[0]={...base,finishes:finishes.some(f=>f!=='Matte')?finishes:undefined};
  mesh.levels=levels;controls();draw();
  notify(look==='Clay'?'Finish saved. Choose Anime or Studio to see it.':`Part ${id+1} · ${finishes[id]}`);
};
// Binding runs use exclusive vertex ends. Match the catalog's first vertex.
function partJoint(rig,vertex){
  let lo=0,hi=rig.runs.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(rig.runs[mid][0]<=vertex)lo=mid+1;else hi=mid}
  return rig.runs[lo][1];
}
function changeLocks(clear){
  if(drag||preview)return;
  const levels=mesh.levels.slice(),base=levels[0],id=partNumber.valueAsNumber-1;
  const locks=base.locks?.slice()||Array(meshIslands(mesh).groups.length).fill(false);
  if(clear)locks.fill(false);
  else if(id in locks)locks[id]=!locks[id];else return;
  const label=clear?'Unlock all parts':`${locks[id]?'Lock':'Unlock'} part ${id+1}`;
  checkpoint(label);levels[0]={...base,locks:locks.some(Boolean)?locks:undefined};
  mesh.levels=levels;controls();notify(label);
  if(clear)$('lockPart').focus();
}
$('lockPart').onclick=()=>changeLocks(false);
$('unlockParts').onclick=()=>changeLocks(true);
function showPartSize(){
  const id=partNumber.valueAsNumber-1,group=meshIslands(mesh).groups[id];
  // Another part ends Solo. The count and the status line told of Solo, so they are read again.
  if(solo&&id!==solo.id){leaveSolo();if(!solo)controls()}
  $('soloPart').disabled=!group||Number(partNumber.max)<2;
  $('soloPart').setAttribute('aria-pressed',!!solo);
  $('soloPart').textContent=solo?'Exit Solo':group?`Solo part ${id+1}`:'Solo selected';
  listParts();
  const rig=mesh.levels[0].rig,inspect=$('inspectJoint');
  inspect.hidden=!rig||!group;
  if(!inspect.hidden){
    const bone=partJoint(rig,group[0]);
    inspect.dataset.joint=bone;inspect.textContent='Inspect · '+rig.joints[bone][0];
  }
  partName.value=mesh.levels[0].partNames?.[id]||'';
  $('partFinish').value=mesh.levels[0].finishes?.[id]||'Matte';$('partFinish').disabled=!group;
  partName.disabled=$('renamePart').disabled=$('framePart').disabled=!group;
  $('partSize').value=group?group.length.toLocaleString()+' points · all levels':'Choose a valid part';
  const fits=!!group&&partCapacity(mesh,id);
  $('duplicatePart').disabled=!fits;
  $('copyDirection').disabled=!fits;
  $('duplicatePart').textContent=group?`Duplicate part ${id+1}`:'Duplicate';
  const locks=mesh.levels[0].locks,locked=!!locks?.[id];
  const added=group?3*islandPatch(mesh,id).offsets.length:0;
  const reason=!group?'Select a part.':locked?'Unlock this part first.':mesh.levels.length>=MAX_LEVELS?`All ${MAX_LEVELS} levels in use.`:
    mesh.level!==mesh.levels.length-1?'Switch to the highest level first.':mesh.faces.length/3+added>MAX_TRIANGLES?'Triangle limit exceeded.':
    !splitFitsPoints(mesh,islandPatch(mesh,id))?'Point limit exceeded.':'';
  $('refinePart').disabled=!!reason;
  $('refinePart').textContent=group?`Refine part ${id+1}`:'Refine selected part';
  $('refineHint').textContent=reason||`Add ${added.toLocaleString()} triangles on one new level. Other parts stay unchanged.`;
  $('lockPart').disabled=!group;
  $('lockPart').setAttribute('aria-pressed',locked);
  $('lockPart').textContent=group?`${locked?'Unlock':'Lock'} part ${id+1}`:'Lock part';
  $('unlockParts').hidden=!locks;
  $('removePart').disabled=locked||!group||Number(partNumber.max)<2;
  $('removePart').textContent=group?`Remove part ${id+1}`:'Remove';
  $('copyHint').textContent=group&&!fits?'Copy exceeds the mesh limit.':'Copies keep paint and masks. Undo restores removed parts.';
  $('applyPart').hidden=$('partAction').value==='select';
  $('applyPart').disabled=!group;
  $('transformPart').disabled=!group||locked;
  $('transformPart').textContent=group?`Transform part ${id+1}`:'Transform part';
  $('exportPart').disabled=!group;
  $('exportPart').textContent=group?`Save part ${id+1}`:'Save part';
  $('prevPart').disabled=!group||id===0;
  $('nextPart').disabled=!group||id+1===Number(partNumber.max);
}
function editPart(copy){
  const id=partNumber.valueAsNumber-1,count=meshIslands(mesh).groups.length;
  if(drag||preview||!meshIslands(mesh).groups[id]||(!copy&&mesh.levels[0].locks?.[id]))return;
  let next;
  try{next=copy?duplicatePart(mesh,id,$('copyDirection').value):removePart(mesh,id)}
  catch(error){notify(error.message,true);return}
  // The rebuild owns fresh buffers. Transfer the untouched assembly to undo.
  checkpoint(`${copy?'Duplicate':'Remove'} part ${id+1}`,mesh);
  partNumber.value=copy?count+1:Math.min(count-1,id+1);
  if(copy)setPartLock(true);
  install(next);
  if(copy){
    frame();
    if($('copyDirection').value.endsWith('Z'))$('side').click();
  }
  partNumber.focus();
  notify(copy?`Part ${count+1} added · Stay on part enabled.`:`Part ${id+1} removed · Undo to restore.`);
}
$('refinePart').onclick=()=>{
  if(drag||preview||$('refinePart').disabled)return;
  const id=partNumber.valueAsNumber-1,oldCount=mesh.weights.length;
  let next;
  try{next=refinePart(mesh,id)}catch(error){notify(error.message,true);return}
  leaveSolo();checkpoint(`Refine part ${id+1}`,mesh);install(next);
  partNumber.focus({preventScroll:true});
  notify(`Part ${id+1} · ${next.weights.length-oldCount} points added on level ${next.level+1}.`);
};
$('duplicatePart').onclick=()=>editPart(true);
$('removePart').onclick=()=>editPart(false);
$('islandExample').onclick=()=>{
  $('partAction').value='only';partNumber.value=2;
  replace(woodland(),'Example · Woodland');
  $('applyPart').focus();notify('Apply to part 2 to protect everything except the cap.');
};
$('partFormat').onchange=()=>{
  $('partHint').textContent=$('partFormat').value==='.clay.obj'?'All levels, masks and paint. The full model stays open.':'Active level only. The full model stays open.';
};
$('exportPart').onclick=()=>{
  const id=partNumber.valueAsNumber-1;
  if(!meshIslands(mesh).groups[id])return;
  exportGeometry(extractPart(mesh,id),Object.values(MODEL_FORMATS).find(f=>f.suffix===$('partFormat').value));
};
partNumber.oninput=showPartSize;
$('prevPart').onclick=()=>{partNumber.stepDown();showPartSize()};
$('nextPart').onclick=()=>{partNumber.stepUp();showPartSize()};
$('partAction').onchange=controls;
$('applyPart').onclick=()=>applyIsland(partNumber.valueAsNumber-1,$('partAction').value);
function applyIsland(id,action){
  const {groups,labels}=meshIslands(mesh),group=groups[id];
  if(!group)return;
  partNumber.value=id+1;
  if(action==='select'){
    showPartSize();notify(`Part ${id+1} selected · Mask unchanged.`);return;
  }
  if(solo&&action==='only')leaveSolo();
  const value=action==='add'?1:0,only=action==='only';
  const {weights}=mesh;
  const changed=only?weights.some((v,i)=>v!==Number(labels[i]!==id)):group.some(i=>weights[i]!==value);
  if(changed){
    checkpoint(`Part ${id+1} · ${only?'Edit only':value?'Add mask':'Remove mask'}`);
    if(only)weights.fill(1);
    for(const i of group)weights[i]=value;
    dirty|=MASK;
  }
  maskVisible=true;controls();draw();
  notify(`Part ${id+1} · ${changed?(only?'Other parts protected':value?'Masked':'Unmasked'):'Mask unchanged'}`);
}
function beginRegion(e,x,y){
  if(maskShape==='Island'){
    const selection={};
    if(!hit(x,y,selection)){drag={id:e.pointerId,x,y,tool:'Orbit'};return}
    const action=$('partAction').value;
    drag={id:e.pointerId,region:'Island',vertex:selection.vertex,action};
    return;
  }
  outline.width=canvas.clientWidth;outline.height=canvas.clientHeight;outline.hidden=false;
  drag={id:e.pointerId,region:maskShape,x,y,subtract:subtractMask!==!!e.altKey,
    front:$('maskDepth').value==='front',path:new Path2D()};
  drag.path.moveTo(x,y);
  ink.lineWidth=1.5;
  ink.strokeStyle=drag.subtract?'#ff8884':'#88e5ff';
  ink.fillStyle=drag.subtract?'#ff686833':'#62d3ff33';
  ink.setLineDash([5,3]);
}
function traceRegion(x,y){
  if(drag.region==='Island')return;
  const dx=x-drag.x,dy=y-drag.y;
  if(drag.region==='Lasso') drag.path.lineTo(x,y);
  else {
    drag.path=new Path2D();
    if(drag.region==='Box')drag.path.rect(drag.x,drag.y,dx,dy);
    else drag.path.ellipse(drag.x+dx/2,drag.y+dy/2,Math.abs(dx/2),Math.abs(dy/2),0,0,Math.PI*2);
  }
  ink.clearRect(0,0,outline.width,outline.height);
  ink.fill(drag.path,'evenodd');ink.stroke(drag.path);
}
function finishRegion(e){
  if(drag.region==='Island'){
    const {vertex,action}=drag;drag=null;
    if(e?.type==='pointerup'){
      const end={},labels=meshIslands(mesh).labels;
      if(hit(...cursor(e),end)&&labels[end.vertex]===labels[vertex])applyIsland(labels[vertex],action);
      else notify('Part selection canceled.');
    }
    return;
  }
  const commit=e?.type==='pointerup'&&outline.width===canvas.clientWidth&&outline.height===canvas.clientHeight;
  if(commit)traceRegion(...cursor(e));
  const selection=drag;drag=null;outline.hidden=true;
  if(!commit){draw();return}
  // Rasterize once, then use constant-time membership tests even for long lassos.
  const w=outline.width,h=outline.height;
  ink.clearRect(0,0,w,h);ink.fillStyle='#fff';ink.fill(selection.path,'evenodd');
  const pixels=ink.getImageData(0,0,w,h).data;
  const {positions:p,weights}=mesh;
  let facing;
  if(selection.front){
    facing=new Float32Array(p.length);
    normals({p,faces:mesh.levels.at(-1).faces},facing);
  }
  // Project through the inverse of each symmetry transform (its transpose).
  const views=symmetry.matrices.map(s=>rotation.map((_,i)=>{
    const k=i%3,j=i-k;
    return rotation[k]*s[j]+rotation[k+3]*s[j+1]+rotation[k+6]*s[j+2];
  }));
  // Through a lens a point shrinks toward the middle with distance, and front
  // means facing the eye. Flat: shrink is 1 and the eye is straight ahead.
  function inside(i,m){
    const x=p[i],y=p[i+1],z=p[i+2],across=m[0]*x+m[3]*y+m[6]*z,up=m[1]*x+m[4]*y+m[7]*z,shrink=1-lens*(m[2]*x+m[5]*y+m[8]*z);
    if(facing){
      const a=facing[i],b=facing[i+1],c=facing[i+2];
      if((m[2]*a+m[5]*b+m[8]*c)*shrink-lens*((m[0]*a+m[3]*b+m[6]*c)*across+(m[1]*a+m[4]*b+m[7]*c)*up)<=0)return false;
    }
    if(shrink<=0)return false;
    const u=Math.floor(w/2+panX+scale*across/shrink);
    const v=Math.floor(h/2+panY-scale*up/shrink);
    return u>=0&&v>=0&&u<w&&v<h&&pixels[4*(v*w+u)+3]>=128;
  }
  const value=selection.subtract?0:1;
  let before=null;
  const count=solo?.all.length??weights.length;
  for(let j=0;j<count;j++){
    const i=solo?solo.all[j]:j;
    if(weights[i]===value||!views.some(m=>inside(i*3,m)))continue;
    if(!before)before=snapshot(mesh);
    weights[i]=value;
  }
  if(before){
    checkpoint(`${selection.region} · ${value?'Add':'Subtract'} mask`,before);
    maskVisible=true;dirty|=MASK;controls();
  }
  draw();
}
