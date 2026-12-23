'use strict';
// Modelling kernel. A character is a short list of calls, not a mesh file:
//   skin()     smooth implicit clay for bodies, faces and hands
//   tube()     round sweeps for piping, cords and chains
//   lock()     flattened sweeps that taper to a point, for hair and ink
//   cloth()    panels with real thickness, keeps uv for painted patterns
//   lathe()    turned profiles for fittings and stands
//   plate()    beveled outlines for metalwork
//   assembly() gathers parts, colours, finishes and joints into one project
// Every builder returns {p, faces}: closed, outward-wound triangles.
const add3=(a,b,s=1)=>[a[0]+s*b[0],a[1]+s*b[1],a[2]+s*b[2]];
const sub3=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const mix=(a,b,t)=>a+(b-a)*t;
const mix3=(a,b,t)=>a.map((x,k)=>mix(x,b[k],t));
const clamp01=x=>x<0?0:x>1?1:x;
const ease=(a,b,x)=>{const t=clamp01((x-a)/(b-a));return t*t*(3-2*t)};
function unit3(a,fallback=[0,0,1]){
  const l=Math.hypot(...a);
  return l>1e-12?a.map(x=>x/l):fallback;
}
// Append-only typed storage. Doubling keeps every push O(1) amortized and
// avoids boxed numbers on meshes with millions of points.
function growing(Type,size=1024){
  let data=new Type(size),n=0;
  return {
    push(...values){
      if(n+values.length>data.length){const next=new Type(Math.max(2*data.length,n+values.length));next.set(data);data=next}
      for(const v of values)data[n++]=v;
    },
    get length(){return n},get data(){return data},done:()=>data.slice(0,n)
  };
}

// ---- Implicit clay -------------------------------------------------------
// Signed distances: negative inside. Each shape also reports its bounds, so
// field evaluation can skip shapes that cannot influence a point.
const clayShapes={
  ellipsoid({at,size,turn}){
    if(!at?.every(Number.isFinite)||!size?.every(r=>r>0))throw Error('An ellipsoid needs a center and three positive radii.');
    // Rows of `turn` are the local axes in world space.
    const [a,b,c]=turn||[[1,0,0],[0,1,0],[0,0,1]],[rx,ry,rz]=size,[ox,oy,oz]=at;
    const reach=[0,1,2].map(k=>Math.hypot(a[k]*rx,b[k]*ry,c[k]*rz));
    return {lo:sub3(at,reach),hi:add3(at,reach),d(x,y,z){
      x-=ox;y-=oy;z-=oz;
      const u=(a[0]*x+a[1]*y+a[2]*z)/rx,v=(b[0]*x+b[1]*y+b[2]*z)/ry,w=(c[0]*x+c[1]*y+c[2]*z)/rz;
      const k=Math.sqrt(u*u+v*v+w*w),g=Math.sqrt(u*u/(rx*rx)+v*v/(ry*ry)+w*w/(rz*rz));
      return g<1e-9?-Math.min(rx,ry,rz):k*(k-1)/g;
    }};
  },
  // A capsule whose two ends may have different radii: most of a limb.
  cone({from:a,to:b,r1,r2=r1}){
    if(!a?.every(Number.isFinite)||!b?.every(Number.isFinite)||!(r1>0&&r2>0))throw Error('A cone needs two ends and positive radii.');
    const [bx,by,bz]=sub3(b,a),l2=bx*bx+by*by+bz*bz,rr=r1-r2,a2=l2-rr*rr,il2=1/l2;
    const lo=a.map((x,k)=>Math.min(x-r1,b[k]-r2)),hi=a.map((x,k)=>Math.max(x+r1,b[k]+r2));
    // One end can swallow the other. Then it is just the larger sphere.
    if(a2<=1e-12){
      const c=r1>r2?a:b,r=Math.max(r1,r2);
      return {lo,hi,d:(x,y,z)=>Math.hypot(x-c[0],y-c[1],z-c[2])-r};
    }
    return {lo,hi,d(x,y,z){
      const px=x-a[0],py=y-a[1],pz=z-a[2],t=px*bx+py*by+pz*bz,s=t-l2;
      const qx=px*l2-bx*t,qy=py*l2-by*t,qz=pz*l2-bz*t,x2=qx*qx+qy*qy+qz*qz;
      const y2=t*t*l2,z2=s*s*l2,k=Math.sign(rr)*rr*rr*x2;
      if(Math.sign(s)*a2*z2>k)return Math.sqrt(x2+z2)*il2-r2;
      if(Math.sign(t)*a2*y2<k)return Math.sqrt(x2+y2)*il2-r1;
      return (Math.sqrt(x2*a2*il2)+t*rr)*il2-r1;
    }};
  }
};
// A limb is one smooth spline of radii. Joining separate cones with a blend
// would swell at every knee and elbow; this never adds volume of its own.
clayShapes.limb=({path,steps=20})=>{
  if(!Array.isArray(path)||path.length<2||!path.every(r=>r.length===4&&r.every(Number.isFinite)&&r[3]>0))throw Error('A limb needs two or more x, y, z, radius points.');
  const rows=spline(path,steps),bones=rows.slice(1).map((b,i)=>{
    const a=rows[i],cone=clayShapes.cone({from:a.slice(0,3),to:b.slice(0,3),r1:a[3],r2:b[3]});
    const c=mix3(a,b,.5);return {d:cone.d,lo:cone.lo,hi:cone.hi,c,r:Math.hypot(...sub3(a,b))/2+Math.max(a[3],b[3])};
  });
  return {bones,lo:[0,1,2].map(k=>Math.min(...bones.map(b=>b.lo[k]))),hi:[0,1,2].map(k=>Math.max(...bones.map(b=>b.hi[k]))),d(x,y,z){
    let best=1e9;
    for(let i=0;i<bones.length;i++){
      // A bone cannot beat the best distance from outside its bounding ball.
      const {c,r,d}=bones[i],u=x-c[0],v=y-c[1],w=z-c[2],reach=best+r;
      if(best<0||u*u+v*v+w*w<reach*reach)best=Math.min(best,d(x,y,z));
    }
    return best;
  }};
};
// Quadratic smooth minimum. Exact outside the blend width k.
function softMin(a,b,k){
  if(!(k>0))return Math.min(a,b);
  const h=k-Math.abs(a-b);
  return Math.min(a,b)-(h>0?h*h/(4*k):0);
}
function clayField(parts){
  if(!Array.isArray(parts)||!parts.length)throw Error('Describe at least one shape.');
  const shapes=parts.map(part=>{
    if(!Object.hasOwn(clayShapes,part.shape))throw Error('Unknown shape '+part.shape+'.');
    return {...clayShapes[part.shape](part),k:part.blend??0,cut:part.op==='cut'};
  });
  function field(x,y,z){
    let f=1e9;
    for(let i=0;i<shapes.length;i++){
      const {d,lo,hi,k,cut}=shapes[i];
      // Distance to the bounds is a lower bound on the distance to the shape.
      const dx=Math.max(lo[0]-x,x-hi[0],0),dy=Math.max(lo[1]-y,y-hi[1],0),dz=Math.max(lo[2]-z,z-hi[2],0);
      const reach=cut?k-f:f+k;
      if(reach<=0?dx||dy||dz:dx*dx+dy*dy+dz*dz>=reach*reach)continue;
      f=cut?-softMin(-f,d(x,y,z),k):softMin(f,d(x,y,z),k);
    }
    return f;
  }
  // Tetrahedral differences: four samples instead of six.
  function gradient(x,y,z,h){
    const a=field(x+h,y-h,z-h),b=field(x-h,y-h,z+h),c=field(x-h,y+h,z-h),d=field(x+h,y+h,z+h);
    return unit3([a-b-c+d,c-a-b+d,b-a-c+d],[0,1,0]);
  }
  return {field,gradient,shapes};
}
// Sample only inside each shape's own bounds, then pull the grid mesh onto
// the exact surface. Cost follows surface area, plus the sampled boxes.
function skin(parts,{cell=.02,relax=3}={}){
  const {field,gradient,shapes}=clayField(parts);
  const solid=shapes.filter(s=>!s.cut),lo=[0,1,2].map(k=>Math.min(...solid.map(s=>s.lo[k]-s.k))-3*cell);
  const hi=[0,1,2].map(k=>Math.max(...solid.map(s=>s.hi[k]+s.k))+3*cell);
  const size=lo.map((x,k)=>Math.ceil((hi[k]-x)/cell)+1),[nx,ny,nz]=size;
  if(nx*ny*nz>4e7)throw Error('This body needs a larger cell size.');
  const f=new Float32Array(nx*ny*nz).fill(1e3);
  const window3=(a,b,pad)=>[a.map((x,i)=>Math.max(0,Math.floor((x-pad-lo[i])/cell))),b.map((x,i)=>Math.min(size[i]-1,Math.ceil((x+pad-lo[i])/cell)))];
  let whole=null;
  for(const {d,lo:a,hi:b,k,cut,bones} of shapes){
    const pad=k+2*cell,[at,end]=window3(a,b,pad);
    // A limb samples each bone in its own small box, then blends once.
    // Visiting every bone at every node would cost bones x volume.
    if(bones){
      whole??=new Float32Array(f.length);
      for(let z=at[2];z<=end[2];z++)for(let y=at[1];y<=end[1];y++){const i=(z*ny+y)*nx;whole.fill(1e3,i+at[0],i+end[0]+1)}
      for(const bone of bones){
        const [p,q]=window3(bone.lo,bone.hi,pad),near=bone.d;
        for(let z=p[2];z<=q[2];z++)for(let y=p[1];y<=q[1];y++){
          let i=(z*ny+y)*nx+p[0];
          for(let x=p[0];x<=q[0];x++,i++){const v=near(lo[0]+x*cell,lo[1]+y*cell,lo[2]+z*cell);if(v<whole[i])whole[i]=v}
        }
      }
    }
    for(let z=at[2];z<=end[2];z++)for(let y=at[1];y<=end[1];y++){
      let i=(z*ny+y)*nx+at[0];
      for(let x=at[0];x<=end[0];x++,i++){
        const v=bones?whole[i]:d(lo[0]+x*cell,lo[1]+y*cell,lo[2]+z*cell);
        if(v<1e3)f[i]=cut?-softMin(-f[i],v,k):softMin(f[i],v,k);
      }
    }
  }
  const mesh=surfaceNets(f,size,lo,cell);
  if(!mesh.faces.length)throw Error('This body has no surface at the chosen cell size.');
  settle(mesh,field,gradient,cell,relax);
  mesh.field=field;
  mesh.project=point=>{
    let q=point;
    for(let i=0;i<24;i++){const d=field(...q);if(Math.abs(d)<1e-7)break;q=add3(q,gradient(...q,cell*.2),-d)}
    return q;
  };
  mesh.normal=q=>gradient(...q,cell*.2);
  return mesh;
}
// Even out the triangles along the surface, then step back onto it.
function settle({p,faces},field,gradient,cell,passes){
  const {offsets,neighbors}=smoothLinks(faces,p.length/3),next=new Float32Array(p.length);
  for(let pass=0;pass<passes;pass++){
    for(let v=0,i=0;v<offsets.length-1;v++,i+=3){
      let x=0,y=0,z=0;const start=offsets[v],end=offsets[v+1],n=end-start;
      for(let j=start;j<end;j++){const k=3*neighbors[j];x+=p[k];y+=p[k+1];z+=p[k+2]}
      x=x/n-p[i];y=y/n-p[i+1];z=z/n-p[i+2];
      const g=gradient(p[i],p[i+1],p[i+2],cell*.25),slide=x*g[0]+y*g[1]+z*g[2];
      x=p[i]+.6*(x-slide*g[0]);y=p[i+1]+.6*(y-slide*g[1]);z=p[i+2]+.6*(z-slide*g[2]);
      const d=field(x,y,z);
      next[i]=x-d*g[0];next[i+1]=y-d*g[1];next[i+2]=z-d*g[2];
    }
    p.set(next);
  }
  // Final Newton steps use the gradient at the moved point.
  for(let i=0;i<p.length;i+=3)for(let k=0;k<3;k++){
    const d=field(p[i],p[i+1],p[i+2]);if(Math.abs(d)<1e-6)break;
    const g=gradient(p[i],p[i+1],p[i+2],cell*.1);
    for(let j=0;j<3;j++)p[i+j]-=d*g[j];
  }
}
// Dual marching cubes. One vertex per surface sheet in a cell, not per cell,
// so two sheets passing through the same cell never share a point.
const cellEdges=[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
const cellSheets=(()=>{
  const sides=[[0,1,3,2],[4,5,7,6],[0,1,5,4],[2,3,7,6],[0,2,6,4],[1,3,7,5]];
  const edgeOf=(a,b)=>cellEdges.findIndex(e=>e.includes(a)&&e.includes(b));
  const table=new Int8Array(256*13).fill(-1);
  for(let code=0;code<256;code++){
    const inside=v=>code>>v&1,root=Array.from({length:12},(_,i)=>i);
    const find=i=>root[i]===i?i:find(root[i]);
    // Where a face is ambiguous always keep the inside corners apart. The
    // rule reads only that face, so both neighboring cells agree on it.
    for(const side of sides)for(let i=0;i<4;i++){
      const a=side[i],prev=side[(i+3)%4],next=side[(i+1)%4],far=side[(i+2)%4];
      if(!inside(a))continue;
      if(!inside(prev)&&!inside(next))root[find(edgeOf(prev,a))]=find(edgeOf(a,next));
      else if(!inside(prev)&&inside(next)&&!inside(far))root[find(edgeOf(prev,a))]=find(edgeOf(next,far));
      else if(!inside(prev)&&inside(next)&&inside(far))root[find(edgeOf(prev,a))]=find(edgeOf(far,prev));
    }
    const names=[];
    cellEdges.forEach(([a,b],i)=>{
      if(inside(a)===inside(b))return;
      let k=names.indexOf(find(i));if(k<0)k=names.push(find(i))-1;
      table[13*code+i]=k;
    });
    table[13*code+12]=names.length;
  }
  return table;
})();
function surfaceNets(f,[nx,ny,nz],lo,cell){
  const p=growing(Float32Array,1<<14),faces=growing(Uint32Array,1<<15);
  const step=[1,nx,nx*ny],corner=[0,1,2,3,4,5,6,7].map(c=>(c&1)*step[0]+(c>>1&1)*step[1]+(c>>2&1)*step[2]);
  const width=nx-1,rows=ny-1;
  // Two slices of cells are enough to close every edge quad.
  let below=new Int32Array(width*rows),here=new Int32Array(width*rows);
  let codeBelow=new Uint8Array(width*rows),codeHere=new Uint8Array(width*rows);
  const id=(slot,codes,x,y,edge)=>slot[y*width+x]+cellSheets[13*codes[y*width+x]+edge];
  const sum=new Float64Array(3*4),hits=new Uint8Array(4);
  function quad(a,b,c,d,flip){
    if(flip){const t=b;b=d;d=t}
    // Split along the shorter diagonal.
    const q=p.data,l=(i,j)=>(q[3*i]-q[3*j])**2+(q[3*i+1]-q[3*j+1])**2+(q[3*i+2]-q[3*j+2])**2;
    if(l(a,c)<=l(b,d))faces.push(a,b,c,a,c,d);else faces.push(a,b,d,b,c,d);
  }
  for(let z=0;z<nz-1;z++){
    codeHere.fill(0);
    for(let y=0;y<rows;y++)for(let x=0,i=(z*ny+y)*nx;x<width;x++,i++){
      let code=0;
      for(let c=0;c<8;c++)if(f[i+corner[c]]<0)code|=1<<c;
      if(code===0||code===255)continue;
      const sheets=cellSheets[13*code+12];
      sum.fill(0);hits.fill(0);
      for(let e=0;e<12;e++){
        const sheet=cellSheets[13*code+e];if(sheet<0)continue;
        const [a,b]=cellEdges[e],u=f[i+corner[a]],t=u/(u-f[i+corner[b]]);
        for(let k=0;k<3;k++)sum[3*sheet+k]+=mix(a>>k&1,b>>k&1,t);
        hits[sheet]++;
      }
      here[y*width+x]=p.length/3;codeHere[y*width+x]=code;
      for(let s=0;s<sheets;s++)p.push(lo[0]+cell*(x+sum[3*s]/hits[s]),lo[1]+cell*(y+sum[3*s+1]/hits[s]),lo[2]+cell*(z+sum[3*s+2]/hits[s]));
    }
    for(let y=0;y<ny;y++)for(let x=0,i=(z*ny+y)*nx;x<nx;x++,i++){
      const inside=f[i]<0;
      if(z&&y&&x<width&&y<rows&&f[i+1]<0!==inside)
        quad(id(below,codeBelow,x,y-1,3),id(below,codeBelow,x,y,2),id(here,codeHere,x,y,0),id(here,codeHere,x,y-1,1),!inside);
      if(z&&x&&y<rows&&x<width&&f[i+nx]<0!==inside)
        quad(id(below,codeBelow,x-1,y,7),id(here,codeHere,x-1,y,5),id(here,codeHere,x,y,4),id(below,codeBelow,x,y,6),!inside);
      if(x&&y&&x<width&&y<rows&&f[i+step[2]]<0!==inside)
        quad(id(here,codeHere,x-1,y-1,11),id(here,codeHere,x,y-1,10),id(here,codeHere,x,y,8),id(here,codeHere,x-1,y,9),!inside);
    }
    [below,here]=[here,below];[codeBelow,codeHere]=[codeHere,codeBelow];
  }
  return {p:p.done(),faces:faces.done()};
}

// ---- Sweeps and sheets ----------------------------------------------------
// Centripetal Catmull-Rom through every row. Extra columns (radius, width)
// follow the same parameter, so a taper stays attached to its control point.
function spline(rows,steps){
  if(rows.length<2)throw Error('A curve needs at least two points.');
  const n=rows.length-1,at=i=>rows[i]||(i<0?rows[0].map((x,k)=>2*x-rows[1][k]):rows[n].map((x,k)=>2*x-rows[n-1][k]));
  const spans=rows.slice(1).map((r,i)=>Math.max(1e-9,Math.hypot(...r.slice(0,3).map((x,k)=>x-rows[i][k]))));
  const total=spans.reduce((a,b)=>a+b,0),out=[rows[0].slice()];
  let used=0,left=steps;
  spans.forEach((span,i)=>{
    const count=Math.max(1,i===n-1?left:Math.round(steps*span/total));left-=count;used+=count;
    const q=[at(i-1),rows[i],rows[i+1],at(i+2)];
    const knots=[0];
    for(let k=0;k<3;k++)knots.push(knots[k]+Math.max(1e-6,Math.hypot(...q[k+1].slice(0,3).map((x,j)=>x-q[k][j]))**.5));
    for(let j=1;j<=count;j++){
      if(j===count){out.push(rows[i+1].slice());continue}
      const t=mix(knots[1],knots[2],j/count),lerp=(a,b,x,y)=>a.map((v,k)=>v+(b[k]-v)*(t-x)/(y-x));
      const a=lerp(q[0],q[1],knots[0],knots[1]),b=lerp(q[1],q[2],knots[1],knots[2]),c=lerp(q[2],q[3],knots[2],knots[3]);
      out.push(lerp(lerp(a,b,knots[0],knots[2]),lerp(b,c,knots[1],knots[3]),knots[1],knots[2]));
    }
  });
  return out;
}
// Join rings of equal size. A single-point ring closes an end as a fan.
function stitch(rings){
  const p=[],faces=[],starts=[];
  for(const ring of rings){starts.push(p.length/3);for(const q of ring)p.push(...q)}
  const gap=(a,b)=>(p[3*a]-p[3*b])**2+(p[3*a+1]-p[3*b+1])**2+(p[3*a+2]-p[3*b+2])**2;
  for(let i=1;i<rings.length;i++){
    const a=starts[i-1],b=starts[i],m=rings[i-1].length,n=rings[i].length,sides=Math.max(m,n);
    if(m===1&&n===1)continue;
    for(let j=0;j<sides;j++){
      const k=(j+1)%sides;
      if(m===1)faces.push(a,b+j,b+k);
      else if(n===1)faces.push(a+j,b,a+k);
      else if(gap(a+j,b+k)<=gap(a+k,b+j))faces.push(a+j,b+j,b+k,a+j,b+k,a+k);
      else faces.push(a+j,b+j,a+k,b+j,b+k,a+k);
    }
  }
  return {p:Float32Array.from(p),faces:Uint32Array.from(faces)};
}
// Rows are x, y, z, half width, half thickness. `out` points away from the
// body so flat strands lie on it; without it the frame is carried along.
function sweep(rows,sides,section,out=null){
  const n=rows.length,rings=[];
  let carried=null;
  rows.forEach((row,i)=>{
    const [x,y,z,w,h]=row,center=[x,y,z];
    if(!(w>1e-9)||!(h>1e-9)){rings.push([center]);return}
    const t=unit3(sub3(rows[Math.min(i+1,n-1)],rows[Math.max(i-1,0)]));
    const guide=out?out(center,i/(n-1)):carried||(Math.abs(t[1])<.9?[0,1,0]:[1,0,0]);
    const front=unit3(add3(guide,t,-dot3(guide,t)),cross3(t,[t[1],t[2],t[0]])),side=cross3(t,front);
    carried=front;
    const ring=[];
    for(let k=0;k<sides;k++){
      const [u,v]=section(2*Math.PI*k/sides,i/(n-1));
      ring.push([0,1,2].map(j=>center[j]+side[j]*u*w+front[j]*v*h));
    }
    rings.push(ring);
  });
  const ends=[rings[0],rings.at(-1)];
  if(ends[1].length>1)rings.push([rows.at(-1).slice(0,3)]);
  if(ends[0].length>1)rings.unshift([rows[0].slice(0,3)]);
  return stitch(rings);
}
const roundSection=a=>[Math.cos(a),Math.sin(a)];
function tube(points,{sides=10,steps=0,out=null}={}){
  const rows=points.map(([x,y,z,r])=>[x,y,z,r,r]);
  return sweep(steps?spline(rows,steps):rows,sides,roundSection,out);
}
// Lens-shaped section with crisp edges. `ridge` lifts fine combed strands.
function lock(points,{sides=12,steps=24,out=null,edge=.55,ridge=0,strands=3}={}){
  const section=a=>{
    const s=Math.sin(a),c=Math.cos(a);
    return [c,Math.sign(s)*Math.abs(s)**(1+edge)*(1+(s>0?ridge*Math.cos(strands*Math.PI*c):0))];
  };
  return sweep(spline(points,steps),sides,section,out);
}
// Positions on a grid, given real thickness along the surface normal. Tapers
// to a rounded hem so edges catch the light.
function cloth(at,nu,nv,thickness=.01){
  const p=[],uv=[],faces=[],w=nu+1,id=(i,j,back)=>j*w+i+(back?w*(nv+1):0);
  const grid=[];
  for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++)grid.push(at(i/nu,j/nv));
  const depth=(u,v)=>typeof thickness==='function'?thickness(u,v):thickness;
  for(const side of [.5,-.5])for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
    const g=(a,b)=>grid[Math.min(nv,Math.max(0,b))*w+Math.min(nu,Math.max(0,a))];
    const n=unit3(cross3(sub3(g(i+1,j),g(i-1,j)),sub3(g(i,j+1),g(i,j-1))));
    p.push(...add3(grid[j*w+i],n,side*depth(i/nu,j/nv)));uv.push(i/nu,j/nv);
  }
  const quad=(a,b,c,d)=>faces.push(a,b,c,a,c,d);
  for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
    quad(id(i,j),id(i+1,j),id(i+1,j+1),id(i,j+1));
    quad(id(i,j,1),id(i,j+1,1),id(i+1,j+1,1),id(i+1,j,1));
  }
  for(let i=0;i<nu;i++){quad(id(i,0),id(i,0,1),id(i+1,0,1),id(i+1,0));quad(id(i+1,nv),id(i+1,nv,1),id(i,nv,1),id(i,nv))}
  for(let j=0;j<nv;j++){quad(id(0,j+1),id(0,j+1,1),id(0,j,1),id(0,j));quad(id(nu,j),id(nu,j,1),id(nu,j+1,1),id(nu,j+1))}
  return {p:Float32Array.from(p),faces:Uint32Array.from(faces),uv:Float32Array.from(uv)};
}
// Any two unit vectors perpendicular to an axis, stable near the poles.
function sideAxes(axis){
  const n=unit3(axis),u=unit3(cross3(Math.abs(n[1])<.9?[0,1,0]:[1,0,0],n));
  return [u,cross3(n,u),n];
}
// Profile rows are radius, height along the axis. `shape(angle)` scales the
// radius, for hexagonal blocks and fluted bulbs.
function lathe(profile,origin,axis,sides=32,shape=()=>1){
  const [u,v,n]=sideAxes(axis),place=(r,h,a)=>[0,1,2].map(k=>origin[k]+n[k]*h+r*(u[k]*Math.cos(a)-v[k]*Math.sin(a)));
  const rings=profile.map(([r,h],i)=>r>1e-9?Array.from({length:sides},(_,k)=>{
    const a=2*Math.PI*k/sides;return place(r*shape(a,i/(profile.length-1),h),h,a);
  }):[place(0,h,0)]);
  if(rings[0].length>1)rings.unshift([place(0,profile[0][1],0)]);
  if(rings.at(-1).length>1)rings.push([place(0,profile.at(-1)[1],0)]);
  return stitch(rings);
}
// Ear clipping, O(n^2) on the outline only. Outlines are short; the plate
// surface itself is not resampled.
function triangulate(points){
  const ids=points.map((_,i)=>i),out=[];
  const turn=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  let guard=ids.length*ids.length;
  while(ids.length>3&&guard-->0){
    for(let i=0;i<ids.length;i++){
      const a=ids[(i+ids.length-1)%ids.length],b=ids[i],c=ids[(i+1)%ids.length],[A,B,C]=[a,b,c].map(k=>points[k]);
      if(turn(A,B,C)<=1e-14)continue;
      if(ids.some(k=>k!==a&&k!==b&&k!==c&&turn(A,B,points[k])>=0&&turn(B,C,points[k])>=0&&turn(C,A,points[k])>=0))continue;
      out.push(a,b,c);ids.splice(i,1);break;
    }
  }
  if(ids.length!==3)throw Error('This outline crosses itself.');
  return out.concat(ids);
}
function plate(outline,depth,{bevel=0,at=[0,0,0],right=[1,0,0],up=[0,1,0]}={}){
  let points=outline.slice();
  const area=points.reduce((s,[x,y],i)=>{const [u,v]=points[(i+1)%points.length];return s+x*v-u*y},0);
  if(area<0)points.reverse();
  const n=points.length,front=unit3(cross3(right,up));
  // Move each corner inward along its bisector, limited at sharp corners.
  const inset=points.map((q,i)=>{
    const a=points[(i+n-1)%n],b=points[(i+1)%n];
    const e=unit3([q[0]-a[0],q[1]-a[1],0]),f=unit3([b[0]-q[0],b[1]-q[1],0]);
    const m=[-e[1]-f[1],e[0]+f[0]],s=bevel*2/Math.max(.6,m[0]*m[0]+m[1]*m[1]);
    return [q[0]+m[0]*s,q[1]+m[1]*s];
  });
  const p=[],faces=[],layers=bevel?[[inset,depth/2],[points,depth/2-bevel],[points,bevel-depth/2],[inset,-depth/2]]:[[points,depth/2],[points,-depth/2]];
  for(const [ring,z] of layers)for(const [x,y] of ring)p.push(...[0,1,2].map(k=>at[k]+right[k]*x+up[k]*y+front[k]*z));
  const cap=triangulate(layers[0][0]),last=n*(layers.length-1);
  for(let i=0;i<cap.length;i+=3){faces.push(cap[i],cap[i+1],cap[i+2]);faces.push(last+cap[i],last+cap[i+2],last+cap[i+1])}
  for(let l=1;l<layers.length;l++)for(let i=0;i<n;i++){
    const j=(i+1)%n,a=n*(l-1),b=n*l;faces.push(a+i,b+i,b+j,a+i,b+j,a+j);
  }
  return {p:Float32Array.from(p),faces:Uint32Array.from(faces)};
}

// Small bevels for boxy parts: split every face, then pull it in slightly.
// Shared corners keep the piece closed while each flat shades flat.
function crisp({p,faces},amount=.12){
  const q=[],out=[],corners=new Map(),n=p.length/3,links=Array.from({length:n},()=>[]);
  const normal=i=>{const [a,b,c]=[0,1,2].map(k=>3*faces[i+k]).map(j=>[p[j],p[j+1],p[j+2]]);return unit3(cross3(sub3(b,a),sub3(c,a)))};
  // Coplanar triangles around a corner share one inset point.
  for(let i=0;i<faces.length;i+=3){
    const m=normal(i);
    for(let k=0;k<3;k++){
      const v=faces[i+k],list=links[v];let hit=list.find(e=>dot3(e.m,m)>.999);
      if(!hit){hit={m,id:q.length/3,sum:[0,0,0],count:0};list.push(hit);q.push(p[3*v],p[3*v+1],p[3*v+2])}
      for(const j of [faces[i+(k+1)%3],faces[i+(k+2)%3]]){hit.sum=add3(hit.sum,[p[3*j],p[3*j+1],p[3*j+2]]);hit.count++}
      corners.set(i+k,hit.id);
    }
  }
  links.forEach((list,v)=>{for(const {id,sum,count} of list)for(let k=0;k<3;k++)q[3*id+k]=mix(p[3*v+k],sum[k]/count,amount)});
  for(let i=0;i<faces.length;i++)out.push(corners.get(i));
  // Bridge each original edge between two flats, then each corner between three or more.
  const half=new Map();
  for(let i=0;i<faces.length;i++){const a=faces[i],b=faces[i%3===2?i-2:i+1];half.set(a*n+b,[corners.get(i),corners.get(i%3===2?i-2:i+1)])}
  for(const [key,[a,b]] of half){
    const v=Math.floor(key/n),w=key%n,back=half.get(w*n+v);
    if(!back||v>w||back[1]===a&&back[0]===b)continue;
    const [d,c]=back;
    if(c!==a)out.push(a,c,b);
    if(d!==b)out.push(b,c,d);
  }
  links.forEach((list,v)=>{
    if(list.length<3)return;
    const center=list.reduce((s,e)=>add3(s,e.m),[0,0,0]),[u,w]=sideAxes(center);
    const ring=list.map(e=>({id:e.id,a:Math.atan2(dot3(e.m,w),dot3(e.m,u))})).sort((x,y)=>x.a-y.a);
    for(let i=2;i<ring.length;i++)out.push(ring[0].id,ring[i-1].id,ring[i].id);
  });
  return {p:Float32Array.from(q),faces:Uint32Array.from(out)};
}

// ---- Assembly -------------------------------------------------------------
function assembly(){
  const parts=[],joints=[],hinges=[],morphs=[];
  function joint(name,parent,[x,y,z],{axis=2,swing=0,keys=null,curve=null}={}){
    const row=[name,parent,x,y,swing];
    if(keys)row.push(keys);
    if(keys&&curve)row.push(curve);
    hinges.push([axis,z]);return joints.push(row)-1;
  }
  function part(geometry,{name='',color=[200,200,200],finish='Matte',bind=0}={}){
    if(!PART_FINISHES.includes(finish))throw Error('Unknown finish '+finish+'.');
    parts.push({geometry,name,color,finish,bind});return parts.length-1;
  }
  // A named shape change. `move(i, point)` returns an offset for one vertex
  // of a part, or nothing. Several parts may contribute to the same morph.
  function morph(name,index,move){morphs.push({name,index,move})}
  function build(title){
    let points=0,corners=0;
    for(const {geometry} of parts){points+=geometry.p.length/3;corners+=geometry.faces.length}
    const p=new Float32Array(3*points),faces=new Uint32Array(corners),colors=new Uint8Array(4*points).fill(255);
    const weights=new Uint8Array(points),runs=[],starts=[],orders=[];
    let v=0,f=0,soft=false;
    for(const {geometry,color,bind} of parts){
      const {p:q,faces:t,uv}=geometry,count=q.length/3,start=v,owner=new Uint8Array(count),share=new Uint8Array(count);
      starts.push(start);
      for(let i=0;i<count;i++){
        const b=typeof bind==='function'?bind([q[3*i],q[3*i+1],q[3*i+2]],i,uv&&[uv[2*i],uv[2*i+1]]):bind;
        if(Array.isArray(b)){owner[i]=b[0];share[i]=joints[b[0]][1]<0?0:Math.round(255*(1-clamp01(b[1])))}
        else owner[i]=b;
      }
      // Counting sort by joint keeps each joint in one run, in O(points).
      const slot=new Uint32Array(joints.length+1),order=new Uint32Array(count);
      for(let i=0;i<count;i++)slot[owner[i]+1]++;
      for(let j=0;j<joints.length;j++){if(slot[j+1])pushRun(v+=slot[j+1],j);slot[j+1]+=slot[j]}
      for(let i=0;i<count;i++)order[i]=start+slot[owner[i]]++;
      orders.push(order);
      for(let i=0;i<count;i++){
        const o=order[i];
        for(let k=0;k<3;k++)p[3*o+k]=q[3*i+k];
        const rgb=typeof color==='function'?color([q[3*i],q[3*i+1],q[3*i+2]],i,uv&&[uv[2*i],uv[2*i+1]]):color;
        for(let k=0;k<3;k++)colors[4*o+k]=Math.max(0,Math.min(255,Math.round(rgb[k])));
        weights[o]=share[i];if(share[i]){soft=true;hinges[owner[i]][2]='mask'}
      }
      for(let i=0;i<t.length;i++)faces[f++]=order[t[i]];
    }
    function pushRun(end,id){if(runs.at(-1)?.[1]===id)runs.at(-1)[0]=end;else runs.push([end,id])}
    const model=singleLevel(p,new Float32Array(points),faces),base=model.levels[0];
    model.paint.set(colors);base.name=title;
    if(joints.length){
      base.rig={joints,runs,hinges};
      if(soft)base.rig.parentWeights=Array.from(weights);
    }
    // One builder may return several pieces. Name every connected piece.
    let row=0;const owners=meshIslands(model).groups.map(([seed])=>{while(starts[row+1]<=seed)row++;return parts[row]});
    base.partNames=owners.map(o=>o.name.slice(0,48));
    base.finishes=owners.map(o=>o.finish);
    if(morphs.length){
      const layers=new Map();
      for(const {name,index,move} of morphs){
        const {p:q}=parts[index].geometry,rows=layers.get(name)||[];layers.set(name,rows);
        for(let i=0;i<q.length/3;i++){const d=move(i,[q[3*i],q[3*i+1],q[3*i+2]]);if(d&&(d[0]||d[1]||d[2]))rows.push([orders[index][i],...d])}
      }
      base.layers=[...layers].filter(([,rows])=>rows.length).map(([name,rows])=>({name,amount:0,delta:rows.sort((a,b)=>a[0]-b[0]).flat()}));
    }
    return model;
  }
  return {joint,add:part,morph,build,joints,hinges,parts};
}
