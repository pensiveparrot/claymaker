'use strict';
async function testFigure(){
  let checks=0;
  function verify(ok,label){if(!ok)throw Error(label);checks++}
  const start=encode(mesh);
  $('animate').click();verify($('joint').options.length===1,'root joint fallback');
  $('saveMotion').click();verify(decode(encode(mesh)).levels[0].rig.joints.length===1,'fallback rig saved');
  $('undo').click();verify(start===encode(mesh),'fallback undo');
  $('newMesh').click();$('figureExample').click();
  const text=encode(mesh),rig=mesh.levels[0].rig,rest=mesh.p.slice();
  verify(partLock&&symmetry.matrices.length===1,'asymmetric figure starts with isolated brush');
  const rect=canvas.getBoundingClientRect(),tap={pointerId:-1,button:0,pointerType:'keyboard',preventDefault(){},
    clientX:rect.left+rect.width/2+scale*(226-197)/246,clientY:rect.top+rect.height/2-scale*(250-76)/246};
  canvas.onpointerdown(tap);
  const target=new Set(drag.partPatch.vertices);
  canvas.onpointerup({...tap,type:'pointerup'});
  verify(mesh.p.some((v,i)=>v!==rest[i])&&mesh.p.every((v,i)=>v===rest[i]||target.has(Math.floor(i/3))),'brush isolates one facial part');
  verify(decode(encode(mesh)).levels[0].rig.joints.length===rig.joints.length,'sculpt retains rig');
  $('undo').click();verify(encode(mesh)===text,'sculpt undo');
  verify(rig.joints.length>=8&&meshIslands(mesh).groups.length>=210,'detailed articulated assembly');
  verify(mesh.mask.length<=65538&&mesh.faces.length<=393216&&text.length<16000000,'project capacity');
  verify(encode(decode(text))===text,'editable rig round trip');
  const invalid=structuredClone(rig);invalid.joints[1][1]=1;
  let rejected=false;try{validateRig(invalid,mesh.mask.length)}catch{rejected=true}
  verify(rejected,'cyclic parent refused');
  verify(rig.joints.filter(j=>j[5]?.length).length>=3,'secondary animation tracks');
  const track=['Tip',-1,0,0,5,[[20,16],[60,-8]]];
  verify(jointAngle(track,5)===2.5&&jointAngle(track,40)===4&&jointAngle(track,90)===-4,'smooth key interpolation');
  for(const keys of [[[0,1]],[[3,1],[3,2]],[[3,46]],[[120,1]],[[4,1],[2,1]]]){
    const bad=structuredClone(rig);bad.joints[0][5]=keys;
    let refused=false;try{validateRig(bad,mesh.mask.length)}catch{refused=true}
    verify(refused,'invalid key rejected');
  }
  verify(!removePart(mesh,2).levels[0].rig,'topology drops stale bindings');
  $('undo').click();verify(encode(mesh)===start,'example undo');$('redo').click();
  $('animate').click();const dialog=$('motion');
  verify(dialog.open&&$('joint').options.length===rig.joints.length,'joint list');
  verify(!$('playMotion').matches('[aria-pressed=true]'),'no autoplay');
  const seek=i=>{$('timeline').value=i;$('timeline').dispatchEvent(new Event('input'))};
  const fixed=rig.runs[0][0]*3;
  for(let i=0;i<=120;i+=5){
    seek(i);verify(mesh.p.every((v,k)=>Number.isFinite(v)&&(k>=fixed||v===rest[k])),'finite pose and fixed pedestal '+i);
  }
  verify(mesh.p.every((v,i)=>v===rest[i]),'exact loop seam');
  seek(30);const posed=mesh.p.slice();verify(posed.some((v,i)=>v!==rest[i]),'quarter pose');
  const rebuilt=new Float32Array(n.length);normals(mesh,rebuilt);
  verify(n.every((v,i)=>Math.abs(v-rebuilt[i])<.001),'rig normals match full rebuild');
  $('showRig').click();verify($('bones').querySelectorAll('circle').length===rig.joints.length,'joint overlay');$('showRig').click();
  seek(67);seek(30);verify(mesh.p.every((v,i)=>v===posed[i]),'drift-free scrubbing');
  verify(document.querySelectorAll('#timeline').length===1&&dialog.contains($('timeline'))&&$('timeline').type==='range','unique scrubbable motion range');
  $('nextFrame').click();verify(Number($('timeline').value)===31,'next frame');
  $('prevFrame').click();verify(Number($('timeline').value)===30,'previous frame');
  verify(timeTrack(),'visible timeline track');
  function timeTrack(){return !!$('timeline').style.getPropertyValue('--progress')}
  const raf=window.requestAnimationFrame;let tick;
  try{
    window.requestAnimationFrame=fn=>{tick=fn;return 0};
    $('playMotion').click();tick(performance.now()+510);
    verify(Number($('timeline').value)>=45,'clock advances');$('playMotion').click();
  }finally{window.requestAnimationFrame=raf}
  const save=download;let file;
  try{download=(name,data)=>file=data;$('exportMotion').click()}finally{download=save}
  verify(file&&new DataView(file).getUint32(0,true)===0x46546c67,'animated GLB download');
  $('cancelMotion').click();verify(!dialog.open&&encode(mesh)===text,'cancel restores rest');
  $('animate').click();$('swing').value=13;$('swing').dispatchEvent(new Event('input'));$('saveMotion').click();
  verify(encode(mesh)!==text&&mesh.p.every((v,i)=>v===rest[i]),'save motion without pose');
  $('undo').click();verify(encode(mesh)===text,'undo motion');
  $('animate').click();seek(30);$('bakeMotion').click();
  verify(!mesh.levels[0].rig&&mesh.p.every((v,i)=>v===posed[i]),'baked pose');
  $('undo').click();verify(encode(mesh)===text,'undo bake');
  $('animate').click();seek(60);$('setKey').click();
  $('swing').value=8;$('swing').dispatchEvent(new Event('input'));
  verify(Number($('timeline').value)===60&&mesh.p.some((v,i)=>v!==rest[i]),'key overrides neutral swing');
  seek(15);$('setKey').click();$('nextKey').click();verify(Number($('timeline').value)===60,'next key sorted');
  $('prevKey').click();verify(Number($('timeline').value)===15,'previous key');
  $('removeKey').click();verify($('removeKey').disabled,'removed key');
  $('saveMotion').click();verify(decode(encode(mesh)).levels[0].rig.joints[1][5][0][1]===8,'saved key round trip');
  $('undo').click();verify(encode(mesh)===text,'undo keyed motion');
  $('animate').click();$('joint').selectedIndex=8;$('joint').onchange();seek(20);
  verify($('keyStrip').children.length===5&&$('keyStrip').firstElementChild.getAttribute('aria-current')==='true','active key marked');
  verify($('keyStrip').scrollWidth<=$('keyStrip').clientWidth,'all staff keys fit without horizontal scrolling');
  $('keyStrip').children[2].click();verify(Number($('timeline').value)===59,'direct key jump');seek(20);
  $('showRig').click();const pivot=$('bones').querySelector('circle');seek(21);
  verify(pivot===$('bones').querySelector('circle'),'overlay reuses nodes');$('showRig').click();seek(20);
  document.body.dataset.figure=`${checks} checks / ${mesh.mask.length} vertices / ${mesh.faces.length/3} triangles / ${meshIslands(mesh).groups.length} parts / ${rig.joints.length} joints`;
  document.title='PASS';
}
testFigure().catch(error=>document.title='FAIL: '+error.message);
