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
    const stage=canvas.closest('section'),backdrop=()=>getComputedStyle(stage).backgroundImage;
    check(stage.dataset.look==='Anime'&&backdrop().includes('rgb(148, 144, 150)'),'Anime lights the backdrop behind the figure, like paper behind a drawing: '+backdrop().slice(0,90));
    $('lookSwitch').children[2].click();const studioTone=paint(8);check(look==='Studio'&&studioTone.join()!==animeTone.join()&&gl.getError()===0,'Studio draws');
    check(studioCount===8,'Studio refines in steps');paint(4);check(studioCount===12,'a resting view keeps refining');
    yaw+=.2;camera();paint(4);check(studioCount===4,'moving the camera starts again');yaw-=.2;camera();
    document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'k',bubbles:true,cancelable:true}));check(look==='Clay','K cycles looks');
    check(stage.dataset.look==='Clay'&&!backdrop().includes('rgb(148, 144, 150)'),'and Clay keeps the dark room');
    mesh.levels[0].look=undefined;check(encode(mesh)===start,'looks leave geometry alone');
    // The Anime look follows the rules of hand-drawn cel shading.
    {
      const view=()=>[2*scale/canvas.clientWidth,2*scale/canvas.clientHeight,2*panX/canvas.clientWidth,-2*panY/canvas.clientHeight];
      const R=Math.hypot(mesh.p[0],mesh.p[1],mesh.p[2])*scale*.82,luma=c=>.2126*c[0]+.7152*c[1]+.0722*c[2],rich=c=>(Math.max(...c.slice(0,3))-Math.min(...c.slice(0,3)))/Math.max(1,...c.slice(0,3));
      // Where the surface faces the lamp, and where it faces away but still shows.
      const tones=()=>{renderModel(rotation,view(),true);const at=(x,y)=>pixel(.5+x*R/canvas.clientWidth,.5-y*R/canvas.clientHeight);return [at(light[0],light[1]),at(-light[0],-light[1])]};
      const fill=hex=>{$('pigment').value=hex;$('pigment').dispatchEvent(new Event('input',{bubbles:true}));$('fillPaint').click()};
      const steps=past.length;
      [...$('brushes').children].find(b=>b.textContent==='Paint').click();$('lookSwitch').children[1].click();
      fill('#2c2a32');let [lit,dark]=tones();
      check(luma(lit)-luma(dark)>=26&&lit[2]-lit[0]>=8,'near-black clay still shows two tones, the lit one cooler: '+lit+' / '+dark);
      fill('#bc1a28');[lit,dark]=tones();
      check(rich(dark)-rich(lit)>=.03&&luma(dark)<luma(lit),'a shadow is richer in color, not only darker: '+lit+' / '+dark);
      fill('#ffe2d3');mesh.levels[0].finishes=['Skin'];[lit,dark]=tones();
      check(dark[0]-dark[2]>lit[0]-lit[2]+6,'skin turns warmer in shadow: '+lit+' / '+dark);
      // Lines: thinner on hair than on cloth, and heavier where the form turns away from the lamp.
      const ink=()=>{renderModel(rotation,view(),true);const w=canvas.width,h=canvas.height,data=new Uint8Array(4*w*h);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
        let left=0,right=0,all=0;for(let y=0;y<h;y++)for(let x=0;x<w;x++){const a=data[4*(y*w+x)+3]/255;all+=a;if(y>h/2){if(x<w/2)left+=a;else right+=a}}return {left,right,all}};
      mesh.levels[0].finishes=['Cloth'];const cloth=ink();mesh.levels[0].finishes=['Hair'];const hair=ink();
      check(cloth.all-hair.all>100,'hair gets a finer line than cloth: '+(cloth.all-hair.all).toFixed(0)+' pixels');
      check(light[0]<0&&cloth.right-cloth.left>30,'the line is heavier on the side away from the lamp: '+(cloth.right-cloth.left).toFixed(0)+' pixels');
      delete mesh.levels[0].finishes;while(past.length>steps)$('undo').click();
      $('lookSwitch').children[0].click();[...$('brushes').children].find(b=>b.textContent==='Standard').click();mesh.levels[0].look=undefined;
      check(encode(mesh)===start,'and the sphere is as it was');
    }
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
    // Playback poses on the graphics card. It must draw what the exact pose draws.
    const whole=()=>{const c=new Uint8Array(4*canvas.width*canvas.height);gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,c);return c};
    const differ=(a,b)=>{let far=0,solid=0;for(let i=0;i<a.length;i+=4){if(a[i+3]||b[i+3])solid++;if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>60)far++}return far/solid};
    const actor=mesh.levels[0],resting=mesh.p.slice(),lit=n.slice(),out=mesh.p.slice(),facing=n.slice(),empty=mesh;let widest=0,parted=0;
    for(const [style,clip,f] of [['Clay','Flourish',52],['Anime','Flourish',38],['Clay','Idle',103]]){
      if(actor.rig.clip!==clip)switchClip(actor.rig,actor.layers,0);const pulses=activePulses(mesh);
      const bones=poseRig(actor.rig,f,resting,out,lit,facing,mesh.faces,pulses);
      look=style;mesh={...empty,p:out};const kept=n;n=facing;dirty|=GEOMETRY;pendingRanges=null;paint();const exact=whole(),box=structuredClone(modelBounds());n=kept;mesh=empty;
      check(beginPlayback(actor.rig,resting,lit,pulses),'playback is available');const world=playbackFrame(f);check(world.every((m,i)=>m.every((x,k)=>near(x,bones[i][k],1e-6))),'the same bones');
      paint();const quick=whole(),share=differ(exact,quick);widest=Math.max(widest,share);check(share<.012,`${style} ${clip} ${f}: ${(100*share).toFixed(2)}% of the figure differs`);
      check(modelBounds().lo.every((x,k)=>x<=box.lo[k]+1e-5)&&modelBounds().hi.every((x,k)=>x>=box.hi[k]-1e-5),'shadows reach every pose');
      paint();playbackFrame(f+9);paint();parted=Math.max(parted,differ(quick,whole()));endPlayback();dirty|=GEOMETRY;pendingRanges=null;paint();check(gl.getError()===0,'no graphics errors');
    }
    check(parted>.03,'later frames look different');
    // Moving frames borrow shadows from a coarser level and draw clear parts once.
    if(actor.rig.clip!=='Idle')switchClip(actor.rig,actor.layers,0);
    install(subdivide(mesh));const all=mesh.faces.length,cage=mesh.levels[0].faces.length,plain=gl.drawElements;let drawn=0,calls=0;gl.drawElements=function(mode,amount,...rest){drawn+=amount;calls++;return plain.call(gl,mode,amount,...rest)};
    try{
      const spent=(style,samples)=>{chooseLook(style,false);yaw+=.01;camera();drawn=0;paint(samples);const moving=drawn;drawn=0;paint(samples);return [moving,drawn]};
      const [turn,rest]=spent('Studio',1);check(turn<=all+2*cage+.05*all&&rest>=3*all,`Studio in motion draws ${(turn/all).toFixed(2)} x the model, at rest ${(rest/all).toFixed(2)} x`);
      const [spin,still]=spent('Anime');check(spin<=2*all+cage+.05*all&&still>=3*all,`Anime in motion draws ${(spin/all).toFixed(2)} x, at rest ${(still/all).toFixed(2)} x`);
      const [,once]=spent('Clay');check(once===all,'Clay draws it once');
    }finally{gl.drawElements=plain}
    document.documentElement.dataset.studio=`${checks} checks / playback on the graphics card differs from the exact pose in ${(100*widest).toFixed(2)}% of the figure`;document.title='PASS';
  }catch(error){document.title='FAIL: '+error.message+' '+(error.stack||'').split('\n').slice(1,3).join(' ')}
})();
