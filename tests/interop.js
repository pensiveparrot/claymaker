'use strict';
const log=line=>document.getElementById('report').textContent+=line+'\n';
function check(ok,why){if(!ok)throw Error(why)}
// Compare the expanded triangle stream, not importer-specific vertex counts.
function verify(label,mesh,positions,indices,reverse=false){
  const {p,faces}=mesh,source=mesh.levels[0].source;
  check((indices?indices.length:positions.length/3)===faces.length,label+' corner count');
  for(let i=0;i<faces.length;i++){
    const slot=reverse?i+[0,1,-1][i%3]:i,vertex=indices?indices[slot]:slot;
    for(let k=0;k<3;k++){
      const x=p[3*faces[i]+k],expected=source?x*source.scale+source.center[k]:x;
      const actual=positions[3*vertex+k];
      // Files hold the shortest decimal that means one exact Float32. Babylon
      // keeps that decimal, Three rounds it. Both must name the same number.
      check(Number.isFinite(actual)&&(actual===expected||Math.fround(actual)===Math.fround(expected)),`${label} corner ${i} axis ${k}: ${actual} vs ${expected}`);
    }
  }
}
// Named parts leave as named objects, in the order of the parts. Put their
// corners back into one stream, with every node transform applied.
function streamOf(root){
  root.updateMatrixWorld(true);
  const names=[],positions=[],colors=[],normals=[],point=new THREE.Vector3();
  root.traverse(node=>{
    if(!node.isMesh)return;
    names.push(node.name);const {position,color,normal}=node.geometry.attributes,{index}=node.geometry;
    for(let i=0;i<(index?.count??position.count);i++){
      const v=index?index.getX(i):i;point.fromBufferAttribute(position,v).applyMatrix4(node.matrixWorld);positions.push(point.x,point.y,point.z);
      if(color)colors.push(color.getX(v),color.getY(v),color.getZ(v));
      if(normal)normals.push(Math.hypot(normal.getX(v),normal.getY(v),normal.getZ(v)));
    }
  });
  return {names,positions,colors,normals};
}
// The same triangles, one part after the other.
function partOrder(mesh){
  const {labels}=meshIslands(mesh),named=mesh.levels[0].partNames,order=[...Array(mesh.faces.length/3).keys()];
  if(named)order.sort((a,b)=>labels[mesh.faces[3*a]]-labels[mesh.faces[3*b]]||a-b);
  return {...mesh,faces:Uint32Array.from(order.flatMap(f=>[mesh.faces[3*f],mesh.faces[3*f+1],mesh.faces[3*f+2]])),names:named??['']};
}
async function verifyPortraitAssimp(api,text,mesh,name='porcelain.clay.obj'){
  // AssJSON prints six significant digits, too coarse for the portrait.
  // Read Assimp's binary positions instead and keep the 1e-6 threshold.
  const files=new api.FileList();files.AddFile(name,new TextEncoder().encode(text));
  const result=api.ConvertFileList(files,'glb2');
  try{
    check(result.IsSuccess()&&result.FileCount()===1,'Assimp portrait binary conversion');
    const bytes=new Uint8Array(result.GetFile(0).GetContent()).slice();
    const gltf=await new Promise((resolve,reject)=>new THREE.GLTFLoader().parse(bytes.buffer,'',resolve,reject));
    gltf.scene.updateMatrixWorld(true);
    const point=new THREE.Vector3();let corner=0,error=0;
    gltf.scene.traverse(node=>{
      if(!node.isMesh)return;
      const {attributes,index}=node.geometry;
      for(let i=0;i<(index?.count??attributes.position.count);i++){
        point.fromBufferAttribute(attributes.position,index?index.getX(i):i).applyMatrix4(node.matrixWorld);
        for(let k=0;k<3;k++)error=Math.max(error,Math.abs(point.getComponent(k)-mesh.p[3*mesh.faces[corner]+k]));
        corner++;
      }
    });
    log(`Assimp ${name} via GLB2: ${corner/3} triangles, max coordinate error ${error}`);
    check(corner===mesh.faces.length&&error<=1e-6,'Assimp portrait coordinates');
  }finally{result.delete();files.delete()}
}
function verifyAssimp(api,name,text,mesh){
  const files=new api.FileList();
  files.AddFile(name,typeof text==='string'?new TextEncoder().encode(text):new Uint8Array(text));
  const result=api.ConvertFileList(files,'assjson');
  try{
    check(result.IsSuccess()&&result.FileCount()===1,'Assimp import '+name);
    const scene=JSON.parse(new TextDecoder().decode(result.GetFile(0).GetContent()));
    // Assimp may split a single large input into several indexed parts.
    const source=mesh.levels[0].source;
    let error=0,corner=0;
    for(const {vertices,faces} of scene.meshes){
      for(const face of faces){
        check(face.length===3,'Assimp triangle');
        for(const id of face){
          for(let k=0;k<3;k++){
            const x=mesh.p[3*mesh.faces[corner]+k];
            const expected=source?x*source.scale+source.center[k]:x;
            error=Math.max(error,Math.abs(vertices[3*id+k]-expected));
          }
          corner++;
        }
      }
    }
    log(`Assimp ${name}: ${scene.meshes.length} part${scene.meshes.length===1?'':'s'}, ${corner/3} triangles, max coordinate error ${error}`);
    check(corner===mesh.faces.length,'Assimp triangle count');
    check(error<=1e-6,`Assimp ${name} error ${error}`);
  }finally{result.delete();files.delete()}
}
// FBX counts in centimeters. Assimp and Three.js must both find every corner,
// name and color of every part.
function verifyFBX(api,name,mesh,base,expectedRGB){
  const bytes=writeFBX(mesh,{base}),whole=partOrder(mesh),coord=sourceCoordinates(mesh.p,mesh.levels),size=100*(mesh.levels[0].source?.scale??1);
  const far=(list,label)=>{
    check(list.length===3*whole.faces.length,label+' corner count '+list.length/3);let error=0;
    for(let i=0;i<list.length;i++)error=Math.max(error,Math.abs(list[i]-100*coord(3*whole.faces[Math.floor(i/3)]+i%3)));
    check(error<=2e-6*size+1e-5*Math.abs(coord(0)),`${label} is ${error} away`);return error;
  };
  const files=new api.FileList();files.AddFile(name+'.fbx',new Uint8Array(bytes));const result=api.ConvertFileList(files,'assjson');let error;
  try{
    check(result.IsSuccess(),'Assimp reads FBX '+result.GetErrorCode());const scene=JSON.parse(new TextDecoder().decode(result.GetFile(0).GetContent())),list=[];
    for(const {vertices,faces} of scene.meshes)for(const face of faces)for(const v of face)list.push(vertices[3*v],vertices[3*v+1],vertices[3*v+2]);
    // Six digits is all that Assimp's JSON keeps.
    check(list.length===3*whole.faces.length&&list.every((x,i)=>Math.abs(x-100*coord(3*whole.faces[Math.floor(i/3)]+i%3))<=1e-5*size+1e-5*Math.abs(x)),'Assimp FBX corners');
  }finally{result.delete();files.delete()}
  const stream=streamOf(new THREE.FBXLoader().parse(bytes,''));error=far(stream.positions,'Three FBX');
  check(stream.names.length===whole.names.length&&(whole.names.length===1||stream.names.join()===whole.names.map(THREE.PropertyBinding.sanitizeNodeName).join()),'FBX objects '+stream.names);
  check(stream.normals.length===mesh.faces.length&&stream.normals.every(l=>Math.abs(l-1)<1e-5),'FBX unit normals');
  stream.colors.forEach((c,i)=>check(Math.round(c*255)===expectedRGB[whole.faces[Math.floor(i/3)]%3][i%3],`${name} FBX color ${i}`));
  log(`${name} FBX: Assimp and Three.js, ${stream.names.length} object${stream.names.length===1?'':'s'}, ${stream.colors.length/3} corner colors, max coordinate error ${error.toPrecision(3)} cm`);
}
// Three.js plays the skeleton, the shape keys and every take of a character.
function verifyMotionFBX(name,model){
  const base=model.levels[0],{source,rig}=base,count=model.p.length/3,root=new THREE.FBXLoader().parse(writeFBX(model,{base:[1,1,1]}),''),skin=root.getObjectByProperty('isSkinnedMesh',true),clips=[rig.clip||'Sway',...(rig.clips??[]).map(c=>c.name)];
  check(root.animations.map(c=>c.name).join()===clips.join(),'FBX takes '+root.animations.map(c=>c.name));
  const bones=[];root.traverse(node=>{if(node.isBone)bones.push(node.name)});check(bones.length===rig.joints.length,'FBX bones '+bones.length);
  const zero=new Float32Array(3*count),out=new Float32Array(3*count),n=new Float32Array(3*count),actual=new THREE.Vector3(),step=3*Math.ceil(model.faces.length/9000)+1,morphs=skin.geometry.morphAttributes.position??[],place=skin.geometry.attributes.position;
  let worst=0,samples=0;
  clips.forEach((clip,c)=>{
    const own=structuredClone(base);if(c)switchClip(own.rig,own.layers,c-1);const posed={...model,levels:[own]};
    const mixer=new THREE.AnimationMixer(root);mixer.clipAction(root.animations[c]).play();
    for(const frame of [0,17,43,88,119]){
      poseRig(own.rig,frame,model.p,out,n,zero,model.faces,activePulses(posed,count));mixer.setTime(frame/30);root.updateMatrixWorld(true);
      for(let i=0;i<model.faces.length;i+=step){
        const v=model.faces[i],rest=[place.getX(i),place.getY(i),place.getZ(i)];
        // boneTransform reads the rest shape. Add the shape keys first, as a shader does.
        const mixed=morphs.reduce((p,m,k)=>{const w=skin.morphTargetInfluences[k];return w?p.map((x,a)=>x+w*(skin.geometry.morphTargetsRelative?m.array[3*i+a]:m.array[3*i+a]-rest[a])):p},rest);
        place.setXYZ(i,...mixed);skin.boneTransform(i,actual);actual.applyMatrix4(skin.matrixWorld);place.setXYZ(i,...rest);
        for(let k=0;k<3;k++)worst=Math.max(worst,Math.abs(actual.getComponent(k)-100*((source?.scale??1)*out[3*v+k]+(source?.center[k]??0))));samples++;
      }
    }
    mixer.stopAllAction();mixer.uncacheRoot(root);
  });
  const size=200*(source?.scale??1);check(worst<2e-5*size,`${name} FBX pose is ${worst} away at size ${size}`);
  log(`${name} FBX: Three.js plays ${bones.length} bones, ${morphs.length} shape keys and ${clips.length} take${clips.length===1?'':'s'}; ${samples} posed corners, max error ${worst.toPrecision(3)} cm at ${size} cm`);
}
async function run(){
  const api=await assimpjs({wasmBinary});
  const engine=new BABYLON.NullEngine(),scene=new BABYLON.Scene(engine);
  scene.useRightHandedSystem=true;
  const painted=subdivide(sphere());
  painted.positions[0]+=.125;painted.weights[3]=.75;painted.paint.set([20,50,70,128]);
  const islands=importOBJ('o Left\nv -2 0 0\nv -1 0 0\nv -2 1 0\nv -2 0 1\nf 1 3 2\nf 1 2 4\nf 1 4 3\nf 2 3 4\no Right\nv 1 0 0\nv 2 0 0\nv 1 1 0\nv 1 0 1\nf 5 7 6\nf 5 6 8\nf 5 8 7\nf 6 7 8');
  islands.weights.fill(1,0,4);
  islands.levels[0].partNames=['Left 🎨','右'];
  islands.levels[0].locks=[true,false];
  const reopened=decode(encode(islands));
  check(reopened.levels[0].locks?.join()==='true,false','part protection restored');
  check(reopened.levels[0].partNames?.join()==='Left 🎨,右','Unicode part labels');
  for(const locks of [[true],null,[0,1],['yes',false]]){
    const bad=snapshot(islands);bad.levels=[{...bad.levels[0],locks}];
    let refused=false;try{decode(encode(bad))}catch(e){refused=e.message==='Invalid part locks'}
    check(refused,'invalid part locks rejected');
  }
  log('Part locks: project flags restored; four invalid lock fixtures rejected.');
  for(const names of [['only one'],['bad\nname',''],['','x'.repeat(49)],['',12]]){
    const bad=snapshot(islands);bad.levels=[{...bad.levels[0],partNames:names}];
    let refused=false;try{decode(encode(bad))}catch(e){refused=e.message==='Invalid part names'}
    check(refused,'invalid part names rejected');
  }
  log('Named parts: Unicode project labels restored; four invalid label fixtures rejected.');
  check(meshIslands(reopened).groups.length===2&&reopened.weights.join()==='1,1,1,1,0,0,0,0','masked disconnected project');
  const cases={islands,quad:importOBJ('v 12 -4 3\nv 14 -4 3\nv 14 0 3\nv 12 0 3\nf -4 -3 -2 -1'),
    sphere:sphere(),box:primitive('Box'),torus:torus(),cylinder:primitive('Cylinder'),capsule:primitive('Capsule'),
    detailed:atLevel(painted,0)};
  let comparisons=0,returns=0;
  // Compare part exports against the original assembly's triangle streams,
  // not against the extraction code that produced the files.
  const layered=snapshot(islands),raisedRight=snapshot(islands);
  for(let v=4;v<8;v++)raisedRight.p[3*v+2]+=.25;
  keepLayer(layered,shapeMixer(layered,raisedRight),'Right lift',.5);
  cases.local=refinePart(refinePart(layered,1),1);
  check(cases.local.faces.length===68*3&&cases.local.mask.length===38,'local refinement counts');
  const pair=subdivide(subdivide(layered));
  const originalPair=subdivide(subdivide(islands));
  for(const v of meshIslands(originalPair).groups[1])check(Math.abs(pair.p[3*v+2]-originalPair.p[3*v+2]-.125)<1e-6,'refined right offset');
  pair.paint.set([101,45,8,128],16);pair.positions[pair.positions.length-1]+=.125;
  const duplicated=duplicatePart(atLevel(pair,0),0,'+Y');
  const removed=removePart(duplicated,1);
  // Original left tetrahedron has height 1 in source units. Place the copy
  // 1.1 units above it and compare against the original face order.
  const shifted=pair.p.slice();
  for(let i=1;i<shifted.length;i+=3)shifted[i]+=1.1/pair.levels[0].source.scale;
  const half=pair.faces.length/2,left=pair.faces.slice(0,half),right=pair.faces.slice(half);
  const copyFaces=left.map(i=>i+pair.weights.length);
  const posed=snapshot(atLevel(pair,0));posed.weights.fill(0);posed.weights[4]=.5;
  const pose=partPose(posed,1);
  transformPoints(pose.source,pose.working.positions,[0,0,0],[0,0,.25],[0,0,0],[1,1,1]);
  pose.write(posed.positions);
  // Compute the reference from original face IDs, independently of the part selector.
  const reference=pair.p.slice();
  for(const v of new Set(right))reference[3*v+2]+=v===4?.125:.25;
  for(const [id,data] of [extractPart(atLevel(pair,0),0),extractPart(atLevel(pair,0),1),duplicated,removed,posed].entries()){
    const file=encode(data),back=decode(file);
    const expected=id===4?{...pair,p:reference}:id<2?{...pair,faces:id?right:left}:{...pair,p:new Float32Array([...pair.p,...shifted]),
      faces:new Uint32Array([...(id===2?pair.faces:left),...copyFaces])};
    check(back.level===0&&back.levels.length===3&&encode(back)===file,'edited project data');
    const entries=back.levels[0].layers?.[0].delta.length/4||0;
    check(entries===[0,34,34,0,34][id],'layer entries follow topology');
    log(`Part ${id+1}: ${entries} right-lift offsets after two subdivisions and part edit`);
    check(back.levels[0].partNames.join()===['Left 🎨','右','Left 🎨,右,Left 🎨','Left 🎨,Left 🎨','Left 🎨,右'][id],'labels follow topology');
    check((back.levels[0].locks?.join()||'')===['true','','true,false,true','true,true','true,false'][id],'locks follow topology');
    if(id<2)check(back.weights.every(v=>v===1-id),'extracted mask');
    else check(meshIslands(back).groups.length===(id===2?3:2),'assembly count');
    if(id===1)check(back.paint[0]===101&&back.paint[3]===128,'part paint');
    if(id===4)check(back.weights[4]===.5&&back.paint[16]===101&&back.paint[19]===128,'posed mask and paint');
    verifyAssimp(api,`part-${id+1}.clay.obj`,file,expected);
    const objPart=new THREE.OBJLoader().parse(file);
    verify('Three extracted',expected,objPart.children[0].geometry.attributes.position.array);
    const loaded=await new BABYLON.OBJFileLoader().importMeshAsync(null,scene,file,'');
    const part=loaded.meshes[0];
    check(objPart.children.length===1&&loaded.meshes.length===1,'part mesh count');
    verify('Babylon extracted',expected,part.getVerticesData('position'),part.getIndices(),true);
    part.dispose();comparisons+=3;
    log(`Part ${id+1}: ${expected.faces.length/3} triangles in expected placement, ${back.levels.length} levels, editable round trip passed`);
  }
  const raised=snapshot(cases.quad);
  for(let i=2;i<raised.p.length;i+=3)raised.p[i]+=.25;
  keepLayer(cases.quad,shapeMixer(cases.quad,raised),'Lift · 高',.5);
  const editable=decode(encode(cases.quad));
  check(editable.levels[0].layers[0].name==='Lift · 高','layer name round trip');
  adjustLayer(editable,0,0);check(editable.p[2]===0,'adjust layer after project return');
  log('Quad: 4-point sculpt layer at 50%; reopened layer returns to original plane at 0%.');
  for(const [name,mesh] of Object.entries(cases)){
    const project=encode(mesh),fine=atLevel(mesh,mesh.levels.length-1);
    check(encode(decode(project))===project,name+' editable round trip');
    for(const [kind,text,expected] of [['project',project,fine],['plain',obj(mesh),mesh]]){
      verifyAssimp(api,name+(kind==='project'?'.clay.obj':'.obj'),text,expected);comparisons++;
      const model=new THREE.OBJLoader().parse(text),parts=kind==='plain'?partOrder(expected):{...expected,names:['']},stream=streamOf(model);
      // OBJ names are plain ASCII words, which every reader agrees on.
      if(parts.names.length>1)parts.names=text.match(/^o .*$/gm).map(l=>l.slice(2).trim());
      check(stream.names.length===parts.names.length&&(parts.names.length===1||stream.names.join()===parts.names.join()),`Three objects ${stream.names} for ${parts.names}`);
      verify('Three '+kind,parts,stream.positions);
      if(kind==='project'){
        const bytes=new THREE.STLExporter().parse(model,{binary:true});
        const back=importSTL(bytes.buffer);
        check(back.mask.length===fine.mask.length,name+' welded vertex count');
        const restored=new THREE.STLLoader().parse(binarySTL(back));
        const actual=restored.attributes.position.array,reference=stream.positions;
        check(actual.length===reference.length,'return triangle count');
        let error=0;
        for(let i=0;i<actual.length;i++)error=Math.max(error,Math.abs(actual[i]-reference[i]));
        check(error<=1e-6,'return coordinates: '+error);
        log(`${name} via Three STLExporter: ${back.mask.length} welded vertices, max coordinate error ${error}`);
        returns++;
      }
      const loaded=await new BABYLON.OBJFileLoader().importMeshAsync(null,scene,text,'');
      check(loaded.meshes.length===parts.names.length&&(parts.names.length===1||loaded.meshes.map(m=>m.name).join()===parts.names.join()),'Babylon objects '+loaded.meshes.map(m=>m.name));
      // In a right-handed scene Babylon stores each OBJ triangle as A,C,B.
      const corners=loaded.meshes.flatMap(m=>{const q=m.getVerticesData('position');return [...m.getIndices()].flatMap(v=>[q[3*v],q[3*v+1],q[3*v+2]])});
      verify('Babylon '+kind,parts,corners,null,true);
      for(const m of loaded.meshes)m.dispose();comparisons+=2;
    }
    // Use fixed known answers rather than reimplementing the compositing formula.
    const base=[.2,.4,.6],colored=snapshot(mesh);
    const samples=[[0,0,0,0],[20,50,70,128],[237,16,7,255]];
    const expectedRGB=[[51,102,153],[45,101,146],[237,16,7]];
    for(let i=0;i<mesh.p.length/3;i++)colored.paint.set(samples[i%3],4*i);
    const glb=binaryGLB(colored,base);
    verifyAssimp(api,name+'.glb',glb,mesh);
    const gltf=await new Promise((resolve,reject)=>new THREE.GLTFLoader().parse(glb,'',resolve,reject));
    const whole=partOrder(mesh),glbStream=streamOf(gltf.scene);
    check(glbStream.names.length===whole.names.length&&(whole.names.length===1||glbStream.names.join()===whole.names.map(THREE.PropertyBinding.sanitizeNodeName).join()),'GLB objects '+glbStream.names);
    verify('Three GLB',whole,glbStream.positions);
    check(glbStream.normals.length===mesh.faces.length&&glbStream.normals.every(l=>Math.abs(l-1)<1e-5),'GLB unit normals');
    glbStream.colors.forEach((linear,i)=>{
      const srgb=linear<=.0031308?12.92*linear:1.055*linear**(1/2.4)-.055;
      check(Math.round(srgb*255)===expectedRGB[whole.faces[Math.floor(i/3)]%3][i%3],`${name} GLB color ${i}`);
    });
    log(`${name} GLB: ${glbStream.names.length} object${glbStream.names.length===1?'':'s'}, ${glbStream.colors.length/3} corner colors and unit normals verified`);comparisons+=2;
    const externalGLB=await new Promise(resolve=>new THREE.GLTFExporter().parse(gltf.scene,resolve,{binary:true}));
    const returned=importGLB(externalGLB),coords=sourceCoordinates(returned.p,returned.levels);
    check(returned.faces.length===mesh.faces.length&&returned.p.length===mesh.p.length,'GLB return size');
    let glbError=0;
    returned.faces.forEach((v,i)=>{
      const from=whole.faces[i];
      for(let k=0;k<3;k++){
        glbError=Math.max(glbError,Math.abs(coords(3*v+k)-glbStream.positions[3*i+k]));
        check(returned.paint[4*v+k]===expectedRGB[from%3][k]&&returned.paint[4*v+3]===255,'GLB returned RGB');
      }
    });
    check(glbError<=1e-6,'GLB return coordinates');
    if(mesh.levels[0].partNames)check(returned.levels[0].partNames.length===whole.names.length,'GLB returned part names');
    log(`${name} via Three GLTFExporter: ${returned.mask.length} points, max coordinate error ${glbError}`);
    const ply=new THREE.PLYLoader().parse(binaryPLY(colored,base));
    verify('Three PLY',mesh,ply.attributes.position.array,ply.index.array);
    const colors=ply.attributes.color;
    check(colors.count===mesh.p.length/3,'PLY color count');
    for(let i=0;i<colors.count;i++)for(let k=0;k<3;k++){
      const expected=expectedRGB[i%3][k];
      check(Math.round(colors.array[3*i+k]*255)===expected,`${name} PLY vertex ${i} channel ${k}`);
    }
    log(`${name} PLY: ${colors.count} RGB triples verified`);comparisons++;
    for(const littleEndian of [true,false]){
      const external=new THREE.PLYExporter().parse(new THREE.Mesh(ply),null,{binary:true,littleEndian});
      const back=importPLY(external);
      check(back.p.length===mesh.p.length&&back.faces.length===mesh.faces.length&&back.faces.every((v,i)=>v===mesh.faces[i]),'PLY return topology');
      const restored=new THREE.PLYLoader().parse(binaryPLY(back,base));
      let maxError=0;
      for(let i=0;i<mesh.p.length;i++){
        maxError=Math.max(maxError,Math.abs(restored.attributes.position.array[i]-ply.attributes.position.array[i]));
        check(Math.round(restored.attributes.color.array[i]*255)===expectedRGB[Math.floor(i/3)%3][i%3],`${name} PLY return color ${i}`);
      }
      check(maxError<=1e-6,'PLY return coordinates');
      log(`${name} via Three PLYExporter ${littleEndian?'LE':'BE'}: ${colors.count} RGB triples, max coordinate error ${maxError}`);
    }
    verifyFBX(api,name,colored,base,expectedRGB);comparisons+=2;
    const rgb=streamOf(new THREE.OBJLoader().parse(obj(colored,base)));
    verify('Three color OBJ',whole,rgb.positions);
    check(rgb.colors.length===3*mesh.faces.length,'color OBJ corner count');
    rgb.colors.forEach((c,i)=>check(Math.round(c*255)===expectedRGB[whole.faces[Math.floor(i/3)]%3][i%3],`${name} color OBJ corner ${i}`));
    log(`${name} color OBJ: ${rgb.colors.length/3} corner RGB triples verified`);comparisons++;
    const stl=new THREE.STLLoader().parse(binarySTL(mesh));
    verify('Three STL',mesh,stl.attributes.position.array);comparisons++;
    log(`${name}: ${fine.p.length/3} points, ${fine.faces.length/3} project triangles, ${mesh.faces.length/3} export triangles, ${project.length} project bytes`);
  }
  // The bundled artist project is an additional direct OBJ test, not a
  // welded STL fixture (separate character parts can share coordinates).
  // It was saved by an older version. Opening and saving updates the format.
  const character=decode(await (await fetch('porcelain.clay.obj')).text()),file=encode(character);
  check(encode(decode(file))===file&&character.levels.length===2&&character.mask.length===38982&&character.faces.length===76804*3,'Porcelain project return');
  await verifyPortraitAssimp(api,file,character);
  const loaded=await new BABYLON.OBJFileLoader().importMeshAsync(null,scene,file,''),part=loaded.meshes[0];
  const portrait=new THREE.OBJLoader().parse(file);
  check(loaded.meshes.length===1&&portrait.children.length===1,'Porcelain mesh count');
  verify('Babylon Porcelain',character,part.getVerticesData('position'),part.getIndices(),true);
  verify('Three Porcelain',character,portrait.children[0].geometry.attributes.position.array);
  part.dispose();comparisons+=3;
  log('Porcelain: 38,982 points, 76,804 triangles; Assimp, Babylon and Three direct project imports; exact editable return.');
  async function verifyDense(name,mesh,points,triangles){
    const text=encode(mesh);
    check(encode(decode(text))===text&&mesh.mask.length===points&&mesh.faces.length===triangles*3,name+' editable return');
    await verifyPortraitAssimp(api,text,mesh,name.toLowerCase().replace(' ','-')+'.clay.obj');
    const loaded=await new BABYLON.OBJFileLoader().importMeshAsync(null,scene,text,''),body=loaded.meshes[0];
    const parsed=new THREE.OBJLoader().parse(text);
    check(loaded.meshes.length===1&&parsed.children.length===1,name+' mesh count');
    verify('Babylon '+name,mesh,body.getVerticesData('position'),body.getIndices(),true);
    verify('Three '+name,mesh,parsed.children[0].geometry.attributes.position.array);
    body.dispose();comparisons+=3;
    log(`${name}: ${points} points, ${triangles} triangles; ${new TextEncoder().encode(text).length} bytes; Assimp, Babylon and Three direct project imports; exact editable return.`);
  }
  verifyMotionFBX('Ink figurine',inkFigurine());verifyMotionFBX('Glance',inkDancer(true));verifyMotionFBX('Three-axis turn',atelierTurn());comparisons+=3;
  await verifyDense('Dense Bow',refinePart(refinePart(atelierBow(),86),86),71700,142172);
  await verifyDense('Full Glance',subdivide(inkDancer(true)),131148,261136);
  await verifyDense('Full Turn',subdivide(atelierTurn()),169758,338288);
  log(`${comparisons} independent geometry imports; ${returns} STL returns; ${2*returns} color PLY returns; ${Object.keys(cases).length} GLB returns; ${Object.keys(cases).length+9} editable round trips. PASS`);
}
run().catch(e=>log('FAIL: '+e.stack)).finally(()=>fetch('/report',{
  method:'POST',body:document.getElementById('report').textContent
}));
