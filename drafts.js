'use strict';
// Browser-local recovery. The smoke-test page never reads or writes real drafts.
if(/^\?(test|live)$/.test(location.search)) $('drafts').disabled=true;
else window.recovery=(()=>{
  const library=$('library'),list=$('draftList'),toggle=$('autosave');
  const ids=new WeakMap();
  const key='ClayMaker:'+location.pathname;
  const thumb=document.createElement('canvas');thumb.width=152;thumb.height=112;
  const ctx=thumb.getContext('2d');
  let pending=false,revision=0,manual=false,pause=0;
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
    manual=manual||force;revision++;status('Saving…','busy');
    // Copying a dense mesh into storage takes real time. Wait until the
    // artist pauses: at once up to 100,000 points, 10 s at a million.
    clearTimeout(pause);
    const wait=force?0:Math.min(20000,Math.max(0,mesh.mask.length/100-1000));
    const go=()=>{if(drag||preview){pause=setTimeout(go,500);return}pending=true;draw()};
    if(wait)pause=setTimeout(go,wait);else{pending=true;draw()}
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
      const record={...draftRecord(mesh,ids.get(base)),image:thumb.toDataURL()};
      transact('put',record).then(()=>{
        if(token===revision)status(toggle.checked?'Saved':'Off',toggle.checked?'saved':'');
        if(library.open)refreshList();
        if(requested)$('recoveryHelp').textContent='Draft saved in this browser. Use Save project for a permanent copy.';
      }).catch(unavailable);
    }catch{unavailable()}
  }
  function resume(record){
    try{
      const data=restoreDraft(record),base=data.levels[0];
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
    revision++;pending=false;manual=false;clearTimeout(pause);status(toggle.checked?'On':'Off');
    try{localStorage.setItem(key,toggle.checked?'on':'off')}catch{unavailable()}
  };
  const help=$('recoveryHelp').textContent;
  $('drafts').onclick=()=>{$('recoveryHelp').textContent=help;library.showModal();refreshList()};
  $('closeLibrary').onclick=()=>library.close();
  $('keepDraft').onclick=()=>changed(true);
  refreshList();
  // Leaving the page must not lose the last few seconds.
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&revision&&$('drafts').dataset.state==='busy'&&!drag&&!preview){clearTimeout(pause);pending=true;capture()}});
  return {changed,capture};
})();
