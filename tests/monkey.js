'use strict';
// Random use. A row of dice does what a person could do: drag on whatever lies
// under the pointer, press any button in reach, move sliders, choose from
// menus, type, press keys, use two and three fingers, drop a file. It does so
// in seven places: on a ball of clay, on a rigged figure, in Animate, among
// the parts of a figure, in Transform, on a stroke kept as a layer and with
// files dropped on the page. After every action the model must be sound
// and the controls must tell the truth. Every so often the work must undo and
// return, save and reopen, and leave in every format.
// The same dice give the same run. A hunt brings other dice in `monkeyPlan`,
// goes on to nine more places, keeps to one corner of the page for a while as a
// person at work does, and runs in a window as narrow as a phone as well.
(async()=>{
  let checks=0,step=0;
  const plan=window.monkeyPlan||{},first=plan.seed??20261223,actions=plan.actions??90;
  const trail=[],used=new Set(),saved=[],faults=[];
  const check=(ok,label)=>{if(!ok)throw Error(label);checks++};
  idle=work=>setTimeout(work,0);warming='';
  let state=first|0;
  const dice=()=>{state=state+0x6D2B79F5|0;let t=Math.imul(state^state>>>15,1|state);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
  const pick=list=>list[Math.floor(dice()*list.length)],chance=odds=>dice()<odds;
  // A frame passes after every action, as it does for a person. The page keeps
  // its own row of frames so that they come when the dice say, on any computer.
  // The clock is the dice's too: playback, every stroke and every timer of the
  // app read this one. A notice goes away when the dice's time is up, not the computer's.
  const frames=[],timers=[],later=window.setTimeout.bind(window);let ticket=0,clock=1000,wide=0,tall=0;
  // The page gives way to the browser by a message to itself. That takes none of
  // the browser's time, real or pretended, however often it is done.
  const line=new MessageChannel,turns=[];
  line.port1.onmessage=()=>turns.shift()();
  const turn=()=>new Promise(done=>{turns.push(done);line.port2.postMessage(0)});
  window.requestAnimationFrame=work=>{frames.push([++ticket,work]);return ticket};
  window.cancelAnimationFrame=id=>{const at=frames.findIndex(frame=>frame[0]===id);if(at>=0)frames.splice(at,1)};
  window.setTimeout=(work,delay=0)=>{timers.push({id:++ticket,due:clock+delay,work});return ticket};
  window.clearTimeout=id=>{const at=timers.findIndex(timer=>timer.id===id);if(at>=0)timers.splice(at,1)};
  performance.now=()=>clock;
  const pause=async()=>{
    // The browser tells the app of a new canvas size in its own time. Here it is told at once.
    if(canvas.clientWidth!==wide||canvas.clientHeight!==tall){wide=canvas.clientWidth;tall=canvas.clientHeight;resize()}
    for(const [,work] of frames.splice(0))work(clock);
    // Timers whose time has come, the earliest first. One may set or clear another.
    for(let round=0;round<60;round++){
      const due=timers.filter(timer=>timer.due<=clock).sort((a,b)=>a.due-b.due||a.id-b.id);
      if(!due.length)break;
      for(const timer of due){const at=timers.indexOf(timer);if(at>=0){timers.splice(at,1);timer.work()}}
    }
    await turn();
    // A dialog that closed and a section that opened or shut say so a moment
    // later, in the browser's own time. The next action waits for that word,
    // so that every run hears it at the same point.
    for(const [el,watch] of told){
      if(el.open!==watch.open&&(el.tagName==='DETAILS'||!el.open))watch.owed=watch.mark+1;
      watch.open=el.open;
    }
    for(let wait=0;wait<4000&&[...told.values()].some(watch=>watch.heard<watch.owed);wait++)await (wait%200===199?new Promise(done=>later(done,1)):turn());
    for(const watch of told.values())watch.mark=watch.heard;
  };
  const told=new Map;
  for(const el of document.querySelectorAll('dialog,details')){
    const watch={open:el.open,heard:0,owed:0,mark:0};told.set(el,watch);
    el.addEventListener(el.tagName==='DIALOG'?'close':'toggle',()=>watch.heard++);
  }
  // Nothing leaves the page: files a person would be handed are counted instead,
  // pickers stay shut, and a question is answered by the dice.
  download=(name,data)=>{saved.push(name);if(!(data?.size??data?.byteLength??data?.length))faults.push('an empty file was handed out: '+name)};
  for(const input of document.querySelectorAll('input[type=file]'))input.click=()=>{};
  window.confirm=()=>chance(.5);
  // What the app says when it turns something down. It must say it in plain
  // words, never in those of the machine.
  const refused=[],say=notify;
  notify=(message,error,action)=>{
    if(error){refused.push(message);if(/undefined|\bnull\b|\bNaN\b|not a function|not iterable|Cannot read|Invalid array|\[object|is not defined|out of range/i.test(message))faults.push('the app answers in machine words: '+message)}
    return say(message,error,action);
  };
  canvas.toBlob=(done,type)=>done(new Blob([canvas.toDataURL(type)],{type}));
  // Every frame does its bookkeeping. The frames of one action in four are drawn
  // in full, which keeps the run short where a computer draws without a
  // graphics card.
  // What is drawn must be the model. After one action in sixteen the page
  // sends the model to the graphics card as drawing would, reads back the
  // points, normals, mask and paint held there, and compares them number by
  // number. A hunt does so on every frame, drawn or not.
  const paint=renderModel,HELD=['points','normals','mask','paint'],compared=new Set;
  const differ=(a,b)=>{for(let i=0;i<a.length;i++)if(a[i]!==b[i])return i;return -1};
  const compare=()=>{
    if(playback.on)return;
    [mesh.p,n.subarray(0,mesh.p.length),preview?.highlight??mesh.mask,mesh.paint.subarray(0,4*mesh.mask.length)].forEach((data,i)=>{
      gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);
      const there=new data.constructor(data.length);
      if(gl.getBufferParameter(gl.ARRAY_BUFFER,gl.BUFFER_SIZE)>=data.byteLength)gl.getBufferSubData(gl.ARRAY_BUFFER,0,there);
      const off=differ(there,data);
      if(off>=0)faults.push(`the graphics card holds other ${HELD[i]} than the model, first at ${Math.floor(off/(data.length/mesh.mask.length))} of ${mesh.mask.length}`);
    });
    compared.add(step);
  };
  renderModel=(...all)=>{
    const look=step%16===7||plan.wild;
    if(step%4===0)paint(...all);
    else if(look)uploadAttributes();
    if(look)compare();
  };
  Element.prototype.setPointerCapture=Element.prototype.releasePointerCapture=()=>{};
  addEventListener('error',e=>faults.push('an error: '+String(e.message).slice(0,160)+' at '+String(e.filename).split('/').pop()+':'+e.lineno));
  addEventListener('unhandledrejection',e=>faults.push('a broken promise: '+String(e.reason?.message||e.reason).slice(0,160)));
  // Modal dialogs in the order they opened: only the last one can be used.
  const opened=[],showModal=HTMLDialogElement.prototype.showModal;
  HTMLDialogElement.prototype.showModal=function(){showModal.call(this);opened.push(this)};
  const modal=()=>{while(opened.length&&!opened.at(-1).open)opened.pop();return opened.at(-1)};
  const reach=selector=>[...(modal()||document).querySelectorAll(selector)].filter(el=>!el.disabled&&!el.closest('[inert]')&&el.checkVisibility({visibilityProperty:true}));
  // A hunt stays in one corner of the page for a while, as a person at work
  // does: controls that belong together are then used one after another.
  let corner=null,stint=0;
  const near=selector=>{
    const all=reach(selector),close=corner?all.filter(el=>corner.contains(el)):all;
    return close.length?close:all;
  };
  const nameOf=el=>el.id?'#'+el.id:(el.getAttribute('aria-label')||el.textContent||el.tagName).trim().replace(/\s+/g,' ').slice(0,20);
  // Left alone: models that take seconds to build, and the draft shelf, which
  // answers in its own time.
  const heavy=plan.wild?/^denseBowExample$/:/^(denseBowExample|figurineExample|stormExample|drafts|keepDraft)$/;
  const changed=(el,...types)=>{for(const type of types)el.dispatchEvent(new Event(type,{bubbles:true}))};
  const point=(x,y,more={})=>({clientX:x,clientY:y,bubbles:true,cancelable:true,composed:true,view:window,...more});
  // One clock for the whole run, moved by the dice alone, so that the same dice
  // give the same run on a fast computer and on a slow one.
  const send=(target,event,wait=16)=>{clock+=wait;Object.defineProperty(event,'timeStamp',{value:clock});return target.dispatchEvent(event)};
  const under=(x,y)=>document.elementFromPoint(x,y);
  // A place on the page: mostly over the model, now and then anywhere.
  const somewhere=()=>{
    const box=chance(.82)?canvas.getBoundingClientRect():{left:0,top:0,width:innerWidth,height:innerHeight},tight=chance(.7)?.5:1;
    return [box.left+box.width*(.5+(dice()-.5)*tight),box.top+box.height*(.5+(dice()-.5)*tight)];
  };
  const KEYS=[...'abcdefghijklmnopqrstuvwxyz1234567890[]{}.,<> '].map(key=>[key,/[a-z]/.test(key)?'Key'+key.toUpperCase():/\d/.test(key)?'Digit'+key:key===' '?'Space':'']).concat(
    ['Escape','Enter','Delete','Backspace','Tab','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','PageUp','PageDown','F2'].map(key=>[key,key]));
  const held=[];let dropped=null;
  const WORDS=['','7','-3','0.5','1e9','abc','Left arm','"><&','  ','é漢','x'.repeat(70)];
  const acts={
    drag(){
      const [x,y]=somewhere(),target=under(x,y);if(!target)return 'nothing there';
      const kind=pick(['mouse','mouse','mouse','pen','touch']),button=kind==='mouse'&&chance(.14)?pick([1,2]):0;
      const more={pointerId:kind==='mouse'?1:kind==='pen'?2:5,pointerType:kind,isPrimary:true,button,altKey:chance(.1),shiftKey:chance(.12),ctrlKey:chance(.08)};
      const force=()=>kind==='pen'?dice():.5;
      send(target,new PointerEvent('pointerdown',point(x,y,{...more,buttons:1<<button,pressure:force()})));
      let px=x,py=y;
      for(let i=0,moves=Math.floor(dice()*9);i<moves;i++){
        px+=(dice()-.5)*70;py+=(dice()-.5)*70;
        send(target,new PointerEvent('pointermove',point(px,py,{...more,button:-1,buttons:1<<button,pressure:force()})));
        // Now and then a key goes down in the middle of a stroke.
        if(chance(.03))acts.key();
      }
      const lifted=!chance(.04);
      send(target,new PointerEvent(lifted?'pointerup':'pointercancel',point(px,py,{...more,buttons:0,pressure:0})));
      if(button===2)send(target,new MouseEvent('contextmenu',point(px,py,{button:2})));
      // Down and up on one thing is a click. Links lead off the page and stay unpressed,
      // and a control that is switched off hears no click, whoever presses it.
      else if(lifted&&!button&&target.isConnected&&!target.closest('a[href],input[type=file],:disabled')&&!heavy.test(target.closest('button')?.id)){
        send(target,new MouseEvent('click',point(px,py)));
        if(chance(.05)&&target.isConnected)send(target,new MouseEvent('dblclick',point(px,py)));
      }
      return `${kind}${button?' button '+button:''} on ${nameOf(target)} ${Math.round(x)},${Math.round(y)}${more.altKey?' alt':''}${more.shiftKey?' shift':''}${more.ctrlKey?' ctrl':''}`;
    },
    fingers(){
      // In Animate the figure lies under the dialog, which takes the fingers for it. A hunt goes there too.
      const stage=plan.wild&&modal()===$('motion')?$('motion'):canvas;
      if(stage===canvas&&(modal()||canvas.closest('[inert]')))return 'out of reach';
      const count=pick([2,2,2,3]),box=canvas.getBoundingClientRect(),tap=chance(.4),spots=[];
      for(let i=0;i<count;i++)spots.push([box.left+box.width*(.3+.4*dice()),box.top+box.height*(.3+.4*dice())]);
      const finger=(type,i)=>send(stage,new PointerEvent(type,point(...spots[i],{pointerId:10+i,pointerType:'touch',isPrimary:!i,button:type==='pointermove'?-1:0,buttons:type==='pointerup'?0:1,pressure:type==='pointerup'?0:.5})));
      for(let i=0;i<count;i++)finger('pointerdown',i);
      if(!tap)for(let move=0;move<5;move++)for(let i=0;i<count;i++){spots[i][0]+=(dice()-.5)*50;spots[i][1]+=(dice()-.5)*50;finger('pointermove',i)}
      for(let i=0;i<count;i++)finger('pointerup',i);
      return `${count} fingers ${tap?'tap':'move'}`;
    },
    wheel(){
      const [x,y]=somewhere(),target=under(x,y);if(!target)return 'nothing there';
      send(target,new WheelEvent('wheel',point(x,y,{deltaY:(dice()-.5)*600,deltaMode:chance(.2)?1:0,ctrlKey:chance(.2),shiftKey:chance(.1)})));
      return 'on '+nameOf(target);
    },
    press(){
      // A fine remesh takes many seconds. This run keeps to coarse ones, a hunt goes further.
      const list=near('button,summary,[role=option]').filter(el=>!heavy.test(el.id)&&(el.id!=='remesh'||$('remeshCells').value<=(plan.wild?256:96)));if(!list.length)return 'nothing to press';
      const el=pick(list);used.add(nameOf(el));el.click();return nameOf(el);
    },
    brush(){
      const list=reach('#brushes button');if(!list.length)return 'out of reach';
      const el=pick(list);used.add(nameOf(el));el.click();return el.textContent;
    },
    slide(){
      const list=near('input[type=range]');if(!list.length)return 'none in reach';
      const el=pick(list),low=Number(el.min||0),high=Number(el.max||100);
      el.value=chance(.15)?pick([low,high]):low+dice()*(high-low);used.add(nameOf(el));changed(el,'input','change');return nameOf(el)+' = '+el.value;
    },
    choose(){
      const list=near('select').filter(el=>[...el.options].some(o=>!o.disabled));if(!list.length)return 'none in reach';
      const el=pick(list),option=pick([...el.options].filter(o=>!o.disabled));
      el.value=option.value;used.add(nameOf(el));changed(el,'input','change');return nameOf(el)+' = '+option.textContent.trim().slice(0,18);
    },
    tick(){
      const list=near('input[type=checkbox],input[type=radio]');if(!list.length)return 'none in reach';
      const el=pick(list);used.add(nameOf(el));el.click();return nameOf(el)+' '+el.checked;
    },
    write(){
      const list=near('input[type=number],input[type=text],input[type=search],input[type=color],input:not([type]),textarea');if(!list.length)return 'none in reach';
      const el=pick(list);let value;
      if(el.type==='color')value='#'+Math.floor(dice()*16777216).toString(16).padStart(6,'0');
      else if(el.type==='number'){
        const low=el.min===''?-1000:Number(el.min),high=el.max===''?1000:Number(el.max);
        value=chance(.6)?String(Math.round((low+dice()*(high-low))*100)/100):pick(['',String(low),String(high),String(high*1000+1),String(low-1000),'0','-0','1e30']);
      }else value=pick(WORDS);
      el.focus();el.value=value;used.add(nameOf(el));changed(el,'input');
      if(chance(.3))send(el,new KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true,cancelable:true}));
      if(chance(.8))changed(el,'change');
      return nameOf(el)+' = '+JSON.stringify(value).slice(0,24);
    },
    key(){
      const [key,code]=pick(KEYS),more={key,code,bubbles:true,cancelable:true,ctrlKey:chance(.16),shiftKey:chance(.12),altKey:chance(.06),repeat:chance(.05)};
      // A page that would close or leave on this key is not what is tested.
      if(more.ctrlKey&&'wrnt'.includes(key))more.ctrlKey=false;
      if(chance(.35)&&!modal()&&!canvas.closest('[inert]'))canvas.focus({preventScroll:true});
      const target=document.activeElement||document.body;
      send(target,new KeyboardEvent('keydown',more));
      if(chance(.85))send(target,new KeyboardEvent('keyup',more));else held.push([target,more]);
      return `${more.ctrlKey?'Ctrl+':''}${more.shiftKey?'Shift+':''}${more.altKey?'Alt+':''}${key===' '?'Space':key} in ${nameOf(target)}`;
    },
    release(){
      if(!held.length)return 'no key is held';
      const [target,more]=held.pop();send(target.isConnected?target:document.body,new KeyboardEvent('keyup',more));return more.key;
    },
    back(){
      const [button]=reach('#undo');if(!button)return 'out of reach';used.add('#undo');button.click();return '';
    },
    again(){
      const [button]=reach('#redo');if(!button)return 'out of reach';used.add('#redo');button.click();return '';
    },
    escape(){
      const dialog=modal();
      if(dialog){if(dialog.dispatchEvent(new Event('cancel',{cancelable:true})))dialog.close();return 'closes '+nameOf(dialog)}
      send(document.activeElement||document.body,new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}));return '';
    },
    focus(){
      const list=near('button,input,select,summary,canvas,[tabindex]');if(!list.length)return 'nothing to focus';
      const el=pick(list);el.focus({preventScroll:true});return nameOf(el);
    },
    drop(){
      // A file lands on the page: the model as it stands, in a format the dice choose.
      const format=pick(Object.values(MODEL_FORMATS).filter(f=>f.write&&(f.needs!=='rig'||mesh.levels[0].rig))),own=quiet();
      const turned=refused.length,made=format.write(mesh,{base:clay}),bytes=typeof made==='string'?new TextEncoder().encode(made):made instanceof ArrayBuffer?new Uint8Array(made):made;
      const file=new File([bytes],(mesh.levels[0].name||'Sculpt')+format.suffix);
      // The bytes are at hand, so the file is read at once and the run keeps its order.
      file.arrayBuffer=()=>Promise.resolve(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
      window.ondrop({preventDefault(){},dataTransfer:{files:[file],types:['Files']}});
      if(own)dropped=[format.suffix,turned];
      return format.suffix+(own?'':' while busy');
    },
    away(){
      // The window goes to the back and returns, as when a person looks something up.
      window.dispatchEvent(new Event('blur'));document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('resize'));return '';
    },
  };
  const odds={drag:30,press:22,brush:6,slide:8,choose:5,tick:4,write:4,key:10,release:1,back:5,again:3,escape:2,wheel:3,fingers:4,focus:2,away:1,drop:1};
  const menu=Object.entries(odds).flatMap(([name,weight])=>Array(weight).fill(name));

  const total=list=>{let sum=0;for(let i=0;i<list.length;i++)sum+=Math.abs(list[i]);return sum};
  const highest=list=>{let top=0;for(let i=0;i<list.length;i++)if(list[i]>top)top=list[i];return top};
  // A value that is not a number fails both comparisons and so shows in the result.
  const span=list=>{let low=Infinity,high=-Infinity,odd=false;for(let i=0;i<list.length;i++){const v=list[i];if(v<low)low=v;if(v>high)high=v;if(v!==v)odd=true}return odd?[NaN,NaN]:[low,high]};
  // A model that still holds together.
  const sound=()=>{
    const {positions,weights,paint,levels,level,faces,p,mask}=mesh,count=levels[level]?.count;
    if(!levels[level]||faces!==levels[level].faces)return 'the level and its triangles disagree';
    if(p.length!==3*count||mask.length!==count)return `level ${level} has ${count} points, the model shows ${p.length/3} and ${mask.length} mask values`;
    if(positions.length!==3*weights.length||paint.length!==4*weights.length)return `the channels differ in length: ${positions.length/3} points, ${weights.length} mask values, ${paint.length/4} colors`;
    if(levels.at(-1).count!==weights.length)return 'the finest level and the channels disagree';
    if(faces.length%3)return 'a triangle is cut short';
    // One sum is a number only if every part of it is.
    if(!Number.isFinite(total(positions)))return 'point '+Math.floor(positions.findIndex(v=>!Number.isFinite(v))/3)+' is not a number';
    if(highest(faces)>=count)return 'a corner points past the last point';
    if(n.length<p.length)return 'the normals are fewer than the points';
    if(!Number.isFinite(total(n)))return 'the normal at point '+Math.floor(n.findIndex(v=>!Number.isFinite(v))/3)+' is not a number';
    const [low,high]=span(weights);
    if(!(low>=0&&high<=1))return `the mask runs from ${low} to ${high}`;
    // A rig that every tool and every file can still take.
    if(levels[0].rig)try{validateRig(levels[0].rig,weights.length)}catch{return 'the rig no longer holds together'}
    // The copy a stroke starts from: where it is marked current it must be current.
    if(!drag)for(const [name,live] of [['points',positions],['mask',weights],['paint',paint],['normals',n]]){
      const rest=rests.get(live);
      if(rest?.fresh){const off=differ(rest.copy,live);if(off>=0)return `the resting copy of the ${name} is out of date at ${off}`}
    }
    return '';
  };
  // Controls that say what is so.
  const honest=()=>{
    // Whatever is in reach has a name that a screen reader can say.
    const nameless=reach('button,select,input,textarea').find(el=>!(el.getAttribute('aria-label')||el.getAttribute('aria-labelledby')||el.labels?.length||el.title||(el.tagName==='BUTTON'&&el.textContent.trim())));
    if(nameless)return 'a control in reach has no name: '+nameless.outerHTML.replace(/\s+/g,' ').slice(0,90);
    // A hunt also looks at what floats over the picture: none of it may lie on another.
    if(plan.wild){
      const afloat=['.views','.viewportTools','#navBar','#display','#exitSolo','#modelInfo'].map(s=>document.querySelector(s)).filter(el=>el.checkVisibility({visibilityProperty:true})).map(el=>[el,el.getBoundingClientRect()]);
      for(let i=0;i<afloat.length;i++)for(let j=i+1;j<afloat.length;j++){
        const [a,ra]=afloat[i],[b,rb]=afloat[j];
        if(ra.width&&rb.width&&ra.right>rb.left+1&&rb.right>ra.left+1&&ra.bottom>rb.top+1&&rb.bottom>ra.top+1)return `${a.id||a.className} lies on ${b.id||b.className} in a window ${innerWidth} wide`;
      }
    }
    // In Animate the frame that is read is the frame on the timeline, and a figure in motion says so on its button.
    if($('motion').open){
      if($('frameValue').value!==Number($('timeline').value)+' / 120')return `the frame reads ${$('frameValue').value} with the timeline at ${$('timeline').value}`;
      if(playback.on&&$('playMotion').getAttribute('aria-pressed')!=='true')return 'the figure plays while its button offers Play';
    }
    if(preview)return '';
    // One part shown alone: its button, the count and the status line all say so, and stop saying so with it.
    if($('exitSolo').hidden===!!solo)return `Exit Solo is ${$('exitSolo').hidden?'hidden':'shown'} ${solo?'in':'out of'} Solo`;
    // The status line also speaks of other things for a moment, so it may be silent on Solo. It may not speak of a Solo that is over.
    if(!solo&&$('status').textContent.includes('Solo'))return `the status line reads “${$('status').textContent}” out of Solo`;
    if(solo&&!$('stats').textContent.startsWith('Solo · '+solo.vertices.length.toLocaleString()+' points'))return `the count reads ${$('stats').textContent} with ${solo.vertices.length} points alone`;
    if($('modelName').textContent!==(mesh.levels[0].name||'Sculpt'))return `the name reads ${$('modelName').textContent} for ${mesh.levels[0].name}`;
    if($('wire').getAttribute('aria-pressed')!==String(wire))return `Wireframe is ${$('wire').getAttribute('aria-pressed')} with the wires ${wire?'drawn':'not drawn'}`;
    if($('undo').disabled!==!past.length)return `Undo is ${$('undo').disabled?'off':'on'} with ${past.length} steps behind`;
    if($('redo').disabled!==!future.length)return `Redo is ${$('redo').disabled?'off':'on'} with ${future.length} steps ahead`;
    if($('level').value!==`${mesh.level+1} / ${mesh.levels.length}`)return `the level reads ${$('level').value} at level ${mesh.level+1} of ${mesh.levels.length}`;
    const pressed=[...$('brushes').children].filter(b=>b.getAttribute('aria-pressed')==='true').map(b=>b.textContent);
    if(pressed.length!==1||pressed[0]!==brush)return `the rail shows ${pressed.join('+')||'no brush'} while the brush is ${brush}`;
    if(!solo&&!$('stats').textContent.startsWith(mesh.mask.length.toLocaleString()+' points'))return `the count reads ${$('stats').textContent} with ${mesh.mask.length} points`;
    return '';
  };
  // Everything a project file would keep, as one number.
  const words=list=>new Uint32Array(list.buffer,list.byteOffset,list.byteLength>>2);
  const fold=(h,list)=>{for(let i=0;i<list.length;i++)h=Math.imul(h^list[i],16777619);return h};
  const digest=()=>{
    const {positions,weights,paint,levels,level}=mesh;
    let h=fold(fold(fold(2166136261,words(positions)),words(weights)),words(paint));
    for(const each of levels)h=fold(h,each.faces);
    const base=levels[0],rig=base.rig;
    const notes=JSON.stringify([level,levels.map(l=>l.count),base.name,base.partNames,base.finishes,base.locks,rig&&[rig.joints,rig.hinges,rig.turns,rig.clip,rig.clips,rig.runs],base.layers?.map(l=>[l.name,l.amount,l.pulse,l.delta.length])]);
    for(let i=0;i<notes.length;i++)h=Math.imul(h^notes.charCodeAt(i),16777619);
    return h>>>0;
  };
  const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
  const quiet=()=>!preview&&!drag&&!loading&&!modal();
  // The work can be taken back and returned, saved and reopened.
  const deep=()=>{
    if(!quiet())return;
    if(past.length){
      const before=digest(),steps=past.length;
      $('undo').click();$('redo').click();
      check(past.length===steps&&digest()===before,'Undo then Redo returns the same model');
    }
    // Normals kept up to date in pieces must equal normals made anew.
    const anew=new Float32Array(mesh.p.length);normals(mesh,anew);
    let lean=0;for(let i=0;i<anew.length;i++)lean=Math.max(lean,Math.abs(anew[i]-n[i]));
    check(lean<1e-3,'the normals in use equal normals made anew: '+lean);
    // The tree that answers every pick, kept up to date in pieces, must answer as one planted anew.
    const faces=solo?.faces||mesh.faces,kept=surface(),planted=plantTree(mesh.p,faces),field=1.2/scale;
    for(let ray=0;ray<24;ray++){
      const x=(dice()-.5)*canvas.clientWidth*field,y=(dice()-.5)*canvas.clientHeight*field;
      const a=pick({p:mesh.p,faces},rotation,x,y,kept,null,lens),b=pick({p:mesh.p,faces},rotation,x,y,planted,null,lens);
      if(String(a)!==String(b))throw Error(`a pick at ${x.toFixed(3)},${y.toFixed(3)} lands on ${a&&a.map(v=>v.toFixed(4))}, on a tree planted anew on ${b&&b.map(v=>v.toFixed(4))}`);
    }
    checks++;
    if(mesh.weights.length>80000)return;
    const file=writeProject(mesh),back=decode(file);
    check(back.level===mesh.level&&back.levels.length===mesh.levels.length&&back.positions.length===mesh.positions.length&&same(back.faces,mesh.faces),'a saved project reopens with its points, triangles and levels');
    let far=0;for(let i=0;i<back.positions.length;i++)far=Math.max(far,Math.abs(back.positions[i]-mesh.positions[i]));
    // The file keeps each point at its place in the scene the model came from. A number
    // too small to show beside that place returns as zero, so the bar is not zero itself.
    check(far<=1e-12,'a saved project reopens with every point where it was: '+far);
    check(same(back.weights,mesh.weights)&&same(back.paint,mesh.paint),'and with its mask and paint');
    check(same(writeProject(back),file),'saved again it is the same file');
  };
  // Every format hands out a file that it can read back.
  const leave=()=>{
    for(const [key,format] of Object.entries(MODEL_FORMATS)){
      if(!format.write||(format.needs==='rig'&&!mesh.levels[0].rig))continue;
      const file=format.write(mesh,{base:clay});
      check((file.size??file.byteLength??file.length)>0,key+' writes a file');
      if(!format.read||file instanceof Blob)continue;
      // What leaves is the level on screen.
      const back=format.read(typeof file==='string'&&plan.wild?new TextEncoder().encode(file):file,{});
      check(back.faces.length===mesh.faces.length,`${key} reads back its ${mesh.faces.length/3} triangles: ${back.faces.length/3}`);
    }
  };
  const verify=()=>{
    const broken=sound()||honest()||faults[0];
    if(broken)throw Error(broken);
    checks++;
  };
  // One press a person makes on purpose. It must be there to press.
  const inReach=id=>reach('#'+id).length>0;
  const tap=id=>{
    let [el]=reach('#'+id);
    // On a phone the options wait behind a button of their own.
    if(!el&&!document.body.classList.contains('optionsOpen')&&reach('#panelToggle').length){$('panelToggle').click();[el]=reach('#'+id)}
    check(el,id+' is in reach');used.add('#'+id);el.click();
  };
  const rail=name=>{const el=reach('#brushes button').find(b=>b.textContent===name);check(el,name+' is on the rail');el.click()};
  const example=id=>{tap('newMesh');if(!$('olderStudies').open)$('olderStudies').querySelector('summary').click();tap(id)};
  // One stroke across the middle of the model.
  const stroke=()=>{
    const box=canvas.getBoundingClientRect(),x=box.left+box.width/2,y=box.top+box.height/2,more={pointerId:1,pointerType:'mouse',isPrimary:true,button:0};
    send(canvas,new PointerEvent('pointerdown',point(x-20,y,{...more,buttons:1,pressure:.5})));
    for(let i=1;i<=8;i++)send(canvas,new PointerEvent('pointermove',point(x-20+5*i,y,{...more,button:-1,buttons:1,pressure:.5})));
    send(canvas,new PointerEvent('pointerup',point(x+20,y,{...more,buttons:0,pressure:0})));
  };
  // Escape, as often as it takes, leaves every dialog, preview and stroke.
  const leaveAll=async()=>{
    while(held.length)acts.release();
    for(let i=0;i<8&&!quiet();i++){acts.escape();await pause()}
    check(quiet(),'Escape leaves every dialog, preview and stroke: '+(modal()?nameOf(modal()):preview?'preview '+preview.kind:drag?'stroke '+drag.tool:'loading'));
    // Focus mode puts the header away. Its own button brings it back.
    if($('focusMode').getAttribute('aria-pressed')==='true')tap('focusMode');
  };
  // Where the dice play, how to get there, and whether to return after leaving:
  // only when the way back is in reach, as it is not while Focus hides the panels.
  // After two of them every format is asked for its file: once without joints, once with.
  const places=[
    ['a ball of clay',()=>{},()=>false,true],
    ['a rigged figure',()=>example('figureExample'),()=>false],
    ['Animate',()=>tap('animate'),()=>quiet()&&!!mesh.levels[0].rig&&inReach('animate'),true],
    ['the parts of a figure',()=>{example('kingfisherExample');rail('Mask');tap('islandShape')},()=>false],
    ['Transform',()=>tap('transform'),()=>quiet()&&inReach('transform')],
    ['a stroke kept as a layer',()=>{rail('Standard');tap('frame');tap('historyMode');tap('recordStroke');stroke()},()=>false],
    ['files dropped on the page',()=>acts.drop(),()=>quiet()],
  ];
  // A hunt goes on to five more: what it changes in Preferences stays for the places after it.
  if(plan.wild)places.push(
    ['Preferences',()=>tap('preferences'),()=>quiet()&&inReach('preferences')],
    ['a pinned shape and its mix',()=>{tap('historyMode');if(reach('#pinMesh').length)tap('pinMesh');reach('#pins .mixPin')[0]?.click()},()=>quiet()&&inReach('historyMode')],
    ['the model sheet',()=>{tap('studioMode');tap('openSheet')},()=>quiet()&&inReach('studioMode')],
    ['the list of parts',()=>{example('kingfisherExample');rail('Mask');tap('islandShape');if(!$('partBrowser').open)$('partBrowser').querySelector('summary').click()},()=>false],
    ['Animate with every section open',()=>{if(!mesh.levels[0].layers)example('expressionExample');tap('animate');for(const section of reach('#motion details:not([open]) > summary'))section.click()},()=>quiet()&&!!mesh.levels[0].rig&&inReach('animate')],
  );
  // Some places are left by a single press. A hunt finds the way back to them,
  // and does there what the place is for.
  const parts=()=>{
    if(!reach('#brushes button').some(b=>b.textContent==='Mask'))return 'out of reach';
    rail('Mask');if(!inReach('islandShape'))return 'no shapes';
    tap('islandShape');if(!$('partBrowser').open)$('partBrowser').querySelector('summary').click();
    return 'to the part tools';
  };
  const layered=()=>{
    if(!inReach('historyMode'))return 'out of reach';
    tap('historyMode');
    const rows=reach('#sculptLayers button:not(.layerVisibility)');
    if(rows.length){pick(rows).click();return 'opens a layer'}
    if(!inReach('recordStroke')||$('recordStroke').getAttribute('aria-pressed')==='true'||!reach('#brushes button').some(b=>b.textContent==='Standard'))return 'no layer';
    rail('Standard');tap('historyMode');tap('recordStroke');stroke();return 'records a layer';
  };
  // A plugin as a person would write one: a brush, a shape, two commands and a file format.
  const PLUGIN=`// Dice tools: a brush, a shape, two commands and a file format.
ClayMaker.plugin({name:'Dice tools',about:'For the hunt.',setup(clay){
  clay.brush('Lean',{icon:'M4 20 20 4',help:'Push along the surface.',shift(out,q){out.x=q.ny*.05;out.y=-q.nx*.05;out.z=q.dz*.1}});
  clay.shape('Wedge',()=>({points:[0,0,0,1,0,0,0,1,0,0,0,1],triangles:[0,2,1,0,1,3,0,3,2,1,2,3]}));
  clay.command('Squash a little',()=>clay.edit('Squash',({points})=>{for(let i=1;i<points.length;i+=3)points[i]*=.9}));
  clay.command('Count the points',()=>clay.notify(clay.model.points.length/3+' points'));
  clay.format({title:'Dice triangles',suffix:'.dice',use:'Shape only.',
    write({points,triangles}){return Array.from(triangles,v=>points[3*v]+' '+points[3*v+1]+' '+points[3*v+2]).join('\\n')+'\\n'},
    read(bytes){const points=new TextDecoder().decode(bytes).trim().split(/\\s+/).map(Number);return {points,triangles:Array.from({length:points.length/3},(_,i)=>i)}}});
}});`;
  const order=text=>{
    tap('commands');const box=$('commandText');box.value=text;box.oninput();
    send(box,new KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true,cancelable:true}));
  };
  const plugged=async()=>{
    if(!plugins.length){
      // The file is chosen in the picker, read, shown for review and accepted.
      const file=new File([PLUGIN],'dice-tools.js');file.text=()=>Promise.resolve(PLUGIN);
      $('pluginFile').onchange({target:{files:[file],value:''}});await pause();
      if(!inReach('trustPlugin'))return 'the plugin is not offered';
      tap('trustPlugin');tap('closePlugins');return 'adds the plugin';
    }
    const way=pick(['brush','brush','squash','count','shape']);
    if(way==='brush'){const [button]=reach('#leanBrush');if(!button)return 'out of reach';button.click();return 'takes the plugin brush'}
    if(way==='shape'){
      if(!inReach('newMesh'))return 'out of reach';
      tap('newMesh');reach('#shapes button').find(b=>b.textContent==='Wedge')?.click();return 'previews the plugin shape';
    }
    if(!inReach('commands'))return 'out of reach';
    order(way==='squash'?'Squash a little':'Count the points');return 'runs the plugin command '+way;
  };
  // Keys on the joint in hand: the dice go along the timeline, set keys and step from one to the next.
  const keyed=()=>{
    if(modal()!==$('motion'))return quiet()&&mesh.levels[0].rig&&inReach('animate')?(tap('animate'),'opens Animate'):'out of reach';
    const time=$('timeline'),way=pick(['move','move','key','next','before','joint']);
    if(way==='joint'){const list=$('joint');list.selectedIndex=Math.floor(dice()*list.length);changed(list,'input','change');return 'takes joint '+list.selectedIndex}
    if(way==='key'&&inReach('setKey')){tap('setKey');return 'sets a key at '+time.value}
    if(way==='next'&&inReach('nextKey')){tap('nextKey');return 'to the next key'}
    if(way==='before'&&inReach('prevKey')){tap('prevKey');return 'to the key before'}
    time.value=Math.floor(dice()*121);changed(time,'input');return 'moves to frame '+time.value;
  };
  // A hunt goes on to these as well. The fifth entry keeps the dice at the place.
  if(plan.wild)places.push(
    ['one part of a figure',()=>{example('kingfisherExample');parts()},()=>false,false,()=>{
      if(!inReach('partNumber'))return parts();
      const box=$('partNumber');box.value=1+Math.floor(dice()*Number(box.max||1));changed(box,'input','change');return 'chooses part '+box.value;
    }],
    ['a layer opened again',()=>{},()=>false,false,layered],
    ['a plugin of its own',()=>{},()=>false,false,plugged],
    ['keys on one joint',()=>{if(!mesh.levels[0].rig)example('figureExample');tap('animate')},()=>false,false,keyed],
  );
  let place='';
  try{
    verify();
    for(const [name,enter,back,files,stay] of places){
      place=name;await leaveAll();corner=null;enter();await pause();verify();trail.push('— '+name+' —');
      for(let turn=1;turn<=actions;turn++){
        step++;
        // A model too large to stay quick is put aside for a new one, as a person would.
        if(quiet()&&mesh.weights.length>80000&&reach('#newMesh').length){tap('newMesh');tap('createMesh');trail.push('new model')}
        else if(back()&&chance(.5)){enter();trail.push('back to '+name);await pause();verify()}
        const was=quiet()&&past.length<32?{top:past.at(-1),steps:past.length,model:digest()}:null;
        // In a dialog a person soon looks for the way out.
        let kind,said;
        if(plan.wild){
          if(corner&&(--stint<0||!corner.isConnected||!corner.checkVisibility()))corner=null;
          if(!corner&&chance(.12)){
            const all=reach('button,input,select,summary');
            if(all.length){
              corner=pick(all);
              for(let up=1+Math.floor(dice()*3);up>0&&corner.parentElement&&corner.parentElement!==document.body;up--)corner=corner.parentElement;
              stint=5+Math.floor(dice()*20);trail.push('in the corner of '+nameOf(corner));
            }
          }
        }
        // On a phone the options wait behind their button, and a person looks there often.
        if(plan.wild&&innerWidth<=560&&quiet()&&!document.body.classList.contains('optionsOpen')&&reach('#panelToggle').length&&chance(.2)){$('panelToggle').click();trail.push('opens the options')}
        if(stay&&!drag&&!loading&&chance(.3)){kind='keeps to the place';said=await stay()}
        else{kind=modal()&&name!=='Animate'&&chance(.06)?'escape':pick(menu);said=acts[kind]()}
        trail.push(said?kind+' '+said:kind);clock+=pick([40,150,400,900]);
        await pause();
        verify();
        // A file the app wrote a moment ago must not be turned away.
        if(dropped){
          check(!loading&&refused.length===dropped[1],`its own ${dropped[0]} file opens: ${refused.at(-1)}`);
          dropped=null;
        }
        // One new step in the history: Undo must give back the model as it was, Redo the new one.
        if(was&&quiet()&&!future.length&&past.length===was.steps+1&&past.at(-2)===was.top){
          const made=digest(),label=currentEdit;
          $('undo').click();check(digest()===was.model,`Undo after “${label}” returns the model as it was`);
          $('redo').click();check(digest()===made&&past.length===was.steps+1,`Redo after “${label}” returns what it made`);
          await pause();verify();
        }
        if(turn%40===0)deep();
      }
      await leaveAll();verify();deep();if(files||plan.wild)leave();
    }
    // The whole history runs back and forth.
    place='the history';
    const end=digest();let steps=0;
    while(!$('undo').disabled&&steps<40){$('undo').click();steps++;verify()}
    for(let i=0;i<steps;i++){$('redo').click();verify()}
    check(digest()===end,`${steps} steps back and ${steps} forward return the same model`);
    document.body.dataset.monkey=`${step} actions on ${used.size} controls in ${places.length} places, ${compared.size} times compared with the graphics card, ${saved.length} files handed out · ${checks} checks`;document.title='PASS';
  }catch(e){
    document.title=`FAIL: ${e.message} · in ${place}, dice ${first}, action ${step} · after ${trail.slice(-7).join(' > ')} ${(e.stack||'').split('\n').slice(1,3).join(' ')}`;
  }
  window.monkeyTrail=trail;window.monkeyUsed=[...used];
})();
