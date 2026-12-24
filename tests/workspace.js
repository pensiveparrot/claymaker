'use strict';
// Layout, discovery and focus: can people find, reach and leave everything?
(async()=>{
  let checks=0;
  const check=(ok,label)=>{if(!ok)throw Error(label);checks++};
  const seen=el=>{const r=el.getBoundingClientRect();return r.width>0&&r.height>0&&el.checkVisibility({visibilityProperty:true,opacityProperty:true})};
  const press=(key,more={})=>{const e=new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...more});(document.activeElement||document.body).dispatchEvent(e);return e};
  const inside=(el,box=document.documentElement.getBoundingClientRect())=>{const r=el.getBoundingClientRect();return r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1};
  // Files are read in real time, even when the test clock runs faster.
  const until=async test=>{for(let i=0;i<600&&!test();i++)await new Promise(done=>setTimeout(done,5));check(test(),'waited for '+test)};
  idle=work=>setTimeout(work,0);warming='';
  try{
    // Every brush is on screen without scrolling.
    const rail=$('brushes');check([...rail.children].every(b=>seen(b)&&inside(b))&&rail.scrollHeight<=rail.clientHeight+1&&rail.scrollWidth<=rail.clientWidth+1,'all brushes fit');
    check([...rail.children].every(b=>b.getBoundingClientRect().width>=40&&b.getBoundingClientRect().height>=40),'and stay easy to hit');
    // A preview owns the model. What lies hidden beneath it does nothing, whoever presses it.
    {const before=mesh,steps=past.length;$('pinMesh').click();$('newMesh').click();const shown=mesh,levels=shown.levels.length,level=shown.level;
      for(const id of ['divide','lower','higher','invertMask','fillPaint'])$(id).click();$('pins').querySelector('button').click();
      check(preview&&mesh===shown&&mesh.levels.length===levels&&mesh.level===level&&past.length===steps&&!mesh.weights.some(Boolean)&&!mesh.paint.some(Boolean),'hidden controls leave a preview alone');
      $('cancelMesh').click();check(!preview&&mesh===before&&past.length===steps,'and Cancel returns the model as it was');$('pins').querySelector('button[aria-label^=Unpin],button[title^=Unpin]').click()}
    // One Export menu lists every format the table knows.
    $('exportMenu').click();check($('exportDialog').open&&document.activeElement.closest('#exportDialog'),'export opens with focus inside');
    for(const f of Object.values(MODEL_FORMATS)){const b=$(f.button);check(f.whole||b.closest('#exportDialog')&&seen(b)===!f.needs&&b.textContent.length>12,f.title+' has a described button')}
    check($('exportSize').textContent.includes('32,768'),'shows what will be written');
    const real=download;let saved;try{download=(name,data)=>saved={name,data};$('exportGLB').click()}finally{download=real}
    check(saved.name.endsWith('.glb')&&!$('exportDialog').open,'exporting closes the menu');check(document.activeElement===$('exportMenu'),'focus returns to the button');
    // The package for phones leaves the same way: a zip with the scene first and the paint as a picture.
    $('exportMenu').click();try{download=(name,data)=>saved={name,data};$('exportUSDZ').click()}finally{download=real}
    check(saved.name.endsWith('.usdz')&&saved.data[0]===80&&saved.data[1]===75&&Object.keys(usdPackage(saved.data).files).map(name=>name.split('.').pop()).join()==='usda,png'&&!$('exportDialog').open,'USDZ leaves as a package of a scene and a picture: '+saved.name);
    // New: shapes first, one featured example, older studies folded away.
    $('newMesh').click();const builder=$('builder');check($('shapes').getBoundingClientRect().top<$('figurineExample').getBoundingClientRect().top,'shapes come first');
    check(!$('olderStudies').open&&!seen($('atelierExample'))&&$('olderStudies').contains($('kingfisherExample')),'older studies are folded');
    check(inside($('createMesh'))&&builder.scrollWidth<=builder.clientWidth,'create stays in view');$('cancelMesh').click();
    // The storm opens like any example: both figures, both skeletons, both clips.
    // Without its Studio light, which software rendering takes minutes to draw.
    $('newMesh').click();openExample(()=>{const scene=inkStorm();scene.levels[0].look='Clay';return scene});const storm=mesh.levels[0];check(typeof $('stormExample').onclick==='function'&&storm.name==='Ink Storm'&&storm.rig.joints.length===71&&storm.rig.clips.length===1&&storm.partNames.includes('Dragon pearl')&&storm.partNames.includes('Left eye iris'),'Ink Storm opens');
    const count=mesh.weights.length;check(16*count<MAX_POINTS+16&&16*count>.98*MAX_POINTS,'and fills the limit after two subdivisions: '+16*count);validateRig(storm.rig,count);check([...$('liveHint').querySelectorAll('a')][0].href.endsWith('index.html?live'),'the live test is one click away');$('undo').click();
    // Command search reaches buttons, brushes and panels by name.
    press('k',{ctrlKey:true});const box=$('commandDialog'),field=$('commandText'),list=$('commandList');
    check(box.open&&document.activeElement===field&&list.children.length>30,'Ctrl+K lists commands: '+list.children.length);
    const type=text=>{field.value=text;field.oninput()};
    type('cre');check(list.firstElementChild.textContent.startsWith('Crease'),'typing narrows to '+list.firstElementChild?.textContent);
    press('ArrowDown');check(field.getAttribute('aria-activedescendant')===list.children[1]?.id,'arrows move the choice');press('ArrowUp');press('Enter');
    check(!box.open&&brush==='Crease','Enter runs it');
    press('k',{ctrlKey:true});type('stl');press('Enter');check(!box.open,'a format can be exported by name');
    press('k',{ctrlKey:true});type('pen pressure');check(list.firstElementChild.querySelector('span').textContent==='Pen pressure','a setting is listed by its name alone: '+list.firstElementChild?.textContent);
    type('scrolling');check(list.firstElementChild.querySelector('span').textContent==='Scrolling','without the choices it offers: '+list.firstElementChild?.textContent);press('Escape');box.close();
    press('k',{ctrlKey:true});type('zzzz');check(!list.children.length&&$('commandStatus').textContent.includes('No match'),'says when nothing matches');press('Escape');box.close();
    press('k',{ctrlKey:true});type('undo');check(list.firstElementChild.getAttribute('aria-disabled')==='true','unavailable commands say so');box.close();
    $('brushes').firstElementChild.click();
    // A recipe copied from a chat opens with one paste, fences and all.
    const recipe='```json\n'+JSON.stringify({name:'Pasted bell',look:'Anime',parts:[{make:'lathe',profile:[[0,1],[.2,.9],[.3,.3],[.45,0],[0,0]],finish:'Metal'}]})+'\n```',paste=text=>{const data=new DataTransfer();data.setData('text/plain',text);document.body.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))};
    yaw=.4;zoom=1.3;camera();$('newMesh').click();paste(recipe);await until(()=>mesh.levels[0].name==='Pasted bell');
    check(mesh.levels[0].name==='Pasted bell'&&look==='Anime'&&$('builder').hidden,'paste builds a recipe');check($('noticeText')?.textContent.includes('recipe')||$('status').textContent!==null,'and says so');
    paste('{"parts":[{"make":"blob"}]} ');await new Promise(done=>setTimeout(done,20));check(mesh.levels[0].name==='Pasted bell','plain text and broken recipes change nothing');
    paste('{"claymaker":"recipe","parts":[{"make":"blob"}]}');await until(()=>document.body.textContent.includes('recipe.parts[0].make: choose one of'));check(mesh.levels[0].name==='Pasted bell','a mistake is explained on screen');
    $('undo').click();check(mesh.levels[0].name!=='Pasted bell'&&look==='Clay'&&yaw===.4&&zoom===1.3,'undo brings back the last sculpt, its look and its camera');
    $('redo').click();check(mesh.levels[0].name==='Pasted bell'&&look==='Anime'&&yaw===0,'and redo the bell');$('undo').click();yaw=0;zoom=1;camera();
    // A second sculpt may replace the first or join it. Both ways are one undo step.
    const bell=(name,x)=>({claymaker:'recipe',name,parts:[{name,make:'lathe',at:[x,0,0],profile:[[0,1],[.2,.9],[.3,.3],[.45,0],[0,0]]}]}),steps=()=>past.length;
    paste(JSON.stringify(bell('Low bell',0)));await until(()=>mesh.levels[0].name==='Low bell');const low=mesh.weights.length,then=steps();
    paste(JSON.stringify(bell('High bell',2)));await until(()=>mesh.levels[0].name==='High bell');check(!$('noticeAction').hidden&&$('noticeAction').textContent==='Keep both','opening offers to keep both');
    $('noticeAction').click();check(mesh.levels[0].partNames.join()==='Low bell,High bell'&&mesh.weights.length===2*low&&steps()===then+1,'both stand in one scene');$('undo').click();check(mesh.levels[0].name==='Low bell'&&mesh.weights.length===low,'undo parts them');
    openFiles([new File(['v 5 0 0\nv 6 0 0\nv 5 1 0\nf 1 2 3'],'Chip.obj')]);await until(()=>$('importDialog').open);check(seen($('bothOption'))&&!$('keepBoth').checked,'imports ask, and replace by default');$('keepBoth').click();$('confirmImport').click();
    check(mesh.weights.length===low+3&&currentEdit==='Add · Chip','and can join as well');while(mesh.levels[0].name!=='Sculpt'&&past.length)$('undo').click();
    // A USD scene may come as several files. The one no other builds on is the scene, the others are followed.
    const usdGeo='#usda 1.0\n(\n defaultPrim = "Geo"\n)\ndef Xform "Geo"\n{\n def Mesh "Wedge"\n {\n  int[] faceVertexCounts = [3]\n  int[] faceVertexIndices = [0, 1, 2]\n  point3f[] points = [(0, 0, 0), (1, 0, 0), (0, 1, 0)]\n }\n}\n';
    const usdStage='#usda 1.0\n(\n upAxis = "Y"\n metersPerUnit = 1\n)\ndef Xform "Stage" (\n references = @./geo.usda@\n)\n{\n}\n';
    openFiles([new File([usdGeo],'geo.usda'),new File([usdStage],'stage.usda')]);await until(()=>$('importDialog').open);
    check($('importName').textContent==='stage.usd'&&$('triangleCount').value==='1'&&$('importNotes').hidden,'a USD scene dropped with the file it builds on opens whole: '+[$('importName').textContent,$('triangleCount').value,$('importNotes').textContent]);
    $('importDialog').close('cancel');
    // Alone, the scene says which file it needs. Two unrelated models are still refused.
    openFiles([new File([usdStage],'stage.usda')]);await until(()=>!$('notice').hidden&&$('noticeText').textContent.includes('geo.usda'));
    // The notice offers to fetch them. What is picked then joins the scene that was opened.
    check(!$('noticeAction').hidden&&$('noticeAction').textContent==='Add its files','a scene that lacks files offers to add them: '+$('noticeAction').textContent);
    $('noticeAction').click();$('file').onchange({target:{files:[new File([usdGeo],'geo.usda')],value:''}});await until(()=>$('importDialog').open);
    check($('importName').textContent==='stage.usd'&&$('triangleCount').value==='1'&&$('importNotes').hidden,'the files picked for a scene complete it: '+[$('importName').textContent,$('triangleCount').value]);
    $('importDialog').close('cancel');
    // A picker closed without a choice forgets the scene: the next file opens on its own.
    openFiles([new File([usdStage],'stage.usda')]);await until(()=>!loading&&!$('notice').hidden&&!$('noticeAction').hidden&&$('noticeText').textContent.includes('geo.usda'));
    $('noticeAction').click();$('file').oncancel();$('file').onchange({target:{files:[new File(['v 5 0 0\nv 6 0 0\nv 5 1 0\nf 1 2 3'],'Chip.obj')],value:''}});await until(()=>$('importDialog').open);
    check($('importName').textContent==='Chip.obj','a picker closed without a choice forgets the scene: '+$('importName').textContent);$('importDialog').close('cancel');
    openFiles([new File([usdGeo],'geo.usda'),new File(['v 5 0 0\nv 6 0 0\nv 5 1 0\nf 1 2 3'],'Chip.obj')]);check($('noticeText').textContent.startsWith('Drop one model at a time')&&$('noticeText').textContent.includes('USD'),'two models are refused, and the hint knows USD: '+$('noticeText').textContent);
    openFiles([new File(['x'],'notes.txt')]);check($('noticeText').textContent.includes('USD'),'the list of what opens names USD: '+$('noticeText').textContent);
    // A scene that opens in part says what it lacks, and its dialog offers to fetch that too.
    const usdHalf=usdStage+'def Mesh "Own"\n{\n int[] faceVertexCounts = [3]\n int[] faceVertexIndices = [0, 1, 2]\n point3f[] points = [(0, 0, 0), (1, 0, 0), (0, 1, 0)]\n}\n';
    openFiles([new File([usdHalf],'half.usda')]);await until(()=>$('importDialog').open);
    check($('triangleCount').value==='1'&&seen($('addFiles'))&&$('addFiles').textContent==='Add its files'&&$('importNotes').textContent.includes('geo.usda'),'a scene that opens in part offers to add its files: '+[$('triangleCount').value,$('importNotes').textContent]);
    $('addFiles').click();check(!$('importDialog').open,'asking for the files puts the import aside');
    $('file').onchange({target:{files:[new File([usdGeo],'geo.usda')],value:''}});await until(()=>$('importDialog').open&&$('triangleCount').value==='2');
    check(!seen($('addFiles'))&&!$('importNotes').textContent.includes('geo.usda')&&$('importName').textContent==='half.usd','with its files the scene is whole: '+[$('importName').textContent,$('importNotes').textContent]);
    $('importDialog').close('cancel');
    // A model that lacks nothing shows no such offer.
    openFiles([new File(['v 5 0 0\nv 6 0 0\nv 5 1 0\nf 1 2 3'],'Chip.obj')]);await until(()=>$('importDialog').open&&$('importName').textContent==='Chip.obj');
    check(!seen($('addFiles')),'a model that lacks nothing offers nothing to add');$('importDialog').close('cancel');
    // A dialog says that it closed a moment after it did. What opens in that moment must not be swept away with it.
    {const chip=name=>{const data=importOBJ(new TextEncoder().encode('v 5 0 0\nv 6 0 0\nv 5 1 0\nf 1 2 3'));data.levels[0].name=name;return data},late=dialog=>dialog.dispatchEvent(new Event('close'));
      reviewImport(chip('First'));$('importDialog').close('cancel');reviewImport(chip('Second'));late($('importDialog'));
      const steps=past.length;$('confirmImport').click();
      check(!$('importDialog').open&&past.length===steps+1&&mesh.levels[0].name==='Second'&&mesh.faces.length===3,'a model reviewed right after another was put aside is still imported: '+mesh.levels[0].name);$('undo').click();
      $('openSheet').click();$('closeSheet').click();$('openSheet').click();late($('sheetDialog'));const paper=$('sheetDialog').querySelector('canvas');
      check($('sheetDialog').open&&paper.width>1&&paper.height>1,'a model sheet opened again at once is not blank: '+paper.width);$('closeSheet').click();
      // The word of each closing still arrives in its own time. Let it, before the next check opens a dialog.
      await new Promise(done=>setTimeout(done,0))}
    // Animate docks beside the model, keeps the view, and orbits freely.
    $('newMesh').click();$('figurineExample').click();yaw=.5;pitch=.1;camera();
    $('animate').click();const dialog=$('motion'),dock=dialog.getBoundingClientRect(),bar=$('timelineBar').getBoundingClientRect(),stage=canvas.getBoundingClientRect();
    check(Math.abs(yaw-.5)<1e-9&&Math.abs(pitch-.1)<1e-9&&$('motionView').value==='current','opening keeps the camera');
    check(Math.abs(dock.right-innerWidth)<2&&dock.top>=$('exportMenu').getBoundingClientRect().bottom-1,'docks below the header');
    check(bar.left>=stage.left-1&&bar.right<=dock.left+1&&bar.bottom<=stage.bottom+1&&bar.height<90,'the timeline runs under the model');
    check(seen($('playMotion'))&&seen($('swing'))&&seen($('saveMotion'))&&inside($('saveMotion')),'play, pose and save need no scrolling');
    const at=(x,y,type,more={})=>dialog.dispatchEvent(new PointerEvent(type,{pointerId:5,isPrimary:true,button:0,clientX:stage.left+x,clientY:stage.top+y,bubbles:true,cancelable:true,...more}));
    dialog.setPointerCapture=()=>{};const y0=yaw;at(40,40,'pointerdown');at(120,60,'pointermove');at(120,60,'pointerup');check(yaw>y0+.3&&$('motionView').value==='current','dragging orbits while animating');
    const z0=zoom;dialog.dispatchEvent(new WheelEvent('wheel',{deltaY:-120,clientX:stage.left+300,clientY:stage.top+300,bubbles:true,cancelable:true}));check(zoom>z0,'the wheel zooms while animating');
    const j=$('joint').selectedIndex,rig=mesh.levels[0].rig;let picked=false;for(let x=.3;x<.7&&!picked;x+=.05)for(let y=.3;y<.8&&!picked;y+=.05){at(stage.width*x,stage.height*y,'pointerdown');at(stage.width*x,stage.height*y,'pointerup');picked=$('joint').selectedIndex!==j}check(picked,'a tap still selects a joint');
    // Keys of the current joint are marked along the timeline.
    const keyed=rig.joints.findIndex(q=>q[5]?.length>2);$('joint').selectedIndex=keyed;$('joint').onchange();check($('keyMarks').children.length===rig.joints[keyed][5].length,'keys are marked on the timeline');
    // Leaving by accident is recoverable.
    $('timeline').value=rig.joints[keyed][5][0][0];$('timeline').oninput();$('swing').value=33;$('swing').oninput();const edited=jointAngle({...mesh.levels[0].rig.joints[keyed]},+$('timeline').value);
    $('motionClose').click();check(!dialog.open&&!$('noticeAction').hidden&&$('noticeAction').textContent.includes('Restore'),'discarded edits can be restored');
    $('noticeAction').click();check(dialog.open&&$('joint').selectedIndex===keyed&&+$('swing').value===33,'and come back exactly');$('saveMotion').click();check(jointAngle(mesh.levels[0].rig.joints[keyed],rig.joints[keyed][5][0][0])===33,'then save');
    // Left-handed, the options are on the left. Animate sits over them there, and the figure keeps its place.
    $('leftHand').checked=true;applyInputOptions(false);resize();$('animate').click();
    {const dock=dialog.getBoundingClientRect(),bar=$('timelineBar').getBoundingClientRect(),stage=canvas.getBoundingClientRect(),panel=$('inspector').getBoundingClientRect();
      check(dialog.open&&dock.left<2&&Math.abs(dock.right-panel.right)<2&&dock.right<=stage.left+1,`left-handed, Animate sits over the options and leaves the figure in view: panel ${Math.round(dock.left)} to ${Math.round(dock.right)}, figure from ${Math.round(stage.left)}`);
      check(bar.left>=stage.left-1&&bar.right<=stage.right+1&&bar.width>300&&bar.bottom<=stage.bottom+1,'and the timeline runs under the figure, '+Math.round(bar.width)+' px wide');
      check(seen($('playMotion'))&&seen($('swing'))&&inside($('saveMotion')),'with play, pose and save in view');}
    $('cancelMotion').click();$('leftHand').checked=false;applyInputOptions(false);resize();check(!dialog.open&&!document.body.classList.contains('leftHand'),'and back to the right hand');
    // Focus always lands somewhere sensible after a dialog.
    check(document.activeElement===$('animate'),'focus returns to Animate');
    // In the parts browser only the list of matches is tall. A choice of one is a single line.
    $('motionClose').open&&$('motionClose').click();[...$('brushes').children].find(b=>b.textContent==='Mask').click();$('islandShape').click();$('partBrowser').open=true;
    for(const id of ['partFinish','partFormat'])check($(id).getBoundingClientRect().height<50,id+' is one line tall: '+$(id).getBoundingClientRect().height);
    check($('partResults').getBoundingClientRect().height>90,'the matches keep their four lines');$('partBrowser').open=false;
    // Nothing on the page overflows sideways, also with larger controls.
    // Nothing that floats over the picture lies on another: with small and large controls, and in Solo, where one more button floats.
    const apart=state=>{
      const afloat=['.views','.viewportTools','#navBar','#display','#exitSolo','#modelInfo'].map(s=>document.querySelector(s)).filter(seen).map(el=>[el.id||el.className,el.getBoundingClientRect()]);
      for(const [a,ra] of afloat)for(const [b,rb] of afloat)check(a>=b||ra.right<=rb.left+1||rb.right<=ra.left+1||ra.bottom<=rb.top+1||rb.bottom<=ra.top+1,`${a} lies clear of ${b}, ${state}`);
    };
    for(const big of [false,true]){document.body.classList.toggle('largeUI',big);resize();check(document.documentElement.scrollWidth<=innerWidth,'no sideways scroll, large '+big);check($('inspector').scrollWidth<=$('inspector').clientWidth+1,'inspector fits, large '+big);
      apart('large '+big);$('exitSolo').hidden=false;apart('in Solo, large '+big);$('exitSolo').hidden=true}
    // The left-handed layout mirrors the page and still fits it, with not one pixel to scroll sideways.
    $('leftHand').checked=true;applyInputOptions(false);resize();
    check(document.body.classList.contains('leftHand')&&$('brushes').getBoundingClientRect().left>canvas.getBoundingClientRect().left,'left-handed puts the brushes on the right');
    check(document.documentElement.scrollWidth<=innerWidth,`no sideways scroll, left-handed: ${document.documentElement.scrollWidth} in ${innerWidth}`);apart('left-handed');
    $('leftHand').checked=false;applyInputOptions(false);resize();check(!document.body.classList.contains('leftHand'),'and back');
    document.body.classList.remove('largeUI');
    document.body.dataset.workspace=checks+' checks';document.title='PASS';
  }catch(e){document.title='FAIL: '+e.message+' '+(e.stack||'').split('\n').slice(1,3).join(' ')}
})();
