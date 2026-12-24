'use strict';
// From a plain sculpt to a walking figure, through the Animate panel.
(async()=>{
  let checks=0;
  const check=(ok,label)=>{if(!ok)throw Error(label);checks++};
  const frame=()=>new Promise(done=>setTimeout(done,0));
  // A handler that breaks halfway must not pass for one that worked.
  const broken=[];addEventListener('error',e=>broken.push(e.message));
  idle=work=>setTimeout(work,0);warming='';
  try{
    await new Promise((done,fail)=>{const s=document.createElement('script');s.src='tests/mannequin.js';s.onload=done;s.onerror=()=>fail(Error('mannequin.js is missing'));document.body.append(s)});
    const {model,truth}=person({arm:60});model.levels[0].name='Figure';install(model);frame();
    const plain=encode(mesh),panel=$('skeletonTools'),status=$('skinStatus');
    $('animate').click();check(panel.open,'a model without joints starts at the skeleton');
    check($('joint').options.length===1,'one joint holds everything');
    // Fit, skin and see the dots.
    $('fitPerson').click();check($('joint').options.length===17&&$('joint').options[0].textContent==='Hips','seventeen joints');
    check($('showRig').getAttribute('aria-pressed')==='true'&&$('bones').querySelectorAll('circle').length===17,'the skeleton is on show');
    check(/17 joints/.test(status.textContent)&&/Drag/.test(status.textContent),'says what to do next: '+status.textContent);
    const dot=name=>$('bones').querySelector(`[aria-label="${name} pivot"]`),spot=name=>{const c=dot(name),r=canvas.getBoundingClientRect();return [(Number(c.getAttribute('cx'))-r.left-r.width/2-panX)/scale,-(Number(c.getAttribute('cy'))-r.top-r.height/2-panY)/scale]};
    for(const name of ['Head','Left forearm','Right shin']){const [x,y]=spot(name);check(Math.hypot(x-truth[name][0],y-truth[name][1])<.06,name+' dot sits in the body')}
    const pointsOf=()=>{const out={};for(const o of $('joint').options){$('joint').selectedIndex=o.index;$('joint').onchange();out[o.textContent]=parseInt($('jointCount').value.replace(/\D/g,''))||0}return out};
    const first=pointsOf();check(first['Left shin']>50&&first.Head>50&&first['Right hand']>20,'joints hold points');
    // Add a motion and play it.
    const hand=()=>{let best=0;for(let i=0;i<mesh.p.length;i+=3)if(mesh.p[i]<mesh.p[best])best=i;return best};
    $('motionPreset').value='Walk';$('addPreset').click();check($('clipSelect').value==='Walk','a clip called Walk');
    const still=preview.original.p,index=hand(),at=f=>{$('timeline').value=f;$('timeline').oninput();return [...mesh.p.subarray(index,index+3)]};
    const a=at(0),b=at(20);check(Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])>.05,'the hand swings');check(at(120).every((x,k)=>Math.abs(x-a[k])<1e-5),'and comes back');
    $('motionPreset').value='Wave';$('addPreset').click();check($('clipSelect').options.length===2&&$('clipSelect').value==='Wave','a second clip, the first is kept');
    // Correct a joint by hand, then skin again.
    $('timeline').value=0;$('timeline').oninput();const names=[...$('joint').options].map(o=>o.textContent),knee=names.indexOf('Left shin');
    $('joint').selectedIndex=knee;$('joint').onchange();$('pivotY').value=Number($('pivotY').value)+.08;$('pivotY').onchange();
    $('skinJoints').click();const second=pointsOf();check(second['Left shin']>first['Left shin']*1.1,'a higher knee moves more of the leg');check(/points/.test(status.textContent),'reports the skin');
    check($('clipSelect').options.length===2,'skinning keeps the clips');
    // Softness.
    $('skinSoftness').value=0;$('skinSoftness').oninput();check($('softnessValue').value==='Rigid','zero reads as rigid');$('skinJoints').click();
    check(/0 points share/.test(status.textContent)||/no points share/i.test(status.textContent),'nothing is shared: '+status.textContent);
    $('skinSoftness').value=100;$('skinSoftness').oninput();$('skinJoints').click();
    // Joints come and go.
    $('joint').selectedIndex=names.indexOf('Head');$('joint').onchange();$('addJointHere').click();
    check($('joint').options.length===18&&$('joint').selectedIndex===17,'a child joint, selected');check($('bones').querySelectorAll('circle').length===18,'with a dot of its own');
    $('removeJoint').click();check($('joint').options.length===17&&[...$('joint').options].map(o=>o.textContent).join()===names.join(),'and gone again');
    check($('joint').selectedIndex===names.indexOf('Head'),'back to its parent');
    // Saving keeps everything, undo brings the plain sculpt back.
    $('saveMotion').click();const {rig}=mesh.levels[0];validateRig(rig,mesh.weights.length);
    check(rig.joints.length===17&&rig.clip==='Wave'&&rig.clips.length===1&&rig.clips[0].name==='Walk','saved with both clips');
    const again=decode(encode(mesh));check(JSON.stringify(again.levels[0].rig)===JSON.stringify(rig),'and survives the project file');
    $('undo').click();check(encode(mesh)===plain,'undo removes the skeleton');$('redo').click();check(mesh.levels[0].rig.joints.length===17,'redo returns it');
    $('animate').click();check(!panel.open,'a rigged model opens at its pose');$('motionClose').click();
    // A strand.
    const tail=skin([{shape:'limb',path:Array.from({length:6},(_,i)=>[.25*Math.sin(i),.3*i-.8,0,.1-.012*i])}],{cell:.02});
    install(singleLevel(Float32Array.from(tail.p),new Float32Array(tail.p.length/3),Uint32Array.from(tail.faces)));$('animate').click();
    $('chainJoints').value=8;$('fitChain').click();check($('joint').options.length===8&&/8 joints/.test(status.textContent),'eight links');
    $('motionPreset').value='Walk';$('addPreset').click();check(/person/i.test(status.textContent),'a strand cannot walk, and it says why');
    $('chainJoints').value=99;$('fitChain').click();check($('joint').options.length===8,'an impossible count changes nothing');$('motionClose').click();
    // Something without an inside.
    install(singleLevel(new Float32Array([0,0,0,1,0,0,0,1,0]),new Float32Array(3),new Uint32Array([0,1,2])));$('animate').click();
    $('fitPerson').click();check(/inside/.test(status.textContent)&&$('joint').options.length===1,'a flat sheet gets an explanation');$('motionClose').click();
    // A motion that does not fit must take nothing away: the clip on screen keeps its shape keys, and the figure still plays.
    install(inkDancer(true));$('animate').click();
    {const moving=()=>JSON.stringify((mesh.levels[0].layers||[]).map(layer=>layer.pulse??null)),before=moving(),clips=$('clipSelect').options.length;
      check(/\d/.test(before),'the glance has layers that move with the clip');
      $('motionPreset').value='Walk';$('addPreset').click();
      check(/person/i.test(status.textContent)&&moving()===before&&$('clipSelect').options.length===clips,'a motion that does not fit takes nothing away: '+status.textContent+' '+moving().slice(0,80));
      $('timeline').value=40;$('timeline').oninput();check(!broken.length,'and the figure still plays: '+broken[0])}
    $('motionClose').click();
    // A new clip starts without the shape keys of the one before, and the panel says so.
    {const {model:figure}=person({arm:60}),rest=figure.p.slice();figure.levels[0].name='Figure';figure.p[1]+=.05;recordLayer(figure,rest,'Lift');setPulse(figure.levels[0].layers,0,35,.25);
      install(figure);$('animate').click();$('fitPerson').click();
      check($('togglePulse').getAttribute('aria-pressed')==='true','the layer moves with the clip on screen');
      $('motionPreset').value='Walk';$('addPreset').click();$('motionPreset').value='Wave';$('addPreset').click();
      check($('clipSelect').value==='Wave'&&!mesh.levels[0].layers[0].pulse,'the new clip has no shape keys of its own');
      check($('togglePulse').getAttribute('aria-pressed')==='false'&&/Off/.test($('pulseHint').textContent),'and the panel says so: '+$('pulseHint').textContent);
      $('motionClose').click()}
    check(!broken.length,'no handler failed: '+broken[0]);
    document.body.dataset.rigging=checks+' checks';document.title='PASS';
  }catch(e){document.title='FAIL: '+e.message+' '+(e.stack||'').split('\n').slice(1,3).join(' ')}
})();
