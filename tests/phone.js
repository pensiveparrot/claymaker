'use strict';
// A phone held upright, 390 by 780. Work that needs the model in view must
// leave it in view: the panel of New, Transform, Animate and of a shape being
// mixed in takes the lower part of the screen, and the picture keeps the rest.
// What a button, a key or a wheel did on a wide screen, some button or gesture
// still does here: Frame, Exit Solo, two fingers that zoom the figure in Animate.
(async()=>{
  let checks=0;
  const check=(ok,label)=>{if(!ok)throw Error(label);checks++};
  const box=el=>el.getBoundingClientRect();
  const seen=el=>{const r=box(el);return r.width>0&&r.height>0&&el.checkVisibility({visibilityProperty:true,opacityProperty:true})};
  const onScreen=el=>{const r=box(el);return seen(el)&&r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1};
  // The browser tells the app of a new box for the picture in its own time, a
  // frame later, and under the test clock frames come when they please. So the
  // page gives a moment for it and then tells the app itself, as the other pages do.
  const fits=()=>Math.abs(canvas.height-canvas.clientHeight*devicePixelRatio)<=1&&Math.abs(canvas.width-canvas.clientWidth*devicePixelRatio)<=1;
  const settle=async()=>{for(let i=0;i<20&&!(i&&fits());i++)await new Promise(done=>setTimeout(done,10));if(!fits())resize()};
  const level=()=>check(document.documentElement.scrollWidth<=innerWidth,'nothing sticks out sideways');
  // The model is in view when the picture is, and nothing lies over the picture.
  const clear=(panel,name)=>{
    const picture=box(canvas),sheet=box(panel),room=box(document.querySelector('main')).height;
    check(seen(panel)&&sheet.width>=innerWidth-2,name+' is as wide as the screen: '+Math.round(sheet.width));
    check(picture.bottom<=sheet.top+1,`${name} lies below the picture, not over it: picture to ${Math.round(picture.bottom)}, panel from ${Math.round(sheet.top)}`);
    // Each gets its share of what the header and the status line leave: on a small phone that is little, but never a sliver.
    check(picture.height>=.42*room&&picture.height>=200&&picture.width>=innerWidth-2,`the picture stays large: ${Math.round(picture.width)} by ${Math.round(picture.height)} of ${Math.round(room)}`);
    check(sheet.bottom<=innerHeight+1&&sheet.height>=.42*room&&sheet.height>=200,`${name} is within the screen and tall enough to work in: ${Math.round(sheet.height)} of ${Math.round(room)}`);
    level();
  };
  const drawn=()=>check(fits(),`the picture is drawn at the size of its box: ${canvas.width} by ${canvas.height} for ${canvas.clientWidth} by ${canvas.clientHeight}`);
  idle=work=>setTimeout(work,0);warming='';
  try{
    check(innerWidth<=560,'the window is as narrow as a phone: '+innerWidth);
    const whole=box(canvas).height;
    check(whole>=420,'at rest the picture has most of the screen: '+Math.round(whole));level();
    // Every brush can be reached by a thumb, and the options wait behind their button.
    check(seen($('panelToggle'))&&!seen($('inspector')),'the options are put away');
    $('panelToggle').click();check(seen($('inspector'))&&$('panelToggle').getAttribute('aria-expanded')==='true','Options brings them');
    canvas.dispatchEvent(new PointerEvent('pointerdown',{pointerId:1,pointerType:'touch',isPrimary:true,button:0,buttons:1,clientX:60,clientY:300,bubbles:true}));
    canvas.dispatchEvent(new PointerEvent('pointerup',{pointerId:1,pointerType:'touch',isPrimary:true,button:0,clientX:60,clientY:300,bubbles:true}));
    check(!seen($('inspector')),'and drawing puts them away again');
    // A model that was pushed out of sight comes back at one press.
    panX=300;panY=-200;zoom=3;camera();
    check(onScreen($('frame')),'Frame is on the screen');
    $('frame').click();check(panX===0&&panY===0,'and brings the model back');
    // On a touch screen every button is 38 px tall by a rule of its own. Here, with a mouse, the floor is 24.
    check(box($('frame')).height>=24&&box($('frame')).width>=44,'it is large enough to hit');
    // New: the shape is seen while it is chosen.
    $('newMesh').click();await settle();
    clear($('builder'),'New');drawn();
    check(onScreen($('createMesh'))&&onScreen($('cancelMesh')),'Create and Cancel are on the screen');
    check(!seen($('brushes')),'the brushes, of no use now, make room');
    $('cancelMesh').click();await settle();
    check(Math.abs(box(canvas).height-whole)<=1&&seen($('brushes')),'Cancel returns the whole picture and the brushes');drawn();
    // Transform: the model is seen while it is moved.
    $('transform').click();await settle();
    clear($('transformPanel'),'Transform');drawn();
    check(onScreen($('applyTransform'))&&onScreen($('cancelTransform')),'Apply and Cancel are on the screen');
    $('cancelTransform').click();await settle();
    check(Math.abs(box(canvas).height-whole)<=1,'Cancel returns the whole picture');
    // A pinned shape is mixed in, and the strength of a layer set, with the model in view as well.
    $('pinMesh').click();mesh.positions[1]+=.2;refresh();$('pins').querySelector('.mixPin').click();await settle();
    check($('mixDialog').open&&preview?.kind==='Shape mix','the mix opens');
    clear($('mixDialog'),'Mix');drawn();
    check(onScreen($('mixAmount'))&&onScreen($('applyMix'))&&onScreen($('cancelMix'))&&onScreen($('keepLayer')),'the share, Apply, Keep and Cancel are on the screen');
    check(!seen($('navBar'))&&!seen($('display')),'what cannot be used meanwhile leaves the small picture to the model');
    $('cancelMix').click();await settle();mesh.positions[1]-=.2;refresh();
    check(!$('mixDialog').open&&!preview&&Math.abs(box(canvas).height-whole)<=1&&seen($('brushes'))&&seen($('navBar')),'Cancel returns the whole picture');drawn();
    // Animate: the figure is seen while it is posed.
    $('newMesh').click();$('olderStudies').open=true;$('figureExample').click();await settle();
    check(!preview&&mesh.levels[0].rig,'a figure with joints is open');
    $('animate').click();await settle();
    clear($('motion'),'Animate');drawn();
    check(onScreen($('playMotion'))&&onScreen($('timeline')),'Play and the timeline are on the screen at once');
    check(onScreen($('saveMotion'))&&onScreen($('cancelMotion'))&&onScreen($('motionClose')),'and so are Save, Cancel and Close');
    // The dots of the skeleton lie on the figure, in the picture.
    $('showRig').click();await settle();
    const picture=box(canvas),dots=[...$('bones').querySelectorAll('circle')].map(box);
    check(dots.length>5&&dots.every(d=>d.left>=picture.left-8&&d.right<=picture.right+8&&d.top>=picture.top-8&&d.bottom<=picture.bottom+8),'every joint dot lies in the picture');
    // A touch on the figure chooses its joint, as on a wide screen.
    const before=$('joint').selectedIndex,dot=dots.find((d,i)=>i!==before)||dots[0],at=dots.indexOf(dot);
    $('bones').querySelectorAll('circle')[at].dispatchEvent(new PointerEvent('pointerdown',{pointerId:3,pointerType:'touch',isPrimary:true,button:0,buttons:1,clientX:dot.left+dot.width/2,clientY:dot.top+dot.height/2,bubbles:true}));
    $('bones').querySelectorAll('circle')[at]?.dispatchEvent(new PointerEvent('pointerup',{pointerId:3,pointerType:'touch',isPrimary:true,button:0,clientX:dot.left+dot.width/2,clientY:dot.top+dot.height/2,bubbles:true}));
    check($('joint').selectedIndex===at&&at!==before,'a touched dot becomes the joint in hand');
    // Fingers on the figure belong to the app, not to the browser's own scrolling and zooming. The list of controls still scrolls.
    check(getComputedStyle($('motion')).touchAction==='none'&&getComputedStyle($('motionBody')).touchAction!=='none','the figure takes every touch, the controls still scroll');
    // Two fingers zoom and move the view, as they do while sculpting. One still turns it.
    const stage=box(canvas),cx=stage.left+stage.width/2,cy=stage.top+stage.height/2,held=$('joint').selectedIndex;
    const finger=(type,id,x,y)=>$('motion').dispatchEvent(new PointerEvent(type,{pointerId:id,pointerType:'touch',isPrimary:id===11,button:type==='pointermove'?-1:0,buttons:type==='pointerup'?0:1,clientX:x,clientY:y,bubbles:true,cancelable:true}));
    const size=zoom,turn=yaw,tilt=pitch;panX=panY=0;
    finger('pointerdown',11,cx-30,cy);finger('pointerdown',12,cx+30,cy);
    finger('pointermove',11,cx-60,cy);finger('pointermove',12,cx+60,cy);
    check(Math.abs(zoom/size-2)<.01&&yaw===turn&&pitch===tilt,'two fingers moving apart zoom in without turning: '+(zoom/size).toFixed(3));
    finger('pointermove',11,cx-35,cy+10);finger('pointermove',12,cx+85,cy+10);
    check(Math.abs(panX-25)<.5&&Math.abs(panY-10)<.5&&Math.abs(zoom/size-2)<.01,`two fingers moving together move the view: ${panX.toFixed(1)}, ${panY.toFixed(1)}`);
    finger('pointerup',12,cx+85,cy+10);finger('pointermove',11,cx,cy+60);
    check(yaw===turn&&pitch===tilt&&Math.abs(panX-25)<.5,'the finger that stays does not turn the view by surprise');
    finger('pointerup',11,cx,cy+60);
    check($('joint').selectedIndex===held,'and lifting them chooses no joint');
    finger('pointerdown',11,cx,cy);finger('pointermove',11,cx+40,cy);finger('pointerup',11,cx+40,cy);
    check(yaw!==turn&&Math.abs(zoom/size-2)<.01,'one finger still turns the view');
    $('cancelMotion').click();await settle();
    check(!$('motion').open&&Math.abs(box(canvas).height-whole)<=1&&seen($('brushes')),'Cancel returns the whole picture and the brushes');drawn();
    check(Math.abs(zoom/size-2)>.5,'and the view from before Animate');
    // Solo on one part: the way out is in plain view, and nothing that floats over the picture lies on another.
    const apart=state=>{
      const afloat=['.views','.viewportTools','#navBar','#display','#exitSolo'].map(s=>document.querySelector(s)).filter(seen).map(el=>[el.id||el.className,box(el)]);
      for(const [a,ra] of afloat)for(const [b,rb] of afloat)check(a>=b||ra.right<=rb.left+1||rb.right<=ra.left+1||ra.bottom<=rb.top+1||rb.bottom<=ra.top+1,`${a} lies clear of ${b}, ${state}`);
    };
    apart('at rest');
    $('newMesh').click();$('olderStudies').open=true;$('kingfisherExample').click();await settle();
    [...$('brushes').children].find(b=>b.textContent==='Mask').click();$('islandShape').click();$('soloPart').click();
    const out=$('exitSolo'),spot=box(out);
    check(solo&&onScreen(out)&&document.elementFromPoint(spot.left+spot.width/2,spot.top+spot.height/2)===out,'in Solo, Exit Solo is in plain view');
    apart('in Solo');level();
    // Large controls, an option for hands that need them, take more room and still keep apart.
    document.body.classList.add('largeUI');apart('in Solo with large controls');document.body.classList.remove('largeUI');
    out.click();check(!solo&&!seen(out),'and one press returns the whole figure');
    document.body.dataset.phone=`${innerWidth} by ${innerHeight}: picture ${Math.round(whole)} high at rest · ${checks} checks`;document.title='PASS';
  }catch(e){document.title='FAIL: '+e.message+' '+(e.stack||'').split('\n').slice(1,2).join(' ')}
})();
