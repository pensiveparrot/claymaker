'use strict';
// Alpha maps are local brush inputs. Projects store the baked result, not the image.
const alphaSize=192;
let currentAlpha;
const stampPatterns=new Map();
for(const button of $('stampModes').children){
  button.onclick=()=>{
    stampTarget=button.textContent;
    for(const item of $('stampModes').children)item.setAttribute('aria-pressed',item===button);
    controls();
  };
}
function addPattern(name,sample){
  const c=document.createElement('canvas');c.width=c.height=alphaSize;
  const ctx=c.getContext('2d'),image=ctx.createImageData(alphaSize,alphaSize);
  const pixels=new Uint8Array(alphaSize**2);
  for(let i=0;i<pixels.length;i++){
    const x=2*(i%alphaSize)/(alphaSize-1)-1,y=2*Math.floor(i/alphaSize)/(alphaSize-1)-1;
    const r=Math.hypot(x,y);
    const a=r>=1?0:Math.min(1,Math.max(0,sample(x,y,r,Math.atan2(y,x),i)));
    pixels[i]=Math.round(a*255);
    image.data.set([pixels[i],pixels[i],pixels[i],255],4*i);
  }
  ctx.putImageData(image,0,0);
  stampPatterns.set(name,pixels);
  const button=document.createElement('button'),thumb=document.createElement('img');
  thumb.src=c.toDataURL();thumb.alt='';button.append(thumb,name);
  button.onclick=()=>{
    currentAlpha={name,pixels};
    for(const item of $('patterns').children)item.setAttribute('aria-pressed',item===button);
  };
  $('patterns').append(button);return button;
}
const ridge=(distance,width)=>Math.exp(-((distance/width)**2));
addPattern('Bloom',(x,y,r,a)=>ridge(r-.52+.18*Math.cos(6*a),.12)+ridge(r,.19)).click();
addPattern('Rings',(x,y,r)=>ridge(r-.72,.09)+ridge(r-.38,.09));
addPattern('Rake',(x,y,r)=>(.5+.5*Math.cos(x*22))**2*(1-r*r));
addPattern('Star',(x,y,r,a)=>.5+(.57+.23*Math.sin(5*a)-r)*5);
addPattern('Studs',(x,y,r)=>ridge(Math.hypot(x-Math.round(x*3)/3,y-Math.round(y*3)/3),.088));
addPattern('Shell',(x,y,r,a)=>ridge(r-.81,.085)+(.5+.5*Math.cos(10*a))*ridge(r-.48,.24));
$('loadStamp').onclick=()=>$('stampImage').click();
$('stampImage').onchange=async e=>{
  const file=e.target.files[0];e.target.value='';if(!file)return;
  let bitmap;
  try{
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8000000)throw Error();
    bitmap=await createImageBitmap(file,{resizeWidth:alphaSize,resizeHeight:alphaSize});
    const c=document.createElement('canvas');c.width=c.height=alphaSize;
    const ctx=c.getContext('2d');ctx.drawImage(bitmap,0,0);
    const data=ctx.getImageData(0,0,alphaSize,alphaSize).data;
    $('customPattern')?.remove();
    const button=addPattern('Custom',(x,y,r,a,i)=>{
      const k=i*4;
      return (.2126*data[k]+.7152*data[k+1]+.0722*data[k+2])*data[k+3]/65025;
    });
    button.id='customPattern';button.click();
  }catch{notify('Choose a PNG, JPEG or WebP image up to 8 MB.',true)}
  finally{bitmap?.close()}
};
// Transform the image basis with each symmetry copy, including reflections.
function alphaSampler(pixels,angle,size,viewMatrix,group){
  const c=Math.cos(angle)/size,s=Math.sin(angle)/size;
  const right=unrotate(viewMatrix,c,-s,0),down=unrotate(viewMatrix,-s,-c,0);
  const bases=group.matrices.map(m=>[mapped(m,right),mapped(m,down)]);
  return (index,x,y,z,d)=>{
    const [u,v]=bases[index];
    const col=(1+x*u[0]+y*u[1]+z*u[2])*(alphaSize-1)/2;
    const row=(1+x*v[0]+y*v[1]+z*v[2])*(alphaSize-1)/2;
    if(col<0||row<0||col>=alphaSize-1||row>=alphaSize-1)return 0;
    const i=Math.floor(row)*alphaSize+Math.floor(col),fx=col%1,fy=row%1;
    const top=pixels[i]*(1-fx)+pixels[i+1]*fx;
    const bottom=pixels[i+alphaSize]*(1-fx)+pixels[i+alphaSize+1]*fx;
    return (top*(1-fy)+bottom*fy)/255*Math.min(1,(1-d)*6);
  };
}
function beginStamp(){
  drag.imprint=currentAlpha;drag.tool=stampTarget;
  if(stampTarget==='Relief'){drag.baseNormals=restOf(n);drag.edits=normalEdits(mesh,drag.partPatch)}
  previewStamp(drag.pressure,drag.x,drag.y);
}
function previewStamp(pressure,x,y){
  const {before,imprint,tool,center,sign}=drag;
  const dx=x-drag.x,dy=y-drag.y,length=Math.hypot(dx,dy);
  const pixels=length<4?radius():Math.min(Number($('radius').max),Math.max(8,length)),size=pixels/unitAt(center);
  const angle=Number($('stampAngle').value)*Math.PI/180+(length<4?0:Math.atan2(dy,dx));
  const alpha=alphaSampler(imprint.pixels,angle,size,rotation,symmetry);
  const strength=sign*Number($('power').value)/100*pressure;
  const ring=$('ring');ring.style.left=drag.x+'px';ring.style.top=drag.y+'px';
  ring.style.width=ring.style.height=2*pixels+'px';
  // Every preview starts from the same snapshot, regardless of event frequency.
  // The frozen eligibility list also bounds every previous preview.
  // Restore just that attribute and those vertices, never unrelated islands.
  const field=tool==='Paint'?'paint':tool==='Mask'?'mask':'p';
  const width=field==='paint'?4:field==='mask'?1:3,src=before[field],dst=mesh[field];
  // Restore the old footprint before shrinking or changing symmetry. The
  // angle and pressure do not change the spherical candidate set.
  const noted=drag.edits||drag.log;
  if(drag.stampIds){
    for(const v of drag.stampIds){noted.add(v);for(let k=v*width;k<(v+1)*width;k++)dst[k]=src[k]}
  }
  if(!drag.stampIds||size>drag.stampRadius||size<drag.stampRadius/2||symmetry!==drag.footprintGroup){
    const points=tool==='Paint'?before.positions:before.p;
    // Leave room for the next few drag samples. Dabs still apply the exact
    // radius. A shrinking envelope can only contain previously eligible IDs.
    const bound=drag.stampIds?size*1.2:size;
    const part=symmetry===drag.footprintGroup&&bound<=drag.stampRadius?drag.stampIds:drag.indexForStroke(symmetry.matrices.map(m=>mapped(m,center)),bound);
    drag.stampIds=moveSelection(points,center,bound,symmetry,part);
    drag.stampRadius=bound;drag.footprintGroup=symmetry;
  }
  for(const v of drag.stampIds)noted.add(v);
  const index=()=>drag.stampIds;
  if(tool==='Paint'){
    paintDab(mesh,pigment,strength,center,size,symmetry,1,alpha,index);
  }else{
    dab(mesh,drag.baseNormals||n,tool,center,size,strength,symmetry,null,1,alpha,index);
    if(tool==='Relief'){refreshStroke();return}
  }
  dirty|=tool==='Paint'?PAINT:MASK;draw();
}
