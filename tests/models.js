'use strict';
// Independently expand triangle corners in source space, including GLB parents.
let assimp,assimpError=0;
function offCorners(text){
  const files=new assimp.FileList();files.AddFile('model.off',new TextEncoder().encode(text));
  const result=assimp.ConvertFileList(files,'assjson');
  try{
    if(!result.IsSuccess())throw Error('Assimp rejected OFF');
    // Independent token-level reference for triangles and convex quads.
    // Compare Assimp's expanded stream before using full precision numbers.
    const [magic,...fields]=text.trim().split(/\s+/),values=fields.map(Number);
    const [points,count]=values,start=3+points*3;
    if(magic!=='OFF'||!Number.isInteger(count)||count<1||start+4*count>values.length)throw Error('Unexpected OFF layout');
    const scene=JSON.parse(new TextDecoder().decode(result.GetFile(0).GetContent()));
    const triangles=count+(values.length-start-4*count);
    const corners=new Float64Array(triangles*9);let cursor=0,row=start,second=false,extent=0;
    for(let i=3;i<start;i++)extent=Math.max(extent,Math.abs(values[i]));
    for(const {vertices,faces} of scene.meshes)for(const face of faces){
      const size=values[row];
      if((size!==3&&size!==4)||(face.length!==3&&face.length!==size))throw Error('Unexpected OFF polygon');
      const order=face.length===4?[0,1,2,0,2,3]:[0,1,2];
      for(const j of order)for(let k=0;k<3;k++){
        const corner=second&&j?j+1:j;
        const x=values[3+3*values[row+1+corner]+k],actual=vertices[3*face[j]+k];
        // Half a unit in the sixth significant digit, plus float conversion.
        // Next to nothing, Assimp's JSON keeps fewer digits still.
        const limit=Math.max(.5*10**(Math.floor(Math.log10(Math.abs(x)))-5)+Math.abs(x)*2e-7,1e-9*extent);
        const error=Math.abs(x-actual);
        if(!(error<=limit))throw Error(`Assimp OFF corner ${cursor}: ${actual} vs ${x}`);
        assimpError=Math.max(assimpError,error);corners[cursor++]=x;
      }
      second=size===4&&face.length===3&&!second;
      if(!second)row+=size+1;
    }
    if(cursor!==corners.length||row!==values.length)throw Error('Assimp OFF corner count');
    return corners;
  }finally{result.delete();files.delete()}
}
async function corners(ext,bytes){
  if(ext==='off')return offCorners(bytes);
  let root;
  if(ext==='glb'){
    const asset=await new Promise((resolve,reject)=>new THREE.GLTFLoader().parse(bytes,'',resolve,reject));
    root=asset.scene;
    const {parser}=asset;
    // r128 can attach siblings in texture completion order. Traverse the
    // same loaded objects in declared order, never sorting triangle data.
    const pending=[[root,parser.json.scenes[parser.json.scene??0].nodes]];
    while(pending.length){
      const [parent,ids]=pending.pop();
      const children=await Promise.all(ids.map(id=>parser.getDependency('node',id)));
      const declared=new Set(children);let index=0;
      for(let i=0;i<parent.children.length;i++){
        if(declared.has(parent.children[i]))parent.children[i]=children[index++];
      }
      if(index!==children.length)throw Error('Three.js child count differs from declared scene');
      ids.forEach((id,i)=>{
        const next=parser.json.nodes[id].children;
        if(next?.length)pending.push([children[i],next]);
      });
    }
  }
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
// Three r128 splits quads across 1–3. Verify its full ordered stream
// against these raw ASCII records before comparing ClayMaker's 0–2 split.
function plyQuadReference(bytes,loaded){
  const text=new TextDecoder().decode(bytes),header=text.split('end_header')[0];
  const n=Number(header.match(/element vertex (\d+)/)[1]);
  const rows=text.slice(header.length+10).trim().split(/\r?\n/).map(line=>line.trim().split(/\s+/).map(Number));
  const result=[];let cursor=0;
  for(const [size,...ids] of rows.slice(n)){
    if(size!==ids.length||![3,4].includes(size))throw Error('Expected ASCII PLY triangles or quads');
    for(const j of size===3?[0,1,2]:[0,1,3,1,2,3])for(let k=0;k<3;k++){
      if(loaded[cursor++]!==Math.fround(rows[ids[j]][k]))throw Error('Three.js PLY source mismatch');
    }
    for(const j of size===3?[0,1,2]:[0,1,2,0,2,3])result.push(...rows[ids[j]].slice(0,3));
  }
  if(cursor!==loaded.length)throw Error('Three.js PLY source count');
  return result;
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
// A GLB with named parts holds one object per part. Without names it holds one
// run of triangles per finish. Both keep the file's own order inside.
function byPart(model,reference){
  const {partNames,finishes}=model.levels[0],named=partNames?.some(Boolean)&&partNames.length<=512;
  if(!named&&!finishes)return reference;
  const {labels}=meshIslands(model),key=i=>{const part=labels[model.faces[3*i]];return named?part:PART_FINISHES.indexOf(finishes[part])};
  const order=Array.from({length:model.faces.length/3},(_,i)=>i).sort((a,b)=>key(a)-key(b)||a-b),result=new Float64Array(reference.length);
  order.forEach((from,to)=>{for(let k=0;k<9;k++)result[9*to+k]=reference[9*from+k]});
  return result;
}
// Three.js cuts every quad from its first corner, which folds a concave one.
// Where ClayMaker cuts the other way, both pairs of triangles must have the
// same four corners, and ClayMaker's pair must be the flatter one.
function innerDiagonals(reference,actual){
  const result=reference.slice(),scale=reference.reduce((a,x)=>Math.max(a,Math.abs(x)),1);let folded=0;
  if(reference.length!==actual.length)throw Error('quad corner count');
  const near=(a,i,b,j)=>Math.hypot(a[3*i]-b[3*j],a[3*i+1]-b[3*j+1],a[3*i+2]-b[3*j+2])<=1e-6*scale;
  const facing=(list,i)=>{const [a,b,c]=[0,3,6].map(k=>new THREE.Vector3().fromArray(list,9*i+k));return b.sub(a).cross(c.sub(a)).normalize()};
  const flatness=(list,i)=>facing(list,i).dot(facing(list,i+1));
  for(let i=0;i<reference.length/9;i++){
    if([0,1,2].every(k=>near(reference,3*i+k,actual,3*i+k)))continue;
    const six=[0,1,2,3,4,5].map(k=>3*i+k),covers=(a,b)=>six.every(p=>six.some(q=>near(a,p,b,q)));
    if(!covers(reference,actual)||!covers(actual,reference))throw Error('triangles changed at '+i);
    if(!(flatness(actual,i)>flatness(reference,i)))throw Error('needless diagonal at '+i);
    for(let k=9*i;k<9*i+18;k++)result[k]=actual[k];
    folded++;i++;
  }
  return [result,folded];
}
async function exchange(model,reference){
  const project=encode(model),restored=decode(project);
  if(encode(restored)!==project)throw Error('project changed after reopening');
  const errors=[];
  for(const [format,data] of [['obj',project],['glb',binaryGLB(restored,[.5,.5,.5])],['ply',binaryPLY(restored,[.5,.5,.5])],['stl',binarySTL(restored)],['off',off(restored)]]){
    try{errors.push(compare(format==='glb'?byPart(model,reference):reference,await corners(format,data)))}catch(e){e.message=`${format}: ${e.message}`;throw e}
  }
  return errors.join(' / ');
}
async function runModels(){
  assimp=await assimpjs({wasmBinary});
  if(location.search==='?rigs')return JSON.stringify({lines:await rigLines()});
  if(location.search==='?fbx')return JSON.stringify(await fbxLines());
  // Each page takes every other model, so the pages finish together.
  const [part,parts]=location.search.slice(1).split('/').map(Number);
  const files=await (await fetch('files.json')).json(),lines=[];
  let passed=0,rejected=0,points=0,rootError=0;
  for(let index=part;index<files.length;index+=parts){
    const path=files[index],name=path.split('/').at(-1),note=line=>lines.push([index,line]);
    try{
      const bytes=await (await fetch(path)).arrayBuffer(),ext=name.split('.').pop().toLowerCase();
      const input=ext==='obj'||ext==='off'?new TextDecoder().decode(bytes):bytes;
      if(name==='box_longline.obj'){
        try{importOBJ(input)}catch(e){
          if(!e.message.includes('polygon on line 24 first'))throw e;
          note(`${name}: expected rejection: ${e.message}`);rejected++;continue;
        }
        throw Error('accepted repeatedly wound polygon');
      }
      if(path==='18422ef5d82f/suzanne.glb'){
        try{importGLB(bytes)}catch(e){
          if(!e.message.includes('uses Draco compression'))throw e;
          note(`${name}: expected rejection: ${e.message}`);rejected++;continue;
        }
        throw Error('accepted a Draco-compressed scene');
      }
      const model=({obj:importOBJ,off:importOFF,ply:importPLY,stl:importSTL,glb:importGLB})[ext](input);
      if(ext==='glb'&&new Set(model.faces).size!==model.weights.length)throw Error(`${model.weights.length-new Set(model.faces).size} unreferenced GLB vertices`);
      let reference=await corners(ext,input);
      // Only use the raw ASCII cross-check on its pinned fixtures. PCL's
      // binary cube.ply shares a filename with Assimp's ASCII quad cube.
      if(['d180897405e3/cube.ply','f16bdf736cb9/cube_uv.ply','c7911cc2f592/Wuson.ply'].includes(path))reference=plyQuadReference(input,reference);
      if(['adf32443e7ec/suzanne.obj','37b72a06f93b/cow.obj'].includes(path)){
        const [cut,folded]=innerDiagonals(reference,await corners('obj',encode(model)));
        if(!folded)throw Error('expected bent quads');
        note(`${path}: ${folded} quads cut along the diagonal that keeps them flatter; Three.js always uses the first.`);reference=cut;
      }
      const cleanup={'267fdc458d85/Spider_binary.stl':[1368,56],'fec8baaeffb3/wrist1.stl':[3672,184],'08a578aa50bb/forearm.stl':[4934,132]}[path];
      if(cleanup){
        // Independent check on the expanded Three.js stream, before welding.
        const valid=[];
        for(let i=0;i<reference.length;i+=9){
          const triangle=reference.slice(i,i+9);
          const unique=new Set([0,3,6].map(j=>triangle.slice(j,j+3).join(',')));
          if(unique.size===3)valid.push(...triangle);
        }
        const [total,skipped]=cleanup;
        if(reference.length!==total*9||(reference.length-valid.length)/9!==skipped||model.skippedFaces!==skipped)throw Error('unexpected STL cleanup');
        note(`${path}: ${skipped} of ${total} triangles have repeated corners; compare remaining triangles only.`);
        reference=valid;
      }
      const errors=await exchange(model,reference);
      // Exercise source-space inverse binds and an off-center keyed pivot on
      // every accepted download. This is new motion, not the source's rig.
      const axis=index%3,pivot=[.25,-.125,.375];
      const root={joints:[['Probe',-1,pivot[0],pivot[1],0,[[30,20],[90,-20]]]],runs:[[model.mask.length,0]],hinges:[[axis,pivot[2]]]};
      const data=animatedGLB(model,[.5,.5,.5],root),returned=importGLB(data);
      if(JSON.stringify(returned.levels[0].rig)!==JSON.stringify(root)||returned.mask.length!==model.mask.length)throw Error('root rig changed');
      const gltf=await new Promise((ok,fail)=>new THREE.GLTFLoader().parse(data,'',ok,fail));
      const skin=gltf.scene.getObjectByProperty('isSkinnedMesh',true),player=new THREE.AnimationMixer(gltf.scene);
      player.clipAction(gltf.animations[0]).play();player.setTime(1);gltf.scene.updateMatrixWorld(true);
      const source=model.levels[0].source,point=new THREE.Vector3(),a=Math.PI/9;
      const center=new THREE.Vector3(...pivot),direction=new THREE.Vector3().setComponent(axis,1),expected=new THREE.Vector3();
      let error=0;
      for(let v=0;v<model.mask.length;v++){
        expected.fromArray(model.p,3*v).sub(center).applyAxisAngle(direction,a).add(center);
        skin.boneTransform(v,point);
        for(let k=0;k<3;k++)error=Math.max(error,Math.abs((point.getComponent(k)-source.center[k])/source.scale-expected.getComponent(k)));
      }
      if(!(error<1e-5))throw Error('keyed root mismatch '+error);
      rootError=Math.max(rootError,error);points+=model.mask.length;
      note(`${path}: ${'XYZ'[axis]} hinge; ${bytes.byteLength} bytes; ${model.weights.length} vertices; ${model.faces.length/3} triangles; max errors project/GLB/PLY/STL/OFF: ${errors}`);
      passed++;
    }catch(e){note(`${path}: FAIL ${e.message}`)}
  }
  return JSON.stringify({lines,passed,rejected,points,rootError,offError:assimpError});
}
// FBX samples that other programs wrote. Most come with an OBJ of the same
// scene, saved by that program: every point must lie on one of the other file,
// both ways, and the surfaces must be equally large. The rest are compared
// with Three.js. Units are the only freedom: one factor for the whole file.
async function fbxLines(){
  const load=async path=>new Uint8Array(await (await fetch(path)).arrayBuffer()),lines=[],samples=await (await fetch('fbx.json')).json();
  const spread=({p,levels,faces})=>{const {scale,center}=levels[0].source,ids=[...new Set(faces)],out=new Float64Array(3*ids.length);ids.forEach((v,i)=>{for(let k=0;k<3;k++)out[3*i+k]=p[3*v+k]*scale+center[k]});return out};
  const area=({p,levels,faces})=>{let sum=0;for(let i=0;i<faces.length;i+=3){const [a,b,c]=[0,1,2].map(k=>new THREE.Vector3().fromArray(p,3*faces[i+k]));sum+=b.sub(a).cross(c.sub(a)).length()/2}return sum*levels[0].source.scale**2};
  const box=points=>{const lo=[1/0,1/0,1/0],hi=[-1/0,-1/0,-1/0];for(let i=0;i<points.length;i++){lo[i%3]=Math.min(lo[i%3],points[i]);hi[i%3]=Math.max(hi[i%3],points[i])}return {lo,hi,size:Math.hypot(...hi.map((v,k)=>v-lo[k]))}};
  function farthest(a,b,size){
    const cell=size/40,grid=new Map(),at=(p,i)=>[0,1,2].map(k=>Math.floor(p[i+k]/cell));let worst=0;
    for(let i=0;i<b.length;i+=3){const key=at(b,i).join();if(!grid.has(key))grid.set(key,[]);grid.get(key).push(i)}
    for(let i=0;i<a.length;i+=3){
      const [x,y,z]=at(a,i);let best=Infinity;
      for(let c=0;c<27;c++)for(const j of grid.get([x+c%3-1,y+Math.floor(c/3)%3-1,z+Math.floor(c/9)-1].join())??[])best=Math.min(best,Math.hypot(a[i]-b[j],a[i+1]-b[j+1],a[i+2]-b[j+2]));
      worst=Math.max(worst,best);
    }
    return worst;
  }
  let passed=0;
  for(const [path,reference] of samples){
    try{
      const bytes=await load(path),model=importFBX(bytes),mine=spread(model);let against,error,turned='';
      if(reference){
        const truth=importOBJ(await load(reference)),theirs=spread(truth),{size}=box(theirs),ratio=size/box(mine).size;error=Infinity;
        // 3ds Max keeps Z up in its OBJ files.
        for(const [name,turn] of [['',(x,y,z)=>[x,y,z]],['Z up, ',(x,y,z)=>[x,-z,y]]]){
          const moved=new Float64Array(mine.length);for(let i=0;i<mine.length;i+=3)moved.set(turn(mine[i]*ratio,mine[i+1]*ratio,mine[i+2]*ratio),i);
          const e=Math.max(farthest(moved,theirs,size),farthest(theirs,moved,size))/size;if(e<error){error=e;turned=name}
        }
        // Maya's stored bone shares add up to .999 in a few files. It shrinks the
        // mesh by that much, ClayMaker does not.
        if(!(error<1.1e-3&&Math.abs(area(model)*ratio*ratio/area(truth)-1)<2e-3))throw Error(`${error.toPrecision(3)} away from ${reference}`);
        against=`its own program's OBJ, ${turned}units x ${+ratio.toPrecision(4)}`;
      }else{
        const root=new THREE.FBXLoader().parse(bytes.buffer,''),theirs=[],point=new THREE.Vector3();root.updateMatrixWorld(true);
        root.traverse(o=>{if(!o.isMesh)return;const {position}=o.geometry.attributes;for(let i=0;i<position.count;i++){if(o.isSkinnedMesh)o.boneTransform(i,point);else point.fromBufferAttribute(position,i);point.applyMatrix4(o.matrixWorld);theirs.push(point.x,point.y,point.z)}});
        if(theirs.length!==3*model.faces.length)throw Error(`${model.faces.length/3} triangles, Three.js finds ${theirs.length/9}`);
        // This Three.js leaves scenes with Z up lying on their back.
        const b=box(theirs);error=Infinity;let ratio;
        for(const [name,turn] of [['',(x,y,z)=>[x,y,z]],['Z up, ',(x,y,z)=>[x,-z,y]]]){
          const turned=new Float64Array(mine.length);for(let i=0;i<mine.length;i+=3)turned.set(turn(mine[i],mine[i+1],mine[i+2]),i);
          const a=box(turned),r=b.size/a.size,e=Math.max(...a.lo.map((v,k)=>Math.abs(v*r-b.lo[k])),...a.hi.map((v,k)=>Math.abs(v*r-b.hi[k])))/b.size;if(e<error){error=e;ratio=r;against=`the extent in Three.js, ${name}units x ${+r.toPrecision(4)}`}
        }
        if(!(error<1e-3))throw Error(`${error.toPrecision(3)} away from Three.js`);
      }
      const names=[...new Set(model.levels[0].partNames??[])];
      lines.push(`${path}: ${bytes.length} bytes; ${model.weights.length} points; ${model.faces.length/3} triangles; ${names.length} name${names.length===1?'':'s'}${model.paint.some(Boolean)?', paint':''}${model.textures?', pictures':''}; matches ${against}; largest difference ${error.toPrecision(2)} of the size`);passed++;
    }catch(e){lines.push(`${path}: FAIL ${e.message}`)}
  }
  return {lines,passed,files:samples.length};
}
async function rigLines(){
  const lines=[],figure=inkDancer(),corners3=new Float32Array(3*figure.faces.length);
  figure.faces.forEach((v,i)=>{for(let k=0;k<3;k++)corners3[3*i+k]=figure.p[3*v+k]});
  lines.push(`Additional generated Ink Dancer: ${figure.faces.length/3} triangles; max errors project/GLB/PLY/STL/OFF: ${await exchange(figure,corners3)}`);
  await verifyFigure(figure,'Ink Dancer','ink-dancer.glb',lines);
  await verifyFigure(inkDancer(true),'Glance','glance.glb',lines);
  await verifyFigure(inkDancer(true,false,true),'Atelier','atelier.glb',lines);
  await verifyFigure(inkDancer(true,true),'Kingfisher','kingfisher.glb',lines);
  const bow=atelierBow();
  await verifyFigure(bow,'Bow',null,lines);
  await verifyFigure(atelierTurn(),'Three-axis turn',null,lines);
  await verifyFigure(atelierTurn(true),'Filigree',null,lines);
  await verifyFigure(subdivide(atelierTurn()),'Full Turn',null,lines);
  await verifyFigure(refinePart(refinePart(bow,86),86),'Dense Bow',null,lines);
  await verifyTracks(figure,lines);
  return lines;
}
async function verifyFigure(figure,name,file,lines){
  const actual=new THREE.Vector3();
  const rig=figure.levels[0].rig,clipFile=animatedGLB(figure,[.5,.5,.5],rig);
  if(new Set(rig.hinges?.map(h=>h[0])).size!==3)throw Error('Expected all three rotation axes');
  if(!rig.joints.some(j=>j[5]))throw Error('No keyframed motion exported');
  const reopened=importGLB(clipFile);
  if(JSON.stringify(reopened.levels[0].rig)!==JSON.stringify(rig)||!reopened.p.every((x,i)=>x===figure.p[i]))throw Error('Animated GLB controls or rest positions changed');
  lines.push('Animated GLB reopened with exact joint tree, keyframes, bindings and rest vertices.');
  if(file){
    // The samples in the repository are in the first layout, which still opens.
    const bundled=new Uint8Array(await (await fetch(file)).arrayBuffer()),fresh=new Uint8Array(animatedGLB(figure,[.5,.5,.5],rig,1));
    if(bundled.length!==fresh.length||!fresh.every((value,i)=>value===bundled[i]))throw Error('Bundled GLB differs from current animation export');
    lines.push(`Bundled ${name} matches all ${fresh.length} bytes of the tested export.`);
  }else lines.push(`Generated ${name}: ${clipFile.byteLength} bytes.`);
  const asset=await new Promise((ok,fail)=>new THREE.GLTFLoader().parse(clipFile,'',ok,fail));
  const skinned=asset.scene.getObjectByProperty('isSkinnedMesh',true),clip=asset.animations[0];
  const [smile,blink,leftTip,rightTip]=figure.levels[0].layers||[],reference=figure.p.slice();
  const shift=['Three-axis turn','Full Turn','Filigree'].includes(name)?2:Number(name.endsWith('Bow')),atelier=shift||name==='Atelier';
  if(atelier&&(!leftTip||!rightTip||skinned.morphTargetDictionary['Left flutter']!==2||skinned.morphTargetDictionary['Right flutter']!==3))throw Error('Missing flutter targets');
  if(smile&&(!skinned.morphTargetInfluences||skinned.morphTargetDictionary.Smile!==0||skinned.morphTargetDictionary.Blink!==1))throw Error('Missing facial targets');
  if(!skinned||clip.duration!==4||clip.tracks.length!==rig.joints.length+Number(!!smile))throw Error('Missing rig or clip');
  if(name==='Full Turn'){
    const attrs=skinned.geometry.morphAttributes,base=new Float32Array(figure.p.length);
    normals(figure,base);
    for(let j=0;j<4;j++){
      const end=figure.p.slice(),offset=attrs.position[j].array,n=new Float32Array(base.length);
      for(let i=0;i<end.length;i++)end[i]+=offset[i];
      normals({p:end,faces:figure.faces},n);
      if(!n.every((x,i)=>Math.fround(x-base[i])===attrs.normal[j].array[i]))throw Error('Sparse normal expansion mismatch');
    }
    lines.push('Full Turn: four Three.js normal targets match full ClayMaker normal rebuilds.');
  }
  const mixer=new THREE.AnimationMixer(asset.scene);mixer.clipAction(clip).play();
  let maxPoseError=0,blended=0,painted=0,knee=0,brocade=0,nib=0,shin=0,drops=[0,0];
  if(rig.hinges[4+shift][2]!==.3)throw Error('Expected soft ribbon attachment');
  for(let frame=0;frame<120;frame++){
    mixer.setTime(frame/30);asset.scene.updateMatrixWorld(true);
    // r128 boneTransform reads the base attribute, not shader-applied morphs.
    const weight=smile?Math.min(frame/65,(120-frame)/55):0;
    if(smile){
      const [a,b]=skinned.morphTargetInfluences,geometry=skinned.geometry;
      const repeat=.85*Math.min((frame-55)/4,(64-frame)/5);
      const close=Math.max(0,1-Math.abs(frame-45)/6,repeat);
      if(Math.abs(a-weight)>1e-6||Math.abs(b-close)>1e-6)throw Error('Facial timing mismatch');
      reference.set(figure.p);
      const tracks=[[smile,weight],[blink,close]];
      if(leftTip){
        for(const [layer,peak] of [[leftTip,48],[rightTip,54]]){
          const expected=Math.max(0,1-Math.abs(frame-peak)/24);
          if(Math.abs(skinned.morphTargetInfluences[tracks.length]-expected)>1e-6)throw Error('Flutter timing mismatch');
          tracks.push([layer,expected]);
        }
      }
      for(const [layer,t] of tracks){
        const d=layer.delta;
        for(let i=0;i<d.length;i+=4)for(let k=0;k<3;k++)reference[3*d[i]+k]+=t*d[i+1+k];
      }
      const targets=geometry.morphAttributes.position;
      for(let i=0;i<figure.p.length;i++){
        let value=figure.p[i];
        for(let j=0;j<targets.length;j++)value+=skinned.morphTargetInfluences[j]*targets[j].array[i];
        geometry.attributes.position.array[i]=value;
      }
    }
    // Independent reference: compute each hinge once per frame, not per vertex.
    const rotations=rig.joints.map(([,,,,amp,keys])=>{
      let degrees=Math.sin(Math.PI*frame/60)*amp;
      if(keys){
        const [first,start]=keys.filter(k=>k[0]<=frame).at(-1)||[0,0];
        const [last,end]=keys.find(k=>k[0]>frame)||[120,0];
        const t=(frame-first)/(last-first);
        degrees=start+(end-start)*(3*t*t-2*t*t*t);
      }
      const a=degrees*Math.PI/180;return [Math.cos(a),Math.sin(a)];
    });
    let v=0;
    for(const [end,id] of rig.runs)for(;v<end;v++){
      skinned.boneTransform(v,actual);
      let x=reference[3*v],y=reference[3*v+1],z=reference[3*v+2];
      for(let i=id;i>=0;i=rig.joints[i][1]){
        const [,,px,py]=rig.joints[i],[axis,pz]=rig.hinges[i],[c,s]=rotations[i];
        const ox=x,oy=y,oz=z;
        if(axis===0)[y,z]=[py+c*(y-py)-s*(z-pz),pz+s*(y-py)+c*(z-pz)];
        else if(axis===1)[z,x]=[pz+c*(z-pz)-s*(x-px),px+s*(z-pz)+c*(x-px)];
        else [x,y]=[px+c*(x-px)-s*(y-py),py+s*(x-px)+c*(y-py)];
        if(i===id&&rig.hinges[i][2]){
          const radius=rig.hinges[i][2];
          let w;
          if(radius==='mask')w=(255-rig.parentWeights[v])/255;
          else{
            // glTF skin weights are fixed at binding. A fluttering midpoint
            // can move inside the radius but must not change its own weight.
            const t=Math.min(1,Math.hypot(figure.p[3*v]-px,figure.p[3*v+1]-py,figure.p[3*v+2]-pz)/radius);
            w=3*t*t-2*t*t*t;
          }
          if(!frame&&w>0&&w<1){if(radius!=='mask')blended++;else if(id===23+shift)knee++;else if(id===14+shift)brocade++;else if(id===13+shift)nib++;else if(id===1)shin++;else if(id===11+shift||id===12+shift)drops[id-11-shift]++;else painted++}
          x=ox+w*(x-ox);y=oy+w*(y-oy);z=oz+w*(z-oz);
        }
      }
      maxPoseError=Math.max(maxPoseError,Math.abs(x-actual.x),Math.abs(y-actual.y),Math.abs(z-actual.z));
    }
  }
  if(name==='Full Turn'){
    if(painted<=220||knee<=264||brocade<=2097||nib<=1717||drops[0]<=391||drops[1]<=391||shin<=127)throw Error('Missing subdivided joint weights');
    lines.push(`Full Turn shared vertices: sleeve ${painted}, knee ${knee}, brocade ${brocade}, bristles ${nib}, pendants ${drops}, shin ${shin}`);
  }else if(atelier){
    if(painted!==220)throw Error('Missing elbow gradient: '+painted);
    if(knee!==264)throw Error('Missing knee gradient: '+knee);
    if(brocade!==2097)throw Error('Missing brocade gradient: '+brocade);
    if(nib!==1717)throw Error('Missing flexible bristles: '+nib);
    if(drops[0]!==391||drops[0]!==drops[1])throw Error('Missing pendant weights: '+drops);
    if(shin!==127)throw Error('Missing planted boot gradient: '+shin);
    lines.push(`Two-weight supporting shin vertices: ${shin}`);
    lines.push(`Two-weight pendant vertices: ${drops.join(' / ')}`);
    lines.push(`Two-weight sleeve vertices: ${painted}; knee vertices: ${knee}; brocade vertices: ${brocade}; bristle vertices: ${nib}`);
  }
  if(!blended)throw Error('No blended vertices');
  lines.push(`Two-weight ribbon vertices: ${blended}`);
  if(!(maxPoseError<1e-6))throw Error('GLB animated pose error '+maxPoseError);
  lines.push(`Three.js animated ${name}: ${clip.tracks.length} tracks; 120 poses x ${figure.mask.length} vertices; max error ${maxPoseError}`);
}
async function verifyTracks(figure,lines){
  const actual=new THREE.Vector3();
  const patch=singleLevel(new Float32Array([1,0,0,0,1,0,-1,0,0]),new Float32Array(3),new Uint32Array([0,1,2]));
  const painted={joints:[['Base',-1,0,0,0],['Bend',0,0,0,30]],runs:[[3,1]]};
  captureWeights(painted,1,[0,.5,1]);
  const bytes=animatedGLB(patch,[1,1,1],painted);
  const skin=await new Promise((ok,fail)=>new THREE.GLTFLoader().parse(bytes,'',ok,fail));
  const mixer2=new THREE.AnimationMixer(skin.scene);mixer2.clipAction(skin.animations[0]).play();
  let worstPaint=0;
  for(let f=0;f<120;f++){
    mixer2.setTime(f/30);skin.scene.updateMatrixWorld(true);
    const a=Math.PI/6*Math.sin(f*Math.PI/60);
    for(let i=0;i<3;i++){
      const x=patch.p[3*i],y=patch.p[3*i+1],w=[1,127/255,0][i];
      skin.scene.getObjectByProperty('isSkinnedMesh',true).boneTransform(i,actual);
      worstPaint=Math.max(worstPaint,Math.abs(actual.x-x-w*((Math.cos(a)-1)*x-Math.sin(a)*y)),Math.abs(actual.y-y-w*(Math.sin(a)*x+(Math.cos(a)-1)*y)),Math.abs(actual.z));
    }
  }
  if(!(worstPaint<1e-6))throw Error('Painted skin mismatch '+worstPaint);
  lines.push(`Three.js painted attachment: 120 poses x 3 vertices; max error ${worstPaint}`);
  // Independent composition: Z roll first (attenuated by painted weights),
  // then a full X tilt around the same origin, including the parent-only point.
  const stacked=structuredClone(painted);
  insertAxis(stacked,1,0);stacked.joints[1][4]=-20;
  const stackedBytes=animatedGLB(patch,[1,1,1],stacked);
  const outer=await new Promise((ok,fail)=>new THREE.GLTFLoader().parse(stackedBytes,'',ok,fail));
  const mix3=new THREE.AnimationMixer(outer.scene),surface=outer.scene.getObjectByProperty('isSkinnedMesh',true);
  mix3.clipAction(outer.animations[0]).play();let worstStack=0;
  for(let f=0;f<120;f++){
    mix3.setTime(f/30);outer.scene.updateMatrixWorld(true);
    const t=Math.sin(f*Math.PI/60),a=Math.PI/6*t,b=-Math.PI/9*t;
    for(let i=0;i<3;i++){
      const x=patch.p[3*i],y=patch.p[3*i+1],w=[1,127/255,0][i];
      const u=x+w*((Math.cos(a)-1)*x-Math.sin(a)*y),v=y+w*(Math.sin(a)*x+(Math.cos(a)-1)*y);
      surface.boneTransform(i,actual);
      worstStack=Math.max(worstStack,Math.abs(actual.x-u),Math.abs(actual.y-v*Math.cos(b)),Math.abs(actual.z-v*Math.sin(b)));
    }
  }
  if(!(worstStack<1e-6))throw Error('Compound rotation mismatch '+worstStack);
  lines.push(`Three.js painted Z roll under X tilt: 120 poses x 3 vertices; max error ${worstStack}`);
  // Independent subframe sampling: the two sparse tracks must not inherit
  // the default smoothstep approximation or spend 121 samples per joint.
  for(const mode of ['Linear','Hold']){
    const probe={joints:[['Test',-1,0,0,0,[[30,20],[90,-20]],mode]],runs:[[figure.mask.length,0]]};
    const data=animatedGLB(figure,[.5,.5,.5],probe);
    const sample=await new Promise((ok,fail)=>new THREE.GLTFLoader().parse(data,'',ok,fail));
    const track=sample.animations[0].tracks[0],interp=track.createInterpolant();
    if(track.times.length!==4)throw Error(mode+' must store only two keys plus seams');
    let worst=0;
    for(let i=0;i<240;i++){
      const t=i/60,angle=mode==='Hold'?(t<1?0:t<3?20:-20):t<1?20*t:t<3?40-20*t:20*t-80;
      const q=interp.evaluate(t);
      worst=Math.max(worst,Math.abs(360*Math.atan2(q[2],q[3])/Math.PI-angle));
    }
    if(!(worst<1e-5))throw Error(mode+' subframe angle error '+worst);
    lines.push(`Three.js ${mode}: 4 samples; 240 evaluations; max error ${worst} degrees`);
  }
  const ink=inkFigurine(),reference=new Float32Array(3*ink.faces.length);
  ink.faces.forEach((v,i)=>{for(let k=0;k<3;k++)reference[3*i+k]=ink.p[3*v+k]});
  lines.push(`Additional generated Ink figurine: ${ink.faces.length/3} triangles; max errors project/GLB/PLY/STL/OFF: ${await exchange(ink,reference)}`);
}
runModels().catch(e=>'FAIL '+e.stack).then(body=>fetch('/report'+location.search,{method:'POST',body}));
