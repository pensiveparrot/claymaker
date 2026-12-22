'use strict';
// Independently expand triangle corners in source space, including GLB parents.
async function corners(ext,bytes){
  let root;
  if(ext==='glb')root=(await new Promise((resolve,reject)=>new THREE.GLTFLoader().parse(bytes,'',resolve,reject))).scene;
  else if(ext==='obj')root=new THREE.OBJLoader().parse(bytes);
  else root=new THREE.Mesh(ext==='ply'?new THREE.PLYLoader().parse(bytes):new THREE.STLLoader().parse(bytes));
  root.updateMatrixWorld(true);
  const values=[],v=new THREE.Vector3();
  root.traverse(node=>{
    if(!node.isMesh)return;
    const {index,attributes:{position}}=node.geometry;
    for(let i=0;i<(index||position).count;i++){
      v.fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(node.matrixWorld);
      values.push(v.x,v.y,v.z);
    }
  });
  return values;
}
function compare(expected,actual){
  if(!expected.length||actual.length!==expected.length)throw Error(`corner count ${actual.length} vs ${expected.length}`);
  let error=0,scale=1;
  for(let i=0;i<actual.length;i++){
    error=Math.max(error,Math.abs(actual[i]-expected[i]));scale=Math.max(scale,Math.abs(expected[i]));
  }
  if(!(error<=scale*1e-6))throw Error(`maximum error ${error} at scale ${scale}`);
  return error.toPrecision(5);
}
async function exchange(model,reference){
  const project=encode(model),restored=decode(project);
  if(encode(restored)!==project)throw Error('project changed after reopening');
  const errors=[];
  for(const [format,data] of [['obj',project],['glb',binaryGLB(restored,[.5,.5,.5])],['ply',binaryPLY(restored,[.5,.5,.5])],['stl',binarySTL(restored)]]){
    errors.push(compare(reference,await corners(format,data)));
  }
  return errors.join(' / ');
}
async function runModels(){
  const files=await (await fetch('files.json')).json(),lines=[];
  let passed=0,rejected=0;
  for(const name of files){
    try{
      const bytes=await (await fetch(name)).arrayBuffer(),ext=name.split('.').pop().toLowerCase();
      const input=ext==='obj'?new TextDecoder().decode(bytes):bytes;
      if(name==='CesiumMilkTruck.glb'){
        try{importGLB(bytes)}catch(e){
          if(!e.message.includes('static glTF'))throw e;
          lines.push(`${name}: expected rejection: ${e.message}`);rejected++;continue;
        }
        throw Error('animation silently discarded');
      }
      const model=({obj:importOBJ,ply:importPLY,stl:importSTL,glb:importGLB})[ext](input);
      if(ext==='glb'&&new Set(model.faces).size!==model.weights.length)throw Error(`${model.weights.length-new Set(model.faces).size} unreferenced GLB vertices`);
      let reference=await corners(ext,input);
      if(name==='Spider_binary.stl'){
        // Independent check on the expanded Three.js stream, before welding.
        const valid=[];
        for(let i=0;i<reference.length;i+=9){
          const triangle=reference.slice(i,i+9);
          const unique=new Set([0,3,6].map(j=>triangle.slice(j,j+3).join(',')));
          if(unique.size===3)valid.push(...triangle);
        }
        if((reference.length-valid.length)/9!==56||model.skippedFaces!==56)throw Error('unexpected STL cleanup');
        lines.push('Spider_binary.stl: 56 of 1368 triangles have repeated corners; compare remaining triangles only.');
        reference=valid;
      }
      const errors=await exchange(model,reference);
      lines.push(`${name}: ${bytes.byteLength} bytes; ${model.weights.length} vertices; ${model.faces.length/3} triangles; max errors project/GLB/PLY/STL: ${errors}`);
      passed++;
    }catch(e){lines.push(`${name}: FAIL ${e.message}`)}
  }
  const duel=dragonDuel(),reference=new Float32Array(3*duel.faces.length);
  duel.faces.forEach((v,i)=>{for(let k=0;k<3;k++)reference[3*i+k]=duel.p[3*v+k]});
  lines.push(`Additional generated Dragon Duel: ${duel.faces.length/3} triangles; max errors project/GLB/PLY/STL: ${await exchange(duel,reference)}`);
  lines.push(`${passed} models; ${4*passed} geometry comparisons; ${rejected} expected rejection. ${passed===files.length-1&&rejected===1?'PASS':'FAIL'}`);
  return lines.join('\n');
}
runModels().catch(e=>'FAIL '+e.stack).then(body=>fetch('/report',{method:'POST',body}));
