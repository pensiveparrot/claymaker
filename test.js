// Browser smoke test. Run after app.js in a disposable copy of the page.
function check(condition,label){if(!condition)throw Error(label)}
try {
  const x=canvas.clientWidth/2,y=canvas.clientHeight/2;
  // Nothing that floats over the picture lies on another, at each width this page is run in.
  {const shown=el=>el.checkVisibility({visibilityProperty:true})&&el.getBoundingClientRect().width>0;
    const afloat=['.views','.viewportTools','#navBar','#display','#modelInfo'].map(s=>document.querySelector(s)).filter(shown).map(el=>el.getBoundingClientRect());
    check(afloat.length>=4&&afloat.every((a,i)=>afloat.every((b,j)=>i>=j||a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top)),'floating controls keep apart at '+innerWidth+' px');}
  $('roundSplit').checked=false; // These checks compare flat splits exactly.
  const initial=encode(mesh);
  $('symY').click();$('symZ').click();
  check(symmetry.matrices.length===8,'eight mirror combinations');
  const octants=new Float32Array(symmetry.matrices.flatMap(m=>mapped(m,[1,1,1])));
  const sampleMesh={p:octants,mask:new Float32Array(8)};
  dab(sampleMesh,octants,'Move',[1,1,1],.2,1,symmetry,[.25,.25,.25]);
  check(octants.every(v=>Math.abs(v)===1.25),'mirrored move vectors');
  $('noSym').click();$('radialMode').click();$('symZ').click();
  $('copies').value=4;$('copies').dispatchEvent(new Event('input',{bubbles:true}));
  check($('copiesValue').value==='4'&&$('copies').getAttribute('aria-valuetext')==='4','radial copies are a count, not pixels');
  check(symmetry.matrices.length===4,'radial count');
  const radialPoints=new Float32Array([1,0,0,0,1,0,-1,0,0,0,-1,0,0,0,0]);
  const demo={positions:radialPoints,weights:new Float32Array(5),paint:new Uint8Array(20)};
  paintDab(demo,[255,0,0],.5,[1,0,0],.1,symmetry);
  check([3,7,11,15].every(i=>demo.paint[i]===128),'radial paint');
  paintDab(demo,[255,0,0],.5,[0,0,0],.1,symmetry);
  check(demo.paint[19]===128,'center receives paint once');
  dab({p:radialPoints,mask:demo.weights},radialPoints,'Move',[1,0,0],.1,1,symmetry,[.25,0,0]);
  check(radialPoints[0]===1.25&&radialPoints[4]===1.25&&radialPoints[6]===-1.25&&radialPoints[10]===-1.25,'rotated move vectors');
  $('mirrorMode').click();
  $('transform').click();
  moves[0].value=.25;turns[2].value=90;sizes[0].value=150;sizes[0].oninput();
  check(sizes.every(i=>i.value==='150'),'linked scale');
  check(Math.abs(mesh.p[0]-.25)<1e-5&&Math.abs(mesh.p[1]-1.5)<1e-5,'scale rotate translate order');
  $('cancelTransform').click();check(encode(mesh)===initial&&!past.length,'cancel transform');
  $('lower').click();$('transform').click();
  handles[0].setPointerCapture=()=>{};
  const pointerStart={pointerId:8,button:0,clientX:0,clientY:0,preventDefault(){}};
  $('nudgeAxis').value='4';$('nudgeAxis').onchange();
  handles[0].onpointerdown(pointerStart);
  handles[0].onpointermove({...pointerStart,clientX:scale/2});handles[0].onpointerup(pointerStart);
  check(moves[0].value==='0.5','projected handle');
  check($('nudgeAxis').value==='0'&&$('nudgeValue').value==='0.5','fine steps follow last axis handle');
  $('applyTransform').click();
  check(mesh.positions.every((v,i)=>Math.abs(v-past[0].positions[i]-(i%3===0?.5:0))<1e-6),'all subdivision levels transformed');
  $('undo').click();$('higher').click();check(encode(mesh)===initial,'transform undo');
  $('transform').click();$('deformTab').click();
  check($('axes').hidden&&!$('deformTools').hidden,'deform workspace');
  for(const axis of $('deformAxes').children){
    axis.click();
    for(const preset of $('deformPresets').children){
      preset.click();check(mesh.positions.every(Number.isFinite)&&mesh.positions.some((v,i)=>v!==preview.original.positions[i]),'finite '+axis.textContent+' '+preset.textContent);
    }
  }
  $('deformAxes').children[1].click();$('deformPresets').children[1].click();
  const vase=mesh.positions.slice();
  $('poseTab').click();moves[0].value=.2;updateTransform();
  check(mesh.positions.every((v,i)=>Math.abs(v-vase[i]-(i%3===0?.2:0))<1e-6),'deform then translate');
  $('resetTransform').click();check(encode(mesh)===initial,'reset from source');
  $('deformTab').click();$('deformPresets').children[1].click();$('applyTransform').click();
  check(currentEdit==='Deform'&&mesh.positions.every((v,i)=>v===vase[i]),'apply deformer');
  $('undo').click();check(encode(mesh)===initial,'deform undo');
  const tube={positions:new Float32Array([1,-1,0, 1,0,0, 1,1,0, 1,0,0]),weights:[0,.5,0,1]};
  const bent=tube.positions.slice();
  deformPoints(tube,bent,[0,0,0],1,0,[180,0,60,0]);
  check(Math.abs(bent[2]-1)<1e-6&&Math.abs(bent[8]+1)<1e-6&&Math.abs(bent[3]-1.3)<1e-6&&bent[9]===1,'masked deformation');
  check(deformPoints(tube,bent,[0,0,0],1,0,[0,0,0,180]).includes('fold'),'bend warning');
  const sample={positions:new Float32Array([1,0,0,1,0,0,1,0,0]),weights:[0,.5,1]};
  const out=sample.positions.slice();
  transformPoints(sample,out,[0,0,0],[0,0,0],[0,0,180],[1,1,1]);
  check(out[0]===-1&&out[4]===1&&out[6]===1,'mask weighted rotation');
  $('about').click();check($('author').open,'author note');$('author').close();
  $('studioMode').click();$('presets').lastElementChild.click();
  check($('lighting').offsetHeight>0&&finish[0]===.09,'studio preset');
  check(Math.abs(Math.hypot(...light)-1)<1e-6,'normalized light');
  $('presets').firstElementChild.click();
  const originalView=[yaw,pitch,zoom,panX,panY,canvas.width,canvas.height].join();
  $('openSheet').click();$('sheetBackground').lastElementChild.click();
  check(sheetDialog.open&&sheet.width===2048&&sheet.height===2048,'model sheet dimensions');
  const pixels=sheet.getContext('2d');
  for(const sx of [512,1536])for(const sy of [512,1536])check(pixels.getImageData(sx,sy,1,1).data[3]===255,'sheet tile');
  check(pixels.getImageData(0,0,1,1).data[3]===0,'transparent sheet');
  $('sheetPresets').lastElementChild.click();check(sheetMenus[0].value==='Current','showcase angles');
  $('closeSheet').click();
  check(originalView===[yaw,pitch,zoom,panX,panY,canvas.width,canvas.height].join(),'sheet restores viewport');
  $('sculptMode').click();
  check(!$('lighting').offsetHeight&&encode(mesh)===initial,'studio leaves mesh intact');
  const quad='v 100 50 20\nv 200 50 20\nv 200 150 20\nv 100 150 20\nf -4/1/1 -3/2/1 -2/3/1 -1/4/1 # quad';
  const imported=importOBJ(quad);
  check(imported.faces.join() === '0,1,2,0,2,3'&&imported.p[0]===-1,'quad and negative references');
  check(obj(imported).startsWith(quad.split('f ')[0]),'source coordinates');
  const split=subdivide(imported);
  check(obj(decode(encode(split)))===obj(split),'source transform retained after subdivision and reopen');
  for(const invalid of ['',quad.replace('-4/','-5/'),quad.replace('100 50','NaN 50')]){
    let failed=false;try{importOBJ(invalid)}catch{failed=true}
    check(failed,'invalid OBJ rejected');
  }
  const folded=importOBJ(quad.replace('-3/','-4/'));check(folded.faces.length===3&&folded.skippedFaces===1,'a repeated corner drops out of its polygon');
  imported.levels[0].name='Quad';reviewImport(imported);
  check(importDialog.open&&encode(mesh)===initial,'non-destructive review');
  $('confirmImport').click();check(!importDialog.open&&mesh===imported,'confirm OBJ');
  $('undo').click();check(encode(mesh)===initial,'undo import');
  future.length=0;controls();
  $('materials').children[2].click();check(clay===palette.Slate,'material palette');
  $('materials').firstElementChild.click();
  $('newMesh').click();
  for(const shape of $('shapes').children){
    const cheap=primitive(shape.textContent,1),full=atLevel(primitive(shape.textContent),0);
    check(cheap.levels.length===1&&cheap.positions.length===full.p.length&&cheap.p.every((v,i)=>v===full.p[i])&&cheap.faces.every((v,i)=>v===full.faces[i]),'build only requested cage '+shape.textContent);
    shape.click();
    check(mesh.p.every(Number.isFinite)&&mesh.level===2,shape.textContent+' preview');
    const edges=new Set();
    for(let i=0;i<mesh.faces.length;i++){
      const a=mesh.faces[i],b=mesh.faces[i%3===2?i-2:i+1];
      if(!edges.delete(b+':'+a)) edges.add(a+':'+b);
    }
    check(!edges.size,shape.textContent+' closed winding');
    if(shape.textContent==='Box'){
      check(mesh.mask.length===6*48*48+2,'welded box grid');
      for(let i=0;i<mesh.faces.length;i+=3){
        const a=3*mesh.faces[i],b=3*mesh.faces[i+1],c=3*mesh.faces[i+2];
        check([0,1,2].some(k=>Math.abs(mesh.p[a+k])>.779&&mesh.p[a+k]===mesh.p[b+k]&&mesh.p[a+k]===mesh.p[c+k]),'box face stays on one plane');
      }
    }
    check(n.every(Number.isFinite)&&n.some(v=>v>0),'surface normals');
  }
  $('widthScale').value=150;previewScale();
  check(Math.abs(mesh.p[0]-1.5)<1e-5,'live proportions');
  $('startLevel').firstElementChild.click();
  check(mesh.level===0&&mesh.levels.length===3,'starting cage');
  $('cancelMesh').click();
  check(encode(mesh)===initial&&!past.length&&!future.length&&yaw===0,'discard preview');
  $('newMesh').click();$('shapes').lastElementChild.click();$('createMesh').click();
  check(mesh.mask.length===8192&&past.length===1,'create torus');
  check(encode(decode(encode(mesh)))===encode(mesh),'torus project round trip');
  $('undo').click();frame();check(encode(mesh)===initial,'undo new sculpt');
  check(Math.abs(hit(x,y)[2]-1)<.0001,'center pick');
  check(!hit(0,0),'background');
  for(const [id,axis] of [['leftView',0],['bottomView',1],['backView',2]]){
    $(id).click();check(hit(x,y)[axis]<-.9999,'opposite camera '+id);
  }
  $('isoView').click();check(hit(x,y).every(v=>Math.abs(v-1/Math.sqrt(3))<.001),'isometric view');
  for(const [id,axis] of [['side',0],['topView',1],['front',2]]){
    $(id).click();check(hit(x,y)[axis]>.9999,'camera '+id);
  }
  $('wire').click();check(wire&&$('wire').getAttribute('aria-pressed')==='true','wire toggle');
  const rect=canvas.getBoundingClientRect();
  canvas.setPointerCapture=()=>{};
  function selectRegion(points,altKey=false,cancel=false){
    const event=([u,v],type)=>({...pointerStart,clientX:rect.left+x+scale*u,clientY:rect.top+y+scale*v,type,altKey});
    canvas.onpointerdown(event(points[0],'pointerdown'));
    for(const point of points.slice(1))canvas.onpointermove(event(point,'pointermove'));
    canvas.onpointerup(event(points.at(-1),cancel?'pointercancel':'pointerup'));
  }
  $('maskBrush').click();$('maskShapes').children[1].click();$('lower').click();
  const box=[[.6,-.2],[1.1,.2]];
  selectRegion(box,false,true);check(!mesh.weights.some(Boolean)&&!past.length,'cancel selection');
  selectRegion(box);
  check(mesh.weights[0]&&mesh.weights[2]&&mesh.weights.slice(mesh.mask.length).some(Boolean),'mirrored box across levels');
  $('maskVisibility').click();check(!maskVisible&&mesh.weights[0],'hide without clearing');
  selectRegion(box,true);check(!mesh.weights.some(Boolean)&&maskVisible,'subtract box');
  $('undo').click();$('undo').click();$('higher').click();
  $('radialMode').click();selectRegion(box);
  check(mesh.weights.slice(0,4).every(Boolean),'four-way radial region mask');
  $('undo').click();$('mirrorMode').click();$('sym').click();
  $('maskShapes').children[2].click();$('maskDepth').value='front';
  selectRegion([[-.3,-.3],[.3,.3]]);
  check(mesh.weights[4]&&!mesh.weights[5],'front-facing ellipse');$('undo').click();
  $('side').click();$('maskShapes').children[3].click();
  selectRegion([[-.35,-.25],[.35,-.25],[0,.35]]);
  check(mesh.weights[0]&&!mesh.weights[2],'rotated lasso');$('undo').click();
  $('maskDepth').value='through';$('maskShapes').firstElementChild.click();
  $('front').click();$('sym').click();$('brushes').firstElementChild.click();
  check(encode(mesh)===initial&&!past.length,'region history');
  const pieces=subdivide(importOBJ('v -1 -1 -1\nv 1 -1 -1\nv 0 1 -1\nv -1 -1 1\nv 1 -1 1\nv 0 1 1\nf 1 2 3\nf 4 5 6'));
  const keyPress=key=>canvas.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
  replace(atLevel(pieces,0),'Two parts');canvas.focus();keyPress('i');
  check(brush==='Mask'&&maskShape==='Island','Island keyboard shortcut');
  check(!$('islandOptions').hidden&&$('partNumber').max==='2'&&$('symmetryPanel').hidden,'part controls');
  $('nextPart').click();check($('partNumber').value==='2'&&$('nextPart').disabled,'step to last part');
  $('prevPart').click();check($('partNumber').value==='1'&&$('prevPart').disabled,'step to first part');
  $('partAction').value='select';$('partAction').onchange();const beforeSelect=past.length;
  selectRegion([[0,0]]);
  check($('partNumber').value==='2'&&$('applyPart').hidden&&!mesh.weights.some(Boolean)&&past.length===beforeSelect,'select without masking');
  const poseStart=encode(mesh),basePose=mesh.positions.slice();
  check(!!$('soloPart'),'solo part control');
  $('prevPart').click();$('soloPart').click();
  check(hit(x,y)[2]===-1&&encode(mesh)===poseStart&&past.length===beforeSelect,'solo picks hidden back plate without mutation');
  const soloLabels=meshIslands(mesh).labels;
  $('invertMask').click();check(mesh.weights.every((v,i)=>v===1-soloLabels[i]),'solo inversion covers only selected levels');
  $('blurMask').click();check(mesh.weights.every((v,i)=>v===1-soloLabels[i]),'solo blur protects hidden levels');
  $('undo').click();$('undo').click();check(hit(x,y)[2]===-1,'solo persists across stroke undo');
  $('fillPaint').click();check(mesh.weights.every((v,i)=>!!mesh.paint[4*i+3]===!soloLabels[i]),'solo fill across levels');$('undo').click();
  $('exitSolo').click();check(hit(x,y)[2]===1&&encode(mesh)===poseStart,'exit restores both plates and original pick cache');
  // Another part ends Solo, and everything that told of Solo says so at once.
  $('soloPart').click();check(solo&&$('stats').textContent.startsWith('Solo · ')&&$('status').textContent.includes('Solo')&&!$('exitSolo').hidden,'Solo is told in the count, the status line and its button');
  $('nextPart').click();
  check(!solo&&$('exitSolo').hidden&&$('stats').textContent.startsWith(mesh.mask.length.toLocaleString()+' points')&&!$('status').textContent.includes('Solo'),`another part ends Solo in every readout: ${$('stats').textContent} | ${$('status').textContent}`);
  $('prevPart').click();check(!solo&&$('partNumber').value==='1'&&encode(mesh)===poseStart,'and the model is as it was');
  $('islandShape').click();$('nextPart').click();
  $('transformPart').click();check(preview?.part===1&&$('poseScope').textContent.includes('2'),'explicit part scope');
  $('nudgePlus').click();check(moves[0].value==='0.01','one precise step');
  $('nudgeMinus').click();check(mesh.positions.every((v,i)=>v===basePose[i]),'nudge reverses exactly');
  turns[2].value='179';turns[2].oninput();$('nudgePlus').click();
  check($('nudgePlus').disabled&&$('nudgeValue').value==='180°','angle readout and upper stop');
  $('nudgeAxis').value='6';$('nudgeAxis').onchange();$('nudgePlus').click();
  check(sizes.every(input=>input.value==='101'),'linked nudge');
  $('resetTransform').click();$('deformTab').click();$('deformPresets').firstElementChild.click();
  check(mesh.positions.some((v,i)=>v!==basePose[i])&&mesh.positions.every((v,i)=>meshIslands(mesh).labels[Math.floor(i/3)]===1||v===basePose[i]),'deform only chosen part');
  $('cancelTransform').click();check(encode(mesh)===poseStart&&past.length===beforeSelect&&document.activeElement===$('transformPart'),'cancel part transform and restore focus');
  $('transformPart').click();moves[0].value=.25;updateTransform();$('applyTransform').click();
  const posedLabels=meshIslands(mesh).labels;
  check(mesh.positions.every((v,i)=>v===basePose[i]+(i%3===0&&posedLabels[i/3]===1?.25:0))&&past.length===beforeSelect+1,'translate only selected part on every level');
  check(encode(decode(encode(mesh)))===encode(mesh),'posed project round trip');$('undo').click();check(encode(mesh)===poseStart,'undo part pose');
  $('partNumber').value='';$('partNumber').oninput();
  check($('duplicatePart').disabled&&$('removePart').disabled&&$('exportPart').disabled,'no part actions without valid number');
  $('partNumber').value='1';$('partAction').value='add';$('partAction').onchange();
  selectRegion([[0,0]],false,true);check(!mesh.weights.some(Boolean),'cancel island');
  selectRegion([[0,0],[1.5,0]]);check(!mesh.weights.some(Boolean),'release outside cancels part selection');
  keyPress('Enter');check(!drag&&mesh.weights[3]===1,'single-enter island mask');$('undo').click();
  selectRegion([[0,0]]);
  check(mesh.weights.join()==='0,0,0,1,1,1,0,0,0,1,1,1'&&$('partNumber').value==='2','front island only, through subdivision');
  $('transformPart').click();check(!preview,'fully protected part rejected');
  const islandStep=past.length;selectRegion([[0,0]]);check(past.length===islandStep,'skip redundant part mask');
  const saveDownload=download,assembly=encode(mesh);let separate;
  try{download=(name,data)=>separate={name,data};$('exportPart').click()}finally{download=saveDownload}
  const extracted=decode(separate.data);
  check(separate.name.endsWith('-part-2.clay.obj')&&extracted.weights.length===6&&extracted.weights.every(Boolean)&&extracted.level===0,'export selected editable part');
  try{
    download=(name,data)=>separate={name,data};
    for(const [suffix,read] of [['.obj',importOBJ],['.off',importOFF],['.stl',importSTL],['.ply',importPLY],['.glb',importGLB]]){
      $('partFormat').value=suffix;$('exportPart').click();
      check(separate.name.endsWith('-part-2'+suffix)&&obj(read(separate.data))===obj(extracted),'active part export '+suffix);
    }
  }finally{download=saveDownload;$('partFormat').selectedIndex=0}
  check(encode(mesh)===assembly&&past.length===islandStep,'part export leaves assembly intact');
  $('partAction').value='only';$('applyPart').click();
  check(mesh.weights.join()==='1,1,1,0,0,0,1,1,1,0,0,0','edit only selected part');
  $('partAction').value='remove';$('partNumber').value=1;$('applyPart').click();check(!mesh.weights.some(Boolean),'choose hidden part without pointing');
  $('maskShapes').firstElementChild.click();$('stayOnPart').click();
  const thin=importOBJ('v -1 -1 0\nv 1 -1 0\nv 0 1 0\nv -1 -1 .02\nv 1 -1 .02\nv 0 1 .02\nf 1 2 3\nf 4 5 6');
  replace(subdivide(thin),'Close parts');
  $('stayOnPart').click();$('islandShape').click();$('partNumber').value=1;$('partNumber').oninput();$('soloPart').click();
  const soloStart=encode(mesh),backOnly=meshIslands(mesh).labels;
  check(!partLock&&symmetry.matrices.length===2,'solo isolation independent of lock with mirror active');
  $('maskShapes').children[1].click();selectRegion([[.3,-.2],[.7,.2]]);
  check(mesh.weights[7]&&mesh.weights[8]&&mesh.weights.every((v,i)=>!backOnly[i]||!v),'mirrored solo box mask');$('undo').click();
  $('maskShapes').firstElementChild.click();$('paintBrush').click();selectRegion([[.48,0]]);
  check(mesh.paint[31]&&mesh.paint[35]&&mesh.paint.every((v,i)=>!backOnly[i>>2]||!v),'solo mirrored paint through overlapping shell');$('undo').click();
  const thinRest=mesh.p.slice();
  $('brushes').firstElementChild.click();selectRegion([[.48,0],[.52,0]]);
  check(mesh.p.some((v,i)=>v!==thinRest[i])&&mesh.p.every((v,i)=>!backOnly[Math.floor(i/3)]||v===thinRest[i]),'steady solo brush protects hidden surface');
  $('undo').click();
  canvas.onpointerdown({...pointerStart,clientX:rect.left+x+.48*scale,clientY:rect.top+y});
  keyPress('Escape');check(!drag&&solo&&encode(mesh)===soloStart,'Escape cancels active pointer stroke before exiting solo');
  keyPress('Escape');check(!solo&&encode(mesh)===soloStart,'second Escape shows assembly');
  $('islandShape').click();check(!!$('lockPart'),'persistent part lock');
  $('lockPart').click();check($('transformPart').disabled&&$('removePart').disabled,'locked part guards');
  const locked=encode(mesh);check(decode(locked).levels[0].locks[0]&&!mesh.weights.some(Boolean),'lock separate from mask');
  $('fillPaint').click();check(mesh.paint.slice(36).some(Boolean)&&!mesh.paint.slice(0,12).some(Boolean)&&!mesh.paint.slice(24,36).some(Boolean),'fill skips protected points');$('undo').click();
  $('transform').click();moves[0].value=.25;updateTransform();
  check(mesh.positions.every((v,i)=>Math.abs(v-thinRest[i]-(i%3===0&&backOnly[Math.floor(i/3)] ? .25 : 0))<1e-6),'whole transform honors lock');
  $('cancelTransform').click();
  $('brushes').firstElementChild.click();selectRegion([[.48,0]]);
  check(mesh.positions.some((v,i)=>v!==thinRest[i])&&mesh.positions.every((v,i)=>backOnly[Math.floor(i/3)]||v===thinRest[i]),'locked shell unaffected by nearby mirrored stroke');
  $('undo').click();check(encode(mesh)===locked,'undo stroke preserves lock');$('undo').click();check(encode(mesh)===soloStart,'undo lock');
  $('maskBrush').click();$('maskShapes').firstElementChild.click();$('stayOnPart').click();selectRegion([[.48,0]]);
  check(mesh.mask.slice(9).some(Boolean)&&!mesh.mask.slice(0,9).some(Boolean),'brush stays on front part');
  $('paintBrush').click();selectRegion([[.48,0]]);
  check(mesh.paint.slice(36).some(Boolean)&&!mesh.paint.slice(0,36).some(Boolean),'paint stays on part');
  const twoSides=importOBJ('v -1 -1 0\nv 0 -1 0\nv 0 1 0\nv 0 -1 .01\nv 1 -1 .01\nv 0 1 .01\nf 1 2 3\nf 4 5 6');
  const priorStep=past.length;
  replace(twoSides,'Touching');const realStamp=stamp;let crossed=false;
  try{
    stamp=(center,...args)=>{if(center[0]>.001)crossed=true;realStamp(center,...args)};
    selectRegion([[-.1,0],[.2,0]]);
  }finally{stamp=realStamp}
  check(!crossed,'part lock pauses dabs over another surface');jumpTo(priorStep);
  $('islandShape').click();$('clearMask').click();stroke(scale*.48,{ctrlKey:true});
  check(mesh.mask.slice(9).some(Boolean)&&!mesh.mask.slice(0,9).some(Boolean),'temporary Ctrl mask brush respects part lock');
  $('stayOnPart').click();
  $('maskShapes').firstElementChild.click();
  const shell=subdivide(importOBJ('v -1 -1 0\nv 1 -1 0\nv 0 1 0\nv -1 -1 .02\nv 1 -1 .02\nv 0 1 .02\nf 1 3 2\nf 4 5 6'));
  replace(shell,'Thin shell');selectRegion([[.48,0]]);
  check(mesh.mask.slice(6,9).some(Boolean)&&mesh.mask.slice(9).some(Boolean),'through brush baseline');$('undo').click();
  $('frontOnly').click();selectRegion([[.48,0]]);
  check(mesh.mask.slice(9).some(Boolean)&&!mesh.mask.slice(0,9).some(Boolean),'front-only mask skips back surface');$('undo').click();
  $('lower').click();$('paintBrush').click();selectRegion([[.48,0]]);
  check(mesh.paint.slice(36).some(Boolean)&&!mesh.paint.slice(0,36).some(Boolean),'front paint includes detail on lowered cage');
  $('undo').click();$('frontOnly').click();$('surfaceStroke').click();selectRegion([[.48,0]]);
  check(mesh.paint.slice(36).some(Boolean)&&!mesh.paint.slice(0,36).some(Boolean),'connected coarse Paint seeds fine hit island without front filter');
  $('undo').click();$('surfaceStroke').click();$('frontOnly').click();$('higher').click();$('moveBrush').click();
  const frozenShell=mesh.positions.slice();stroke(.48*scale);
  check(mesh.positions.slice(27).some((v,i)=>v!==frozenShell[i+27])&&mesh.positions.slice(0,27).every((v,i)=>v===frozenShell[i]),'front-only Move leaves thin back intact');
  $('frontOnly').click();$('islandShape').click();
  $('partAction').value='add';jumpTo(0);check(!$('islandExample').hidden,'example offered on single part');
  check($('removePart').disabled,'last part protected');
  $('islandExample').click();check(meshIslands(mesh).groups.length===11&&$('islandExample').hidden,'multipart example');
  const woodlandStart=encode(mesh);$('copyDirection').value='+X';$('duplicatePart').click();
  check(meshIslands(mesh).groups.length===12&&$('partNumber').value==='12'&&partLock,'new copy targeted');
  const copied=encode(mesh);$('removePart').click();check(encode(mesh)===woodlandStart,'remove only copy');
  $('undo').click();check(encode(mesh)===copied,'undo remove');$('undo').click();check(encode(mesh)===woodlandStart,'undo copy');
  $('redo').click();check(encode(mesh)===copied,'redo copy');$('undo').click();$('stayOnPart').click();
  check(encode(decode(encode(mesh)))===encode(mesh),'example project round trip');
  $('undo').click();check(encode(mesh)===initial,'example is undoable');
  $('maskShapes').firstElementChild.click();$('brushes').firstElementChild.click();
  jumpTo(0);frame();check(encode(mesh)===initial,'undo island workflow');
  function stroke(offset,options={}){
    const e={clientX:rect.left+x+offset,clientY:rect.top+y,button:0,pointerId:1,preventDefault(){},...options};
    canvas.onpointerdown(e);canvas.onpointermove({...e,clientY:e.clientY+24});canvas.onpointerup(e);
  }
  $('stampBrush').click();
  const startStamp={...pointerStart,clientX:rect.left+x,clientY:rect.top+y};
  const endStamp={...startStamp,clientX:startStamp.clientX+85,clientY:startStamp.clientY+45};
  for(const target of $('stampModes').children){
    target.click();canvas.onpointerdown(startStamp);canvas.onpointermove(endStamp);
    const imprint=encode(mesh);
    check(imprint!==initial,'preview '+target.textContent);
    const previewFn=previewStamp;let repeats=0;
    try{previewStamp=(...args)=>{repeats++;previewFn(...args)};canvas.onpointermove(endStamp)}finally{previewStamp=previewFn}
    check(!repeats,'unchanged Stamp avoids redundant preview');
    check(!!$('stampAngle'),'accessible stamp rotation');
    const footprint=drag.stampIds;
    $('stampAngle').value=17;sliders($('stampAngle'));canvas.onpointermove(endStamp);
    check(encode(mesh)!==imprint&&$('stampAngle').getAttribute('aria-valuetext')==='17°','stationary angle update '+target.textContent);
    check(footprint&&footprint===drag.stampIds&&footprint.length<mesh.mask.length,'reuse bounded stamp footprint');
    $('stampAngle').value=0;sliders($('stampAngle'));canvas.onpointermove(endStamp);
    check(encode(mesh)===imprint,'rotation restores original stamp exactly');
    canvas.onpointermove({...endStamp,clientX:startStamp.clientX+10,clientY:startStamp.clientY});const small=encode(mesh);
    canvas.onpointercancel({...startStamp,type:'pointercancel'});canvas.onpointerdown(startStamp);
    canvas.onpointermove({...endStamp,clientX:startStamp.clientX+10,clientY:startStamp.clientY});
    check(encode(mesh)===small,'shrinking restores outer footprint '+target.textContent);
    canvas.onpointermove(endStamp);
    const imprintWidth=$('ring').style.width;sliders();canvas.onpointermove(endStamp);
    check($('ring').style.width===imprintWidth,'cached Stamp preserves actual footprint after slider refresh');
    if(drag.tool==='Paint'){
      const previous=$('pigment').value;choosePigment('#217acd');canvas.onpointermove(endStamp);
      check(encode(mesh)!==imprint,'stationary Stamp updates changed pigment');
      choosePigment(previous);canvas.onpointermove(endStamp);
    }
    canvas.onpointerup({...endStamp,type:'pointerup'});
    check(encode(mesh)===imprint&&past.length===1,'stamp does not accumulate');
    $('undo').click();check(encode(mesh)===initial,'stamp undo');
    const penStart={...startStamp,pointerType:'pen',pressure:.7},penEnd={...endStamp,pointerType:'pen',pressure:.7};
    canvas.onpointerdown(penStart);canvas.onpointermove(penEnd);const previewed=encode(mesh);
    canvas.onpointercancel({...penStart,type:'pointercancel'});
    canvas.onpointerdown(penStart);canvas.onpointerup({...penEnd,type:'pointerup',pressure:0});
    check(encode(mesh)===previewed,'quick release matches stamp preview '+target.textContent);$('undo').click();
  }
  $('stampModes').firstElementChild.click();
  canvas.focus();aim=[x,y];keyPress('Enter');const unturned=mesh.p.slice();keyPress('r');
  check(+$('stampAngle').value===15&&mesh.p.some((v,i)=>v!==unturned[i]),'live Stamp rotation on keyboard');
  canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'R',shiftKey:true,bubbles:true,cancelable:true}));
  check(+$('stampAngle').value===0&&mesh.p.every((v,i)=>v===unturned[i]),'reverse stamp rotation without buildup');
  keyPress('Escape');check(encode(mesh)===initial,'cancel rotated Stamp');
  canvas.onpointerdown({...startStamp,altKey:true});check(hit(x,y)[2]<1,'recessed stamp');
  canvas.onpointercancel({...startStamp,type:'pointercancel'});
  check(encode(mesh)===initial,'cancel stamp');$('brushes').firstElementChild.click();
  $('focusMode').click();check(canvas.clientWidth>rect.width,'expand viewport');
  showQuick([innerWidth,innerHeight]);
  check(popup.contains($('settings'))&&popup.getBoundingClientRect().right<=innerWidth,'quick settings');
  [...$('picker').children].find(b=>b.textContent==='Clay').click();check(brush==='Clay','quick select');
  $('picker').firstElementChild.click();popup.hidePopover();$('focusMode').click();
  check($('dock').contains($('settings'))&&canvas.clientWidth===rect.width,'restore workspace');
  const dial=(deltaY,options={})=>canvas.onwheel({preventDefault(){},offsetX:x,offsetY:y,deltaY,...options});
  const dialSize=radius(),dialPower=+$('power').value,dialZoom=zoom;
  dial(-100,{shiftKey:true});check(radius()===dialSize+5&&zoom===dialZoom,'Shift wheel adjusts radius without zoom');
  dial(0,{shiftKey:true,deltaX:100});check(radius()===dialSize,'horizontal Shift wheel fallback');
  for(let i=0;i<4;i++)dial(-5,{altKey:true});
  check(+$('power').value===dialPower+1&&$('power').getAttribute('aria-valuetext')===(dialPower+1)+'%'&&zoom===dialZoom,'fine trackpad strength accumulates');
  dial(20,{altKey:true});check(+$('power').value===dialPower,'reverse trackpad strength');
  dial(-19,{altKey:true,timeStamp:1000});dial(-1,{altKey:true,timeStamp:2100});
  check(+$('power').value===dialPower,'trackpad residual expires between gestures');
  const tap={...startStamp,pointerType:'pen',pressure:.65};
  dial(-19,{altKey:true,timeStamp:2600});
  canvas.onpointerdown(tap);canvas.onpointercancel({...tap,type:'pointercancel'});
  dial(-1,{altKey:true,timeStamp:2670});
  check(+$('power').value===dialPower,'pen contact separates two tiny trackpad gestures');
  $('power').value=100;sliders();dial(-19,{altKey:true,timeStamp:3000});dial(20,{altKey:true,timeStamp:3010});
  check(+$('power').value===99,'reverse immediately at brush strength limit');
  $('power').value=dialPower;sliders();
  const anchor=hit(x+30,y);
  canvas.onwheel({preventDefault(){},offsetX:x+30,offsetY:y,deltaY:-150});
  check(Math.abs(hit(x+30,y)[0]-anchor[0])<1e-6,'cursor zoom');frame();
  canvas.focus();
  const trailKey=(key,shiftKey=false)=>canvas.dispatchEvent(new KeyboardEvent('keydown',{key,shiftKey,altKey:true,bubbles:true,cancelable:true}));
  const trailPower=$('power').value;trailKey('.');trailKey('>',true);
  check($('stabilize').value==='6'&&$('stabilize').getAttribute('aria-valuetext')==='6 px'&&$('power').value===trailPower,'keyboard stabilizer with independent strength');
  trailKey(',');trailKey('<',true);check($('status').textContent.includes('Stabilizer Off'),'announce stabilizer off');
  $('stabilize').value=40;
  const e={clientX:rect.left+x,clientY:rect.top+y,button:0,pointerId:2,preventDefault(){}};
  canvas.onpointerdown(e);
  const firstDab=mesh.p.slice();
  dial(100,{shiftKey:true});check(radius()===dialSize&&zoom===dialZoom,'wheel cannot interrupt an active stroke');
  canvas.onpointermove({...e,clientX:e.clientX+24});
  check(mesh.p.every((v,i)=>v===firstDab[i]),'filter jitter');
  canvas.onpointermove({...e,clientX:e.clientX+75});
  check(mesh.p.some((v,i)=>v!==firstDab[i]),'stabilized stroke');
  canvas.onpointerup(e);$('undo').click();$('stabilize').value=0;
  for(const [mode,expected] of [['soft',.5],['firm',.0625],['off',1],['linear',.25]]){
    $('pressureMode').value=mode;
    check(strokePressure({pointerType:'pen',pressure:.25})===expected,'pressure '+mode);
  }
  check(!!$('pressureMax'),'adjustable full pen pressure');
  const calibratedPull=(limit,pressure)=>{
    $('pressureMax').value=limit;applyInputOptions(false);
    const pen={...e,pointerType:'pen',pressure};canvas.onpointerdown(pen);
    canvas.onpointermove({...pen,clientX:e.clientX+30});const result=mesh.p.slice();
    canvas.onpointercancel({...pen,type:'pointercancel'});return result;
  };
  const ordinaryPull=calibratedPull(100,1),lightPull=calibratedPull(50,.5);
  check(ordinaryPull.some((v,i)=>v!==mesh.p[i])&&ordinaryPull.every((v,i)=>v===lightPull[i]),'half-force pen matches full-force geometry');
  check($('pressureMax').getAttribute('aria-valuetext')==='50% of pen force'&&strokePressure({pointerType:'pen',pressure:.8})===1,'clamp and announce pressure ceiling');
  for(const [mode,expected] of [['soft',.5],['firm',.0625],['linear',.25]]){
    $('pressureMode').value=mode;check(strokePressure({pointerType:'pen',pressure:.125})===expected,'normalize before curve '+mode);
  }
  check(strokePressure({pointerType:'mouse',pressure:.2})===1&&strokePressure({pointerType:'pen',pressure:0})===0,'zero pressure stays zero; mouse unaffected');
  check(!!$('contactForce'),'adjustable mouse and touch force');
  $('contactForce').value=35;applyInputOptions(false);
  for(const pointerType of ['mouse','touch'])check(strokePressure({pointerType,pressure:.9})===.35,'fixed force '+pointerType);
  check(strokePressure({pointerType:'pen',pressure:.5})===1&&$('contactForce').getAttribute('aria-valuetext')==='35% of brush strength','pen independent of contact force');
  $('contactForce').value=100;applyInputOptions(false);
  check(!!$('pressureMin'),'pen noise threshold');
  $('pressureMin').value=10;
  const quiet=calibratedPull(50,.1),mid=calibratedPull(50,.3);
  check(quiet.every((x,i)=>x===mesh.p[i]),'no stray marks at threshold');
  check($('pressureMin').getAttribute('aria-valuetext')==='10% of pen force','announce threshold');
  for(const [mode,expected] of [['soft',Math.sqrt(.5)],['firm',.25],['linear',.5]]){
    $('pressureMode').value=mode;check(Math.abs(strokePressure({pointerType:'pen',pressure:.3})-expected)<1e-12,'remap active pressure '+mode);
  }
  $('pressureMode').value='off';applyInputOptions(false);
  check($('pressureMin').disabled&&strokePressure({pointerType:'pen',pressure:.01})===1,'constant bypasses threshold');
  $('pressureMode').value='linear';$('pressureMin').value=0;
  const half=calibratedPull(100,.5);
  check(mid.every((x,i)=>x===half[i]),'remapped midpoint matches half pressure geometry');
  $('pressureMax').value=100;applyInputOptions(false);
  canvas.focus();aim=null;
  for(const pointerType of ['mouse','pen']){
    canvas.onpointermove({...e,pointerType,clientX:e.clientX+29,clientY:e.clientY-16});
    const atHover=hit(x+29,y-16);
    keyPress('Enter');
    check(drag?.center?.every((v,k)=>Math.abs(v-atHover[k])<1e-6),'Enter uses visible '+pointerType+' brush position');
    keyPress('Escape');check(encode(mesh)===initial,'handoff cancellation '+pointerType);
    const endPoint={...e,pointerType,clientX:e.clientX-21,clientY:e.clientY+15};
    canvas.onpointerdown({...e,pointerType});canvas.onpointermove(endPoint);keyPress('Escape');
    const visibleAim=hit(x-21,y+15);keyPress('Enter');
    check(drag?.center?.every((v,k)=>Math.abs(v-visibleAim[k])<1e-6),'keyboard targets ring after pointer cancellation '+pointerType);
    keyPress('Escape');
  }
  aim=null;
  const fineForce=key=>canvas.dispatchEvent(new KeyboardEvent('keydown',{key,shiftKey:true,bubbles:true,cancelable:true}));
  check(!!$('keyStep'),'adjustable keyboard travel');
  $('keyStep').value=3;applyInputOptions(false);const oldAim=[canvas.clientWidth/2,canvas.clientHeight/2];
  keyPress('ArrowRight');check(aim[0]===oldAim[0]+3&&$('keyStep').getAttribute('aria-valuetext')==='3 pixels','configured arrow travel and units');
  keyPress('ArrowLeft');$('keyStep').value=10;applyInputOptions(false);
  fineForce('Home');check(strokePressure({pointerType:'keyboard'})===.99&&$('status').textContent.includes('99%'),'fine keyboard pressure');fineForce('End');
  keyPress('Home');check($('status').textContent.includes('90%'),'announce keyboard pressure');
  canvas.onpointermove({...e,pointerType:'pen'});
  check(!$('ring').style.getPropertyValue('--force'),'pen hover clears keyboard pressure without blur');
  keyPress('ArrowLeft');check(!!$('ring').style.getPropertyValue('--force'),'keyboard aim restores pressure feedback');
  canvas.blur();check(!$('ring').style.getPropertyValue('--force'),'blur clears keyboard pressure halo before mouse hover');canvas.focus();
  check(Math.abs(parseFloat($('ring').style.getPropertyValue('--force'))-.009*+$('power').value)<1e-6,'keyboard refocus restores selected pressure');
  for(let i=0;i<12;i++)keyPress('Home');
  keyPress('Enter');check(drag.pressure===.1,'keyboard pressure lower bound');
  const lightKey=mesh.p.slice();keyPress('End');
  check(mesh.p.every((v,i)=>v===lightKey[i]),'pressure change without buildup');
  check(drag.pressure===.2,'keyboard pressure change seeds next segment before travel');
  trailKey('.');check(drag.leash===0&&$('status').textContent.includes('next stroke')&&mesh.p.every((v,i)=>v===lightKey[i]),'defer keyboard stabilization without a dab');trailKey(',');
  const duringPower=+$('power').value;keyPress('.');
  check(+$('power').value===duringPower+5&&Math.abs(+$('ring').style.getPropertyValue('--force')-.002*(duringPower+5))<1e-6&&mesh.p.every((v,i)=>v===lightKey[i]),'adjust freehand keyboard strength without extra dab');keyPress(',');
  const aimX=aim[0];$('keyStep').value=9;applyInputOptions(false);
  keyPress('ArrowRight');check(drag.pressure===.2&&aim[0]===aimX+9,'keyboard stroke follows force and travel settings');
  canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',altKey:true,bubbles:true,cancelable:true}));
  check(aim[0]===aimX+10,'fine aim overrides configured travel during stroke');
  keyPress('Escape');$('keyStep').value=10;applyInputOptions(false);
  keyPress('Enter');keyPress('Enter');
  check(Math.abs(parseFloat($('ring').style.getPropertyValue('--force'))-.002*duringPower)<1e-6,'keyboard pressure ring remains accurate between strokes');
  $('undo').click();canvas.focus();
  for(let i=0;i<10;i++)keyPress('End');aim=null;keyPress('Enter');
  check(drag.pressure===1&&mesh.p[14]>lightKey[14],'full pressure deposits more than light contact');
  keyPress('Escape');check(encode(mesh)===initial,'keyboard pressure cancellation');
  const previousRadius=radius();
  canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'}',shiftKey:true,bubbles:true}));
  check(radius()===previousRadius+1&&$('status').textContent.includes(radius()+' px'),'announce fine keyboard radius');
  canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'{',shiftKey:true,bubbles:true}));
  check(radius()===previousRadius,'restore fine radius');
  keyPress('ArrowRight');keyPress('ArrowLeft');
  const priorPower=Number($('power').value);
  keyPress('.');check(+$('power').value===priorPower+5&&$('status').textContent.includes((priorPower+5)+'%'),'announce keyboard strength');
  keyPress(',');canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'>',shiftKey:true,bubbles:true}));
  check(+$('power').value===priorPower+1,'single percent strength');
  check(Math.abs(parseFloat($('ring').style.getPropertyValue('--force'))-strokePressure({pointerType:'keyboard'})*(priorPower+1)/100)<1e-6,'idle keyboard arc follows strength without moving');
  canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'<',shiftKey:true,bubbles:true}));
  check(+$('power').value===priorPower,'restore strength');
  const toolsInOrder=Array.from($('brushes').children,b=>b.textContent),startTool=toolsInOrder.indexOf(brush);
  for(let i=1;i<=toolsInOrder.length;i++){
    keyPress('PageDown');check(brush===toolsInOrder[(startTool+i)%toolsInOrder.length]&&$('status').textContent.includes(brush)&&document.activeElement===canvas,'keyboard brush cycle '+i);
  }
  keyPress('PageUp');keyPress('PageDown');check(brush===toolsInOrder[startTool],'reverse brush navigation');
  keyPress('Enter');keyPress('ArrowRight');
  check(drag?.id===-1&&hit(x,y)[2]>1,'keyboard stroke');
  keyPress('Escape');check(!drag&&encode(mesh)===initial,'cancel keyboard stroke');
  keyPress('Enter');keyPress('ArrowLeft');keyPress('Enter');
  check(!drag&&past.length===1,'keyboard undo grouping');$('undo').click();
  const unpanned=hit(x,y);
  $('navPan').click();canvas.onpointerdown(e);canvas.onpointermove({...e,clientX:e.clientX+8,clientY:e.clientY+29});
  canvas.onpointerup({...e,type:'pointerup',clientX:e.clientX+12,clientY:e.clientY+41});
  check(panX===12&&panY===41,'pan includes final segment at release');
  $('navOrbit').click();const startYaw=yaw;
  canvas.onpointerdown(e);canvas.onpointerup({...e,type:'pointerup',clientX:e.clientX+20});
  check(Math.abs(yaw-startYaw-.18)<1e-6,'quick orbit without move event');
  canvas.onpointerdown(e);canvas.onpointerup({...e,type:'pointerup',clientX:e.clientX-20});
  check(panY===41&&hit(x+12,y+41)?.every((v,i)=>Math.abs(v-unpanned[i])<1e-6),'panned brush hits rendered surface');
  check(panX===12&&encode(mesh)===initial,'pan over mesh');$('navDraw').click();
  const atCenter=hit(x,y);$('zoomIn').click();
  check(hit(x,y).every((v,i)=>Math.abs(v-atCenter[i])<1e-6),'zoom control retains panned center');
  canvas.focus();aim=[x+31,y-16];const atAim=hit(...aim);keyPress('+');
  check(hit(...aim).every((v,i)=>Math.abs(v-atAim[i])<1e-6),'keyboard zoom stays under brush');frame();aim=null;
  const finger=(type,pointerId,offsetX)=>canvas.dispatchEvent(new PointerEvent(type,{pointerId,pointerType:'touch',clientX:rect.left+offsetX,clientY:rect.top+y}));
  finger('pointerdown',4,x);finger('pointerdown',5,x+40);finger('pointermove',5,x+60);
  finger('pointerup',4,x);finger('pointerup',5,x+60);
  check(!drag&&zoom>1&&encode(mesh)===initial&&!past.length,'pinch rolls back first finger');frame();
  finger('pointerdown',4,x);finger('pointerdown',5,x+40);finger('pointerup',5,x+80);finger('pointerup',4,x);
  check(!drag&&Math.abs(zoom-2)<1e-6&&encode(mesh)===initial,'pinch includes release-only movement');frame();
  finger('pointerdown',4,x);finger('pointerdown',5,x+40);finger('pointercancel',5,x+80);finger('pointerup',4,x);
  check(!drag&&zoom===1,'pinch ignores cancel coordinates');
  canvas.onpointerdown(e);
  for(let i=1;i<9;i++){
    canvas.onpointermove({...e,clientX:e.clientX+i*12});
    const cached=hit(x+i*12,y),fresh=pick(mesh,rotation,i*12/scale,0,plantTree(mesh.p,mesh.faces));
    check(Math.abs(cached[2]-fresh[2])<1e-6,'incremental pick matches rebuild');
  }
  canvas.onpointercancel({...e,type:'pointercancel'});
  // Retrace a fast pen stroke at the densest spacing, as individual events or one batch.
  for(const name of ['Standard','Clay']){
    Array.from($('brushes').children).find(b=>b.textContent===name).click();
    $('spacing').value=5;$('power').value=100;
    const pen={...e,pointerType:'pen',pressure:1};
    const path=Array.from({length:16},(_,i)=>({...pen,clientX:e.clientX+[36,72,36,0][i%4]}));
    function replay(batch){
      canvas.onpointerdown(pen);
      if(batch){
        const measure=canvas.getBoundingClientRect,renderCursor=cursor;let reads=0,writes=0;
        cursor=(...args)=>{writes++;return renderCursor(...args)};
        canvas.getBoundingClientRect=()=>{reads++;return measure.call(canvas)};
        try{canvas.onpointermove({...pen,getCoalescedEvents:()=>path})}finally{delete canvas.getBoundingClientRect;cursor=renderCursor}
        check(writes===1&&parseFloat($('ring').style.left)===x,'one cursor update per 16-sample batch: '+writes);
        check(reads===1,'one viewport measurement per coalesced brush event');
      }
      else path.forEach(sample=>canvas.onpointermove(sample));
      const result=mesh.p.slice();canvas.onpointercancel({...pen,type:'pointercancel'});
      return result;
    }
    canvas.onpointerdown(pen);
    const tip=mesh.p.slice();
    canvas.onpointermove({...pen,getCoalescedEvents:()=>[path[0]]});
    check(mesh.p.some((v,i)=>v!==tip[i])&&drag.x===x,'preserve one historical pen excursion and final position');
    canvas.onpointercancel({...pen,type:'pointercancel'});canvas.onpointerdown(pen);
    // A right angle with length 4 px, but a chord shorter than 3.2 px.
    canvas.onpointermove({...pen,clientX:pen.clientX+2});
    canvas.onpointermove({...pen,clientX:pen.clientX+2,clientY:pen.clientY+2});
    check(mesh.p.some((v,i)=>v!==tip[i]),name+' keeps sub-spacing corners');
    canvas.onpointercancel({...pen,type:'pointercancel'});
    const single=replay(false),batch=replay(true);
    check(single.some((v,i)=>v!==mesh.p[i])&&single.every((v,i)=>v===batch[i]),name+' consistent across pen event batches');
    check(single.every((v,i)=>Math.abs(v-mesh.p[i])<=.35*radius()/scale),name+' bounded retracing');
    check(!$('steady').hidden&&$('steady').getAttribute('aria-pressed')==='true',name+' accessible steady mode');
    check($('steady').getAttribute('aria-describedby')==='steadyHelp'&&$('steadyHelp').textContent.includes('14%'),'steady spacing limit explained');
    $('steady').click();check($('steady').getAttribute('aria-pressed')==='false','classic buildup available');
    canvas.onpointerdown(pen);check(!drag.load,'classic uses live surface');canvas.onpointercancel({...pen,type:'pointercancel'});$('steady').click();
  }
  $('brushes').firstElementChild.click();$('spacing').value=14;$('power').value=45;
  const chooseStroke=value=>{$('strokePreset').value=value;$('strokePreset').dispatchEvent(new Event('change'))};
  $('moveCore').value=47;$('layerHeight').value=24;
  $('rememberStroke').click();chooseStroke('detail');
  $('moveCore').value=0;$('layerHeight').value=15;
  check(radius()===18&&falloff===.5&&$('stabilize').value==='12','detail setup');
  $('radiusPlus').click();check($('strokePreset').value==='custom','edited setup');
  chooseStroke('saved');check(radius()===64&&falloff===1&&$('stabilize').value==='0','restore stroke');
  check($('moveCore').getAttribute('aria-valuetext')==='47% of radius'&&+$('layerHeight').value===24,'My setup restores brush shaping');
  $('layerHeightPlus').click();check($('strokePreset').value==='custom','edited height leaves My setup');
  check(validStrokeSetup([64,45,0,1])&&!validStrokeSetup([64,45,0,1,91,25])&&!validStrokeSetup([64,45,0,1,30]),'legacy and malformed saved brush settings');
  $('moveCore').value=0;$('layerHeight').value=15;$('rememberStroke').click();sliders();
  for(const id of ['radius','power','stabilize']){
    const slider=$(id),start=Number(slider.value);
    $(id+'Plus').click();check(Number(slider.value)===start+1&&slider.hasAttribute('aria-valuetext'),'fine increase '+id);
    $(id+'Minus').click();check(Number(slider.value)===start,'fine decrease '+id);
  }
  function uploadedBytes(){
    const upload=gl.bufferData,partial=gl.bufferSubData;
    gl.bufferSubData=function(target,offset,data,...args){
      if(target===gl.ARRAY_BUFFER)bytes+=args.length===2?args[1]*data.BYTES_PER_ELEMENT:data.byteLength;
      partial.call(this,target,offset,data,...args);
    };
    let bytes=0;
    gl.bufferData=function(target,data,usage){
      if(target===gl.ARRAY_BUFFER)bytes+=data.byteLength;
      upload.call(this,target,data,usage);
    };
    try{renderModel(rotation,[1,1,0,0],true)}finally{gl.bufferData=upload;gl.bufferSubData=partial}
    return bytes;
  }
  const points=mesh.mask.length;
  const checkBackup=channel=>{
    const saved=past.at(-1);
    const bytes=saved.values.byteLength+saved.ids.byteLength;
    check(saved.channel===channel&&saved.ids.length*channelWidth[channel]===saved.values.length&&bytes<mesh[channel].byteLength&&
      saved.ids.every((v,i)=>!i||v>saved.ids[i-1])&&!saved.positions&&!saved.weights&&!saved.paint,'history stores only changed points of '+channel);
    return bytes;
  };
  check(uploadedBytes()===points*32,'full upload after install');
  function checkAttribute(index,expected,partial=true){
    const sent=uploadedBytes(),full=points*4;
    check(sent>0&&(partial?sent<full:sent===full),'attribute '+index+' transfer: '+sent+'/'+full);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffers[index]);const data=new expected.constructor(expected.length);
    gl.getBufferSubData(gl.ARRAY_BUFFER,0,data);
    check(data.every((v,i)=>v===expected[i]),'GPU attribute matches CPU '+index);
    return sent;
  }
  stroke(0,{ctrlKey:true});const maskSent=checkAttribute(2,mesh.mask),maskBackup=checkBackup('weights');$('undo').click();
  uploadedBytes();$('radius').value=24;sliders();stroke(0);
  const geometryBackup=checkBackup('positions'),sentSculpt=uploadedBytes();document.body.dataset.sculptBytes=sentSculpt+'/'+(points*24);
  check(sentSculpt>0&&sentSculpt<points*24,'partial Standard upload across queued events: '+sentSculpt);
  const standardNormals=new Float32Array(n.length);normals(mesh,standardNormals);
  for(const [i,expected] of [mesh.p,standardNormals].entries()){
    const actual=new Float32Array(expected.length);gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);
    gl.getBufferSubData(gl.ARRAY_BUFFER,0,actual);
    check(actual.every((v,k)=>v===expected[k]),'GPU matches full Standard recomputation '+i);
  }
  $('undo').click();
  // Verify a second draw in the same stroke after the first ranges have
  // been consumed. Different brush paths must not leave old normals behind.
  for(const tool of ['Clay','Layer','Pinch','Crease','Flatten','Polish','Smooth','Relax']){
    Array.from($('brushes').children).find(b=>b.textContent===tool).click();
    uploadedBytes();canvas.onpointerdown(e);uploadedBytes();
    canvas.onpointermove({...e,clientX:e.clientX+22});uploadedBytes();
    normals(mesh,standardNormals);
    for(const [i,expected] of [mesh.p,standardNormals].entries()){
      const actual=new Float32Array(expected.length);gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);
      gl.getBufferSubData(gl.ARRAY_BUFFER,0,actual);
      check(actual.every((v,k)=>v===expected[k]),tool+' incremental GPU buffer '+i);
    }
    canvas.onpointercancel({...e,type:'pointercancel'});
  }
  $('radius').value=64;sliders();
  $('paintBrush').click();uploadedBytes();
  const fast={...e,pointerType:'pen',pressure:.7},endFast={...fast,clientX:e.clientX+50};
  canvas.onpointerdown(fast);canvas.onpointermove(endFast);const expectedFast=mesh.paint.slice();
  canvas.onpointercancel({...fast,type:'pointercancel'});
  canvas.onpointerdown(fast);canvas.onpointerup({...endFast,pressure:0,type:'pointerup'});
  check(mesh.paint.every((v,i)=>v===expectedFast[i]),'quick pen release preserves last segment and force');$('undo').click();
  const depthBefore=past.length;
  canvas.onpointerdown(fast);canvas.onlostpointercapture({...fast,type:'lostpointercapture'});
  check(!mesh.paint.some(Boolean)&&past.length===depthBefore,'capture loss cancels tentative paint');
  const feather={...e,pointerType:'pen',pressure:.003};
  canvas.onpointerdown(feather);
  for(let i=1;i<=10;i++)canvas.onpointermove({...feather,clientX:e.clientX+10*(i%2)});
  check(mesh.paint.some(Boolean),'sub-byte pressure accumulates during paint stroke');
  canvas.onpointercancel({...feather,type:'pointercancel'});
  check(!mesh.paint.some(Boolean),'cancel restores fractional paint');
  for(const field of ['paint','mask']){
    const start={...e,ctrlKey:field==='mask',pointerType:'pen',pressure:.6};
    canvas.onpointerdown(start);const beforeTurn=mesh[field].slice();
    canvas.onpointermove({...start,clientX:e.clientX+5});
    canvas.onpointermove({...start,clientX:e.clientX+5,clientY:e.clientY+5});
    check(mesh[field].some((v,i)=>v!==beforeTurn[i]),field+' follows a short right angle');
    canvas.onpointercancel({...start,type:'pointercancel'});
  }
  const smallRadius=$('radius').value;$('radius').value=$('radius').max;
  canvas.onpointerdown(e);canvas.onpointermove({...e,clientX:e.clientX+60});
  const broad=[hit(x,y)],wide=radius()/scale;
  check(broad[0]&&mesh.paint.some(Boolean)&&drag.indexForStroke(broad,wide).length>mesh.mask.length/8,'broad paint reaches a large share of the model');
  canvas.onpointercancel({...e,type:'pointercancel'});
  $('radius').value=smallRadius;uploadedBytes();
  canvas.onpointerdown(e);
  const nearby=new Set(drag.indexForStroke([hit(x,y)],radius()/scale));
  check(nearby.size&&nearby.size<mesh.mask.length/4,'a small brush searches only nearby points '+nearby.size);
  check(mesh.paint.every((v,i)=>!v||nearby.has(i>>2)),'and its first dab colors only those');
  canvas.onpointermove({...e,clientX:e.clientX+45});
  canvas.onpointerup({...e,type:'pointerup',clientX:e.clientX+45});
  const paintSent=checkAttribute(3,mesh.paint),paintBackup=checkBackup('paint');
  document.body.dataset.backups=[maskBackup,paintBackup,geometryBackup,points*20].join('/');
  document.body.dataset.tintBytes=maskSent+'/'+paintSent+'/'+(points*4);
  stroke(-35);$('fillPaint').click();checkAttribute(3,mesh.paint,false);$('undo').click();$('undo').click();
  const swatches=$('pigments').children,priorColor=$('pigment').value;
  check(swatches[0].getAttribute('aria-label').includes('Ivory'),'named swatch for nonvisual selection');
  swatches[0].focus();swatches[0].dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}));
  check(document.activeElement===swatches[5]&&$('pigment').value===priorColor,'navigate palette without painting or changing pigment');
  swatches[5].click();check($('status').textContent.includes('Leaf')&&swatches[5].getAttribute('aria-pressed')==='true','announce selected swatch');
  choosePigment(priorColor);canvas.focus();
  $('undo').click();$('brushes').firstElementChild.click();
  $('reverseStroke').click();
  check($('status').textContent.includes('Reverse'),'reverse announced outside inspector');stroke(0);
  check(hit(x,y)[2]<1&&$('reverseStroke').getAttribute('aria-pressed')==='true','hands-free subtract');$('undo').click();
  stroke(0,{altKey:true});check(hit(x,y)[2]>1,'temporary direction reversal');$('undo').click();
  $('reverseStroke').click();
  check($('stlCount').textContent.includes((mesh.faces.length/3).toLocaleString()),'STL triangle count preview');
  const realDownload=download;
  let exported;
  try{download=(name,data)=>exported={name,data};$('exportSTL').click()}finally{download=realDownload}
  let colorFile;
  try{download=(name,data)=>colorFile={name,data};$('exportPLY').click()}finally{download=realDownload}
  check(colorFile.name.endsWith('.ply')&&colorFile.data instanceof ArrayBuffer,'PLY export');
  try{download=(name,data)=>colorFile={name,data};$('exportGLB').click()}finally{download=realDownload}
  check(colorFile.name.endsWith('.glb')&&new DataView(colorFile.data).getUint32(0,true)===0x46546c67,'GLB export');
  check(exported.name.endsWith('.stl')&&exported.data.byteLength===84+50*mesh.faces.length/3,'active level STL');
  const penMask={...e,ctrlKey:true,pointerType:'pen',pressure:.5};
  check(!!$('surfaceStroke'),'surface-only freehand control');$('surfaceStroke').click();
  canvas.onpointerdown(penMask);const restricted=drag.indexForStroke;
  canvas.onpointermove({...penMask,clientX:e.clientX+42});
  check(restricted?.owner&&drag.indexForStroke===restricted&&mesh.mask.some(v=>v>0),'connected pen mask keeps topology filter during travel');
  canvas.onpointercancel({...penMask,type:'pointercancel'});$('surfaceStroke').click();
  const featherStart={...penMask,pressure:0},maskAtStart=mesh.mask.slice();
  canvas.onpointerdown(featherStart);
  let searches=0;const lookup=drag.indexForStroke;drag.indexForStroke=(...a)=>{searches++;return lookup(...a)};
  canvas.onpointermove({...featherStart,clientX:e.clientX+42});
  check(!searches&&mesh.mask.every((v,i)=>v===maskAtStart[i]),'zero pressure neither searches nor marks the surface');
  canvas.onpointermove({...penMask,clientX:e.clientX+80});
  check(searches&&mesh.mask.some((v,i)=>v!==maskAtStart[i]),'contact resumes smoothly after zero force');
  canvas.onpointercancel({...penMask,type:'pointercancel'});
  $('stabilize').value=12;canvas.onpointerdown(penMask);
  const held=mesh.mask.slice();
  canvas.onpointermove({...penMask,clientX:e.clientX+6,pressure:1});
  check(drag.pressure===1&&mesh.mask.every((v,i)=>v===held[i]),'pen force tracks movement inside stabilizer without buildup');
  canvas.onpointercancel({...penMask,type:'pointercancel'});$('stabilize').value=0;
  canvas.onpointerdown(penMask);
  check($('ring').style.getPropertyValue('--force')==='0.225','effective pen strength');
  const beforePressureChange=mesh.mask.slice();
  canvas.onpointermove({...penMask,pressure:1});
  check(drag.pressure===1&&mesh.mask.every((v,i)=>v===beforePressureChange[i]),'stationary pressure sets next interpolation start without buildup');
  check($('ring').style.getPropertyValue('--force')==='0.45','pressure feedback while stationary');
  canvas.onpointermove({...penMask,clientX:e.clientX+42});
  check(mesh.mask.some((v,i)=>v!==beforePressureChange[i]),'travel continues at the new force');
  canvas.onpointercancel({...penMask,type:'pointercancel'});
  check(!$('ring').style.getPropertyValue('--force'),'force indicator resets');
  // Shrink while most of a wide spacing interval is still in the accumulator.
  $('spacing').dispatchEvent(new Event('input',{bubbles:true}));
  check($('spacing').getAttribute('aria-valuetext')==='14% of radius','announce stroke spacing units');
  const priorRadius=radius(),spacingHit=hit,queries=[];
  $('radius').value=8;sliders();
  for(const stops of [[201],[67,134,201],[601]]){
    canvas.onpointerdown(penMask);queries.length=0;
    try{
      hit=u=>{queries.push(u);return null};
      for(const d of stops)canvas.onpointermove({...penMask,clientX:e.clientX+d});
      check(queries.length===(stops[0]===601?128:100)&&drag.travel===1,'fast pen spacing and carry '+queries.length);
      if(stops[0]!==601)check(queries.every((u,i)=>Math.abs(u-x-2*i-2)<.01),'same path for split pointer packets');
      canvas.onpointermove({...penMask,clientX:e.clientX+stops.at(-1)+1});
      check(Math.abs(queries.at(-1)-x-stops.at(-1)-1)<.01,'resume on spacing grid');
    }finally{hit=spacingHit;canvas.onpointercancel({...penMask,type:'pointercancel'})}
  }
  const paintedPath=stops=>{
    const start={...penMask,clientX:e.clientX-100};canvas.onpointerdown(start);
    for(const d of stops)canvas.onpointermove({...start,clientX:start.clientX+d});
    const values=mesh.mask.slice();canvas.onpointercancel({...penMask,type:'pointercancel'});return values;
  };
  const singlePacket=paintedPath([201]),splitPackets=paintedPath([67,134,201]);
  check(singlePacket.some((v,i)=>v!==mesh.mask[i])&&singlePacket.every((v,i)=>v===splitPackets[i]),'fast mask geometry independent of event split');
  queries.length=0;
  $('radius').value=100;sliders();canvas.onpointerdown(penMask);
  canvas.onpointermove({...penMask,clientX:e.clientX+12});
  try{
    hit=(u,...rest)=>{queries.push(u);return spacingHit(u,...rest)};
    $('radius').value=25;sliders();
    canvas.onpointermove({...penMask,clientX:e.clientX+12});
    check(!queries.length,'shrinking spacing at rest never picks a phantom dab');
    canvas.onpointermove({...penMask,clientX:e.clientX+13});
    check(queries.length===1&&Math.abs(queries[0]-x-12.5)<.01,'spacing retains fractional travel, never samples backwards');
  }finally{hit=spacingHit;canvas.onpointercancel({...penMask,type:'pointercancel'});$('radius').value=priorRadius;sliders()}
  $('maskBrush').click();$('maskShapes').firstElementChild.click();canvas.focus();aim=[x,y];keyPress('Enter');
  const maskSize=radius(),maskHold=mesh.mask.slice(),stepKey=maskSize>25?'[':']';keyPress(stepKey);
  check(radius()!==maskSize&&parseFloat($('ring').style.width)===radius()*2&&mesh.mask.every((v,i)=>v===maskHold[i]),'resize active keyboard mask without extra dab');
  keyPress(stepKey==='['?']':'[');keyPress('Escape');$('brushes').firstElementChild.click();
  $('hotkeys').checked=false;keyPress('b');check(brush!=='Layer','disabled Layer shortcut');
  $('hotkeys').checked=true;keyPress('b');check(brush==='Layer'&&!$('layerOptions').hidden,'Layer shortcut and controls');
  $('layerHeight').value=20;$('layerHeight').dispatchEvent(new Event('input',{bubbles:true}));
  check($('layerHeight').getAttribute('aria-valuetext')==='20% of radius','layer height description');
  const detailKey=(key,shiftKey=false)=>canvas.dispatchEvent(new KeyboardEvent('keydown',{key,altKey:true,shiftKey,bubbles:true,cancelable:true}));
  const layerSize=radius();
  canvas.focus();detailKey('}',true);
  check(+$('layerHeight').value===21&&radius()===layerSize,'fine keyboard Layer height without changing radius');detailKey('{',true);dial(-100,{altKey:true,shiftKey:true});
  check(radius()===layerSize&&$('layerHeight').getAttribute('aria-valuetext')==='25% of radius'&&$('status').textContent.includes('Height'),'wheel changes Layer height without resizing');
  dial(0,{altKey:true,shiftKey:true,deltaX:100});check(+$('layerHeight').value===20,'horizontal wheel restores height');
  keyPress('Enter');const heldLayer=mesh.p.slice();detailKey(']');
  check(drag.height===.2&&+$('layerHeight').value===25&&$('status').textContent.includes('next stroke')&&mesh.p.every((v,i)=>v===heldLayer[i]),'Layer height deferred without extra deposition');
  keyPress('Escape');detailKey('[');
  canvas.onpointerdown(e);const layerStart=hit(x,y)[2];
  canvas.onpointermove({...e,clientX:e.clientX+40});canvas.onpointermove(e);
  check(layerStart>1&&Math.abs(hit(x,y)[2]-layerStart)<1e-6,'no layer buildup');
  canvas.onpointerup({...e,type:'pointerup'});
  canvas.onpointerdown(e);check(hit(x,y)[2]>layerStart,'new Layer stroke adds height');
  canvas.onpointercancel({...e,type:'pointercancel'});check(Math.abs(hit(x,y)[2]-layerStart)<1e-6,'cancel extra Layer stroke');
  $('undo').click();check(encode(mesh)===initial,'undo Layer');
  $('brushes').children[1].click();
  check(!$('moveOptions').hidden,'visible Move constraint controls');
  check(!!$('moveDepth'),'depth axis for Move');$('moveDepth').click();
  const depthBase=mesh.p.slice(),depthPen={...e,pointerType:'pen',pressure:1};
  canvas.onpointerdown(depthPen);
  const nearest=nearestStamp;let lookups=0;
  try{
    nearestStamp=(...args)=>{lookups++;return nearest(...args)};
    canvas.onpointermove({...depthPen,clientY:e.clientY-25,clientX:e.clientX+16});
    check(mesh.p[14]>depthBase[14]&&mesh.p.every((v,i)=>i%3===2||v===depthBase[i]),'Move depth ignores sideways motion');
    const oldPower=$('power').value,oldZ=mesh.p[14];$('power').value=5;
    canvas.onpointermove({...depthPen,clientY:e.clientY-25,clientX:e.clientX+16});
    check(mesh.p[14]!==oldZ,'stationary Move responds to changed strength');$('power').value=oldPower;
    canvas.onpointermove({...depthPen,pressure:0,clientY:e.clientY-30});
    check(mesh.p.every((v,i)=>v===depthBase[i]),'Move zero force restores original');
    check(!lookups,'Move reuses nearest symmetry assignment');
  }finally{nearestStamp=nearest}
  canvas.onpointercancel({...e,type:'pointercancel'});
  keyPress('Enter');keyPress('ArrowDown');check(mesh.p[14]<depthBase[14],'keyboard pushes in depth');
  const fixedRing=$('ring').style.width,oldSize=radius();keyPress(oldSize>30?'[':']');
  check(radius()!==oldSize&&$('ring').style.width===fixedRing&&$('status').textContent.includes('next stroke'),'frozen Move ring announces deferred radius');
  keyPress(oldSize>30?']':'[');
  const keyPush=mesh.p[14]-depthBase[14],startPower=Number($('power').value);
  const beforeDetail=mesh.p.slice(),beforeRadius=radius();detailKey(']');
  check(drag.core===.05&&radius()===beforeRadius&&mesh.p.some((v,i)=>v!==beforeDetail[i]),'keyboard core reshapes anchored pull');
  detailKey('[');check(mesh.p.every((v,i)=>v===beforeDetail[i]),'keyboard core restores exact anchored shape');
  $('hotkeys').checked=false;keyPress('r');keyPress('q');$('hotkeys').checked=true;
  check(moveMode==='moveDepth'&&!fineMove,'disabled Move shortcuts respect preference');
  keyPress('r');check(moveMode==='moveHorizontal'&&mesh.p.every((v,i)=>v===depthBase[i]),'switch to horizontal during vertical keyboard travel');
  keyPress('r');check(moveMode==='moveVertical'&&mesh.p.some((v,i)=>v!==depthBase[i]),'reproject original pull onto vertical');
  keyPress('r');check(moveMode==='moveNormal'&&drag.normal&&$('moveNormal').getAttribute('aria-pressed')==='true','switch to frozen surface normal');
  keyPress('r');check(!drag.normal&&drag.mode==='moveFree','release normal constraint');
  keyPress('r');check(mesh.p.every((v,i)=>v===beforeDetail[i]),'full constraint cycle returns exact keyboard pull');
  canvas.dispatchEvent(new KeyboardEvent('keydown',{key:'R',shiftKey:true,bubbles:true}));
  check(moveMode==='moveFree','reverse Move constraint order');keyPress('r');
  fineForce('Home');check(Math.abs(mesh.p[14]-depthBase[14]-keyPush*.99)<1e-6,'1 percent Move adjustment');fineForce('End');
  keyPress('q');check(fineMove&&Math.abs(mesh.p[14]-depthBase[14]-keyPush*.25)<1e-6&&$('movePrecision').getAttribute('aria-pressed')==='true','live keyboard precision from original anchor');
  keyPress('q');check(!fineMove&&mesh.p[14]-depthBase[14]===keyPush,'precision toggles without creep');
  check(!!$('precisionGain'),'adjustable Move precision');$('precisionGain').value=12;applyInputOptions(false);
  keyPress('q');check(Math.abs(mesh.p[14]-depthBase[14]-keyPush*.12)<1e-6&&$('movePrecision').textContent.includes('12%'),'12 percent precision');
  keyPress('q');check(mesh.p[14]-depthBase[14]===keyPush,'custom precision no drift');$('precisionGain').value=25;applyInputOptions(false);
  keyPress(',');check(Number($('power').value)===startPower-5&&Math.abs(mesh.p[14]-depthBase[14]-keyPush*(startPower-5)/startPower)<1e-6,'adjust strength during keyboard Move');
  keyPress('.');check(mesh.p[14]-depthBase[14]===keyPush,'restore keyboard Move strength');keyPress('Home');
  check(Math.abs(mesh.p[14]-depthBase[14]-keyPush*.9)<1e-6,'keyboard pressure adjusts anchored Move without extra travel');
  keyPress('End');check(mesh.p[14]-depthBase[14]===keyPush,'restore anchored pressure');keyPress('Escape');
  check(encode(mesh)===initial,'cancel depth move');
  const wasMirrored=mirrors;
  $('mirrorMode').click();const offsetDepth={...depthPen,clientX:e.clientX+50};
  canvas.onpointerdown(offsetDepth);canvas.onpointermove({...offsetDepth,clientY:e.clientY-25});
  const bothSides=mesh.p.slice();check(drag.owners.includes(1),'Move includes reflected points');$('noSym').onclick();
  canvas.onpointermove({...offsetDepth,clientY:e.clientY-20,clientX:e.clientX+52});
  canvas.onpointermove({...offsetDepth,clientY:e.clientY-25,clientX:e.clientX+52});
  check(mesh.p.every((v,i)=>v===bothSides[i]),'mid-drag symmetry change affects next stroke only');
  canvas.onpointercancel({...e,type:'pointercancel'});mirrors=wasMirrored;updateSymmetry();
  check(!!$('edgeDistance')&&$('edgeDistance').disabled,'edge distance needs Follow surface');
  check(!!$('connectedMove'),'connected Move control');$('connectedMove').click();$('edgeDistance').click();
  check($('connectedMove').getAttribute('aria-pressed')==='true','connected Move announces state');
  canvas.onpointerdown(depthPen);const localSelection=drag.ids;canvas.onpointermove({...depthPen,clientY:e.clientY-20});
  check(localSelection.length&&drag.ids===localSelection&&drag.connected&&mesh.p.some((v,i)=>v!==depthBase[i]),'pen reuses frozen connected selection');
  check(drag.edgeDistance&&drag.pathLengths.length===localSelection.length&&$('edgeDistance').getAttribute('aria-pressed')==='true','pen uses frozen edge lengths');
  canvas.onpointercancel({...e,type:'pointercancel'});$('connectedMove').click();
  check($('edgeDistance').disabled&&$('edgeDistance').getAttribute('aria-pressed')==='false','disabling surface resets edge mode');
  check(!!$('moveCore'),'Move core control');
  const ringSize=radius();dial(0,{shiftKey:true,altKey:true,deltaX:-100});
  check(+$('moveCore').value===5&&radius()===ringSize&&$('moveCore').getAttribute('aria-valuetext')==='5% of radius','wheel core independent of brush radius');
  dial(100,{shiftKey:true,altKey:true});
  check(!$('pinBorder').hidden,'pin open rims during Move');$('pinBorder').click();
  canvas.onpointerdown(e);check(drag?.pinBorder&&drag.tool==='Move','pin Move from contact');
  canvas.onpointercancel({...e,type:'pointercancel'});$('pinBorder').click();
  $('moveCore').value=60;$('moveCore').dispatchEvent(new Event('input',{bubbles:true}));
  check($('moveCore').getAttribute('aria-valuetext')==='60% of radius','Move core accessible size');
  $('moveDepth').click();canvas.onpointerdown(depthPen);canvas.onpointermove({...depthPen,clientY:e.clientY-20});
  const coreCache=drag.moveWeights,coreShape=mesh.p.slice();
  check(drag.core===.6&&coreCache?.filter(w=>w===1).length>1,'core travels together');
  canvas.onpointermove({...depthPen,clientY:e.clientY-30});check(drag.moveWeights===coreCache,'reuse move falloff');
  canvas.onpointermove({...depthPen,clientY:e.clientY-20});check(coreShape.every((v,i)=>v===mesh.p[i]),'retrace elastic rim');
  canvas.onpointercancel({...e,type:'pointercancel'});$('moveCore').value=0;sliders();
  check(!!$('moveNormal'),'surface normal Move constraint');$('moveNormal').click();
  const angled={...depthPen,clientX:e.clientX+45},normalFace={sample:true};hit(x+45,y,normalFace);
  const direction=[0,1,2].map(k=>sampleTriangle(normalFace,n,3,k));
  canvas.onpointerdown(angled);canvas.onpointermove({...angled,clientY:e.clientY-19});
  const displaced=mesh.p.slice();let movedAlong=0;
  for(const v of drag.ids){
    const i=v*3,dx=mesh.p[i]-depthBase[i],dz=mesh.p[i+2]-depthBase[i+2];
    const sign=wasMirrored&1?Math.sign(depthBase[i]):1;
    if(dz>.0001){check(Math.abs(dx*direction[2]-sign*dz*direction[0])<2e-6,'frozen normal displacement and mirror seam');movedAlong++}
  }
  check(movedAlong>0,'normal Move reaches surface');
  uploadedBytes();canvas.onpointermove({...angled,clientX:e.clientX+82,clientY:e.clientY-19});
  check(uploadedBytes()===0,'normal Move ignores sideways jitter without GPU uploads');
  check(mesh.p.every((v,i)=>v===displaced[i]),'normal Move ignores lateral drift');
  canvas.onpointercancel({...e,type:'pointercancel'});check(encode(mesh)===initial,'undo normal Move preview');
  $('moveVertical').click();uploadedBytes();const standing=restOf(mesh.positions);canvas.onpointerdown(e);
  const beforeMove=mesh.p.slice();canvas.onpointermove({...e,clientX:e.clientX+30,clientY:e.clientY+20});
  const verticalDelta=mesh.p[13]-beforeMove[13],sent=uploadedBytes();
  check(sent>0&&sent<points*24,'partial Move upload');
  check(drag.before.positions===standing&&standing!==mesh.positions,'contact reuses the resting copy instead of making one');
  document.body.dataset.moveBytes=sent+'/'+(points*24);
  for(const [i,expected] of [mesh.p,n].entries()){
    gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);const actual=new Float32Array(expected.length);
    gl.getBufferSubData(gl.ARRAY_BUFFER,0,actual);
    check(actual.every((v,k)=>v===expected[k]),'GPU matches Move data '+i);
  }
  check(verticalDelta!==0&&drag.patch&&mesh.p.some((v,i)=>v!==beforeMove[i])&&mesh.p.every((v,i)=>i%3===1||v===beforeMove[i]),'vertical Move ignores sideways jitter');
  canvas.onpointercancel({...e,type:'pointercancel'});
  $('movePrecision').click();uploadedBytes();canvas.onpointerdown(e);
  canvas.onpointermove({...e,clientY:e.clientY+20});
  check(Math.abs(mesh.p[13]-beforeMove[13]-verticalDelta/4)<1e-6&&$('movePrecision').getAttribute('aria-pressed')==='true','quarter-speed Move');
  canvas.onpointercancel({...e,type:'pointercancel'});$('movePrecision').click();
  $('moveHorizontal').click();canvas.onpointerdown({...e,clientX:e.clientX+35});
  canvas.onpointermove({...e,clientX:e.clientX+60,clientY:e.clientY+15});
  check(mesh.p.some((v,i)=>v!==beforeMove[i])&&mesh.p.every((v,i)=>i%3===0||v===beforeMove[i]),'horizontal Move ignores vertical jitter');
  const freshNormals=new Float32Array(n.length);normals(mesh,freshNormals);
  check(n.every((v,i)=>v===freshNormals[i]),'Move shading matches full reconstruction');
  canvas.onpointercancel({...e,type:'pointercancel'});
  $('moveFree').click();
  canvas.onpointerdown(e);
  const comparisonCount=drag.ids.length,historyCount=past.length;
  let fullPass=false;
  mesh.p.every=function(...args){fullPass=true;return Float32Array.prototype.every.apply(this,args)};
  try{canvas.onpointerup({...e,type:'pointerup'})}finally{delete mesh.p.every}
  check(comparisonCount>0&&comparisonCount<points&&!fullPass&&past.length===historyCount,'stationary Move only compares affected points');
  const flick={...e,pointerType:'pen',pressure:.32},release={...flick,clientX:e.clientX+28,clientY:e.clientY+17};
  canvas.onpointerdown(flick);canvas.onpointermove(release);const expectedMove=mesh.p.slice();
  canvas.onpointercancel({...e,type:'pointercancel'});
  canvas.onpointerdown(flick);canvas.onpointerup({...release,type:'pointerup',pressure:0});
  check(mesh.p.every((v,i)=>v===expectedMove[i]),'quick Move uses release displacement and contact force');
  const pull=past.at(-1),pulled=encode(mesh);
  check(pull.ids instanceof Uint32Array&&pull.values.length===3*pull.ids.length&&pull.ids.length>comparisonCount*.9&&pull.ids.length<=comparisonCount,'packed Move history');
  document.body.dataset.pull=[pull.values.byteLength+pull.ids.byteLength,mesh.positions.byteLength].join('/');
  $('undo').click();check(encode(mesh)===initial,'packed undo restores initial project');
  $('redo').click();check(encode(mesh)===pulled,'packed redo restores exact pull');
  $('lower').click();const lowPull=encode(mesh);
  check(strokeBackup(mesh,'positions').positions.length===mesh.positions.length,'coarse editing keeps a propagation baseline');
  $('undo').click();check(encode(mesh)===initial,'undo sparse pull from lower level');
  $('redo').click();check(encode(mesh)===lowPull,'redo sparse pull restores chosen lower level');
  $('higher').click();$('undo').click();
  check(restOf(mesh.positions).every((v,i)=>v===mesh.positions[i]),'resting copy follows undo and level changes');
  canvas.onpointerdown(flick);canvas.onpointermove({...release,pressure:.86});const harderMove=mesh.p.slice();
  canvas.onpointerup({...release,type:'pointerup',pressure:0});
  check(mesh.p.every((v,i)=>v===harderMove[i]),'pen lift keeps latest Move pressure');$('undo').click();
  canvas.onpointerdown(e);
  canvas.onpointermove({...e,clientX:e.clientX+20});check(drag.ids.length<mesh.mask.length,'cached Move selection');
  canvas.onpointermove(e);canvas.onpointerup({...e,type:'pointerup'});
  check(encode(mesh)===initial,'Move returns to starting mesh');$('brushes').firstElementChild.click();
  const coverageByCurve=Array.from($('falloff').children,button=>{
    button.click();stroke(0,{ctrlKey:true});
    const amount=mesh.mask.reduce((a,b)=>a+b,0);$('undo').click();return amount;
  });
  check(coverageByCurve[0]<coverageByCurve[1]&&coverageByCurve[1]<coverageByCurve[2],'brush falloff');
  $('falloff').children[1].click();
  stroke(0);
  check(hit(x,y)[2]>1,'raised surface');
  const edited=encode(mesh);
  $('undo').click();check(encode(mesh)===initial,'undo');
  canvas.onpointerdown(e);canvas.onpointercancel({...e,type:'pointercancel'});
  check(encode(mesh)===initial&&future.length===1,'cancel preserves redo');
  $('redo').click();check(encode(mesh)===edited,'redo');
  $('historyMode').click();$('pinName').value='First pass';$('pinMesh').click();
  check(pins.length===1&&pins[0].name==='First pass','pin version');
  stroke(35);stroke(40);
  const latest=encode(mesh);
  $('steps').lastElementChild.click();check(encode(mesh)===initial,'history jump back');
  $('scrub').value=3;$('scrub').dispatchEvent(new Event('input'));
  check(encode(mesh)===latest,'scrub to latest');
  $('undo').click();stroke(15,{altKey:true});
  check(!future.length&&pins.length===1,'branch preserves pins');
  const branch=encode(mesh);
  canvas.onpointerdown(e);const activeSculpt=mesh,activeHistory=past.length;
  $('pins').querySelector('button').click();
  check(mesh===activeSculpt&&past.length===activeHistory,'pin restore cannot replace a mesh during contact');
  canvas.onpointercancel({...e,type:'pointercancel'});
  const mix=$('pins').querySelector('.mixPin'),startMix=mesh.positions.slice();
  check(mix&&mix.getAttribute('aria-label').includes('First pass'),'named shape mix control');mix.click();
  check($('mixDialog').open&&document.activeElement===$('mixAmount'),'focus shape mix');
  const mixAt=value=>{$('mixAmount').value=value;$('mixAmount').oninput()};
  mixAt(100);check(encode(mesh)===edited,'full pinned shape');mixAt(0);check(encode(mesh)===branch,'zero mix restores exact shape');
  mixAt(50);const halfShape=encode(mesh);check(mesh.positions.every((v,i)=>v===Math.fround((startMix[i]+pins[0].data.positions[i])/2)),'absolute blend not accumulated');
  $('mixDialog').oncancel({preventDefault(){}});check(encode(mesh)===branch&&!preview&&document.activeElement===mix,'cancel shape mix and restore focus');
  mix.click();mixAt(0);$('keepLayer').click();
  check(mesh.levels[0].layers[0].amount===0&&mesh.positions.every((p,i)=>p===startMix[i]),'store inactive layer');
  $('sculptLayers').firstElementChild.click();mixAt(50);$('applyMix').click();
  check(mesh.levels[0].layers[0].amount===.5&&document.activeElement===$('sculptLayers').firstElementChild,'layer focus after adjustment');
  $('divide').click();check(mesh.levels.length===4&&mesh.levels[0].layers[0].amount===.5,'subdivide without flattening a layer');$('undo').click();
  $('undo').click();$('undo').click();check(encode(mesh)===branch,'layer metadata undo isolation');
  mix.click();mixAt(50);$('applyMix').click();check(encode(mesh)===halfShape&&encode(pins[0].data)===edited,'apply shape mix preserves pin');
  $('undo').click();check(encode(mesh)===branch,'undo shape mix');
  $('pins').querySelector('button').click();check(encode(mesh)===edited,'load pin');
  $('undo').click();check(encode(mesh)===branch,'undo pin restoration');
  $('redo').click();$('pins').querySelector('button:last-child').click();
  check(!pins.length,'remove pin');$('sculptMode').click();
  stroke(0,{ctrlKey:true});check(mesh.mask.some(Boolean),'mask');
  const protectedStroke=mesh.mask.slice(),maskSteps=past.length;
  const panEvent={...e,button:2,ctrlKey:true};
  canvas.onpointerdown(panEvent);
  check(drag?.tool==='Pan'&&mesh.mask.every((v,i)=>v===protectedStroke[i]),'Ctrl + right drag never clears mask');
  canvas.onpointerup({...panEvent,type:'pointerup'});
  const emptyTap={...e,ctrlKey:true,clientX:rect.left+1,clientY:rect.top+1};
  canvas.onpointerdown(emptyTap);canvas.onpointercancel({...emptyTap,type:'pointercancel'});
  check(past.length===maskSteps&&mesh.mask.every((v,i)=>v===protectedStroke[i]),'cancelled Ctrl background tap preserves mask');
  canvas.onpointerdown(emptyTap);
  canvas.onpointermove({...emptyTap,getCoalescedEvents:()=>[{...emptyTap,clientX:emptyTap.clientX+14},emptyTap]});
  canvas.onpointerup({...emptyTap,type:'pointerup'});
  check(past.length===maskSteps&&mesh.mask.every((v,i)=>v===protectedStroke[i]),'coalesced out-and-back is not a clear-mask tap');
  canvas.onpointerdown(emptyTap);
  canvas.onpointermove({...emptyTap,getCoalescedEvents:()=>[{...emptyTap,clientY:emptyTap.clientY+15}]});
  canvas.onpointerup({...emptyTap,type:'pointerup'});
  check(mesh.mask.every((v,i)=>v===protectedStroke[i]),'single historical sample prevents accidental mask deletion');
  canvas.onpointerdown(emptyTap);canvas.onpointerup({...emptyTap,type:'pointerup'});
  check(!mesh.mask.some(Boolean),'release confirms background mask clear');$('undo').click();
  check(encode(decode(encode(mesh)))===encode(mesh),'round trip');
  $('clearMask').click();check(!mesh.mask.some(Boolean),'clear');
  $('brushes').scrollLeft=0;$('brushes').scrollTop=0;
  $('polishBrush').click();check(brush==='Polish'&&!$('polishHelp').hidden&&!$('reverseStroke').hidden,'Polish controls');
  const rail=$('brushes').getBoundingClientRect(),activeBrush=$('polishBrush').getBoundingClientRect();
  check(activeBrush.left>=rail.left&&activeBrush.right<=rail.right&&activeBrush.bottom<=rail.bottom,'selected brush visible after palette selection');
  $('reverseStroke').click();check($('polishHelp').textContent.includes('Fill valleys'),'Polish reverse help');$('reverseStroke').click();
  $('relaxBrush').click();check(!!$('pinBorder')&&!$('pinBorder').hidden,'pin border control');
  $('pinBorder').click();check($('pinBorder').getAttribute('aria-pressed')==='true','accessible pinned border');
  $('brushes').firstElementChild.click();check($('pinBorder').hidden,'hide unrelated smoothing option');
  const beforeShift=encode(mesh);
  canvas.onpointerdown({...e,shiftKey:true,pointerType:'pen',pressure:.55});
  check(drag?.tool==='Smooth'&&drag.pinBorder&&encode(mesh)!==beforeShift,'Shift pen smoothing inherits pin borders');
  canvas.onpointercancel({...e,type:'pointercancel'});check(encode(mesh)===beforeShift,'cancel pinned Shift smoothing');
  $('smoothBrush').click();check(!$('pinBorder').hidden&&$('pinBorder').getAttribute('aria-pressed')==='true','Smooth shares Relax border preference');$('pinBorder').click();
  $('relaxBrush').click();check(brush==='Relax'&&$('reverseStroke').hidden,'tangential Relax controls');
  for(const b of $('brushes').children){
    b.click();const before=encode(mesh);stroke(30);check(before!==encode(mesh),b.textContent);
  }
  $('clearMask').click();$('clearPaint').click();
  const unpainted=encode(mesh),unpaintedPositions=mesh.positions.slice();
  $('paintBrush').click();stroke(30);
  check(mesh.paint.some(Boolean)&&mesh.positions.every((x,i)=>x===unpaintedPositions[i]),'paint without deformation');
  const painted=encode(mesh);
  check(encode(decode(painted))===painted,'paint project round trip');
  $('undo').click();check(encode(mesh)===unpainted,'undo paint');
  $('redo').click();stroke(30,{altKey:true});check(encode(mesh)!==painted,'erase paint');
  const erased=encode(mesh),eraser={pointerType:'pen',button:5,pressure:1},cameraBefore=[panX,panY];
  for(const button of $('brushes').children){
    if(button.textContent==='Pinch'){
      button.click();canvas.onpointerdown({...e,...eraser});
      check(drag.tool==='Pinch'&&drag.sign===-1&&mesh.p.some((v,i)=>i%3===0&&Math.abs(v)>Math.abs(drag.before.p[i])),'inverted pen spreads Pinch');
      canvas.onpointercancel({...e,type:'pointercancel'});check(encode(mesh)===erased,'cancel spreading');continue;
    }
    if(!['Standard','Clay','Layer','Crease'].includes(button.textContent))continue;
    button.click();const top=hit(x,y)[2];canvas.onpointerdown({...e,...eraser});
    check(drag?.sign===-1&&(brush==='Crease'?hit(x,y)[2]>top:hit(x,y)[2]<top),'inverted tip reverses '+brush);
    canvas.onpointercancel({...e,type:'pointercancel'});check(encode(mesh)===erased,'cancel carving '+brush);
  }
  $('stampBrush').click();
  for(const target of $('stampModes').children){
    target.click();canvas.onpointerdown({...e,...eraser});
    check(drag?.imprint&&drag.sign===-1,'pen eraser subtracts stamp '+target.textContent);
    canvas.onpointercancel({...e,type:'pointercancel'});check(encode(mesh)===erased,'cancel eraser stamp');
  }
  $('stampModes').firstElementChild.click();$('paintBrush').click();
  $('undo').click();$('reverseStroke').click();stroke(30,eraser);
  check(encode(mesh)===erased&&panX===cameraBefore[0]&&panY===cameraBefore[1],'pen eraser matches subtract without panning or double reversal');
  $('reverseStroke').click();$('undo').click();$('invertMask').click();
  const preErasePaint=mesh.paint.slice();stroke(30,{...eraser,ctrlKey:true});check(mesh.mask.some(v=>v<1)&&mesh.paint.every((v,i)=>v===preErasePaint[i]),'Ctrl eraser removes mask only');
  $('undo').click();$('clearPaint').click();
  check(mesh.paint.some(Boolean),'full mask protects paint');
  $('clearMask').click();$('fillPaint').click();
  check(!!$('sampleColor'),'accessible surface sampler');
  const fillHex=$('pigment').value,fillHistory=past.length;
  choosePigment('#123456');$('sampleColor').click();
  check($('sampleColor').getAttribute('aria-pressed')==='true','sampling armed');
  canvas.onpointerdown(e);canvas.onpointerup({...e,type:'pointerup'});
  check($('pigment').value===fillHex&&past.length===fillHistory&&$('sampleColor').getAttribute('aria-pressed')==='false','sample unlit paint without an edit');
  $('sampleColor').click();keyPress('Escape');check($('sampleColor').getAttribute('aria-pressed')==='false','escape disarms sampler');
  choosePigment('#123456');canvas.focus();aim=[x,y];keyPress('c');
  check($('pigment').value===fillHex&&past.length===fillHistory,'keyboard pigment sample');
  const testFace={sample:true};hit(x+3.5,y+1.75,testFace);
  const cornerIds=[testFace.vertex,testFace.b,testFace.c],originalPaint=mesh.paint.slice();
  for(let i=0;i<3;i++){
    const j=4*cornerIds[i];mesh.paint.fill(0,j,j+4);mesh.paint[j+i]=mesh.paint[j+3]=255;
  }
  sampleSurface(x+3.5,y+1.75);
  check(pigment.every((v,i)=>v===Math.round(255*[1-testFace.r-testFace.q,testFace.r,testFace.q][i])),'barycentric RGB sample');
  mesh.paint.set(originalPaint);choosePigment(fillHex);
  const colored=importOBJ(obj(mesh,clay));
  check(colored.paint.every((v,i)=>v===(i%4===3?255:pigment[i%4])),'RGB OBJ round trip');
  $('divide').click();check(mesh.mask.length===65538,'subdivision');
  check(mesh.paint.length===4*65538&&mesh.paint.at(-1)===255,'subdivision interpolates paint');
  const full=obj(mesh);
  check(full.split('\n').length===65538+131072,'OBJ');
  $('lower').click();
  const portable=encode(mesh);
  const geometry=portable.split('\n').filter(line=>line&&!line.startsWith('#')).join('\n');
  check(geometry===full,'OBJ importer sees highest resolution even on a lower cage');
  check(encode(decode(portable.replaceAll('\n','\r\n')))===portable,'portable Windows round trip');
  let rejected=false;
  try{decode(portable.replace(/\nf \d+ /,'\nf 0 '))}catch{rejected=true}
  check(rejected,'reject mismatched topology');
  $('higher').click();
  $('undo').click();check(mesh.mask.length===16386,'undo subdivision');
  $('brushes').firstElementChild.click();
  $('clearMask').click();
  stroke(20);
  const fine=snapshot(mesh);
  $('lower').click();$('lower').click();
  check(mesh.mask.length===1026&&$('divide').disabled,'base cage');
  const coarse=encode(mesh);
  stroke(0);
  const changed=encode(mesh);
  check(changed!==coarse&&encode(decode(changed))===changed,'multires round trip');
  $('undo').click();check(encode(mesh)===coarse,'coarse undo');
  $('redo').click();check(encode(mesh)===changed,'coarse redo');
  $('higher').click();$('higher').click();
  let moved=0;
  for(let l=1;l<=mesh.level;l++){
    const {count,parents}=mesh.levels[l];
    for(let i=mesh.levels[l-1].count,j=0;i<count;i++){
      const a=parents[j++],b=parents[j++];
      const residual=p=>p[3*i+2]-(p[3*a+2]+p[3*b+2])/2;
      check(Math.abs(residual(mesh.p)-residual(fine.p))<1e-6,'fine detail preserved');
      if(mesh.p[3*i+2]!==fine.p[3*i+2]) moved++;
    }
  }
  check(moved>0,'coarse edit propagated');
  $('invertMask').click();check(mesh.weights.every(x=>x===1),'invert mask');
  const protectedMesh=encode(mesh),step=past.length;
  stroke(0);check(encode(mesh)===protectedMesh&&past.length===step,'fully masked stroke skips history');
  $('clearMask').click();stroke(0,{ctrlKey:true});
  const coverage=()=>mesh.weights.reduce((a,b)=>a+b,0);
  const start=coverage();$('growMask').click();const grown=coverage();
  $('shrinkMask').click();check(grown>start&&coverage()<grown,'mask morphology');
  for(const action of ['blurMask','sharpMask']){
    const old=mesh.weights.slice();$(action).click();
    check(mesh.weights.some((x,i)=>x!==old[i])&&mesh.weights.every(x=>x>=0&&x<=1),action);
  }
  const legacy=decode(JSON.stringify({version:1,p:[0,0,0,1,0,0,0,1,0],mask:[0,0,0],faces:[0,1,2]}));
  check(legacy.levels.length===1,'legacy file');
  const oldV2=decode(JSON.stringify({version:2,level:0,depth:1,baseCount:3,p:Array.from(legacy.p),mask:[0,1,0],faces:[0,1,2]}));
  check(encode(oldV2).includes('\nf 1 2 3\n')&&decode(encode(oldV2)).mask[1]===1,'legacy conversion');
  $('historyMode').click();
  for(let i=0;i<6;i++) $('pinMesh').click();
  check(pins.length===5&&$('pinMesh').disabled,'pin limit');
  const pinned=encode(mesh);
  for(let i=0;i<35;i++) $('invertMask').click();
  check(past.length===32&&$('steps').children.length===33,'history limit');
  $('pins').querySelector('button').click();
  check(encode(mesh)===pinned,'pin survives history limit');
  requestAnimationFrame(async()=>{
    const rgba=new Uint8Array(4);gl.readPixels(canvas.width/2,canvas.height/2,1,1,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
    try{
      check(gl.getError()===0&&rgba[3]===255&&edgeSource===mesh.faces,'WebGL');
      const previous=encode(mesh);
      const repair=binarySTL({...legacy,faces:new Uint32Array([0,0,2,0,1,2])});
      await openModel(new File([repair],'repair.stl'));
      check(importDialog.open&&!$('repairNote').hidden&&$('repairNote').textContent.includes('1')&&pendingImport.faces.length===3,'review skipped STL face');
      importDialog.close();
      await openModel(new File([binarySTL(legacy)],'sample.STL'));
      check($('repairNote').hidden,'cleanup message resets');
      check(importDialog.open&&$('importFormat').textContent==='STL'&&$('importAbout').textContent.includes('no units')&&encode(mesh)===previous,'STL review before changes');
      $('confirmImport').click();check(mesh.mask.length===3&&mesh.levels[0].name==='sample','confirm STL');
      $('undo').click();check(encode(mesh)===previous,'undo STL import');
      await openModel(new File(['solid empty'],'bad.stl'));
      check(!importDialog.open&&encode(mesh)===previous,'invalid STL keeps sculpt');
      await openModel(new File([off(legacy)],'source.OFF'));
      check(importDialog.open&&$('importFormat').textContent.includes('OFF')&&$('colorOption').hidden,'OFF review');
      $('confirmImport').click();check(obj(mesh)===obj(legacy),'OFF confirmation');$('undo').click();
      const plyFile=new File([binaryPLY(legacy,[1,0,0])],'painted.PLY');
      await openModel(plyFile);
      check(importDialog.open&&$('importFormat').textContent.includes('PLY')&&$('keepColors').checked,'PLY review');
      $('keepColors').click();$('confirmImport').click();check(!mesh.paint.some(Boolean),'geometry-only import');
      $('undo').click();await openModel(plyFile);$('confirmImport').click();
      check(mesh.paint[0]===255&&mesh.paint[3]===255,'PLY color import resets option');
      $('undo').click();check(encode(mesh)===previous,'undo PLY');
      await openModel(new File([binaryGLB(legacy,[1,0,0])],'painted.GLB'));
      check(importDialog.open&&$('importFormat').textContent.includes('glTF')&&$('keepColors').checked&&$('importAbout').textContent.includes('meters'),'GLB preview');
      $('confirmImport').click();check(mesh.paint[0]===255&&mesh.paint[1]===0,'GLB paint import');
      $('undo').click();check(encode(mesh)===previous,'undo GLB');
      document.title='PASS';
    }catch(error){document.title='FAIL: '+error.stack}
  });
}catch(error){document.title='FAIL: '+error.stack}
