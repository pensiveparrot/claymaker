'use strict';
// Plugins are single .js files that add brushes, shapes, file formats and
// commands. They enter through the same tables the app itself is built from,
// so a plugin's brush is as fast and as undoable as a built-in one.
//
//   ClayMaker.plugin({name:'My tools',about:'One line',setup(clay){ ... }})
//
// `clay` offers, and plugins/README.md explains with examples:
//   brush(name,rules)     format({title,suffix,use,read,write})
//   shape(name,build)     command(name,run)
//   edit(label,change)    rebuild(label,change)    open(label,result)
//   model                 notify(text)
const plugins=[],pluginCommands=[];
let runningFile=null;
const ClayMaker=Object.freeze({version:1,plugin:spec=>addPlugin(spec,runningFile)});

// What a plugin sees of a model: plain arrays, in the units of its file.
function viewOf(model,base=clay){
  const {p,faces,paint,levels}=model,coord=sourceCoordinates(p,levels),points=new Float64Array(p.length),facing=new Float32Array(p.length);
  for(let i=0;i<p.length;i++)points[i]=coord(i);
  normals(model,facing);
  let colors=null;
  if(paint.some(Boolean)){colors=new Uint8Array(p.length);for(let v=0;v<p.length/3;v++)for(let k=0;k<3;k++)colors[3*v+k]=flatTone(paint,4*v,k,base)}
  return {name:levels[0].name||'Sculpt',points,triangles:faces.slice(),normals:facing,colors,parts:meshIslands(model).labels.slice(0,p.length/3),partNames:[...(levels[0].partNames??[])]};
}
// The way back: arrays, polygons of any size, or a recipe become a sculpt.
function modelFrom(result,format='plugin'){
  if(result?.levels)return result;
  if(Array.isArray(result?.parts)&&!result.points)return readRecipe(new TextEncoder().encode(JSON.stringify({claymaker:'recipe',...result})));
  const {points,triangles,faces,colors}=result??{},build=meshBuilder(format),ids=[0,0,0];
  if(!points?.length||points.length%3)throw Error('expected points as x, y, z numbers.');
  if(colors&&colors.length!==points.length)throw Error('expected one red, green and blue per point.');
  for(let i=0;i<points.length;i+=3){build.point(points[i],points[i+1],points[i+2],'');if(colors)build.color(colors[i],colors[i+1],colors[i+2])}
  for(const face of faces??[])build.polygon(face,'');
  for(let i=0;i<(triangles?.length??0);i+=3){for(let k=0;k<3;k++)ids[k]=triangles[i+k];build.polygon(ids,'')}
  return build.finish();
}
// Change points in place. Masked points and locked parts stay where they are.
function editPoints(label,change){
  if(drag||preview||loading)throw Error('finish the current edit first.');
  const next=snapshot(mesh),{positions,weights}=next,{locks}=mesh.levels[0],{labels}=locks?meshIslands(mesh):{},facing=new Float32Array(positions.length);
  normals({p:positions,faces:mesh.levels.at(-1).faces},facing);
  change({points:positions,normals:facing,triangles:mesh.levels.at(-1).faces.slice()});
  if(!positions.every(v=>Math.abs(v)<10000))throw Error('a point went too far or is not a number.');
  for(let v=0;v<weights.length;v++){
    const hold=locks?.[labels[v]]?1:weights[v];if(!hold)continue;
    for(let i=3*v;i<3*v+3;i++)positions[i]=hold===1?mesh.positions[i]:positions[i]+hold*(mesh.positions[i]-positions[i]);
  }
  checkpoint(label);install(atLevel(next,mesh.level));
}
// Say what went wrong and in which tool, wherever a plugin's code runs.
const guarded=(name,work)=>(...args)=>{try{return work(...args)}catch(error){throw Error(`${name}: ${error.message}`)}};
function toolsFor(plugin){
  // Every addition brings its own way out, for removal and for failed starts.
  const added=(what,undo)=>{plugin.adds.push(what);plugin.undo.push(undo)};
  return Object.freeze({
    brush(name,rules){
      const button=addBrush(name,rules),shortcut=$('picker').lastElementChild;
      added(name+' brush',()=>{if(brush===name)$('brushes').firstElementChild.click();delete BRUSHES[name];button.remove();shortcut.remove()});
    },
    shape(name,build,icon='M18 3 33 18 18 33 3 18z'){
      if(typeof build!=='function')throw Error('a shape needs a function that builds it.');
      added(name+' shape',addShape(name,guarded(name,()=>modelFrom(build())),icon));
    },
    format({title,suffix,use='',about='',read,write}={}){
      if(!title||!/^(-[a-z\d]+)?\.[a-z\d]{1,12}$/.test(suffix??'')||!read&&!write)throw Error('a format needs a title, a suffix such as ".raw", and read or write.');
      const key=suffix.slice(suffix.indexOf('.')+1);
      if(formatFor('x.'+key))throw Error(`.${key} is already taken.`);
      added(title+' files',addFormat(key,{title,suffix,use,about,button:'export-'+key,seams:true,
        read:read&&guarded(title,bytes=>modelFrom(read(bytes),title)),write:write&&guarded(title,(model,{base})=>write(viewOf(model,base)))}));
    },
    command(name,run){
      const entry={name,run(){try{run()}catch(error){notify(`${name} · ${error.message}`,true)}}};
      pluginCommands.push(entry);added(name+' command',()=>pluginCommands.splice(pluginCommands.indexOf(entry),1));
    },
    edit:editPoints,
    rebuild:(label,change)=>rebuildSurface(label,model=>modelFrom(change(viewOf(model)))),
    open(label,result){if(drag||preview||loading)throw Error('finish the current edit first.');const model=modelFrom(result);model.levels[0].name=label;replace(model,label)},
    get model(){return viewOf(mesh)},
    notify:text=>notify(String(text))
  });
}
function addPlugin({name,about='',setup}={},file=null){
  if(typeof name!=='string'||!name.trim()||name.length>60)throw Error('A plugin needs a name of up to 60 letters.');
  if(typeof setup!=='function')throw Error(`${name}: expected a setup function.`);
  removePlugin(name);
  const plugin={name,about:String(about),file,adds:[],undo:[]};
  try{setup(toolsFor(plugin))}catch(error){undoPlugin(plugin);throw Error(`${name}: ${error.message}`)}
  plugins.push(plugin);
}
const undoPlugin=plugin=>{while(plugin.undo.length)plugin.undo.pop()()};
function removePlugin(name){
  const at=plugins.findIndex(p=>p.name===name);
  if(at>=0)undoPlugin(plugins.splice(at,1)[0]);
}
const removeAllPlugins=()=>{while(plugins.length)removePlugin(plugins.at(-1).name)};
// Run the text of a plugin file. It must register at least one plugin.
function runPlugin(name,text){
  const before=plugins.length;runningFile={name,text};
  try{
    new Function('ClayMaker',text+`\n//# sourceURL=${encodeURI(name)}`)(ClayMaker);
    if(!plugins.some(p=>p.file===runningFile))throw Error('there is no plugin in this file. It should call ClayMaker.plugin({ ... }).');
  }catch(error){throw Error(`${name}: ${error.message}`)}
  finally{runningFile=null}
  return plugins.length-before;
}

// ---- Kept between visits ----------------------------------------------
// Accepted files live in this browser. A mark is set while they start: when
// it is still there next time, the last start hung, and they stay off.
const pluginStore={
  key:'claymaker-plugins',
  load(){try{return JSON.parse(localStorage.getItem(this.key))??[]}catch{return []}},
  save(list){try{localStorage.setItem(this.key,JSON.stringify(list))}catch{notify('This browser keeps no plugins. They stay until you close the tab.',true)}},
  get starting(){try{return !!localStorage.getItem(this.key+'-starting')}catch{return false}},
  set starting(on){try{on?localStorage.setItem(this.key+'-starting','1'):localStorage.removeItem(this.key+'-starting')}catch{}}
};
if(location.search==='?test'){let memory=[],mark=false;Object.defineProperties(pluginStore,{load:{value:()=>memory,writable:true},save:{value:list=>{memory=list},writable:true},starting:{get:()=>mark,set:on=>{mark=on}}})}
const keepPlugins=()=>pluginStore.save([...new Set(plugins.map(p=>p.file).filter(Boolean))]);
function startPlugins(){
  const files=pluginStore.load();if(!files.length)return;
  if(pluginStore.starting){
    notify('Plugins are off. The last start did not finish.',true,{label:'Turn on',run(){pluginStore.starting=false;startPlugins()}});return;
  }
  pluginStore.starting=true;const broken=[];
  for(const {name,text} of files)try{runPlugin(name,text)}catch(error){broken.push(error.message)}
  pluginStore.starting=false;
  if(broken.length)notify('Plugin not started · '+broken[0],true,{label:'Plugins…',run:openPlugins});
}

// ---- The dialog -------------------------------------------------------
let waitingPlugin=null;
function listPlugins(){
  $('pluginList').replaceChildren(...plugins.map(({name,about,adds,file})=>{
    const item=document.createElement('li'),title=document.createElement('strong'),text=document.createElement('p'),what=document.createElement('small'),remove=document.createElement('button');
    title.textContent=name;text.textContent=about;what.textContent=adds.join(' · ');remove.textContent='Remove';remove.setAttribute('aria-label','Remove '+name);
    remove.onclick=()=>{for(const p of plugins.filter(p=>file?p.file===file:p.name===name))removePlugin(p.name);keepPlugins();listPlugins();$('addPlugin').focus()};
    item.append(title,remove,text,what);return item;
  }));
  if(!plugins.length){const empty=document.createElement('li');empty.textContent='None yet.';$('pluginList').append(empty)}
}
function openPlugins(){
  if(drag||preview||document.querySelector('dialog[open]'))return;
  waitingPlugin=null;$('pluginReview').hidden=true;listPlugins();$('pluginDialog').showModal();$('addPlugin').focus();
}
// Show who wrote it and what it says about itself. Nothing has run yet.
async function reviewPlugin(file){
  if(file.size>2e6){notify('A plugin file may have up to 2 MB.',true);return}
  const text=await file.text(),head=/^\s*(?:\/\*([\s\S]*?)\*\/|((?:\s*\/\/.*\n?)+))/.exec(text);
  if(!$('pluginDialog').open)openPlugins();
  if(!$('pluginDialog').open)return;
  waitingPlugin={name:file.name,text};$('pluginFileName').textContent=file.name;
  $('pluginHint').textContent=(head?.[1]??head?.[2]??'The file says nothing about itself.').replace(/^\s*(\/\/|\*)\s?/gm,'').trim().slice(0,400);
  $('pluginReview').hidden=false;$('trustPlugin').focus();
}
$('openPlugins').onclick=()=>{$('accessDialog').close();openPlugins()};
$('addPlugin').onclick=()=>$('pluginFile').click();
$('pluginFile').onchange=e=>{const [file]=e.target.files;e.target.value='';if(file)reviewPlugin(file)};
$('refusePlugin').onclick=()=>{waitingPlugin=null;$('pluginReview').hidden=true;$('addPlugin').focus()};
$('trustPlugin').onclick=()=>{
  const {name,text}=waitingPlugin;
  try{
    pluginStore.starting=true;runPlugin(name,text);
    // The same file again is an update.
    keepPlugins();listPlugins();notify('Plugin added · '+plugins.at(-1).name);
  }catch(error){notify(error.message,true)}
  finally{pluginStore.starting=false}
  $('refusePlugin').click();
};
$('closePlugins').onclick=()=>$('pluginDialog').close();
startPlugins();
