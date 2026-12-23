'use strict';
// Parent-first rigid transforms. Each row stores three rotation terms and
// one translation. A local hinge mixes only two columns of its parent.
// Cache by immutable binding runs. Radius and pivot edits need no new patch
// unless the set of softened joints changes.
const blendPatches=new WeakMap();
function blendPatch(rig,faces,p,layers=null){
  const selected=rig.hinges?.map(h=>Number(!!h[2]))||[],key=selected.join('');
  const old=blendPatches.get(rig.runs);
  if(old?.faces===faces&&old.key===key&&old.layers===layers)return old.patch;
  const ids=jointVertices(rig.runs,p.length/3,selected);
  if(layers)for(const {delta} of layers)for(let i=0;i<delta.length&&delta[i]*3<p.length;i+=4)ids.push(delta[i]);
  const patch=normalPatch({faces,p},ids);
  blendPatches.set(rig.runs,{faces,key,layers,patch});return patch;
}
function poseRig(rig,frame,rest,out,restNormals,normalsOut,faces,layers=null){
  if(layers){
    out.set(rest);
    for(const {delta,amount,pulse:[peak,target,start,end,keys]} of layers){
      const scale=(target-amount)*pulseWeight(peak,frame,start,end,keys);
      if(!scale)continue;
      for(let i=0;i<delta.length&&delta[i]*3<out.length;i+=4){
        const j=delta[i]*3;
        for(let k=0;k<3;k++)out[j+k]+=scale*delta[i+k+1];
      }
    }
    // Add all offsets before skinning. Keep weights bound to rest.
    return skinPose(rig,frame,out,out,restNormals,normalsOut,faces,rest,layers);
  }
  return skinPose(rig,frame,rest,out,restNormals,normalsOut,faces,rest);
}
// Rotate a transform about one axis through a rest-space pivot. A zero turn
// returns the same array, so still joints cost nothing further.
function turnAbout(base,axis,degrees,pivot){
  if(!degrees)return base;
  const angle=degrees*Math.PI/180,u=(axis+1)%3,v=(axis+2)%3,c=Math.cos(angle),s=Math.sin(angle),m=base.slice();
  for(let row=0;row<12;row+=4){
    const a=row+u,b=row+v;
    m[a]=base[a]*c+base[b]*s;m[b]=base[b]*c-base[a]*s;
    m[row+3]+=(base[a]-m[a])*pivot[u]+(base[b]-m[b])*pivot[v];
  }
  return m;
}
// Where every joint stands at one frame. Still joints share their parent's row.
function rigWorld(rig,frame){
  const world=[],identity=[1,0,0,0,0,1,0,0,0,0,1,0];
  let moving=false;
  for(const joint of rig.joints){
    const [,parent,x,y]=joint,id=world.length,base=world[parent]||identity;
    const [axis,z]=rig.hinges?.[id]||[2,0],pivot=[x,y,z];
    let m=base;
    // Outer axes first. Each one turns the axes listed after it.
    const extras=rig.turns?.[id];
    if(extras)for(const track of extras)m=turnAbout(m,track[0],trackAngle(track,frame,1),pivot);
    m=turnAbout(m,axis,jointAngle(joint,frame),pivot);
    if(m!==base)moving=true;
    world.push(m);
  }
  return {world,moving};
}
function skinPose(rig,frame,rest,out,restNormals,normalsOut,faces,bind,layers){
  const {world,moving}=rigWorld(rig,frame);
  if(!moving&&!layers){out.set(rest);normalsOut.set(restNormals);return world}
  let i=0,soft=false;
  for(const [end,id] of rig.runs){
    const hinge=rig.hinges?.[id],joint=rig.joints[id];
    if(hinge?.[2]){
      soft=true;
      const parent=world[joint[1]],child=world[id];
      for(;i<end*3;i+=3){
        const w=hingeWeight(bind,i,joint,hinge,rig.parentWeights),x=rest[i],y=rest[i+1],z=rest[i+2];
        for(let row=0;row<3;row++){
          const r=row*4;
          const a=parent[r]*x+parent[r+1]*y+parent[r+2]*z+parent[r+3];
          const b=child[r]*x+child[r+1]*y+child[r+2]*z+child[r+3];
          out[i+row]=a+(b-a)*w;
        }
      }
      continue;
    }
    const [a,b,c,tx,d,e,f,ty,g,h,k,tz]=world[id];
    for(;i<end*3;i+=3){
      const x=rest[i],y=rest[i+1],z=rest[i+2];
      out[i]=a*x+b*y+c*z+tx;out[i+1]=d*x+e*y+f*z+ty;out[i+2]=g*x+h*y+k*z+tz;
      if(i<restNormals.length){
        const u=restNormals[i],v=restNormals[i+1],w=restNormals[i+2];
        normalsOut[i]=a*u+b*v+c*w;normalsOut[i+1]=d*u+e*v+f*w;normalsOut[i+2]=g*u+h*v+k*w;
      }
    }
  }
  if((soft||layers)&&restNormals.length){
    const p=out.subarray(0,restNormals.length);
    normals({p,faces},normalsOut,blendPatch(rig,faces,p,layers));
  }
  return world;
}
// Resolve a batch of rigid groups in one pass over all subdivision levels.
// Later assignments win; earlier joints remain available as parents.
function bindingBatch(model,rig){
  const {labels,groups}=meshIslands(model),pending=new Map();
  function add(ids,parent,name){
    if(!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!groups[id])||!rig.joints[parent]||rig.joints.length>=128)return false;
    let x=0,y=0,z=0,count=0;
    for(const id of ids){
      pending.set(id,rig.joints.length);
      for(const v of groups[id]){x+=model.positions[3*v];y+=model.positions[3*v+1];z+=model.positions[3*v+2];count++}
    }
    rig.hinges??=rig.joints.map(()=>[2,0]);
    rig.hinges.push([2,z/count]);
    rig.joints.push([name||`Part ${ids[0]+1}`,parent,x/count,y/count,0]);
    rig.turns?.push(null);
    return true;
  }
  function commit(){
    if(!pending.size)return;
    const runs=[];let v=0;
    for(const [end,bone] of rig.runs)for(;v<end;v++){
      const joint=pending.get(labels[v])??bone;
      if(runs.at(-1)?.[1]===joint)runs.at(-1)[0]=v+1;
      else runs.push([v+1,joint]);
    }
    rig.runs=runs;pending.clear();
  }
  return {add,commit};
}
// Parent-first joint order makes the entire branch a single forward pass.
function jointBranch(joints,id,children){
  const selected=new Uint8Array(joints.length);selected[id]=1;
  if(children)for(let i=id+1;i<joints.length;i++)if(selected[joints[i][1]])selected[i]=1;
  return selected;
}
// Skip unrelated binding runs without scanning their vertices. Active cages
// are a prefix of the rest mesh; a run can straddle that boundary.
function jointVertices(runs,count,selected){
  const vertices=[];let start=0;
  for(const [end,id] of runs){
    if(selected[id])for(let v=start;v<Math.min(end,count);v++)vertices.push(v);
    if(end>=count)break;
    start=end;
  }
  return vertices;
}
// A sphere around the rest bounds follows a rigid joint through every
// rotation without zoom pumping or a second scan of the posed vertices.
function trackingSphere(p,ids){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(const v of ids)for(let k=0;k<3;k++){
    const x=p[3*v+k];lo[k]=Math.min(lo[k],x);hi[k]=Math.max(hi[k],x);
  }
  const center=lo.map((x,k)=>(x+hi[k])/2);
  let radius2=0;
  for(const v of ids){
    const i=3*v;
    radius2=Math.max(radius2,(p[i]-center[0])**2+(p[i+1]-center[1])**2+(p[i+2]-center[2])**2);
  }
  return {center,span:Math.max(.00001,2*Math.sqrt(radius2))};
}
function trackedCenter({center:[x,y,z]},m,r){
  const a=m[0]*x+m[1]*y+m[2]*z+m[3],b=m[4]*x+m[5]*y+m[6]*z+m[7],c=m[8]*x+m[9]*y+m[10]*z+m[11];
  return [r[0]*a+r[3]*b+r[6]*c,r[1]*a+r[4]*b+r[7]*c,r[2]*a+r[5]*b+r[8]*c];
}
// Parent-first IDs keep existing bindings stable and rule out cycles in O(1).
function reviseJoint(rig,id,{name,parent}){
  const j=rig.joints[id];
  if(!j)throw Error('Choose an existing joint.');
  if(parent!==undefined&&(!Number.isInteger(parent)||parent< -1||parent>=id))throw Error('Choose an earlier joint or no parent.');
  if(name!==undefined&&(!name.trim()||name.length>48||/[\x00-\x1f]/.test(name)))throw Error('Enter a joint name of 1–48 characters.');
  if(parent===-1&&rig.hinges?.[id][2])setBlend(rig,id,0);
  if(parent!==undefined)j[1]=parent;
  if(name!==undefined)j[0]=name.trim();
}
// Copy one track, shifted in time. A closed loop wraps around the seam, and
// gains a key there; an open one must stay inside the clip.
function shiftTrack(track,at,sign,offset){
  const own=structuredClone(track.slice(at)),keys=own[1];own[0]*=sign;
  if(!keys)return own;
  const closed=keys[0][0]===0;
  own[1]=keys.map(([f,a])=>[closed?((f+offset)%120+120)%120:f+offset,sign*a]).sort((a,b)=>a[0]-b[0]);
  if(closed&&own[1][0][0])own[1].unshift([0,sign*trackAngle(track,((-offset)%120+120)%120,at)]);
  return own;
}
function transferTrack(rig,to,from,invert=false,offset=0){
  const target=rig.joints[to],source=rig.joints[from],sign=invert?-1:1;
  if(!target||!source||to===from)throw Error('Select two different joints.');
  if(!Number.isInteger(offset))throw Error('Enter a whole number of frames.');
  const axis=i=>rig.hinges?.[i]?.[0]??2,extras=axis(to)===axis(from)?rig.turns?.[from]:null;
  const keyed=[source[5],...(extras||[]).map(t=>t[2])].filter(Boolean);
  if(offset&&!keyed.length)throw Error('Add keys to the source before shifting motion.');
  const open=keyed.filter(k=>k[0][0]!==0);
  if(offset&&open.length){
    const low=Math.min(...open.map(k=>k[0][0])),high=Math.max(...open.map(k=>k.at(-1)[0]));
    if(low+offset<1||high+offset>119)throw Error(`Keep keys in frames 1–119. Use an offset from ${1-low} to ${119-high}.`);
  }
  target.splice(4,3,...shiftTrack(source,4,sign,offset));
  // The other axes travel along when both joints share a main axis.
  if(extras){
    rig.turns[to]=extras.map(t=>[t[0],...shiftTrack(t,1,sign,offset)]);
  }
}
// A joint without points of its own yet. Skinning or binding fills it.
function addJoint(rig,parent,[x,y,z],name=''){
  if(rig.joints.length>=128)throw Error('Limit: 128 joints.');
  if(parent!==-1&&!rig.joints[parent])throw Error('Choose an existing joint.');
  rig.hinges??=rig.joints.map(()=>[2,0]);rig.hinges.push([parent<0?2:rig.hinges[parent][0],z]);rig.turns?.push(null);
  return rig.joints.push([name.trim().slice(0,48)||'Joint '+(rig.joints.length+1),parent,x,y,0])-1;
}
// Children, points and later numbers all close the gap. The parent inherits,
// or the first child when a root goes.
function removeJoint(rig,id){
  if(!rig.joints[id])throw Error('Choose an existing joint.');
  if(rig.joints.length<2)throw Error('Keep at least one joint.');
  const parent=rig.joints[id][1],child=rig.joints.findIndex(j=>j[1]===id),heir=parent>=0?parent:child>=0?child:id?0:1,next=i=>i-Number(i>id);
  rig.joints.forEach((j,i)=>{if(j[1]===id)j[1]=parent>=0?parent:i===heir?-1:heir});
  const runs=[],weights=rig.parentWeights;let start=0;
  for(const [end,j] of rig.runs){
    // What the lost joint shared with its parent is the parent's alone now.
    if(weights&&(j===id||parent<0&&j===heir))weights.fill(0,start,end);
    const to=next(j===id?heir:j);
    if(runs.at(-1)?.[1]===to)runs.at(-1)[0]=end;else runs.push([end,to]);start=end;
  }
  rig.runs=runs;if(parent<0&&rig.hinges?.[heir])rig.hinges[heir].length=2;
  rig.joints.splice(id,1);rig.hinges?.splice(id,1);rig.turns?.splice(id,1);
  for(const j of rig.joints)if(j[1]>=0)j[1]=next(j[1]);
  for(const clip of rig.clips||[])clip.motion=clip.motion.filter(row=>row[0]!==id).map(([i,...rest])=>[next(i),...rest]);
  if(weights&&!rig.hinges.some(h=>h[2]==='mask'))delete rig.parentWeights;
}
function bindIsland(model,rig,id,parent,name){
  const batch=bindingBatch(model,rig);
  if(!batch.add(Array.isArray(id)?id:[id],parent,name))return false;
  batch.commit();return true;
}
// ---- Extra axes, clips and chains ----
// The track for one axis of a joint: its own hinge, or an extra turn.
function axisTrack(rig,id,axis,create=false){
  if(axis===(rig.hinges?.[id][0]??2))return {track:rig.joints[id],at:4};
  let track=rig.turns?.[id]?.find(t=>t[0]===axis);
  if(!track&&create){
    rig.hinges??=rig.joints.map(()=>[2,0]);
    rig.turns??=rig.joints.map(()=>null);
    track=[axis,0];(rig.turns[id]??=[]).push(track);
    // One fixed order for every joint: X carries Y carries Z.
    rig.turns[id].sort((a,b)=>a[0]-b[0]);
  }
  return track?{track,at:1}:null;
}
function setTrack(track,at,keys,curve){
  track.length=at+1;track[at]=0;track.push(keys);
  if(curve&&curve!=='Smooth')track.push(curve);
}
const isStill=(track,at)=>!track[at]&&!track[at+1];
// Drop axes that no longer turn, then the whole table when it is empty.
function tidyTurns(rig){
  if(!rig.turns)return;
  rig.turns=rig.turns.map(list=>{const kept=list?.filter(t=>!isStill(t,1));return kept?.length?kept:null});
  if(!rig.turns.some(Boolean))delete rig.turns;
}
// Only moving joints and layers are stored. The skeleton itself is shared.
function captureClip(rig,layers){
  tidyTurns(rig);
  const motion=[];
  rig.joints.forEach((joint,id)=>{
    const turns=rig.turns?.[id]??null;
    if(turns||!isStill(joint,4))motion.push([id,structuredClone(joint.slice(4)),structuredClone(turns)]);
  });
  const pulses=[];(layers||[]).forEach((l,i)=>{if(l.pulse)pulses.push([i,structuredClone(l.pulse)])});
  return {name:rig.clip||'Sway',motion,pulses};
}
function applyClip(rig,layers,{name,motion,pulses}){
  rig.clip=name;delete rig.turns;
  for(const joint of rig.joints){joint.length=5;joint[4]=0}
  for(const layer of layers||[])delete layer.pulse;
  for(const [id,own,turns] of motion){
    rig.joints[id].splice(4,1,...structuredClone(own));
    if(turns)(rig.turns??=rig.joints.map(()=>null))[id]=structuredClone(turns);
  }
  for(const [i,pulse] of pulses)if(layers?.[i])layers[i].pulse=structuredClone(pulse);
}
function clipName(rig,value){
  const name=value?.trim();
  if(!clipLabel(name))throw Error('Enter a clip name of 1–48 characters.');
  if([rig.clip||'Sway',...(rig.clips||[]).map(c=>c.name)].includes(name))throw Error('That clip name is taken.');
  return name;
}
// The active clip lives in the joints, so every existing tool edits it
// directly. The others wait in `clips` and trade places in O(moving joints).
function addClip(rig,layers,value,duplicate=false){
  if((rig.clips?.length||0)>=15)throw Error('Limit: 16 clips.');
  const name=clipName(rig,value),current=captureClip(rig,layers);
  (rig.clips??=[]).push(current);
  applyClip(rig,layers,duplicate?{...current,name}:{name,motion:[],pulses:[]});
}
function switchClip(rig,layers,index){
  const next=rig.clips?.[index];
  if(!next)throw Error('Choose an existing clip.');
  rig.clips[index]=captureClip(rig,layers);applyClip(rig,layers,next);
}
function removeClip(rig,layers){
  if(!rig.clips?.length)throw Error('Keep at least one clip.');
  applyClip(rig,layers,rig.clips.pop());
  if(!rig.clips.length)delete rig.clips;
}
// Follow-through for hair, cloth and tails. Each child repeats the motion of
// the link above it, later and by a different amount, and the loop closes.
function swayChain(rig,root,{axis=2,degrees=8,lag=6,growth=1.25,cycles=1,offset=0,keys=8}={}){
  if(!rig.joints[root])throw Error('Choose an existing joint.');
  if(![0,1,2].includes(axis)||![degrees,lag,growth,offset].every(Number.isFinite)||growth<=0||![1,2,3].includes(cycles))throw Error('Check the chain settings.');
  const depth=new Map([[root,0]]);
  for(let i=root+1;i<rig.joints.length;i++)if(depth.has(rig.joints[i][1]))depth.set(i,depth.get(rig.joints[i][1])+1);
  for(const [id,d] of depth){
    const amount=Math.max(-180,Math.min(180,degrees*growth**d)),{track,at}=axisTrack(rig,id,axis,true),list=[];
    for(let k=0;k<keys*cycles;k++){
      const frame=Math.round(120*k/(keys*cycles)),angle=amount*Math.sin(2*Math.PI*(cycles*(frame-offset-lag*d)/120));
      list.push([frame,Math.round(angle*100)/100]);
    }
    setTrack(track,at,list,'Flow');
  }
  tidyTurns(rig);
  return depth.size;
}
