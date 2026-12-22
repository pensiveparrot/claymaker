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
      const x=p[3*faces[i]+k],expected=Math.fround(source?x*source.scale+source.center[k]:x);
      const actual=positions[3*vertex+k];
      check(Number.isFinite(actual)&&actual===expected,`${label} corner ${i} axis ${k}: ${actual} vs ${expected}`);
    }
  }
}
async function run(){
  const engine=new BABYLON.NullEngine(),scene=new BABYLON.Scene(engine);
  scene.useRightHandedSystem=true;
  const painted=subdivide(sphere());
  painted.positions[0]+=.125;painted.weights[3]=.75;painted.paint.set([20,50,70,128]);
  const cases={quad:importOBJ('v 12 -4 3\nv 14 -4 3\nv 14 0 3\nv 12 0 3\nf -4 -3 -2 -1'),
    sphere:sphere(),box:primitive('Box'),torus:torus(),cylinder:primitive('Cylinder'),capsule:primitive('Capsule'),
    detailed:atLevel(painted,0)};
  let comparisons=0,returns=0;
  for(const [name,mesh] of Object.entries(cases)){
    const project=encode(mesh),fine=atLevel(mesh,mesh.levels.length-1);
    check(encode(decode(project))===project,name+' editable round trip');
    for(const [kind,text,expected] of [['project',project,fine],['plain',obj(mesh),mesh]]){
      const model=new THREE.OBJLoader().parse(text);
      check(model.children.length===1,'Three mesh count');
      verify('Three '+kind,expected,model.children[0].geometry.attributes.position.array);
      if(kind==='project'){
        const bytes=new THREE.STLExporter().parse(model,{binary:true});
        const back=importSTL(bytes.buffer);
        check(back.mask.length===fine.mask.length,name+' welded vertex count');
        const restored=new THREE.STLLoader().parse(binarySTL(back));
        const actual=restored.attributes.position.array,reference=model.children[0].geometry.attributes.position.array;
        check(actual.length===reference.length,'return triangle count');
        let error=0;
        for(let i=0;i<actual.length;i++)error=Math.max(error,Math.abs(actual[i]-reference[i]));
        check(error<=1e-6,'return coordinates: '+error);
        log(`${name} via Three STLExporter: ${back.mask.length} welded vertices, max coordinate error ${error}`);
        returns++;
      }
      const loaded=await new BABYLON.OBJFileLoader().importMeshAsync(null,scene,text,'');
      check(loaded.meshes.length===1,'Babylon mesh count');
      const part=loaded.meshes[0];
      // In a right-handed scene Babylon stores each OBJ triangle as A,C,B.
      verify('Babylon '+kind,expected,part.getVerticesData('position'),part.getIndices(),true);
      part.dispose();comparisons+=2;
    }
    const stl=new THREE.STLLoader().parse(binarySTL(mesh));
    verify('Three STL',mesh,stl.attributes.position.array);comparisons++;
    log(`${name}: ${fine.p.length/3} points, ${fine.faces.length/3} project triangles, ${mesh.faces.length/3} export triangles, ${project.length} project bytes`);
  }
  log(`${comparisons} independent geometry imports; ${returns} STL returns; ${Object.keys(cases).length} editable round trips. PASS`);
}
run().catch(e=>log('FAIL: '+e.stack));
