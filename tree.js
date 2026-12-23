'use strict';
// Bounding tree over a triangle list. Picks and brush lookups visit a
// logarithmic share of the model, and an edit updates only the boxes around
// the points that moved. Boxes live in object space, so orbiting is free.
//
//   plantTree(p, faces)      O(F) once per topology
//   pick(mesh, view, x, y)   O(log F)
//   nearPoints(tree, ...)    O(log F + points found)
//   growTree / refitTree     O(points moved x log F)
const LEAF=8,FAN=4;
function plantTree(p,faces,old=null){
  if(old?.faces===faces){fillBoxes(old,p);old.slack=0;return old}
  const count=faces.length/3,levels=[];
  for(let n=Math.max(1,Math.ceil(count/LEAF)),start=0;;n=Math.ceil(n/FAN)){levels.push({start,count:n});start+=n;if(n===1)break}
  const nodes=levels.at(-1).start+1;
  const tree={faces,count,levels,nodes,boxes:new Float32Array(6*nodes),order:null,slot:null,mark:new Uint32Array(nodes),tick:0,
    seen:new Uint32Array(p.length/3),query:0,found:new Uint32Array(1024),slack:0,visited:0,tested:0};
  fillBoxes(tree,p);
  if(scattered(tree)){sortFaces(tree,p);fillBoxes(tree,p)}
  return tree;
}
function leafBox({faces,order,boxes,count},p,leaf){
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity;
  for(let j=leaf*LEAF,end=Math.min(count,j+LEAF);j<end;j++){
    const f=3*(order?order[j]:j);
    for(let k=f;k<f+3;k++){
      const v=3*faces[k],x=p[v],y=p[v+1],z=p[v+2];
      if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;if(z<z0)z0=z;if(z>z1)z1=z;
    }
  }
  const i=6*leaf;boxes[i]=x0;boxes[i+1]=y0;boxes[i+2]=z0;boxes[i+3]=x1;boxes[i+4]=y1;boxes[i+5]=z1;
}
function parentBox({boxes,levels},level,index){
  const below=levels[level-1],from=6*(below.start+index*FAN),to=6*(below.start+Math.min(below.count,(index+1)*FAN)),at=6*(levels[level].start+index);
  for(let k=0;k<3;k++){
    let lo=Infinity,hi=-Infinity;
    for(let i=from+k;i<to;i+=6){if(boxes[i]<lo)lo=boxes[i];if(boxes[i+3]>hi)hi=boxes[i+3]}
    boxes[at+k]=lo;boxes[at+k+3]=hi;
  }
}
function fillBoxes(tree,p){
  for(let i=0;i<tree.levels[0].count;i++)leafBox(tree,p,i);
  for(let l=1;l<tree.levels.length;l++)for(let i=0;i<tree.levels[l].count;i++)parentBox(tree,l,i);
}
// Consecutive triangles usually touch. If leaves are far larger than their
// share of the surface, the file listed its triangles in no spatial order.
function scattered({boxes,levels,count}){
  const size=i=>Math.hypot(boxes[i+3]-boxes[i],boxes[i+4]-boxes[i+1],boxes[i+5]-boxes[i+2]);
  const leaves=levels[0].count,step=Math.max(1,Math.floor(leaves/512));
  if(leaves<32)return false;
  let sum=0,n=0;for(let i=0;i<leaves;i+=step){sum+=size(6*i);n++}
  return sum/n>9*size(6*levels.at(-1).start)*Math.sqrt(LEAF/count);
}
// Radix sort by interleaved grid position: O(F), no comparisons.
function sortFaces(tree,p){
  const {faces,count,boxes,levels}=tree,root=6*levels.at(-1).start,keys=new Uint32Array(count);
  const scale=[0,1,2].map(k=>1023/Math.max(1e-30,boxes[root+k+3]-boxes[root+k]));
  const spread=x=>{x=(x|x<<16)&0x30000ff;x=(x|x<<8)&0x300f00f;x=(x|x<<4)&0x30c30c3;return (x|x<<2)&0x9249249};
  for(let f=0,i=0;f<count;f++,i+=3){
    let key=0;
    for(let k=0;k<3;k++){
      const c=(p[3*faces[i]+k]+p[3*faces[i+1]+k]+p[3*faces[i+2]+k])/3;
      key|=spread(Math.max(0,Math.min(1023,(c-boxes[root+k])*scale[k]))|0)<<k;
    }
    keys[f]=key;
  }
  let from=Uint32Array.from({length:count},(_,i)=>i),to=new Uint32Array(count);
  for(let shift=0;shift<30;shift+=10){
    const slot=new Uint32Array(1025);
    for(let i=0;i<count;i++)slot[(keys[i]>>>shift&1023)+1]++;
    for(let i=0;i<1024;i++)slot[i+1]+=slot[i];
    for(let i=0;i<count;i++){const f=from[i];to[slot[keys[f]>>>shift&1023]++]=f}
    [from,to]=[to,from];
  }
  tree.order=from;tree.slot=to;
  for(let i=0;i<count;i++)to[from[i]]=i;
}
// Nearest front-facing triangle under a view-space point. The line runs along
// the view's depth axis, so distance along it is the depth being compared.
// Ties keep the first triangle in the artist's own face order.
// Through a lens (one over the eye's distance) the line leans toward the eye
// instead: at depth z it stands at (x,y) scaled by 1-lens*z. Depth along it is
// still the view's depth, so the search itself does not change.
const stackNodes=new Int32Array(512),stackLevels=new Uint8Array(512),stackDepths=new Float64Array(512);
function pick(mesh,m,x,y,tree,selection=null,lens=0){
  const {p,faces}=mesh,{boxes,levels,order,count}=tree,fr=Math.fround;
  const ox=m[0]*x+m[1]*y,oy=m[3]*x+m[4]*y,oz=m[6]*x+m[7]*y,dx=m[2]-lens*ox,dy=m[5]-lens*oy,dz=m[8]-lens*oz;
  const root=levels.length-1,r6=6*levels[root].start;
  // Rounding must never lose an edge-on hit. Pad by a hair of the model.
  const pad=1e-6*(1+Math.max(Math.abs(boxes[r6]),Math.abs(boxes[r6+1]),Math.abs(boxes[r6+2]),Math.abs(boxes[r6+3]),Math.abs(boxes[r6+4]),Math.abs(boxes[r6+5])))+tree.slack;
  // Farthest depth along the line inside one box, or -Infinity for a miss.
  function reach(node){
    const i=6*node;let near=-Infinity,far=Infinity;
    for(let k=0;k<3;k++){
      const o=k===0?ox:k===1?oy:oz,d=k===0?dx:k===1?dy:dz,lo=boxes[i+k]-pad-o,hi=boxes[i+k+3]+pad-o;
      if(Math.abs(d)<1e-12){if(lo>0||hi<0)return -Infinity;continue}
      const a=lo/d,b=hi/d;
      if(a<b){if(a>near)near=a;if(b<far)far=b}else{if(b>near)near=b;if(a<far)far=a}
    }
    return near<=far?far:-Infinity;
  }
  let depth=-Infinity,best=-1,bestR=0,bestQ=0,top=0;
  tree.visited=1;tree.tested=0;
  const start=reach(levels[root].start);
  if(start>-Infinity){stackNodes[0]=0;stackLevels[0]=root;stackDepths[0]=start;top=1}
  while(top){
    top--;
    if(stackDepths[top]<depth)continue;
    const index=stackNodes[top],level=stackLevels[top];
    if(level){
      const below=levels[level-1],from=index*FAN,to=Math.min(below.count,from+FAN),base=top;
      for(let c=from;c<to;c++){
        tree.visited++;
        const far=reach(below.start+c);if(far===-Infinity||far<depth)continue;
        // Nearest child last, so it is opened first and prunes the others.
        let at=top++;
        while(at>base&&stackDepths[at-1]>far){stackDepths[at]=stackDepths[at-1];stackNodes[at]=stackNodes[at-1];stackLevels[at]=stackLevels[at-1];at--}
        stackDepths[at]=far;stackNodes[at]=c;stackLevels[at]=level-1;
      }
      continue;
    }
    for(let j=index*LEAF,end=Math.min(count,j+LEAF);j<end;j++){
      const i=3*(order?order[j]:j),a=3*faces[i],b=3*faces[i+1],c=3*faces[i+2];
      tree.tested++;
      if(lens){
        // The same test on the picture the lens draws. Shares of a triangle
        // measured on screen are turned back into shares of its surface.
        const za=fr(m[2]*p[a]+m[5]*p[a+1]+m[8]*p[a+2]),zb=fr(m[2]*p[b]+m[5]*p[b+1]+m[8]*p[b+2]),zc=fr(m[2]*p[c]+m[5]*p[c+1]+m[8]*p[c+2]);
        const wa=1-lens*za,wb=1-lens*zb,wc=1-lens*zc;if(wa<1e-6||wb<1e-6||wc<1e-6)continue;
        const ax=fr(m[0]*p[a]+m[3]*p[a+1]+m[6]*p[a+2])/wa,ay=fr(m[1]*p[a]+m[4]*p[a+1]+m[7]*p[a+2])/wa;
        const u=fr(m[0]*p[b]+m[3]*p[b+1]+m[6]*p[b+2])/wb-ax,v=fr(m[1]*p[b]+m[4]*p[b+1]+m[7]*p[b+2])/wb-ay;
        const s=fr(m[0]*p[c]+m[3]*p[c+1]+m[6]*p[c+2])/wc-ax,t=fr(m[1]*p[c]+m[4]*p[c+1]+m[7]*p[c+2])/wc-ay;
        const det=u*t-v*s;if(det<=0)continue;
        let r=((x-ax)*t-(y-ay)*s)/det,q=((y-ay)*u-(x-ax)*v)/det;
        if(!(r>=0&&q>=0&&r+q<=1))continue;
        const ka=(1-r-q)/wa,kb=r/wb,kc=q/wc,sum=ka+kb+kc;r=kb/sum;q=kc/sum;
        const z=(1-r-q)*za+r*zb+q*zc;
        if(z>depth||z===depth&&i<best){depth=z;best=i;bestR=r;bestQ=q}
        continue;
      }
      const ax=fr(m[0]*p[a]+m[3]*p[a+1]+m[6]*p[a+2]),ay=fr(m[1]*p[a]+m[4]*p[a+1]+m[7]*p[a+2]);
      const u=fr(m[0]*p[b]+m[3]*p[b+1]+m[6]*p[b+2])-ax,v=fr(m[1]*p[b]+m[4]*p[b+1]+m[7]*p[b+2])-ay;
      const s=fr(m[0]*p[c]+m[3]*p[c+1]+m[6]*p[c+2])-ax,t=fr(m[1]*p[c]+m[4]*p[c+1]+m[7]*p[c+2])-ay;
      const det=u*t-v*s;if(det<=0)continue;
      const r=((x-ax)*t-(y-ay)*s)/det,q=((y-ay)*u-(x-ax)*v)/det;
      if(!(r>=0&&q>=0&&r+q<=1))continue;
      const z=(1-r-q)*fr(m[2]*p[a]+m[5]*p[a+1]+m[8]*p[a+2])+r*fr(m[2]*p[b]+m[5]*p[b+1]+m[8]*p[b+2])+q*fr(m[2]*p[c]+m[5]*p[c+1]+m[8]*p[c+2]);
      if(z>depth||z===depth&&i<best){depth=z;best=i;bestR=r;bestQ=q}
    }
  }
  if(best<0)return null;
  if(selection){
    selection.vertex=faces[best];selection.offset=best;
    if(selection.sample){selection.b=faces[best+1];selection.c=faces[best+2];selection.r=bestR;selection.q=bestQ}
  }
  const w=1-lens*depth;
  return unrotate(m,x*w,y*w,depth);
}
// Nearest spot of one triangle to (x,y,z). Corners are offsets into p. Returns
// the squared distance; `out` gets the spot and the shares s, t of b and c.
function nearestOnTriangle(p,a,b,c,x,y,z,out){
  const ax=p[a],ay=p[a+1],az=p[a+2],ux=p[b]-ax,uy=p[b+1]-ay,uz=p[b+2]-az,vx=p[c]-ax,vy=p[c+1]-ay,vz=p[c+2]-az,wx=x-ax,wy=y-ay,wz=z-az;
  const d1=ux*wx+uy*wy+uz*wz,d2=vx*wx+vy*wy+vz*wz;let s=0,t=0;
  if(d1>0||d2>0){
    const uu=ux*ux+uy*uy+uz*uz,uv=ux*vx+uy*vy+uz*vz,vv=vx*vx+vy*vy+vz*vz,d3=d1-uu,d4=d2-uv,d5=d1-uv,d6=d2-vv;
    if(d3>=0&&d4<=d3)s=1;
    else if(d6>=0&&d5<=d6)t=1;
    else{
      const vc=d1*d4-d3*d2,vb=d5*d2-d1*d6,va=d3*d6-d5*d4,sum=va+vb+vc;
      if(vc<=0&&d1>=0&&d3<=0)s=d1/(d1-d3||1);
      else if(vb<=0&&d2>=0&&d6<=0)t=d2/(d2-d6||1);
      else if(va<=0&&d4-d3>=0&&d5-d6>=0){t=(d4-d3)/(d4-d3+d5-d6||1);s=1-t}
      else if(sum>0){s=vb/sum;t=vc/sum}
    }
  }
  const qx=ax+s*ux+t*vx,qy=ay+s*uy+t*vy,qz=az+s*uz+t*vz;
  out.x=qx;out.y=qy;out.z=qz;out.s=s;out.t=t;
  return (x-qx)**2+(y-qy)**2+(z-qz)**2;
}
// Nearest spot of the whole surface within `limit`: O(log F). hit.offset is
// the triangle's place in the face list, or -1 when nothing is close enough.
// `guess` is a triangle likely to be near, such as a neighbor's answer. It
// sets a tight bound at once, so most boxes are never opened.
const trial={x:0,y:0,z:0,s:0,t:0};
function closestPoint(tree,p,x,y,z,limit,hit,guess=-1){
  const {boxes,levels,order,count,faces}=tree,root=levels.length-1;
  let best=limit*limit,top=1;
  hit.offset=-1;tree.visited=1;tree.tested=0;
  if(guess>=0){
    const d=nearestOnTriangle(p,3*faces[guess],3*faces[guess+1],3*faces[guess+2],x,y,z,trial);
    if(d<best){best=d;hit.offset=guess;hit.x=trial.x;hit.y=trial.y;hit.z=trial.z;hit.s=trial.s;hit.t=trial.t}
  }
  stackNodes[0]=0;stackLevels[0]=root;stackDepths[0]=0;
  while(top){
    top--;
    if(stackDepths[top]>=best)continue;
    const index=stackNodes[top],level=stackLevels[top];
    if(level){
      const below=levels[level-1],from=index*FAN,to=Math.min(below.count,from+FAN),base=top;
      for(let c=from;c<to;c++){
        tree.visited++;
        const i=6*(below.start+c),dx=Math.max(boxes[i]-x,x-boxes[i+3],0),dy=Math.max(boxes[i+1]-y,y-boxes[i+4],0),dz=Math.max(boxes[i+2]-z,z-boxes[i+5],0),d=dx*dx+dy*dy+dz*dz;
        if(d>=best)continue;
        // Nearest child last, so it is opened first and prunes the others.
        let at=top++;
        while(at>base&&stackDepths[at-1]<d){stackDepths[at]=stackDepths[at-1];stackNodes[at]=stackNodes[at-1];stackLevels[at]=stackLevels[at-1];at--}
        stackDepths[at]=d;stackNodes[at]=c;stackLevels[at]=level-1;
      }
      continue;
    }
    for(let j=index*LEAF,end=Math.min(count,j+LEAF);j<end;j++){
      const i=3*(order?order[j]:j),a=3*faces[i],b=3*faces[i+1],c=3*faces[i+2];
      // The triangle's own box rules most of them out for a few comparisons.
      const ax=p[a]-x,bx=p[b]-x,cx=p[c]-x,dx=ax>0?Math.max(0,Math.min(ax,bx,cx)):Math.min(0,Math.max(ax,bx,cx));
      const ay=p[a+1]-y,by=p[b+1]-y,cy=p[c+1]-y,dy=ay>0?Math.max(0,Math.min(ay,by,cy)):Math.min(0,Math.max(ay,by,cy));
      const az=p[a+2]-z,bz=p[b+2]-z,cz=p[c+2]-z,dz=az>0?Math.max(0,Math.min(az,bz,cz)):Math.min(0,Math.max(az,bz,cz));
      if(dx*dx+dy*dy+dz*dz>=best)continue;
      tree.tested++;
      const d=nearestOnTriangle(p,a,b,c,x,y,z,trial);
      if(d<best){best=d;hit.offset=i;hit.x=trial.x;hit.y=trial.y;hit.z=trial.z;hit.s=trial.s;hit.t=trial.t}
    }
  }
  hit.distance=Math.sqrt(best);
  return hit.offset>=0;
}
// Points of every triangle whose leaf touches a brush sphere, each listed
// once. A few lie just outside; the brush tests exact distance anyway.
function nearPoints(tree,centers,radius,keep=null){
  const {boxes,levels,order,count,faces,seen}=tree,root=levels.length-1;
  let {found}=tree,n=0;
  const query=++tree.query,reach=radius+1.75*tree.slack,r2=reach*reach;
  if(query===4294967295){seen.fill(0);tree.query=1}
  for(let s=0;s<centers.length;s++){
    const [x,y,z]=centers[s];let top=1;stackNodes[0]=0;stackLevels[0]=root;
    while(top){
      const index=stackNodes[--top],level=stackLevels[top],i=6*(levels[level].start+index);
      const dx=Math.max(boxes[i]-x,x-boxes[i+3],0),dy=Math.max(boxes[i+1]-y,y-boxes[i+4],0),dz=Math.max(boxes[i+2]-z,z-boxes[i+5],0);
      if(dx*dx+dy*dy+dz*dz>=r2)continue;
      if(level){
        for(let c=index*FAN,to=Math.min(levels[level-1].count,c+FAN);c<to;c++){stackNodes[top]=c;stackLevels[top++]=level-1}
        continue;
      }
      if(n+3*LEAF>found.length){const wider=new Uint32Array(2*found.length+3*LEAF);wider.set(found);tree.found=found=wider}
      for(let j=index*LEAF,end=Math.min(count,j+LEAF);j<end;j++){
        const f=3*(order?order[j]:j);
        for(let k=f;k<f+3;k++){const v=faces[k];if(seen[v]!==query){seen[v]=query;if(!keep||keep(v))found[n++]=v}}
      }
    }
  }
  return found.subarray(0,n);
}
// Brush lookup limited to a fixed list of points, such as one part.
function treeIndex(p,faces,ids){
  const tree=plantTree(p,faces),member=new Uint8Array(p.length/3);
  for(const v of ids)member[v]=1;
  return (stamps,radius)=>nearPoints(tree,stamps,radius,v=>member[v]);
}
// Leaves around moved points, without repeats, then their ancestors.
function dirtyLeaves(tree,ids){
  const {starts,triangles}=faceIncidence(tree.faces,tree.seen.length),{slot,mark}=tree,tick=++tree.tick,leaves=[];
  for(let j=0;j<ids.length;j++){
    const v=ids[j];
    for(let t=starts[v];t<starts[v+1];t++){
      const f=triangles[t]/3,leaf=Math.floor((slot?slot[f]:f)/LEAF);
      if(mark[leaf]!==tick){mark[leaf]=tick;leaves.push(leaf)}
    }
  }
  return leaves;
}
function climb(tree,leaves,update){
  let nodes=leaves;
  for(let l=1;l<tree.levels.length;l++){
    const up=[],{start}=tree.levels[l];
    for(const node of nodes){const parent=Math.floor(node/FAN);if(tree.mark[start+parent]!==tree.tick){tree.mark[start+parent]=tree.tick;up.push(parent)}}
    for(const parent of up)update(l,parent);
    nodes=up;
  }
}
// While drawing: only widen, so the boxes hold both the live surface and the
// one the stroke started from.
function growTree(tree,p,ids){
  const {boxes}=tree,before=new Float32Array(6),leaves=dirtyLeaves(tree,ids);
  const widen=(at,work)=>{for(let k=0;k<6;k++)before[k]=boxes[at+k];work();for(let k=0;k<3;k++){boxes[at+k]=Math.min(before[k],boxes[at+k]);boxes[at+k+3]=Math.max(before[k+3],boxes[at+k+3])}};
  for(const leaf of leaves)widen(6*leaf,()=>leafBox(tree,p,leaf));
  climb(tree,leaves,(l,i)=>widen(6*(tree.levels[l].start+i),()=>parentBox(tree,l,i)));
  tree.slack=0;
}
// After the stroke: exact again.
function refitTree(tree,p,ids){
  const leaves=dirtyLeaves(tree,ids);
  for(const leaf of leaves)leafBox(tree,p,leaf);
  climb(tree,leaves,(l,i)=>parentBox(tree,l,i));
  tree.slack=0;
}
