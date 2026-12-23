'use strict';
// Editor checks for the figurine, looks, clips, axes and draft recovery.
(async()=>{
  let checks=0;
  const check=(ok,label)=>{if(!ok)throw Error(label);checks++};
  const near=(a,b,e=1e-4)=>Math.abs(a-b)<=e;
  const pixel=(x=.5,y=.5)=>{const c=new Uint8Array(4);gl.readPixels(Math.round(canvas.width*x),Math.round(canvas.height*(1-y)),1,1,gl.RGBA,gl.UNSIGNED_BYTE,c);return [...c]};
  const paint=(samples)=>{renderModel(rotation,[2*scale/canvas.clientWidth,2*scale/canvas.clientHeight,2*panX/canvas.clientWidth,-2*panY/canvas.clientHeight],true,samples);return pixel()};
  try{
    // Looks change the picture, never the model.
    const start=encode(mesh),clayTone=paint();
    check($('lookSwitch').children.length===3&&$('lookSwitch').children[0].getAttribute('aria-pressed')==='true','look switch starts on Clay');
    $('lookSwitch').children[1].click();check(look==='Anime'&&$('lookSwitch').children[1].getAttribute('aria-pressed')==='true','Anime look');
    const animeTone=paint();check(animeTone.join()!==clayTone.join()&&animeTone[3]===255&&gl.getError()===0,'Anime draws');
    $('lookSwitch').children[2].click();const studioTone=paint(8);check(look==='Studio'&&studioTone.join()!==animeTone.join()&&gl.getError()===0,'Studio draws');
    check(studioCount===8,'Studio refines in steps');paint(4);check(studioCount===12,'a resting view keeps refining');
    yaw+=.2;camera();paint(4);check(studioCount===4,'moving the camera starts again');yaw-=.2;camera();
    document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'k',bubbles:true,cancelable:true}));check(look==='Clay','K cycles looks');
    mesh.levels[0].look=undefined;check(encode(mesh)===start,'looks leave geometry alone');
    // The figurine opens posed, rigged and in its own look.
    $('newMesh').click();$('figurineExample').click();
    const base=mesh.levels[0],rig=base.rig;
    check(look==='Anime'&&near(pitch,FIGURE_TILT)&&rig.clip==='Idle'&&rig.clips[0].name==='Flourish','figurine opens ready');
    check(mesh.mask.length<=MAX_POINTS&&base.finishes.length===meshIslands(mesh).groups.length&&base.partNames.includes('Left eye iris'),'named parts with finishes');
    validateRig(rig,mesh.weights.length);validateLayers(base.layers,mesh.weights.length);
    const saved=encode(mesh),opened=decode(saved);check(encode(opened)===saved&&opened.levels[0].look==='Anime'&&opened.levels[0].rig.turns.some(Boolean),'figurine project returns exactly');
    // Nothing important sinks through the stand in either clip.
    const stand=base.partNames.indexOf('Stand'),labels=meshIslands(mesh).labels,top=Math.max(...meshIslands(mesh).groups[stand].map(v=>mesh.p[3*v+1]));
    const test=structuredClone(rig),layers=structuredClone(base.layers),p=mesh.p.slice(),nn=n.slice(),count=mesh.mask.length;
    for(const name of ['Idle','Flourish']){
      if(test.clip!==name)switchClip(test,layers,0);
      let low=Infinity,moved=0,face=0;
      for(let f=0;f<120;f+=6){
        poseRig(test,f,mesh.p,p,n,nn,mesh.faces,layers.filter(l=>l.pulse));
        for(let v=0;v<count;v+=3){
          const part=base.partNames[labels[v]];
          if(/^(Bristles|Petal|Brush)/.test(part)){const r=Math.hypot(p[3*v]-.13,p[3*v+2]);if(r<.5)low=Math.min(low,p[3*v+1]-top)}
          moved=Math.max(moved,Math.abs(p[3*v]-mesh.p[3*v])+Math.abs(p[3*v+1]-mesh.p[3*v+1]));
        }
        check(p.every(Number.isFinite),name+' finite');
      }
      check(low>-.01,`${name} brush clears the stand by ${low.toFixed(3)}`);check(name==='Idle'?moved>.02&&moved<.4:moved>1,`${name} travel ${moved.toFixed(2)}`);
    }
    // Clips and axes in the Animate panel.
    $('animate').click();
    check($('clipSelect').options.length===2&&$('clipSelect').selectedOptions[0].textContent==='Idle','clip list');
    $('joint').selectedIndex=[...$('joint').options].findIndex(o=>o.textContent==='Head');$('joint').onchange();
    const tabs=[...$('axisTabs').children];check(tabs.every(b=>b.dataset.keyed==='true'),'all three head axes are keyed');
    tabs[1].click();check(tabs[1].getAttribute('aria-pressed')==='true'&&$('keyStrip').children.length===8,'Y keys shown');
    $('timeline').value=0;$('timeline').oninput();check(!$('swing').disabled&&!$('setKey').disabled===false,'frame 0 is an editable seam key');
    $('exactAngle').value=130;$('exactAngle').onchange();check(+$('swing').max===180&&+$('swing').value===130,'range widens past 45 degrees');
    $('clipSelect').value='Flourish';$('clipSelect').onchange();check($('timeline').value==='0'&&$('keyStrip').children.length>0,'switch clip');
    $('clipTitle').value='Bow';$('clipCopy').click();check($('clipSelect').options.length===3&&$('clipSelect').value==='Bow','duplicate clip');
    $('clipTitle').value='Bow';$('clipNew').click();check($('clipStatus').textContent.includes('taken')&&$('clipSelect').options.length===3,'names stay unique');
    $('clipDelete').click();check($('clipSelect').options.length===2&&$('clipSelect').value==='Flourish','delete clip');
    $('joint').selectedIndex=[...$('joint').options].findIndex(o=>o.textContent==='Left tail 1');$('joint').onchange();
    $('swayDegrees').value=9;$('swayLag').value=5;$('applySway').click();check($('swayStatus').textContent.startsWith('7 joints'),'sway reaches the whole chain');
    $('saveMotion').click();
    const kept=mesh.levels[0].rig;check(kept.clip==='Flourish'&&kept.clips.length===1&&kept.clips[0].name==='Idle','clips saved');
    $('undo').click();check(encode(mesh)===saved,'motion edits undo');
    // Finishes per part.
    $('maskBrush').click();$('islandShape').click();$('partNumber').value=stand+1;$('partNumber').dispatchEvent(new Event('input',{bubbles:true}));
    check($('partFinish').value==='Matte','finish of the chosen part');$('partFinish').value='Metal';$('partFinish').onchange();
    check(mesh.levels[0].finishes[stand]==='Metal'&&base.finishes[stand]==='Matte','finish edits copy the list');$('undo').click();check(mesh.levels[0].finishes[stand]==='Matte','finish undo');
    // A recovered draft keeps everything a project keeps.
    const draft=draftRecord(mesh,'id'),restored=restoreDraft(structuredClone(draft));
    check(encode(restored)===encode(mesh),'draft keeps rig, clips, layers, names, finishes and look');
    document.documentElement.dataset.studio=checks+' checks';document.title='PASS';
  }catch(error){document.title='FAIL: '+error.message+' '+(error.stack||'').split('\n').slice(1,3).join(' ')}
})();
