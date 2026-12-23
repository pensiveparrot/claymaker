'use strict';
// Flatten a glTF scene into one sculpt: .glb, .gltf with embedded data, or
// .gltf with its .bin files dropped alongside. Nothing is fetched. Motion made
// in ClayMaker stays editable; motion from elsewhere is evaluated at rest.
function requireGLB(ok,reason){if(!ok)throw Error('GLB: '+reason)}
const GLTF_IDENTITY=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const toSRGB=c=>Math.round(255*(c<=.0031308?12.92*c:1.055*c**(1/2.4)-.055));
const isId=v=>Number.isInteger(v)&&v>=0;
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
function glbProduct(a,b){
  const out=new Array(16).fill(0);
  for(let col=0;col<16;col+=4)for(let row=0;row<4;row++)for(let k=0;k<4;k++)out[col+row]+=a[4*k+row]*b[col+k];
  return out;
}
// Preorder keeps the scene's own order without recursion. Different nodes may
// show the same mesh; a node cannot have two parents.
function glbNodes(doc){
  const scene=doc.scene??0,roots=doc.scenes?.[scene]?.nodes;
  requireGLB(isId(scene)&&Array.isArray(roots)&&roots.length&&Array.isArray(doc.nodes),'expected a default scene.');
  const stack=[],placed=new Map();
  function schedule(ids,parent,name){
    requireGLB(Array.isArray(ids),'invalid child list.');
    for(let i=ids.length-1;i>=0;i--){
      const id=ids[i];
      requireGLB(isId(id)&&doc.nodes[id]&&!placed.has(id),'invalid, cyclic or repeated node.');
      placed.set(id,null);stack.push({id,node:doc.nodes[id],parent,name});
    }
  }
  schedule(roots,null,'');
  const list=[];
  while(stack.length){
    const {id,node,parent,name}=stack.pop();
    requireGLB(!node.extensions?.EXT_mesh_gpu_instancing,'instanced meshes are not supported. Export real copies.');
    if(node.camera!==undefined)requireGLB(isId(node.camera)&&doc.cameras?.[node.camera],'invalid camera node.');
    const own=glbTransform(node),m=parent?glbProduct(parent,own):own,label=node.name||name;
    placed.set(id,m);
    if(node.mesh!==undefined)list.push({node,m,name:node.name||doc.meshes?.[node.mesh]?.name||label});
    if(node.children!==undefined)schedule(node.children,m,label);
  }
  return {list,placed};
}
// Accept a .glb container or .gltf text. Returns the scene and its raw buffers.
function openGLTF(data,companions={}){
  const bytes=asBytes(data),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),u32=i=>view.getUint32(i,true);
  let doc,own=null,json=bytes;
  const binary=bytes.length>=4&&u32(0)===0x46546c67;
  if(binary){
    requireGLB(bytes.length>=20&&u32(4)===2&&u32(8)===bytes.length,'expected a complete glTF 2.0 binary.');
    const end=20+u32(12);
    requireGLB(end<=bytes.length&&end%4===0&&u32(16)===0x4e4f534a,'invalid JSON chunk.');
    json=bytes.subarray(20,end);
    if(end<bytes.length){
      requireGLB(end+8<=bytes.length&&u32(end+4)===0x004e4942&&end+8+u32(end)<=bytes.length,'invalid binary chunk.');
      own=bytes.subarray(end+8,end+8+u32(end));
    }
  }
  try{doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(json))}
  catch{throw Error('GLB: unreadable scene description.')}
  requireGLB(doc?.asset?.version==='2.0','expected glTF version 2.0.');
  const required=doc.extensionsRequired??[];
  requireGLB(Array.isArray(required),'invalid extension list.');
  for(const name of required){
    requireGLB(!/draco|meshopt/i.test(name),`the file uses ${/draco/i.test(name)?'Draco':'meshopt'} compression. Export it again without compression.`);
    requireGLB(/^KHR_(texture_transform|mesh_quantization|lights_punctual|materials_\w+)$/.test(name),`the file needs ${name}, which is not supported.`);
  }
  requireGLB(Array.isArray(doc.buffers)&&doc.buffers.length,'no geometry data.');
  const buffers=doc.buffers.map((buffer,i)=>{
    requireGLB(buffer&&Number.isInteger(buffer.byteLength)&&buffer.byteLength>0,'invalid buffer.');
    let content=null;
    if(buffer.uri===undefined){requireGLB(i===0&&own,'missing binary data.');content=own}
    else if(/^data:/i.test(buffer.uri)){
      const comma=buffer.uri.indexOf(',');requireGLB(/;base64$/i.test(buffer.uri.slice(0,comma)),'unsupported embedded data.');
      try{content=fromBase64(buffer.uri.slice(comma+1),Uint8Array)}catch{throw Error('GLB: damaged embedded data.')}
    }else{
      let name=buffer.uri;try{name=decodeURIComponent(name)}catch{}
      name=name.split('/').pop();content=companions[name]&&asBytes(companions[name]);
      requireGLB(content,`the scene needs ${name}. Drop it together with the .gltf file.`);
    }
    // The container may pad its chunk by up to three bytes.
    requireGLB(content.length>=buffer.byteLength,'truncated buffer.');
    return content.subarray(0,buffer.byteLength);
  });
  return {doc,buffers,bytes,binary,companions};
}
const GLTF_WIDTHS={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
const GLTF_READS={5120:['getInt8',1,127],5121:['getUint8',1,255],5122:['getInt16',2,32767],5123:['getUint16',2,65535],5125:['getUint32',4,4294967295],5126:['getFloat32',4,1]};
// Read any accessor by row and column. Sparse rows replace the base values.
function gltfAccessor({doc,buffers},id,kind,types,components){
  const a=doc.accessors?.[id];
  requireGLB(isId(id)&&a&&types.includes(a.type)&&components.includes(a.componentType),'unsupported '+kind+' layout.');
  const width=GLTF_WIDTHS[a.type],limit=kind==='indices'?MAX_INDICES:kind==='bind'?65536:MAX_POINTS;
  requireGLB(isId(a.count)&&a.count>0&&a.count<=limit,'invalid or oversized '+kind+' data.');
  function table(viewId,offset,type,width,count){
    const v=doc.bufferViews?.[viewId],[method,size]=GLTF_READS[type];
    requireGLB(v&&isId(v.buffer)&&buffers[v.buffer]&&!v.extensions?.EXT_meshopt_compression,'expected embedded '+kind+' data.');
    const start=v.byteOffset??0,stride=v.byteStride??width*size,source=buffers[v.buffer];
    requireGLB([start,offset,stride,v.byteLength].every(x=>Number.isSafeInteger(x)&&x>=0)&&start+v.byteLength<=source.length&&
      stride>=width*size&&stride<=252&&(start+offset)%size===0&&stride%size===0&&offset+(count-1)*stride+width*size<=v.byteLength,'invalid or oversized '+kind+' buffer.');
    const view=new DataView(source.buffer,source.byteOffset+start+offset,v.byteLength-offset);
    return (row,k=0)=>view[method](row*stride+k*size,true);
  }
  const base=a.bufferView===undefined?null:table(a.bufferView,a.byteOffset??0,a.componentType,width,a.count);
  requireGLB(base||a.sparse,'expected embedded '+kind+' data.');
  const share=a.normalized?1/GLTF_READS[a.componentType][2]:1;
  requireGLB(!a.normalized||a.componentType<5125,'unsupported '+kind+' layout.');
  let changed=null,values=null;
  if(a.sparse){
    const s=a.sparse;
    requireGLB(isId(s.count)&&s.count>0&&s.count<=a.count&&[5121,5123,5125].includes(s.indices?.componentType),'invalid sparse '+kind+' data.');
    const at=table(s.indices.bufferView,s.indices.byteOffset??0,s.indices.componentType,1,s.count);
    values=table(s.values?.bufferView,s.values?.byteOffset??0,a.componentType,width,s.count);
    changed=new Map();for(let i=0;i<s.count;i++)changed.set(at(i),i);
  }
  return {count:a.count,read(row,k=0){
    const own=changed?.get(row),v=own!==undefined?values(own,k):base?base(row,k):0;
    return share===1?v:Math.max(-1,v*share);
  }};
}
function importGLB(data,companions={}){
  const file=openGLTF(data,companions),{doc}=file,motion=doc.extras?.clayMotion;
  const target={points:growing(Float64Array,3072),faces:growing(Uint32Array,3072),colors:growing(Uint8Array,4096),owners:growing(Uint32Array,1024),lo:[Infinity,Infinity,Infinity],hi:[-Infinity,-Infinity,-Infinity],
    remap:new Map(),textures:[],finishes:[],skipped:0,flat:0};
  if([1,2].includes(motion?.version)&&file.binary)return importClayMotion(file,motion,target);
  requireGLB(!motion,'animation no longer matches ClayMaker controls. Open the original project.');
  const {list,placed}=glbNodes(doc),names=[],notes=[];
  for(const {node,m,name} of list){
    const mesh=doc.meshes?.[node.mesh];
    requireGLB(isId(node.mesh)&&Array.isArray(mesh?.primitives)&&mesh.primitives.length,'invalid mesh reference.');
    const skin=node.skin===undefined?null:restSkin(file,node.skin,placed);
    const place=skin?GLTF_IDENTITY:m,det=place[0]*(place[5]*place[10]-place[6]*place[9])-place[4]*(place[1]*place[10]-place[2]*place[9])+place[8]*(place[1]*place[6]-place[2]*place[5]);
    requireGLB(Number.isFinite(det)&&det!==0,'collapsed node transform.');
    for(const prim of mesh.primitives)appendGLBPrimitive(file,prim,place,det,target,{skin,owner:names.length});
    names.push(String(name||'').replace(/[\x00-\x1f]/g,' ').slice(0,48));
  }
  requireGLB(names.length,'no meshes in the default scene.');
  requireGLB(target.faces.length,'no triangle meshes in the default scene.');
  const model=importedMesh(target.points.data.subarray(0,target.points.length),target.faces.done(),target.lo,target.hi);
  if(target.colors.length)model.paint.set(target.colors.data.subarray(0,target.colors.length));
  model.instances=names.length;model.owners=target.owners.done();
  nameOwners(model,names);
  if(target.finishes.some(([,f])=>f!=='Matte')){
    // Runs were noted in point order. A part takes the finish of its first point.
    const {groups}=meshIslands(model);let run=0;
    model.levels[0].finishes=groups.map(g=>{while(run+1<target.finishes.length&&target.finishes[run+1][0]<=g[0])run++;return target.finishes[run][1]});
    if(model.levels[0].finishes.every(f=>f==='Matte'))delete model.levels[0].finishes;
  }
  if(target.textures.length)model.textures=target.textures;
  if(doc.animations?.length||doc.skins?.length||doc.meshes.some(m=>m.primitives?.some(p=>p.targets?.length)))notes.push('Bones, shape keys and animation from other programs are not editable here. The rest pose was imported.');
  if(target.skipped)notes.push(`${target.skipped} line or point ${target.skipped===1?'set was':'sets were'} skipped.`);
  if(target.flat)model.skippedFaces=target.flat;
  model.notes=notes;model.own=doc.asset.generator==='ClayMaker';
  return model;
}
// Rebuild the whole clip from the stored controls and the file's own geometry.
// Any difference means someone edited the file, so refuse to guess.
function importClayMotion(file,motion,target){
  const {doc,buffers,bytes}=file,[primitive,...runs]=doc.meshes?.[0]?.primitives??[],layers=motion.layers??(motion.layer?[motion.layer]:null);
  appendGLBPrimitive(file,primitive,glbTransform({}),1,target,{keepOrder:true});
  // Each finish is a further run of triangles over the same points.
  for(const run of runs){
    requireGLB(run?.attributes?.POSITION===primitive.attributes.POSITION,'invalid material run.');
    const ids=gltfAccessor(file,run.indices,'indices',['SCALAR'],[5125]);
    requireGLB(target.faces.length+ids.count<=MAX_INDICES,'combined triangles exceed mesh limits.');
    for(let i=0;i<ids.count;i++){const v=ids.read(i);requireGLB(v<target.points.length/3,'invalid triangle indices.');target.faces.push(v)}
  }
  const local=motion.local===true;
  requireGLB(!local||motion.source,'missing animation placement.');
  const {points,faces,colors,lo,hi}=target,count=points.length/3;
  const model=readProject({version:1,p:points.done(),faces:faces.done(),colors:colors.length?colors.done():undefined,mask:new Float32Array(count),source:motion.source},local);
  if(layers)model.levels[0].layers=validateLayers(layers,count);
  attachMetadata(model,{partNames:motion.partNames,finishes:motion.finishes,look:motion.look,view:motion.view});
  const rig=validateRig(motion.rig,count),layout=glbLayout(model,lo,hi,groupFinishes(model)?.runs);
  const expected=new Uint8Array(riggedClip(layout,buffers[0].slice(0,layout.buffers[0].byteLength).buffer,model,rig,local,motion.version));
  requireGLB(expected.length===bytes.length&&expected.every((v,i)=>v===bytes[i]),'animation no longer matches ClayMaker controls. Open the original project.');
  model.levels[0].rig=rig;model.instances=1;model.notes=[];return model;
}
// Every connected piece takes the name of the object its points came from.
function nameOwners(model,names){
  if(names.some(Boolean))model.levels[0].partNames=meshIslands(model).groups.map(g=>names[model.owners[g[0]]]);
}
// Where each bone puts its points at rest: its own place times the bind offset.
function restSkin(file,id,placed){
  const skin=file.doc.skins?.[id];
  requireGLB(isId(id)&&Array.isArray(skin?.joints)&&skin.joints.length,'invalid skin.');
  const bind=skin.inverseBindMatrices===undefined?null:gltfAccessor(file,skin.inverseBindMatrices,'bind',['MAT4'],[5126]);
  requireGLB(!bind||bind.count>=skin.joints.length,'incomplete skin.');
  return skin.joints.map((node,j)=>{
    const m=placed.get(node);requireGLB(m,'a skin uses a bone outside the scene.');
    return bind?glbProduct(m,Array.from({length:16},(_,k)=>bind.read(j,k))):m;
  });
}
// Each primitive has its own point numbering. Keep seams as they are and list
// only the points its triangles use, unless exact order must be kept.
// What a material does to light, in ClayMaker's words. Values that a file
// leaves out mean "metal" in glTF, which is rarely what its author saw.
function gltfFinish(material){
  if(PART_FINISHES.includes(material?.name))return material.name;
  const {metallicFactor:metal=0,roughnessFactor:rough=1,baseColorFactor:base,metallicRoughnessTexture:map}=material?.pbrMetallicRoughness??{},more=material?.extensions??{};
  if(more.KHR_materials_unlit)return 'Glow';
  if(material?.alphaMode==='BLEND'&&(base?.[3]??1)<.9||more.KHR_materials_transmission?.transmissionFactor>.3)return 'Glass';
  if(!map&&metal>.6&&rough<.75)return 'Metal';
  return more.KHR_materials_clearcoat?.clearcoatFactor>.3||!map&&rough<.2?'Lacquer':'Matte';
}
function appendGLBPrimitive(file,prim,m,det,target,{keepOrder=false,skin=null,owner=0}={}){
  const {points,faces,lo,hi,colors,owners,remap}=target,mode=prim?.mode??4,{doc}=file;
  requireGLB(prim?.attributes&&isId(mode)&&mode<7,'invalid primitive.');
  if(mode<4){target.skipped++;return}
  requireGLB(!prim.extensions?.KHR_draco_mesh_compression||prim.attributes.POSITION===undefined||doc.accessors?.[prim.attributes.POSITION]?.bufferView!==undefined,'the file uses Draco compression. Export it again without compression.');
  const first=points.length/3,open=(name,...rest)=>prim.attributes[name]===undefined?null:gltfAccessor(file,prim.attributes[name],...rest);
  requireGLB(prim.attributes.POSITION!==undefined,'primitive without positions.');
  const xyz=open('POSITION','position',['VEC3'],[5126,5120,5121,5122,5123]);
  const rgb=open('COLOR_0','color',['VEC3','VEC4'],[5126,5121,5123]);
  const indices=prim.indices===undefined?null:gltfAccessor(file,prim.indices,'indices',['SCALAR'],[5121,5123,5125]);
  const count=indices?.count??xyz.count,corner=i=>indices?indices.read(i):i;
  requireGLB((mode!==4||count%3===0)&&count>=3&&(!rgb||rgb.count===xyz.count),'inconsistent vertex, color or triangle counts.');
  const used=[],start=faces.length;
  function triangle(a,b,c){
    requireGLB(a<xyz.count&&b<xyz.count&&c<xyz.count,'invalid triangle indices.');
    // Strips and scanned meshes contain collapsed triangles on purpose.
    if(a===b||b===c||a===c){requireGLB(!keepOrder,'invalid triangle indices.');if(mode===4)target.flat++;return}
    requireGLB(faces.length+3<=MAX_INDICES,'combined triangles exceed mesh limits.');
    if(det<0)faces.add(a,c,b);else faces.add(a,b,c);
  }
  if(mode===4)for(let i=0;i<count;i+=3)triangle(corner(i),corner(i+1),corner(i+2));
  else if(mode===5)for(let i=2;i<count;i++){const a=corner(i-2),b=corner(i-1),c=corner(i);if(i%2)triangle(b,a,c);else triangle(a,b,c)}
  else for(let i=2;i<count;i++)triangle(corner(0),corner(i-1),corner(i));
  let size=xyz.count,sparse=false;
  if(!keepOrder){
    // Full models use every point, so test cheaply with one flag per point.
    const seen=new Uint8Array(xyz.count),list=faces.data;let kinds=0;
    for(let j=start;j<faces.length;j++)if(!seen[list[j]]){seen[list[j]]=1;kinds++}
    if(kinds<xyz.count){
      sparse=true;size=kinds;remap.clear();
      for(let j=start;j<faces.length;j++){let id=remap.get(list[j]);if(id===undefined){id=used.push(list[j])-1;remap.set(used[id],id)}list[j]=id}
    }
  }
  requireGLB(first+size<=MAX_POINTS,'combined vertices exceed mesh limits.');
  for(let j=start,list=faces.data;j<faces.length;j++)list[j]+=first;
  const material=doc.materials?.[prim.material],pbr=material?.pbrMetallicRoughness;
  target.finishes.push([first,gltfFinish(material)]);
  const factor=pbr?.baseColorFactor??[1,1,1,1];
  const slot=pbr?.baseColorTexture,joints=skin&&open('JOINTS_0','joint',['VEC4'],[5121,5123]),shares=skin&&open('WEIGHTS_0','weight',['VEC4'],[5126,5121,5123]);
  requireGLB(!skin||joints&&shares,'a skinned mesh has no bone weights.');
  const own=keepOrder?null:!rgb&&!slot&&Array.isArray(pbr?.baseColorFactor)?factor.slice(0,3).map(c=>toSRGB(Math.max(0,Math.min(1,c)))):null;
  if((rgb||own)&&colors.length<4*first){const gap=new Uint8Array(4*first-colors.length);colors.append(gap)}
  for(let row=0;row<size;row++){
    const i=sparse?used[row]:row;
    let x=xyz.read(i),y=xyz.read(i,1),z=xyz.read(i,2);
    if(skin){
      let a=0,b=0,c=0,total=0;
      for(let k=0;k<4;k++){
        const w=shares.read(i,k);if(!w)continue;
        const s=skin[joints.read(i,k)];requireGLB(s,'invalid bone index.');
        a+=w*(s[0]*x+s[4]*y+s[8]*z+s[12]);b+=w*(s[1]*x+s[5]*y+s[9]*z+s[13]);c+=w*(s[2]*x+s[6]*y+s[10]*z+s[14]);total+=w;
      }
      if(total){x=a/total;y=b/total;z=c/total}
    }
    const u=m[0]*x+m[4]*y+m[8]*z+m[12],v=m[1]*x+m[5]*y+m[9]*z+m[13],w=m[2]*x+m[6]*y+m[10]*z+m[14];
    requireGLB(Math.abs(u)<=1e12&&Math.abs(v)<=1e12&&Math.abs(w)<=1e12,'invalid vertex.');
    if(u<lo[0])lo[0]=u;if(u>hi[0])hi[0]=u;if(v<lo[1])lo[1]=v;if(v>hi[1])hi[1]=v;if(w<lo[2])lo[2]=w;if(w>hi[2])hi[2]=w;
    points.add(u,v,w);owners.push(owner);
    if(rgb){
      const tint=k=>{const c=rgb.read(i,k);requireGLB(c>=0&&c<=1,'invalid vertex color.');return toSRGB(keepOrder?c:Math.max(0,Math.min(1,c*factor[k])))};
      colors.add(tint(0),tint(1),tint(2));colors.push(255);
    }else if(own){colors.add(own[0],own[1],own[2]);colors.push(255)}
    else if(colors.length){colors.add(0,0,0);colors.push(0)}
  }
  if(slot&&!keepOrder){
    // Remember where each point sits on the picture. bakeTextures reads it.
    const spot=slot.extensions?.KHR_texture_transform??{},uv=open('TEXCOORD_'+(spot.texCoord??slot.texCoord??0),'texture',['VEC2'],[5126,5121,5123]);
    const texture=doc.textures?.[slot.index],image=doc.images?.[texture?.source??texture?.extensions?.EXT_texture_webp?.source],bytes=image&&gltfImage(file,image);
    if(uv&&bytes){
      const [ox,oy]=spot.offset??[0,0],[sx,sy]=spot.scale??[1,1],turn=spot.rotation??0,c=Math.cos(turn),s=Math.sin(turn),st=new Float32Array(2*size);
      for(let row=0;row<size;row++){const i=sparse?used[row]:row,u=uv.read(i)*sx,v=uv.read(i,1)*sy;st[2*row]=c*u+s*v+ox;st[2*row+1]=c*v-s*u+oy}
      const wrap=doc.samplers?.[texture.sampler]??{};
      target.textures.push({bytes,type:image.mimeType||'',uv:st,first,factor:factor.slice(0,3),clamp:[wrap.wrapS===33071,wrap.wrapT===33071]});
    }
  }
}
function gltfImage({doc,buffers,companions},image){
  if(image.bufferView!==undefined){
    const v=doc.bufferViews?.[image.bufferView],source=v&&buffers[v.buffer];
    return source&&source.slice(v.byteOffset??0,(v.byteOffset??0)+v.byteLength);
  }
  if(/^data:[^,]*;base64,/i.test(image.uri??''))try{return fromBase64(image.uri.slice(image.uri.indexOf(',')+1),Uint8Array)}catch{return null}
  let name=image.uri??'';try{name=decodeURIComponent(name)}catch{}
  const found=companions[name.split('/').pop()];return found?asBytes(found):null;
}
// Turn color textures into vertex paint, sampling between the four nearest
// pixels. Needs a browser image decoder, so it runs after the import parses.
async function bakeTextures(model){
  const pictures=new Map();let painted=0;
  for(const {bytes,type,uv,first,factor,clamp} of model.textures??[]){
    if(!pictures.has(bytes)){
      let pixels=null;
      try{
        const picture=await createImageBitmap(new Blob([bytes],{type})),limit=Math.min(1,4096/Math.max(picture.width,picture.height));
        const board=document.createElement('canvas');board.width=Math.max(1,Math.round(picture.width*limit));board.height=Math.max(1,Math.round(picture.height*limit));
        const pen=board.getContext('2d',{willReadFrequently:true});pen.drawImage(picture,0,0,board.width,board.height);pixels=pen.getImageData(0,0,board.width,board.height);picture.close();
      }catch{}
      pictures.set(bytes,pixels);
    }
    const pixels=pictures.get(bytes);if(!pixels)continue;
    const {width,height,data}=pixels,tint=factor.some(f=>f<1),linear=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4};
    const cell=(i,n,edge)=>edge?Math.max(0,Math.min(n-1,i)):((i%n)+n)%n;
    for(let v=0;v<uv.length/2;v++){
      const x=uv[2*v]*width-.5,y=uv[2*v+1]*height-.5,i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,at=4*(first+v);
      if(!Number.isFinite(x+y))continue;
      for(let k=0;k<3;k++){
        let sum=0;
        for(const [di,dj,share] of [[0,0,(1-a)*(1-b)],[1,0,a*(1-b)],[0,1,(1-a)*b],[1,1,a*b]])sum+=share*data[4*(cell(j+dj,height,clamp[1])*width+cell(i+di,width,clamp[0]))+k];
        model.paint[at+k]=tint?toSRGB(Math.min(1,linear(sum)*factor[k])):Math.round(sum);
      }
      model.paint[at+3]=255;
    }
    painted++;
  }
  if(model.textures){
    const total=model.textures.length;
    (model.notes??=[]).push(painted===total?'Color textures became vertex paint. Its sharpness follows the number of points.':`${total-painted} of ${total} color textures could not be read.`);
  }
  delete model.textures;return model;
}
