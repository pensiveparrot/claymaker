'use strict';
// Browser-local recovery. The smoke-test page never reads or writes real drafts.
if(location.search==='?test') $('drafts').disabled=true;
else window.recovery=(()=>{
  const library=$('library'),list=$('draftList'),toggle=$('autosave');
  const ids=new WeakMap();
  const key='ClayMaker:'+location.pathname;
  const thumb=document.createElement('canvas');thumb.width=152;thumb.height=112;
  const ctx=thumb.getContext('2d');
  let pending=false,revision=0,manual=false;
  function status(message,state=''){
    $('draftState').textContent=message;$('drafts').dataset.state=state;
    $('drafts').title='Local drafts · '+message;
  }
  function unavailable(){
    status('Unavailable','error');
    $('recoveryHelp').textContent='Browser storage is unavailable or full. Use Save project to download your work.';
  }
  try{toggle.checked=localStorage.getItem(key)!=='off'}catch{toggle.checked=false}
  const ready=new Promise((resolve,reject)=>{
    const request=indexedDB.open(key,1);
    request.onupgradeneeded=()=>{
      const store=request.result.createObjectStore('drafts',{keyPath:'id'});
      store.createIndex('modified','time');
    };
    request.onsuccess=()=>resolve(request.result);
    request.onerror=request.onblocked=()=>reject(Error('Storage unavailable'));
  });
  // Trim old records in the same transaction as the write. A failed save
  // must not evict a previous recovery copy.
  async function transact(action,record){
    const db=await ready;
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('drafts',action==='read'?'readonly':'readwrite');
      const store=tx.objectStore('drafts'),index=store.index('modified');
      let result;
      if(action==='put'){
        store.put(record);
        index.getAllKeys().onsuccess=e=>{
          for(const id of e.target.result.slice(0,-3))store.delete(id);
        };
      }else if(action==='delete')store.delete(record);
      else index.getAll().onsuccess=e=>{result=e.target.result.reverse()};
      tx.oncomplete=()=>resolve(result);
      tx.onabort=()=>reject(tx.error);
    });
  }
  function changed(force=false){
    if(!force&&!toggle.checked)return;
    pending=true;manual=manual||force;revision++;
    status('Saving…','busy');draw();
  }
  // Called just after rendering. Never capture in-progress strokes or previews.
  function capture(){
    if(!pending)return;
    pending=false;
    const token=revision,requested=manual;manual=false;
    try{
      const base=mesh.levels[0];
      if(!ids.has(base))ids.set(base,Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'));
      const ratio=Math.min(thumb.width/Math.max(1,canvas.width),thumb.height/Math.max(1,canvas.height));
      const w=canvas.width*ratio,h=canvas.height*ratio;
      ctx.clearRect(0,0,thumb.width,thumb.height);
      if(w&&h)ctx.drawImage(canvas,(thumb.width-w)/2,(thumb.height-h)/2,w,h);
      // IndexedDB clones typed arrays on put. No OBJ serialization in the stroke path.
      const record={id:ids.get(base),name:base.name||'Sculpt',time:Date.now(),image:thumb.toDataURL(),
        positions:mesh.positions,weights:mesh.weights,paint:mesh.paint,level:mesh.level,
        depth:mesh.levels.length,baseCount:base.count,faces:base.faces,source:base.source};
      transact('put',record).then(()=>{
        if(token===revision)status(toggle.checked?'Saved':'Off',toggle.checked?'saved':'');
        if(library.open)refreshList();
        if(requested)$('recoveryHelp').textContent='Draft saved in this browser. Use Save project for a permanent copy.';
      }).catch(unavailable);
    }catch{unavailable()}
  }
  function resume(record){
    try{
      // Rebuild subdivision links using the same validation as file import.
      const data=readProject({version:2,p:Array.from(record.positions),mask:Array.from(record.weights),
        colors:Array.from(record.paint),faces:Array.from(record.faces),baseCount:record.baseCount,
        depth:record.depth,level:record.level});
      const base=data.levels[0];base.name=record.name;
      if(record.source){
        const {center,scale}=record.source;
        if(!Array.isArray(center)||center.length!==3||!center.every(Number.isFinite)||!Number.isFinite(scale)||scale<=0)throw Error();
        base.source={center,scale};
      }
      ids.set(base,record.id);
      library.close();replace(data,'Recover · '+record.name);
      notify('Restored · '+record.name);
    }catch{$('recoveryHelp').textContent='This draft could not be restored. Your current sculpt is unchanged.'}
  }
  function row(record){
    const item=document.createElement('div'),open=document.createElement('button'),remove=document.createElement('button');
    const image=document.createElement('img'),caption=document.createElement('span');
    const name=document.createElement('strong'),date=document.createElement('small'),detail=document.createElement('small');
    image.alt='';if(record.image?.startsWith('data:image/png;base64,'))image.src=record.image;
    name.textContent=record.name;
    date.textContent=new Date(record.time).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
    detail.textContent=`${record.weights.length.toLocaleString()} points · Level ${record.level+1} / ${record.depth}`;
    caption.append(name,date,detail);open.append(image,caption);
    open.title='Restore '+record.name;open.onclick=()=>resume(record);
    remove.textContent='Delete';remove.className='removeDraft';
    remove.onclick=async()=>{
      if(!confirm(`Delete the local draft “${record.name}”? Downloaded files are not affected.`))return;
      try{
        await transact('delete',record.id);
        if(ids.get(mesh.levels[0])===record.id)status(toggle.checked?'On':'Off');
        refreshList();
      }catch{unavailable()}
    };
    item.append(open,remove);return item;
  }
  async function refreshList(){
    try{
      const records=await transact('read');
      list.replaceChildren(...records.map(row));
      if(!records.length)list.textContent='No drafts yet.';
      if(!revision)status(toggle.checked?(records.length?`${records.length} recent`:'On'):'Off');
    }catch{unavailable()}
  }
  toggle.onchange=()=>{
    revision++;pending=false;manual=false;status(toggle.checked?'On':'Off');
    try{localStorage.setItem(key,toggle.checked?'on':'off')}catch{unavailable()}
  };
  const help=$('recoveryHelp').textContent;
  $('drafts').onclick=()=>{$('recoveryHelp').textContent=help;library.showModal();refreshList()};
  $('closeLibrary').onclick=()=>library.close();
  $('keepDraft').onclick=()=>changed(true);
  refreshList();
  return {changed,capture};
})();
