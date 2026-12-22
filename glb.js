'use strict';
// Single-scene glTF 2.0 binary. All views use four-byte components, so only
// the JSON chunk needs padding. Use the active cage, like plain OBJ export.
function binaryGLB(mesh,baseColor){
  const {p,faces,levels,paint}=mesh,count=p.length/3;
  const coord=sourceCoordinates(p,levels),normal=new Float32Array(p.length);
  normals(mesh,normal);
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  const attributes=['POSITION','NORMAL','COLOR_0'];
  const size=p.length*4,indexBytes=faces.length*4,total=3*size+indexBytes;
  const bufferViews=attributes.map((_,i)=>({buffer:0,byteOffset:i*size,byteLength:size,target:34962}));
  bufferViews.push({buffer:0,byteOffset:3*size,byteLength:indexBytes,target:34963});
  const accessors=attributes.map((_,i)=>({bufferView:i,componentType:5126,type:'VEC3',count}));
  accessors[0].min=min;accessors[0].max=max;
  accessors.push({bufferView:3,componentType:5125,type:'SCALAR',count:faces.length});
  const bin=new DataView(new ArrayBuffer(total));
  for(let v=0;v<count;v++){
    const missing=255-paint[4*v+3],i=3*v;
    const hasNormal=normal[i]||normal[i+1]||normal[i+2];
    for(let k=0;k<3;k++){
      const offset=4*(i+k),x=Math.fround(coord(i+k));
      if(!Number.isFinite(x))throw Error('Source coordinates exceed GLB precision.');
      min[k]=Math.min(min[k],x);max[k]=Math.max(max[k],x);
      bin.setFloat32(offset,x,true);
      bin.setFloat32(size+offset,hasNormal?normal[i+k]:Number(k===1),true);
      // glTF vertex colors are linear. Flatten paint over clay without lighting.
      const c=(paint[4*v+k]+baseColor[k]*missing)/255;
      const linear=c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
      bin.setFloat32(2*size+offset,linear,true);
    }
  }
  for(let i=0;i<faces.length;i++)bin.setUint32(3*size+4*i,faces[i],true);
  const json=new TextEncoder().encode(JSON.stringify({
    asset:{version:'2.0',generator:'ClayMaker'},scene:0,scenes:[{nodes:[0]}],nodes:[{mesh:0}],
    meshes:[{primitives:[{attributes:{POSITION:0,NORMAL:1,COLOR_0:2},indices:3,material:0}]}],
    materials:[{pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:.8}}],
    buffers:[{byteLength:total}],bufferViews,accessors
  }));
  const padded=Math.ceil(json.length/4)*4,end=20+padded;
  const out=new Uint8Array(end+8+total),header=new DataView(out.buffer);
  [0x46546c67,2,out.length,padded,0x4e4f534a].forEach((value,i)=>header.setUint32(i*4,value,true));
  out.set(json,20);out.fill(32,20+json.length,end);
  header.setUint32(end,total,true);header.setUint32(end+4,0x004e4942,true);
  out.set(new Uint8Array(bin.buffer),end+8);
  return out.buffer;
}
