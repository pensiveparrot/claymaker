'use strict';
// The job runner behind clay_mcp.py. It takes the place of test.js in a
// private copy of the app, never in the user's open tab. One job arrives at a
// time, loads its own model and answers with JSON and plain file bytes.
let job;
const reach=async(path,options)=>{const r=await fetch(path,options);if(!r.ok)throw Error('Lost contact with the server.');return r};
const bytesOf=async index=>new Uint8Array(await (await reach('input/'+index)).arrayBuffer());
const send=(name,body)=>reach(name,{method:'POST',body});
const demos={'Ink Figurine':()=>inkFigurine(),'Ink Storm':()=>inkStorm(),'Ink Dancer':()=>inkDancer(),Glance:()=>inkDancer(true),Kingfisher:()=>inkDancer(true,true),
  Atelier:()=>inkDancer(true,false,true),Bow:()=>atelierBow(),Filigree:()=>atelierTurn(true)};
// Generate only the requested resolution. Repeated shapes share a template,
// never their final indices: touching pieces must remain independently riggable.
function assemble(pieces){
  const templates=new Map(),names=[];
  let vertices=0,indices=0;
  const parts=pieces.map(({shape,detail=1,name})=>{
    const key=shape+detail;
    if(!templates.has(key)){
      const {p,mask,faces}=primitive(shape,detail),extent=[0,0,0];
      for(let i=0;i<p.length;i++)extent[i%3]=Math.max(extent[i%3],2*Math.abs(p[i]));
      templates.set(key,{positions:p,weights:mask,faces,extent});
    }
    const part=templates.get(key);
    vertices+=part.weights.length;indices+=part.faces.length;
    if(vertices>MAX_POINTS||indices>MAX_INDICES)throw Error('Assembly exceeds capacity. Reduce detail or remove pieces.');
    if(name?.length>48)throw Error('Part label exceeds 48 UTF-16 units');
    names.push(name||shape+' '+(names.length+1));
    return part;
  });
  const model=singleLevel(new Float32Array(vertices*3),new Float32Array(vertices),new Uint32Array(indices));
  let start=0,next=0;
  parts.forEach((part,i)=>{
    const {center=[0,0,0],rotate=[0,0,0],size,rgb}=pieces[i];
    const factors=size.map((length,k)=>length/part.extent[k]);
    transformPoints(part,model.p.subarray(3*start),[0,0,0],center,rotate,factors);
    if(rgb){
      const rgba=[...rgb,255];
      for(let v=start;v<start+part.weights.length;v++)model.paint.set(rgba,4*v);
    }
    for(const v of part.faces)model.faces[next++]=start+v;
    start+=part.weights.length;
  });
  model.levels[0].partNames=names;
  return model;
}
function transformPartJob(model,{part,move=[0,0,0],rotate=[0,0,0],scale=[1,1,1],pivot}){
  if(model.levels[0].locks?.[part-1])throw Error(`Part ${part} is locked`);
  const {source,working,write}=partPose(model,part-1);
  const center=selectionCenter(source);
  if(!center)throw Error(`Part ${part} is fully masked`);
  transformPoints(source,working.positions,pivot||center,move,rotate,scale);
  if(working.positions.some(v=>!Number.isFinite(v)||Math.abs(v)>=10000))throw Error('Transform exceeds project limits');
  write(model.positions);
}
async function loadModel({recipe,source,input,companions,primitives,demo,joinSeams:join=true}){
  if(recipe)return buildRecipe(recipe);
  if(primitives)return assemble(primitives);
  if(!source)return demos[demo??'Ink Dancer']();
  const bytes=await bytesOf(input),name=source.toLowerCase();
  const own=openOwn(name,bytes);if(own)return own;
  const format=MODEL_FORMATS[formatFor(name)],others={};
  for(const {name,input} of companions||[])others[name]=await bytesOf(input);
  const model=format.read(bytes,others);
  if(model.textures)await bakeTextures(model);
  // Renderers split points at texture seams. Brushes would open those seams.
  return format.seams&&join&&!model.levels[0].rig?joinSeams(model).model:model;
}
function changeRig(model,changes){
  const base=model.levels[0];
  const rig=base.rig??={joints:[['Root',-1,0,0,0]],runs:[[model.weights.length,0]]};
  const batch=bindingBatch(model,rig);
  for(const edit of changes){
    let id=edit.joint;
    if(edit.part!==undefined||edit.parts){
      const parts=edit.parts||[edit.part];
      if(id!==undefined||(edit.parts&&edit.part!==undefined)||!batch.add(parts.map(p=>p-1),edit.parent,edit.name))
        throw Error('Binding requires distinct valid parts and parent, no joint ID, and room for a joint');
      id=rig.joints.length-1;
    }
    reviseJoint(rig,id,edit);
    const j=rig.joints[id];
    if(edit.axis||edit.pivot){
      rig.hinges??=rig.joints.map(()=>[2,0]);
      if(edit.axis)rig.hinges[id][0]='XYZ'.indexOf(edit.axis);
      if(edit.pivot)[j[2],j[3],rig.hinges[id][1]]=edit.pivot;
    }
    if(edit.blendFromMask||edit.blendAlong){
      if(edit.blendRadius!==undefined||(edit.blendAlong&&edit.blendFromMask))throw Error('Choose one blending method');
      batch.commit();
      if(edit.blendAlong)blendAlong(model,rig,id,edit.blendAlong);
      else captureWeights(rig,id,model.weights);
    }
    if(edit.blendRadius!==undefined)setBlend(rig,id,edit.blendRadius);
    if(edit.copyFrom!==undefined){
      if(edit.keys!==undefined)throw Error('Choose copyFrom or keys, not both');
      transferTrack(rig,id,edit.copyFrom,edit.invert,edit.frameOffset);
    }else if(edit.invert!==undefined||edit.frameOffset!==undefined)throw Error('Invert and frameOffset require copyFrom');
    if(edit.keys) {
      if(edit.keys.length)j[5]=edit.keys;else j.length=5;
    }
    if(edit.curve)setKeyCurve(j,edit.curve);
  }
  batch.commit();validateRig(rig,model.weights.length);
}
// Drag clay from the first path point through the rest, a fifth of a radius at
// a time. Two Relax passes follow each step, as they do under the pointer.
function pullAlong(model,{path,radius,strength,pressure},group,curve,index,state,normal,patch){
  let tip=path[0];
  for(let i=1;i<path.length;i++){
    const way=path[i].map((v,k)=>v-path[i-1][k]),steps=Math.min(200,Math.ceil(Math.hypot(...way)/(.2*radius)));
    for(let s=1;s<=steps;s++){
      const a=pressure?.[i-1]??1,b=pressure?.[i]??1,grip=pullGrip(strength*(a+(b-a)*s/steps)),step=way.map(v=>v/steps);
      if(!grip)continue;
      dab(model,normal,'Pull',tip,radius,grip,group,step,curve,null,index,state);
      tip=tip.map((v,k)=>v+step[k]*grip);
      normals(model,normal,patch);
      for(let pass=0;pass<2;pass++)dab(model,normal,'Relax',tip,1.15*radius,.6,group,null,curve,null,index,state);
    }
  }
}
function applyStroke(model,stroke,scratch){
  const {part,strength,radius,path,pressure,rgb,delta,core=0,connected=false,edgeDistance=false,height=.15,pinBorder=false,elastic=false,symmetry,falloff='Classic',pattern,target='Relief',angle=0,projection='Front'}=stroke;
  const curve={Soft:2,Classic:1,Firm:.5}[falloff],stamp=stroke.brush==='Stamp',brush=stamp?target:stroke.brush;
  const id=part-1,paint=brush==='Paint',mask=brush==='Mask',move=brush==='Move',pull=brush==='Pull';
  if(!mask&&model.levels[0].locks?.[id])throw Error(`Part ${part} is locked`);
  const patch=islandPatch(model,id),ids=paint?meshIslands(model).groups[id]:patch.vertices;
  // Move selection reads the unmodified mesh. At the finest level only
  // those vertices need copying, and only they can contribute to effects.
  const group=symmetry?symmetryGroup(1<<'XYZ'.indexOf(symmetry)):symmetryGroup(),state={core,edgeDistance,pinBorder,elastic};
  const caught=radius*(elastic?ELASTIC_REACH:1);
  if(move)state.ids=connected?
    connectedMove(model.p,path[0],caught,group,ids,state,model.faces):
    moveSelection(model.p,path[0],caught,group,ids,state);
  const alpha=stamp?alphaSampler(stampPatterns.get(pattern),angle*Math.PI/180,radius,viewMatrix(...sheetAngles[projection]),group):null;
  const affected=stamp?moveSelection(paint?model.positions:model.p,path[0],radius,group,ids):state.ids??ids;
  const channel=paint?'paint':mask?'weights':'positions',src=model[channel];
  const old=scratch[channel]??=new src.constructor(src.length);
  const width=paint?4:mask?1:3,steady=brush==='Standard'||brush==='Clay';
  if(paint||model.level===model.levels.length-1){
    for(const v of affected)for(let j=v*width;j<(v+1)*width;j++)old[j]=src[j];
    scratch.bytes+=affected.length*width*src.BYTES_PER_ELEMENT;
  }else{old.set(src);scratch.bytes+=src.byteLength}
  const before=state.before=atLevel({...model,[channel]:old},model.level);
  const frozen=!stamp&&(steady||brush==='Layer');
  if((paint&&!stamp)||frozen){
    const coverage=scratch.coverage??=new Float32Array(model.weights.length);
    for(const v of ids)coverage[v]=0;
    if(paint)state.coverage=coverage;
    else{
      state.base=before.p;
      if(steady)state.load=coverage;
      else{state.peak=coverage;state.height=height}
    }
  }
  const needsNormals=!mask&&!paint&&!['Smooth','Move','Pinch'].includes(brush);
  if(needsNormals)scratch.normal??=new Float32Array(model.p.length);
  // Dab centers are explicit samples in the rest mesh, not screen pixels.
  const points=paint?model.positions:before.p;
  const index=stamp?()=>affected:connected&&!move?
    surfaceDabs(paint?model.positions:frozen?before.p:model.p,paint?model.levels.at(-1).faces:model.faces,ids):
    (paint||mask||frozen)&&path.length>8?treeIndex(points,paint?model.levels.at(-1).faces:model.faces,ids):()=>ids;
  if(pull)pullAlong(model,stroke,group,curve,index,state,scratch.normal,patch);
  else{
    let first=true;
    for(const [i,center] of path.entries()){
      const force=strength*(pressure?.[i]??1);
      if(!force)continue;
      // Only Layer and Steady use stroke-start normals. Crease, Relax and
      // plane brushes must see deformation from the preceding center.
      if(needsNormals&&(first||!frozen))normals(model,scratch.normal,patch);
      first=false;
      if(paint)paintDab(model,rgb,force,center,radius,group,curve,alpha,index,stamp?null:state);
      else dab(model,scratch.normal,brush,center,radius,force,group,delta,curve,alpha,index,state);
    }
  }
  if(!paint)propagate(model,before);
  const field=paint?'paint':mask?'mask':'p';
  let changed=0;
  for(const v of affected)for(let j=v*width;j<(v+1)*width;j++){
    if(model[field][j]!==before[field][j]){changed++;break}
  }
  return changed;
}
function describePart(model,points){
  const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x);
  let front=null;
  for(const v of points){
    if(v>=model.mask.length)continue;
    const j=3*v;
    if(model.p[j+2]>max[2])front=j;
    for(let k=0;k<3;k++){
      min[k]=Math.min(min[k],model.p[j+k]);max[k]=Math.max(max[k],model.p[j+k]);
    }
  }
  return front===null?{}:{min,max,front:Array.from(model.p.subarray(front,front+3))};
}
// ---- Pictures ----
// The lens a job names, or the one the project was saved with, as one over the
// eye's distance. Pictures and picks of one job always agree on it.
function lensFor(model){
  const name=LENSES[job.lens]!==undefined?job.lens:model.levels[0].lens??'Flat',radii=LENSES[name];let far=0;
  if(radii)for(let i=0;i<model.p.length;i+=3)far=Math.max(far,model.p[i]*model.p[i]+model.p[i+1]*model.p[i+1]+model.p[i+2]*model.p[i+2]);
  return {name,through:far?1/(radii*Math.sqrt(far)):0};
}
// One tile per frame or per side. All tiles share one scale.
function layout(){
  const start=job.angle?job.angle.map(a=>a*Math.PI/180):sheetAngles[job.view||'Front'],frame=job.frame??0;
  const tiles=job.turntable?Array.from({length:job.turntable},(_,i)=>({frame,matrix:viewMatrix(start[0]-2*Math.PI*i/job.turntable,start[1])})):
    (job.frames||[frame]).map(frame=>({frame,matrix:viewMatrix(...start)}));
  const cols=Math.min(4,tiles.length),size=tiles.length>1?Math.min(512,job.size??384):job.size??768;
  tiles.forEach((tile,i)=>{tile.col=i%cols;tile.row=Math.floor(i/cols)});
  return {tiles,size,cols,rows:Math.ceil(tiles.length/cols)};
}
// Pose each frame once, then fit one camera to every tile.
function poseTiles(model,tiles,normalsIn,through=0){
  const {rig}=model.levels[0],active=rig&&{...rig,runs:activeRuns(rig.runs,model.mask.length)};
  let focus=null;
  if(job.focusPart!==undefined){
    // Use posed points, not a joint pivot: a part can straddle a bend.
    focus=islandPatch(model,job.focusPart-1).vertices;
    if(!focus.length)throw Error('Focus part has no active vertices');
  }else if(job.focusJoint!==undefined){
    if(!active?.joints[job.focusJoint])throw Error('Select an existing focus joint');
    focus=jointVertices(active.runs,model.mask.length,jointBranch(active.joints,job.focusJoint,job.includeChildren));
    if(!focus.length)throw Error('Focus joint has no active vertices');
  }
  const sphere=job.follow?trackingSphere(model.p,focus):null,pulses=activePulses(model,model.mask.length),poses=new Map();
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity,nearest=1;
  for(const tile of tiles){
    if(!poses.has(tile.frame)){
      const p=model.p.slice(),norm=normalsIn.slice(),pose={p,norm};
      pose.world=active&&poseRig(active,tile.frame,model.p,p,normalsIn,norm,model.faces,pulses);
      poses.set(tile.frame,pose);
    }
    const {p,world}=tile.pose=poses.get(tile.frame);
    if(sphere){
      // Through a lens the followed part is drawn larger where it comes nearer.
      const [x,y,z]=trackedCenter(sphere,world[job.focusJoint],tile.matrix),shrink=1-through*z;
      tile.center=[x/shrink,y/shrink];nearest=Math.min(nearest,shrink);continue;
    }
    const {span,x,y}=sheetBounds(p,tile.matrix,focus,through);
    // Tiles from different sides keep one scale but center on their own.
    if(job.turntable){tile.center=[x,y];left=Math.min(left,-span/2);right=Math.max(right,span/2)}
    else{left=Math.min(left,x-span/2);right=Math.max(right,x+span/2);bottom=Math.min(bottom,y-span/2);top=Math.max(top,y+span/2)}
  }
  if(sphere){
    // One scale for every tile: the one that still holds the part at its nearest.
    const fit=1.8*nearest/sphere.span;
    for(const tile of tiles)tile.viewport=new Float32Array([fit,fit,-fit*tile.center[0],-fit*tile.center[1]]);
  }else{
    const fit=1.8/Math.max(.000001,right-left,top-bottom);
    for(const tile of tiles){
      const [x,y]=tile.center||[(left+right)/2,(bottom+top)/2];
      tile.viewport=new Float32Array([fit,fit,-fit*x,-fit*y]);
    }
  }
  return poses.size;
}
function pixelHits(model){
  const {tiles,size,cols,rows}=layout(),{through}=lensFor(model);poseTiles(model,tiles,new Float32Array(),through);
  const rig=model.levels[0].rig,labels=meshIslands(model).labels;
  const used=new Set(),requests=new Map(),hits=Array(job.pixels.length).fill(null);
  job.pixels.forEach(([x,y],index)=>{
    const col=Math.floor(x/size),row=Math.floor(y/size),tile=tiles[row*cols+col];
    if(col>=cols||row>=rows)throw Error('Pixel outside preview');
    if(!tile)return;
    used.add(tile);
    if(!requests.has(tile.pose))requests.set(tile.pose,[]);
    requests.get(tile.pose).push([index,tile]);
  });
  for(const [{p:posed},list] of requests){
    // One tree per requested pose serves all of its pixels.
    const geometry={p:posed,faces:model.faces},tree=plantTree(posed,model.faces);
    for(const [index,{matrix,viewport,frame}] of list){
      const [x,y]=job.pixels[index],face={sample:true};
      const u=(2*(x%size+.5)/size-1-viewport[2])/viewport[0];
      const v=(1-2*(y%size+.5)/size-viewport[3])/viewport[1];
      if(!pick(geometry,matrix,u,v,tree,face,through))continue;
      const {vertex}=face;
      const at=p=>[0,1,2].map(k=>sampleTriangle(face,p,3,k));
      const joint=rig?partJoint(rig,vertex):null,hinge=rig?.hinges?.[joint];
      let parentWeight=0;
      if(rig&&(partJoint(rig,face.b)!==joint||partJoint(rig,face.c)!==joint))parentWeight=null;
      else if(hinge?.[2]){
        // Interpolate vertex weights, not the nonlinear falloff at the hit point.
        const w=v=>1-hingeWeight(model.p,3*v,rig.joints[joint],hinge,rig.parentWeights);
        parentWeight=(1-face.r-face.q)*w(vertex)+face.r*w(face.b)+face.q*w(face.c);
      }
      hits[index]={frame,part:labels[vertex]+1,joint,parentWeight,
        rest:at(model.p),posed:at(posed),locked:!!model.levels[0].locks?.[labels[vertex]],
        rgb:sampleRGB(face,model.paint,clay),mask:sampleTriangle(face,model.mask,1)};
    }
  }
  return {hits,indexedTiles:used.size,indexedPoses:requests.size};
}
async function renderJob(model,report={}){
  const {tiles,size,cols,rows}=layout();
  look=job.look??model.levels[0].look??'Clay';
  install(model);
  const {name:lensName,through}=lensFor(model);lens=through;
  report.uniquePoses=poseTiles(model,tiles,n,through);
  const image=document.createElement('canvas'),ctx=image.getContext('2d'),drawn=new Map();
  image.width=size*cols;image.height=size*rows;canvas.width=canvas.height=size;
  const shade={Dark:'#22252c',Light:'#f1f2f5'}[job.background];
  if(shade){ctx.fillStyle=shade;ctx.fillRect(0,0,image.width,image.height)}
  for(const {pose,matrix,viewport,frame,col,row} of tiles){
    const x=col*size,y=row*size,before=!job.turntable&&drawn.get(frame);
    if(before&&!shade){ctx.drawImage(image,...before,size,size,x,y,size,size);continue}
    drawn.set(frame,[x,y]);
    mesh.p.set(pose.p);n.set(pose.norm);dirty|=GEOMETRY;pendingRanges=null;
    renderModel(matrix,viewport,false);
    if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL render failed');
    ctx.drawImage(canvas,x,y);
  }
  if(job.turntable)report.sides=job.turntable;else report.frames=tiles.map(t=>t.frame);
  report.look=look;report.lens=lensName;report.picture=[image.width,image.height];
  const blob=await new Promise(done=>image.toBlob(done,'image/png'));
  await send('output/image',blob);
  return report;
}
// ---- Jobs ----
function describe(model){
  const base=model.levels[0],{rig}=base,{groups}=meshIslands(model),first=(job.firstPart??1)-1;
  const joints=(rig?.joints||[]).map(([name,parent,x,y,swing,keys,curve],id)=>{
    const [axis,z,blend]=rig.hinges?.[id]||[2,0],turns=rig.turns?.[id];
    return {id,name,parent,boundPoints:0,blendFromMask:blend==='mask',blendRadius:typeof blend==='number'?blend:0,axis:'XYZ'[axis],pivot:[x,y,z],swing,keys:keys||[],curve:keys?(curve||'Smooth'):null,
      ...(turns&&{turns:turns.map(([axis,swing,keys,curve])=>({axis:'XYZ'[axis],swing,keys:keys||[],curve:keys?(curve||'Smooth'):null}))})};
  });
  // Count primary bindings by run length, independent of part pagination.
  // Read individual weight bytes only on painted runs.
  if(rig){
    for(const joint of joints)if(joint.blendFromMask)joint.paintedPoints={parent:0,shared:0,child:0};
    let start=0;
    for(const [end,id] of rig.runs){
      const counts=joints[id].paintedPoints,limit=Math.min(end,model.mask.length);
      joints[id].boundPoints+=limit-start;
      if(counts)for(let v=start;v<limit;v++){
        const w=rig.parentWeights[v];
        if(w===255)counts.parent++;else if(!w)counts.child++;else counts.shared++;
      }
      if(end>=model.mask.length)break;
      start=end;
    }
  }
  let run=0;
  const components=groups.slice(first,first+100).map((points,i)=>{
    while(rig&&points[0]>=rig.runs[run][0])run++;
    const finish=base.finishes?.[first+i];
    return {...describePart(model,points),locked:!!base.locks?.[first+i],part:first+i+1,name:base.partNames?.[first+i]||'',points:points.length,joint:rig?.runs[run][1]??null,...(finish&&{finish})};
  });
  const layers=(base.layers||[]).map(({name,amount,delta,restoreAmount,pulse})=>({name,amount,points:delta.length/4,restoreAmount,pulse}));
  return {vertices:model.mask.length,triangles:model.faces.length/3,parts:groups.length,remaining:remainingCapacity(model),look:base.look||'Clay',lens:base.lens||'Flat',
    ...(rig&&{clip:rig.clip||'Sway',clips:(rig.clips||[]).map(c=>c.name)}),...(model.notes?.length&&{notes:model.notes}),layers,components,joints};
}
function editLayers(model){
  if(job.layerVisibility)setLayerVisible(model,job.layerVisibility.index,job.layerVisibility.visible);
  if(!job.layerEdit)return;
  const {index,amount,bake,name}=job.layerEdit;
  if(bake&&name!==undefined)throw Error('Choose rename or bake, not both.');
  adjustLayer(model,index,amount,name);
  if(bake)bakeLayer(model,index);
}
const topLevel=model=>atLevel(model,model.levels.length-1);
function resurface(model){
  if(job.remesh)model=voxelRemesh(topLevel(model),{fuse:true,...job.remesh});
  if(job.reduce)model=reduceMesh(topLevel(model),job.reduce);
  if(!job.subdivisions)return model;
  if(model.levels.length+job.subdivisions>MAX_LEVELS)throw Error(`At most ${MAX_LEVELS} subdivision levels`);
  model=topLevel(model);
  // Every split makes four triangles of one. Refuse before the first split.
  const goal=(job.refinePart?islandPatch(model,job.refinePart-1).offsets.length:model.faces.length/3)*4**job.subdivisions;
  if(goal>MAX_TRIANGLES)throw Error(`${goal.toLocaleString()} triangles exceed the limit of ${MAX_TRIANGLES.toLocaleString()}. Use fewer subdivisions`);
  for(let i=0;i<job.subdivisions;i++){
    model=job.refinePart?refinePart(model,job.refinePart-1):subdivide(model);
    if(job.rounded)smoothSplit(model);
  }
  return model;
}
function animateLayers(model){
  if(!job.layerPulse&&!job.layerPulses)return;
  if(job.layerPulse&&job.layerPulses)throw Error('Choose layerPulse or layerPulses');
  const layers=model.levels[0].layers,seen=new Set();
  if(job.layerPulses)setPulse(layers,-1);
  for(const {index,frame,amount,start,end,keys} of job.layerPulses||[job.layerPulse]){
    if(seen.has(index))throw Error('Choose each layer only once');
    seen.add(index);setPulse(layers,index,frame,amount,start,end,keys);
  }
  model.levels[0].rig??={joints:[['Root',-1,0,0,0]],runs:[[model.weights.length,0]]};
}
async function build(model,other){
  if(job.maskFromJoint!==undefined)maskFromJoint(model,model.levels[0].rig,job.maskFromJoint);
  editLayers(model);
  let mixedPoints=0;
  if(other){
    const mix=shapeMixer(model,other),{layer,amount}=job.shapeMix;
    mixedPoints=layer?keepLayer(model,mix,layer,amount):mix.apply(model,amount);
  }
  model=resurface(model);
  for(const transform of job.transforms||[])transformPartJob(model,transform);
  let append=null;
  if(job.resumeLayer!==undefined){
    if(job.recordLayer||job.layerEdit?.bake)throw Error('Resume without creating or baking another layer.');
    append=model.levels[0].layers?.[job.resumeLayer];
    if(append?.amount!==1)throw Error('Resume requires a visible layer at full strength.');
    layerMixer(model,job.resumeLayer); // Check component locks before recording.
  }
  const prior=job.recordLayer||append?model.positions.slice():null,scratch={bytes:prior?.byteLength||0};
  const effects=(job.strokes||[]).map(stroke=>applyStroke(model,stroke,scratch));
  if(prior)recordLayer(model,prior,append?.name??job.recordLayer,null,append);
  animateLayers(model);
  if(job.insertAxis)insertAxis(model.levels[0].rig,job.insertAxis.joint,'XYZ'.indexOf(job.insertAxis.axis));
  if(job.changes?.length)changeRig(model,job.changes);
  return deliver(model,{effects,mixedPoints,strokeBytes:scratch.bytes});
}
// Every job that changes a model returns the same three files.
async function deliver(model,facts){
  if(job.look)model.levels[0].look=job.look==='Clay'?undefined:job.look;
  if(LENSES[job.lens]!==undefined)model.levels[0].lens=job.lens==='Flat'?undefined:job.lens;
  // Layer and topology edits replace base metadata, so read it last.
  const {rig}=model.levels[0],report={...facts,...describe(model)};
  await sendFile('project',writeProject(model));
  await sendFile('glb',rig?animatedGLB(model,clay,rig):binaryGLB(model,clay));
  return renderJob(model,report);
}
async function sendFile(name,data){
  const bytes=asBytes(data);
  if(bytes.length>MAX_FILE_BYTES)throw Error(`Output exceeds ClayMaker’s ${Math.round(MAX_FILE_BYTES/1e6)} MB limit`);
  await send('output/'+name,bytes);
}
// ---- Skeletons, clips and other programs ----
function rigModel(model){
  const base=model.levels[0],{fit,chainJoints=6,joints=[],remove=[],softness=1,skin:again=true,motion}=job;
  let rig=fit==='person'?fitPerson(model):fit==='chain'?fitChain(model,chainJoints):base.rig?structuredClone(base.rig):null;
  const names=()=>rig.joints.map(j=>j[0]);
  if(fit&&base.rig?.clips)rig.clip=undefined;
  for(const [i,{name,parent,at,axis}] of joints.entries()){
    const where=`joints[${i}]`;
    if(!rig){rig=rigFrom([[name,-1,at,axis?'XYZ'.indexOf(axis):2]]);rig.runs=[[model.weights.length,0]];continue}
    let id=names().indexOf(name);
    if(id<0){
      id=addJoint(rig,parent===undefined?-1:findName(names(),parent,'joint',where+'.parent'),at,name);
    }else{
      rig.hinges??=rig.joints.map(()=>[2,0]);
      if(parent!==undefined)reviseJoint(rig,id,{parent:findName(names(),parent,'joint',where+'.parent')});
      [rig.joints[id][2],rig.joints[id][3],rig.hinges[id][1]]=at;
    }
    if(axis)rig.hinges[id][0]='XYZ'.indexOf(axis);
  }
  if(!rig)throw Error('This model has no joints. Use fit, or list joints');
  for(const [i,name] of remove.entries())removeJoint(rig,findName(names(),name,'joint',`remove[${i}]`));
  if(!rig.runs.length&&!again)rig.runs=[[model.weights.length,0]];
  const facts=again?skinToJoints(model,rig,{softness}):{};
  if(motion)fillClip(rig,base.layers,{motion},'');
  validateRig(rig,model.weights.length);base.rig=rig;
  return deliver(model,{skinned:facts});
}
function animateModel(model){
  const base=model.levels[0],{rig,layers}=base,{clip,duplicate,rename,remove=[],clear=false}=job;
  if(!rig)throw Error('This model has no joints yet. Run clay_rig first');
  const names=()=>[rig.clip||'Sway',...(rig.clips||[]).map(c=>c.name)];
  if(duplicate){findName(names(),duplicate,'clip','duplicate');if(names()[0]!==duplicate)switchClip(rig,layers,rig.clips.findIndex(c=>c.name===duplicate));addClip(rig,layers,clip,true)}
  else if(clip&&names()[0]!==clip){
    const known=names().indexOf(clip);
    // An untouched rig has one empty clip. The first new name takes it over.
    if(known>0)switchClip(rig,layers,known-1);else if(!rig.clips&&!captureClip(rig,layers).motion.length&&!captureClip(rig,layers).pulses.length)rig.clip=clip;else addClip(rig,layers,clip);
  }
  if(clear)applyClip(rig,layers,{name:rig.clip||'Sway',motion:[],pulses:[]});
  const active=rig.clip;fillClip(rig,layers,job,'arguments');if(active)rig.clip=active;
  if(rename)rig.clip=clipName(rig,rename);
  for(const name of remove){const i=findName(names(),name,'clip','remove');if(i)rig.clips.splice(i-1,1);else removeClip(rig,layers)}
  if(rig.clips&&!rig.clips.length)delete rig.clips;
  validateRig(rig,model.weights.length);
  return deliver(model,{});
}
async function exportModel(model){
  const base=model.levels[0],written={};
  if(job.frame){
    if(!base.rig)throw Error('Only a rigged model has a pose to export');
    install(model);const p=model.p.slice(),norm=n.slice();
    poseRig({...base.rig,runs:activeRuns(base.rig.runs,model.mask.length)},job.frame,model.p,p,n,norm,model.faces,activePulses(model,model.mask.length));
    model=singleLevel(p,model.mask.slice(),model.faces);model.paint.set(mesh.paint.subarray(0,model.paint.length));
    for(const key of ['name','source','partNames','finishes'])if(base[key]!==undefined)model.levels[0][key]=base[key];
  }
  for(const name of job.formats){
    const format=MODEL_FORMATS[name];
    if(format.needs&&!model.levels[0][format.needs])throw Error(`${name} needs a model with joints, at rest`);
    await sendFile('model'+format.suffix,format.write(model,{base:clay}));written[name]=format.use;
  }
  return {vertices:model.mask.length,triangles:model.faces.length/3,formats:written};
}
const tools={
  clay_model:model=>deliver(model,{}),clay_rig:rigModel,clay_animate:animateModel,clay_export:exportModel,
  clay_inspect:describe,clay_pick:pixelHits,clay_render:model=>renderJob(model),
  clay_build:async model=>build(model,job.shapeMix&&await loadModel(job.shapeMix))
};
async function runJob(){
  const model=await loadModel(job);
  return tools[job.tool](model);
}
// The page never finishes loading while its server lives. When the server
// ends, so does this request, and the browser quits by itself.
const hold=new Image();hold.src='hold';document.body.append(hold);
// Pictures are drawn on demand. The app's own frame loop would repeat them.
requestAnimationFrame=()=>0;idle=()=>{};
(async()=>{
  const spare=primitive('Box',1);
  for(;;){
    let reply;
    try{reply=await reach('job')}catch{return}
    if(reply.status===204)continue;
    job=await reply.json();
    let report;
    try{report=await runJob()}
    catch(error){report={error:error.message,broken:gl.isContextLost()}}
    // Drop the last model before waiting for the next one.
    look='Clay';install(spare);
    await send('done',JSON.stringify(report));
  }
})();
