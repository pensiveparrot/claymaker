'use strict';
// Runs only in a temporary copy of the offline app, never the user's open tab.
function loadModel(){
  if(!job.source)return inkDancer();
  const name=job.source.toLowerCase(),reader=meshReaders[name.split('.').pop()];
  const bytes=Uint8Array.from(atob(job.data),c=>c.charCodeAt(0));
  if(reader.binary)return reader.read(bytes.buffer);
  const text=new TextDecoder().decode(bytes);
  return name.endsWith('.clay.obj')||text.startsWith('# Claymaker 3')?decode(text):reader.read(text);
}
function changeRig(model,changes){
  const base=model.levels[0];
  const rig=base.rig??={joints:[['Root',-1,0,0,0]],runs:[[model.weights.length,0]]};
  for(const edit of changes){
    let id=edit.joint;
    if(edit.part!==undefined){
      if(id!==undefined||!rig.joints[edit.parent]||!bindIsland(model,rig,edit.part-1,edit.parent,edit.name))
        throw Error('Binding requires an existing part and parent, no joint ID, and room for a joint');
      id=rig.joints.length-1;
    }else if(!rig.joints[id]||edit.parent!==undefined)throw Error('Specify an existing joint ID or a part and parent');
    const j=rig.joints[id];
    if(edit.name!==undefined)j[0]=edit.name;
    if(edit.axis||edit.pivot){
      rig.hinges??=rig.joints.map(()=>[2,0]);
      if(edit.axis)rig.hinges[id][0]='XYZ'.indexOf(edit.axis);
      if(edit.pivot)[j[2],j[3],rig.hinges[id][1]]=edit.pivot;
    }
    if(edit.keys) {
      if(edit.keys.length)j[5]=edit.keys;else j.length=5;
    }
  }
  validateRig(rig,model.weights.length);
}
function packBytes(data){
  const bytes=typeof data==='string'?new TextEncoder().encode(data):new Uint8Array(data);
  if(bytes.length>16000000)throw Error('Output exceeds ClayMaker’s 16 MB input limit');
  let s='';
  for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(s);
}
function applyStroke(model,{part,brush,strength,radius,path,rgb},scratch){
  const id=part-1,paint=brush==='Paint',mask=brush==='Mask';
  if(!mask&&model.levels[0].locks?.[id])throw Error(`Part ${part} is locked`);
  const patch=islandPatch(model,id),ids=paint?meshIslands(model).groups[id]:patch.vertices;
  // Only the edited channel needs a before image. Keep global indices but
  // copy just this island for paint; unlike geometry it has no edge propagation.
  const channel=paint?'paint':mask?'weights':'positions',src=model[channel];
  const old=scratch[channel]??=new src.constructor(src.length);
  if(paint){
    for(const v of ids)for(let j=v*4;j<v*4+4;j++)old[j]=src[j];
    scratch.bytes+=ids.length*4;
  }else{old.set(src);scratch.bytes+=src.byteLength}
  const before=atLevel({...model,[channel]:old},model.level),state={before};
  if(!mask){
    const coverage=scratch.coverage??=new Float32Array(model.weights.length);
    for(const v of ids)coverage[v]=0;
    if(paint)state.coverage=coverage;
    else{
      scratch.normal??=new Float32Array(model.p.length);
      normals(model,scratch.normal,patch);
      state.base=before.p;state.load=coverage;
    }
  }
  // Dab centers are explicit samples in the rest mesh, not screen pixels.
  const points=paint?model.positions:before.p,group=symmetryGroup();
  const index=path.length>1&&gridWorthwhile(ids.length,radius,1)?strokeIndex(points,ids):()=>ids;
  for(const center of path){
    if(paint)paintDab(model,rgb,strength,center,radius,group,1,null,index,state);
    else dab(model,scratch.normal,brush,center,radius,strength,group,null,1,null,null,index,state);
  }
  if(!paint)propagate(model,before);
  const field=paint?'paint':mask?'mask':'p',width=paint?4:mask?1:3;
  let changed=0;
  for(const v of ids)for(let j=v*width;j<(v+1)*width;j++){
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
function pixelHits(model,poses,frames,matrix,viewport,size,cols){
  const rig=model.levels[0].rig,labels=meshIslands(model).labels;
  const tiles=new Map(),hits=Array(job.pixels.length).fill(null);
  job.pixels.forEach(([x,y],index)=>{
    const col=Math.floor(x/size),row=Math.floor(y/size);
    if(col>=cols||row>=Math.ceil(frames.length/cols))throw Error('Pixel outside preview');
    const tile=row*cols+col;
    if(tile>=frames.length)return;
    if(!tiles.has(tile))tiles.set(tile,[]);
    tiles.get(tile).push(index);
  });
  const projected=new Float32Array(model.p.length);
  for(const [tile,indices] of tiles){
    // Rebuild once per requested pose; reuse that pose's block index for every pixel.
    projected.matrix=null;
    const posed=poses[tile].p,geometry={p:posed,faces:model.faces};
    for(const index of indices){
      const [x,y]=job.pixels[index],face={sample:true};
      const u=(2*(x%size+.5)/size-1-viewport[2])/viewport[0];
      const v=(1-2*(y%size+.5)/size-viewport[3])/viewport[1];
      if(!pick(geometry,matrix,u,v,projected,face))continue;
      const {vertex}=face;
      const at=p=>[0,1,2].map(k=>sampleTriangle(face,p,3,k));
      hits[index]={frame:frames[tile],part:labels[vertex]+1,joint:rig?partJoint(rig,vertex):null,
        rest:at(model.p),posed:at(posed),locked:!!model.levels[0].locks?.[labels[vertex]],
        rgb:sampleRGB(face,model.paint,clay),mask:sampleTriangle(face,model.mask,1)};
    }
  }
  return {hits,indexedTiles:tiles.size};
}
function runJob(){
  const model=loadModel(),base=model.levels[0];
  const scratch={bytes:0};
  const effects=(job.strokes||[]).map(stroke=>applyStroke(model,stroke,scratch));
  if(job.changes?.length)changeRig(model,job.changes);
  if(job.pixels)return renderJob(model,base.rig);
  const rig=base.rig,{groups}=meshIslands(model),first=(job.firstPart??1)-1;
  const joints=(rig?.joints||[]).map(([name,parent,x,y,swing,keys],id)=>{
    const [axis,z]=rig.hinges?.[id]||[2,0];
    return {id,name,parent,axis:'XYZ'[axis],pivot:[x,y,z],swing,keys:keys||[]};
  });
  let run=0;
  const components=groups.slice(first,first+100).map((points,i)=>{
    while(rig&&points[0]>=rig.runs[run][0])run++;
    return {...describePart(model,points),locked:!!base.locks?.[first+i],part:first+i+1,name:base.partNames?.[first+i]||'',points:points.length,joint:rig?.runs[run][1]??null};
  });
  const report={effects,strokeBytes:scratch.bytes,vertices:model.mask.length,triangles:model.faces.length/3,parts:groups.length,components,joints};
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
  const normalsIn=job.build?n:new Float32Array();
  const poses=frames.map(frame=>{
    const p=model.p.slice(),norm=normalsIn.slice();
    if(active)poseRig(active,frame,model.p,p,normalsIn,norm);
    const {span,x,y}=sheetBounds(p,matrix);
    left=Math.min(left,x-span/2);right=Math.max(right,x+span/2);
    bottom=Math.min(bottom,y-span/2);top=Math.max(top,y+span/2);
    return {p,norm};
  });
  const fit=1.8/Math.max(.000001,right-left,top-bottom);
  const viewport=new Float32Array([fit,fit,-fit*(left+right)/2,-fit*(bottom+top)/2]);
  if(job.pixels)return pixelHits(model,poses,frames,matrix,viewport,size,cols);
  const image=document.createElement('canvas'),ctx=image.getContext('2d');
  image.width=size*cols;image.height=size*Math.ceil(frames.length/cols);
  canvas.width=canvas.height=size;
  poses.forEach(({p,norm},i)=>{
    mesh.p.set(p);n.set(norm);dirty|=GEOMETRY;pendingRanges=null;
    renderModel(matrix,viewport,false);
    if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('WebGL render failed');
    ctx.drawImage(canvas,i%cols*size,Math.floor(i/cols)*size);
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
