'use strict';
// Skeletons for one-piece sculpts: find joints, let the skin follow them and
// give them a first motion. Distances run through the inside of the body, not
// through the air. An arm resting on the hip therefore stays an arm.

// The solid cells of a model. The grid is as fine as `cells` along the longest
// side, or as coarse as it takes to keep the count of solid cells near 60,000.
function bodyGrid(p,faces,cells=128){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<p.length;i++){const k=i%3;if(p[i]<lo[k])lo[k]=p[i];if(p[i]>hi[k])hi[k]=p[i]}
  const volume=enclosedVolume(p,faces),cell=Math.max(1e-6,Math.max(...hi.map((v,k)=>v-lo[k]))/cells,Math.cbrt(Math.abs(volume)/60000));
  const size=hi.map((v,k)=>Math.ceil((v-lo[k])/cell)+4);
  for(let k=0;k<3;k++)lo[k]=(lo[k]+hi[k]-(size[k]-1)*cell)/2;
  const [nx,ny,nz]=size,area=nx*ny,solid=new Uint8Array(area*nz),slice=insideSlices(p,outward(faces,volume),size,lo,cell);
  for(let z=1;z<nz-1;z++)slice(z,solid.subarray(z*area,(z+1)*area));
  // Search steps never leave the grid if its shell stays closed.
  const inner=new Uint8Array(solid.length);
  for(let z=1;z<nz-1;z++)for(let y=1;y<ny-1;y++)inner.fill(1,1+nx*(y+ny*z),nx-1+nx*(y+ny*z));
  for(let i=0;i<solid.length;i++)solid[i]&=inner[i];
  const steps=[];
  for(let z=-1;z<2;z++)for(let y=-1;y<2;y++)for(let x=-1;x<2;x++)if(x||y||z)steps.push([x+nx*(y+ny*z),Math.hypot(x,y,z)]);
  const cellAt=(x,y,z)=>{
    const i=Math.round((x-lo[0])/cell),j=Math.round((y-lo[1])/cell),k=Math.round((z-lo[2])/cell);
    return i<1||j<1||k<1||i>nx-2||j>ny-2||k>nz-2?-1:i+nx*(j+ny*k);
  };
  const center=i=>[lo[0]+cell*(i%nx),lo[1]+cell*(Math.floor(i/nx)%ny),lo[2]+cell*Math.floor(i/area)];
  return {solid,inner,nx,ny,nz,area,cell,steps,cellAt,center};
}
// Shortest paths from many seeds at once. Every open cell keeps the `keep`
// nearest different owners. Buckets half a cell wide replace a heap, so the
// cost is linear in the cells reached.
function flood({solid,steps},seeds,{keep=1,open=i=>solid[i],limit=Infinity,trace=false}={}){
  const owner=new Int16Array(keep*solid.length).fill(-1),far=new Float32Array(keep*solid.length),from=trace?new Int32Array(solid.length).fill(-1):null,queue=[];
  let count=0;
  const push=(cell,id,d,back)=>{
    const line=queue[2*d|0]??={data:new Float64Array(256),length:0};
    if(line.length===line.data.length){const more=new Float64Array(2*line.length);more.set(line.data);line.data=more}
    const {data}=line,i=line.length;data[i]=cell;data[i+1]=id;data[i+2]=d;data[i+3]=back;line.length+=4;
  };
  for(const [cell,id,d=0] of seeds)push(cell,id,d,-1);
  for(let b=0;b<queue.length;b++){
    const line=queue[b];if(!line)continue;
    for(let i=0;i<line.length;i+=4){
      const cell=line.data[i],id=line.data[i+1],d=line.data[i+2],end=keep*cell+keep;let s=keep*cell;
      while(s<end&&owner[s]>=0&&owner[s]!==id)s++;
      if(s===end||owner[s]===id)continue;
      owner[s]=id;far[s]=d;count++;if(from)from[cell]=line.data[i+3];
      for(const [step,cost] of steps){
        const next=cell+step;
        if(d+cost>limit||!open(next))continue;
        let t=keep*next;const stop=t+keep;while(t<stop&&owner[t]>=0&&owner[t]!==id)t++;
        if(t<stop&&owner[t]!==id)push(next,id,d+cost,cell);
      }
    }
    queue[b]=null;
  }
  return {owner,far,from,keep,count};
}
const toward=(a,b)=>unit3(sub3(b,a),[0,0,0]);
const smoothstep=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
// Bind every point to the joints around it. A bend is shared across the plane
// that halves its angle, over a band as wide as the limb is thick.
function skinToJoints(model,rig,{softness=1,cells=128}={}){
  if(!rig?.joints?.length)throw Error('Add a joint first.');
  if(!(softness>=0&&softness<=2))throw Error('Choose a softness from 0 to 2.');
  const fine=atLevel(model,model.levels.length-1),{p,faces}=fine,count=p.length/3,grid=bodyGrid(p,faces,cells),{solid,cell,cellAt,center}=grid;
  rig.hinges??=rig.joints.map(()=>[2,0]);
  const pivots=rig.joints.map((j,i)=>[j[2],j[3],rig.hinges[i][1]]),parents=rig.joints.map(j=>j[1]),children=parents.map((_,id)=>parents.flatMap((q,i)=>q===id?[i]:[]));
  // A bone runs from its joint to each child. Mark the cells it passes.
  const seeds=[];
  pivots.forEach((a,id)=>{
    const before=seeds.length;
    for(const b of [a,...children[id].map(c=>pivots[c])]){
      const n=Math.ceil(2*Math.hypot(...sub3(b,a))/cell);
      for(let s=0;s<=n;s++){const at=cellAt(...mix3(a,b,n?s/n:0));if(at>=0&&solid[at])seeds.push([at,id])}
    }
    if(seeds.length>before)return;
    // This bone lies outside the body. Start from the nearest cell inside.
    let best=-1,least=Infinity;
    for(let i=0;i<solid.length;i++)if(solid[i]){const d=Math.hypot(...sub3(center(i),a));if(d<least){least=d;best=i}}
    if(best>=0)seeds.push([best,id,least/cell]);
  });
  const near=flood(grid,seeds,{keep:4}),{owner,far,keep}=near;
  // The last joint of a limb has no child to point at. Aim it at the middle of
  // what lies beyond: toes for an ankle, the skull for the top of the neck.
  const beyond=pivots.map(()=>[0,0,0,0]),inward=pivots.map((q,id)=>parents[id]<0?[0,0,0]:toward(pivots[parents[id]],q));
  for(let i=0;i<solid.length;i++){
    const id=owner[keep*i];if(id<0)continue;
    for(const leaf of children[id].length?[id,...children[id]]:[id]){
      if(children[leaf].length||parents[leaf]<0)continue;
      const at=center(i),out=sub3(at,pivots[leaf]);
      if(dot3(out,inward[leaf])>0&&(leaf===id||[0,1,2,3].some(s=>owner[keep*i+s]===leaf&&far[keep*i+s]<=far[keep*i]+.6)))beyond[leaf]=[...add3(beyond[leaf],out),beyond[leaf][3]+1];
    }
  }
  const tree=plantTree(p,faces),hit={},bends=pivots.map((q,id)=>{
    const parent=parents[id];if(parent<0)return null;
    const kids=children[id].map(c=>sub3(pivots[c],q)),out=kids.length?kids.reduce((a,b)=>add3(a,b)):beyond[id].slice(0,3);
    const normal=unit3(add3(inward[id],unit3(out,inward[id])),unit3(out,[0,1,0]));
    closestPoint(tree,p,...q,Infinity,hit);
    // Two bends on one bone must not overlap. A root has none of its own.
    const reach=(vector,share)=>share*Math.hypot(...vector),room=Math.min(reach(sub3(q,pivots[parent]),parents[parent]<0?.9:.5),kids.length?Math.min(...kids.map(k=>reach(k,.5))):Infinity);
    return {normal,q,offset:dot3(normal,q),band:softness*Math.min(Math.max(hit.distance,1.2*cell),Math.max(room,cell))};
  });
  // How far along is a point past a bend? 0 before the band, 1 after it.
  const past=({normal,offset,band},x,y,z)=>{const t=normal[0]*x+normal[1]*y+normal[2]*z-offset;return band?smoothstep(.5+.5*t/band):Number(t>0)};
  // Look up each point a little below the skin, where its limb is solid.
  const n=new Float32Array(3*count);normals(fine,n);
  const around=grid.steps.concat([[0,0]]),bySize=around.slice().sort((a,b)=>a[1]-b[1]),home=new Int32Array(count).fill(-1),open=[];
  for(let v=0;v<count;v++){
    const i=3*v,start=cellAt(p[i]-.6*cell*n[i],p[i+1]-.6*cell*n[i+1],p[i+2]-.6*cell*n[i+2]);
    const step=start<0?null:bySize.find(([s])=>owner[keep*(start+s)]>=0);
    if(step)home[v]=start+step[0];else open.push(v);
  }
  // Hats, sheets and hair have no inside, or none that touches the body. They
  // go along with the closest piece of body.
  if(open.length){
    const rim=[];for(let i=0;i<solid.length;i++)if(owner[keep*i]>=0&&grid.steps.some(([s])=>owner[keep*(i+s)]<0))rim.push([i,0]);
    const reach=flood(grid,rim,{open:i=>grid.inner[i]&&owner[keep*i]<0,limit:16,trace:true});
    for(const v of open){let at=cellAt(p[3*v],p[3*v+1],p[3*v+2]);if(at<0||reach.owner[at]<0)continue;while(owner[keep*at]<0)at=reach.from[at];home[v]=at}
  }
  // One skin can span two limbs, as at the crotch or under a skirt. A point
  // follows at most two joints, so both limbs give way to the joint they
  // share. Measured from there, the change spreads out instead of tearing.
  const depth=[],under=parents.map((q,id)=>{depth[id]=q<0?0:depth[q]+1;const up=new Set([id]);for(let j=q;j>=0;j=parents[j])up.add(j);return up});
  const seams=[],seen=new Set();
  for(let i=0;i<faces.length;i++){
    const u=home[faces[i]],w=home[faces[i%3===2?i-2:i+1]];if(u<0||w<0||u===w)continue;
    const a=owner[keep*u],b=owner[keep*w];if(a===b||under[a].has(b)||under[b].has(a))continue;
    let common=a;while(common>=0&&!under[b].has(common))common=parents[common];
    if(common<0)continue;
    for(const at of [u,w])if(!seen.has(at)){seen.add(at);seams.push([at,common])}
  }
  const widest=Math.max(cell,...bends.map(b=>b?.band??0)),deepest=Math.max(...depth),split=seams.length?flood(grid,seams,{limit:deepest*widest/cell+1}):null;
  // Blend neighboring cells, or the grid would show as steps in the skin.
  function fromSeam(at,x,y,z){
    let sum=0,total=0;
    for(const [s] of around){
      const i=at+s;if(split.owner[i]<0)continue;
      const c=center(i),w=Math.max(0,1.7-Math.hypot(c[0]-x,c[1]-y,c[2]-z)/cell)**2;sum+=w*split.far[i];total+=w;
    }
    return (total?sum/total:split.far[at])*cell;
  }
  const bones=new Uint8Array(count),parentShare=new Uint8Array(count);
  let shared=0;
  function bind(v,at,x,y,z){
    const base=keep*at,label=owner[base],near=far[base],common=split?split.owner[at]:-1,seam=common>=0&&under[label].has(common)?fromSeam(at,x,y,z):Infinity;
    // Joints below the shared one take over in turn, each across its own band.
    const hold=id=>{
      if(seam===Infinity)return 1;
      let start=0;for(let j=parents[id];j!==common;j=parents[j])start+=bends[j].band||cell;
      return smoothstep((seam-start)/(bends[id].band||cell));
    };
    let id=label;while(id!==common&&parents[id]>=0&&parents[id]!==common&&!hold(id))id=parents[id];
    const gap=(s,band)=>band?(far[s]-near)*cell/band:9;
    let whole=1;
    if(bends[id]){
      const {band}=bends[id];let above=9;
      for(let s=base+1;s<base+keep&&owner[s]>=0;s++)if(owner[s]===parents[id])above=gap(s,band);
      // Deep inside a limb, its own bone always wins.
      whole=Math.max(past(bends[id],x,y,z),smoothstep((above-.6)/1.8))*(id===common?1:hold(id));
    }
    let bone=id,share=whole;
    if(id===label)for(let s=base+1,most=1-whole;s<base+keep&&owner[s]>=0;s++){
      const child=owner[s];if(parents[child]!==id)continue;
      const pull=past(bends[child],x,y,z)*(1-smoothstep((gap(s,bends[child].band)-.6)/1.8))*hold(child);
      if(pull>most){most=pull;bone=child;share=pull}
    }
    bones[v]=bone;parentShare[v]=parents[bone]<0?0:Math.round(255*(1-share));
    if(parentShare[v]===255){bones[v]=parents[bone];parentShare[v]=0}
    if(parentShare[v])shared++;
  }
  for(let v=0;v<count;v++){
    const i=3*v,x=p[i],y=p[i+1],z=p[i+2];
    if(home[v]>=0){bind(v,home[v],x,y,z);continue}
    // Nothing solid nearby at all. The closest bone has to do.
    let bone=0,least=Infinity;
    pivots.forEach((a,id)=>{for(const b of children[id].length?children[id].map(c=>pivots[c]):[a]){
      const ab=sub3(b,a),t=clamp01(dot3(sub3([x,y,z],a),ab)/(dot3(ab,ab)||1)),d=Math.hypot(...sub3([x,y,z],add3(a,ab,t)));if(d<least-1e-9){least=d;bone=id}
    }});
    for(const c of children[bone])if(past({...bends[c],band:0},x,y,z)&&Math.hypot(...sub3([x,y,z],pivots[c]))<=least+1e-6)bone=c;
    bones[v]=bone;
  }
  const runs=[],soft=new Uint8Array(pivots.length);
  for(let v=0;v<count;v++){
    if(runs.at(-1)?.[1]===bones[v])runs.at(-1)[0]=v+1;else runs.push([v+1,bones[v]]);
    if(parentShare[v])soft[bones[v]]=1;
  }
  rig.runs=runs;rig.hinges=rig.hinges.map(([axis,z],id)=>soft[id]?[axis,z,'mask']:[axis,z]);
  if(soft.some(Boolean))rig.parentWeights=Array.from(parentShare);else delete rig.parentWeights;
  return {shared,loose:open.length,steps:near.count};
}

// ---- Finding joints ----
const PERSON=['Hips','Spine','Chest','Neck','Head',...['Left','Right'].flatMap(side=>['arm','forearm','hand'].map(b=>`${side} ${b}`)),...['Left','Right'].flatMap(side=>['thigh','shin','foot'].map(b=>`${side} ${b}`))];
const PERSON_PARENTS=[-1,0,1,2,3,2,5,6,2,8,9,0,11,12,0,14,15];
// A rig without points yet. Rows are name, parent, [x, y, z] and main axis.
function rigFrom(rows){
  return {joints:rows.map(([name,parent,at])=>[name,parent,at[0],at[1],0]),hinges:rows.map(([,,at,axis=0])=>[axis,at[2]]),runs:[]};
}
// The solid cells that connect to the middle of the model.
function mainBody(grid){
  const {solid,center}=grid,middle=[0,0,0];let count=0;
  for(let i=0;i<solid.length;i++)if(solid[i]){const c=center(i);for(let k=0;k<3;k++)middle[k]+=c[k];count++}
  if(count<40)throw Error('This model has no inside to put a skeleton in. Close or thicken it first.');
  for(let k=0;k<3;k++)middle[k]/=count;
  let start=-1,least=Infinity;
  for(let i=0;i<solid.length;i++)if(solid[i]){const d=Math.hypot(...sub3(center(i),middle));if(d<least){least=d;start=i}}
  const {owner}=flood(grid,[[start,0]]),cells=[];
  for(let i=0;i<solid.length;i++)if(owner[i]===0)cells.push(i);
  return {cells,middle,start,member:owner};
}
// Middle of the cells that lie equally far from one end of a limb, as a list
// from that end inward.
function centerLine(grid,start,open){
  const {far,owner}=flood(grid,[[start,0]],{open}),rows=[];
  for(let i=0;i<far.length;i++)if(owner[i]===0){
    const row=rows[Math.round(far[i])]??={n:0,at:[0,0,0],square:0},c=grid.center(i);
    row.n++;for(let k=0;k<3;k++)row.at[k]+=c[k];row.square+=dot3(c,c);
  }
  for(const row of rows){row.at=row.at.map(x=>x/row.n);row.radius=Math.sqrt(Math.max(0,row.square/row.n-dot3(row.at,row.at)))}
  return rows;
}
// Joints of one standing figure that faces the front view. Feet, crotch and
// neck come from its cross-sections, arms from the path to each fingertip.
function fitPerson(model,{cells=128}={}){
  const {p,faces}=atLevel(model,model.levels.length-1),grid=bodyGrid(p,faces,cells),{nx,ny,cell,center,solid}=grid,body=mainBody(grid);
  const axis=body.middle[0],levels=Array.from({length:ny},()=>[]);
  for(const i of body.cells)levels[Math.floor(i/nx)%ny].push(i);
  const height=y=>center(nx*y)[1],bottom=levels.findIndex(l=>l.length),top=levels.findLastIndex(l=>l.length),tall=top-bottom;
  if(tall<30)throw Error('A person needs to be taller than wide. Rotate the model upright, facing the front view.');
  // Separate cross-sections of one level, largest first.
  const sections=levels.map(list=>{
    const waiting=new Set(list),found=[];
    while(waiting.size){
      const [first]=waiting,piece=[first];waiting.delete(first);
      for(let k=0;k<piece.length;k++)for(let z=-1;z<2;z++)for(let x=-1;x<2;x++){const next=piece[k]+x+grid.area*z;if(waiting.delete(next))piece.push(next)}
      const at=[0,0,0];for(const i of piece){const c=center(i);for(let k=0;k<3;k++)at[k]+=c[k]/piece.length}
      found.push({n:piece.length,at,cells:piece});
    }
    return found.sort((a,b)=>b.n-a.n);
  });
  const level=share=>Math.max(bottom,Math.min(top,Math.round(bottom+share*tall))),trunk=y=>sections[y].reduce((a,b)=>Math.abs(a.at[0]-axis)<=Math.abs(b.at[0]-axis)+2*cell?a:b);
  // The neck is the deepest waist between the head and the shoulders.
  const area=levels.map((_,y)=>y<bottom||y>top?0:trunk(y).n);const above=area.slice();
  for(let y=top;y>=bottom;y--)above[y]=Math.max(above[y],above[y+1]??0);
  let valley=1.25,neck=level(.85);
  for(let y=level(.45),below=0;y<level(.97);y++){
    const waist=Math.min(above[y],below)/area[y];below=Math.max(below,area[y]);
    if(y>=level(.55)&&waist>valley){valley=waist;neck=y}
  }
  // Legs: one section on each side of the axis, up to where they meet.
  const legs=y=>{const [a,b]=['Left','Right'].map((_,i)=>sections[y].find(s=>i?s.at[0]<axis:s.at[0]>axis));return a&&b&&Math.min(a.n,b.n)>.3*Math.max(a.n,b.n)?[a,b]:null};
  let crotch=bottom,gap=0;
  for(let y=level(.12);y<level(.62)&&gap<3;y++)if(legs(y)){crotch=y;gap=0}else gap++;
  // Below a skirt or a robe they vanish into something much wider. Then
  // ordinary proportions have to do.
  const pair=legs(crotch),hidden=!pair||crotch-bottom<.2*(neck-bottom)||trunk(Math.min(top,crotch+4)).n>2.4*(pair[0].n+pair[1].n);
  if(hidden)crotch=Math.round(bottom+.55*(neck-bottom));
  const trunkAt=share=>{const y=Math.round(crotch+share*(neck-crotch)),{at}=trunk(y);return [at[0],height(y),at[2]]};
  const spots={Hips:trunkAt(.15),Spine:trunkAt(.34),Chest:trunkAt(.57)},skull=top-neck,column=trunk(neck).at;
  spots.Neck=[column[0],height(neck)-.17*skull*cell,column[2]];spots.Head=[column[0],height(neck)+.12*skull*cell,column[2]];
  const thigh=crotch+.09*(neck-crotch)-bottom;
  for(const [i,side] of ['Left','Right'].entries())for(const [bone,share,look] of [['thigh',1,(crotch-bottom-2)/thigh],['shin',.515,.515],['foot',.095,.15]]){
    const pair=legs(Math.round(bottom+look*thigh)),at=pair?pair[i].at:[axis+(i?-1:1)*.05*tall*cell,0,spots.Hips[2]];
    spots[`${side} ${bone}`]=[at[0],height(0)+(bottom+share*thigh)*cell,at[2]];
  }
  // Arms: the farthest cells from the chest, measured without the legs.
  const closed=new Uint8Array(solid.length);
  for(let y=bottom;y<crotch-1;y++)for(const leg of legs(y)||(hidden?[trunk(y)]:[]))for(const i of leg.cells)closed[i]=1;
  const open=i=>solid[i]&&!closed[i],chest=body.cells.reduce((a,b)=>Math.hypot(...sub3(center(b),spots.Chest))<Math.hypot(...sub3(center(a),spots.Chest))?b:a),reach=flood(grid,[[chest,0]],{open});
  for(const [i,side] of ['Left','Right'].entries()){
    const sign=i?-1:1;let tip=-1;
    for(const c of body.cells)if(reach.owner[c]===0&&Math.floor(c/nx)%ny<neck&&sign*(center(c)[0]-axis)>0&&(tip<0||reach.far[c]>reach.far[tip]))tip=c;
    const line=tip<0?[]:centerLine(grid,tip,c=>open(c)&&sign*(center(c)[0]-axis)>0);
    // A limb keeps its thickness. Where it suddenly widens, the chest begins.
    let end=0;const width=[];
    for(let k=3;k<line.length&&line[k];k++){
      width.push(line[k].radius);const usual=width.slice(-14).sort((a,b)=>a-b)[Math.min(6,width.length>>1)];
      if(k>.12*tall&&line[k].radius>1.6*usual)break;
      end=k;
    }
    const at=k=>line[Math.max(0,Math.min(line.length-1,Math.round(k)))].at;
    if(end<.18*tall||end>.62*tall){
      // Arms folded into the body: let them hang at the sides.
      const x=sign*Math.max(.1*tall*cell,...trunk(Math.round(crotch+.8*(neck-crotch))).cells.map(c=>sign*(center(c)[0]-axis)*.8)),y=height(neck)-.05*tall*cell;
      ['arm','forearm','hand'].forEach((bone,k)=>{spots[`${side} ${bone}`]=[axis+x,y-[0,.186,.332][k]*tall*cell,spots.Chest[2]]});continue;
    }
    // The joint sits outside a raised arm's chest line, but above the armpit
    // of a hanging one.
    const thick=1.4*width.slice(-Math.ceil(end/3),-3).sort((a,b)=>a-b)[Math.floor(end/7)],heading=toward(at(.5*end),at(.86*end)),past=thick*(.65*heading[1]-2.4*Math.abs(heading[0]));
    const root=add3(at(.86*end),heading,.14*end*cell+past),length=end+past/cell;
    spots[`${side} arm`]=root;spots[`${side} forearm`]=at(.585*length);spots[`${side} hand`]=at(.255*length);
  }
  // Limbs swing on X, but arms rise and fall on Z.
  return rigFrom(PERSON.map((name,i)=>[name,PERSON_PARENTS[i],spots[name],/arm|hand/.test(name)?2:/Neck|Head|Spine|Chest/.test(name)?1:0]));
}
// Evenly spaced joints down the middle of a tail, tentacle, snake or strand,
// starting at the thicker end.
function fitChain(model,count=6,{cells=128}={}){
  if(!Number.isInteger(count)||count<2||count>32)throw Error('Choose 2 to 32 joints.');
  const {p,faces}=atLevel(model,model.levels.length-1),grid=bodyGrid(p,faces,cells),{cell}=grid,body=mainBody(grid);
  const farthest=from=>{const {far,owner}=flood(grid,[[from,0]]);return body.cells.reduce((a,b)=>owner[b]===0&&far[b]>far[a]?b:a,from)};
  let line=centerLine(grid,farthest(farthest(body.start)));
  const fifth=Math.max(1,Math.floor(line.length/5)),sum=list=>list.reduce((s,r)=>s+r.n,0);
  if(sum(line.slice(-fifth))>sum(line.slice(0,fifth)))line.reverse();
  const smooth=k=>[0,1,2].map(j=>{const near=line.slice(Math.max(0,k-1),k+2);return near.reduce((s,r)=>s+r.at[j],0)/near.length});
  // The first joint sits in the middle of the thick end, not on its rim.
  const first=Math.min(line.length>>2,Math.round(1.9*(line[fifth]?.radius??0)/cell));
  return rigFrom(Array.from({length:count},(_,i)=>['Link '+(i+1),i-1,smooth(Math.round(first+i*(line.length-1-first)/count)),1]));
}

// ---- Ready-made motion ----
// Rows are [share of one cycle, degrees]. X tilts forward when negative. The
// right side runs half a cycle later and mirrors Y and Z.
const MOTIONS={
  Idle:{cycles:1,arms:78,Spine:{X:[[0,0],[.5,1.2]]},Chest:{X:[[0,0],[.5,-2.2]]},Neck:{X:[[0,0],[.5,1]]},Head:{Y:[[0,0],[.22,9],[.45,3],[.72,-10],[.9,-2]]},
    arm:{X:[[0,0],[.5,-3]]},forearm:{bend:[[0,8],[.5,12]]},Hips:{Z:[[0,0],[.35,1.1],[.8,-1.1]]},'both thigh':{Z:[[0,0],[.35,-1.1],[.8,1.1]]}},
  Walk:{cycles:3,arms:76,Hips:{Y:[[0,-5],[.5,5]],Z:[[.12,2],[.62,-2]]},Spine:{Y:[[0,3],[.5,-3]]},Chest:{Y:[[0,6],[.5,-6]],Z:[[.12,-2],[.62,2]]},Head:{Y:[[0,-4],[.5,4]]},
    thigh:{X:[[0,-26],[.28,-2],[.5,20],[.62,12],[.8,-22]]},shin:{X:[[0,4],[.12,14],[.3,5],[.5,24],[.68,56],[.88,16]]},foot:{X:[[0,-14],[.1,2],[.42,-8],[.55,24],[.72,4]]},
    arm:{X:[[0,24],[.5,-26]]},forearm:{bend:[[0,12],[.5,34]]}},
  Run:{cycles:4,arms:70,Hips:{X:[[0,-8]],Y:[[0,-8],[.5,8]]},Spine:{X:[[0,-3]],Y:[[0,4],[.5,-4]]},Chest:{Y:[[0,10],[.5,-10]]},Head:{X:[[0,8]],Y:[[0,-6],[.5,6]]},
    thigh:{X:[[0,-36],[.25,2],[.45,32],[.6,14],[.82,-52]]},shin:{X:[[0,16],[.12,34],[.3,14],[.45,30],[.68,104],[.88,48]]},foot:{X:[[0,-6],[.15,-12],[.42,26],[.7,10]]},
    arm:{X:[[0,42],[.5,-44]]},forearm:{bend:[[0,72],[.5,96]]}},
  Wave:{cycles:1,arms:78,Spine:{Z:[[0,0],[.2,3],[.8,3]]},Chest:{Z:[[0,0],[.2,3],[.8,3]]},Head:{Z:[[0,0],[.25,-7],[.75,-7]],Y:[[0,0],[.25,-8],[.75,-8]]},
    'Left arm':{X:[[0,0],[.5,-3]]},'Left forearm':{bend:[[0,8],[.5,12]]},
    'Right arm':{lift:[[0,0],[.18,72],[.82,72]]},'Right forearm':{Z:[[0,6],[.18,92],[.3,126],[.42,74],[.54,126],[.66,74],[.8,98]]},'Right hand':{Z:[[0,0],[.3,12],[.42,-14],[.54,12],[.66,-14],[.82,0]]}}
};
// Write a motion into the active clip, whatever pose the arms rest in.
function applyMotion(rig,name){
  const plan=Object.hasOwn(MOTIONS,name)?MOTIONS[name]:null;if(!plan)throw Error('Unknown motion '+name+'.');
  const id=new Map(rig.joints.map((j,i)=>[j[0],i])),missing=PERSON.filter(n=>!id.has(n));
  if(missing.length>5)throw Error('This motion needs the joints of a person. Fit a person first.');
  const {cycles}=plan,fresh={name,motion:[],pulses:[]};
  applyClip(rig,null,fresh);
  if((rig.clips||[]).some(c=>c.name===name))rig.clip=name+' '+(rig.clips.filter(c=>c.name.startsWith(name)).length+1);
  const pivot=i=>[rig.joints[i][2],rig.joints[i][3],rig.hinges?.[i][1]??0],moved=new Set();
  function write(joint,axis,rows,{sign=1,shift=0,base=0}={}){
    const {track,at}=axisTrack(rig,joint,axis,true),keys=[];
    for(let c=0;c<cycles;c++)for(const [t,a] of rows)keys.push([Math.round(120*((c+t+shift)%cycles)/cycles)%120,Math.max(-180,Math.min(180,Math.round(100*(base+sign*a))/100))]);
    keys.sort((a,b)=>a[0]-b[0]);
    const list=keys.filter((k,i)=>!i||k[0]!==keys[i-1][0]);
    // A closed loop needs its seam value written at frame 0.
    if(list[0][0]){const probe=[0,list,'Flow'],wrap=[...list.slice(-1).map(([f,a])=>[f-120,a]),...list,...list.slice(0,1).map(([f,a])=>[f+120,a])],[f0,a0]=wrap[0],[f1,a1]=wrap[1];void probe;list.unshift([0,Math.round(100*(a0+(a1-a0)*smoothstep(-f0/(f1-f0))))/100])}
    setTrack(track,at,list,'Flow');moved.add(joint);
  }
  for(const side of ['Left','Right']){
    const mirror=side==='Right',sign=mirror?-1:1,shift=mirror?.5:0,arm=id.get(side+' arm'),elbow=id.get(side+' forearm');
    // Lower a T-pose or an A-pose until the arms hang.
    let drop=0;
    if(arm!==undefined&&elbow!==undefined){const d=sub3(pivot(elbow),pivot(arm));drop=plan.arms-Math.atan2(-d[1],sign*d[0])*180/Math.PI}
    const flat=Math.abs(plan.arms-drop)<45;
    for(const [key,tracks] of Object.entries(plan)){
      if(typeof tracks!=='object')continue;
      const own=key.startsWith(side+' '),both=key.startsWith('both '),joint=id.get(own?key:both?`${side} ${key.slice(5)}`:`${side} ${key}`);
      if(joint===undefined||key.startsWith(mirror?'Left ':'Right '))continue;
      for(const [axis,rows] of Object.entries(tracks)){
        // Elbows bend toward the front, on the axis that lies across the arm.
        if(axis==='bend')write(joint,flat?1:0,rows,{sign:flat?-sign:-1,shift:own?0:shift});
        else if(axis==='lift')write(joint,2,rows,{sign,base:-sign*drop});
        else write(joint,'XYZ'.indexOf(axis),rows,{sign:axis==='X'||both?1:sign,shift:own||both?0:shift});
      }
    }
    if(arm!==undefined&&Math.abs(drop)>1&&!plan[side+' arm']?.lift)write(arm,2,[[0,0]],{base:-sign*drop});
  }
  for(const [key,tracks] of Object.entries(plan))if(PERSON.indexOf(key)<5&&id.has(key))for(const [axis,rows] of Object.entries(tracks))write(id.get(key),'XYZ'.indexOf(axis),rows);
  tidyTurns(rig);return moved.size;
}
