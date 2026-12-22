'use strict';
// A/B the actual event pipeline on two identical spheres. Radial orientation
// is meaningful for this outward relief test, not for arbitrary concave art.
function ridgeReplay(){
  const original=sphere(),rect=canvas.getBoundingClientRect();
  const gallery=document.createElement('section');
  gallery.style.cssText='position:fixed;inset:0;z-index:9999;background:#23262b;color:white;display:grid;grid-template-columns:1fr 1fr;align-content:center;text-align:center;font:18px system-ui';
  const capture=canvas.setPointerCapture;
  try{
    canvas.setPointerCapture=()=>{};
    $('noSym').click();$('power').value=100;$('spacing').value=5;$('stabilize').value=0;
    $('radius').value=64;sliders();
    for(const tool of ['Standard','Clay']){
      Array.from($('brushes').children).find(b=>b.textContent===tool).click();
      const counts=[];
      for(const enabled of [false,true]){
        install(snapshot(original));frame();
        if($('steady').getAttribute('aria-pressed')!==String(enabled))$('steady').click();
        const sample=i=>({pointerType:'pen',pointerId:7,button:0,pressure:1,preventDefault(){},
          clientX:rect.left+rect.width/2+90*Math.sin(i*Math.PI/24),clientY:rect.top+rect.height/2+42*Math.sin(i*Math.PI/12)});
        canvas.onpointerdown(sample(0));
        for(let i=1;i<=96;i++)canvas.onpointermove(sample(i));
        canvas.onpointerup({...sample(96),type:'pointerup'});
        const {p,faces}=mesh;let inward=0;
        for(let i=0;i<faces.length;i+=3){
          const a=3*faces[i],b=3*faces[i+1],c=3*faces[i+2];
          const det=p[a]*(p[b+1]*p[c+2]-p[b+2]*p[c+1])+p[a+1]*(p[b+2]*p[c]-p[b]*p[c+2])+p[a+2]*(p[b]*p[c+1]-p[b+1]*p[c]);
          if(!(det>0))inward++;
        }
        counts.push(inward);
        if(!p.some((v,i)=>v!==original.p[i]))throw Error('No relief');
        renderModel(rotation,[2.65*scale/rect.width,2.65*scale/rect.height,0,0],true);
        const tile=document.createElement('div'),image=new Image();
        image.src=canvas.toDataURL();image.alt=tool+(enabled?' steady':' classic');
        image.style.cssText='display:block;width:100%;height:40vh;object-fit:contain';
        tile.append(image,`${tool} · ${enabled?'Steady':'Classic'} · ${inward} inward or flat`);gallery.append(tile);
        $('undo').click();
      }
      document.body.dataset[tool.toLowerCase()]=counts.join('/');
      if(counts[1]||!counts[0])throw Error(tool+' radial orientation '+counts);
    }
    const close=document.createElement('button');close.textContent='Return to sculpting';
    close.style.cssText='position:absolute;top:4px;right:6px';gallery.append(close);
    close.onclick=()=>{gallery.remove();canvas.focus()};
    document.body.append(gallery);document.title='PASS';
  }finally{canvas.setPointerCapture=capture}
}
try{ridgeReplay()}catch(error){document.title='FAIL: '+error.message}
