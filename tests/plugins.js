'use strict';
// Can someone extend ClayMaker with one small file, and take it out again?
(async()=>{
  let checks=0;
  const check=(ok,label)=>{if(!ok)throw Error(label);checks++};
  const until=async test=>{for(let i=0;i<600&&!test();i++)await new Promise(done=>setTimeout(done,5));check(test(),'waited for '+test)};
  const refuses=(work,words)=>{let said='';try{work()}catch(error){said=error.message}check(said.includes(words),`expected "${words}", got "${said}"`)};
  const names=()=>[...$('brushes').children].map(b=>b.textContent).join();
  const find=text=>{openCommands();const found=commands.filter(c=>c.name.includes(text));commandDialog.close();return found};
  idle=work=>setTimeout(work,0);warming='';
  try{
    const kept=[];pluginStore.load=()=>kept[0]??[];pluginStore.save=list=>{kept[0]=structuredClone(list)};
    const before={brushes:names(),formats:Object.keys(MODEL_FORMATS).join(),shapes:$('shapes').children.length,accept:$('file').accept};
    // The example in the plugins folder, loaded with a plain script tag.
    await new Promise((ok,fail)=>{const s=document.createElement('script');s.src='plugins/example.js';s.onload=ok;s.onerror=()=>fail(Error('plugins/example.js did not load'));document.body.append(s)});
    check(plugins.length===1&&plugins[0].adds.length===4,'one plugin adds four things: '+plugins[0]?.adds);
    // Its brush turns points around the brush center and leaves the rest alone.
    [...$('brushes').children].find(b=>b.textContent==='Swirl').click();check(brush==='Swirl'&&names().endsWith('Swirl'),'the brush joins the rail');
    const shape=mesh.p.slice(),stage=canvas.getBoundingClientRect(),poke=(type,x,y)=>canvas.dispatchEvent(new PointerEvent(type,{pointerId:3,isPrimary:true,button:0,buttons:type==='pointerup'?0:1,pressure:.5,clientX:stage.left+x,clientY:stage.top+y,bubbles:true,cancelable:true}));
    canvas.setPointerCapture=()=>{};poke('pointerdown',stage.width/2,stage.height/2);poke('pointerup',stage.width/2,stage.height/2);
    const moved=[...mesh.mask.keys()].filter(v=>mesh.p[3*v]!==shape[3*v]||mesh.p[3*v+1]!==shape[3*v+1]);
    check(moved.length>20&&moved.length<mesh.mask.length/3,'a dab swirls '+moved.length+' points');
    $('undo').click();check(mesh.p.every((v,i)=>v===shape[i]),'and undo puts them back');
    // Its command is one undo step, and masked points stay where they are.
    const twist=find('Twist')[0];check(twist?.group==='Plugin','the command can be found');
    mesh.weights.fill(1,0,200);twist.run();check(currentEdit==='Twist'&&mesh.p.some((v,i)=>v!==shape[i]),'the command edits');
    check(mesh.p.subarray(0,600).every((v,i)=>v===shape[i]),'the mask protects');$('undo').click();check(mesh.p.every((v,i)=>v===shape[i]),'one undo step');mesh.weights.fill(0);
    // Its shape is offered beside the built-in ones and can be stretched.
    $('newMesh').click();const star=[...$('shapes').children].find(b=>b.textContent==='Star');star.click();check(star.getAttribute('aria-pressed')==='true'&&mesh.faces.length/3===40,'the shape builds: '+mesh.faces.length/3);
    dimensions[0].value=50;previewScale();check(Math.max(...mesh.p.filter((_,i)=>i%3===0))<.6,'and scales');$('createMesh').click();check(mesh.levels[0].name==='Star'&&currentEdit==='New · Star','creating it is an ordinary edit');
    // It starts at any level, as a built-in shape does. The plugin built one; the finer ones come from plain splitting.
    {const made=mesh;$('newMesh').click();star.click();const [low,mid,high]=$('startLevel').children,flat=mesh.p.slice();
      mid.click();check(mesh.level===1&&mesh.faces.length/3===160&&mid.getAttribute('aria-pressed')==='true','Mid starts it one level finer: '+mesh.faces.length/3);
      check(flat.every((v,i)=>v===mesh.p[i]),'the points the plugin placed stay where they are');
      high.click();check(mesh.level===2&&mesh.faces.length/3===640&&high.getAttribute('aria-pressed')==='true','High two levels finer: '+mesh.faces.length/3);
      dimensions[1].value=150;previewScale();check(mesh.p.every(Number.isFinite)&&Math.max(...mesh.p.filter((_,i)=>i%3===1))>1.2,'a finer start still stretches');
      low.click();check(mesh.level===0&&mesh.faces.length/3===40,'Low returns to what the plugin built');
      high.click();$('createMesh').click();check(mesh.levels.length===3&&mesh.level===2&&mesh.levels[0].name==='Star','creating keeps the level it showed');
      $('undo').click();check(mesh.faces.length/3===40&&mesh.levels.length===1&&mesh.p.every((v,i)=>v===made.p[i]),'and one Undo returns the model from before');}
    // Its format writes and reads. Coordinates and paint survive the trip.
    mesh.levels[0].source={center:[10,20,30],scale:4};const real=download;let saved;
    try{download=(name,data)=>saved={name,data};$('exportMenu').click();const button=[...$('exportList').children].find(b=>b.textContent.includes('Raw triangles'));check(button,'the export menu lists the format');button.click()}finally{download=real}
    check(saved.name==='Star.raw'&&String(saved.data).split('\n').length===41,'writes one line per triangle');
    const corners=[...mesh.faces].flatMap(v=>[0,1,2].map(k=>Math.fround(sourceCoordinates(mesh.p,mesh.levels)(3*v+k))));
    check($('file').accept.includes('.raw'),'the file picker offers it');openFiles([new File([saved.data],'back.raw')]);await until(()=>$('importDialog').open);
    $('joinPoints').checked=true;[...$('importDialog').querySelectorAll('button')].find(b=>b.value==='import').click();await until(()=>mesh.levels[0].name==='back');
    const again=[...mesh.faces].flatMap(v=>[0,1,2].map(k=>sourceCoordinates(mesh.p,mesh.levels)(3*v+k)));check(again.length===corners.length&&again.every((v,i)=>Math.abs(v-corners[i])<1e-4),'and reads them back in place');
    check([...$('partFormat').options].some(o=>o.text==='RAW'),'parts can leave in it too');
    // Taking it out removes every trace, even the brush in hand.
    $('brushes').lastElementChild.click();check(brush==='Swirl','holding the brush');removePlugin(plugins[0].name);
    check(names()===before.brushes&&Object.keys(MODEL_FORMATS).join()===before.formats&&$('shapes').children.length===before.shapes&&$('file').accept===before.accept&&brush==='Standard'&&!BRUSHES.Swirl,'removal is complete');
    check(!find('Twist').length&&![...$('picker').children].some(b=>b.textContent==='Swirl')&&![...$('partFormat').options].some(o=>o.text==='RAW'),'in every list');
    // A plugin that fails halfway leaves nothing behind and is named.
    refuses(()=>ClayMaker.plugin({name:'Broken',setup(clay){clay.brush('Half',{icon:'M0 0'});throw Error('out of clay')}}),'Broken: out of clay');check(names()===before.brushes,'no half plugin stays');
    refuses(()=>ClayMaker.plugin({name:'Thief',setup:clay=>clay.brush('Standard',{icon:'M0 0'})}),'already exists');
    refuses(()=>ClayMaker.plugin({name:'Copycat',setup:clay=>clay.format({title:'x',suffix:'.stl',write:()=>''})}),'.stl is already');
    refuses(()=>ClayMaker.plugin({name:''}),'needs a name');refuses(()=>ClayMaker.plugin({name:'Idle'}),'setup');
    check(!plugins.length&&Object.keys(MODEL_FORMATS).join()===before.formats,'refused plugins add nothing');
    // Mistakes inside a running plugin are told, not swallowed, and change nothing.
    ClayMaker.plugin({name:'Clumsy',setup(clay){clay.command('Explode',()=>clay.edit('Explode',({points})=>points.fill(NaN)));clay.command('Rename',()=>clay.rebuild('Rename',()=>({points:[1,2],triangles:[]})));clay.shape('Void',()=>({points:[0,0,0],triangles:[0,0,0]}))}});
    const steady=mesh.p.slice(),steps=past.length;find('Explode')[0].run();check($('noticeText').textContent.includes('Explode')&&mesh.p.every((v,i)=>v===steady[i])&&past.length===steps,'a bad edit is refused: '+$('noticeText').textContent);
    find('Rename')[0].run();check($('notice').classList.contains('error')&&past.length===steps,'a bad surface too: '+$('noticeText').textContent);
    $('newMesh').click();[...$('shapes').children].at(-1).click();check($('noticeText').textContent.includes('Void')&&!!preview&&mesh.faces.length,'an empty shape keeps the preview');$('cancelMesh').click();removePlugin('Clumsy');
    // Adding a file: read first, run only after a yes, kept for next time.
    const text='// Makes bells.\n// By someone\nClayMaker.plugin({name:"Bells",about:"One bell",setup(clay){window.ran=(window.ran||0)+1;clay.command("Ring",()=>clay.notify("Ding"));clay.command("Bell",()=>clay.open("Bell",{name:"Bell",parts:[{make:"lathe",profile:[[0,1],[.3,.4],[.45,0],[0,0]]}]}))}})';
    openFiles([new File([text],'bells.js')]);await until(()=>$('pluginDialog').open&&!$('pluginReview').hidden);
    check(!window.ran&&$('pluginFileName').textContent==='bells.js'&&$('pluginHint').textContent.includes('Makes bells.')&&document.activeElement===$('trustPlugin'),'asks before running anything');
    $('refusePlugin').click();check(!window.ran&&!plugins.length&&!kept.length&&$('pluginReview').hidden,'no means no');
    openFiles([new File([text],'bells.js')]);$('pluginDialog').close();openFiles([new File([text],'bells.js')]);await until(()=>!$('pluginReview').hidden);$('trustPlugin').click();
    check(window.ran===1&&plugins[0].name==='Bells'&&kept[0].length===1&&$('pluginList').textContent.includes('One bell')&&$('pluginList').textContent.includes('Ring'),'yes runs, lists and keeps it');
    $('closePlugins').click();find('Ring')[0].run();check($('noticeText').textContent==='Ding','it works');find('Bell')[0].run();check(mesh.levels[0].name==='Bell'&&mesh.faces.length>300,'and can open recipes');
    // Next start: kept plugins run again. After a start that hung, they wait.
    removeAllPlugins();startPlugins();check(window.ran===2&&plugins.length===1,'starts with the app');
    removeAllPlugins();pluginStore.starting=true;startPlugins();check(window.ran===2&&!plugins.length&&$('noticeText').textContent.includes('Plugins are off'),'a hung start is not repeated');
    $('noticeAction').click();check(window.ran===3&&plugins.length===1,'they can be turned on again');
    openPlugins();[...$('pluginList').querySelectorAll('button')][0].click();check(!plugins.length&&kept[0].length===0&&$('pluginList').textContent.includes('None yet'),'remove forgets it');$('closePlugins').click();
    for(const [bad,words] of [['let a=;','bells.js: '],['window.ran=9','no plugin']]){let said='';try{runPlugin('bells.js',bad)}catch(error){said=error.message}check(said.includes(words),'explains '+said)}
    document.title='PASS';document.body.textContent=`${checks} checks`;
  }catch(error){document.title='FAIL';document.body.textContent=error.stack}
})();
