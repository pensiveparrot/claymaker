'use strict';
// Flatten static glTF geometry. Do not evaluate extensions or resolve network URIs.
function requireGLB(ok,reason){if(!ok)throw Error('GLB: '+reason)}
function glbTransform(node){
  const vector=(values,n)=>Array.isArray(values)&&values.length===n&&values.every(Number.isFinite);
  if(node.matrix!==undefined){
    const m=node.matrix;
    requireGLB(vector(m,16)&&m[3]===0&&m[7]===0&&m[11]===0&&m[15]===1&&
      !node.translation&&!node.scale&&!node.rotation,'invalid affine matrix.');
    return m;
  }
  const t=node.translation??[0,0,0],s=node.scale??[1,1,1],q=node.rotation??[0,0,0,1];
  requireGLB(vector(t,3)&&vector(s,3)&&vector(q,4)&&Math.abs(Math.hypot(...q)-1)<.001,'invalid node transform.');
  const [x,y,z,w]=q;
  // Column-major T * R * S.
  return [s[0]*(1-2*(y*y+z*z)),s[0]*2*(x*y+z*w),s[0]*2*(x*z-y*w),0,
    s[1]*2*(x*y-z*w),s[1]*(1-2*(x*x+z*z)),s[1]*2*(y*z+x*w),0,
    s[2]*2*(x*z+y*w),s[2]*2*(y*z-x*w),s[2]*(1-2*(x*x+y*y)),0,...t,1];
}
// Iterative preorder preserves scene order without a recursion-depth limit.
// Different nodes may instance the same mesh; a node cannot have two parents.
function* glbInstances(doc){
  const scene=doc.scene??0,roots=doc.scenes?.[scene]?.nodes;
  requireGLB(Number.isInteger(scene)&&scene>=0&&Array.isArray(roots)&&roots.length&&Array.isArray(doc.nodes),'expected a default scene.');
  const stack=[],seen=new Set();
  function schedule(ids,parent){
    requireGLB(Array.isArray(ids),'invalid child list.');
    for(let i=ids.length-1;i>=0;i--){
      const id=ids[i];
      requireGLB(Number.isInteger(id)&&id>=0&&doc.nodes[id]&&!seen.has(id),'invalid, cyclic or repeated node.');
      seen.add(id);stack.push({node:doc.nodes[id],parent});
    }
  }
  schedule(roots,null);
  while(stack.length){
    const {node,parent}=stack.pop();
    requireGLB(!node.extensions?.EXT_mesh_gpu_instancing&&node.skin===undefined,'unsupported instancing or skin.');
    if(node.camera!==undefined)requireGLB(Number.isInteger(node.camera)&&node.camera>=0&&doc.cameras?.[node.camera],'invalid camera node.');
    let m=glbTransform(node);
    if(parent){
      const product=new Array(16).fill(0);
      for(let col=0;col<16;col+=4)for(let row=0;row<4;row++){
        for(let k=0;k<4;k++)product[col+row]+=parent[4*k+row]*m[col+k];
      }
      m=product;
    }
    if(node.mesh!==undefined){
      const primitives=doc.meshes?.[node.mesh]?.primitives;
      requireGLB(Number.isInteger(node.mesh)&&node.mesh>=0&&Array.isArray(primitives)&&primitives.length,'invalid mesh reference.');
      const det=m[0]*(m[5]*m[10]-m[6]*m[9])-m[4]*(m[1]*m[10]-m[2]*m[9])+m[8]*(m[1]*m[6]-m[2]*m[5]);
      requireGLB(Number.isFinite(det)&&det!==0,'collapsed node transform.');
      yield {primitives,m,det};
    }
    if(node.children!==undefined)schedule(node.children,m);
  }
}
function importGLB(bytes){
  const data=new DataView(bytes),u32=i=>data.getUint32(i,true);
  requireGLB(bytes.byteLength>=28&&u32(0)===0x46546c67&&u32(4)===2&&u32(8)===bytes.byteLength,'expected a complete glTF 2.0 binary.');
  const end=20+u32(12),bin=end+8;
  requireGLB(bin<=bytes.byteLength&&end%4===0&&u32(16)===0x4e4f534a&&u32(end+4)===0x004e4942&&bin+u32(end)===bytes.byteLength,'invalid JSON or binary chunk.');
  let doc;
  try{doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(new Uint8Array(bytes,20,end-20)))}
  catch{throw Error('GLB: unreadable scene description.')}
  const required=doc?.extensionsRequired??[],motion=doc?.extras?.clayMotion;
  requireGLB(doc?.asset?.version==='2.0'&&Array.isArray(required)&&required.every(x=>x==='KHR_texture_transform')&&
    (motion?.version===1||(!doc.animations?.length&&!doc.skins?.length)),'use an uncompressed static glTF 2.0 mesh.');
  const buffer=doc.buffers?.[0];
  requireGLB(doc.buffers?.length===1&&buffer&&buffer.uri===undefined&&Number.isInteger(buffer.byteLength)&&buffer.byteLength>0&&u32(end)-buffer.byteLength>=0&&u32(end)-buffer.byteLength<=3,'expected one embedded buffer.');
  function accessor(id,kind){
    const a=doc.accessors?.[id],v=doc.bufferViews?.[a?.bufferView];
    const index=kind==='indices',position=kind==='position';
    requireGLB(Number.isInteger(id)&&id>=0&&a&&v&&v.buffer===0&&!a.sparse&&!v.extensions?.EXT_meshopt_compression,'expected embedded, non-sparse '+kind+' data.');
    const type=a.componentType,channels=index?1:position?3:a.type==='VEC4'?4:3;
    requireGLB(a.type===(index?'SCALAR':'VEC'+channels)&&(
      index?[5121,5123,5125].includes(type)&&!a.normalized:
      type===5126?!a.normalized:!position&&[5121,5123].includes(type)&&a.normalized===true),'unsupported '+kind+' layout.');
    const size=type===5121?1:type===5123?2:4,width=channels*size;
    const offset=v.byteOffset??0,local=a.byteOffset??0,stride=v.byteStride??width;
    requireGLB([offset,local,stride,v.byteLength,a.count].every(x=>Number.isSafeInteger(x)&&x>=0)&&
      a.count>0&&a.count<=(index?MAX_INDICES:MAX_POINTS)&&offset+v.byteLength<=buffer.byteLength&&
      stride>=width&&stride<=252&&(offset+local)%size===0&&stride%size===0&&local+(a.count-1)*stride+width<=v.byteLength,'invalid or oversized '+kind+' buffer.');
    return {count:a.count,read(i,k=0){
      const at=bin+offset+local+i*stride+k*size;
      if(type===5126)return data.getFloat32(at,true);
      const value=size===1?data.getUint8(at):size===2?data.getUint16(at,true):u32(at);
      return index?value:value/(size===1?255:65535);
    }};
  }
  const target={p:[],faces:[],colors:[],lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity],remap:new Uint32Array(MAX_POINTS)};
  if(motion?.version===1){
    // Reject edited or stale extras: reconstruct the complete expected clip
    // and skin using the original geometry bytes, without re-quantizing RGB.
    const {p,faces,colors,lo,hi}=target;
    const primitive=doc.meshes?.[0]?.primitives?.[0];
    // Only accept a target if the full reconstructed animation matches below.
    const layers=motion.layers??(motion.layer?[motion.layer]:null);
    appendGLBPrimitive(layers?{...primitive,targets:undefined}:primitive,accessor,glbTransform({}),1,target,true);
    const local=motion.local===true;
    requireGLB(!local||motion.source,'missing animation placement.');
    const model=readProject({version:1,p,faces,colors,mask:new Array(p.length/3).fill(0),source:motion.source},local);
    if(layers)model.levels[0].layers=validateLayers(layers,model.weights.length);
    const rig=validateRig(motion.rig,model.weights.length),layout=glbLayout(model,lo,hi);
    const geometry=bytes.slice(bin,bin+layout.buffers[0].byteLength);
    const expected=new Uint8Array(riggedClip(layout,geometry,model,rig,local)),original=new Uint8Array(bytes);
    requireGLB(expected.length===original.length&&expected.every((v,i)=>v===original[i]),'animation no longer matches ClayMaker controls. Open the original project.');
    model.levels[0].rig=rig;model.instances=1;return model;
  }
  let instances=0;
  for(const {primitives,m,det} of glbInstances(doc)){
    instances++;
    for(const prim of primitives)appendGLBPrimitive(prim,accessor,m,det,target);
  }
  requireGLB(instances,'no triangle meshes in the default scene.');
  const {p,faces,colors,lo,hi}=target;
  const model=importedMesh(p,faces,lo,hi,colors.length?colors:undefined);
  model.instances=instances;return model;
}
// Each primitive has its own accessor-local index space. Preserve seams and
// reserve transparent paint for any primitives without a color attribute.
function appendGLBPrimitive(prim,accessor,m,det,{p,faces,lo,hi,colors,remap},keepOrder=false){
  requireGLB(prim&&(prim.mode??4)===4&&!prim.targets?.length,'expected static triangle primitives.');
  const base=p.length/3,xyz=accessor(prim.attributes?.POSITION,'position');
  const rgb=prim.attributes.COLOR_0===undefined?null:accessor(prim.attributes.COLOR_0,'color');
  const indices=prim.indices===undefined?null:accessor(prim.indices,'indices');
  const count=indices?.count??xyz.count;
  requireGLB(count%3===0&&(!rgb||rgb.count===xyz.count),'inconsistent vertex, color or triangle counts.');
  requireGLB(faces.length+count<=MAX_INDICES,'combined triangles exceed mesh limits.');
  // A material batch may reference a small slice of a large shared accessor.
  // Collect referenced IDs once. Preserve original numbering for dense inputs.
  const used=[],start=faces.length;
  for(let i=0;i<count;i+=3){
    const a=indices?indices.read(i):i,b=indices?indices.read(i+1):i+1,c=indices?indices.read(i+2):i+2;
    requireGLB(Math.max(a,b,c)<xyz.count&&a!==b&&b!==c&&a!==c,'invalid triangle indices.');
    if(det<0)faces.push(a,c,b);else faces.push(a,b,c);
    if(indices)for(let j=faces.length-3;j<faces.length;j++){
      const id=faces[j];if(!remap[id])remap[id]=used.push(id);
    }
  }
  const size=indices&&!keepOrder?used.length:xyz.count,sparse=size!==xyz.count;
  requireGLB(base+size<=MAX_POINTS,'combined vertices exceed mesh limits.');
  for(let j=start;j<faces.length;j++)faces[j]=base+(sparse?remap[faces[j]]-1:faces[j]);
  for(const id of used)remap[id]=0;
  if(rgb&&!colors.length)for(let j=0;j<base;j++)colors.push(0,0,0,0);
  for(let vertex=0;vertex<size;vertex++){
    const i=sparse?used[vertex]:vertex;
    const x=xyz.read(i),y=xyz.read(i,1),z=xyz.read(i,2);
    for(let k=0;k<3;k++){
      const value=x*m[k]+y*m[k+4]+z*m[k+8]+m[k+12];
      requireGLB(Number.isFinite(value)&&Math.abs(value)<=1e12,'invalid vertex.');
      p.push(value);lo[k]=Math.min(lo[k],value);hi[k]=Math.max(hi[k],value);
      if(rgb){
        const c=rgb.read(i,k);
        requireGLB(Number.isFinite(c)&&c>=0&&c<=1,'invalid vertex color.');
        colors.push(Math.round(255*(c<=.0031308?12.92*c:1.055*c**(1/2.4)-.055)));
      }
    }
    if(rgb)colors.push(255);else if(colors.length)colors.push(0,0,0,0);
  }
}
