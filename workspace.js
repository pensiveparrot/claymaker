'use strict';
// Export menu and command search. Both are lists built from what already
// exists in the page, so new formats, brushes and buttons appear by themselves.
const exportDialog=$('exportDialog');
function openExport(){
  if(drag||preview||document.querySelector('dialog[open]'))return;
  const {mask,faces,levels}=mesh;
  $('exportSize').textContent=`${levels[0].name||'Sculpt'} · ${mask.length.toLocaleString()} points · ${(faces.length/3).toLocaleString()} triangles`;
  for(const format of Object.values(MODEL_FORMATS))if(format.needs)$(format.button).hidden=!levels[0][format.needs];
  exportDialog.showModal();$('exportList').querySelector('button:not([hidden])').focus();
}
$('exportMenu').onclick=openExport;
const closeExport=()=>{exportDialog.close();$('exportMenu').focus()};
$('closeExport').onclick=closeExport;exportDialog.oncancel=e=>{e.preventDefault();closeExport()};
for(const button of document.querySelectorAll('.openExport'))button.onclick=openExport;
$('exportList').addEventListener('click',e=>{if(e.target.closest('button'))closeExport()});

// Collect commands on every opening: names and availability change with state.
function commandList(){
  const list=[],seen=new Set();
  const label=el=>(el.getAttribute('aria-label')||el.querySelector('strong')?.textContent||[...el.childNodes].filter(n=>n.nodeType===3||n.nodeType===1&&!n.matches('kbd,small,svg,output,select,input,[aria-hidden=true]')).map(n=>n.textContent).join(' ')).replace(/\s+/g,' ').trim();
  const add=(name,group,run,{disabled=false,hint=''}={})=>{const key=group+name;if(!name||seen.has(key))return;seen.add(key);list.push({name,group,run,disabled,hint})};
  const shortcut=el=>/ · ((?:Ctrl|Shift|Alt)\+\S+|[A-Z0-9])$/.exec(el.title||'')?.[1]??'';
  for(const button of $('brushes').children)add(button.textContent,'Brush',()=>button.click(),{hint:(BRUSHES[button.textContent].key??'').toUpperCase()});
  for(const format of Object.values(MODEL_FORMATS)){const button=$(format.button);if(!format.whole&&format.write)add('Export '+format.title,'File',()=>button.click(),{disabled:!!format.needs&&!mesh.levels[0][format.needs],hint:format.suffix})}
  const groups=[['header button:not(#commands,#exportMenu)','File'],['.viewportTools button,.views button,#cameraMenu button,#navBar button,#lookSwitch button,#wire','View'],['#modes button','Panel'],['#dock button,#inspector>div button','Panel']];
  for(const [selector,group] of groups)for(const el of document.querySelectorAll(selector)){
    if(el.closest('#steps,#pins,#sculptLayers,.fineControl')||el.hidden)continue;
    const home=el.closest('#inspector>div');
    // Options of another brush would change nothing you can see.
    if(home&&el.closest('[hidden]'))continue;
    add(label(el),group==='Panel'&&home?home.querySelector('h2')?.firstChild?.textContent.trim()||'Panel':group,()=>{if(home)reveal(home);el.click()},{disabled:el.disabled,hint:shortcut(el)});
  }
  for(const name of Object.keys(LENSES))add('Lens: '+name,'View',()=>chooseLens(name));
  for(const {name,run} of pluginCommands)add(name,'Plugin',run);
  add('Plugins','Setting',openPlugins);
  add('Add a file to this sculpt','File',()=>{adding=true;$('file').click()});
  for(const el of document.querySelectorAll('#accessDialog label')){
    const field=el.control;if(!field)continue;
    add(label(el).replace(/\s*\d+.*$/,''),'Setting',()=>{$('preferences').click();field.focus();field.scrollIntoView({block:'center'})});
  }
  return list;
}
function reveal(home){
  $(home.matches('#versions,#historyTimeline')?'historyMode':home.matches('#lighting,#capture')?'studioMode':'sculptMode').click();
  for(let fold=home;fold;fold=fold.querySelector('details:not([open])'))if(fold.matches?.('details'))fold.open=true;
  home.scrollIntoView({block:'nearest'});
}
// Earlier and whole-word matches first. Letters may also be spread out.
function commandScore({name,group},text){
  const words=(name+' '+group).toLowerCase();let total=0;
  for(const part of text.split(/\s+/)){
    const at=words.indexOf(part);
    if(at===0)total+=100;
    else if(at>0)total+=(/[^a-z0-9]/.test(words[at-1])?70:40)-Math.min(20,at/4);
    else{let i=0;for(const c of name.toLowerCase())if(c===part[i])i++;if(i<part.length||part.length<3)return 0;total+=8}
  }
  return total-name.length/50;
}
const commandDialog=$('commandDialog'),commandText=$('commandText'),commandChoices=$('commandList');
let commands=[],shown=[],chosen=0;
function openCommands(){
  if(drag||preview||document.querySelector('dialog[open]'))return;
  commands=commandList();commandText.value='';commandDialog.showModal();commandText.oninput();commandText.focus();
}
function chooseCommand(index){
  chosen=Math.max(0,Math.min(shown.length-1,index));
  [...commandChoices.children].forEach((item,i)=>item.setAttribute('aria-selected',i===chosen));
  const item=commandChoices.children[chosen];
  if(item){commandText.setAttribute('aria-activedescendant',item.id);item.scrollIntoView({block:'nearest'})}else commandText.removeAttribute('aria-activedescendant');
}
commandText.oninput=()=>{
  const text=commandText.value.trim().toLowerCase();
  shown=text?commands.map(c=>[commandScore(c,text),c]).filter(([s])=>s>0).sort((a,b)=>b[0]-a[0]).slice(0,40).map(([,c])=>c):commands;
  commandChoices.replaceChildren(...shown.map(({name,group,disabled,hint},i)=>{
    const item=document.createElement('div'),title=document.createElement('span'),where=document.createElement('small'),key=document.createElement('kbd');
    item.id='command-'+i;item.setAttribute('role','option');item.setAttribute('aria-disabled',disabled);
    title.textContent=name;where.textContent=group;key.textContent=hint;key.hidden=!hint;item.append(title,where,key);
    item.onclick=()=>runCommand(i);item.onpointermove=()=>{if(chosen!==i)chooseCommand(i)};
    return item;
  }));
  $('commandStatus').textContent=shown.length?`${shown.length} ${shown.length===1?'command':'commands'}`:'No match. Try a shorter word.';
  chooseCommand(0);
};
function runCommand(index){
  const command=shown[index];if(!command)return;
  if(command.disabled){$('commandStatus').textContent=`${command.name} is not available right now.`;return}
  commandDialog.close();command.run();
}
commandText.onkeydown=e=>{
  const step={ArrowDown:1,ArrowUp:-1,PageDown:8,PageUp:-8}[e.key];
  if(step){e.preventDefault();chooseCommand(chosen+step)}
  else if(e.key==='Enter'){e.preventDefault();runCommand(chosen)}
};
commandDialog.onclick=e=>{if(e.target===commandDialog)commandDialog.close()};
commandDialog.onclose=()=>{if(document.activeElement===document.body||!document.activeElement)canvas.focus({preventScroll:true})};
$('commands').onclick=openCommands;
addEventListener('keydown',e=>{
  if(e.key.toLowerCase()!=='k'||!(e.ctrlKey||e.metaKey)||e.shiftKey||e.altKey)return;
  e.preventDefault();e.stopImmediatePropagation();openCommands();
},true);
// On phones the options slide over the canvas. Drawing closes them again:
// at once, without a press on their button, which a stroke in progress swallows.
function showOptions(open){
  document.body.classList.toggle('optionsOpen',open);
  $('panelToggle').setAttribute('aria-expanded',open);
}
$('panelToggle').onclick=()=>showOptions(!document.body.classList.contains('optionsOpen'));
canvas.addEventListener('pointerdown',()=>{if(innerWidth<=560)showOptions(false)});
