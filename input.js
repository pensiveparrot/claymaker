'use strict';
const inputOptions=['pressureMode','pressureMin','pressureMax','pressureSize','speedForce','wheelMode','precisionGain','contactForce','keyStep','spacing','touchNav','leftHand','largeUI','contrastUI','hotkeys'];
const settingsKey='ClayMaker:input:'+location.pathname;
function applyInputOptions(save){
  for(const id of ['leftHand','largeUI','contrastUI'])document.body.classList.toggle(id,$(id).checked);
  for(const id of ['pressureMin','pressureMax']){
    const field=$(id);
    field.disabled=$('pressureMode').value==='off';
    $(id+'Text').value=field.disabled?'Constant':field.value+'%';
    field.setAttribute('aria-valuetext',field.value+'% of pen force');
    field.style.setProperty('--progress',(field.value-field.min)/(field.max-field.min)*100+'%');
  }
  const gain=$('precisionGain');
  $('precisionGainText').value=gain.value+'%';
  gain.setAttribute('aria-valuetext',gain.value+'% of normal Move travel');
  gain.style.setProperty('--progress',(gain.value-5)/70*100+'%');
  $('movePrecision').textContent='Precision · '+gain.value+'% travel';
  if(save&&fineMove&&brush==='Move')controls();
  const contact=$('contactForce');
  $('contactForceText').value=contact.value+'%';
  contact.setAttribute('aria-valuetext',contact.value+'% of brush strength');
  contact.style.setProperty('--progress',(contact.value-10)/90*100+'%');
  const step=$('keyStep');
  $('keyStepText').value=step.value+' px';
  step.setAttribute('aria-valuetext',step.value+(step.value==='1'?' pixel':' pixels'));
  step.style.setProperty('--progress',(step.value-1)/39*100+'%');
  $('spacingText').value=$('spacing').value+'% of radius';
  $('spacing').setAttribute('aria-valuetext',$('spacingText').value);
  $('spacing').style.setProperty('--progress',($('spacing').value-5)/55*100+'%');
  if(!save||/^\?(test|live)$/.test(location.search))return;
  const prefs={};
  for(const id of inputOptions)prefs[id]=$(id).type==='checkbox'?$(id).checked:$(id).value;
  try{localStorage.setItem(settingsKey,JSON.stringify(prefs))}catch{notify('Settings apply to this tab only.')}
}
try{
  const prefs=location.search==='?test'?{}:JSON.parse(localStorage.getItem(settingsKey)||'{}');
  for(const id of inputOptions){
    const input=$(id);
    if(input.type==='checkbox'&&typeof prefs[id]==='boolean')input.checked=prefs[id];
    else if(typeof prefs[id]==='string')input.value=prefs[id];
  }
}catch{/* Use defaults when local storage is unavailable. */}
applyInputOptions(false);
$('preferences').onclick=()=>$('accessDialog').showModal();
$('closeAccess').onclick=()=>$('accessDialog').close();
$('accessDialog').oninput=()=>applyInputOptions(true);
$('resetAccess').onclick=()=>{
  for(const id of inputOptions){
    const input=$(id);
    if(input.type==='checkbox')input.checked=input.defaultChecked;
    else if(input.type==='range')input.value=input.defaultValue;
    else input.value=input.querySelector('option[selected]').value;
  }
  applyInputOptions(true);
};
// Stroke setups deliberately exclude the active tool, pigment and symmetry.
const strokeFields=['radius','power','stabilize'];
const strokeSetups={balanced:[64,45,0,1],detail:[18,30,12,.5],broad:[120,28,0,2]};
const setupKey=settingsKey+':stroke',shapeFields=['moveCore','layerHeight'];
function validStrokeSetup(values){
  const fits=(id,i)=>Number.isInteger(values[i])&&values[i]>=+$(id).min&&values[i]<=+$(id).max;
  return Array.isArray(values)&&[.5,1,2].includes(values[3])&&strokeFields.every(fits)&&
    (values.length===4||values.length===6&&shapeFields.every((id,i)=>fits(id,i+4)));
}
function editStrokeField(id){
  const preset=$('strokePreset');
  if(!shapeFields.includes(id)||strokeSetups[preset.value]?.length===6)preset.value='custom';
}
try{
  const saved=location.search==='?test'?null:JSON.parse(localStorage.getItem(setupKey));
  if(validStrokeSetup(saved)){
    strokeSetups.saved=saved;$('savedStroke').disabled=false;
  }
}catch{/* Local storage is optional. */}
$('rememberStroke').onclick=()=>{
  const value=id=>Number($(id).value);
  const saved=[...strokeFields.map(value),falloff,...shapeFields.map(value)];
  strokeSetups.saved=saved;$('savedStroke').disabled=false;$('strokePreset').value='saved';
  try{
    if(location.search!=='?test')localStorage.setItem(setupKey,JSON.stringify(saved));
    notify('Stroke stored · Choose My setup to restore it.');
  }catch{notify('My setup is available in this tab only.')}
};
$('strokePreset').onchange=e=>{
  const name=e.target.value,values=strokeSetups[name];
  if(!values)return;
  strokeFields.forEach((id,i)=>$(id).value=values[i]);
  $('falloff').querySelector(`[data-curve="${values[3]}"]`).click();
  if(values.length===6)shapeFields.forEach((id,i)=>$(id).value=values[4+i]);
  e.target.value=name;sliders();controls();
  $('status').textContent=`${e.target.selectedOptions[0].textContent} · ${radius()} px · Strength ${$('power').value}%`+
    (values.length===6?` · Move core ${values[4]}% · Layer height ${values[5]}%`:'');
};
let keyForce=100;
// Speed can stand in for the pressure a mouse or finger lacks: slow lines dig
// in, quick ones skim, and every stroke tapers in. Asking twice about the same
// event gives the same answer.
const pace={x:0,y:0,time:NaN,share:1};
function paceShare(e){
  if(!$('speedForce').checked||e.timeStamp===undefined)return 1;
  if(e.type==='pointerdown'||!drag||Number.isNaN(pace.time)){
    if(pace.time!==e.timeStamp)Object.assign(pace,{x:e.clientX,y:e.clientY,time:e.timeStamp,share:.45});
    return pace.share;
  }
  const passed=e.timeStamp-pace.time;
  if(passed>0){
    const speed=Math.hypot(e.clientX-pace.x,e.clientY-pace.y)/passed,goal=Math.max(.35,Math.min(1,1.15-.3*speed));
    pace.share+=(goal-pace.share)*(1-Math.exp(-passed/60));
    pace.x=e.clientX;pace.y=e.clientY;pace.time=e.timeStamp;
  }
  return pace.share;
}
function strokePressure(e){
  if(e.pointerType==='keyboard')return keyForce/100;
  if(e.pointerType==='mouse'||e.pointerType==='touch')return paceShare(e)*Number($('contactForce').value)/100;
  if(e.pointerType!=='pen')return 1;
  // Calibrate first so soft and firm still cover the entire usable range.
  const min=Number($('pressureMin').value)/100,max=Number($('pressureMax').value)/100;
  const p=Math.min(1,Math.max(0,((e.pressure??1)-min)/(max-min)));
  switch($('pressureMode').value){
    case 'soft':return Math.sqrt(p);
    case 'firm':return p*p;
    case 'off':return 1;
    default:return p;
  }
}
let navMode='Draw';
for(const mode of ['Draw','Orbit','Pan']){
  $('nav'+mode).onclick=()=>{
    $('nav'+navMode).setAttribute('aria-pressed',false);
    navMode=mode;$('nav'+mode).setAttribute('aria-pressed',true);
    canvas.style.cursor=mode==='Draw'?'':'grab';$('ring').hidden=true;
  };
}
function zoomStep(inward,point){
  zoomAt(inward?1.2:1/1.2,point?point[0]-canvas.clientWidth/2:0,point?point[1]-canvas.clientHeight/2:0);
}
$('zoomIn').onclick=()=>zoomStep(true);
$('zoomOut').onclick=()=>zoomStep(false);

// A second contact turns a tentative finger stroke into pure navigation.
// While a pen is drawing, ignore touch contacts instead of stealing its stroke.
const contacts=new Map();
let gesture=null,tap=null;
function pair(){
  const [a,b]=contacts.values();
  return {x:(a.x+b.x-canvas.clientWidth)/2,y:(a.y+b.y-canvas.clientHeight)/2,
    distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
}
function touchInput(e){
  if(e.pointerType!=='touch')return;
  const id=e.pointerId;
  if(e.type==='pointerdown'){
    if(!contacts.size)tap={fingers:0,time:e.timeStamp,x:e.offsetX,y:e.offsetY,still:true};
    if(tap)tap.fingers++;
    if((drag&&!contacts.size)||contacts.size>=2){e.stopImmediatePropagation();return}
    canvas.setPointerCapture(id);
    contacts.set(id,{x:e.offsetX,y:e.offsetY});
    if(contacts.size===1)return;
    if(drag)canvas.onpointercancel({type:'pointercancel',pointerId:drag.id});
    gesture=pair();drag={tool:'Gesture'};$('ring').hidden=true;
  }else if(!contacts.has(id))return;
  else if(e.type==='pointermove'||(gesture&&e.type==='pointerup')){
    const previous=contacts.get(id);
    if(tap&&Math.hypot(e.offsetX-previous.x,e.offsetY-previous.y)>6)tap.still=false;
    contacts.set(id,{x:e.offsetX,y:e.offsetY});
    if(!gesture)return;
    if(contacts.size===2&&(previous.x!==e.offsetX||previous.y!==e.offsetY)){
      const next=pair(),target=Math.max(.08,Math.min(25,zoom*next.distance/gesture.distance));
      panX=next.x-(gesture.x-panX)*target/zoom;
      panY=next.y-(gesture.y-panY)*target/zoom;
      gesture=next;zoom=target;camera();
    }
  }
  if(e.type!=='pointerdown'&&e.type!=='pointermove'){
    contacts.delete(id);
    if(!gesture)return;
    if(!contacts.size){
      gesture=null;drag=null;draw();
      // A quick tap without travel: two fingers undo, three redo.
      if(tap?.still&&e.type==='pointerup'&&e.timeStamp-tap.time<350)$(tap.fingers>2?'redo':'undo').click();
      tap=null;
    }
  }
  e.stopImmediatePropagation();
}
for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture']){
  canvas.addEventListener(type,touchInput,true);
}

// Keyboard strokes share the pointer pipeline, including masks, undo and stamps.
let aim=null;
function keyPointer(e,type){
  const rect=canvas.getBoundingClientRect();
  aim??=[rect.width/2,rect.height/2];
  return {clientX:rect.left+aim[0],clientY:rect.top+aim[1],button:0,pointerType:'keyboard',
    pointerId:-1,type,shiftKey:e.shiftKey,altKey:e.altKey,ctrlKey:e.ctrlKey,preventDefault(){}};
}
canvas.onfocus=()=>{
  aim=null;
  const contact=keyPointer({},'pointermove');cursor(contact);
  if(canvas.matches(':focus-visible'))showForce(contact);
};
canvas.onblur=()=>{
  if(drag?.id===-1){canvas.onpointercancel(keyPointer({},'pointercancel'));controls()}
  $('ring').style.removeProperty('--force');$('ring').hidden=true;aim=null;
};
function canvasKey(e){
  if(drag&&drag.id!==-1)return false;
  const step=e.altKey?1:Number($('keyStep').value);
  const dir={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.key];
  if(dir){
    aim??=[canvas.clientWidth/2,canvas.clientHeight/2];
    if(e.shiftKey&&!drag){yaw+=dir[0]*.12;pitch+=dir[1]*.12;camera()}
    else {
      aim[0]=Math.max(0,Math.min(canvas.clientWidth-1,aim[0]+dir[0]*step));
      aim[1]=Math.max(0,Math.min(canvas.clientHeight-1,aim[1]+dir[1]*step));
      canvas.onpointermove(keyPointer(e,'pointermove'));
    }
  }else if(!preview&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(e.key==='Home'||e.key==='End')){
    const increment=e.shiftKey?1:10;
    keyForce=Math.max(10,Math.min(100,keyForce+(e.key==='Home'?-increment:increment)));
    const contact=keyPointer(e,'pointermove');
    if(drag?.tool==='Move'||drag?.imprint)canvas.onpointermove(contact);
    else{
      // Start the next interpolated segment at the chosen force, without a dab.
      if(drag?.center)drag.pressure=strokePressure(contact);
      showForce(contact);
    }
    $('status').textContent=`Keyboard pressure · ${keyForce}%`;
  }else if(!drag&&!preview&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&['PageUp','PageDown'].includes(e.key)){
    cycleBrush(e.key==='PageDown'?1:-1);
  }else if(e.key==='Enter'){
    if(!e.repeat){
      if(drag)canvas.onpointerup(keyPointer(e,'pointerup'));
      else if(sampling()){
        sampleSurface(...cursor(keyPointer(e,'pointerdown')));
        e.preventDefault();return true; // Preserve the live-region color announcement.
      }else {
        canvas.onpointerdown(keyPointer(e,'pointerdown'));
        if(drag?.region==='Island')canvas.onpointerup(keyPointer(e,'pointerup'));
      }
      if(drag)$('status').textContent=`${drag.tool||drag.region} started. Enter to finish, Escape to cancel.`;
      else controls();
    }
  }else if(e.key==='Escape'&&drag){canvas.onpointercancel(keyPointer(e,'pointercancel'));controls()}
  else if(['+','=','-'].includes(e.key)&&!e.ctrlKey&&!e.metaKey)zoomStep(e.key!=='-',aim);
  else return false;
  e.preventDefault();return true;
}
function cycleBrush(step){
  const buttons=[...$('brushes').children],count=buttons.length,next=(buttons.findIndex(b=>b.textContent===brush)+count+step)%count;
  buttons[next].click();canvas.focus({preventScroll:true});
  $('status').textContent=`${brush} · Brush ${next+1} of ${count}`;
}
// Gamepads and adaptive controllers drive the same keyboard cursor. Triggers
// are analog, so they sculpt with real pressure.
const padHeld=[];
function gamepadStep(pad,ms){
  if(document.querySelector('dialog[open]:modal')||popup.matches(':popover-open'))return;
  // A small dead zone, then a gentle curve for fine aim near the center.
  const axis=i=>{const v=pad.axes[i]??0,size=Math.min(1,(Math.abs(v)-.15)/.85);return size>0?Math.sign(v)*size**1.6:0};
  const force=i=>pad.buttons[i]?.value??0,held=i=>!!pad.buttons[i]?.pressed,hit=i=>held(i)&&!padHeld[i];
  const dig=force(6)>force(7),pull=Math.max(force(6),force(7)),active=drag?.id===-1&&drag.pad;
  const contact=type=>keyPointer({altKey:dig,shiftKey:held(0),ctrlKey:held(2)},type);
  if(pull>.08)keyForce=Math.max(5,Math.round(100*pull));
  const x=axis(0),y=axis(1);
  if((x||y)&&(!drag||active)){
    aim??=[canvas.clientWidth/2,canvas.clientHeight/2];
    const speed=(active?.32:.6)*ms;
    aim[0]=Math.max(0,Math.min(canvas.clientWidth-1,aim[0]+x*speed));aim[1]=Math.max(0,Math.min(canvas.clientHeight-1,aim[1]+y*speed));
    canvas.onpointermove(contact('pointermove'));
  }else if(active&&pull>.08){if(drag.tool==='Move'||drag.imprint)canvas.onpointermove(contact('pointermove'));else{drag.pressure=keyForce/100;showForce(contact('pointermove'))}}
  if(!drag&&!preview&&pull>.08){canvas.onpointerdown(contact('pointerdown'));if(drag)drag.pad=true}
  else if(active&&pull<=.08){canvas.onpointerup(contact('pointerup'));keyForce=100;controls()}
  if(!drag){
    const u=axis(2),v=axis(3);
    if(u||v){yaw+=u*ms*.0028;pitch+=v*ms*.0028;camera()}
    if(held(4)!==held(5))zoomAt(Math.exp((held(5)?1:-1)*ms*.0014));
    if(hit(1))$('undo').click();
    if(hit(3))$('redo').click();
    if(hit(8))$('frame').click();
    if(!preview&&(hit(14)||hit(15)))cycleBrush(hit(15)?1:-1);
    if(hit(12)||hit(13)){const field=$('radius');field.value=Number(field.value)+(hit(12)?8:-8);field.dispatchEvent(new Event('input',{bubbles:true}));announceBrushField(field)}
  }
  pad.buttons.forEach((b,i)=>padHeld[i]=b.pressed);
}
let padClock=0;
function gamepadLoop(now){
  const pad=[...navigator.getGamepads()].find(p=>p?.connected);
  if(!pad){padClock=0;return}
  if(padClock)gamepadStep(pad,Math.min(50,now-padClock));
  padClock=now;requestAnimationFrame(gamepadLoop);
}
addEventListener('gamepadconnected',e=>{notify('Controller connected · Left stick aims, right trigger sculpts.');if(!padClock)requestAnimationFrame(gamepadLoop)});
