'use strict';
// Single-scene glTF 2.0 binary. All views use four-byte components, so only
// the JSON chunk needs padding. Use the active cage, like plain OBJ export.
function glbLayout({p,faces},min,max){
  const count=p.length/3;
  const attributes=['POSITION','NORMAL','COLOR_0'];
  const size=p.length*4,indexBytes=faces.length*4,total=3*size+indexBytes;
  const bufferViews=attributes.map((_,i)=>({buffer:0,byteOffset:i*size,byteLength:size,target:34962}));
  bufferViews.push({buffer:0,byteOffset:3*size,byteLength:indexBytes,target:34963});
  const accessors=attributes.map((_,i)=>({bufferView:i,componentType:5126,type:'VEC3',count}));
  accessors[0].min=min;accessors[0].max=max;
  accessors.push({bufferView:3,componentType:5125,type:'SCALAR',count:faces.length});
  return {
    asset:{version:'2.0',generator:'ClayMaker'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
    meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,COLOR_0:2},indices:3,material:0}]}],
    materials:[{pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.8}}],
    buffers:[{byteLength:total}],bufferViews,accessors
  };
}
function binaryGLB(mesh,baseColor,rig=null){
  const {p,faces,levels,paint}=mesh,count=p.length/3,size=p.length*4;
  // Keep small details near the local origin when world-space Float32
  // rounding would dominate the animation. Restore placement on the rig.
  const source=levels[0].source;
  // Blended weights are regenerated from the rest positions on import.
  // Even a one-ULP world-space round trip can change the verified weight bytes.
  const local=!!(rig&&source&&(activePulses(mesh, count)||rig.hinges?.some(h=>h[2])||source.center.some(v=>Math.abs(v)>64*source.scale)));
  const coord=sourceCoordinates(p,local?null:levels),normal=new Float32Array(p.length);
  normals(mesh,normal);
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  const doc=glbLayout(mesh,min,max),bin=new DataView(new ArrayBuffer(doc.buffers[0].byteLength));
  for(let v=0;v<count;v++){
    const missing=255-paint[4*v+3],i=3*v;
    const hasNormal=normal[i]||normal[i+1]||normal[i+2];
    for(let k=0;k<3;k++){
      const offset=4*(i+k),x=Math.fround(coord(i+k));
      if(!Number.isFinite(x))throw Error('Source coordinates exceed GLB precision.');
      min[k]=Math.min(min[k],x);max[k]=Math.max(max[k],x);
      bin.setFloat32(offset,x,true);
      bin.setFloat32(size+offset,hasNormal?normal[i+k]:Number(k===1),true);
      // glTF vertex colors are linear. Flatten paint over clay without lighting.
      const c=(paint[4*v+k]+baseColor[k]*missing)/255;
      const linear=c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
      bin.setFloat32(2*size+offset,linear,true);
    }
  }
  for(let i=0;i<faces.length;i++)bin.setUint32(3*size+4*i,faces[i],true);
  if(rig)return riggedClip(doc,bin.buffer,mesh,rig,local);
  return packGLB(doc,bin.buffer);
}
function packGLB(doc,buffer){
  const total=buffer.byteLength,json=new TextEncoder().encode(JSON.stringify(doc));
  const padded=Math.ceil(json.length/4)*4,end=20+padded;
  const out=new Uint8Array(end+8+total),header=new DataView(out.buffer);
  [0x46546c67,2,out.length,padded,0x4e4f534a].forEach((value,i)=>header.setUint32(i*4,value,true));
  out.set(json,20);out.fill(32,20+json.length,end);
  header.setUint32(end,total,true);header.setUint32(end+4,0x004e4942,true);
  out.set(new Uint8Array(buffer),end+8);
  return out.buffer;
}
function animatedGLB(model,color,rig){
  validateRig(rig,model.weights.length);
  // JSON has no negative zero. Write motion from the very values the file
  // stores, or it would not match its own controls on the way back.
  const stored=x=>JSON.parse(JSON.stringify(x)),levels=model.levels.slice();
  if(levels[0].layers)levels[0]={...levels[0],layers:stored(levels[0].layers)};
  return binaryGLB({...model,levels},color,stored(rig));
}
// One primary joint with optional parent influence. Bind matrices use the same coordinate space
// as POSITION. The mesh node is separate from the joint tree.
function riggedClip(doc,geometry,model,rig,local=false){
  const {joints,runs,hinges,parentWeights}=rig;
  let size=geometry.byteLength;
  const chunks=[new Uint8Array(geometry)],count=model.p.length/3;
  function store(array){
    const view=doc.bufferViews.push({buffer:0,byteOffset:size,byteLength:array.byteLength})-1;
    size+=array.byteLength;chunks.push(new Uint8Array(array.buffer,array.byteOffset,array.byteLength));
    return view;
  }
  function append(array,type,width,extra={}){
    const bufferView=store(array);
    return doc.accessors.push({bufferView,type,count:array.length/width,componentType:array instanceof Uint8Array?5121:5126,...extra})-1;
  }
  function morph(array,extra={}){
    // Keep the original dense layout for all previously supported clips:
    // editable reimport reconstructs the exact bytes, including buffer views.
    if(count<=131148)return append(array,'VEC3',3,extra);
    let changed=0;
    for(let i=0;i<array.length;i+=3)if(array[i]||array[i+1]||array[i+2])changed++;
    if(!changed||16*changed>=array.byteLength)return append(array,'VEC3',3,extra);
    // glTF initializes absent entries to zero. Normal offsets can extend
    // outside the position footprint, so give each stream its own indices.
    const ids=new Uint32Array(changed),values=new Float32Array(3*changed);
    for(let i=0,j=0;i<array.length;i+=3){
      if(!array[i]&&!array[i+1]&&!array[i+2])continue;
      ids[j]=i/3;values[3*j]=array[i];values[3*j+1]=array[i+1];values[3*j+2]=array[i+2];j++;
    }
    const sparse={count:changed,indices:{bufferView:store(ids),componentType:5125},values:{bufferView:store(values)}};
    return doc.accessors.push({type:'VEC3',count,componentType:5126,sparse,...extra})-1;
  }
  const ids=new Uint8Array(4*count),weights=new Float32Array(4*count);
  const active=activeRuns(runs,count);
  let v=0;
  for(const [end,id] of active)for(;v<end;v++){
    const w=hinges?.[id][2]?hingeWeight(model.p,3*v,joints[id],hinges[id],parentWeights):1;
    ids[4*v]=id;weights[4*v]=w;
    if(w<1){ids[4*v+1]=joints[id][1];weights[4*v+1]=1-w}
  }
  const attr=doc.meshes[0].primitives[0].attributes;
  attr.JOINTS_0=append(ids,'VEC4',4);attr.WEIGHTS_0=append(weights,'VEC4',4);
  const source=model.levels[0].source,space=local?null:source;
  const scale=space?.scale??1,origin=space?.center??[0,0,0];
  // Preserve authoring controls alongside the standard sampled glTF clip.
  doc.extras={clayMotion:{version:1,source,rig:{joints,runs:active,hinges,turns:rig.turns,clip:rig.clip,clips:rig.clips,parentWeights:parentWeights?.length>count?parentWeights.slice(0,count):parentWeights}}};
  const bind=new Float32Array(joints.length*16);
  const timeInput=times=>append(times,'SCALAR',1,{min:[0],max:[4]});
  // Allocate the shared 120-frame clock first whenever a smooth track exists.
  // Reimport compares bytes, so this order is part of the file format.
  const clock=()=>timeInput(Float32Array.from({length:121},(_,i)=>i/30));
  let denseTimes=joints.some(j=>!j[6]||j[6]==='Flow')?clock():null;
  const dense=()=>denseTimes??=clock();
  doc.nodes[0].skin=0;doc.nodes.push({name:'Armature'});doc.scenes[0].nodes.push(1);
  if(local){
    doc.extras.clayMotion.local=true;
    doc.nodes[1].translation=source.center;
    doc.nodes[1].scale=Array(3).fill(source.scale);
  }
  joints.forEach(([name,parent,x,y],i)=>{
    const px=x*scale+origin[0],py=y*scale+origin[1];
    // Older planar files bound at source Z=0. Keep their bytes stable.
    const [axis,z]=hinges?.[i]||[2,0],pz=hinges?z*scale+origin[2]:0;
    const translation=parent<0?[px,py,pz]:[(x-joints[parent][2])*scale,(y-joints[parent][3])*scale,hinges?(z-hinges[parent][1])*scale:0];
    const node=doc.nodes.push({name,translation})-1;
    (doc.nodes[parent+2].children??=[]).push(node);
    bind.set([1,0,0,0,0,1,0,0,0,0,1,0,-px,-py,hinges?-pz:0,1],i*16);
  });
  // Sample one performance. Joint nodes start at 2, after mesh and armature.
  function record(rig){
    const clip={name:rig.clip||'Sway',samplers:[],channels:[]};
    rig.joints.forEach((joint,i)=>{
      const axis=rig.hinges?.[i]?.[0]??2,extras=rig.turns?.[i],curve=joint[6];
      // Linear and held hinges map directly to glTF samplers, unless a step
      // is so wide that a player could rotate the short way round.
      let keys=curve&&curve!=='Flow'&&!extras?[...(joint[5][0][0]===0?[]:[[0,0]]),...joint[5],[120,jointAngle(joint,120)]]:null;
      if(keys&&curve==='Linear'&&keys.some(([,a],k)=>k&&Math.abs(a-keys[k-1][1])>150))keys=null;
      const input=keys?timeInput(Float32Array.from(keys,k=>k[0]/30)):dense();
      const count=keys?.length??121,q=new Float32Array(count*4);
      for(let f=0;f<count;f++){
        const half=(keys?keys[f][1]:jointAngle(joint,f))*Math.PI/360;
        let r=[0,0,0,Math.cos(half)];r[axis]=Math.sin(half);
        for(let k=(extras?.length??0)-1;k>=0;k--){
          const h=trackAngle(extras[k],f,1)*Math.PI/360,s=Math.sin(h),c=Math.cos(h),t=[0,0,0];t[extras[k][0]]=s;
          const [x,y,z,w]=r;
          r=[c*x+t[0]*w+t[1]*z-t[2]*y,c*y-t[0]*z+t[1]*w+t[2]*x,c*z+t[0]*y-t[1]*x+t[2]*w,c*w-t[0]*x-t[1]*y-t[2]*z];
        }
        // Neighboring samples stay on the same side, so players interpolate
        // the short arc that ClayMaker drew.
        const flip=f&&extras&&r[0]*q[4*f-4]+r[1]*q[4*f-3]+r[2]*q[4*f-2]+r[3]*q[4*f-1]<0?-1:1;
        for(let k=0;k<4;k++)q[4*f+k]=flip*r[k];
      }
      clip.samplers.push({input,output:append(q,'VEC4',4),interpolation:keys&&curve==='Hold'?'STEP':'LINEAR'});
      clip.channels.push({sampler:i,target:{node:i+2,path:'rotation'}});
    });
    return clip;
  }
  const clip=record(rig),others=(rig.clips||[]).map(stored=>{
    const copy={...rig,joints:rig.joints.map(j=>j.slice(0,4).concat(0))};applyClip(copy,null,stored);
    return record(copy);
  });
  // Targets cover every layer used by any clip, in layer order.
  const all=model.levels[0].layers,used=new Set();
  if(all)for(const l of activePulses(model,count)||[])used.add(all.indexOf(l));
  for(const {pulses} of rig.clips||[])for(const [i] of pulses)if(all?.[i]&&all[i].restoreAmount===undefined&&all[i].delta[0]<count)used.add(i);
  const order=[...used].sort((a,b)=>a-b),layers=order.length?order.map(i=>all[i]):null;
  const peakOf=k=>layers[k].pulse??rig.clips.find(c=>c.pulses.some(p=>p[0]===order[k])).pulses.find(p=>p[0]===order[k])[1];
  if(layers){
    const mesh=doc.meshes[0],targets=[],controls=[],times=new Set([0,120]);
    const base=new Float32Array(count*3);normals(model,base);
    for(const [k,{name,amount,pulse,delta}] of layers.entries()){
    const target=peakOf(k)[1];
    if(pulse){
      const [peak,,start=0,finish=120,keys]=pulse;
      times.add(start).add(peak).add(finish);
      if(keys)for(const [frame] of keys)times.add(frame);
    }
    const offset=new Float32Array(count*3),end=model.p.slice();
    let length=0;
    while(length<delta.length&&delta[length]<count){
      const j=delta[length]*3;
      for(let k=0;k<3;k++){
        offset[j+k]=(target-amount)*delta[length+k+1];
        end[j+k]+=offset[j+k];
      }
      length+=4;
    }
    const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
    const normal=new Float32Array(end.length);
    normals({p:end,faces:model.faces},normal);
    for(let i=0;i<offset.length;i++){
      const k=i%3;min[k]=Math.min(min[k],offset[i]);max[k]=Math.max(max[k],offset[i]);
      normal[i]-=base[i];
    }
    targets.push({POSITION:morph(offset,{min,max}),NORMAL:morph(normal)});
    controls.push({name,amount,pulse,delta:delta.slice(0,length)});
    }
    mesh.weights=layers.map(()=>0);mesh.extras={targetNames:layers.map(l=>l.name)};
    mesh.primitives[0].targets=targets;
    if(controls.length===1)doc.extras.clayMotion.layer=controls[0];
    else doc.extras.clayMotion.layers=controls;
    // A single glTF weights channel samples all targets at each distinct corner.
    function weigh(clip,times,pulseOf){
      const frames=[...times].sort((a,b)=>a-b),values=[];
      for(const frame of frames)for(let k=0;k<layers.length;k++){
        const pulse=pulseOf(k);if(!pulse){values.push(0);continue}
        const [peak,target,start,end,keys]=pulse,full=peakOf(k)[1]-layers[k].amount;
        // Clips may push one layer to different strengths. Scale to its target.
        const share=pulse===peakOf(k)||!full?1:(target-layers[k].amount)/full;
        values.push(share*pulseWeight(peak,frame,start,end,keys));
      }
      const input=timeInput(Float32Array.from(frames,f=>f/30));
      clip.channels.push({sampler:clip.samplers.length,target:{node:0,path:'weights'}});
      clip.samplers.push({input,output:append(new Float32Array(values),'SCALAR',1),interpolation:'LINEAR'});
    }
    weigh(clip,times,k=>layers[k].pulse);
    others.forEach((other,i)=>{
      const pulses=new Map(rig.clips[i].pulses),marks=new Set([0,120]);
      for(const [peak,,start=0,end=120,keys] of pulses.values()){marks.add(start).add(peak).add(end);for(const [f] of keys||[])marks.add(f)}
      weigh(other,marks,k=>pulses.get(order[k]));
    });
    // Stored clips refer to exported targets by their new positions.
    if(rig.clips&&order.some((i,k)=>i!==k))doc.extras.clayMotion.rig.clips=rig.clips.map(c=>({...c,pulses:c.pulses.filter(p=>used.has(p[0])).map(([i,p])=>[order.indexOf(i),p])}));
  }
  doc.animations=[clip,...others];doc.skins=[{skeleton:1,joints:joints.map((_,i)=>i+2),inverseBindMatrices:append(bind,'MAT4',16)}];
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
  doc.buffers[0].byteLength=size;
  return packGLB(doc,bytes.buffer);
}
