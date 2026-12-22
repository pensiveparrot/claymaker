'use strict';
// Static, single-mesh glTF. Do not evaluate extensions or resolve network URIs.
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
// Exporters often wrap a single mesh in one or more transformed groups.
function glbWorldTransform(doc){
  const roots=doc.scenes?.[doc.scene??0]?.nodes;
  requireGLB(roots?.length===1&&Array.isArray(doc.nodes),'expected a single scene root.');
  let id=roots[0],world;
  const seen=new Set();
  while(true){
    const node=doc.nodes[id];
    requireGLB(Number.isInteger(id)&&id>=0&&node&&!seen.has(id)&&!node.extensions?.EXT_mesh_gpu_instancing,'invalid or instanced node chain.');
    seen.add(id);
    const local=glbTransform(node);
    if(!world)world=local;
    else{
      const product=new Array(16).fill(0);
      for(let col=0;col<16;col+=4)for(let row=0;row<4;row++){
        for(let k=0;k<4;k++)product[col+row]+=world[4*k+row]*local[col+k];
      }
      world=product;
    }
    // Some static assets (Khronos Duck) include a leaf camera next to the
    // mesh. Ignore only validated camera leaves, never another mesh or branch.
    requireGLB(node.children===undefined||Array.isArray(node.children),'invalid child list.');
    const children=(node.children||[]).filter(child=>{
      const leaf=doc.nodes[child];
      if(leaf?.camera===undefined||leaf.mesh!==undefined||leaf.children!==undefined)return true;
      requireGLB(Number.isInteger(child)&&child>=0&&!seen.has(child)&&Number.isInteger(leaf.camera)&&leaf.camera>=0&&doc.cameras?.[leaf.camera],'invalid camera node.');
      seen.add(child);return false;
    });
    if(node.mesh===0&&!children.length&&seen.size===doc.nodes.length)return world;
    requireGLB(node.mesh===undefined&&children.length===1,'export a single mesh without sibling meshes.');
    id=children[0];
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
  const required=doc?.extensionsRequired??[];
  requireGLB(doc?.asset?.version==='2.0'&&Array.isArray(required)&&required.every(x=>x==='KHR_texture_transform')&&
    !doc.animations?.length&&!doc.skins?.length,'use an uncompressed static glTF 2.0 mesh.');
  const buffer=doc.buffers?.[0];
  requireGLB(doc.buffers?.length===1&&buffer&&buffer.uri===undefined&&Number.isInteger(buffer.byteLength)&&buffer.byteLength>0&&u32(end)-buffer.byteLength>=0&&u32(end)-buffer.byteLength<=3,'expected one embedded buffer.');
  const primitives=doc.meshes?.[0]?.primitives;
  requireGLB(doc.meshes?.length===1&&Array.isArray(primitives)&&primitives.length,'export one mesh with triangle primitives.');
  const m=glbWorldTransform(doc);
  const det=m[0]*(m[5]*m[10]-m[6]*m[9])-m[4]*(m[1]*m[10]-m[2]*m[9])+m[8]*(m[1]*m[6]-m[2]*m[5]);
  requireGLB(Number.isFinite(det)&&det!==0,'collapsed node transform.');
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
      a.count>0&&a.count<=(index?393216:65538)&&offset+v.byteLength<=buffer.byteLength&&
      stride>=width&&stride<=252&&(offset+local)%size===0&&stride%size===0&&local+(a.count-1)*stride+width<=v.byteLength,'invalid or oversized '+kind+' buffer.');
    return {count:a.count,read(i,k=0){
      const at=bin+offset+local+i*stride+k*size;
      if(type===5126)return data.getFloat32(at,true);
      const value=size===1?data.getUint8(at):size===2?data.getUint16(at,true):u32(at);
      return index?value:value/(size===1?255:65535);
    }};
  }
  const target={p:[],faces:[],colors:[],lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity]};
  for(const prim of primitives)appendGLBPrimitive(prim,accessor,m,det,target);
  const {p,faces,colors,lo,hi}=target;
  return importedMesh(p,faces,lo,hi,colors.length?colors:undefined);
}
// Each primitive has its own accessor-local index space. Preserve seams and
// reserve transparent paint for any primitives without a color attribute.
function appendGLBPrimitive(prim,accessor,m,det,{p,faces,lo,hi,colors}){
  requireGLB(prim&&(prim.mode??4)===4&&!prim.targets?.length,'expected static triangle primitives.');
  const base=p.length/3,xyz=accessor(prim.attributes?.POSITION,'position');
  const rgb=prim.attributes.COLOR_0===undefined?null:accessor(prim.attributes.COLOR_0,'color');
  const indices=prim.indices===undefined?null:accessor(prim.indices,'indices');
  const count=indices?.count??xyz.count;
  requireGLB(count%3===0&&(!rgb||rgb.count===xyz.count),'inconsistent vertex, color or triangle counts.');
  requireGLB(base+xyz.count<=65538&&faces.length+count<=393216,'combined primitives exceed mesh limits.');
  if(rgb&&!colors.length)for(let j=0;j<base;j++)colors.push(0,0,0,0);
  for(let i=0;i<xyz.count;i++){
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
  for(let i=0;i<count;i+=3){
    const a=indices?indices.read(i):i,b=indices?indices.read(i+1):i+1,c=indices?indices.read(i+2):i+2;
    requireGLB(Math.max(a,b,c)<xyz.count&&a!==b&&b!==c&&a!==c,'invalid triangle indices.');
    if(det<0)faces.push(base+a,base+c,base+b);else faces.push(base+a,base+b,base+c);
  }
}
