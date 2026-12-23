'use strict';
// One sphere split nine times: 4,194,306 points and 8,388,608 triangles.
const MAX_POINTS=4200000,MAX_TRIANGLES=8400000,MAX_INDICES=3*MAX_TRIANGLES,MAX_FILE_BYTES=480000000;
const MAX_LAYER_POINTS=200000,MAX_LEVELS=12;
// Append-only typed storage. Doubling keeps every push O(1) amortized and
// avoids boxed numbers on meshes with millions of points.
function growing(Type,size=1024){
  let data=new Type(size),n=0;
  function room(more){
    if(n+more<=data.length)return;
    const next=new Type(Math.max(2*data.length,n+more));next.set(data);data=next;
  }
  return {
    push(v){if(n===data.length)room(1);data[n++]=v},
    add(a,b,c){if(n+3>data.length)room(3);data[n++]=a;data[n++]=b;data[n++]=c},
    append(list){room(list.length);data.set(list,n);n+=list.length},
    get length(){return n},get data(){return data},clear(){n=0},done:()=>data.slice(0,n)
  };
}
// Points touched during one stroke, each listed once.
function pointLog(size){
  const flags=new Uint8Array(size),ids=growing(Uint32Array,256);
  return {add(v){if(!flags[v]){flags[v]=1;ids.push(v)}},has:v=>flags[v]===1,get ids(){return ids.data.subarray(0,ids.length)}};
}
// Rebuild runs in output vertex order without mutating the undo source.
// Keep the whole hierarchy: even an unweighted ancestor can drive a child.
function rigRemap(rig){
  if(!rig)return null;
  const ids=new Uint8Array(rig.runs.at(-1)[0]),runs=[];
  let start=0,count=0;
  for(const [end,id] of rig.runs){ids.fill(id,start,end);start=end}
  const result={...rig,runs};
  if(rig.parentWeights)result.parentWeights=[];
  return {rig:result,append(v,other=v){
    if(result.parentWeights){
      const w=rig.parentWeights;
      result.parentWeights.push(ids[v]===ids[other]?Math.round((w[v]+w[other])/2):w[v]);
    }
    const id=ids[v],last=runs.at(-1);count++;
    if(last?.[1]===id)last[0]=count;else runs.push([count,id]);
  }};
}
// Subdivision shares edge midpoints, including at the symmetry plane.
function refinePart(model,id){
  const {levels,level}=model;
  if(level!==levels.length-1||levels.length>=MAX_LEVELS)throw Error(`Refine at the highest level, up to ${MAX_LEVELS} levels.`);
  if(!Number.isInteger(id)||!meshIslands(model).groups[id])throw Error('Choose an existing part.');
  if(levels[0].locks?.[id])throw Error('Unlock this part before refining.');
  return subdivide(model,false,[id]);
}
function remainingCapacity({levels}){
  const fine=levels.at(-1);
  return {points:MAX_POINTS-fine.count,triangles:MAX_TRIANGLES-fine.faces.length/3,levels:MAX_LEVELS-levels.length};
}
const edgeCounts=new WeakMap();
// Only count edges if even the worst case (three new points per face)
// might overflow. Face buffers and component patches are topology-stable.
function splitFitsPoints({mask,faces},patch=null){
  const count=patch?patch.offsets.length:faces.length/3,room=MAX_POINTS-mask.length;
  if(3*count<=room)return true;
  const key=patch||faces;
  if(!edgeCounts.has(key)){
    const first=new Int32Array(mask.length).fill(-1),next=new Int32Array(3*count),far=new Uint32Array(3*count);
    let edges=0;
    for(let f=0;f<count;f++){
      const i=patch?patch.offsets[f]:3*f;
      for(let k=0;k<3;k++){
        const a=faces[i+k],b=faces[i+(k+1)%3],low=Math.min(a,b),high=Math.max(a,b);
        let e=first[low];while(e>=0&&far[e]!==high)e=next[e];
        if(e<0){far[edges]=high;next[edges]=first[low];first[low]=edges++}
      }
    }
    edgeCounts.set(key,edges);
  }
  return edgeCounts.get(key)<=room;
}
// A split list refers to whole disconnected components. No edge can straddle
// the selection. Preserve the face order so a project can replay each split.
function subdivide(model,spherical=false,splitParts=null) {
  const {p,faces,mask,levels=[],paint}=model;
  let selected,labels;
  if(splitParts!==null){
    const islands=meshIslands(model);
    if(!Array.isArray(splitParts)||splitParts.length>islands.groups.length||
       splitParts.some((v,i)=>!Number.isInteger(v)||!islands.groups[v]||(i&&v<=splitParts[i-1])))throw Error('Invalid subdivision parts');
    selected=new Set(splitParts);labels=islands.labels;
  }
  const splits=selected?splitParts.reduce((n,id)=>n+islandPatch(model,id).offsets.length,0):faces.length/3;
  const length=faces.length+9*splits;
  if(length>MAX_INDICES)throw Error('Subdivision exceeds triangle limit');
  // Each edge hangs off its lower corner in a linked list. Corners have about
  // six edges, so a lookup is O(1) and the whole split is O(F), in flat memory.
  const indices=new Uint32Array(length),room=Math.min(3*splits,MAX_POINTS-mask.length);
  const first=new Int32Array(mask.length).fill(-1),next=new Int32Array(room),far=new Uint32Array(room),pairs=new Uint32Array(2*room);
  let cursor=0,edges=0;
  // Midpoints are numbered as they are first met. Saved projects replay this.
  function midpoint(a,b) {
    const low=a<b?a:b,high=a<b?b:a;
    for(let e=first[low];e>=0;e=next[e])if(far[e]===high)return mask.length+e;
    if(edges===room)throw Error('Subdivision exceeds point limit');
    far[edges]=high;next[edges]=first[low];first[low]=edges;pairs[2*edges]=a;pairs[2*edges+1]=b;
    return mask.length+edges++;
  }
  for(let i=0;i<faces.length;i+=3) {
    const a=faces[i],b=faces[i+1],c=faces[i+2];
    if(selected&&!selected.has(labels[a])){
      indices[cursor++]=a;indices[cursor++]=b;indices[cursor++]=c;continue;
    }
    const d=midpoint(a,b),e=midpoint(b,c),f=midpoint(c,a);
    indices[cursor++]=a;indices[cursor++]=d;indices[cursor++]=f;
    indices[cursor++]=d;indices[cursor++]=b;indices[cursor++]=e;
    indices[cursor++]=f;indices[cursor++]=e;indices[cursor++]=c;
    indices[cursor++]=d;indices[cursor++]=e;indices[cursor++]=f;
  }
  // Allocate attributes once, after unique edges establish the exact size.
  const parents=pairs.slice(0,2*edges);
  const count=mask.length+edges,positions=new Float32Array(count*3),weights=new Float32Array(count);
  positions.set(p);weights.set(mask);
  for(let i=mask.length,j=0;i<count;i++){
    const a=parents[j++],b=parents[j++];
    weights[i]=(mask[a]+mask[b])/2;
    const x=(p[3*a]+p[3*b])/2,y=(p[3*a+1]+p[3*b+1])/2,z=(p[3*a+2]+p[3*b+2])/2;
    const len=spherical?Math.hypot(x,y,z):1;
    positions[3*i]=x/len;positions[3*i+1]=y/len;positions[3*i+2]=z/len;
  }
  const finer={count,faces:indices,parents};
  if(selected)finer.splitParts=splitParts;
  const colors=new Uint8Array(weights.length*4);
  if(paint){
    colors.set(paint);
    for(let i=mask.length,j=0;i<weights.length;i++){
      const a=parents[j++],b=parents[j++];
      for(let k=0;k<4;k++) colors[4*i+k]=Math.round((paint[4*a+k]+paint[4*b+k])/2);
    }
  }
  const cages=[...levels,finer];
  if(cages[0]?.layers)cages[0]={...cages[0],layers:remapLayers(cages[0].layers,mask.length,null,parents)};
  const bindings=rigRemap(cages[0]?.rig);
  if(bindings){
    for(let v=0;v<mask.length;v++)bindings.append(v);
    // Average painted influence within a joint. For a mixed edge,
    // break the equal-weight tie by the lower original vertex index.
    for(let i=0;i<parents.length;i+=2)bindings.append(Math.min(parents[i],parents[i+1]),Math.max(parents[i],parents[i+1]));
    cages[0]={...cages[0],rig:bindings.rig};
  }
  return atLevel({positions,weights,paint:colors,levels:cages},levels.length);
}
// Subdivision appends vertices, so all coarse cages are views into the same arrays.
function atLevel({positions,weights,levels,paint=new Uint8Array(weights.length*4)},level){
  const {faces,count}=levels[level];
  return {positions,weights,paint,levels,level,faces,p:positions.subarray(0,3*count),mask:weights.subarray(0,count)};
}
function singleLevel(p,weights,faces){
  return atLevel({positions:p,weights,levels:[{faces,count:weights.length}]},0);
}
function propagate(mesh,before){
  const {levels,level,positions,weights}=mesh;
  // Brush snapshots share the untouched channel. Never rewrite its fine data.
  const move=positions!==before.positions,mask=weights!==before.weights;
  // Keep each fine vertex's offset from its parent edge midpoint.
  const change=(values,old,x,y)=>(values[x]-old[x]+(values[y]-old[y]))*.5;
  for(let l=level+1;l<levels.length;l++){
    const {parents,count}=levels[l];
    for(let i=levels[l-1].count,j=0;i<count;i++){
      const a=parents[j++],b=parents[j++];
      if(mask){
        const dm=change(weights,before.weights,a,b);
        weights[i]=Math.min(1,Math.max(0,weights[i]+dm));
      }
      if(move)for(let k=0;k<3;k++) positions[3*i+k]+=change(positions,before.positions,3*a+k,3*b+k);
    }
  }
}
function sphere(detail=3){
  let mesh={p:[1,0,0, 0,1,0, -1,0,0, 0,-1,0, 0,0,1, 0,0,-1],faces:[],mask:new Float32Array(6)};
  for(let i=0;i<4;i++) mesh.faces.push(i,(i+1)%4,4,(i+1)%4,i,5);
  for(let i=0;i<3+detail;i++) mesh=subdivide(mesh,true);
  return atLevel({...mesh,levels:mesh.levels.slice(-detail)},detail-1);
}
// Build a periodic tube with no split UV seam. Reproject new midpoints onto
// the tube after each split so the lower levels remain useful sculpt cages.
function torus(detail=3){
  const p=[],faces=[],rings=32,sides=16;
  const index=(i,j)=>(i%rings)*sides+j%sides;
  for(let i=0;i<rings;i++){
    const u=i*2*Math.PI/rings;
    for(let j=0;j<sides;j++){
      const v=j*2*Math.PI/sides,r=.68+.32*Math.cos(v);
      p.push(r*Math.cos(u),r*Math.sin(u),.32*Math.sin(v));
      const a=index(i,j),b=index(i+1,j),c=index(i+1,j+1),d=index(i,j+1);
      faces.push(a,b,c,a,c,d);
    }
  }
  let data=singleLevel(new Float32Array(p),new Float32Array(rings*sides),new Uint32Array(faces));
  for(let l=1;l<detail;l++){
    const start=data.p.length;
    data=subdivide(data);
    const v=data.p;
    for(let i=start;i<v.length;i+=3){
      const r=Math.hypot(v[i],v[i+1]),s=.32/Math.hypot(r-.68,v[i+2]);
      const ratio=(.68+(r-.68)*s)/r;
      v[i]*=ratio;v[i+1]*=ratio;v[i+2]*=s;
    }
  }
  for(let i=0;i<data.p.length;i++) if(Math.abs(data.p[i])<1e-7) data.p[i]=0;
  return data;
}
// Fit triangles to each planar face. Weld the six grids by integer coordinate
// so every subdivision retains straight edges, including after deformation.
function boxMesh(detail=3){
  const p=[],faces=[],vertices=new Map(),steps=12;
  for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
    function vertex(u,v){
      const xyz=[0,0,0];
      xyz[axis]=sign*steps;
      xyz[(axis+1)%3]=sign*(2*u-steps);
      xyz[(axis+2)%3]=2*v-steps;
      const key=xyz.join(',');
      if(!vertices.has(key)){
        vertices.set(key,p.length/3);
        for(const x of xyz)p.push(.78*x/steps);
      }
      return vertices.get(key);
    }
    for(let u=0;u<steps;u++)for(let v=0;v<steps;v++){
      const a=vertex(u,v),b=vertex(u+1,v),c=vertex(u+1,v+1),d=vertex(u,v+1);
      if((u+v)%2)faces.push(a,b,d,b,c,d);
      else faces.push(a,b,c,a,c,d);
    }
  }
  let base=singleLevel(new Float32Array(p),new Float32Array(vertices.size),new Uint32Array(faces));
  for(let l=1;l<detail;l++)base=subdivide(base);
  return base;
}
function primitive(kind,detail=3){
  if(![1,2,3].includes(detail))throw Error('Choose detail 1, 2 or 3');
  if(kind==='Box') return boxMesh(detail);
  if(kind==='Torus') return torus(detail);
  const data=sphere(detail),p=data.p;
  if(kind==='Sphere') return data;
  // Project the shared sphere hierarchy radially onto each new surface.
  for(let i=0;i<p.length;i+=3){
    const x=p[i],y=Math.abs(p[i+1]),z=p[i+2],r=Math.hypot(x,z);
    let distance;
    if(kind==='Cylinder') distance=Math.min(.72/r,.9/y);
    else if(kind==='Capsule'){
      const half=.52,radius=.48;
      distance=radius*y<=half*r ? radius/r : half*y+Math.sqrt(radius**2-(half*r)**2);
    } else throw Error('Unknown base mesh');
    for(let k=0;k<3;k++) p[i+k]*=distance;
  }
  return data;
}
// A small example for exploring disconnected parts without an external file.
function woodland(){
  const seed=sphere(),points=[],faces=[],colors=[];
  const cream=[255,218,169];
  function piece(level,rgb,shape){
    const part=atLevel(seed,level),start=points.length/3;
    for(let i=0;i<part.p.length;i+=3){
      points.push(...shape(part.p[i],part.p[i+1],part.p[i+2]));colors.push(...rgb,255);
    }
    for(const id of part.faces)faces.push(start+id);
  }
  piece(1,cream,(x,y,z)=>[.37*(1-.32*y)*x,-.29+.72*y,.37*(1-.32*y)*z]);
  piece(2,[232,98,64],(x,y,z)=>[x,.27+(y<0 ? .15 : .76)*y,z]);
  const spots=[[-.62,.73,.1],[.15,.59,.16],[.59,.94,.12],[-.25,.97,.105],[-.32,.36,.097],
    [.71,.34,.085],[.15,1.32,.085],[-1.24,.52,.078],[1.28,.6,.07]];
  for(const [u,v,r] of spots){
    const sx=Math.sin(u)*Math.cos(v),sy=Math.sin(v),sz=Math.cos(u)*Math.cos(v);
    piece(0,cream,(x,y,z)=>[sx+r*x,.27+.76*sy+r*.86*y,sz+r*z]);
  }
  const demo=singleLevel(new Float32Array(points),new Float32Array(points.length/3),new Uint32Array(faces));
  demo.paint.set(colors);demo.levels[0].name='Woodland';return demo;
}
// Mix matching cages by vertex index. Capture only differing, editable
// points once so slider retracing never integrates previous previews.
function shapeMixer(model,target){
  const p=model.positions,q=target.positions;
  if(p.length!==q.length||model.levels.length!==target.levels.length||model.levels.some(({faces,count},i)=>{
    const other=target.levels[i];
    return count!==other.count||faces.length!==other.faces.length||faces!==other.faces&&!faces.every((v,j)=>v===other.faces[j]);
  }))throw Error('Mix needs matching vertex order and subdivision topology.');
  const eligible=unlockedVertices(model,true),ids=[];
  for(let j=0;j<(eligible?.length??model.weights.length);j++){
    const v=eligible?eligible[j]:j,i=3*v;
    if(model.weights[v]<1&&(p[i]!==q[i]||p[i+1]!==q[i+1]||p[i+2]!==q[i+2]))ids.push(v);
  }
  const base=new Float32Array(3*ids.length);
  for(let j=0;j<ids.length;j++)for(let k=0;k<3;k++)base[3*j+k]=p[3*ids[j]+k];
  return {ids,count:ids.length,capture(){
    const delta=[];
    ids.forEach((v,j)=>{
      delta.push(v);
      for(let k=0;k<3;k++)delta.push((q[3*v+k]-base[3*j+k])*(1-model.weights[v]));
    });
    return delta;
  },apply(out,amount){
    let changed=0;
    for(let j=0;j<ids.length;j++){
      const v=ids[j],t=amount*(1-model.weights[v]);let moved=false;
      for(let k=0;k<3;k++){
        const i=3*v+k,a=base[3*j+k];
        out.positions[i]=t===1?q[i]:a+t*(q[i]-a);
        if(out.positions[i]!==a)moved=true;
      }
      if(moved)changed++;
    }
    return changed;
  }};
}
// The project OBJ is always the evaluated surface. Sparse working-space
// offsets let a layer change by (new amount - previous amount) after edits.
function pulseWeight(peak,frame,start=0,end=120,keys){
  if(keys){
    // Bound the search by the surrounding anchors before considering extra keys.
    if(frame===start||frame===end)return 0;
    if(frame===peak)return 1;
    let a=frame<start?0:frame<peak?start:frame<end?peak:end;
    let b=frame<start?start:frame<peak?peak:frame<end?end:120;
    let x=a===peak?1:0,y=b===peak?1:0;
    const i=keyIndex(keys,frame);
    if(i&&keys[i-1][0]>a)[a,x]=keys[i-1];
    if(i<keys.length&&keys[i][0]<b)[b,y]=keys[i];
    return x+(y-x)*(frame-a)/(b-a);
  }
  if(frame<=start||frame>=end)return 0;
  return frame<=peak?(frame-start)/(peak-start):(end-frame)/(end-peak);
}
function validPulse(pulse){
  if(!Array.isArray(pulse)||![2,4,5].includes(pulse.length))return false;
  const [frame,amount,start=0,end=120,keys]=pulse;
  if(pulse.length===5){
    if(!Array.isArray(keys)||!keys.length||keys.length>118)return false;
    let last=0;
    for(const key of keys){
      if(!Array.isArray(key)||key.length!==2)return false;
      const [f,w]=key;
      if(!Number.isInteger(f)||f<=last||f>=120||f===frame||f===start||f===end||!Number.isFinite(w)||w<0||w>1)return false;
      last=f;
    }
  }
  return [start,frame,end].every(Number.isInteger)&&start>=0&&start<frame&&frame<end&&end<=120&&Number.isFinite(amount)&&amount>=0&&amount<=1;
}
function setPulse(layers,index,frame,amount,start=0,end=120,keys){
  if(index===-1){for(const layer of layers||[])delete layer.pulse;return}
  const layer=layers?.[index],pulse=keys?[frame,amount,start,end,keys]:start===0&&end===120?[frame,amount]:[frame,amount,start,end];
  if(!layer||layer.restoreAmount!==undefined)throw Error('Choose a visible layer.');
  if(!validPulse(pulse))throw Error('Start must be before the target and end after it. Use distinct ordered keys outside the anchor frames and 0–100% strength.');
  if(!layer.pulse&&layers.filter(l=>l.pulse).length>=8)throw Error('Disable another track first. Eight animated layers maximum.');
  layer.pulse=pulse;
}
function activePulses(model,count=model.weights.length){
  const layers=model.levels[0].layers?.filter(l=>l.pulse&&l.restoreAmount===undefined&&l.delta[0]<count);
  return layers?.length?layers:null;
}
function validateLayers(layers,count){
  const bad=()=>{throw Error('Invalid sculpt layer data.')};
  if(!Array.isArray(layers)||!layers.length||layers.length>8)bad();
  let entries=0,pulses=0;
  for(const layer of layers){
    if(!layer||typeof layer.name!=='string'||!layer.name.trim()||layer.name.length>48||/[\x00-\x1f]/.test(layer.name))bad();
    const {amount,delta,restoreAmount,pulse}=layer;
    if(pulse!==undefined&&(++pulses>8||!validPulse(pulse)))bad();
    if(restoreAmount!==undefined&&(amount!==0||!Number.isFinite(restoreAmount)||restoreAmount<0||restoreAmount>1))bad();
    if(!Number.isFinite(amount)||amount<0||amount>1||!Array.isArray(delta)||!delta.length||delta.length%4)bad();
    entries+=delta.length/4;
    if(entries>MAX_LAYER_POINTS)throw Error(`Layers exceed ${MAX_LAYER_POINTS.toLocaleString()} point edits. Flatten or mix a smaller area.`);
    let prev=-1;
    for(let i=0;i<delta.length;i+=4){
      const v=delta[i];if(!Number.isInteger(v)||v<=prev||v>=count)bad();prev=v;
      for(let k=1;k<=3;k++)if(!Number.isFinite(delta[i+k])||Math.abs(delta[i+k])>20000)bad();
    }
  }
  return layers;
}
// A single index table is reused across layers. Zero means absent;
// positive entries index the first coordinate of a sparse XYZ offset.
function remapLayers(layers,count,order,parents=null){
  const lookup=new Uint32Array(count),result=[];
  let entries=0;
  for(const layer of layers){
    const src=layer.delta,delta=order?[]:src.slice();
    for(let i=0;i<src.length;i+=4)lookup[src[i]]=i+1;
    if(order){
      for(let v=0;v<order.length;v++){
        const a=lookup[order[v]];
        if(a)delta.push(v,src[a],src[a+1],src[a+2]);
      }
    }else{
      for(let i=0;i<parents.length;i+=2){
        const a=lookup[parents[i]],b=lookup[parents[i+1]];
        if(!a&&!b)continue;
        const x=((a&&src[a])+(b&&src[b]))/2;
        const y=((a&&src[a+1])+(b&&src[b+1]))/2;
        const z=((a&&src[a+2])+(b&&src[b+2]))/2;
        if(x||y||z)delta.push(count+i/2,x,y,z);
      }
    }
    for(let i=0;i<src.length;i+=4)lookup[src[i]]=0;
    entries+=delta.length/4;
    if(entries>MAX_LAYER_POINTS)throw Error(`Topology would exceed ${MAX_LAYER_POINTS.toLocaleString()} layer entries. Bake a layer first.`);
    if(delta.length)result.push({...layer,delta});
  }
  return result.length?result:undefined;
}
function bakeLayer(model,index){
  const layers=model.levels[0].layers;
  if(!layers?.[index])throw Error('Choose an existing sculpt layer.');
  storeLayers(model,layers.length===1?undefined:layers.filter((_,i)=>i!==index));
}
function storeLayers(model,layers){
  model.levels=model.levels.slice();model.levels[0]={...model.levels[0],layers};
}
// Capture evaluated displacement, not a second application of the mask.
// Finest-level UI selections are ordered and already bound the stroke.
function recordLayer(model,prior,name,ids=null,append=null){
  const layers=model.levels[0].layers||[],delta=[],p=model.positions;
  const count=ids?.length??model.weights.length;
  for(let j=0;j<count;j++){
    const v=ids?ids[j]:j,i=v*3;
    const x=p[i]-prior[i],y=p[i+1]-prior[i+1],z=p[i+2]-prior[i+2];
    if(x||y||z)delta.push(v,x,y,z);
  }
  if(!delta.length)throw Error('No geometry changes to record.');
  const next=layers.slice();
  const index=append?next.indexOf(append):next.length;
  let points=delta;
  if(append){
    if(index<0||append.amount!==1)throw Error('Recording layer changed.');
    // Merge ordered sparse displacements without mutating earlier undo states.
    const a=append.delta,b=delta;points=[];
    let i=0,j=0;
    while(i<a.length||j<b.length){
      const v=Math.min(a[i]??Infinity,b[j]??Infinity);
      let x=0,y=0,z=0;
      if(a[i]===v){x=a[i+1];y=a[i+2];z=a[i+3];i+=4}
      if(b[j]===v){x+=b[j+1];y+=b[j+2];z+=b[j+3];j+=4}
      if(x||y||z)points.push(v,x,y,z);
    }
  }
  const layer=points.length?{name,amount:1,delta:points}:null;
  if(layer&&append?.pulse)layer.pulse=append.pulse;
  if(layer)next[index]=layer;else next.splice(index,1);
  if(next.length)validateLayers(next,model.weights.length);
  storeLayers(model,next.length?next:undefined);
  return layer;
}
function keepLayer(model,mix,name,amount){
  const layers=model.levels[0].layers||[];
  if(layers.length>=8)throw Error('Eight layers already stored. Flatten before adding another.');
  if(!mix.count)throw Error('No editable shape differences.');
  const next=[...layers,{name,amount,delta:mix.capture()}];
  validateLayers(next,model.weights.length);
  const changed=mix.apply(model,amount);storeLayers(model,next);return changed;
}
function layerMixer(model,index,allowHidden=false){
  const {layers,locks}=model.levels[0],layer=layers?.[index];
  if(!layer)throw Error('Choose an existing sculpt layer.');
  if(!allowHidden&&layer.restoreAmount!==undefined)throw Error('Show this layer before editing it.');
  const {delta,amount,name}=layer,ids=[],labels=locks&&meshIslands(model).labels;
  for(let i=0;i<delta.length;i+=4){
    if(locks?.[labels[delta[i]]])throw Error('Unlock the affected parts before adjusting this layer.');
    ids.push(delta[i]);
  }
  const original=model.positions;
  return {ids,count:ids.length,amount,name,apply(out,value){
    if(!Number.isFinite(value)||value<0||value>1)throw Error('Invalid layer strength.');
    // Validate all affected coordinates before an in-place edit. No full
    // snapshot is needed: the sorted vertex IDs are unique.
    const scale=value-amount;
    for(let i=0;i<delta.length;i+=4)for(let k=0;k<3;k++){
      const x=Math.fround(original[3*delta[i]+k]+scale*delta[i+1+k]);
      if(Math.abs(x)>=10000)throw Error('Layer exceeds coordinate limits.');
    }
    for(let i=0;i<delta.length;i+=4)for(let k=0;k<3;k++){
      const j=3*delta[i]+k;
      out.positions[j]=original[j]+scale*delta[i+1+k];
    }
    return value===amount?0:ids.length;
  },save(out,value,label=name){
    const next=layers.slice();next[index]={...layer,amount:value,name:label};storeLayers(out,next);
  }};
}
function setLayerVisible(model,index,visible){
  const layers=model.levels[0].layers,layer=layers?.[index];
  if(!layer)throw Error('Choose an existing sculpt layer.');
  if(visible===(layer.restoreAmount===undefined))return;
  const mix=layerMixer(model,index,true),amount=visible?layer.restoreAmount:0;
  mix.apply(model,amount);
  const next=layers.slice();
  next[index]={...layer,amount};delete next[index].restoreAmount;
  if(!visible)next[index].restoreAmount=layer.amount;
  storeLayers(model,next);
  return mix.ids;
}
function layerLabel(value){
  const label=value.trim();
  if(!label||label.length>48||/[\x00-\x1f]/.test(label))throw Error('Enter a layer name of 1–48 characters.');
  return label;
}
function adjustLayer(model,index,value,name){
  const mix=layerMixer(model,index),label=name===undefined?mix.name:layerLabel(name);
  mix.apply(model,value);mix.save(model,value,label);
}
function snapshot({positions,weights,paint,levels,level}) {
  return atLevel({positions:positions.slice(),weights:weights.slice(),paint:paint.slice(),levels},level);
}
// Bind contiguous point runs to a parent-first rigid joint tree. Accept only
// plain, finite project data and never follow arbitrary parent references.
// Both live playback and GLB sampling use the same closed 120-frame curve.
function keyIndex(keys,frame){
  let lo=0,hi=keys.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(keys[mid][0]<frame)lo=mid+1;else hi=mid}
  return lo;
}
// A track is [swing, keys?, curve?] starting at `at`. Frames 0 and 120 are one
// pose: rest, unless the first key sits on frame 0 and closes the loop.
function trackAngle(track,frame,at=0){
  const keys=track[at+1];
  if(!keys)return frame%60?track[at]*Math.sin(frame*Math.PI/60):0;
  const seam=keys[0][0]===0?keys[0][1]:0;
  if(seam&&!frame)return seam;
  const lo=keyIndex(keys,frame);
  if(track[at+2]==='Flow')return flowAngle(keys,lo,frame);
  const [a,x]=keys[lo-1]||[0,seam],[b,y]=keys[lo]||[120,seam],t=b>a?(frame-a)/(b-a):1;
  if(track[at+2]==='Hold')return frame===b?y:x;
  if(track[at+2]==='Linear')return x+(y-x)*t;
  return x+(y-x)*t*t*(3-2*t);
}
// Pass through every key without stopping at it. A closed loop also keeps
// its speed across the seam; an open one eases out of and back into rest.
function flowAngle(keys,i,frame){
  const n=keys.length,closed=keys[0][0]===0;
  const at=k=>{
    if(!closed)return k<0?[0,0]:k>=n?[120,0]:keys[k];
    const turn=Math.floor(k/n),[f,a]=keys[k-turn*n];return [f+120*turn,a];
  };
  const [x1,y1]=at(i-1),[x2,y2]=at(i),h=x2-x1;
  if(h<=0)return y2;
  const slope=k=>{
    if(!closed&&(k<0||k>=n))return 0;
    const [a,b]=at(k-1),[c,d]=at(k+1);return (d-b)/(c-a);
  };
  const t=(frame-x1)/h,s=1-t;
  return s*s*(1+2*t)*y1+t*t*(3-2*t)*y2+t*s*h*(s*slope(i-1)-t*slope(i));
}
const jointAngle=(joint,frame)=>trackAngle(joint,frame,4);
// Smooth is implicit so old tracks keep the exact same serialized form.
function setKeyCurve(track,mode,at=4){
  if(!track[at+1]||!['Smooth','Flow','Linear','Hold'].includes(mode))throw Error('Choose a curve on a keyed joint.');
  if(mode==='Smooth')track.length=at+2;else track[at+2]=mode;
}
// Fine levels append vertices. Preview and GLB share the same binding prefix.
function activeRuns(runs,count){
  if(runs.at(-1)[0]===count)return runs;
  const active=[];
  for(const [end,id] of runs){active.push([Math.min(end,count),id]);if(end>=count)break}
  return active;
}
// Distance in rest space. The parent owns the pivot, the child the outer rim.
function hingeWeight(p,i,joint,hinge,parentWeights){
  if(hinge[2]==='mask')return 1-parentWeights[i/3]/255;
  const x=p[i]-joint[2],y=p[i+1]-joint[3],z=p[i+2]-hinge[1],r=hinge[2];
  const d=x*x+y*y+z*z;
  if(d>=r*r)return 1;
  const t=Math.sqrt(d)/r;
  return t*t*(3-2*t);
}
function setBlend(rig,id,radius){
  if(radius&&rig.joints[id][1]<0)throw Error('Blending requires a parent joint.');
  if(!radius&&!rig.hinges)return;
  rig.hinges??=rig.joints.map(()=>[2,0]);
  if(radius)rig.hinges[id][2]=radius;else rig.hinges[id].length=2;
  if(rig.parentWeights&&!rig.hinges.some(h=>h[2]==='mask'))delete rig.parentWeights;
}
// Capture once: later edits to protection must never change the animation.
function captureWeights(rig,id,mask){
  return writeParentWeights(rig,id,mask.length,i=>mask[i]);
}
// Project in rest space, including hidden fine vertices. Never use the
// artist's protection mask as temporary storage for a generated binding.
function blendAlong(model,rig,id,[a,b]){
  const p=model.positions,x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],length2=x*x+y*y+z*z;
  if(!Number.isFinite(length2)||length2<1e-12)throw Error('Separate the gradient endpoints by at least 0.000001 units.');
  return writeParentWeights(rig,id,p.length/3,v=>{
    const i=3*v,d=(p[i]-a[0])*x+(p[i+1]-a[1])*y+(p[i+2]-a[2])*z;
    const t=Math.max(0,Math.min(1,d/length2));
    return 1-t*t*(3-2*t);
  });
}
function writeParentWeights(rig,id,size,weight){
  setBlend(rig,id,'mask');
  const bytes=rig.parentWeights??=Array(size).fill(0);
  let start=0,count=0;
  for(const [end,bone] of rig.runs){
    if(bone===id)for(let i=start;i<end;i++){
      bytes[i]=Math.round(weight(i)*255);if(bytes[i])count++;
    }
    start=end;
  }
  return count;
}
// Apply only this binding. The rest-position falloff is evaluated even on
// finer cages, which aren't visible while editing a coarse level.
function maskFromJoint(model,rig,id){
  const hinge=rig?.hinges?.[id];
  if(!hinge?.[2])throw Error('Choose a joint with painted weights or a positive blend radius.');
  let start=0;
  for(const [end,bone] of rig.runs){
    if(bone===id)for(let v=start;v<end;v++){
      model.weights[v]=1-hingeWeight(model.positions,v*3,rig.joints[id],hinge,rig.parentWeights);
    }
    start=end;
  }
}
// Insert a neutral outer rotation at the same rest pivot. Keep the existing
// local track and skin on the inner joint; replace runs to invalidate caches.
function insertAxis(rig,id,axis){
  if(!Number.isInteger(id)||!rig?.joints[id])throw Error('Choose an existing joint.');
  if(rig.joints.length>=128)throw Error('Limit: 128 joints.');
  const hinges=rig.hinges??rig.joints.map(()=>[2,0]);
  if(![0,1,2].includes(axis)||axis===hinges[id][0])throw Error('Choose a different rotation axis.');
  const inner=rig.joints[id],[name,parent,x,y]=inner;
  const title=['Tilt','Turn','Roll'][axis]+' · '+name.slice(0,41).replace(/[\uD800-\uDBFF]$/,'');
  const runs=rig.runs.map(([end,j])=>[end,j>=id?j+1:j]);
  for(const joint of rig.joints)if(joint[1]>=id)joint[1]++;
  // Stored motion follows the original joint to its new number.
  rig.turns?.splice(id,0,null);
  for(const clip of rig.clips||[])for(const row of clip.motion)if(row[0]>=id)row[0]++;
  inner[1]=id;
  rig.joints.splice(id,0,[title,parent,x,y,0]);
  hinges.splice(id,0,[axis,hinges[id][1]]);
  rig.hinges=hinges;rig.runs=runs;
}
// One hinge track: [swing, keys?, curve?]. Half a turn either way is the
// most one rotation can express without choosing a direction for the player.
function validTrack(track){
  const [swing,keys,curve]=track;
  if(track.length<1||track.length>3||!Number.isFinite(swing)||Math.abs(swing)>180)return false;
  if(track.length===3&&!['Flow','Linear','Hold'].includes(curve))return false;
  if(track.length===1)return true;
  if(!Array.isArray(keys)||!keys.length||keys.length>120)return false;
  let last=-1;
  for(const key of keys){
    if(!Array.isArray(key)||key.length!==2||!Number.isInteger(key[0])||key[0]<=last||key[0]>=120||!Number.isFinite(key[1])||Math.abs(key[1])>180)return false;
    last=key[0];
  }
  return true;
}
// Up to two more axes on the same pivot, listed from the outside in.
function validTurns(list,axis){
  return list===null||Array.isArray(list)&&list.length>0&&list.length<3&&new Set([axis,...list.map(t=>t?.[0])]).size===list.length+1&&
    list.every(t=>Array.isArray(t)&&[0,1,2].includes(t[0])&&validTrack(t.slice(1)));
}
const clipLabel=value=>typeof value==='string'&&!!value.trim()&&value.length<=48&&!/[\x00-\x1f]/.test(value);
function validateRig(rig,count){
  const fail=()=>{throw Error('Invalid animation rig')};
  if(!rig||!Array.isArray(rig.joints)||!Array.isArray(rig.runs)||!rig.joints.length||rig.joints.length>128||rig.runs.length>count)fail();
  if(rig.hinges!==undefined){
    if(!Array.isArray(rig.hinges)||rig.hinges.length!==rig.joints.length)fail();
    for(const h of rig.hinges)if(!Array.isArray(h)||!(h.length===2||h.length===3&&(h[2]==='mask'||Number.isFinite(h[2])&&h[2]>0&&h[2]<=20))||![0,1,2].includes(h[0])||!Number.isFinite(h[1])||Math.abs(h[1])>10000)fail();
  }
  const bytes=rig.parentWeights,axis=i=>rig.hinges?.[i][0]??2;
  if(rig.hinges?.some(h=>h[2]==='mask')){
    if(!Array.isArray(bytes)||bytes.length!==count||!bytes.every(w=>Number.isInteger(w)&&w>=0&&w<=255))fail();
  }else if(bytes!==undefined)fail();
  rig.joints.forEach((joint,i)=>{
    if(!Array.isArray(joint)||joint.length<5||joint.length>7||rig.hinges?.[i][2]&&joint[1]===-1)fail();
    const [name,parent,x,y]=joint;
    if(typeof name!=='string'||name.length>48||!Number.isInteger(parent)||parent< -1||parent>=i||
      ![x,y].every(Number.isFinite)||Math.max(Math.abs(x),Math.abs(y))>10000||!validTrack(joint.slice(4)))fail();
  });
  if(rig.turns!==undefined&&(!Array.isArray(rig.turns)||rig.turns.length!==rig.joints.length||!rig.turns.every((list,i)=>validTurns(list,axis(i)))))fail();
  if(rig.clip!==undefined&&!clipLabel(rig.clip))fail();
  if(rig.clips!==undefined){
    if(!Array.isArray(rig.clips)||!rig.clips.length||rig.clips.length>15)fail();
    const names=new Set([rig.clip]);
    for(const clip of rig.clips){
      if(!clip||!clipLabel(clip.name)||names.has(clip.name)||!Array.isArray(clip.motion)||!Array.isArray(clip.pulses))fail();
      names.add(clip.name);
      let last=-1;
      for(const row of clip.motion){
        if(!Array.isArray(row)||row.length!==3||!Number.isInteger(row[0])||row[0]<=last||row[0]>=rig.joints.length||!Array.isArray(row[1])||!validTrack(row[1])||!validTurns(row[2],axis(row[0])))fail();
        last=row[0];
      }
      if(clip.pulses.length>8||!clip.pulses.every((p,i)=>Array.isArray(p)&&p.length===2&&Number.isInteger(p[0])&&p[0]>=0&&p[0]<8&&(!i||p[0]>clip.pulses[i-1][0])&&validPulse(p[1])))fail();
    }
  }
  let last=0;
  for(const row of rig.runs){
    if(!Array.isArray(row)||row.length!==2||!row.every(Number.isInteger)||row[0]<=last||row[1]<0||row[1]>=rig.joints.length)fail();
    last=row[0];
  }
  if(last!==count)fail();
  return rig;
}
// How each connected part answers light. Kept beside names and locks.
const PART_FINISHES=['Matte','Skin','Hair','Cloth','Metal','Lacquer','Glow','Glass'];
function validateFinishes(list,parts){
  if(!Array.isArray(list)||list.length!==parts||!list.every(f=>PART_FINISHES.includes(f)))throw Error('Invalid part finishes');
  return list;
}
// Everything a project keeps besides geometry. Projects and recovered drafts
// share this reader, so neither can quietly lose a rig, a layer or a name.
const PROJECT_FIELDS=['layers','rig','locks','partNames','finishes','look','lens','view'];
function attachMetadata(data,meta){
  const base=data.levels[0],parts=()=>meshIslands(data).groups.length;
  if(meta.layers!==undefined)base.layers=validateLayers(meta.layers,data.weights.length);
  if(meta.rig!==undefined)base.rig=validateRig(meta.rig,data.weights.length);
  if(meta.locks!==undefined){
    if(!Array.isArray(meta.locks)||meta.locks.length!==parts()||meta.locks.some(v=>typeof v!=='boolean'))throw Error('Invalid part locks');
    if(meta.locks.some(Boolean))base.locks=meta.locks;
  }
  if(meta.partNames!==undefined){
    if(!Array.isArray(meta.partNames)||meta.partNames.length!==parts()||
      meta.partNames.some(s=>typeof s!=='string'||s.length>48||/[\x00-\x1f]/.test(s)))throw Error('Invalid part names');
    base.partNames=meta.partNames;
  }
  if(meta.finishes!==undefined)base.finishes=validateFinishes(meta.finishes,parts());
  if(['Anime','Studio'].includes(meta.look))base.look=meta.look;
  if(['Long','Normal','Wide'].includes(meta.lens))base.lens=meta.lens;
  if(Array.isArray(meta.view)&&meta.view.length===2&&meta.view.every(Number.isFinite))base.view=meta.view;
  return data;
}
// IndexedDB clones typed arrays, so a draft skips all text conversion.
function draftRecord({positions,weights,paint,levels,level},id){
  const base=levels[0],record={id,name:base.name||'Sculpt',time:Date.now(),positions,weights,paint,level,
    depth:levels.length,baseCount:base.count,faces:base.faces,source:base.source,
    splits:levels.some(l=>l.splitParts)?levels.slice(1).map(l=>l.splitParts??null):undefined};
  for(const key of PROJECT_FIELDS)if(base[key]!==undefined)record[key]=base[key];
  return record;
}
function restoreDraft(record){
  // Rebuild subdivision links using the same validation as file import.
  const data=readProject({version:2,p:record.positions,mask:record.weights,
    colors:record.paint,faces:record.faces,baseCount:record.baseCount,
    depth:record.depth,level:record.level,splits:record.splits,source:record.source},true);
  data.levels[0].name=record.name;
  return attachMetadata(data,record);
}
function filterMask(mesh,action,subset=null){
  const {weights,levels,level}=mesh,count=subset?.length??weights.length;
  if(action==='clear'&&!subset){weights.fill(0);return}
  if(action==='clear'||action==='invert'||action==='sharp'){
    for(let j=0;j<count;j++){
      const i=subset?subset[j]:j;
      weights[i]=action==='clear'?0:action==='invert'?1-weights[i]:Math.min(1,Math.max(0,2*weights[i]-.5));
    }
    return;
  }
  // Only actual splits double the filter radius on each component.
  const {faces}=levels.at(-1),blur=action==='blur';
  let passes=2**(levels.length-1-level),limits,labels;
  if(levels.some((l,i)=>i>level&&l.splitParts)){
    const islands=meshIslands(mesh);labels=islands.labels;
    limits=new Uint8Array(islands.groups.length).fill(1);passes=1;
    for(let l=level+1;l<levels.length;l++){
      const ids=levels[l].splitParts??limits.keys();
      for(const id of ids)passes=Math.max(passes,limits[id]*=2);
    }
  }
  const index=faceIncidence(faces,weights.length),{starts,triangles}=index;
  const scratch=index.scratch??=new Float32Array(weights.length);
  let src=weights,dest=scratch;
  for(let pass=0;pass<passes;pass++){
    for(let i=0;i<count;i++){
      const a=subset?subset[i]:i;
      if(limits&&pass>=limits[labels[a]]){dest[a]=src[a];continue}
      const start=starts[a],end=starts[a+1];
      let value=src[a];
      if(blur){
        // Each triangle lists the point itself once. Take that share out.
        value*=2-end+start;
        for(let t=start;t<end;t++){const f=triangles[t];value+=src[faces[f]]+src[faces[f+1]]+src[faces[f+2]]}
        value/=2+2*(end-start);
      }else if(action==='grow'){
        for(let t=start;t<end&&value<1;t++){const f=triangles[t];value=Math.max(value,src[faces[f]],src[faces[f+1]],src[faces[f+2]])}
      }else{
        for(let t=start;t<end&&value>0;t++){const f=triangles[t];value=Math.min(value,src[faces[f]],src[faces[f+1]],src[faces[f+2]])}
      }
      dest[a]=value;
    }
    const swap=src;src=dest;dest=swap;
  }
  if(src!==weights){
    if(subset){for(const i of subset)weights[i]=src[i]}
    else weights.set(src);
  }
}
// Object-space transforms shared by brushes, region masks and cursor guides.
// Each row maps a point (or displacement) to one symmetry copy.
function symmetryGroup(mirrors=0,axis=2,repeats=1){
  const matrices=[];
  for(let i=0;i<(repeats>1?repeats:8);i++){
    if(repeats===1&&(i&mirrors)!==i)continue;
    const m=[1,0,0,0,1,0,0,0,1];
    if(repeats===1){
      for(let k=0;k<3;k++)if(i&(1<<k))m[k*4]=-1;
    }else{
      const a=(axis+1)%3,b=(axis+2)%3,t=2*Math.PI*i/repeats;
      m[4*a]=m[4*b]=Math.cos(t);m[3*a+b]=-Math.sin(t);m[3*b+a]=Math.sin(t);
    }
    matrices.push(m);
  }
  return {matrices,mirrors:repeats===1?mirrors:0,axis:repeats===1?-1:axis};
}
function mapped(m,v){
  return [0,3,6].map(i=>m[i]*v[0]+m[i+1]*v[1]+m[i+2]*v[2]);
}
// Use only the nearest stamp per vertex. Copies that overlap must not stack
// pressure, paint opacity, or smoothing along the symmetry seams.
function nearestStamp(p,i,stamps,radius2){
  let best=-1;
  for(let j=0;j<stamps.length;j++){
    const c=stamps[j],x=p[i]-c[0],y=p[i+1]-c[1],z=p[i+2]-c[2];
    const d=x*x+y*y+z*z;
    if(d<radius2){radius2=d;best=j}
  }
  return best;
}
// Premultiplied RGBA lets erasing reveal the current viewport material.
function paintDab({positions,weights,paint},rgb,strength,center=null,radius=1,group=symmetryGroup(),falloff=1,alpha=null,indexForStroke=null,stroke=null){
  const stamps=center&&group.matrices.map(m=>mapped(m,center));
  const subset=indexForStroke?.(stamps,radius);
  const count=subset?subset.length:weights.length;
  const source=stroke?stroke.before.paint:paint;
  const coverage=stroke?(stroke.coverage??=new Float32Array(weights.length)):null;
  for(let point=0;point<count;point++){
    const v=subset?subset[point]:point;
    const i=3*v,j=4*v;
    let amount=Math.abs(strength)*(1-weights[v]);
    if(!amount) continue;
    if(center){
      const index=indexForStroke?.owner?.[v]??nearestStamp(positions,i,stamps,radius*radius);
      if(index<0)continue;
      const c=stamps[index];
      const d=((positions[i]-c[0])**2+(positions[i+1]-c[1])**2+(positions[i+2]-c[2])**2)/(radius*radius);
      amount*=alpha?alpha(index,positions[i]-c[0],positions[i+1]-c[1],positions[i+2]-c[2],d):(1-d)**(2*falloff);
    }
    // Accumulate coverage before quantizing, so a soft pen can deposit or
    // erase less than half a byte per dab without losing the whole stroke.
    if(coverage)amount=coverage[v]+=amount*(1-coverage[v]);
    let changed=false;
    for(let k=0;k<4;k++){
      const target=strength<0?0:k===3?255:rgb[k];
      const value=Math.round(source[j+k]*(1-amount)+target*amount);
      if(value!==paint[j+k]){paint[j+k]=value;changed=true}
    }
    if(changed){stroke?.attribute?.add(v);stroke?.log?.add(v)}
  }
}
function sourceCoordinates(p,levels){
  const source=levels?.[0].source;
  return i=>source?p[i]*source.scale+source.center[i%3]:p[i];
}
// The one lookup table per topology: which triangles touch each point, in
// file order. Shading, smoothing, islands, mask filters, open borders and
// linked brushes all walk it. Subdividing or importing makes a new one.
const incidenceCache=new WeakMap();
function faceIncidence(faces,size){
  const known=incidenceCache.get(faces);
  if(known)return known;
  const starts=new Uint32Array(size+1),triangles=new Uint32Array(faces.length);
  for(let j=0;j<faces.length;j++)starts[faces[j]]++;
  for(let i=1;i<=size;i++)starts[i]+=starts[i-1];
  // Fill backwards so the end offsets become starts, with no cursor copy.
  for(let j=faces.length-3;j>=0;j-=3)for(let k=j+2;k>=j;k--)triangles[--starts[faces[k]]]=j;
  const incidence={starts,triangles};incidenceCache.set(faces,incidence);
  return incidence;
}
function incidentNormal(p,faces,n,v,{starts,triangles}){
  let nx=0,ny=0,nz=0;
  for(let t=starts[v];t<starts[v+1];t++){
    const i=triangles[t],a=3*faces[i],b=3*faces[i+1],c=3*faces[i+2];
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
    const u=p[c]-p[a],r=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
    nx=Math.fround(nx+(y*w-z*r));ny=Math.fround(ny+(z*u-x*w));nz=Math.fround(nz+(x*r-y*u));
  }
  const len=Math.sqrt(nx*nx+ny*ny+nz*nz)||1;
  n[3*v]=nx/len;n[3*v+1]=ny/len;n[3*v+2]=nz/len;
}
// Upload spans per buffer. Finer blocks on dense meshes keep one brush dab
// from resending its whole neighborhood of the vertex array.
const uploadBlocks=size=>Math.max(32,Math.min(1024,Math.ceil(size/2048)));
function normalEdits(model,part=null){
  const {p,faces}=model,size=p.length/3,incidence=faceIncidence(faces,size),{starts,triangles}=incidence;
  const limit=(part?.vertices.length??size)/6,blocks=uploadBlocks(size),block=Math.ceil(size/blocks);
  const low=new Uint32Array(blocks),high=new Uint32Array(blocks),ranges=[];
  // One byte per point answers three questions: waiting for this flush,
  // moved during the stroke, shaded during the stroke.
  const flags=new Uint8Array(size),WAITING=1,MOVED=2,SHADED=4;
  const queue=growing(Uint32Array,256),moved=growing(Uint32Array,256),shaded=growing(Uint32Array,256),list=log=>log.data.subarray(0,log.length);
  const edits={add,flush,incidence,whole:false,recent:new Uint32Array(0),get moved(){return list(moved)},get shaded(){return list(shaded)}};
  function add(v){if(!(flags[v]&WAITING)){flags[v]|=WAITING;queue.push(v)}}
  function flush(n,pending=null){
    const changed=queue.length;
    edits.recent=queue.data.slice(0,changed);
    // Expand only original edits, not the neighbors appended here.
    for(let j=0;j<changed;j++){
      const v=queue.data[j];
      if(!(flags[v]&MOVED)){flags[v]|=MOVED;moved.push(v)}
      if(queue.length<limit)for(let t=starts[v];t<starts[v+1];t++){
        const i=triangles[t];add(faces[i]);add(faces[i+1]);add(faces[i+2]);
      }
    }
    const count=queue.length,ids=queue.data;
    if(count>=limit){
      for(let j=0;j<count;j++)flags[ids[j]]&=~WAITING;
      queue.clear();normals(model,n,part);
      if(part){for(const v of part.vertices)if(!(flags[v]&SHADED)){flags[v]|=SHADED;shaded.push(v)}}
      else edits.whole=true;
      return part?.ranges??null;
    }
    // Merge events waiting for the same draw, but not earlier frames.
    if(pending!==ranges){low.fill(size);high.fill(0)}
    for(let j=0;j<count;j++){
      const v=ids[j],slot=Math.floor(v/block);
      if(flags[v]&SHADED)flags[v]&=~WAITING;else{flags[v]=flags[v]&~WAITING|SHADED;shaded.push(v)}
      if(v<low[slot])low[slot]=v;if(v>=high[slot])high[slot]=v+1;
      incidentNormal(p,faces,n,v,incidence);
    }
    queue.clear();ranges.length=0;
    let covered=0;
    for(let i=0;i<blocks;i++)if(high[i]){
      const length=3*(high[i]-low[i]);covered+=length;ranges.push({start:3*low[i],length});
    }
    return covered<p.length*.75?ranges:null;
  }
  return edits;
}
// Shading changes for the points that moved and for their neighbors.
function normalPatch({p,faces},ids){
  if(ids.length>p.length/6)return null;
  const size=p.length/3,incidence=faceIncidence(faces,size),{starts,triangles}=incidence,touched=new Set(ids);
  for(const v of ids)for(let t=starts[v];t<starts[v+1];t++){
    const i=triangles[t];touched.add(faces[i]);touched.add(faces[i+1]);touched.add(faces[i+2]);
  }
  return {vertices:Array.from(touched),incidence,ranges:uploadRanges(touched,size)};
}
// Paint and mask may accumulate across many pointer events before a draw.
// Keep at most one half-open span per block, in vertex units.
function attributeEdits(size){
  const blocks=uploadBlocks(size),low=new Uint32Array(blocks).fill(size),high=new Uint32Array(blocks),block=Math.ceil(size/blocks);
  function add(v){
    if(v>=size)return; // Paint also writes hidden refinement levels.
    const slot=Math.floor(v/block);
    if(v<low[slot])low[slot]=v;
    if(v>=high[slot])high[slot]=v+1;
  }
  function ranges(){
    let count=0;const spans=[];
    for(let i=0;i<blocks;i++)if(high[i]){
      const length=high[i]-low[i];count+=length;
      spans.push({start:low[i],length});
    }
    return count<size*.75?spans:null;
  }
  return {add,ranges};
}
// Spans of XYZ values covering these points, or null when a full upload wins.
function uploadRanges(ids,size){
  const edits=attributeEdits(size);
  for(const v of ids)edits.add(v);
  const ranges=edits.ranges();
  if(ranges)for(const span of ranges){span.start*=3;span.length*=3}
  return ranges;
}
function normals({p,faces},n,patch=null) {
  if(patch?.incidence){
    for(const v of patch.vertices)incidentNormal(p,faces,n,v,patch.incidence);
    return;
  }
  if(patch){
    for(const id of patch.vertices)n[3*id]=n[3*id+1]=n[3*id+2]=0;
  }else n.fill(0);
  const triangles=patch?patch.offsets.length:faces.length/3;
  for(let f=0;f<triangles;f++) {
    const i=patch?patch.offsets[f]:3*f;
    const a=faces[i]*3,b=faces[i+1]*3,c=faces[i+2]*3;
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2];
    const u=p[c]-p[a],v=p[c+1]-p[a+1],w=p[c+2]-p[a+2];
    for(let j=i;j<i+3;j++) {
      const k=faces[j]*3;
      n[k]+=y*w-z*v;n[k+1]+=z*u-x*w;n[k+2]+=x*v-y*u;
    }
  }
  const count=patch?patch.vertices.length:n.length/3;
  for(let v=0;v<count;v++) {
    const i=3*(patch?patch.vertices[v]:v);
    const len=Math.sqrt(n[i]*n[i]+n[i+1]*n[i+1]+n[i+2]*n[i+2])||1;
    n[i]/=len;n[i+1]/=len;n[i+2]/=len;
  }
}
// Column-major view rotation. Inverse is its transpose.
function unrotate(m,x,y,z){return [0,3,6].map(i=>m[i]*x+m[i+1]*y+m[i+2]*z)}
function projectPoint(p,m,view,i){
  for(let k=0;k<3;k++)view[i+k]=m[k]*p[i]+m[k+3]*p[i+1]+m[k+6]*p[i+2];
}
// Orthographic projection preserves triangle weights, so a posed hit can
// also sample rest coordinates, protection and unlit material color.
function sampleTriangle({vertex,b,c,r,q},values,width,k=0){
  return (1-r-q)*values[width*vertex+k]+r*values[width*b+k]+q*values[width*c+k];
}
function sampleRGB(face,paint,base){
  const remaining=255-sampleTriangle(face,paint,4,3);
  return [0,1,2].map(k=>Math.round(sampleTriangle(face,paint,4,k)+base[k]*remaining));
}
// Points on an open rim, or where more than two faces share an edge. Count
// how often each neighbor appears around a point, then reset only those slots.
function borderFlags(faces,size){
  const index=faceIncidence(faces,size);
  if(index.border)return index.border;
  const {starts,triangles}=index,flags=new Uint8Array(size),uses=new Uint16Array(size);
  for(let v=0;v<size;v++){
    const end=starts[v+1];
    for(let t=starts[v];t<end;t++)for(let i=triangles[t],stop=i+3;i<stop;i++)uses[faces[i]]++;
    uses[v]=0;
    for(let t=starts[v];t<end;t++)for(let i=triangles[t],stop=i+3;i<stop;i++){
      const w=faces[i];if(!uses[w])continue;
      if(uses[w]!==2)flags[v]=1;
      uses[w]=0;
    }
  }
  return index.border=flags;
}
// Topology, not distance, determines connectivity. Use the finest graph so a
// pick on a coarse triangle also selects all of its subdivision descendants.
function meshIslands(mesh){
  const size=mesh.weights.length,{faces}=mesh.levels.at(-1),index=faceIncidence(faces,size);
  if(index.islands)return index.islands;
  const {starts,triangles}=index,labels=new Int32Array(size).fill(-1),groups=[];
  for(let seed=0;seed<size;seed++){
    if(labels[seed]!==-1||starts[seed]===starts[seed+1])continue;
    const id=groups.length,group=[seed];labels[seed]=id;
    for(let j=0;j<group.length;j++){
      const a=group[j];
      for(let t=starts[a];t<starts[a+1];t++)for(let i=triangles[t],stop=i+3;i<stop;i++){
        const b=faces[i];
        if(labels[b]===-1){labels[b]=id;group.push(b)}
      }
    }
    groups.push(group);
  }
  return index.islands={groups,labels};
}
// Lock arrays are replaced, never mutated. Cache one ordered list per cage
// and lock revision; painting at a coarse level still uses the finest list.
function unlockedVertices(model,all=false){
  const locks=model.levels[0].locks;
  if(!locks)return null;
  const islands=meshIslands(model),level=all?model.levels.length-1:model.level;
  if(islands.lockKey!==locks){islands.lockKey=locks;islands.unlocked=[]}
  if(!islands.unlocked[level]){
    const ids=[],count=model.levels[level].count;
    for(let i=0;i<count;i++)if(!locks[islands.labels[i]])ids.push(i);
    islands.unlocked[level]=Uint32Array.from(ids);
  }
  return islands.unlocked[level];
}
// Preserve original vertex and face order. All faces in an island are internal,
// so its normal update needs neither a boundary pass nor a per-vertex flag array.
function islandPatch(mesh,id,level=mesh.level){
  const islands=meshIslands(mesh),{faces,count}=mesh.levels[level];
  islands.patches??=new WeakMap();
  let patches=islands.patches.get(faces);
  if(!patches){
    patches=islands.groups.map(()=>({vertices:[],offsets:[]}));
    for(let i=0;i<count;i++)patches[islands.labels[i]]?.vertices.push(i);
    for(let i=0;i<faces.length;i+=3)patches[islands.labels[faces[i]]].offsets.push(i);
    islands.patches.set(faces,patches);
  }
  const patch=patches[id];
  if(!patch)throw Error('Select a valid connected part.');
  if(patch.ranges===undefined)patch.ranges=uploadRanges(patch.vertices,count);
  return patch;
}
function extractPart(mesh,id){
  const bindings=rigRemap(mesh.levels[0].rig);
  const {vertices}=islandPatch(mesh,id,mesh.levels.length-1);
  const remap=new Map(),positions=new Float32Array(vertices.length*3),weights=new Float32Array(vertices.length),paint=new Uint8Array(vertices.length*4);
  vertices.forEach((old,i)=>{
    bindings?.append(old);remap.set(old,i);weights[i]=mesh.weights[old];
    for(let k=0;k<3;k++)positions[3*i+k]=mesh.positions[3*old+k];
    for(let k=0;k<4;k++)paint[4*i+k]=mesh.paint[4*old+k];
  });
  const levels=mesh.levels.map((original,l)=>{
    const {vertices,offsets}=islandPatch(mesh,id,l);
    const faces=new Uint32Array(3*offsets.length);
    offsets.forEach((offset,i)=>{
      for(let k=0;k<3;k++)faces[3*i+k]=remap.get(original.faces[offset+k]);
    });
    const level={count:vertices.length,faces};
    if(l===0){
      if(bindings)level.rig=bindings.rig;
      if(original.locks?.[id])level.locks=[true];
      if(original.partNames?.[id])level.partNames=[original.partNames[id]];
      if(original.finishes)level.finishes=[original.finishes[id]];
      if(original.look)level.look=original.look;
      if(original.lens)level.lens=original.lens;
      level.source=original.source;
      level.name=(original.name||'Sculpt')+'-part-'+(id+1);
    }else{
      const previous=mesh.levels[l-1].count,parents=[];
      for(const v of vertices)if(v>=previous){
        const i=2*(v-previous);
        parents.push(remap.get(original.parents[i]),remap.get(original.parents[i+1]));
      }
      level.parents=new Uint32Array(parents);
      if(original.splitParts)level.splitParts=original.splitParts.includes(id)?[0]:[];
    }
    return level;
  });
  if(mesh.levels[0].layers)levels[0].layers=remapLayers(mesh.levels[0].layers,mesh.weights.length,vertices);
  return atLevel({positions,weights,paint,levels},mesh.level);
}
function partCapacity(mesh,id){
  const fine=mesh.levels.at(-1),part=islandPatch(mesh,id,mesh.levels.length-1);
  return fine.count+part.vertices.length<=MAX_POINTS&&fine.faces.length+3*part.offsets.length<=MAX_INDICES;
}
function duplicatePart(mesh,id,direction){
  if(!partCapacity(mesh,id))throw Error('Copy exceeds the mesh limit.');
  if(!/^[+-][XYZ]$/.test(direction))throw Error('Choose a copy direction.');
  const axis='XYZ'.indexOf(direction[1]);
  let low=Infinity,high=-Infinity;
  for(const v of meshIslands(mesh).groups[id]){
    const x=mesh.positions[3*v+axis];low=Math.min(low,x);high=Math.max(high,x);
  }
  const shift=(direction[0]==='+'?1:-1)*Math.max(.1,1.1*(high-low));
  if(Math.max(Math.abs(Math.fround(low+shift)),Math.abs(Math.fround(high+shift)))>=10000)throw Error('Copy is outside the editable range.');
  return rebuildParts(mesh,id,axis,shift);
}
function removePart(mesh,id){
  if(meshIslands(mesh).groups.length<2)throw Error('Keep at least one part.');
  return rebuildParts(mesh,id);
}
// Each cage is a prefix of the next one. Append only NEW vertices per level,
// originals first, then copies, so subdividing the saved base recreates the
// exact same edge order. Never weld coincident vertices or resample detail.
function rebuildParts(mesh,id,axis=-1,shift=0){
  const copy=axis!==-1,{labels}=meshIslands(mesh),bindings=rigRemap(mesh.levels[0].rig);
  const size=mesh.weights.length+(copy?1:-1)*islandPatch(mesh,id,mesh.levels.length-1).vertices.length;
  const positions=new Float32Array(3*size),weights=new Float32Array(size),paint=new Uint8Array(4*size);
  const order=mesh.levels[0].layers?new Uint32Array(size):null;
  const original=new Uint32Array(mesh.weights.length),duplicate=copy?new Uint32Array(mesh.weights.length):null;
  let count=0,previous=0;
  const levels=mesh.levels.map((level,l)=>{
    const part=islandPatch(mesh,id,l),parents=[],faces=new Uint32Array(level.faces.length+(copy?3:-3)*part.offsets.length);
    function append(v,map){
      bindings?.append(v);
      const target=count++;if(order)order[target]=v;
      map[v]=target;weights[target]=mesh.weights[v];
      for(let k=0;k<3;k++)positions[3*target+k]=mesh.positions[3*v+k]+(map===duplicate&&k===axis?shift:0);
      for(let k=0;k<4;k++)paint[4*target+k]=mesh.paint[4*v+k];
      if(l){
        const j=2*(v-previous);
        parents.push(map[level.parents[j]],map[level.parents[j+1]]);
      }
    }
    for(let v=previous;v<level.count;v++)if(copy||labels[v]!==id)append(v,original);
    if(copy)for(const v of part.vertices)if(v>=previous)append(v,duplicate);
    let cursor=0;
    function triangle(i,map){for(let k=0;k<3;k++)faces[cursor++]=map[level.faces[i+k]]}
    for(let i=0;i<level.faces.length;i+=3)if(copy||labels[level.faces[i]]!==id)triangle(i,original);
    if(copy)for(const i of part.offsets)triangle(i,duplicate);
    previous=level.count;
    if(l){
      const next={faces,count,parents:new Uint32Array(parents)};
      if(level.splitParts){
        if(copy){
          next.splitParts=level.splitParts.slice();
          if(next.splitParts.includes(id))next.splitParts.push(meshIslands(mesh).groups.length);
        }else next.splitParts=level.splitParts.filter(v=>v!==id).map(v=>v>id?v-1:v);
      }
      return next;
    }
    const partNames=level.partNames?.slice();
    const finishes=level.finishes?.slice();
    if(copy)partNames?.push(partNames[id]);else partNames?.splice(id,1);
    if(copy)finishes?.push(finishes[id]);else finishes?.splice(id,1);
    const locks=level.locks?.slice();
    if(copy)locks?.push(locks[id]);else locks?.splice(id,1);
    return {...level,partNames,finishes,locks:locks?.some(Boolean)?locks:undefined,rig:bindings?.rig,faces,count};
  });
  if(order)levels[0].layers=remapLayers(mesh.levels[0].layers,mesh.weights.length,order);
  return atLevel({positions,weights,paint,levels},mesh.level);
}
// A positive view-space Z normal faces the orthographic camera. This is
// independent of occlusion and uses the same column-major matrix as picking.
function frontSelection(n,rotation,part=null){
  const count=part?part.length:n.length/3,ids=[];
  for(let j=0;j<count;j++){
    const v=part?part[j]:j,i=3*v;
    if(n[i]*rotation[2]+n[i+1]*rotation[5]+n[i+2]*rotation[8]>0)ids.push(v);
  }
  return ids;
}
// A Move drag always deforms the same points relative to its starting mesh.
function moveSelection(p,center,radius,group,part=null,state=null){
  const stamps=group.matrices.map(m=>mapped(m,center)),ids=[],owners=state?[]:null;
  const count=part?part.length:p.length/3;
  for(let i=0;i<count;i++){
    const vertex=part?part[i]:i;
    const owner=nearestStamp(p,vertex*3,stamps,radius*radius);
    if(owner>=0){ids.push(vertex);owners?.push(owner)}
  }
  if(state){state.owners=Uint8Array.from(owners);state.moveGroup=group;state.moveStamps=stamps}
  return ids;
}
// Keep only the in-radius component reached from contact, per symmetry copy.
// A picked triangle anchors the primary even if another sheet is closer.
// Mirrored copies and XYZ jobs have no picked triangle: seed at nearest point.
function connectedMove(p,center,radius,group,part,state,faces,contact=null){
  if(state.edgeDistance)return edgeMove(p,center,radius,group,part,state,faces,contact);
  const stamps=group.matrices.map(m=>mapped(m,center));
  const index=surfaceDabs(p,faces,part,contact&&{vertex:contact[0],b:contact[1],c:contact[2]});
  index(stamps,radius);
  // Recording and localized updates expect ascending IDs, not traversal order.
  const ids=[],owners=[];
  for(let v=0;v<index.owner.length;v++)if(index.owner[v]>=0){ids.push(v);owners.push(index.owner[v])}
  state.connected=true;state.owners=Uint8Array.from(owners);state.moveGroup=group;state.moveStamps=stamps;
  return ids;
}
// One reusable flood per stroke. Only clear points touched on the previous dab.
// contact is updated in place by pick. Coarse Paint uses the finest graph and
// the hit island, since the displayed triangle need not exist at that level.
function surfaceDabs(p,faces,part,contact=null,islands=null,tree=null){
  const size=p.length/3,{starts,triangles}=faceIncidence(faces,size);
  const visit=new Uint8Array(size),owner=new Int8Array(size).fill(-1),queue=[],ids=[],corners=[];
  if(part)for(const v of part)visit[v]=1;
  else visit.fill(1);
  function distance(v,c){
    const i=v*3,x=p[i]-c[0],y=p[i+1]-c[1],z=p[i+2]-c[2];
    return x*x+y*y+z*z;
  }
  function index(stamps,radius){
    for(const v of ids){owner[v]=-1;visit[v]=1}
    ids.length=0;
    const r2=radius*radius;
    if(contact){corners[0]=contact.vertex;corners[1]=contact.b;corners[2]=contact.c}
    for(let j=0;j<stamps.length;j++){
      const c=stamps[j],mark=j+2;
      if(j&&stamps.slice(0,j).some(s=>s.every((x,k)=>Math.abs(x-c[k])<1e-12)))continue;
      // Mirrored copies have no picked triangle: start at the nearest point.
      let candidates=part;
      if(!j&&contact)candidates=islands?islands.groups[islands.labels[contact.vertex]]:corners;
      else if(tree)candidates=nearPoints(tree,[c],radius);
      let seed=-1,best=r2;
      for(let k=0;k<(candidates?candidates.length:size);k++){
        const v=candidates?candidates[k]:k;
        if(!visit[v])continue;
        const d=distance(v,c);
        if(d<best||d===best&&seed>=0&&v<seed){best=d;seed=v}
      }
      if(seed<0)continue;
      queue.length=0;queue.push(seed);visit[seed]=mark;
      for(let head=0;head<queue.length;head++){
        const v=queue[head],prior=owner[v];
        if(prior<0)ids.push(v);
        if(prior<0||distance(v,c)<distance(v,stamps[prior]))owner[v]=j;
        for(let t=starts[v];t<starts[v+1];t++)for(let i=triangles[t],stop=i+3;i<stop;i++){
          const w=faces[i];
          if(visit[w]&&visit[w]!==mark&&distance(w,c)<r2){visit[w]=mark;queue.push(w)}
        }
      }
    }
    return ids;
  }
  index.owner=owner;
  return index;
}
// Radius-bounded multi-source Dijkstra. Each vertex has at most one heap
// slot. Compare owners after distance so overlapping mirrors never stack.
function edgeMove(p,center,radius,group,part,state,faces,contact){
  const stamps=group.matrices.map(m=>mapped(m,center)),size=p.length/3;
  const {starts,triangles}=faceIncidence(faces,size);
  const dist=new Float64Array(size).fill(radius),owner=new Uint8Array(size);
  const heap=[],slot=new Int32Array(size).fill(part?-2:-1);
  if(part)for(const v of part)slot[v]=-1;
  const less=(a,b)=>dist[a]<dist[b]||dist[a]===dist[b]&&owner[a]<owner[b];
  function place(i,v){heap[i]=v;slot[v]=i}
  function offer(v,d,j){
    if(slot[v]===-2||d>=radius||d>dist[v]||d===dist[v]&&j>=owner[v])return;
    dist[v]=d;owner[v]=j;
    let i=slot[v]<0?heap.length:slot[v];
    while(i>0){
      const parent=(i-1)>>1;
      if(!less(v,heap[parent]))break;
      place(i,heap[parent]);i=parent;
    }
    place(i,v);
  }
  for(let j=0;j<stamps.length;j++){
    const c=stamps[j],primary=j===0&&contact;
    if(j&&stamps.slice(0,j).some(s=>s.every((x,k)=>Math.abs(x-c[k])<1e-12)))continue;
    const ids=primary||part;
    let best=radius*radius,seed=-1;
    for(let k=0;k<(ids?ids.length:size);k++){
      const v=ids?ids[k]:k,i=3*v;
      const d=(p[i]-c[0])**2+(p[i+1]-c[1])**2+(p[i+2]-c[2])**2;
      if(primary)offer(v,Math.sqrt(d),j);
      else if(d<best){seed=v;best=d}
    }
    if(seed>=0)offer(seed,Math.sqrt(best),j);
  }
  while(heap.length){
    const v=heap[0],last=heap.pop();slot[v]=-2;
    if(heap.length){
      let i=0;
      while(i*2+1<heap.length){
        let child=i*2+1;
        if(child+1<heap.length&&less(heap[child+1],heap[child]))child++;
        if(!less(heap[child],last))break;
        place(i,heap[child]);i=child;
      }
      place(i,last);
    }
    const a=3*v;
    for(let t=starts[v];t<starts[v+1];t++)for(let k=triangles[t],stop=k+3;k<stop;k++){
      const w=faces[k],b=3*w;
      if(slot[w]===-2||dist[w]<dist[v])continue;
      const x=p[a]-p[b],y=p[a+1]-p[b+1],z=p[a+2]-p[b+2];
      offer(w,dist[v]+Math.sqrt(x*x+y*y+z*z),owner[v]);
    }
  }
  const ids=[];
  for(let v=0;v<size;v++)if(dist[v]<radius)ids.push(v);
  state.connected=true;state.moveGroup=group;state.moveStamps=stamps;
  state.owners=Uint8Array.from(ids,v=>owner[v]);
  state.pathLengths=Float64Array.from(ids,v=>dist[v]);
  return ids;
}
// Elastic Move solves a grab inside a soft solid that cannot be compressed, so
// clay pushed in one place bulges out in another. Three regularized Kelvinlets
// of nearby sizes cancel each other far away (de Goes and James, 2017): volume
// holds and the pull stays local. Two numbers per point: how much of the pull
// it follows directly, and how much it flows along its offset from the grip.
const ELASTIC_REACH=3;
function elasticField(stroke,radius){
  if(stroke.flow)return stroke.flow;
  const {ids,owners,moveStamps,before:{p}}=stroke,flow=stroke.flow=new Float64Array(2*ids.length),edge=(ELASTIC_REACH*radius)**2;
  const sizes=[.95,1.12,1.33].map(s=>(s*radius)**2),[a,b,c]=sizes,shares=[1,-(c-a)/(c-b),(b-a)/(c-b)];
  const scale=1/shares.reduce((sum,w,k)=>sum+w/Math.sqrt(sizes[k]),0);
  for(let j=0;j<ids.length;j++){
    const i=3*ids[j],o=moveStamps[owners[j]],d=(p[i]-o[0])**2+(p[i+1]-o[1])**2+(p[i+2]-o[2])**2,rim=Math.max(0,1-(d/edge)**3);
    let direct=0,along=0;
    for(let k=0;k<3;k++){const e=d+sizes[k],r=Math.sqrt(e);direct+=shares[k]*(.5+sizes[k]/(2*e))/r;along+=shares[k]*.5/(e*r)}
    flow[2*j]=rim*scale*direct;flow[2*j+1]=rim*scale*along;
  }
  return flow;
}
// Move already freezes the contact geometry. Cache only the spatial factor:
// pressure, masks and direction remain independent on every sample.
function moveFalloff(stroke,radius,falloff){
  const {owners,ids,moveStamps,before,core=0}=stroke;
  if(stroke.moveWeights&&stroke.weightCurve===falloff&&stroke.weightCore===core)return stroke.moveWeights;
  const p=before.p,weights=stroke.moveWeights??=new Float64Array(ids.length);
  for(let j=0;j<ids.length;j++){
    let d;
    if(stroke.pathLengths)d=(stroke.pathLengths[j]/radius)**2;
    else{
      const i=ids[j]*3,c=moveStamps[owners[j]],x=c[0]-p[i],y=c[1]-p[i+1],z=c[2]-p[i+2];
      d=(x*x+y*y+z*z)/(radius*radius);
    }
    const t=core?Math.max(0,Math.sqrt(d)-core)/(1-core):0;
    weights[j]=(1-(core?t*t:d))**(2*falloff);
  }
  stroke.weightCurve=falloff;stroke.weightCore=core;
  return weights;
}
// Freeze the permitted coordinate bits once per selected point. The stroke's
// contact, symmetry and rest positions are fixed; pressure and core are not.
function moveAxes(stroke,center,group,centered){
  const {ids,before:{p}}=stroke,{axis,mirrors}=group,axes=new Uint8Array(ids.length);
  let allow=7;
  for(let k=0;k<3;k++)if(((mirrors&(1<<k))&&Math.abs(center[k])<1e-7)||(centered&&k!==axis))allow&=~(1<<k);
  if(!mirrors&&axis<0)return axes.fill(allow);
  const u=(axis+1)%3,v=(axis+2)%3;
  for(let j=0;j<ids.length;j++){
    const i=3*ids[j];let bits=allow;
    if(axis>=0&&Math.abs(p[i+u])+Math.abs(p[i+v])<1e-7)bits&=1<<axis;
    if(mirrors)for(let k=0;k<3;k++)if((mirrors&(1<<k))&&Math.abs(p[i+k])<1e-7)bits&=~(1<<k);
    axes[j]=bits;
  }
  return axes;
}
const stage={ids:new Uint32Array(1024),p:new Float32Array(3072)},spare={x:0,y:0,z:0,q:{}};
// Returns the largest coordinate change, so a bounding tree can stay
// conservative until it is updated.
function dab({p,mask,faces},n,tool,center,radius,strength,group,delta,falloff=1,alpha=null,indexForStroke=null,stroke=null) {
  let plane,rings,farthest=0,staged=0;
  // Owners index the symmetry copies at contact, even if the next stroke's settings change.
  if(stroke?.moveGroup)group=stroke.moveGroup;
  const stamps=stroke?.moveStamps??group.matrices.map(m=>mapped(m,center));
  // Pressure may narrow the footprint while height still follows the radius.
  const reach=stroke?.reach??radius,custom=stroke?.shift;
  const subset=tool==='Move'?stroke?.ids:indexForStroke?.(stamps,reach);
  const total=subset?subset.length:mask.length;
  const polish=tool==='Polish';let planeOffset=0;
  const steady=stroke?.load;
  if(tool==='Flatten'||(tool==='Clay'&&!steady)||polish) {
    plane=[0,0,0];
    let sum=0,x=0,y=0,z=0;
    for(let point=0;point<total;point++){
      const i=3*(subset?subset[point]:point);
      const dist=(p[i]-center[0])**2+(p[i+1]-center[1])**2+(p[i+2]-center[2])**2;
      if(dist>=reach*reach)continue;
      // A protected neighbor must not steer the shared brush plane.
      const weight=(1-dist/(reach*reach))*(1-mask[i/3]);
      for(let k=0;k<3;k++)plane[k]+=n[i+k]*weight;
      if(polish){sum+=weight;x+=p[i]*weight;y+=p[i+1]*weight;z+=p[i+2]*weight}
    }
    const len=Math.hypot(...plane)||1;
    plane=plane.map(x=>x/len);
    if(polish){
      if(!sum)return 0;
      planeOffset=(x/sum-center[0])*plane[0]+(y/sum-center[1])*plane[1]+(z/sum-center[2])*plane[2];
    }
  }
  const relax=tool==='Relax';
  const pinned=stroke?.pinBorder&&(tool==='Move'||tool==='Pull'||tool==='Smooth'||relax)?borderFlags(faces,mask.length):null;
  // Write only after every average is taken, so point order cannot matter.
  if(tool==='Smooth'||relax){
    rings=faceIncidence(faces,mask.length);
    if(stage.ids.length<total){stage.ids=new Uint32Array(total);stage.p=new Float32Array(3*total)}
  }
  const directions=(plane||delta)&&group.matrices.map(m=>mapped(m,plane||delta));
  const axis=group.axis,u=(axis+1)%3,v=(axis+2)%3;
  const centered=axis>=0&&Math.hypot(center[u],center[v])<1e-7;
  const layer=tool==='Layer',owners=tool==='Move'&&stroke?.owners;
  const source=owners?stroke.before.p:layer||steady?stroke.base:p;
  if(owners&&stroke.elastic){
    const flow=elasticField(stroke,radius),axes=stroke.moveAxes??=moveAxes(stroke,center,group,centered);
    for(let j=0;j<total;j++){
      const a=subset[j];if(pinned?.[a])continue;
      const i=3*a,bits=axes[j],k=owners[j],dir=directions[k],c=stamps[k],amount=strength*(1-mask[a]),x=source[i]-c[0],y=source[i+1]-c[1],z=source[i+2]-c[2];
      const direct=flow[2*j]*amount,along=flow[2*j+1]*(x*dir[0]+y*dir[1]+z*dir[2])*amount;
      if(bits&1)p[i]=source[i]+dir[0]*direct+x*along;
      if(bits&2)p[i+1]=source[i+1]+dir[1]*direct+y*along;
      if(bits&4)p[i+2]=source[i+2]+dir[2]*direct+z*along;
    }
    return 0;
  }
  const weights=owners&&!alpha?moveFalloff(stroke,radius,falloff):null;
  if(weights){
    const axes=stroke.moveAxes??=moveAxes(stroke,center,group,centered);
    for(let j=0;j<total;j++){
      const a=subset[j];if(pinned?.[a])continue;
      const i=3*a,bits=axes[j],dir=directions[owners[j]],amount=strength*weights[j]*(1-mask[a]);
      if(bits&1)p[i]=source[i]+dir[0]*amount;
      if(bits&2)p[i+1]=source[i+1]+dir[1]*amount;
      if(bits&4)p[i+2]=source[i+2]+dir[2]*amount;
    }
    return 0;
  }
  for(let point=0;point<total;point++) {
    const a=subset?subset[point]:point;
    if(pinned?.[a])continue;
    const i=a*3,j=owners?owners[point]:indexForStroke?.owner?.[a]??nearestStamp(source,i,stamps,reach*reach);
    if(j<0)continue;
    const c=stamps[j],direction=directions?.[j];
    let dx,dy,dz,d,w;
    if(weights)w=strength*weights[point];
    else{
      dx=c[0]-source[i];dy=c[1]-source[i+1];dz=c[2]-source[i+2];
      d=(dx*dx+dy*dy+dz*dz)/(reach*reach);if(d>=1)continue;
      w=strength*(alpha?alpha(j,-dx,-dy,-dz,d):(tool==='Clay'||tool==='Pull'?1-d*d:1-d)**(2*falloff));
    }
    if(tool==='Mask'){
      const old=mask[a];mask[a]=Math.max(0,Math.min(1,old+w));
      if(mask[a]!==old){stroke?.attribute?.add(a);stroke?.log?.add(a)}
      continue;
    }
    // Layer keeps only the strongest influence per vertex, not a running sum.
    if(layer){
      if(Math.abs(w)<=stroke.peak[a])continue;
      stroke.peak[a]=Math.abs(w);
    }
    let amount=w*(1-mask[a]);
    if(!amount&&!layer&&!owners)continue;
    // Integrate along frozen normals. A smooth ceiling avoids a hard plateau
    // while preserving the wider, flatter Clay footprint and partial masks.
    if(steady){
      const clay=tool==='Clay',cap=clay ? .26 : .34;
      steady[a]+=w*(stroke.flow??1)*(clay ? .075 : .095)/cap;
      amount=cap*Math.tanh(steady[a])*(1-mask[a]);
    }
    let sx=0,sy=0,sz=0;
    if(rings){
      // Every triangle around the point lists the point itself once.
      const start=rings.starts[a],end=rings.starts[a+1],count=end-start;
      if(!count)continue;
      for(let t=start;t<end;t++){
        const f=rings.triangles[t],b=3*faces[f],c=3*faces[f+1],e=3*faces[f+2];
        sx+=p[b]+p[c]+p[e];sy+=p[b+1]+p[c+1]+p[e+1];sz+=p[b+2]+p[c+2]+p[e+2];
      }
      sx=(sx-count*p[i])/(2*count)-p[i];sy=(sy-count*p[i+1])/(2*count)-p[i+1];sz=(sz-count*p[i+2])/(2*count)-p[i+2];
      if(relax){
        const normal=sx*n[i]+sy*n[i+1]+sz*n[i+2];
        sx-=normal*n[i];sy-=normal*n[i+1];sz-=normal*n[i+2];
      }
    }
    const height=plane ? dx*direction[0]+dy*direction[1]+dz*direction[2]+planeOffset : 0;
    if(polish&&height*strength>=0)continue;
    stroke?.edits?.add(a);
    const onAxis=axis>=0&&Math.abs(source[i+u])+Math.abs(source[i+v])<1e-7;
    if(custom&&!rings){
      const q=spare.q;q.x=p[i];q.y=p[i+1];q.z=p[i+2];q.nx=n[i];q.ny=n[i+1];q.nz=n[i+2];q.dx=dx;q.dy=dy;q.dz=dz;q.distance=Math.sqrt(d);q.radius=radius;q.delta=direction;
      spare.x=spare.y=spare.z=0;custom(spare,q);
      if(!(Number.isFinite(spare.x)&&Number.isFinite(spare.y)&&Number.isFinite(spare.z)))throw Error('This brush returned a broken offset.');
    }
    if(rings){stage.ids[staged]=a;stage.p[3*staged]=p[i];stage.p[3*staged+1]=p[i+1];stage.p[3*staged+2]=p[i+2]}
    for(let k=0;k<3;k++) {
      const mirror=group.mirrors&(1<<k);
      if((mirror&&Math.abs(source[i+k])<1e-7)||(onAxis&&k!==axis))continue;
      let shift;
      if(rings)shift=k===0?sx:k===1?sy:sz;
      else if(custom)shift=k===0?spare.x:k===1?spare.y:spare.z;
      else if(tool==='Move'||tool==='Pull')shift=((mirror&&Math.abs(center[k])<1e-7)||(centered&&k!==axis))?0:direction[k];
      else if(tool==='Pinch')shift=(k===0?dx:k===1?dy:dz)*.25;
      else if(tool==='Crease')shift=(k===0?dx:k===1?dy:dz)*.22-n[i+k]*radius*.11*(1-d)**4;
      else if(plane){
        const step=tool==='Clay'?Math.max(0,radius*.13+height*Math.sign(strength))*.55:height*.65;
        shift=direction[k]*(polish?-Math.abs(step):step);
      }else shift=n[i+k]*radius*(steady?1:layer?stroke.height:.095);
      const next=source[i+k]+shift*amount,change=Math.abs(next-p[i+k]);
      if(change>farthest)farthest=change;
      if(rings)stage.p[3*staged+k]=next;else p[i+k]=next;
    }
    if(rings)staged++;
  }
  for(let j=0;j<staged;j++){const i=3*stage.ids[j];p[i]=stage.p[3*j];p[i+1]=stage.p[3*j+1];p[i+2]=stage.p[3*j+2]}
  return farthest;
}
// Round off a fresh split with Loop's weights, so new points follow the curve
// the coarse polygons only suggest. Open rims curve along themselves. Masked
// points, locked parts and edges shared by more than two faces stay put.
function smoothSplit(model){
  const {levels,level,positions:p,weights}=model,{faces:fine,parents}=levels[level],count=levels[level-1].count,added=levels[level].count-count;
  const {locks}=levels[0],labels=locks&&meshIslands(model).labels,from=p.slice(0,3*count);
  const across=new Float64Array(3*added),uses=new Uint8Array(added),ring=new Float64Array(3*count),links=new Uint16Array(count),rim=new Float64Array(3*count),rims=new Uint8Array(count);
  const sum=(to,i,v)=>{to[3*i]+=from[3*v];to[3*i+1]+=from[3*v+1];to[3*i+2]+=from[3*v+2]};
  // A split triangle became four, listed as (a,d,f) (d,b,e) (f,e,c) (d,e,f).
  for(let j=0;j<fine.length;){
    if(fine[j+1]<count){j+=3;continue}
    const a=fine[j],b=fine[j+4],c=fine[j+8];
    for(const [mid,far] of [[fine[j+1],c],[fine[j+5],a],[fine[j+2],b]]){const e=mid-count;sum(across,e,far);if(uses[e]<3)uses[e]++}
    j+=12;
  }
  for(let e=0;e<added;e++){
    const a=parents[2*e],b=parents[2*e+1];
    if(uses[e]===2){sum(ring,a,b);sum(ring,b,a);links[a]++;links[b]++}
    else{sum(rim,a,b);sum(rim,b,a);rims[a]=Math.min(9,rims[a]+(uses[e]===1?1:9));rims[b]=Math.min(9,rims[b]+(uses[e]===1?1:9))}
  }
  const move=(v,x,y,z)=>{
    if(locks?.[labels[v]])return;
    const free=1-weights[v],i=3*v;p[i]+=free*(x-p[i]);p[i+1]+=free*(y-p[i+1]);p[i+2]+=free*(z-p[i+2]);
  };
  for(let v=0;v<count;v++){
    const n=links[v],i=3*v;
    if(rims[v]===2)move(v,.75*from[i]+.125*rim[i],.75*from[i+1]+.125*rim[i+1],.75*from[i+2]+.125*rim[i+2]);
    else if(!rims[v]&&n>2){const w=n===3?3/16:3/(8*n),own=1-n*w;move(v,own*from[i]+w*ring[i],own*from[i+1]+w*ring[i+1],own*from[i+2]+w*ring[i+2])}
  }
  for(let e=0;e<added;e++)if(uses[e]===2){
    const a=3*parents[2*e],b=3*parents[2*e+1],i=3*e;
    move(count+e,.375*(from[a]+from[b])+.125*across[i],.375*(from[a+1]+from[b+1])+.125*across[i+1],.375*(from[a+2]+from[b+2])+.125*across[i+2]);
  }
  return model;
}
// Ear clipping for one outline of [x,y] corners, counterclockwise. O(n^2) on
// the outline only, which is short; the mesh around it is never scanned.
function triangulate(points){
  const ids=points.map((_,i)=>i),out=[];
  const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  let guard=ids.length*ids.length;
  while(ids.length>3&&guard-->0){
    let clipped=false;
    for(let i=0;i<ids.length;i++){
      const a=ids[(i+ids.length-1)%ids.length],b=ids[i],c=ids[(i+1)%ids.length],[A,B,C]=[a,b,c].map(k=>points[k]);
      if(turn(A,B,C)<=1e-14)continue;
      if(ids.some(k=>k!==a&&k!==b&&k!==c&&turn(A,B,points[k])>=0&&turn(B,C,points[k])>=0&&turn(C,A,points[k])>=0))continue;
      out.push(a,b,c);ids.splice(i,1);clipped=true;break;
    }
    if(!clipped)break;
  }
  if(ids.length!==3||turn(...ids.map(k=>points[k]))<-1e-9)throw Error('This outline crosses itself.');
  return out.concat(ids);
}
