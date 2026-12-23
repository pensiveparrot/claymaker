'use strict';
// Runs only in a temporary copy of the offline app, never the user's open tab.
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
function loadModel(input=job){
  if(input.primitives)return assemble(input.primitives);
  if(input.filigree)return atelierTurn(true);
  if(input.bow)return atelierBow();
  if(!input.source)return inkDancer(input.expressive,input.kingfisher,input.atelier);
  const name=input.source.toLowerCase(),reader=meshReaders[name.split('.').pop()];
  const bytes=Uint8Array.from(atob(input.data),c=>c.charCodeAt(0));
  if(reader.binary)return reader.read(bytes.buffer);
  const text=new TextDecoder().decode(bytes);
  return name.endsWith('.clay.obj')||text.startsWith('# Claymaker 3')?decode(text):reader.read(text);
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
function packBytes(data){
  const bytes=typeof data==='string'?new TextEncoder().encode(data):new Uint8Array(data);
  if(bytes.length>MAX_FILE_BYTES)throw Error('Output exceeds ClayMaker’s 32 MB input limit');
  let s='';
  for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(s);
}
function applyStroke(model,{part,brush,strength,radius,path,pressure,rgb,delta,core=0,connected=false,edgeDistance=false,height=.15,pinBorder=false,falloff='Classic',pattern,target='Relief',angle=0,projection='Front'},scratch){
  const curve={Soft:2,Classic:1,Firm:.5}[falloff];
  const stamp=brush==='Stamp';
  if(stamp)brush=target;
  const id=part-1,paint=brush==='Paint',mask=brush==='Mask';
  if(!mask&&model.levels[0].locks?.[id])throw Error(`Part ${part} is locked`);
  const patch=islandPatch(model,id),ids=paint?meshIslands(model).groups[id]:patch.vertices;
  // Move selection reads the unmodified mesh. At the finest level only
  // those vertices need copying, and only they can contribute to effects.
  const group=symmetryGroup(),state={core,edgeDistance,pinBorder};
  if(brush==='Move')state.ids=connected?
    connectedMove(model.p,path[0],radius,group,ids,state,model.faces):
    moveSelection(model.p,path[0],radius,group,ids,state);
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
  const frozen=steady||brush==='Layer';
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
  const index=stamp?()=>affected:connected&&brush!=='Move'?
    surfaceDabs(paint?model.positions:frozen?before.p:model.p,paint?model.levels.at(-1).faces:model.faces,ids,null,null,paint||frozen||brush==='Mask'):
    (paint||mask||frozen)&&path.length>1&&gridWorthwhile(ids.length,radius,1)?strokeIndex(points,ids,radius):()=>ids;
  let first=true;
  for(const [i,center] of path.entries()){
    const force=strength*(pressure?.[i]??1);
    if(!force)continue;
    // Only Layer and Steady use stroke-start normals. Crease, Relax and
    // plane brushes must see deformation from the preceding center.
    if(needsNormals&&(first||!frozen))normals(model,scratch.normal,patch);
    first=false;
    if(paint)paintDab(model,rgb,force,center,radius,group,curve,alpha,index,stamp?null:state);
    else dab(model,scratch.normal,brush,center,radius,force,group,delta,curve,alpha,null,index,state);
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
function pixelHits(model,poses,frames,matrix,size,cols){
  const rig=model.levels[0].rig,labels=meshIslands(model).labels;
  const tiles=new Set(),requests=new Map(),hits=Array(job.pixels.length).fill(null);
  job.pixels.forEach(([x,y],index)=>{
    const col=Math.floor(x/size),row=Math.floor(y/size);
    if(col>=cols||row>=Math.ceil(frames.length/cols))throw Error('Pixel outside preview');
    const tile=row*cols+col;
    if(tile>=frames.length)return;
    tiles.add(tile);
    const pose=poses[tile];
    if(!requests.has(pose))requests.set(pose,[]);
    requests.get(pose).push(index);
  });
  const projected=new Float32Array(model.p.length);
  for(const [{p:posed,viewport,frame},indices] of requests){
    // Rebuild once per requested pose; reuse that pose's block index for every pixel.
    projected.matrix=null;
    const geometry={p:posed,faces:model.faces};
    for(const index of indices){
      const [x,y]=job.pixels[index],face={sample:true};
      const u=(2*(x%size+.5)/size-1-viewport[2])/viewport[0];
      const v=(1-2*(y%size+.5)/size-viewport[3])/viewport[1];
      if(!pick(geometry,matrix,u,v,projected,face))continue;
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
  return {hits,indexedTiles:tiles.size,indexedPoses:requests.size};
}
function runJob(){
  let model=loadModel();
  if(job.maskFromJoint!==undefined)maskFromJoint(model,model.levels[0].rig,job.maskFromJoint);
  if(job.layerVisibility)setLayerVisible(model,job.layerVisibility.index,job.layerVisibility.visible);
  if(job.layerEdit){
    const {index,amount,bake,name}=job.layerEdit;
    if(bake&&name!==undefined)throw Error('Choose rename or bake, not both.');
    adjustLayer(model,index,amount,name);
    if(bake)bakeLayer(model,index);
  }
  let mixedPoints=0;
  if(job.shapeMix){
    const mix=shapeMixer(model,loadModel(job.shapeMix)),{layer,amount}=job.shapeMix;
    mixedPoints=layer?keepLayer(model,mix,layer,amount):mix.apply(model,amount);
  }
  if(job.subdivisions){
    if(model.levels.length+job.subdivisions>4)throw Error('At most four subdivision levels');
    model=atLevel(model,model.levels.length-1);
    for(let i=0;i<job.subdivisions;i++){
      model=job.refinePart?refinePart(model,job.refinePart-1):subdivide(model);
    }
  }
  for(const transform of job.transforms||[])transformPartJob(model,transform);
  let append=null;
  if(job.resumeLayer!==undefined){
    if(job.recordLayer||job.layerEdit?.bake)throw Error('Resume without creating or baking another layer.');
    append=model.levels[0].layers?.[job.resumeLayer];
    if(append?.amount!==1)throw Error('Resume requires a visible layer at full strength.');
    layerMixer(model,job.resumeLayer); // Check component locks before recording.
  }
  const prior=job.recordLayer||append?model.positions.slice():null;
  const scratch={bytes:prior?.byteLength||0};
  const effects=(job.strokes||[]).map(stroke=>applyStroke(model,stroke,scratch));
  if(prior)recordLayer(model,prior,append?.name??job.recordLayer,null,append);
  if(job.layerPulse||job.layerPulses){
    if(job.layerPulse&&job.layerPulses)throw Error('Choose layerPulse or layerPulses');
    const layers=model.levels[0].layers,seen=new Set();
    if(job.layerPulses)setPulse(layers,-1);
    for(const {index,frame,amount,start,end,keys} of job.layerPulses||[job.layerPulse]){
      if(seen.has(index))throw Error('Choose each layer only once');
      seen.add(index);setPulse(layers,index,frame,amount,start,end,keys);
    }
    model.levels[0].rig??={joints:[['Root',-1,0,0,0]],runs:[[model.weights.length,0]]};
  }
  if(job.insertAxis)insertAxis(model.levels[0].rig,job.insertAxis.joint,'XYZ'.indexOf(job.insertAxis.axis));
  if(job.changes?.length)changeRig(model,job.changes);
  // Layer and topology edits replace base metadata; read it only after binding.
  const base=model.levels[0];
  if(job.pixels)return renderJob(model,base.rig);
  const rig=base.rig,{groups}=meshIslands(model),first=(job.firstPart??1)-1;
  const joints=(rig?.joints||[]).map(([name,parent,x,y,swing,keys,curve],id)=>{
    const [axis,z]=rig.hinges?.[id]||[2,0];
    const blend=rig.hinges?.[id][2];
    return {id,name,parent,boundPoints:0,blendFromMask:blend==='mask',blendRadius:typeof blend==='number'?blend:0,axis:'XYZ'[axis],pivot:[x,y,z],swing,keys:keys||[],curve:keys?(curve||'Smooth'):null};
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
    return {...describePart(model,points),locked:!!base.locks?.[first+i],part:first+i+1,name:base.partNames?.[first+i]||'',points:points.length,joint:rig?.runs[run][1]??null};
  });
  const layers=(model.levels[0].layers||[]).map(({name,amount,delta,restoreAmount,pulse})=>({name,amount,points:delta.length/4,restoreAmount,pulse}));
  const report={layers,effects,mixedPoints,strokeBytes:scratch.bytes,remaining:remainingCapacity(model),vertices:model.mask.length,triangles:model.faces.length/3,parts:groups.length,components,joints};
  if(!job.build)return report;
  report.project=packBytes(encode(model));
  report.glb=packBytes(rig?animatedGLB(model,clay,rig):binaryGLB(model,clay));
  install(model);
  return renderJob(model,rig,report);
}
function renderJob(model,rig,report){
  const frames=job.frames||[job.frame??0],size=job.frames?384:768,cols=Math.min(4,frames.length);
  const matrix=viewMatrix(...sheetAngles[job.view||'Front']);
  // Fit one camera to every pose. Cache only active-level samples, not full projects.
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
  const active=rig&&{...rig,runs:activeRuns(rig.runs,model.mask.length)};
  let focus=null;
  if(job.focusPart!==undefined){
    // Use posed vertices, not a joint pivot: a part can straddle a bend.
    focus=islandPatch(model,job.focusPart-1).vertices;
    if(!focus.length)throw Error('Focus part has no active vertices');
  }else if(job.focusJoint!==undefined){
    if(!active?.joints[job.focusJoint])throw Error('Select an existing focus joint');
    const selected=jointBranch(active.joints,job.focusJoint,job.includeChildren);
    focus=jointVertices(active.runs,model.mask.length,selected);
    if(!focus.length)throw Error('Focus joint has no active vertices');
  }
  const sphere=job.follow?trackingSphere(model.p,focus):null;
  const normalsIn=job.build?n:new Float32Array();
  const pulses=activePulses(model,model.mask.length);
  const cache=new Map();
  const poses=frames.map(frame=>{
    if(cache.has(frame))return cache.get(frame);
    const p=model.p.slice(),norm=normalsIn.slice(),pose={p,norm,frame};
    cache.set(frame,pose);
    const world=active&&poseRig(active,frame,model.p,p,normalsIn,norm,model.faces,pulses);
    if(sphere){
      const [x,y]=trackedCenter(sphere,world[job.focusJoint],matrix),fit=1.8/sphere.span;
      pose.viewport=new Float32Array([fit,fit,-fit*x,-fit*y]);return pose;
    }
    const {span,x,y}=sheetBounds(p,matrix,focus);
    left=Math.min(left,x-span/2);right=Math.max(right,x+span/2);
    bottom=Math.min(bottom,y-span/2);top=Math.max(top,y+span/2);
    return pose;
  });
  if(!sphere){
    const fit=1.8/Math.max(.000001,right-left,top-bottom);
    const viewport=new Float32Array([fit,fit,-fit*(left+right)/2,-fit*(bottom+top)/2]);
    for(const pose of poses)pose.viewport=viewport;
  }
  if(job.pixels)return pixelHits(model,poses,frames,matrix,size,cols);
  const image=document.createElement('canvas'),ctx=image.getContext('2d');
  image.width=size*cols;image.height=size*Math.ceil(frames.length/cols);
  canvas.width=canvas.height=size;
  report.uniquePoses=cache.size;
  poses.forEach((pose,i)=>{
    const {p,norm,viewport}=pose,x=i%cols*size,y=Math.floor(i/cols)*size;
    if(pose.tile){ctx.drawImage(image,...pose.tile,size,size,x,y,size,size);return}
    pose.tile=[x,y];
    mesh.p.set(p);n.set(norm);dirty|=GEOMETRY;pendingRanges=null;
    renderModel(matrix,viewport,false);
    if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL render failed');
    ctx.drawImage(canvas,x,y);
  });
  report.frames=frames;
  report.image=image.toDataURL('image/png').split(',')[1];
  return report;
}
let result;
try{result=runJob()}catch(error){result={error:error.message}}
const output=document.createElement('pre');output.id='job';
output.textContent=JSON.stringify(result).replace(/[<>&]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
document.body.replaceChildren(output);
