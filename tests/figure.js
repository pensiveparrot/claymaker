'use strict';
async function testFigure(){
  $('roundSplit').checked=false; // These checks compare flat splits exactly.
  let checks=0;
  function verify(ok,label){if(!ok)throw Error(label);checks++}
  const start=encode(mesh);
  // Local X rotation around Z=1 followed by the parent's Y turn.
  const probe={joints:[['parent',-1,0,0,30],['child',0,0,0,30]],runs:[[1,1]],hinges:[[1,0],[0,1]]};
  const probeP=new Float32Array(3),probeN=new Float32Array(3);
  poseRig(probe,30,new Float32Array([0,1,1]),probeP,new Float32Array([0,1,0]),probeN);
  verify(Math.abs(probeP[0]-.75)<1e-6&&Math.abs(probeP[2]-1.5*Math.cos(Math.PI/6))<1e-6,'nested depth pivot');
  verify(Math.abs(probeN[0]-.25)<1e-6&&Math.abs(probeN[2]-Math.sqrt(3)/4)<1e-6,'normal rotation excludes translation');
  const soft={joints:[['Base',-1,0,0,0],['Tip',0,0,0,30]],hinges:[[2,0],[2,0,2]],runs:[[3,1]]};
  const rodRest=new Float32Array([0,0,0,1,0,0,2,0,0]),rodPose=rodRest.slice(),empty=new Float32Array();
  poseRig(soft,30,rodRest,rodPose,empty,empty);
  verify(rodPose[4]===.25&&Math.abs(rodPose[3]-(.5+Math.sqrt(3)/4))<1e-6,'halfway point blends parent and hinge');
  verify(rodPose[7]===1&&rodPose[0]===0,'blend endpoints');
  for(const hinges of [[[1,0]],[[3,0],[0,1]],[[1,NaN],[0,0]],[[1,0],[0,0,-1]],[[1,0],[0,0,Infinity]],[[1,0],[0,0,21]]]){
    let refused=false;try{validateRig({...probe,hinges},1)}catch{refused=true}
    verify(refused,'bad hinge rejected');
  }
  $('animate').click();verify($('joint').options.length===1,'root joint fallback');
  $('saveMotion').click();verify(decode(encode(mesh)).levels[0].rig.joints.length===1,'fallback rig saved');
  const coarse=atLevel(mesh,0),coarseReturn=importGLB(animatedGLB(coarse,clay,mesh.levels[0].rig));
  verify(coarseReturn.mask.length===coarse.mask.length&&coarseReturn.levels[0].rig.runs.at(-1)[0]===coarse.mask.length,'active-level rig excludes fine vertices');
  $('undo').click();verify(start===encode(mesh),'fallback undo');
  $('newMesh').click();verify(!!$('atelierExample'),'Atelier figurine');$('atelierExample').click();
  const study=mesh.levels[0].rig,studyRest=mesh.p.slice();
  verify(study.joints[22]?.[0]==='Glove elbow'&&study.joints[22][1]===9&&study.hinges[22][2]==='mask','painted elbow under shoulder');
  const sleeveIDs=jointVertices(study.runs,mesh.mask.length,{22:true});
  const skin=study.parentWeights,armPiece=meshIslands(mesh).groups.find(g=>g.includes(sleeveIDs[0]));
  verify(armPiece.length>500&&armPiece.some(v=>skin[v]===255)&&armPiece.some(v=>!skin[v])&&armPiece.filter(v=>skin[v]>0&&skin[v]<255).length>=100,'single continuous sleeve with gradient');
  verify(study.joints[23]?.[0]==='Raised knee'&&study.joints[23][1]===6&&study.hinges[23][2]==='mask','painted knee under lifted leg');
  const kneeIDs=jointVertices(study.runs,mesh.mask.length,{23:true});
  const legPiece=meshIslands(mesh).groups.find(g=>g.includes(kneeIDs[0]));
  verify(legPiece.length===1298&&legPiece.filter(v=>skin[v]>0&&skin[v]<255).length===264,'continuous thigh and calf with eleven blended rings');
  verify(!borderFlags(mesh.faces,mesh.mask.length).some((flag,i)=>flag&&legPiece.includes(i)),'closed raised leg');
  // Adjacent rings must advance even along the inside of the bend.
  function forwardRings(points,first,vertices,sides){
    const stride=sides*3;
    for(let ring=0;ring<(vertices-2)/sides-1;ring++){
      const a=3*(first+1+ring*sides),axis=[0,0,0];
      for(let j=0;j<stride;j++)axis[j%3]+=points[a+j+stride]-points[a+j];
      for(let j=a;j<a+stride;j+=3){
        let dot=0;for(let k=0;k<3;k++)dot+=axis[k]*(points[j+k+stride]-points[j+k]);
        if(dot<=0)return false;
      }
    }
    return true;
  }
  const forwardSleeve=p=>forwardRings(p,sleeveIDs[0],armPiece.length,20);
  verify(forwardSleeve(studyRest),'no inverted inner sleeve rings');
  const free=structuredClone(study),straight=studyRest.slice(),bent=studyRest.slice(),emptyN=new Float32Array();
  free.joints[22][5]=[[30,0]];poseRig(free,30,studyRest,straight,emptyN,emptyN);
  poseRig(study,30,studyRest,bent,emptyN,emptyN);
  verify(armPiece.every(v=>skin[v]!==255||[0,1,2].every(k=>straight[3*v+k]===bent[3*v+k]))&&armPiece.some(v=>skin[v]===0&&Math.abs(straight[3*v+1]-bent[3*v+1])>.01),'elbow keeps shoulder fixed while pulling wrist');
  free.joints[22]=study.joints[22];free.joints[23][5]=[[30,0]];poseRig(free,30,studyRest,straight,emptyN,emptyN);
  verify(legPiece.every(v=>skin[v]!==255||[0,1,2].every(k=>straight[3*v+k]===bent[3*v+k]))&&legPiece.some(v=>!skin[v]&&Math.abs(straight[3*v+2]-bent[3*v+2])>.01),'thigh anchored while calf bends');
  verify(encode(decode(encode(mesh)))===encode(mesh),'painted Atelier sleeve project return');
  // The lacquer rod is the first closed sweep bound to Brush staff. Test
  // the projected crossing against its 5-unit radius, not just the rest pose.
  const rodStart=jointVertices(study.runs,mesh.mask.length,{8:true})[0];
  const rodIDs=meshIslands(mesh).groups.find(g=>g.includes(rodStart));
  const rodEnd=Math.max(...rodIDs);
  let leftEdge=Infinity;
  for(const v of meshIslands(mesh).groups[3]){
    const y=250-246*studyRest[3*v+1];
    if(y>=270&&y<=330)leftEdge=Math.min(leftEdge,197+246*studyRest[3*v]);
  }
  const panelIDs=jointVertices(study.runs,mesh.mask.length,{14:true});
  const fabric=meshIslands(mesh).groups.find(g=>g.includes(panelIDs[0]));
  verify(study.hinges[14][2]==='mask'&&fabric.length===602,'subdivided fabric with painted brocade hinge');
  verify(panelIDs.every(v=>{
    const r=Math.min(1,Math.max(0,(250-246*studyRest[3*v+1]-185)/60));
    return Math.abs(skin[v]-255*(1-r*r*(3-2*r)))<.501;
  }),'same height profile for garment, edging and embroidery');
  const slack=structuredClone(study);slack.joints[14][5]=[[33,0]];
  poseRig(slack,33,studyRest,straight,emptyN,emptyN);poseRig(study,33,studyRest,bent,emptyN,emptyN);
  verify(panelIDs.some(v=>skin[v]===255)&&panelIDs.every(v=>skin[v]!==255||[0,1,2].every(k=>straight[3*v+k]===bent[3*v+k])),'belt stays anchored to Balance');
  verify(panelIDs.some(v=>skin[v]===0&&Math.abs(straight[3*v]-bent[3*v])>.02),'free hem travels at peak swing');
  const nib=jointVertices(study.runs,mesh.mask.length,{13:true}),tip=nib[0]+961;
  verify(study.hinges[13][2]==='mask'&&nib.length===962+14*242,'fifteen tapered brush sections');
  verify(nib.every(v=>{
    const x=197+246*studyRest[3*v],y=250-246*studyRest[3*v+1];
    return ((111-x)*78+(y-331)*103>1700||skin[v]===255)&&((111-x)*78+(y-331)*103<11000||skin[v]===0);
  }),'socket anchored, ends free across all strands');
  verify(Math.hypot(197+246*studyRest[3*tip]-33,250-246*studyRest[3*tip+1]-434)<.1,'brush tip landmark');
  const stiff=structuredClone(study);stiff.joints[13][5]=[[12,0]];
  poseRig(stiff,12,studyRest,straight,emptyN,emptyN);poseRig(study,12,studyRest,bent,emptyN,emptyN);
  verify(Math.abs(straight[3*tip]-bent[3*tip])>.015&&nib.every(v=>skin[v]!==255||straight[3*v]===bent[3*v]),'bristle flex without socket slip');
  const shoulderCap=meshIslands(mesh).groups.find(g=>g.includes(sleeveIDs[0]+armPiece.length));
  const rightChain=jointVertices(study.runs,mesh.mask.length,{12:true});
  const support=jointVertices(study.runs,mesh.mask.length,{1:true});
  const boot=Array.from(support).filter(v=>250-246*studyRest[3*v+1]>=397);
  let slip=0;
  let clearance=Infinity,kneeGap=Infinity,dropGap=Infinity;
  for(let f=0;f<120;f++){
    poseRig(study,f,studyRest,bent,emptyN,emptyN);
    for(const v of boot)slip=Math.max(slip,246*Math.hypot(...[0,1,2].map(k=>bent[3*v+k]-studyRest[3*v+k])));
    let capTop=-Infinity,chainEnd=Infinity;
    for(const v of shoulderCap)capTop=Math.max(capTop,bent[3*v+1]);
    for(const v of rightChain)chainEnd=Math.min(chainEnd,bent[3*v+1]);
    dropGap=Math.min(dropGap,246*(chainEnd-capTop));
    verify(forwardSleeve(bent),'no sleeve fold frame '+f);
    verify(forwardRings(bent,nib[0],962,32),'no bristle fold frame '+f);
    verify(forwardRings(bent,panelIDs[0],fabric.length,20),'no brocade fold frame '+f);
    verify(forwardRings(bent,kneeIDs[0],legPiece.length,24),'no knee fold frame '+f);
    // The supporting leg rotates about Z through Balance. Compare in its
    // rest frame so the camera and body sway cannot hide a collision.
    const angle=jointAngle(study.joints[1],f)*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
    let rightEdge=-Infinity;
    for(const v of legPiece){
      const x=bent[3*v]-study.joints[1][2],y=bent[3*v+1]-study.joints[1][3];
      if(449-246*(cos*y-sin*x)>=270)rightEdge=Math.max(rightEdge,244+246*(cos*x+sin*y));
    }
    kneeGap=Math.min(kneeGap,leftEdge-rightEdge);
    const a=bent.subarray(3*rodStart,3*rodStart+3),dx=bent[3*rodEnd]-a[0],dy=bent[3*rodEnd+1]-a[1],dz=bent[3*rodEnd+2]-a[2];
    for(const v of armPiece){
      const x=bent[3*v]-a[0],y=bent[3*v+1]-a[1],z=bent[3*v+2]-a[2];
      const t=Math.max(0,Math.min(1,(x*dx+y*dy+z*dz)/(dx*dx+dy*dy+dz*dz)));
      clearance=Math.min(clearance,246*Math.hypot(x-t*dx,y-t*dy,z-t*dz));
    }
  }
  verify(Number.isFinite(kneeGap)&&kneeGap>1,'raised knee overlaps standing leg in projection: '+kneeGap);
  verify(clearance>6,'sleeve crosses staff: '+clearance);
  verify(dropGap>1,'pendant hidden by shoulder: '+dropGap);
  verify(boot.length>500&&slip<1e-5,'support boot drift: '+slip);
  const partsAtRest=meshIslands(mesh).groups;
  for(const part of [9,10,305,306]){
    const band=partsAtRest[part-1];
    for(const v of [Math.min(...band),Math.max(...band)]){
      const gap=Math.min(...Array.from(partsAtRest[4],w=>246*Math.hypot(...[0,1,2].map(k=>studyRest[3*v+k]-studyRest[3*w+k]))));
      verify(gap<3,'floating strap '+part+': '+gap);
    }
  }
  verify(study.hinges[1][2]==='mask'&&support.filter(v=>skin[v]>0&&skin[v]<255).length>100,'balanced shin gradient');
  verify(study.joints[11][5].every(([f,a],i)=>study.joints[12][5][i][0]===f+5&&study.joints[12][5][i][1]===a),'right pendant trails left by five frames');
  for(const id of [11,12]){
    const chain=jointVertices(study.runs,mesh.mask.length,{[id]:true});
    verify(study.hinges[id][2]==='mask'&&chain.filter(v=>skin[v]>0&&skin[v]<255).length>100,'painted pendant chain '+id);
    const locked=structuredClone(study);locked.joints[id][5]=[[31,0]];
    poseRig(locked,31,studyRest,straight,emptyN,emptyN);poseRig(study,31,studyRest,bent,emptyN,emptyN);
    verify(chain.some(v=>skin[v]===255)&&chain.every(v=>skin[v]!==255||[0,1,2].every(k=>straight[3*v+k]===bent[3*v+k])),'ear stud fixed '+id);
    verify(chain.some(v=>skin[v]===0&&Math.abs(straight[3*v]-bent[3*v])>.015),'pendant tip swings '+id);
  }
  const grin=mesh.levels[0].layers[0],faceSet=new Set(meshIslands(mesh).groups[86]);
  const lifts=[0,0];
  for(let i=0;i<grin.delta.length;i+=4){
    const v=grin.delta[i];if(!faceSet.has(v))continue;
    const [,dx,dy,dz]=grin.delta.slice(i,i+4);
    verify(dy>0&&dz>0&&Math.hypot(dx,dy,dz)<.007,'bounded outward cheek lift');
    lifts[Number(studyRest[3*v]>.12)]++;
  }
  verify(Math.min(...lifts)>40,'Smile engages both cheek surfaces: '+lifts);
  verify(study.joints[21][0]==='Crown curl'&&study.joints[21][1]===3,'independent crown curl');
  for(const [j,x,y] of [[17,216,68],[18,238,70],[13,111,331],[1,244,449]]){
    const [, ,u,v]=study.joints[j];verify(Math.hypot(197+246*u-x,250-246*v-y)<.5,'front landmark '+j);
  }
  verify(meshIslands(mesh).groups.length>300&&mesh.levels[0].layers.length===4,'Atelier trim, expressions and two flowing tips');
  for(const id of [4,5]){
    const layer=mesh.levels[0].layers[id-2],affected=new Set(),groups=meshIslands(mesh);
    verify(layer.pulse[0]===48+(id-4)*6,'staggered ribbon follow-through');
    for(let i=0;i<layer.delta.length;i+=4){
      const v=layer.delta[i];affected.add(groups.labels[v]);
      if(partJoint(study,v)!==id||studyRest[3*v+1]>.57)throw Error('ribbon displacement reaches root or unrelated joint');
    }
    verify(affected.size===5,'all strands and highlight follow each tip');
    poseRig(study,layer.pulse[0],studyRest,straight,emptyN,emptyN);
    poseRig(study,layer.pulse[0],studyRest,bent,emptyN,emptyN,null,[layer]);
    verify(bent.some((x,i)=>Math.abs(x-straight[i])>.025),'visible tip deformation beyond rigid sway');
  }
  for(const [j,x,y] of [[17,216,68],[18,238,70]]){
    const ids=jointVertices(study.runs,mesh.mask.length,{[j]:true});
    const mid=k=>{const q=Array.from(ids,v=>mesh.p[3*v+k]);return (Math.min(...q)+Math.max(...q))/2};
    verify(Math.hypot(197+246*mid(0)-x,250-246*mid(1)-y)<.5,'painted iris bounds '+j);
    const rows=Array.from(ids,v=>246*mesh.p[3*v+1]);
    verify(Math.abs(Math.max(...rows)-Math.min(...rows)-10.5)<.3,'shallower Atelier gaze '+j);
  }
  const inkIDs=jointVertices(study.runs,mesh.mask.length,{16:true});
  verify(Math.min(...Array.from(inkIDs,v=>197+mesh.p[3*v]*246))>265,'ankle trail loops beside boot');
  verify(Math.min(...Array.from(panelIDs,v=>mesh.p[3*v+2]*246))>62,'brocade clears lacquer shaft at rest');
  $('animate').click();$('joint').selectedIndex=21;$('joint').onchange();$('timeline').value=30;$('timeline').oninput();
  verify(mesh.p.some((x,i)=>x!==studyRest[i]&&partJoint(study,Math.floor(i/3))===21),'animated forelock');
  for(const [index,frames] of [[0,[65]],[1,[39,45,51,55,59,64]],[2,[24,48,72]],[3,[30,54,78]]]){
    $('pulseLayer').value=index;$('pulseLayer').onchange();$('timeline').value=0;$('timeline').oninput();
    verify($('prevPulseKey').disabled,'stop at opening frame '+index);
    for(const frame of frames){
      $('nextPulseKey').click();
      poseRig(study,frame,studyRest,bent,emptyN,emptyN,null,activePulses(mesh,mesh.mask.length));
      verify(+$('timeline').value===frame&&mesh.p.every((x,i)=>x===bent[i]),'Atelier layer jump reproduces full pose '+index+':'+frame);
    }
    verify($('nextPulseKey').disabled&&document.activeElement===$('timeline'),'last anchor returns focus to timeline');
    $('togglePulse').click();verify($('nextPulseKey').disabled&&$('prevPulseKey').disabled,'paused layer navigation off');$('togglePulse').click();
  }
  $('cancelMotion').click();verify(mesh.p.every((x,i)=>x===studyRest[i]),'Atelier exact rest restore');
  const atelierRest=encode(mesh),bowKeys=[[30,-8],[45,14],[65,-6],[95,3]];
  $('animate').click();$('joint').selectedIndex=3;$('joint').onchange();
  $('editJoint').open=true;$('editJoint').ontoggle();$('extraAxis').value='0';$('insertAxis').click();
  $('frameJoint').click();$('followJoint').click();
  verify($('includeChildren').checked&&$('followJoint').checked,'Bow camera follows unbound parent via descendants');
  for(const [frame,degrees] of bowKeys){
    $('timeline').value=frame;$('timeline').oninput();$('setKey').click();
    $('exactAngle').value=degrees;$('exactAngle').onchange();
  }
  $('timeline').value=45;$('timeline').oninput();const bowed=mesh.p.slice();$('saveMotion').click();
  const bowRig=mesh.levels[0].rig;
  verify(bowRig.joints.length===25&&JSON.stringify(bowRig.joints[3][5])===JSON.stringify(bowKeys),'Bow keys persist alongside Head');
  const bowReturn=importGLB(animatedGLB(mesh,clay,bowRig));
  poseRig(bowReturn.levels[0].rig,45,bowReturn.p,bent,emptyN,emptyN,null,activePulses(bowReturn,bowReturn.mask.length));
  verify(bowed.every((v,i)=>Math.abs(v-bent[i])<1e-6)&&bowReturn.levels[0].layers.length===4,'Bow GLB restores blink, nod and flutter');
  const bowBytes=new Uint8Array(animatedGLB(mesh,clay,bowRig));
  $('undo').click();verify(encode(mesh)===atelierRest,'undo Bow restores exact Atelier project');
  $('newMesh').click();verify(!!$('bowExample'),'Bow preset in New');$('bowExample').click();
  const quickBow=new Uint8Array(animatedGLB(mesh,clay,mesh.levels[0].rig));
  verify(quickBow.length===bowBytes.length&&quickBow.every((v,i)=>v===bowBytes[i]),'one-click Bow matches hand-authored GLB');
  $('animate').click();$('timeline').value=45;$('timeline').oninput();
  verify(bowed.every((v,i)=>v===mesh.p[i]),'Bow preset exact posed preview');$('cancelMotion').click();
  const beforeDense=encode(mesh);
  $('islandShape').click();$('partNumber').value=87;$('partNumber').oninput();
  $('refinePart').click();$('refinePart').click();
  verify(mesh.mask.length===71700&&mesh.faces.length===142172*3,'dense Bow second face split: '+mesh.mask.length);
  verify(!$('refinePart').disabled&&!$('divide').disabled&&$('capacity').textContent.includes((MAX_POINTS-71700).toLocaleString()),'dense remaining capacity and third face split');
  const denseText=encode(mesh),denseRest=mesh.p.slice();
  verify(encode(decode(denseText))===denseText,'dense three-level Bow exact project');
  $('refinePart').click();
  verify(mesh.mask.length===163860&&mesh.faces.length===326492*3&&mesh.level===3,'four-level portrait '+mesh.mask.length);
  $('undo').click();verify(encode(mesh)===denseText,'undo third face split');
  $('animate').click();$('timeline').value=45;$('timeline').oninput();
  verify(bowed.every((v,i)=>Math.abs(v-mesh.p[i])<1e-6),'dense Bow retains original animated points');
  renderModel(rotation,[1,1,0,0],true);
  const denseGPU=new Float32Array(mesh.p.length);gl.bindBuffer(gl.ARRAY_BUFFER,buffers[0]);gl.getBufferSubData(gl.ARRAY_BUFFER,0,denseGPU);
  verify(denseGPU.every((v,i)=>v===mesh.p[i]),'dense posed WebGL buffer');$('cancelMotion').click();
  $('undo').click();$('undo').click();verify(encode(mesh)===beforeDense,'undo both dense splits');
  $('maskShapes').firstElementChild.click();$('brushes').firstElementChild.click();
  $('newMesh').click();verify(!!$('denseBowExample'),'direct Dense Bow preset');$('denseBowExample').click();
  verify(encode(mesh)===denseText&&document.activeElement===canvas,'one step Dense Bow matches two manual splits with canvas focus');
  $('animate').click();
  for(const frame of [30,45,48,54,59,65,95]){
    $('timeline').value=frame;$('timeline').oninput();renderModel(rotation,[1,1,0,0],true);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffers[0]);gl.getBufferSubData(gl.ARRAY_BUFFER,0,denseGPU);
    verify(denseGPU.every((v,i)=>v===mesh.p[i]),'Dense Bow buffer at '+frame);
    verify(denseGPU.some((v,i)=>i>=42900*3&&v!==denseRest[i]),'refined face motion at '+frame);
  }
  $('cancelMotion').click();$('undo').click();verify(encode(mesh)===beforeDense,'undo direct Dense Bow in one step');
  $('newMesh').click();verify(!!$('turnExample'),'Turn study in New');$('turnExample').click();
  const turnRig=mesh.levels[0].rig,turnRest=mesh.p.slice();
  verify(turnRig.joints.length===26&&turnRig.hinges.slice(3,6).map(h=>h[0]).join()==='0,2,1'&&turnRig.joints[5][1]===4&&turnRig.joints[4][1]===3,'nested X Z Y head controls');
  verify(turnRest.every((v,i)=>v===denseRest[i]),'Turn keeps Bow rest positions');
  $('animate').click();$('timeline').value=45;$('timeline').oninput();
  const faceIDs=islandPatch(mesh,86).vertices;
  verify(faceIDs.some(v=>Math.abs(mesh.p[v*3]-bowed[v*3])>.01),'roll offsets tilted face');
  verify(islandPatch(mesh,4).vertices.every(v=>mesh.p[v*3]===bowed[v*3]),'turn leaves supporting boot alone');
  $('cancelMotion').click();const turnProject=encode(mesh);
  verify(!$('divide').disabled,'whole Turn split available');$('divide').click();
  verify(mesh.mask.length===169758&&mesh.faces.length===338288*3,'full Turn split '+mesh.mask.length);
  const fullTurn=encode(mesh),restTurn=mesh.p.slice();
  verify(encode(decode(fullTurn))===fullTurn&&mesh.levels[0].layers.length===4,'full Turn editable project');
  const fullMotion=animatedGLB(mesh,clay,mesh.levels[0].rig);
  verify(fullMotion.byteLength<=MAX_FILE_BYTES&&importGLB(fullMotion).mask.length===169758,'full Turn motion fits import budget: '+fullMotion.byteLength);
  const jsonBytes=new DataView(fullMotion).getUint32(12,true),layout=JSON.parse(new TextDecoder().decode(new Uint8Array(fullMotion,20,jsonBytes)));
  const targets=layout.meshes[0].primitives[0].targets;
  for(const target of targets)for(const id of [target.POSITION,target.NORMAL]){
    const a=layout.accessors[id];verify(a.count===169758&&a.sparse?.count>0&&a.sparse.count<a.count&&a.sparse.indices.componentType===5125,'sparse full Turn morph');
  }
  const damaged=fullMotion.slice(0),values=layout.accessors[targets[0].NORMAL].sparse.values;
  new Uint8Array(damaged)[28+jsonBytes+layout.bufferViews[values.bufferView].byteOffset]^=1;
  let staleMorph=false;try{importGLB(damaged)}catch(e){staleMorph=e.message.includes('animation no longer matches')}
  verify(staleMorph,'reject changed sparse normal bytes');
  $('animate').click();$('timeline').value=65;$('timeline').oninput();renderModel(rotation,[1,1,0,0],true);
  const turnGPU=new Float32Array(mesh.p.length);gl.bindBuffer(gl.ARRAY_BUFFER,buffers[0]);gl.getBufferSubData(gl.ARRAY_BUFFER,0,turnGPU);
  verify(turnGPU.every((x,i)=>x===mesh.p[i])&&turnGPU.some((v,i)=>i>=150000*3&&v!==restTurn[i]),'animated Turn above 150k');
  const replayRAF=window.requestAnimationFrame,originalDownload=download;
  let replayTick,exported;
  try{
    performance.now=()=>1000;window.requestAnimationFrame=fn=>{replayTick=fn;return 0};
    $('loopOut').click();$('timeline').value=32;$('timeline').oninput();$('loopIn').click();
    $('playDirection').value='bounce';$('playDirection').onchange();
    verify($('previewLoop').querySelector('summary').textContent.includes('Back and forth')&&$('playMotion').getAttribute('aria-describedby')==='loopStatus','loop mode visible and announced when collapsed');
    $('playMotion').click();
    const frame32=mesh.p.slice();
    // While it plays, the graphics card moves the points and these stay put.
    for(const [step,frame] of [[13,45],[33,65],[53,45],[66,32]]){
      replayTick(1001+step*1000/30);renderModel(rotation,[1,1,0,0],true);
      verify(+$('timeline').value===frame&&playback.on&&mesh.p.every((x,i)=>x===frame32[i]),'Full Turn round trip '+step);
    }
    replayTick(1001+13*1000/30);$('playMotion').click();renderModel(rotation,[1,1,0,0],true);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffers[0]);gl.getBufferSubData(gl.ARRAY_BUFFER,0,turnGPU);
    verify(!playback.on&&+$('timeline').value===45&&mesh.p.some((x,i)=>x!==frame32[i])&&turnGPU.every((x,i)=>x===mesh.p[i]),'pausing brings the exact pose back to every tool');
    download=(name,data)=>exported=new Uint8Array(data);$('exportMotion').click();
    const original=new Uint8Array(fullMotion);
    verify(exported?.length===original.length&&exported.every((x,i)=>x===original[i]),'bounce preview leaves exported clip unchanged');
  }finally{window.requestAnimationFrame=replayRAF;delete performance.now;download=originalDownload}
  $('cancelMotion').click();
  const turnRect=canvas.getBoundingClientRect(),turnTap={pointerId:-1,button:0,preventDefault(){},
    clientX:turnRect.left+turnRect.width/2+scale*29/246,clientY:turnRect.top+turnRect.height/2-scale*174/246};
  const savedRadius=radius();$('radius').value=8;sliders();
  $('brushes').children[1].click();$('contactForce').value=50;applyInputOptions(false);
  let halfTurn;
  for(const pointerType of ['pen','mouse','touch']){
    const tap={...turnTap,pointerType,pressure:pointerType==='pen' ? .5 : 1},lift={...tap,clientY:tap.clientY-8};
    // Direct handler calls have no browser-owned pointer to capture.
    canvas.setPointerCapture=()=>{};
    try{canvas.onpointerdown(tap)}finally{delete canvas.setPointerCapture}
    verify(drag.partPatch&&drag.patch.vertices.length<drag.partPatch.vertices.length,'localized part Move '+drag.patch?.vertices.length+'/'+drag.partPatch?.vertices.length);
    canvas.onpointermove(lift);canvas.onpointerup({...lift,type:'pointerup'});
    const checkN=new Float32Array(n.length);normals(mesh,checkN);
    verify(checkN.every((v,i)=>v===n[i]),'part Move exact normals '+pointerType);
    halfTurn??=mesh.p.slice();
    verify(mesh.p.some((x,i)=>i>=42900*3&&x!==restTurn[i])&&mesh.p.every((x,i)=>x===halfTurn[i]),'half-strength face Move '+pointerType);
    $('undo').click();verify(mesh.p.every((x,i)=>x===restTurn[i]),'undo full Turn Move '+pointerType);
  }
  $('contactForce').value=100;applyInputOptions(false);$('brushes').firstElementChild.click();
  const fineTip={...turnTap,pointerType:'keyboard'};canvas.onpointerdown(fineTip);
  verify(drag.partPatch&&drag.edits,'localized part Standard');
  canvas.onpointermove({...fineTip,clientX:fineTip.clientX+6});
  const rebuiltN=new Float32Array(n.length);normals(mesh,rebuiltN);
  verify(mesh.p.some((v,i)=>v!==restTurn[i])&&n.every((x,i)=>x===rebuiltN[i]),'part Standard exact normals');
  canvas.onpointercancel({...fineTip,type:'pointercancel'});$('radius').value=savedRadius;sliders();
  $('undo').click();verify(encode(mesh)===turnProject,'undo Turn refinement');
  $('newMesh').click();verify(!!$('filigreeExample'),'Filigree in New');$('filigreeExample').click();
  const jewels=mesh.levels[0].rig,filigreeRest=mesh.p.slice();
  verify(jewels.joints.length===28&&jewels.joints.slice(26).every(j=>j[1]===5&&j[5].length===6),'paired head ornaments');
  verify(turnRest.every((v,i)=>v===filigreeRest[i])&&mesh.mask.length>42900&&meshIslands(mesh).groups.length>307,'original rest prefix and appended details');
  verify(encode(decode(encode(mesh)))===encode(mesh),'Filigree editable return');
  $('animate').click();$('timeline').value=45;$('timeline').oninput();
  for(const id of [26,27]){
    const ids=jointVertices(jewels.runs,mesh.mask.length,jewels.joints.map((_,i)=>i===id));
    const neutral=structuredClone(jewels);neutral.joints[id][5]=[[45,0]];
    const fixed=filigreeRest.slice(),zero=new Float32Array();poseRig(neutral,45,filigreeRest,fixed,zero,zero,mesh.faces,preview.pulses);
    verify(ids.length===662&&ids.every(v=>(id===26?-1:1)*(filigreeRest[3*v]*246+197-227)>25),'only same-side chains bound '+id+': '+ids.length);
    verify(ids.some(v=>Math.abs(fixed[v*3]-mesh.p[v*3])>.002),'ornament independent travel '+id);
    verify(faceIDs.every(v=>fixed[3*v]===mesh.p[3*v]),'ornament does not bend face '+id);
  }
  $('cancelMotion').click();$('undo').click();verify(encode(mesh)===turnProject,'undo Filigree restores Turn');
  $('undo').click();verify(encode(mesh)===beforeDense,'undo Turn restores Bow');
  $('undo').click();verify(encode(mesh)===atelierRest,'undo preset restores Atelier');
  $('undo').click();verify(start===encode(mesh),'undo Atelier');
  $('newMesh').click();verify(!!$('kingfisherExample'),'Kingfisher example');$('kingfisherExample').click();
  const ornament=mesh.levels[0].rig,wingRest=mesh.p.slice();
  verify(ornament.joints.length===23&&ornament.joints.slice(21).every(j=>j[1]===3&&j[5].length>=5),'keyed head ornaments');
  verify(meshIslands(mesh).groups.length>310&&mesh.levels[0].layers.length===2,'ornament geometry and facial tracks');
  $('animate').click();$('timeline').value=30;$('timeline').oninput();
  verify(mesh.p.slice(33222*3).some((x,i)=>x!==wingRest[33222*3+i]),'ornament motion');
  $('cancelMotion').click();$('undo').click();verify(start===encode(mesh),'undo Kingfisher');
  $('newMesh').click();verify(!!$('expressionExample'),'facial animation example');$('expressionExample').click();
  const coarseGlance=encode(mesh);
  verify(!$('divide').disabled&&$('capacity').textContent.includes((261136).toLocaleString()),'global Glance triangle forecast');$('divide').click();
  verify(mesh.mask.length===131148&&mesh.faces.length===261136*3,'full Glance counts '+mesh.mask.length);
  verify(!$('divide').disabled&&partCapacity(mesh,86)&&$('capacity').textContent.includes((261136*4).toLocaleString()),'Glance has room for another split');
  const fineGlance=encode(mesh);
  verify(encode(decode(fineGlance))===fineGlance,'full Glance exact project');
  $('animate').click();$('timeline').value=45;$('timeline').oninput();renderModel(rotation,[1,1,0,0],true);
  const largePose=mesh.p.slice();gl.bindBuffer(gl.ARRAY_BUFFER,buffers[0]);
  const readback=new Float32Array(largePose.length);gl.getBufferSubData(gl.ARRAY_BUFFER,0,readback);
  verify(readback.every((v,i)=>v===largePose[i]),'full Glance animated GPU buffer');$('cancelMotion').click();
  verify(mesh.p.some((v,i)=>i>3*100000&&largePose[i]!==v),'fine vertices above 100k actually move');
  const largeRect=canvas.getBoundingClientRect(),largeTap={pointerId:-1,button:0,pointerType:'keyboard',preventDefault(){},
    clientX:largeRect.left+largeRect.width/2+scale*29/246,clientY:largeRect.top+largeRect.height/2-scale*174/246};
  const largeRest=mesh.p.slice();
  $('brushes').children[1].click();canvas.onpointerdown(largeTap);
  const lifted={...largeTap,clientY:largeTap.clientY-7};
  canvas.onpointermove(lifted);canvas.onpointerup({...lifted,type:'pointerup'});
  verify(mesh.p.some((v,i)=>i>=33222*3&&v!==largeRest[i]),'full Glance Move reaches new face points');
  const largeNormals=new Float32Array(n.length);normals(mesh,largeNormals);
  verify(n.every((x,i)=>x===largeNormals[i]),'full Glance Move matches full normal rebuild');
  $('undo').click();verify(encode(mesh)===fineGlance,'undo full Glance Move');$('brushes').firstElementChild.click();
  $('undo').click();verify(encode(mesh)===coarseGlance,'undo whole Glance split');
  const expressiveRig=mesh.levels[0].rig,faceRest=mesh.p.slice();
  verify(faceRest.every((x,i)=>x===wingRest[i]),'unchanged Glance rest points');
  verify(expressiveRig.joints.length===21&&expressiveRig.joints.slice(17).every(j=>j[1]===3&&j[5].length>=4),'four animated facial tracks');
  $('animate').click();$('joint').selectedIndex=17;$('joint').onchange();$('timeline').value=30;$('timeline').oninput();
  verify(!!$('pulseLayer'),'animate sculpt layer selector');
  verify($('pulseLayer').value==='0'&&mesh.levels[0].layers[0].name==='Smile','Glance mouth animation');
  const smiling=mesh.p.slice(),mouth=new Set(mesh.levels[0].layers[0].delta.filter((_,i)=>i%4===0));
  verify(!!$('togglePulse')&&mesh.levels[0].layers[1]?.name==='Blink','independent Blink and Smile controls');
  $('togglePulse').click();
  verify(smiling.some((x,i)=>x!==mesh.p[i])&&smiling.every((x,i)=>x===mesh.p[i]||mouth.has(Math.floor(i/3))),'only mouth moves on pulse');
  $('togglePulse').click();$('pulseFrame').value=30;$('pulseFrame').onchange();
  verify($('pulseAmount').value==='100'&&mesh.p.some((x,i)=>x!==smiling[i]),'retime smile peak');
  $('pulseLayer').value=1;$('pulseLayer').onchange();
  verify(+$('pulseStart').value===39&&+$('pulseEnd').value===51&&+$('pulseFrame').value===45,'bounded blink interval');
  $('timeline').value=45;$('timeline').oninput();const closedEyes=mesh.p.slice();
  $('togglePulse').click();const blinkIds=new Set(mesh.levels[0].layers[1].delta.filter((_,i)=>i%4===0));
  verify(mesh.p.some((v,i)=>v!==closedEyes[i])&&mesh.p.every((v,i)=>v===closedEyes[i]||blinkIds.has(Math.floor(i/3))),'disable blink without losing smile');
  $('togglePulse').click();verify(mesh.p.every((v,i)=>v===closedEyes[i]),'toggle restores blink timing');
  const accents=meshIslands(mesh).groups.filter(g=>mesh.paint[g[0]*4]===255&&mesh.paint[g[0]*4+1]===206&&mesh.paint[g[0]*4+2]===244);
  verify(accents.length===2&&accents.every(g=>g.every(v=>blinkIds.has(v)&&blinkIds.has(v+g.length))),'lower eye glints and outer lashes follow blink');
  verify(!!$('pulseKey')&&!!$('setPulseKey'),'independent morph keys');
  verify(!!$('nextPulseKey')&&!!$('prevPulseKey'),'navigate layer keys');
  const keyedFace=JSON.stringify(mesh.levels[0].layers);
  $('timeline').value=0;$('timeline').oninput();
  for(const frame of [39,45,51,55,59,64]){
    $('nextPulseKey').click();verify(+$('timeline').value===frame,'next Blink anchor or key '+frame);
  }
  verify($('nextPulseKey').disabled&&JSON.stringify(mesh.levels[0].layers)===keyedFace,'last layer key stops without changing rest project');
  $('prevPulseKey').click();verify(+$('timeline').value===59,'return to second blink');
  $('timeline').value=59;$('timeline').oninput();const secondBlink=mesh.p.slice();
  verify(+$('pulseKey').value===85&&!$('removePulseKey').disabled,'second blink at 85 percent');
  $('removePulseKey').click();verify($('removePulseKey').disabled&&mesh.p.some((v,i)=>v!==secondBlink[i]),'remove second blink');
  $('pulseKey').value=85;$('setPulseKey').click();verify(mesh.p.every((v,i)=>v===secondBlink[i]),'restore second blink');
  $('timeline').value=45;$('timeline').oninput();verify($('setPulseKey').disabled,'protect peak frame');
  $('pulseStart').value=45;$('pulseStart').onchange();verify($('pulseHint').textContent.includes('before')&&mesh.p.every((v,i)=>v===closedEyes[i]),'invalid interval preserves pose');
  const originalNormals=normals;let globalRebuilds=0;
  try{
    normals=(m,out,patch)=>{if(!patch)globalRebuilds++;return originalNormals(m,out,patch)};
    for(const frame of [23,30]){$('timeline').value=frame;$('timeline').oninput()}
  }finally{normals=originalNormals}
  verify(!globalRebuilds,'pulse reuses localized normals');
  const faceNormals=new Float32Array(n.length);normals(mesh,faceNormals);
  verify(n.every((v,i)=>Math.abs(v-faceNormals[i])<.001),'Smile normals match full rebuild');
  verify(!!$('exactAngle'),'numeric key angle');const glancePose=mesh.p.slice();
  $('exactAngle').value='7.125';$('exactAngle').onchange();
  verify($('swingValue').value==='7.125°'&&mesh.p.some((v,i)=>v!==glancePose[i]),'precise angle not rounded to slider step');
  const changedEye=mesh.p.slice();verify(changedEye.every((v,i)=>v===glancePose[i]||partJoint(expressiveRig,Math.floor(i/3))===17),'gaze edit isolated');
  $('exactAngle').value='181';$('exactAngle').onchange();verify(mesh.p.every((v,i)=>v===changedEye[i]),'reject invalid angle');
  $('timeline').value=31;$('timeline').oninput();verify($('exactAngle').disabled,'numeric editing only on keys');
  $('saveMotion').click();const editedFace=decode(encode(mesh));
  verify(jointAngle(editedFace.levels[0].rig.joints[17],30)===7.125&&editedFace.p.every((v,i)=>v===faceRest[i]),'facial project and rest');
  const faceClip=importGLB(animatedGLB(editedFace,clay,editedFace.levels[0].rig));
  verify(JSON.stringify(faceClip.levels[0].layers[1].pulse)==='[45,1,39,51,[[55,0],[59,0.85],[64,0]]]','bounded blink GLB return');
  verify(faceClip.levels[0].layers[0].pulse.join()==='30,1','editable morph GLB return');
  verify(faceClip.levels[0].rig.joints.length===21&&jointAngle(faceClip.levels[0].rig.joints[17],30)===7.125,'facial GLB');
  $('undo').click();$('undo').click();verify(encode(mesh)===start,'undo face study');
  $('newMesh').click();$('figureExample').click();
  verify(mesh.p.every((v,i)=>v===faceRest[i]),'expression variant preserves default rest geometry');
  const text=encode(mesh),rig=mesh.levels[0].rig,rest=mesh.p.slice();
  verify(partLock&&symmetry.matrices.length===1,'asymmetric figure starts with isolated brush');
  const cheeks=meshIslands(mesh).groups.find(g=>g.length>900&&partJoint(rig,g[0])===3&&mesh.paint[4*g[0]]===255);
  verify(meshIslands(mesh).groups.filter(g=>partJoint(rig,g[0])===3&&new Set(g.map(v=>mesh.paint[4*v+2])).size>=8).length>=3,'both irises have graduated pigment');
  verify(meshIslands(mesh).groups.filter(g=>partJoint(rig,g[0])===3&&mesh.paint[g[0]*4]>145&&mesh.paint[g[0]*4+2]<145&&new Set(g.map(v=>mesh.paint[4*v])).size>=6).length>=2,'graduated twin hair ornaments');
  verify(cheeks.some(v=>Math.abs(mesh.p[v*3]*246+197-226)<2&&Math.abs(250-mesh.p[v*3+1]*246-77)<2&&mesh.p[v*3+2]*246>35),'modeled nose bridge on face');
  verify(cheeks&&new Set(cheeks.map(v=>mesh.paint[4*v+1])).size>=12,'continuous cheek pigment on the face itself');
  $('islandShape').click();$('partNumber').value=87;$('partNumber').oninput();
  verify(!!$('refinePart')&&!$('refinePart').disabled,'refine one figure component');
  const faceTriangles=islandPatch(mesh,86).offsets.length;
  $('refinePart').click();
  verify(mesh.level===1&&mesh.faces.length===65284*3+faceTriangles*9&&mesh.mask.length>33222,'local face resolution');
  verify(meshIslands(mesh).groups.length===290&&mesh.levels[0].rig.joints.length===17&&mesh.p.slice(0,rest.length).every((v,i)=>v===rest[i]),'unchanged figure rest prefix and rig');
  verify(encode(decode(encode(mesh)))===encode(mesh)&&document.activeElement===$('partNumber'),'refined project return and focus');
  $('undo').click();verify(encode(mesh)===text,'undo local face subdivision');$('maskShapes').firstElementChild.click();$('brushes').firstElementChild.click();
  const rect=canvas.getBoundingClientRect(),tap={pointerId:-1,button:0,pointerType:'keyboard',preventDefault(){},
    clientX:rect.left+rect.width/2+scale*(226-197)/246,clientY:rect.top+rect.height/2-scale*(250-76)/246};
  $('historyMode').click();verify(!!$('recordStroke'),'direct stroke layer control');
  $('recordStroke').click();verify(document.activeElement===canvas&&$('recordStroke').getAttribute('aria-pressed')==='true','arm next stroke with canvas focus');
  canvas.onpointerdown(tap);canvas.onpointerup({...tap,type:'pointerup'});
  const captured=decode(encode(mesh)),recorded=captured.levels[0].layers[0];
  verify(recorded.amount===1&&recorded.delta.length>0&&$('recordStroke').getAttribute('aria-pressed')==='false','one-shot geometry recording');
  adjustLayer(captured,0,0);verify(captured.p.every((v,i)=>Math.abs(v-rest[i])<1e-6),'recorded face fades to rest');
  $('undo').click();verify(!mesh.levels[0].layers&&mesh.p.every((v,i)=>v===rest[i]),'undo direct layer and stroke together');
  $('recordStroke').click();canvas.onpointerdown(tap);canvas.onpointercancel({...tap,type:'pointercancel'});
  verify(!mesh.levels[0].layers&&$('recordStroke').getAttribute('aria-pressed')==='false','cancel recording without orphan layer');
  verify([11,12].every(id=>meshIslands(mesh).groups.some(g=>partJoint(rig,g[0])===id&&new Set(g.map(v=>mesh.paint[v*4+1])).size>=6)),'graduated pendant enamel');
  verify(!!$('recordSeries'),'multi-stroke recording control');
  $('brushes').children[1].click();$('connectedMove').click();$('edgeDistance').click();
  canvas.onpointerdown(tap);const facePick=drag.ids;
  verify(drag.edgeDistance&&drag.pathLengths.every(d=>d>=0&&d<drag.fixedRadius),'cheek paths bounded by Move radius');
  verify(drag.connected&&facePick.length>0&&facePick.every(v=>cheeks.includes(v)),'connected pull follows picked cheek and excludes floating features');
  canvas.onpointermove({...tap,clientY:tap.clientY-6});verify(mesh.p.some((v,i)=>v!==rest[i]),'connected facial sculpt preview');
  canvas.onpointercancel({...tap,type:'pointercancel'});$('connectedMove').click();$('brushes').firstElementChild.click();
  verify(encode(mesh)===text,'cancel connected face study');
  verify(!!$('surfaceStroke'),'connected freehand brushes');$('surfaceStroke').click();$('stayOnPart').click();
  const cheekSet=new Set(cheeks);
  for(const button of $('brushes').children){
    const tool=button.textContent;if(['Stamp','Move'].includes(tool))continue;
    button.click();const field=tool==='Paint'?'paint':tool==='Mask'?'mask':'p',saved=mesh[field].slice(),width=field==='paint'?4:field==='mask'?1:3;
    canvas.onpointerdown(tap);canvas.onpointermove({...tap,clientY:tap.clientY+5});
    verify(drag?.indexForStroke?.owner&&mesh[field].some((v,i)=>v!==saved[i])&&mesh[field].every((v,i)=>v===saved[i]||cheekSet.has(Math.floor(i/width))),tool+' follows cheek without Stay on part');
    canvas.onpointercancel({...tap,type:'pointercancel'});
  }
  $('brushes').firstElementChild.click();$('stayOnPart').click();$('surfaceStroke').click();
  verify(encode(mesh)===text,'cancel freehand cheek studies');$('historyMode').click();
  $('recordSeries').click();
  const faceDab=dx=>{const point={...tap,clientX:tap.clientX+dx};canvas.onpointerdown(point);canvas.onpointerup({...point,type:'pointerup'})};
  faceDab(0);const firstPass=encode(mesh);
  faceDab(3);const secondPass=encode(mesh),decodeSeries=decode(secondPass);
  verify(firstPass!==secondPass&&mesh.levels[0].layers.length===1&&$('recordSeries').getAttribute('aria-pressed')==='true','two strokes share one slider');
  $('recordSeries').click();const series=decode(secondPass);adjustLayer(series,0,0);
  verify(series.p.every((v,i)=>Math.abs(v-rest[i])<1e-6),'combined strokes fade to rest');
  $('sculptLayers').firstElementChild.click();verify(!!$('layerName'),'rename layer control');
  const renameTo=value=>{$('layerName').value=value;$('layerName').oninput()};
  renameTo('  ');verify($('applyMix').disabled,'reject blank layer label');
  renameTo('Nose · 鼻');$('applyMix').click();
  verify(decode(encode(mesh)).levels[0].layers[0].name==='Nose · 鼻'&&mesh.p.every((v,i)=>v===decodeSeries.p[i]),'rename without displacement');
  $('undo').click();verify(encode(mesh)===secondPass,'undo rename');
  const fractional=snapshot(mesh);adjustLayer(fractional,0,.625);install(fractional);
  const exactFraction=encode(mesh);$('sculptLayers').firstElementChild.click();
  verify(encode(mesh)===exactFraction&&$('applyMix').disabled,'opening 62.5% layer never rounds geometry');
  $('cancelMix').click();
  const visibility=()=>$('sculptLayers').querySelector('.layerVisibility');
  verify(!!visibility(),'independent visibility control');visibility().click();
  verify(document.activeElement===visibility()&&visibility().textContent==='Show'&&mesh.p.every((v,i)=>Math.abs(v-rest[i])<1e-6),'hide fractional layer and keep focus');
  const muted=decode(encode(mesh));verify(muted.levels[0].layers[0].restoreAmount===.625,'remember precise hidden amount');
  const referenceFraction=decode(exactFraction);
  install(muted);visibility().click();verify(mesh.p.every((v,i)=>Math.abs(v-referenceFraction.p[i])<1e-6)&&mesh.levels[0].layers[0].amount===.625,'restore after project return');
  $('undo').click();$('undo').click();verify(encode(mesh)===exactFraction,'undo visibility twice');
  install(decodeSeries);$('sculptLayers').firstElementChild.click();verify(!!$('resumeLayer'),'resume layer control');$('resumeLayer').click();
  verify(document.activeElement===canvas&&$('recordSeries').getAttribute('aria-pressed')==='true','resume with canvas focus');
  faceDab(-3);$('recordSeries').click();verify(mesh.levels[0].layers.length===1&&encode(mesh)!==secondPass,'resume existing recorded geometry');
  $('undo').click();verify(encode(mesh)===secondPass,'undo resumed stroke');
  verify(meshIslands(mesh).groups.some(g=>partJoint(rig,g[0])===8&&mesh.paint[g[0]*4+1]<80&&new Set(g.map(v=>mesh.paint[4*v])).size>=6),'graduated lacquered staff');
  $('undo').click();verify(encode(mesh)===firstPass,'undo one recorded stroke');
  $('undo').click();verify(!mesh.levels[0].layers,'undo complete series');
  verify(meshIslands(mesh).groups.filter(g=>partJoint(rig,g[0])===2&&mesh.paint[g[0]*4]<160&&new Set(g.map(v=>mesh.paint[v*4+1])).size>=6).length>=2,'torso enamel detail');
  $('pinName').value='Before nose study';$('pinMesh').click();
  canvas.onpointerdown(tap);
  const target=new Set(drag.partPatch.vertices);
  canvas.onpointerup({...tap,type:'pointerup'});
  verify(mesh.p.some((v,i)=>v!==rest[i])&&mesh.p.every((v,i)=>v===rest[i]||target.has(Math.floor(i/3))),'brush isolates one facial part');
  verify(decode(encode(mesh)).levels[0].rig.joints.length===rig.joints.length,'sculpt retains rig');
  const fullStudy=mesh.p.slice();$('pins').querySelector('.mixPin').click();
  verify($('mixDialog').open,'mix live facial brush with rest');
  $('mixAmount').value=35;$('mixAmount').oninput();$('applyMix').click();
  verify(mesh.p.every((v,i)=>v===Math.fround(fullStudy[i]+.35*(rest[i]-fullStudy[i]))),'35 percent face pin across all points');
  verify(mesh.levels[0].rig===rig&&mesh.paint.every((v,i)=>v===pins[0].data.paint[i]),'mix leaves animation and paint untouched');
  $('undo').click();verify(mesh.p.every((v,i)=>v===fullStudy[i]),'undo mix independently of stroke');
  verify(!!$('keepLayer'),'persistent sculpt layer control');
  $('pins').querySelector('.mixPin').click();$('mixAmount').value=35;$('mixAmount').oninput();$('keepLayer').click();
  const layeredText=encode(mesh),layered=decode(layeredText);
  verify(layered.levels[0].layers[0].amount===.35&&encode(layered)===layeredText,'face layer project round trip');
  verify(layered.levels[0].layers[0].delta.length<mesh.p.length,'sparse facial layer');
  $('sculptLayers').querySelector('button').click();$('mixAmount').value=100;$('mixAmount').oninput();$('applyMix').click();
  verify(mesh.p.every((v,i)=>Math.abs(v-rest[i])<1e-6)&&mesh.levels[0].rig===rig,'adjust saved layer without replacing rig');
  $('undo').click();verify(encode(mesh)===layeredText,'undo layer slider');
  verify(!!$('bakeLayer'),'individual layer bake control');
  $('sculptLayers').firstElementChild.click();$('mixAmount').value=70;$('mixAmount').oninput();const bakedSurface=mesh.p.slice();$('bakeLayer').click();
  verify(!mesh.levels[0].layers&&mesh.p.every((v,i)=>v===bakedSurface[i])&&document.activeElement===$('pinName'),'bake displayed strength and focus');
  $('undo').click();verify(encode(mesh)===layeredText,'undo individual bake');
  const facialPiece=extractPart(mesh,meshIslands(mesh).labels[cheeks[0]]);
  verify(facialPiece.levels[0].layers?.[0].amount===.35,'extracted face keeps sculpt layer');
  const fineFace=subdivide(facialPiece);
  verify(fineFace.levels[0].layers[0].delta.length>facialPiece.levels[0].layers[0].delta.length&&fineFace.levels[0].rig.joints.length===17,'refined face keeps layers and rig');
  $('flattenLayers').click();verify(!mesh.levels[0].layers&&mesh.p.every((v,i)=>v===layered.p[i]),'flatten preserves evaluated coordinates');
  $('undo').click();$('undo').click();verify(mesh.p.every((v,i)=>v===fullStudy[i]),'undo layer creation');
  $('pins').querySelector('button:last-child').click();$('sculptMode').click();
  $('undo').click();verify(encode(mesh)===text,'sculpt undo');
  $('stampBrush').click();
  for(const button of $('stampModes').children){
    button.click();canvas.onpointerdown(tap);
    let wholeCopies=0;const buffers=[mesh.p,mesh.mask,mesh.paint];
    for(const array of buffers)array.set=function(src,...args){if(src.length===this.length)wholeCopies++;return this.constructor.prototype.set.call(this,src,...args)};
    try{canvas.onpointermove({...tap,clientX:tap.clientX+42})}finally{for(const array of buffers)delete array.set}
    verify(!wholeCopies,'isolated stamp avoids full buffer restores '+button.textContent);
    const imprint=encode(mesh);
    canvas.onpointermove({...tap,clientX:tap.clientX+85});
    canvas.onpointermove({...tap,clientX:tap.clientX+42});
    verify(imprint!==text&&encode(mesh)===imprint,'stamp retrace is exact '+button.textContent);
    canvas.onpointercancel({...tap,type:'pointercancel'});verify(encode(mesh)===text,'isolated stamp cancellation');
  }
  $('stampModes').firstElementChild.click();$('brushes').firstElementChild.click();
  const jointCount=rig.joints.length;
  verify(rig.hinges[4][2]===.3&&rig.hinges[5][2]===.3,'feathered twin tails');
  $('animate').click();$('joint').selectedIndex=0;$('joint').onchange();verify($('blendRadius').disabled,'roots cannot blend');
  $('joint').selectedIndex=4;$('joint').onchange();$('timeline').value=39;$('timeline').oninput();
  verify(!$('followLabel').getClientRects().length,'no orphan follow label outside close-up');
  const feathered=mesh.p.slice();verify(+$('blendRadius').value===.3&&!$('blendRadius').disabled,'read blend radius');
  $('blendRadius').value=-1;$('blendRadius').onchange();verify(+$('blendRadius').value===.3&&mesh.p.every((v,i)=>v===feathered[i]),'invalid radius restored without posing');
  $('blendRadius').value=0;$('blendRadius').onchange();
  verify(mesh.p.some((v,i)=>Math.abs(v-feathered[i])>.001),'rigid comparison changes current pose');
  $('saveMotion').click();verify(decode(encode(mesh)).levels[0].rig.hinges[4].length===2,'disable blending restores legacy hinge');
  $('undo').click();verify(encode(mesh)===text,'undo feather change');
  verify(!!$('maskBlend'),'mask to bone weights control');
  const ribbonIds=jointVertices(rig.runs,mesh.weights.length,{4:true}),paintedId=ribbonIds[6];
  mesh.weights[paintedId]=.5;const weightText=encode(mesh);
  $('animate').click();$('joint').selectedIndex=4;$('joint').onchange();$('timeline').value=39;$('timeline').oninput();
  $('maskBlend').click();verify($('blendInfo').textContent.includes('1 point')&&+$('timeline').value===39,'weight capture count and playhead');
  verify(!!$('showInfluence'),'preview skin influence');$('showInfluence').click();
  const paintedPreview=preview.highlight;
  verify(Math.abs(paintedPreview[paintedId]-128/255)<1e-6&&paintedPreview[ribbonIds[2]]===0&&paintedPreview[0]===1,'captured weight overlay');
  $('timeline').value=71;$('timeline').oninput();verify(preview.highlight===paintedPreview,'overlay reused when scrubbing');
  $('spotlight').click();verify($('showInfluence').getAttribute('aria-pressed')==='false'&&preview.highlight[paintedId]===0,'spotlight replaces influence');
  $('saveMotion').click();const paintedRig=decode(encode(mesh)).levels[0].rig;
  verify(paintedRig.parentWeights[paintedId]===128&&paintedRig.hinges[4][2]==='mask'&&paintedRig.hinges[5][2]===.3,'painted weights persisted and isolated');
  verify(mesh.weights[paintedId]===.5,'weight capture does not clear sculpt mask');
  verify(!!$('editWeights'),'return to painted weights');
  const capturedText=encode(mesh);
  $('animate').click();$('joint').selectedIndex=4;$('joint').onchange();$('editWeights').click();
  verify(!preview&&brush==='Mask'&&maskShape==='Brush'&&document.activeElement===canvas,'resume mask painting with keyboard focus');
  verify(Math.abs(mesh.weights[paintedId]-128/255)<1e-6&&mesh.weights[0]===0,'recover painted influence, leave other joints alone');
  $('undo').click();verify(encode(mesh)===capturedText,'undo loading weights');
  $('undo').click();verify(encode(mesh)===weightText,'single undo weight painting');mesh.weights[paintedId]=0;
  verify(new Set(mesh.paint.filter((_,i)=>i%4===0&&i<4*280)).size>4,'graduated purple pedestal');
  $('animate').click();$('joint').selectedIndex=4;$('joint').onchange();$('editWeights').click();
  verify(ribbonIds.every(v=>Math.abs(mesh.weights[v]-(1-hingeWeight(mesh.p,v*3,rig.joints[4],rig.hinges[4])))<1e-6),'convert radial attachment to editable mask');
  $('undo').click();verify(encode(mesh)===text,'undo radial mask');
  const metal=jointVertices(rig.runs,mesh.mask.length,{8:true}).slice(34,68);
  verify(new Set(metal.map(v=>mesh.paint[4*v+1])).size>5,'staff cap has graduated gold');
  verify(!!$('copyMotion'),'track transfer controls');
  $('animate').click();$('joint').selectedIndex=5;$('joint').onchange();$('timeline').value=39;$('timeline').oninput();
  $('motionSource').value=4;$('invertMotion').checked=true;
  verify($('copyOffset')?.value==='0','default motion offset');
  $('copyOffset').value=24;$('copyMotion').click();
  verify($('copyResult').textContent.includes('119'),'reject shifted closing key');
  $('copyOffset').value=5;$('copyMotion').click();$('timeline').value=44;$('timeline').oninput();
  verify(+$('swing').value===-10,'delayed inverted ribbon');
  $('copyOffset').value=0;$('copyMotion').click();$('timeline').value=39;$('timeline').oninput();
  verify(+$('timeline').value===39&&+$('swing').value===-10,'opposite ribbon at same frame');
  $('swing').value=-11;$('swing').oninput();$('saveMotion').click();
  const copied=decode(encode(mesh)).levels[0].rig;
  verify(copied.joints[4][5][1][1]===10&&copied.joints[5][5][1][1]===-11,'copied keys editable independently');
  verify(copied.joints[5].slice(0,4).every((v,i)=>v===rig.joints[5][i])&&copied.joints[5][4]===-rig.joints[4][4],'transfer keeps identity parent and pivot');
  $('undo').click();verify(encode(mesh)===text,'undo transferred motion');
  const sleeve=meshIslands(mesh).groups.find(g=>partJoint(rig,g[0])===9&&new Set(g.map(v=>mesh.paint[4*v])).size>=8);
  verify(!!sleeve,'shaded mesh sleeve on glove arm');
  verify(!!$('keyCurve'),'accessible interpolation chooser');
  const curveProbe=['Test',-1,0,0,0,[[20,20],[60,-20]]];
  for(const [mode,quarter] of [['Smooth',13.75],['Linear',10],['Hold',20]]){
    const track=mode==='Smooth'?curveProbe:[...curveProbe,mode];
    verify(jointAngle(track,30)===quarter&&jointAngle(track,60)===-20&&jointAngle(track,120)===0,'interpolate '+mode);
  }
  const footwear=meshIslands(mesh).groups[4];
  verify(new Set(footwear.map(v=>mesh.paint[4*v])).size>=8,'shaded stocking and boot profile');
  verify(!!$('editParent'),'edit existing joint controls');
  verify([15,16].every(id=>rig.joints[id]?.[1]===10&&rig.joints[id][5].length>=4),'independent mid and low ink arcs');
  $('animate').click();$('joint').selectedIndex=15;$('joint').onchange();$('editJoint').open=true;$('editJoint').ontoggle();
  $('timeline').value=33;$('timeline').oninput();const linkedPose=mesh.p.slice();
  verify($('editParent').options.length===16&&$('editParent').value==='10','only earlier parents or root');
  $('showRig').click();const bones=$('bones'),priorEdges=bones.querySelectorAll('line').length;
  $('editName').value='   ';$('editParent').value='-1';$('applyJoint').click();
  verify($('editResult').textContent&&mesh.p.every((v,i)=>v===linkedPose[i]),'blank name rejects parent change atomically');
  $('editName').value='Ink · 弧';$('applyJoint').click();
  verify(bones.querySelectorAll('line').length===priorEdges-1&&bones.querySelectorAll('circle').length===jointCount&&$('parentJoint').disabled,'detach removes exactly one bone and keeps every pivot');
  $('editParent').value='1';$('applyJoint').click();
  verify(bones.querySelectorAll('line').length===priorEdges&&bones.querySelectorAll('circle')[15].getAttribute('aria-label')==='Ink · 弧 pivot','reattach restores connector and accessible pivot');
  verify($('joint').selectedIndex===15&&+$('timeline').value===33&&mesh.p.some((v,i)=>v!==linkedPose[i]),'reparent updates current pose without seeking');
  verify($('joint').selectedOptions[0].textContent==='Ink · 弧'&&$('parentJoint').textContent.includes('Balance'),'updated name and navigation');
  $('saveMotion').click();const revisedRig=decode(encode(mesh)).levels[0].rig;
  verify(revisedRig.joints[15][1]===1&&revisedRig.joints[15][0]==='Ink · 弧'&&JSON.stringify(revisedRig.runs)===JSON.stringify(rig.runs),'joint edit saved without rebinding');
  $('undo').click();verify(encode(mesh)===text,'joint edit single undo');
  verify(!!$('insertAxis'),'secondary rotation control');
  const saturated={joints:Array.from({length:128},(_,i)=>['Joint',i-1,0,0,0]),runs:[[1,127]]};
  const fullRig=JSON.stringify(saturated);let rejectedAxis=false;
  try{insertAxis(saturated,80,0)}catch{rejectedAxis=true}
  verify(rejectedAxis&&JSON.stringify(saturated)===fullRig,'controller capacity refusal is atomic');
  $('animate').click();$('joint').selectedIndex=3;$('joint').onchange();$('timeline').value=24;$('timeline').oninput();
  const headPose=mesh.p.slice();$('editJoint').open=true;$('editJoint').ontoggle();$('extraAxis').value='0';$('insertAxis').click();
  verify($('joint').options.length===18&&$('joint').selectedIndex===3&&$('hingeAxis').value==='0','insert tilt before turning head');
  verify(document.activeElement===$('joint')&&$('includeChildren').checked&&+$('timeline').value===24,'focus new controller and preserve time');
  verify(mesh.p.every((v,i)=>Math.abs(v-headPose[i])<1e-6),'neutral axis preserves pose');
  $('swing').value=12;$('swing').oninput();verify(mesh.p.some((v,i)=>Math.abs(v-headPose[i])>.001),'tilt and turn together');
  const combinedPose=mesh.p.slice();$('saveMotion').click();
  const compound=decode(encode(mesh)).levels[0].rig;
  verify(compound.joints[4][1]===3&&compound.joints[5][1]===4&&compound.hinges[5][2]===.3,'ribbon and blend remapped');
  verify(compound.runs.every(([end,id],i)=>end===rig.runs[i][0]&&id===rig.runs[i][1]+(rig.runs[i][1]>=3?1:0)),'every binding remapped');
  const twoAxis=importGLB(animatedGLB(mesh,clay,compound)),twoPose=twoAxis.p.slice();poseRig(twoAxis.levels[0].rig,24,twoAxis.p,twoPose,[],[]);
  verify(twoPose.every((v,i)=>Math.abs(v-combinedPose[i])<1e-6),'compound GLB pose return');
  $('undo').click();verify(encode(mesh)===text,'undo additional axis');
  verify(meshIslands(mesh).groups.filter(g=>partJoint(rig,g[0])===1&&mesh.paint[4*g[0]]<100&&new Set(g.map(v=>mesh.paint[4*v+2])).size>=8).length>=7,'graduated silk panels');
  const tuft=rig.joints.findIndex(j=>j[0]==='Bristles');
  verify(tuft>0&&rig.joints[tuft][1]===8&&rig.joints[tuft][5].length>=4,'keyed bristles follow staff');
  const tab=rig.joints.findIndex(j=>j[0]==='Brocade');
  verify(tab===14&&rig.joints[tab][1]===1&&rig.joints[tab][5].length>=5,'independent embroidered panel');
  const panel=meshIslands(mesh).groups.filter(g=>partJoint(rig,g[0])===tab);
  verify(panel.length===11&&panel.every(g=>g.every(v=>partJoint(rig,v)===tab)),'tabard piping and embroidery move together');
  verify(!!$('frameJoint'),'accessible joint close-up');
  frame();$('animate').click();$('joint').selectedIndex=3;$('joint').onchange();$('timeline').value=24;$('timeline').oninput();
  const wideZoom=zoom,posedHead=mesh.p.slice(),headIds=mesh.mask.map((_,v)=>partJoint(rig,v));
  $('frameJoint').click();
  verify(zoom>wideZoom*2&&$('frameJoint').getAttribute('aria-pressed')==='true','frame the posed head');
  for(const view of ['front','side']){
    $('motionView').value=view;$('motionView').onchange();
    const bounds=sheetBounds(mesh.p,rotation,Array.from(headIds.keys()).filter(v=>headIds[v]===3));
    verify(Math.abs(bounds.y*scale-panY)<1&&Math.abs(bounds.x*scale+panX)<canvas.clientWidth/3,'close-up centers '+view);
  }
  $('includeChildren').checked=true;$('includeChildren').onchange();
  verify(mesh.p.every((v,i)=>v===posedHead[i])&&+$('timeline').value===24,'frame branch without posing');
  $('frameJoint').click();verify(zoom===wideZoom,'restore wide shot');$('motionClose').click();
  verify(jointCount>=15&&meshIslands(mesh).groups.length===290,'detailed articulated assembly with trailing locks and facial detail');
  const run=rig.runs.findIndex(([,id])=>id===tuft),root=rig.runs[run-1][0]*3;
  verify(!!$('followJoint'),'tracking camera toggle');
  $('animate').click();$('joint').selectedIndex=tuft;$('joint').onchange();$('frameJoint').click();$('followJoint').click();
  const followBox=$('followJoint').getBoundingClientRect();
  verify(followBox.width===followBox.height&&followBox.width>0&&$('followLabel').clientHeight>=28,'square checkbox with full-row tracking target');
  const trackedZoom=zoom,anchorX=panX,tipIds=Array.from(headIds.keys()).filter(v=>headIds[v]===tuft);
  const freeWidth=Math.min(rect.width,$('motion').getBoundingClientRect().left-rect.left);
  for(let i=0;i<=120;i++){
    $('timeline').value=i;$('timeline').oninput();
    verify(zoom===trackedZoom&&tipIds.every(v=>Math.abs(mesh.p[3*v]*scale+panX+(rect.width-freeWidth)/2)<freeWidth/2&&Math.abs(mesh.p[3*v+1]*scale-panY)<rect.height/2),'bristles inside tracking frame '+i);
    if(i===59)verify(Math.abs(panX-anchorX)>1,'tracking camera follows lateral travel');
  }
  $('frameJoint').click();verify($('followJoint').hidden&&!$('followJoint').checked,'closing close-up clears tracking');
  $('motionClose').click();verify(encode(mesh)===text,'tracking leaves project untouched');
  verify(tipIds.some(v=>mesh.paint[4*v]<90&&rest[3*v+1]<-.72),'bristles shade toward dark ink at the tip');
  const rotatePoint=(m,i)=>[0,4,8].map(r=>m[r]*rest[i]+m[r+1]*rest[i+1]+m[r+2]*rest[i+2]+m[r+3]);
  let flex=0;
  const matrixRig={...rig,runs:[]};
  verify(rig.joints.filter(j=>j[0].includes('pendant')&&rig.joints[j[1]][0]==='Head'&&j[5]?.length).length===2,'pendant follow-through');
  verify(mesh.mask.length<=65538&&mesh.faces.length<=393216&&text.length<16000000,'project capacity');
  verify(encode(decode(text))===text,'editable rig round trip');
  for(const children of [false,true]){
    $('animate').click();$('joint').selectedIndex=3;$('joint').onchange();
    verify(!!$('sculptJoint'),'sculpt joint action');
    $('jointFocus').open=true;$('includeChildren').checked=children;$('includeChildren').onchange();
    verify($('spotlight')?.getAttribute('aria-pressed')==='false','joint spotlight starts off');
    $('spotlight').click();
    const light=preview.highlight;
    verify(light?.length===mesh.mask.length&&encode(mesh)===text,'highlight is separate from author masks');
    $('timeline').value=40;$('timeline').oninput();
    verify(preview.highlight===light&&$('spotlight').getAttribute('aria-pressed')==='true','pose reuses spotlight');
    renderModel(rotation,[1,1,0,0],true);gl.bindBuffer(gl.ARRAY_BUFFER,buffers[2]);
    const lit=new Float32Array(mesh.mask.length);gl.getBufferSubData(gl.ARRAY_BUFFER,0,lit);
    $('timeline').value=41;$('timeline').oninput();verify(!(dirty&MASK),'spotlight not uploaded on each frame');
    $('sculptJoint').click();
    verify(lit.every((v,i)=>v===mesh.mask[i]),'GPU preview exactly predicts joint mask');
    verify(!preview&&mesh.p.every((v,i)=>v===rest[i])&&document.activeElement===canvas,'joint focus returns to editable rest');
    let begin=0,free=0;
    for(const [end,id] of rig.runs){
      const unlocked=id===3||children&&[4,5,11,12].includes(id);
      if(unlocked)free+=end-begin;
      for(;begin<end;begin++)if(mesh.weights[begin]!==Number(!unlocked))throw Error('wrong protected joint '+id);
    }
    verify(free>0&&zoom>1&&$('jointCount').value===free.toLocaleString()+' active points','selected head framed and counted');
    const facePoint={...tap,clientX:rect.left+rect.width/2+panX+scale*(226-197)/246,clientY:rect.top+rect.height/2+panY-scale*(250-76)/246};
    canvas.onpointerdown(facePoint);
    verify(drag?.tool==='Standard'&&mesh.mask[drag.partPatch.vertices[0]]===0,'face hit lands inside the focused joint');
    canvas.onpointerup({...facePoint,type:'pointerup'});
    verify(mesh.p.some((v,i)=>v!==rest[i])&&mesh.p.every((v,i)=>!mesh.mask[Math.floor(i/3)]||v===rest[i]),'focused brush respects joint mask');
    $('undo').click();$('undo').click();frame();verify(encode(mesh)===text,'joint selection and stroke undo');
  }
  $('invertMask').click();const maskedText=encode(mesh);
  $('animate').click();$('spotlight').click();$('spotlight').click();
  renderModel(rotation,[1,1,0,0],true);gl.bindBuffer(gl.ARRAY_BUFFER,buffers[2]);
  const restoredMasks=new Float32Array(mesh.mask.length);gl.getBufferSubData(gl.ARRAY_BUFFER,0,restoredMasks);
  verify(restoredMasks.every(v=>v===1),'switching off spotlight restores original GPU mask');
  $('motionClose').click();verify(encode(mesh)===maskedText,'closing spotlight preserves existing protection');
  $('undo').click();verify(encode(mesh)===text,'mask undo after spotlight');
  $('animate').click();$('joint').selectedIndex=3;$('joint').onchange();
  $('jointFocus').open=true;$('includeChildren').checked=true;$('includeChildren').onchange();
  verify(!!$('lockJoint'),'save and lock joint branch');$('lockJoint').click();
  const protectedText=encode(mesh),lockedScene=decode(protectedText);
  const lockedIds=lockedScene.levels[0].locks,lockedGroups=meshIslands(lockedScene).groups;
  verify(lockedIds.length===lockedGroups.length&&lockedIds.some(Boolean)&&!mesh.weights.some(Boolean),'joint lock leaves masks alone');
  for(const [id,points] of lockedGroups.entries()){
    for(const v of points){
      const bone=rig.runs.find(([end])=>v<end)[1];
      if(lockedIds[id]!==[3,4,5,11,12].includes(bone))throw Error('misassigned lock '+id);
    }
  }
  verify(unlockedVertices(mesh)===unlockedVertices(mesh),'reuses unlocked vertex list');
  const lockHistory=past.length;
  for(const button of $('brushes').children){
    if(button.textContent==='Mask')continue;
    button.click();canvas.onpointerdown(tap);canvas.onpointerup({...tap,type:'pointerup'});
    verify(!drag&&past.length===lockHistory&&mesh.p.every((v,i)=>v===rest[i]),button.textContent+' cannot edit locked face');
  }
  $('brushes').firstElementChild.click();$('animate').click();$('timeline').value=30;$('timeline').oninput();
  verify(Array.from(target).some(v=>mesh.p[3*v]!==rest[3*v]),'locked head still animates');
  $('motionClose').click();verify(encode(mesh)===protectedText,'preview keeps locks');
  $('islandShape').click();$('unlockParts').click();verify(encode(mesh)===text,'unlock all keeps rig intact');
  $('undo').click();verify(encode(mesh)===protectedText,'undo unlock');$('undo').click();
  $('maskShapes').firstElementChild.click();$('brushes').firstElementChild.click();
  verify(encode(mesh)===text,'undo joint protection');
  const invalid=structuredClone(rig);invalid.joints[1][1]=1;
  let rejected=false;try{validateRig(invalid,mesh.mask.length)}catch{rejected=true}
  verify(rejected,'cyclic parent refused');
  verify(rig.joints.filter(j=>j[5]?.length).length>=3,'secondary animation tracks');
  const track=['Tip',-1,0,0,5,[[20,16],[60,-8]]];
  verify(jointAngle(track,5)===2.5&&jointAngle(track,40)===4&&jointAngle(track,90)===-4,'smooth key interpolation');
  for(const keys of [[[-1,1]],[[3,1],[3,2]],[[3,181]],[[120,1]],[[4,1],[2,1]],[[2.5,1]]]){
    const bad=structuredClone(rig);bad.joints[0][5]=keys;
    let refused=false;try{validateRig(bad,mesh.mask.length)}catch{refused=true}
    verify(refused,'invalid key rejected');
  }
  const staff=rig.runs.findIndex(([,id])=>id===8),staffVertex=rig.runs[staff-1][0];
  const staffPart=meshIslands(mesh).labels[staffVertex],staffOnly=extractPart(mesh,staffPart);
  $('islandShape').click();
  verify(!!$('partSearch'),'part search available');
  $('partBrowser').open=true;
  const search=value=>{$('partSearch').value=value;$('partSearch').oninput()};
  search('BRUSH staff');
  const choices=$('partResults');
  verify(choices.options.length>1&&Array.from(choices.options).every(o=>o.text.includes('Brush staff')),'search rig labels');
  choices.value=staffPart;choices.onchange();
  verify(Number($('partNumber').value)===staffPart+1&&encode(mesh)===text,'search picks without changing mask');
  $('framePart').click();verify(zoom>1&&encode(mesh)===text,'frame without editing');frame();
  verify($('inspectJoint')?.textContent.includes('Brush staff'),'named joint shortcut');
  $('inspectJoint').click();
  verify($('motion').open&&$('joint').selectedIndex===8&&preview.highlight&&$('showRig').getAttribute('aria-pressed')==='true','part opens bound joint and overlay');
  for(let id=0;id<rig.joints.length;id++){
    $('joint').selectedIndex=id;$('joint').onchange();
    for(const branch of [false,true]){
      $('includeChildren').checked=branch;$('includeChildren').onchange();
      let first=0;
      for(const [end,owner] of rig.runs){
        let ancestor=owner;
        while(branch&&ancestor>=0&&ancestor!==id)ancestor=rig.joints[ancestor][1];
        for(;first<end;first++)if(preview.highlight[first]!==Number(ancestor!==id))throw Error('spotlight leaked joint '+id);
      }
      verify(first===mesh.mask.length,'all spotlight assignments verified '+id+' '+branch);
    }
  }
  $('spotlight').click();verify(!preview.highlight,'disable spotlight restores mask channel');
  $('motionClose').click();verify(document.activeElement===$('inspectJoint')&&encode(mesh)===text,'joint shortcut returns focus without edit');
  verify(!!$('soloPart'),'solo staff action');$('soloPart').click();
  const expectedIndices=islandPatch(mesh,staffPart).offsets.flatMap(i=>Array.from(mesh.faces.subarray(i,i+3)));
  verify($('stats').textContent.startsWith('Solo · '+solo.vertices.length.toLocaleString()+' points'),'solo statistics report visible geometry');
  verify(brush==='Standard'&&document.activeElement===canvas,'solo starts sculpting at keyboard focus');
  const centered=()=>{const b=sheetBounds(mesh.p,rotation,solo.vertices);return Math.hypot(panX+b.x*scale,panY-b.y*scale)<.01};
  verify(centered(),'solo starts centered');
  const originalHeight=canvas.style.height;canvas.style.height='250px';resize();
  verify(centered(),'resizing preserves isolated center');canvas.style.height=originalHeight;resize();
  $('side').click();verify(centered(),'solo orbits about the selected piece');$('front').click();
  const gpuIndices=new Uint32Array(expectedIndices.length);
  gl.getBufferSubData(gl.ELEMENT_ARRAY_BUFFER,0,gpuIndices);
  verify(gl.getBufferParameter(gl.ELEMENT_ARRAY_BUFFER,gl.BUFFER_SIZE)===gpuIndices.byteLength&&gpuIndices.every((v,i)=>v===expectedIndices[i]),'GPU shows only staff piece');
  verify(encode(mesh)===text&&decode(encode(mesh)).faces.length===mesh.faces.length,'solo saves full assembly');
  $('wire').click();renderModel(rotation,[1,1,0,0],true);$('wire').click();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,edges);
  verify(gl.getBufferParameter(gl.ELEMENT_ARRAY_BUFFER,gl.BUFFER_SIZE)===gpuIndices.byteLength*2,'solo wireframe only');
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles);
  verify(sheetBounds(mesh.p,rotation,solo.vertices).span===sheetBounds(staffOnly.p,rotation).span,'solo sheet bounds match extracted part');
  $('exitSolo').click();verify(gl.getBufferParameter(gl.ELEMENT_ARRAY_BUFFER,gl.BUFFER_SIZE)===mesh.faces.byteLength,'full triangle buffer restored');
  $('islandShape').click();$('partName').value='Nib 🖌';$('renamePart').click();
  verify(decode(new TextDecoder().decode(new TextEncoder().encode(encode(mesh)))).levels[0].partNames[staffPart]==='Nib 🖌','UTF-8 part name');
  for(const modifier of ['ctrlKey','metaKey']){
    const nativeUndo=new KeyboardEvent('keydown',{key:'z',[modifier]:true,bubbles:true,cancelable:true});
    $('partName').dispatchEvent(nativeUndo);
    verify(!nativeUndo.defaultPrevented&&mesh.levels[0].partNames?.[staffPart]==='Nib 🖌','text undo never changes project '+modifier);
  }
  search('nib');verify(choices.options.length===1&&Number(choices.value)===staffPart,'custom label filter');
  search('missing');verify(!choices.options.length&&choices.disabled,'empty search');
  search('');$('undo').click();verify(encode(mesh)===text,'rename undo restores rig');
  $('partBrowser').open=false;
  // Work on the same facial piece as the opening tap, now without help
  // from Stay on part. Each brush must change it and no hidden neighbor.
  $('partNumber').value=meshIslands(mesh).labels[target.values().next().value]+1;
  $('partNumber').oninput();$('soloPart').click();$('maskShapes').firstElementChild.click();
  setPartLock(false);
  const at=(dx,dy)=>({...tap,clientX:rect.left+rect.width/2+dx,clientY:rect.top+rect.height/2+dy});
  $('paintBrush').click();
  const priorColor=$('pigment').value,spotFace={sample:true};
  verify(hit(rect.width/2,rect.height/2,spotFace)&&target.has(spotFace.vertex),'solo sampler picks visible face');
  const colorBytes=mesh.paint.slice(4*spotFace.vertex,4*spotFace.vertex+3);
  $('sampleColor').click();
  canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
  verify($('status').textContent.includes($('pigment').value.toUpperCase()),'Enter announces sampled color');
  verify(pigment.every((v,i)=>v===colorBytes[i])&&!drag,'sample facial pigment with keyboard');
  verify(encode(mesh)===text&&solo,'sampling preserves rig, geometry and isolation');
  choosePigment(priorColor);
  let sharedNormals;
  const untouched=3*meshIslands(mesh).groups.find(g=>!target.has(g[0]))[0];
  for(const button of $('brushes').children){
    button.click();const name=button.textContent,field=name==='Paint'?'paint':name==='Mask'?'weights':'positions';
    const width=field==='paint'?4:field==='weights'?1:3,before=mesh[field].slice();
    canvas.onpointerdown(at(-10,0));
    if(['Standard','Clay','Layer'].includes(name)){
      sharedNormals??=drag.baseNormals;
      verify(drag.baseNormals===sharedNormals&&sharedNormals!==n,name+' reuses isolated normal scratch');
      if(name!=='Standard')verify(sharedNormals[untouched]===123,name+' skips hidden normal copies');
      sharedNormals[untouched]=123;
    }
    for(let k=1;k<=8;k++)canvas.onpointermove(at(-10+4*k,k));
    canvas.onpointerup({...at(22,8),type:'pointerup'});
    verify(mesh[field].some((v,i)=>v!==before[i]),name+' solo edits');
    verify(mesh[field].every((v,i)=>v===before[i]||target.has(Math.floor(i/width))),name+' protects hidden pieces');
    $('undo').click();verify(solo&&mesh[field].every((v,i)=>v===before[i]),name+' solo undo');
  }
  const savedView=solo.camera;
  for(const [open,close] of [['animate','motionClose'],['transform','cancelTransform'],['newMesh','cancelMesh']]){
    if(!solo){$('islandShape').click();$('soloPart').click()}
    verify(!!solo,'enter Solo before '+open);
    $(open).click();$(close).click();
    verify(!solo&&[yaw,pitch,zoom,panX,panY].every((v,i)=>v===[savedView.yaw,savedView.pitch,savedView.zoom,savedView.panX,savedView.panY][i]),open+' exits Solo to assembly camera');
  }
  setPartLock(true);$('brushes').firstElementChild.click();
  verify(encode(mesh)===text,'solo brush suite restores editable rig');
  const staffRig=staffOnly.levels[0].rig;
  verify(staffRig?.runs.length===1&&staffRig.runs[0][1]===8,'extracted staff preserves binding');
  const refined=subdivide(staffOnly);
  verify(refined.levels[0].rig?.runs[0][0]===refined.mask.length,'midpoints inherit staff joint');
  const doubled=duplicatePart(mesh,staffPart,'+X');
  verify(doubled.levels[0].rig?.runs.at(-1)[1]===8,'copy follows staff');
  verify(encode(removePart(doubled,meshIslands(doubled).groups.length-1))===text,'remove copy restores exact original rig');
  verify(encode(mesh)===text,'topology operations preserve undo source');
  for(const scene of [staffOnly,refined,doubled,removePart(mesh,staffPart)]){
    const saved=decode(encode(scene)),motion=saved.levels[0].rig;
    verify(JSON.stringify(motion?.joints)===JSON.stringify(rig.joints),'key tree survives topology');
    verify(JSON.stringify(importGLB(animatedGLB(saved,clay,motion)).levels[0].rig)===JSON.stringify(motion),'edited topology survives animated GLB');
  }
  $('undo').click();verify(encode(mesh)===start,'example undo');$('redo').click();
  $('animate').click();const dialog=$('motion');
  verify(dialog.open&&$('joint').options.length===rig.joints.length,'joint list');
  verify(!$('playMotion').matches('[aria-pressed=true]'),'no autoplay');
  const seek=i=>{$('timeline').value=i;$('timeline').dispatchEvent(new Event('input'))};
  const fixed=rig.runs[0][0]*3,rebuilt=new Float32Array(n.length);
  const parentLink=$('parentJoint');
  verify(parentLink.tagName==='BUTTON','keyboard-accessible parent navigation');
  const evaluate=poseRig;let pivotPasses=0;
  try{
    poseRig=(...args)=>{pivotPasses++;return evaluate(...args)};
    $('hingeAxis').onchange();$('pivotZ').onchange();$('showRig').click();
    verify(!pivotPasses,'neutral pivot and axis edits skip vertex passes');
    $('joint').selectedIndex=tuft;$('joint').onchange();
    for(const id of [8,7,2,1,0]){
      verify(parentLink.textContent.includes(rig.joints[id][0]),'named parent '+id);
      parentLink.click();verify($('joint').selectedIndex===id&&document.activeElement===$('joint'),'parent focus '+id);
    }
    verify(parentLink.disabled&&!pivotPasses,'root stops traversal without posing');
    $('joint').selectedIndex=1;$('joint').onchange();
  }finally{poseRig=evaluate}
  let worst=0;
  for(let i=0;i<=120;i++){
    seek(i);verify(mesh.p.every((v,k)=>Number.isFinite(v)&&(k>=fixed||v===rest[k])),'finite pose and fixed pedestal '+i);
    const reference=poseRig(matrixRig,i,empty,empty,empty,empty)[8];
    verify(rotatePoint(reference,root).every((v,k)=>Math.abs(v-mesh.p[root+k])<1e-6),'bristles seated at ferrule '+i);
    const tip=root+3*(1+32*3);
    flex=Math.max(flex,...rotatePoint(reference,tip).map((v,k)=>Math.abs(v-mesh.p[tip+k])));
    normals(mesh,rebuilt);
    for(let k=0;k<n.length;k++)worst=Math.max(worst,Math.abs(n[k]-rebuilt[k]));
  }
  verify(flex>.01&&flex<.08,'bristle follow-through is visible and bounded');
  verify(worst<.001,'all live frame normals match full rebuild');
  verify(mesh.p.every((v,i)=>v===rest[i]),'exact loop seam');
  seek(30);const posed=mesh.p.slice();verify(posed.some((v,i)=>v!==rest[i]),'quarter pose');
  verify(posed.some((v,i)=>i%3===2&&v!==rest[i]),'figure moves in depth');
  $('showRig').click();verify($('bones').querySelectorAll('circle').length===rig.joints.length,'joint overlay');
  const marker=$('bones').querySelector('circle'),frontX=marker.getAttribute('cx');
  const targetJoint=$('bones').querySelectorAll('circle')[8];
  const point=()=>[Number(targetJoint.getAttribute('cx')),Number(targetJoint.getAttribute('cy'))];
  verify(dialog.contains(targetJoint)&&document.elementFromPoint(...point())===targetJoint,'joint directly reachable above viewport');
  const selectJoint=()=>{const [clientX,clientY]=point();return {clientX,clientY,pointerId:78,button:0,bubbles:true}};
  const fire=(type,props)=>targetJoint.dispatchEvent(new PointerEvent(type,props));
  const pen=selectJoint(),pose=poseRig;let passes=0;
  try{
    poseRig=(...args)=>{passes++;return pose(...args)};
    for(const key of ['Enter',' ']){
      marker.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
      verify($('joint').selectedIndex===0,'activate root with '+key);
      targetJoint.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
      verify($('joint').selectedIndex===8,'activate staff with '+key);
    }
    // Pick the center of the second bristle ring, not its silhouette.
    const mid=[0,1,2].map(k=>(mesh.p[root+3*33+k]+mesh.p[root+3*49+k])/2),screen=[];
    projectPoint(mid,rotation,screen,0);
    const sampleTip={clientX:rect.left+rect.width/2+panX+screen[0]*scale,clientY:rect.top+rect.height/2+panY-screen[1]*scale,button:0};
    for(const pointerType of ['mouse','touch','pen']){
      for(const type of ['pointerdown','pointerup'])dialog.dispatchEvent(new PointerEvent(type,{...sampleTip,pointerType,isPrimary:true,pointerId:42}));
      verify($('joint').selectedIndex===tuft&&$('timeline').value==='30','posed bristles selection '+pointerType);
      verify($('pickHint').textContent.includes('Bristles'),'announce surface joint '+pointerType);
      fire('pointerdown',pen);fire('pointerup',pen);
      verify(!$('pickHint').textContent.includes('Bristles'),'no stale joint announcement '+pointerType);
    }
    $('motionView').value='angle';$('motionView').onchange();
    $('motionView').value='front';$('motionView').onchange();
  }finally{poseRig=pose}
  verify(passes===0,'selection and camera avoid vertex passes');
  verify($('joint').selectedIndex===8&&targetJoint.getAttribute('aria-label').includes('Brush staff'),'tap selects named joint');
  $('motionView').value='angle';$('motionView').onchange();
  const startDrag=selectJoint();fire('pointerdown',startDrag);
  fire('pointermove',{...startDrag,clientX:startDrag.clientX+18,clientY:startDrag.clientY-9});
  verify(Math.abs(point()[0]-startDrag.clientX-18)<.01&&Math.abs(point()[1]-startDrag.clientY+9)<.01,'posed child tracks drag in rotated view');
  fire('pointercancel',startDrag);verify(mesh.p.every((v,i)=>v===posed[i]),'cancel pivot drag restores pose');
  fire('pointerdown',startDrag);fire('pointermove',{...startDrag,clientX:startDrag.clientX+24});
  targetJoint.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}));
  verify(dialog.open&&mesh.p.every((v,i)=>v===posed[i]),'Escape restores pivot without exiting Animate');
  targetJoint.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
  verify(Math.abs(point()[0]-startDrag.clientX-1)<.01,'one pixel pivot nudge');
  targetJoint.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));
  $('joint').selectedIndex=1;$('joint').onchange();
  $('motionView').value='side';$('motionView').onchange();
  verify(Math.abs(yaw+Math.PI/2)<1e-6&&marker.getAttribute('cx')!==frontX,'skeleton follows camera');
  verify(mesh.p.every((v,i)=>v===posed[i]),'changing view preserves pose');
  $('motionView').value='front';$('motionView').onchange();$('showRig').click();
  verify($('motionClose').getBoundingClientRect().top>=0,'visible cancel control');
  seek(67);seek(30);verify(mesh.p.every((v,i)=>v===posed[i]),'drift-free scrubbing');
  verify(document.querySelectorAll('#timeline').length===1&&dialog.contains($('timeline'))&&$('timeline').type==='range','unique scrubbable motion range');
  $('nextFrame').click();verify(Number($('timeline').value)===31,'next frame');
  $('prevFrame').click();verify(Number($('timeline').value)===30,'previous frame');
  verify(timeTrack(),'visible timeline track');
  function timeTrack(){return !!$('timeline').style.getPropertyValue('--progress')}
  const raf=window.requestAnimationFrame;let tick;
  try{
    performance.now=()=>1000;
    window.requestAnimationFrame=fn=>{tick=fn;return 0};
    $('playMotion').click();tick(performance.now()+510);
    verify(Number($('timeline').value)>=45,'clock advances');$('playMotion').click();
    verify($('playRate')?.value==='1','normal speed by default');
    seek(30);$('playRate').value='.25';$('playMotion').click();tick(performance.now()+1010);
    verify(Number($('timeline').value)===37,'quarter speed uses current frame');
    $('playRate').value='.5';$('playRate').onchange();tick(performance.now()+510);
    verify(Number($('timeline').value)===44,'live speed change does not jump');
    $('playRate').value='2';$('playRate').onchange();tick(performance.now()+1500);
    verify(Number($('timeline').value)===14,'double speed crosses seam');
    $('playMotion').click();$('playRate').value='1';seek(30);
    verify(!!$('loopIn')&&!!$('loopOut')&&!!$('clearLoop'),'preview loop controls');
    seek(18);$('loopIn').click();seek(23);$('loopOut').click();
    verify($('loopRange').textContent.includes('18–23')&&$('loopRange').getAttribute('aria-live')==='polite','announced inclusive loop');
    seek(0);verify($('loopOut').disabled,'no inverted loop');$('playMotion').click();
    verify(+$('timeline').value===18,'play enters range immediately');
    const loopStart=mesh.p.slice();
    for(let i=1;i<=36;i++){
      tick(1001+i*1000/30);verify(+$('timeline').value===18+i%6,'inclusive preview frame '+i);
      if(i%6===0)verify(mesh.p.every((v,k)=>v===loopStart[k]),'exact pose on wrap '+i);
    }
    $('playMotion').click();
    const time=$('timeline'),direction=$('playDirection');verify(direction?.value==='forward','forward default');
    direction.value='reverse';direction.onchange();seek(0);$('playMotion').click();
    verify(+time.value===23,'reverse enters at loop out');
    for(let i=1;i<=12;i++){
      tick(1001+i*1000/30);verify(+time.value===23-i%6,'reverse loop '+i);
    }
    direction.value='bounce';direction.onchange();
    for(let i=1;i<=6;i++){
      tick(1001+i*1000/30);verify(+time.value===18+Math.abs(5-i),'bounce no duplicate '+i);
    }
    $('playMotion').click();seek(22);$('playMotion').click();tick(1101);
    verify(+time.value===21,'return leg');
    $('playRate').value='.5';$('playRate').onchange();tick(1070);
    verify(+time.value===20,'rate change keeps return leg');
    $('playMotion').click();$('playMotion').click();tick(1070);verify(+time.value===19,'resume keeps return leg');
    $('playMotion').click();direction.value='forward';direction.onchange();$('playRate').value='1';
    seek(23);verify($('loopIn').disabled,'no single frame loop');
    $('clearLoop').click();verify($('clearLoop').disabled&&+$('timeline').value===23,'reset keeps displayed frame');seek(30);
  }finally{delete performance.now;window.requestAnimationFrame=raf}
  const save=download;let file;
  try{download=(name,data)=>file=data;$('exportMotion').click()}finally{download=save}
  verify(file&&new DataView(file).getUint32(0,true)===0x46546c67,'animated GLB download');
  $('motionClose').click();verify(!dialog.open&&encode(mesh)===text,'cancel restores rest');
  $('animate').click();$('rigTools').open=true;
  verify(!!$('alsoBind'),'bind multiple components control');
  $('bindPart').value=4;$('jointName').value='Gold detail';
  $('alsoBind').value='5,999';$('addJoint').click();
  verify($('joint').options.length===jointCount&&$('alsoBind').getAttribute('aria-invalid')==='true','invalid group has no partial binding');
  $('alsoBind').value='5, 6';$('addJoint').click();
  verify($('joint').options.length===jointCount+1&&$('joint').selectedIndex===jointCount,'custom child joint');
  verify(Number($('swing').value)===0&&Number($('timeline').value)===0&&mesh.p.every((v,i)=>v===rest[i]),'binding starts at rest without tearing');
  $('hingeAxis').value='1';$('hingeAxis').onchange();$('pivotZ').value=.125;$('pivotZ').onchange();
  $('pivotX').value=.25;$('pivotX').dispatchEvent(new Event('change'));
  $('saveMotion').click();const custom=decode(encode(mesh)).levels[0].rig;
  verify(custom.joints[jointCount][0]==='Gold detail'&&custom.joints[jointCount][1]===1&&custom.joints[jointCount][2]===.25,'child name parent and pivot');
  verify(custom.hinges[jointCount][0]===1&&custom.hinges[jointCount][1]===.125,'axis and depth saved');
  const ids=meshIslands(mesh).groups[3];
  verify(ids.every(v=>custom.runs.find(([end])=>v<end)[1]===jointCount),'whole component rebound');
  verify(meshIslands(mesh).labels.every((id,v)=>partJoint(custom,v)===(id>=3&&id<=5?jointCount:partJoint(rig,v))),'selective group binding survives project');
  $('undo').click();verify(encode(mesh)===text,'bind undo');
  const multi=subdivide(importOBJ('v 0 0 0\nv 1 0 0\nv 0 1 0\nv 0 0 1\nv 1 0 1\nv 0 1 1\nf 1 2 3\nf 4 5 6')),multiRig={joints:[['Base',-1,0,0,0]],runs:[[multi.weights.length,0]]};
  verify(bindIsland(multi,multiRig,1,0,'Plate'),'multi-level part bound');
  const labels=meshIslands(multi).labels;
  verify(labels.every((id,v)=>multiRig.runs.find(([end])=>end>v)[1]===id),'coarse and fine bindings remain isolated');
  multi.levels[0].rig=multiRig;
  const fine=subdivide(multi),copy=duplicatePart(fine,1,'+X');
  for(const scene of [fine,copy,removePart(copy,1)]){
    const reopened=decode(encode(scene)),runs=reopened.levels[0].rig.runs;
    verify(meshIslands(reopened).labels.every((id,v)=>runs.find(([end])=>end>v)[1]===Math.min(1,id)),'edited cages retain all vertex assignments');
  }
  const rebound=importGLB(animatedGLB(mesh,clay,custom));
  verify(JSON.stringify(rebound.levels[0].rig)===JSON.stringify(custom),'custom bindings survive GLB');
  const loaded=importGLB(file);
  verify(JSON.stringify(loaded.levels[0].rig)===JSON.stringify(rig),'animated GLB restores controls');
  verify(loaded.p.every((x,i)=>x===rest[i]),'animated rest positions');
  const broken=file.slice(0);new Uint8Array(broken)[broken.byteLength-1]^=1;
  let invalidClip=false;try{importGLB(broken)}catch{invalidClip=true}
  verify(invalidClip,'stale animation data refused');
  await openModel(new File([file],'dancer.glb'));verify(importDialog.open&&$('importNotes').textContent.includes(jointCount+' joints'),'animation review');
  importDialog.querySelector('[value="import"]').click();verify(mesh.levels[0].rig?.joints.length===jointCount,'rig installed');$('undo').click();
  $('animate').click();$('swing').value=13;$('swing').dispatchEvent(new Event('input'));$('saveMotion').click();
  verify(encode(mesh)!==text&&mesh.p.every((v,i)=>v===rest[i]),'save motion without pose');
  $('undo').click();verify(encode(mesh)===text,'undo motion');
  $('animate').click();seek(30);$('spotlight').click();$('bakeMotion').click();
  verify(!mesh.weights.some(Boolean),'bake excludes joint spotlight');
  verify(!mesh.levels[0].rig&&mesh.p.every((v,i)=>v===posed[i]),'baked pose');
  $('undo').click();verify(encode(mesh)===text,'undo bake');
  $('animate').click();verify($('keyCurve').disabled,'Swing has no key interpolation');seek(60);$('setKey').click();
  verify(!$('keyCurve').disabled&&$('keyCurve').value==='Smooth','first key enables default curve');
  $('swing').value=8;$('swing').oninput();seek(15);
  for(const [mode,value] of [['Linear',2],['Hold',0],['Smooth',1.5],['Hold',0]]){
    $('keyCurve').value=mode;$('keyCurve').onchange();
    verify(+$('swing').value===value&&+$('timeline').value===15,'live interpolation '+mode);
  }
  $('saveMotion').click();const heldRig=decode(encode(mesh)).levels[0].rig;
  verify(heldRig.joints[1][6]==='Hold'&&importGLB(animatedGLB(mesh,clay,heldRig)).levels[0].rig.joints[1][6]==='Hold','hold survives project and GLB');
  $('animate').click();seek(60);$('removeKey').click();verify($('keyCurve').disabled,'last key clears curve');$('saveMotion').click();
  verify(encode(mesh)===text,'removing last key restores original Swing');
  $('animate').click();seek(60);$('setKey').click();
  $('swing').value=8;$('swing').dispatchEvent(new Event('input'));
  verify(Number($('timeline').value)===60&&mesh.p.some((v,i)=>v!==rest[i]),'key overrides neutral swing');
  seek(15);$('setKey').click();$('nextKey').click();verify(Number($('timeline').value)===60,'next key sorted');
  $('prevKey').click();verify(Number($('timeline').value)===15,'previous key');
  verify($('laterKey')&&$('earlierKey'),'accessible retime controls');
  $('earlierKey').click();verify(Number($('timeline').value)===14,'nudge earlier');
  $('laterKey').click();verify(Number($('timeline').value)===15,'nudge later');
  seek(59);$('setKey').click();verify($('laterKey').disabled,'cannot overwrite adjacent key');
  $('removeKey').click();verify($('laterKey').disabled&&$('earlierKey').disabled,'retime disabled between keys');
  seek(15);
  $('removeKey').click();verify($('removeKey').disabled,'removed key');
  seek(60);$('laterKey').click();$('saveMotion').click();
  const retimed=decode(encode(mesh)).levels[0].rig;
  verify(retimed.joints[1][5][0].join()==='61,8','retimed angle survives project');
  verify(importGLB(animatedGLB(mesh,clay,retimed)).levels[0].rig.joints[1][5][0].join()==='61,8','retimed angle survives animated GLB');
  $('undo').click();verify(encode(mesh)===text,'undo keyed motion');
  $('animate').click();seek(0);$('setKey').click();verify($('earlierKey').disabled&&!$('laterKey').disabled,'opening seam locked');
  seek(119);$('setKey').click();verify($('laterKey').disabled,'closing seam locked');
  for(let i=1;i<119;i++){seek(i);$('setKey').click()}
  for(let i=0;i<=119;i++){
    seek(i);verify($('keyStrip').children[i].getAttribute('aria-current')==='true'&&$('earlierKey').disabled&&$('laterKey').disabled,'dense keys '+i);
  }
  const denseStrip=$('keyStrip'),lastButton=denseStrip.lastElementChild;
  verify(denseStrip.scrollWidth<=denseStrip.clientWidth,'120 keys fit');
  denseStrip.scrollTop=0;seek(0);seek(119);
  verify(lastButton.getBoundingClientRect().bottom<=denseStrip.getBoundingClientRect().bottom+1,'scrubbing reveals final key');
  seek(0);verify(denseStrip.scrollTop===0,'scrubbing reveals first key');
  seek(60);$('removeKey').click();$('setKey').click();verify(denseStrip.lastElementChild===lastButton,'single edits retain other key buttons');
  $('motionClose').click();verify(encode(mesh)===text,'dense key stress leaves saved motion untouched');
  $('animate').click();$('joint').selectedIndex=8;$('joint').onchange();seek(20);
  verify($('keyStrip').children.length===5&&$('keyStrip').firstElementChild.getAttribute('aria-current')==='true','active key marked');
  verify($('keyStrip').scrollWidth<=$('keyStrip').clientWidth,'all staff keys fit without horizontal scrolling');
  $('keyStrip').children[2].click();verify(Number($('timeline').value)===59,'direct key jump');seek(20);
  $('showRig').click();const pivot=$('bones').querySelector('circle');seek(21);
  verify(pivot===$('bones').querySelector('circle'),'overlay reuses nodes');$('showRig').click();seek(20);
  $('previewLoop').open=true;
  verify(!!$('loopKeys'),'loop between adjacent keys');
  seek(120);verify($('loopKeys').disabled&&$('loopOut').disabled,'no interval at seam');
  const kernel=poseRig;let runs=0;
  try{
    poseRig=(...args)=>{runs++;return kernel(...args)};
    seek(29);$('loopKeys').click();
    verify($('loopRange').textContent.startsWith('20–38'),'loop surrounding keys');
    seek(38);$('loopKeys').click();verify($('loopRange').textContent.startsWith('38–59'),'loop from exact key');
    seek(104);$('loopKeys').click();verify($('loopRange').textContent.startsWith('104–119'),'loop to last distinct sample');
    seek(20);$('loopKeys').click();verify(runs===4,'range edits never evaluate pose');
  }finally{poseRig=kernel}
  verify($('loopRange').textContent.startsWith('20–38')&&dialog.scrollWidth<=dialog.clientWidth,'staff preview fits');
  $('showRig').click();$('motionBody').scrollTop=0;
  document.body.dataset.figure=`${checks} checks / ${mesh.mask.length} vertices / ${mesh.faces.length/3} triangles / ${meshIslands(mesh).groups.length} parts / ${rig.joints.length} joints / max normal delta ${worst.toPrecision(5)} / Atelier sleeve to shaft axis min ${clearance.toFixed(4)} / knee gap ${kneeGap.toFixed(4)} / pendant gap ${dropGap.toFixed(4)} / boot drift ${slip.toFixed(6)}`;
  document.title='PASS';
}
testFigure().catch(error=>document.title='FAIL: '+(error.stack||error.message));
