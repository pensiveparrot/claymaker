'use strict';
// Put two sculpts into one scene: a figure and her dragon, a hand and its cup.
// Both keep their place and size in the world, their parts, paint, masks and
// layers. Skeletons stand side by side, and clips of the same name play
// together. Several levels become one, at the finest.
function combine(first,second){
  const sides=[first,second].map(model=>{
    const {positions:p,weights,paint,levels}=model,base=levels[0];
    return {p,weights,paint,faces:levels.at(-1).faces,base,count:weights.length,rig:base.rig&&structuredClone(base.rig),layers:structuredClone(base.layers??[]),source:base.source??{center:[0,0,0],scale:1},parts:meshIslands(model).groups.length};
  });
  const [a,b]=sides,count=a.count+b.count;
  if(count>MAX_POINTS||a.faces.length+b.faces.length>MAX_INDICES)throw Error(`Together they exceed ${MAX_POINTS.toLocaleString()} points. Reduce one of them first.`);
  // Points of the second in the first one's own coordinates.
  const grow=b.source.scale/a.source.scale,shift=[0,1,2].map(k=>(b.source.center[k]-a.source.center[k])/a.source.scale),place=(v,k)=>v*grow+shift[k];
  if(!(grow>1e-6&&grow<1e6)||shift.some(v=>Math.abs(v)>5000))throw Error('These two are too far apart, or too different in size, to share a scene.');
  const join=(Type,x,y)=>{const out=new Type(x.length+y.length);out.set(x);out.set(y,x.length);return out};
  const p=join(Float32Array,a.p,b.p),faces=join(Uint32Array,a.faces,b.faces);
  for(let i=a.p.length;i<p.length;i++)p[i]=place(p[i],i%3);
  for(let i=a.faces.length;i<faces.length;i++)faces[i]+=a.count;
  const scene=singleLevel(p,join(Float32Array,a.weights,b.weights),faces),base=scene.levels[0];
  scene.paint.set(a.paint);scene.paint.set(b.paint,4*a.count);
  for(const key of ['name','source','look','view'])if(a.base[key]!==undefined)base[key]=structuredClone(a.base[key]);
  // What belongs to parts goes by part: first all of one, then all of the other.
  for(const [key,rest] of [['partNames',''],['finishes','Matte'],['locks',false]])
    if(sides.some(s=>s.base[key]))base[key]=sides.flatMap(s=>s.base[key]??Array(s.parts).fill(rest));
  const layers=[...a.layers,...b.layers.map(l=>({...l,delta:l.delta.map((v,i)=>i%4?v*grow:v+a.count)}))];
  if(layers.length>8)throw Error('Together they have more than 8 sculpt layers. Merge some first.');
  if(layers.length)base.layers=layers;
  if(a.rig||b.rig)base.rig=joinRigs(sides,{grow,place,layers});
  return scene;
}
function joinRigs([a,b],{grow,place,layers}){
  // A still sculpt stands on one joint of its own.
  for(const s of [a,b])s.rig??={joints:[[(s.base.name||'Sculpt').slice(0,48),-1,0,0,0]],runs:[[s.count,0]]};
  const step=a.rig.joints.length;
  if(step+b.rig.joints.length>128)throw Error('Together they have more than 128 joints. Remove some first.');
  const axes=s=>s.rig.hinges??s.rig.joints.map(()=>[2,0]);
  const clips=(s,offset,from)=>[captureClip(s.rig,s.layers),...(s.rig.clips??[])].map(({name,motion,pulses})=>({name,motion:motion.map(([id,...rest])=>[id+offset,...rest]),pulses:pulses.map(([i,pulse])=>[i+from,pulse])}));
  const list=clips(a,0,0),free=new Set(list);
  for(const clip of clips(b,step,a.layers.length)){
    // The same name first, else the next clip that has no partner yet.
    const partner=list.find(c=>free.has(c)&&c.name===clip.name)??(b.rig.clips||a.rig.clips?null:list[0]);
    if(partner){partner.motion.push(...clip.motion);partner.pulses.push(...clip.pulses);free.delete(partner);continue}
    while(list.some(c=>c.name===clip.name))clip.name=clip.name.slice(0,45)+' +';
    list.push(clip);
  }
  if(list.length>16)throw Error('Together they have more than 16 clips. Remove some first.');
  const hinges=[...axes(a),...axes(b).map(([axis,z,soft])=>[axis,place(z,2),...(soft===undefined?[]:[soft==='mask'?soft:soft*grow])])];
  const rig={joints:[...a.rig.joints.map(j=>[...j.slice(0,4),0]),...b.rig.joints.map(([name,parent,x,y])=>[name,parent<0?-1:parent+step,place(x,0),place(y,1),0])],
    runs:[...a.rig.runs,...b.rig.runs.map(([end,id])=>[end+a.count,id+step])],hinges};
  if(hinges.some(h=>h[2]==='mask')){
    rig.parentWeights=Array(a.count+b.count).fill(0);
    a.rig.parentWeights?.forEach((w,v)=>{rig.parentWeights[v]=w});b.rig.parentWeights?.forEach((w,v)=>{rig.parentWeights[a.count+v]=w});
  }
  applyClip(rig,layers,list[0]);if(list.length>1)rig.clips=list.slice(1);
  return rig;
}
