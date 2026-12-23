'use strict';
// New triangles for an existing surface. voxelRemesh() lays an even mesh over
// anything with an inside, fusing overlaps. reduceMesh() removes the triangles
// that matter least. Both keep paint, masks and placement, and whatever part
// data still makes sense afterward.

// Which grid nodes lie inside? Shoot one ray per grid line along each axis and
// count shells entered minus shells left. Two of three axes must agree, so a
// hole in the surface leaks nowhere. Crossings are sorted by z slice: O(area).
function insideSlices(p,faces,[nx,ny,nz],lo,cell){
  const sizes=[nx,ny,nz],events=[];
  // Slightly off the grid, no ray can graze an edge or a point exactly.
  const shift=[.0137*cell,.0219*cell,.0171*cell];
  for(let axis=0;axis<3;axis++){
    const u=(axis+1)%3,v=(axis+2)%3,slices=growing(Uint16Array,4096),marks=growing(Uint32Array,4096);
    const lu=lo[u]+shift[u],lv=lo[v]+shift[v];
    for(let f=0;f<faces.length;f+=3){
      const ids=[faces[f],faces[f+1],faces[f+2]],[a,b,c]=ids.map(i=>3*i);
      const au=p[a+u],bu=p[b+u],cu=p[c+u],av=p[a+v],bv=p[b+v],cv=p[c+v];
      const i0=Math.max(0,Math.ceil((Math.min(au,bu,cu)-lu)/cell)),i1=Math.min(sizes[u]-1,Math.floor((Math.max(au,bu,cu)-lu)/cell));
      if(i0>i1)continue;
      const j0=Math.max(0,Math.ceil((Math.min(av,bv,cv)-lv)/cell)),j1=Math.min(sizes[v]-1,Math.floor((Math.max(av,bv,cv)-lv)/cell));
      if(j0>j1)continue;
      const area=(bu-au)*(cv-av)-(bv-av)*(cu-au);if(!area)continue;
      // Neighbors share an edge test bit for bit: always from the lower point.
      const side=(m,n,mu,mv,nu,nv,x,y)=>m<n?(nu-mu)*(y-mv)-(nv-mv)*(x-mu):-((mu-nu)*(y-nv)-(mv-nv)*(x-nu));
      for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
        const x=lu+i*cell,y=lv+j*cell;
        const wa=side(ids[1],ids[2],bu,bv,cu,cv,x,y),wb=side(ids[2],ids[0],cu,cv,au,av,x,y),wc=side(ids[0],ids[1],au,av,bu,bv,x,y);
        if(area>0?wa<0||wb<0||wc<0:wa>0||wb>0||wc>0)continue;
        const depth=(wa*p[a+axis]+wb*p[b+axis]+wc*p[c+axis])/(wa+wb+wc),k=Math.max(0,Math.ceil((depth-lo[axis])/cell));
        if(!(k<sizes[axis]))continue;
        const at=axis===0?[k,i,j]:axis===1?[j,k,i]:[i,j,k];
        slices.push(at[2]);marks.push(2*(at[1]*nx+at[0])+Number(area<0));
      }
    }
    const starts=new Uint32Array(nz+1),sorted=new Uint32Array(marks.length);
    for(let e=0;e<marks.length;e++)starts[slices.data[e]]++;
    for(let k=1;k<=nz;k++)starts[k]+=starts[k-1];
    for(let e=marks.length-1;e>=0;e--)sorted[--starts[slices.data[e]]]=marks.data[e];
    events.push({starts,sorted});
  }
  const across=new Int16Array(nx*ny),along=new Int16Array(nx*ny),up=new Int16Array(nx*ny);
  const add=(table,{starts,sorted},k)=>{for(let e=starts[k];e<starts[k+1];e++)table[sorted[e]>>>1]+=sorted[e]&1?1:-1};
  // Slices must be asked for in order: the vertical count runs along.
  return (k,out)=>{
    across.fill(0);along.fill(0);add(across,events[0],k);add(along,events[1],k);add(up,events[2],k);
    for(let y=0,i=0;y<ny;y++)for(let x=0;x<nx;x++,i++){
      if(x)across[i]+=across[i-1];
      if(y)along[i]+=along[i-nx];
      out[i]=(across[i]>0)+(along[i]>0)+(up[i]>0)>1?1:0;
    }
    return out;
  };
}
function enclosedVolume(p,faces){
  let volume=0;
  for(let i=0;i<faces.length;i+=3){
    const a=3*faces[i],b=3*faces[i+1],c=3*faces[i+2];
    volume+=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c]);
  }
  return volume/6;
}
// An inside-out surface encloses negative volume. Read it the other way.
function outward(faces,volume){
  if(!(volume<0))return faces;
  faces=faces.slice();
  for(let i=0;i<faces.length;i+=3){const t=faces[i];faces[i]=faces[i+1];faces[i+1]=t}
  return faces;
}
// One closed surface through every place where inside meets outside.
function voxelShell(p,faces,cell,relax=3){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<faces.length;i++)for(let k=0,v=3*faces[i];k<3;k++){if(p[v+k]<lo[k])lo[k]=p[v+k];if(p[v+k]>hi[k])hi[k]=p[v+k]}
  const size=hi.map((v,k)=>Math.ceil((v-lo[k])/cell)+4);
  for(let k=0;k<3;k++)lo[k]=(lo[k]+hi[k]-(size[k]-1)*cell)/2;
  const [nx,ny,nz]=size,area=nx*ny;
  if(area*nz>1.2e9)throw Error('This resolution needs too much memory. Choose fewer cells.');
  const volume=enclosedVolume(p,faces);
  faces=outward(faces,volume);
  const tree=plantTree(p,faces),inside=insideSlices(p,faces,size,lo,cell),hit={x:0,y:0,z:0,s:0,t:0,offset:-1,distance:0},far=2*cell;
  let before=new Uint8Array(area),here=new Uint8Array(area),after=inside(0,new Uint8Array(area)),asked=-1;
  const slices=[new Float32Array(area),new Float32Array(area)];
  // Exact distances are only needed where a neighbor is on the other side.
  const slice=z=>{
    const out=slices[z%2];
    for(;asked<z;asked++){
      [before,here,after]=[here,after,before];
      if(asked+2<nz)inside(asked+2,after);else after.fill(0);
    }
    for(let y=0,i=0;y<ny;y++)for(let x=0;x<nx;x++,i++){
      const s=here[i];let d=far;
      if(x&&here[i-1]!==s||x<nx-1&&here[i+1]!==s||y&&here[i-nx]!==s||y<ny-1&&here[i+nx]!==s||z&&before[i]!==s||after[i]!==s){
        closestPoint(tree,p,lo[0]+x*cell,lo[1]+y*cell,lo[2]+z*cell,far,hit,hit.offset);d=Math.max(1e-6*cell,hit.distance);
      }
      out[i]=s?-d:d;
    }
    return out;
  };
  const mesh=surfaceNets(slice,size,lo,cell);
  if(!mesh.faces.length)throw Error('This surface has no inside to fill. Close or thicken it first, or choose more cells.');
  // Glide points toward even spacing, always staying on the source surface.
  const {starts,triangles}=faceIncidence(mesh.faces,mesh.p.length/3),q=mesh.p,count=starts.length-1,next=new Float32Array(q.length),source=new Uint32Array(count),shares=new Float32Array(2*count);
  for(let pass=0;pass<=relax;pass++){
    for(let v=0,i=0;v<count;v++,i+=3){
      let x=q[i],y=q[i+1],z=q[i+2];
      if(pass){
        let sx=0,sy=0,sz=0;const start=starts[v],end=starts[v+1],n=end-start;
        for(let t=start;t<end;t++)for(let j=triangles[t],stop=j+3;j<stop;j++){const k=3*mesh.faces[j];sx+=q[k];sy+=q[k+1];sz+=q[k+2]}
        x+=.7*(sx-3*n*x)/(2*n);y+=.7*(sy-3*n*y)/(2*n);z+=.7*(sz-3*n*z)/(2*n);
      }
      closestPoint(tree,p,x,y,z,far,hit,pass?source[v]:hit.offset);
      if(hit.offset>=0){x=hit.x;y=hit.y;z=hit.z;source[v]=hit.offset;shares[2*v]=hit.s;shares[2*v+1]=hit.t}
      next[i]=x;next[i+1]=y;next[i+2]=z;
    }
    q.set(next);
  }
  // Report corners in the caller's own face order.
  if(volume<0)for(let v=0;v<count;v++){const s=shares[2*v],t=shares[2*v+1];shares[2*v]=1-s-t;shares[2*v+1]=t}
  return {p:q,faces:mesh.faces,source,shares};
}
function meshSpan(p){
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<p.length;i++){const k=i%3;if(p[i]<lo[k])lo[k]=p[i];if(p[i]>hi[k])hi[k]=p[i]}
  return Math.max(...hi.map((v,k)=>v-lo[k]));
}
// `cells` counts grid cells along the longest side of the whole model.
function voxelRemesh(model,{cells=128,fuse=true}={}){
  if(!(cells>=8&&cells<=1024))throw Error('Choose 8 to 1,024 cells.');
  const {p,faces,mask,paint}=model,cell=meshSpan(p)/cells,base=model.levels[0];
  const {groups}=meshIslands(model),apart=!fuse&&groups.length>1;
  if(base.locks&&!apart)throw Error('Unlock every part before fusing them.');
  const outP=growing(Float32Array,3072),outF=growing(Uint32Array,3072),weights=growing(Float32Array,1024),colors=growing(Uint8Array,4096),origin=growing(Uint32Array,1024),kept=[];
  const pieces=apart?groups.map((_,id)=>islandPatch(model,id)):[null];
  pieces.forEach((patch,id)=>{
    let local=p,list=faces,vertices=null;
    if(patch){
      if(!patch.offsets.length)return;
      vertices=patch.vertices;const names=new Map(vertices.map((v,i)=>[v,i]));
      local=new Float32Array(3*vertices.length);vertices.forEach((v,i)=>local.set(p.subarray(3*v,3*v+3),3*i));
      list=new Uint32Array(3*patch.offsets.length);patch.offsets.forEach((o,i)=>{for(let k=0;k<3;k++)list[3*i+k]=names.get(faces[o+k])});
    }
    let shell;
    // Eyelashes and other sheets have no inside. Keep those parts unchanged.
    try{shell=base.locks?.[id]?{p:local,faces:list,source:null}:voxelShell(local,list,cell)}
    catch(error){if(!patch)throw error;shell={p:local,faces:list,source:null}}
    const start=outP.length/3,count=shell.p.length/3;
    if(start+count>MAX_POINTS||outF.length+shell.faces.length>MAX_INDICES)throw Error('The new surface exceeds the point limit. Choose fewer cells.');
    outP.append(shell.p);for(let i=0;i<shell.faces.length;i+=3)outF.add(start+shell.faces[i],start+shell.faces[i+1],start+shell.faces[i+2]);
    const world=vertices?v=>vertices[v]:v=>v;
    for(let v=0;v<count;v++){
      if(!shell.source){const o=world(v);origin.push(o);weights.push(mask[o]);colors.append(paint.subarray(4*o,4*o+4));continue}
      const f=shell.source[v],t=shell.shares[2*v+1],s=shell.shares[2*v],r=1-s-t,a=world(list[f]),b=world(list[f+1]),c=world(list[f+2]);
      origin.push(r>=s&&r>=t?a:s>=t?b:c);weights.push(Math.max(0,Math.min(1,r*mask[a]+s*mask[b]+t*mask[c])));
      const tone=k=>Math.round(r*paint[4*a+k]+s*paint[4*b+k]+t*paint[4*c+k]);
      colors.add(tone(0),tone(1),tone(2));colors.push(tone(3));
    }
    kept.push(id);
  });
  const next=singleLevel(outP.done(),weights.done(),outF.done()),to=next.levels[0];
  next.paint=colors.done();
  for(const key of ['source','name','look','view'])if(base[key]!==undefined)to[key]=base[key];
  if(apart)carryParts(model,next,origin.data);
  else if(groups.length===1)for(const key of ['partNames','finishes'])if(base[key])to[key]=base[key].slice();
  return next;
}
// Names, finishes, locks and joints follow each new point's original.
function carryParts(from,to,origin){
  const old=from.levels[0],base=to.levels[0],before=meshIslands(from).labels,parts=meshIslands(to).groups.map(g=>before[origin[g[0]]]);
  for(const key of ['partNames','finishes','locks'])if(old[key])base[key]=parts.map(id=>old[key][id]);
  const bindings=rigRemap(old.rig);
  if(bindings){for(let v=0;v<to.weights.length;v++)bindings.append(origin[v]);base.rig=bindings.rig}
}

// Quadric edge collapse. Every point remembers the planes it came from; an
// edge collapses where that error stays smallest. Instead of a heap, passes
// raise an error ceiling step by step, so each pass is linear and the order is
// right to within one step. Masked points and locked parts keep every triangle.
function reduceMesh(model,target){
  const {faces:start,mask,paint}=model,count=mask.length,total=start.length/3;
  if(!(target>=4))throw Error('Keep at least 4 triangles.');
  if(target>=total)throw Error(`This surface already has ${total.toLocaleString()} triangles.`);
  let live=total,used=total;
  const p=Float64Array.from(model.p.subarray(0,3*count)),f=start.slice(),q=new Float64Array(10*count),normal=new Float64Array(3*total),error=new Float64Array(3*total);
  const rim=new Uint8Array(count),first=new Uint32Array(count),size=new Uint32Array(count),dead=new Uint8Array(total),busy=new Uint8Array(total),stamp=new Uint32Array(count);
  const tone=Float32Array.from(paint.subarray(0,4*count)),shield=Float32Array.from(mask),origin=Uint32Array.from({length:count},(_,i)=>i);
  let refs=new Uint32Array(6*total),filled=0,tick=0;
  const spot=[0,0,0],goneA=new Uint8Array(4096),goneB=new Uint8Array(4096);
  function plane(v,a,b,c,d,w){const i=10*v;q[i]+=w*a*a;q[i+1]+=w*a*b;q[i+2]+=w*a*c;q[i+3]+=w*a*d;q[i+4]+=w*b*b;q[i+5]+=w*b*c;q[i+6]+=w*b*d;q[i+7]+=w*c*c;q[i+8]+=w*c*d;q[i+9]+=w*d*d}
  // Which triangles touch each point, as 3 x triangle + corner.
  function link(){
    first.fill(0);size.fill(0);
    for(let i=0;i<3*used;i++)size[f[i]]++;
    for(let v=0,sum=0;v<count;v++){first[v]=sum;sum+=size[v];size[v]=0}
    for(let i=0;i<3*used;i++){const v=f[i];refs[first[v]+size[v]++]=i}
    filled=3*used;
  }
  function compact(){
    let to=0;
    for(let t=0;t<used;t++)if(!dead[t]){
      if(to!==t)for(let k=0;k<3;k++){f[3*to+k]=f[3*t+k];normal[3*to+k]=normal[3*t+k];error[3*to+k]=error[3*t+k]}
      to++;
    }
    used=to;dead.fill(0,0,used);link();
  }
  const {locks}=model.levels[0],labels=locks&&meshIslands(model).labels,fixed=v=>mask[v]>.5||locks?.[labels?.[v]];
  const still=Uint8Array.from(mask,(_,v)=>Number(!!fixed(v)));
  for(let t=0;t<total;t++){
    const a=3*f[3*t],b=3*f[3*t+1],c=3*f[3*t+2],ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
    let x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx;const length=Math.sqrt(x*x+y*y+z*z)||1;x/=length;y/=length;z/=length;
    normal[3*t]=x;normal[3*t+1]=y;normal[3*t+2]=z;
    const d=-(x*p[a]+y*p[a+1]+z*p[a+2]);for(let k=0;k<3;k++)plane(f[3*t+k],x,y,z,d,1);
  }
  link();
  // Open rims get an upright plane along each edge, so outlines keep shape.
  for(let v=0;v<count;v++){
    const at=first[v],end=at+size[v];
    for(let r=at;r<end;r++){const i=refs[r],o=i-i%3;stamp[f[o+(i+1)%3]]=0;stamp[f[o+(i+2)%3]]=0}
    for(let r=at;r<end;r++){const i=refs[r],o=i-i%3;stamp[f[o+(i+1)%3]]++;stamp[f[o+(i+2)%3]]++}
    for(let r=at;r<end;r++)for(let k=1;k<3;k++){
      const i=refs[r],o=i-i%3,w=f[o+(i+k)%3];if(stamp[w]!==1)continue;
      rim[v]=rim[w]=1;
      const e=[0,1,2].map(j=>p[3*w+j]-p[3*v+j]),n=[normal[o],normal[o+1],normal[o+2]];
      let x=e[1]*n[2]-e[2]*n[1],y=e[2]*n[0]-e[0]*n[2],z=e[0]*n[1]-e[1]*n[0];const length=Math.hypot(x,y,z);if(!length)continue;x/=length;y/=length;z/=length;
      plane(v,x,y,z,-(x*p[3*v]+y*p[3*v+1]+z*p[3*v+2]),50);
    }
  }
  stamp.fill(0);
  function cost(a,b){
    const i=10*a,j=10*b,m0=q[i]+q[j],m1=q[i+1]+q[j+1],m2=q[i+2]+q[j+2],m3=q[i+3]+q[j+3],m4=q[i+4]+q[j+4],m5=q[i+5]+q[j+5],m6=q[i+6]+q[j+6],m7=q[i+7]+q[j+7],m8=q[i+8]+q[j+8],m9=q[i+9]+q[j+9];
    const at=(x,y,z)=>m0*x*x+2*m1*x*y+2*m2*x*z+2*m3*x+m4*y*y+2*m5*y*z+2*m6*y+m7*z*z+2*m8*z+m9;
    const A=3*a,B=3*b,dx=p[B]-p[A],dy=p[B+1]-p[A+1],dz=p[B+2]-p[A+2],length=dx*dx+dy*dy+dz*dz,mx=(p[A]+p[B])/2,my=(p[A+1]+p[B+1])/2,mz=(p[A+2]+p[B+2])/2;
    // Color changes along the edge count as shape, so painted borders last.
    let color=0;for(let k=0;k<4;k++){const c=(tone[4*a+k]-tone[4*b+k])/255;color+=c*c}
    color*=.02*length;
    const c0=m4*m7-m5*m5,c1=m2*m5-m1*m7,c2=m1*m5-m2*m4,det=m0*c0+m1*c1+m2*c2;
    if(Math.abs(det)>1e-9){
      const x=-(m3*c0+m6*c1+m8*c2)/det,y=-(m3*c1+m6*(m0*m7-m2*m2)+m8*(m1*m2-m0*m5))/det,z=-(m3*c2+m6*(m1*m2-m0*m5)+m8*(m0*m4-m1*m1))/det;
      if((x-mx)**2+(y-my)**2+(z-mz)**2<length){spot[0]=x;spot[1]=y;spot[2]=z;return Math.max(0,at(x,y,z))+color}
    }
    const ea=at(p[A],p[A+1],p[A+2]),eb=at(p[B],p[B+1],p[B+2]),em=at(mx,my,mz),low=Math.min(ea,eb,em);
    if(low===em){spot[0]=mx;spot[1]=my;spot[2]=mz}else{const o=low===ea?A:B;spot[0]=p[o];spot[1]=p[o+1];spot[2]=p[o+2]}
    return Math.max(0,low)+color;
  }
  const measure=t=>{for(let k=0;k<3;k++)error[3*t+k]=cost(f[3*t+k],f[3*t+(k+1)%3])};
  for(let t=0;t<used;t++)measure(t);
  // Twice the area over the longest side squared: .87 when even, 0 when flat.
  function fatness(a,b,c){
    const x=p[b]-p[a],y=p[b+1]-p[a+1],z=p[b+2]-p[a+2],u=p[c]-p[a],s=p[c+1]-p[a+1],m=p[c+2]-p[a+2],nx=y*m-z*s,ny=z*u-x*m,nz=x*s-y*u;
    return Math.sqrt(nx*nx+ny*ny+nz*nz)/(Math.max(x*x+y*y+z*z,u*u+s*s+m*m,(x-u)**2+(y-s)**2+(z-m)**2)||1);
  }
  // Would moving a to the new spot fold a triangle over or flatten it?
  // Triangles that hold both ends disappear; count them in `gone`.
  let shared=0;
  function folds(a,b,gone){
    const end=first[a]+size[a];shared=0;
    for(let r=first[a],k=0;r<end;r++,k++){
      const i=refs[r],t=(i-i%3)/3;gone[k]=0;
      if(dead[t])continue;
      const v=f[3*t+(i+1)%3],w=f[3*t+(i+2)%3];
      if(v===b||w===b){gone[k]=1;shared++;continue}
      const x=p[3*v]-spot[0],y=p[3*v+1]-spot[1],z=p[3*v+2]-spot[2],u=p[3*w]-spot[0],s=p[3*w+1]-spot[1],m=p[3*w+2]-spot[2];
      const nx=y*m-z*s,ny=z*u-x*m,nz=x*s-y*u,h=Math.sqrt(nx*nx+ny*ny+nz*nz);
      if(nx*normal[3*t]+ny*normal[3*t+1]+nz*normal[3*t+2]<.25*h||!h)return true;
      // Refuse needles, unless the triangle was already a worse one.
      const shape=h/Math.max(x*x+y*y+z*z,u*u+s*s+m*m,(x-u)**2+(y-s)**2+(z-m)**2);
      if(shape<.12&&shape<fatness(3*f[3*t],3*f[3*t+1],3*f[3*t+2]))return true;
    }
    return false;
  }
  // The two ends may share only the corners of the vanishing triangles.
  // Anything more would glue separate sheets together.
  function pinches(a,b){
    tick+=2;let common=0;
    for(let r=first[a],end=r+size[a];r<end;r++){const i=refs[r],o=i-i%3;if(dead[o/3])continue;for(let k=1;k<3;k++)stamp[f[o+(i+k)%3]]=tick}
    for(let r=first[b],end=r+size[b];r<end;r++){const i=refs[r],o=i-i%3;if(dead[o/3])continue;for(let k=1;k<3;k++){const w=f[o+(i+k)%3];if(w!==a&&stamp[w]===tick){stamp[w]=tick+1;common++}}}
    return common!==shared||rim[a]&&rim[b]&&shared>1;
  }
  function adopt(a,v,gone){
    for(let r=first[v],end=r+size[v],k=0;r<end;r++,k++){
      const i=refs[r],t=(i-i%3)/3;if(dead[t])continue;
      if(gone[k]){dead[t]=1;live--;continue}
      f[i]=a;busy[t]=1;
      const A=3*f[3*t],B=3*f[3*t+1],C=3*f[3*t+2],ux=p[B]-p[A],uy=p[B+1]-p[A+1],uz=p[B+2]-p[A+2],vx=p[C]-p[A],vy=p[C+1]-p[A+1],vz=p[C+2]-p[A+2];
      const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,length=Math.sqrt(x*x+y*y+z*z)||1;
      normal[3*t]=x/length;normal[3*t+1]=y/length;normal[3*t+2]=z/length;
      if(filled===refs.length){const more=new Uint32Array(2*refs.length);more.set(refs);refs=more}
      refs[filled++]=i;
    }
  }
  for(let pass=0,limit=1e-12;pass<80&&live>target;pass++,limit*=1.9){
    if(pass&&(pass%4===0||live<.7*used))compact();
    busy.fill(0,0,used);
    for(let t=0;t<used&&live>target;t++){
      if(dead[t]||busy[t])continue;
      for(let k=0;k<3;k++){
        if(error[3*t+k]>limit)continue;
        const a=f[3*t+k],b=f[3*t+(k+1)%3];
        if(still[a]||still[b]||size[a]>4000||size[b]>4000)continue;
        cost(a,b);
        // A rim point pulled inward would open the outline.
        if(rim[a]!==rim[b]){const o=3*(rim[a]?a:b);spot[0]=p[o];spot[1]=p[o+1];spot[2]=p[o+2]}
        if(folds(a,b,goneA)||folds(b,a,goneB)||pinches(a,b))continue;
        const A=3*a,B=3*b,ex=p[B]-p[A],ey=p[B+1]-p[A+1],ez=p[B+2]-p[A+2],along=Math.max(0,Math.min(1,((spot[0]-p[A])*ex+(spot[1]-p[A+1])*ey+(spot[2]-p[A+2])*ez)/(ex*ex+ey*ey+ez*ez||1)));
        for(let j=0;j<4;j++)tone[4*a+j]+=along*(tone[4*b+j]-tone[4*a+j]);
        shield[a]+=along*(shield[b]-shield[a]);if(along>.5)origin[a]=origin[b];
        p[A]=spot[0];p[A+1]=spot[1];p[A+2]=spot[2];for(let j=0;j<10;j++)q[10*a+j]+=q[10*b+j];
        rim[a]|=rim[b];
        const from=filled;adopt(a,a,goneA);adopt(a,b,goneB);
        first[a]=from;size[a]=filled-from;size[b]=0;
        for(let r=from;r<filled;r++)measure((refs[r]-refs[r]%3)/3);
        break;
      }
    }
  }
  compact();
  const place=new Int32Array(count).fill(-1);let points=0;
  for(let i=0;i<3*used;i++)place[f[i]]=0;
  for(let v=0;v<count;v++)if(place[v]===0)place[v]=points++;
  const next=singleLevel(new Float32Array(3*points),new Float32Array(points),f.subarray(0,3*used).map(v=>place[v])),order=new Uint32Array(points),base=next.levels[0];
  for(let v=0;v<count;v++){
    const to=place[v];if(to<0)continue;
    for(let k=0;k<3;k++)next.p[3*to+k]=p[3*v+k];
    next.mask[to]=Math.max(0,Math.min(1,shield[v]));for(let k=0;k<4;k++)next.paint[4*to+k]=Math.round(tone[4*v+k]);
    order[to]=origin[v];
  }
  for(const key of ['source','name','look','view'])if(model.levels[0][key]!==undefined)base[key]=model.levels[0][key];
  // Joints and parts follow the point that survived, not the one it copied.
  const survivors=new Uint32Array(points);for(let v=0;v<count;v++)if(place[v]>=0)survivors[place[v]]=v;
  carryParts(model,next,survivors);
  const {layers}=model.levels[0];
  if(layers){const list=remapLayers(layers,model.weights.length,order);if(list?.length)base.layers=list}
  return next;
}
