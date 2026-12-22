'use strict';
// Screen-space selection uses a separate canvas so guides never enter PNGs
// or recovery thumbnails. Only the completed shape changes the mesh.
const outline=$('outline'),ink=outline.getContext('2d',{willReadFrequently:true});
for(const button of $('maskShapes').children){
  button.onclick=()=>{
    maskShape=button.textContent;
    for(const item of $('maskShapes').children)item.setAttribute('aria-pressed',item===button);
    controls();
  };
}
for(const button of $('maskOp').children){
  button.onclick=()=>{
    subtractMask=button.textContent==='Subtract';
    for(const item of $('maskOp').children)item.setAttribute('aria-pressed',item===button);
    controls();
  };
}
$('maskVisibility').onclick=()=>{maskVisible=!maskVisible;controls();draw()};
function beginRegion(e,x,y){
  outline.width=canvas.clientWidth;outline.height=canvas.clientHeight;outline.hidden=false;
  drag={id:e.pointerId,region:maskShape,x,y,subtract:subtractMask!==!!e.altKey,
    front:$('maskDepth').value==='front',path:new Path2D()};
  drag.path.moveTo(x,y);
  ink.lineWidth=1.5;
  ink.strokeStyle=drag.subtract?'#ff8884':'#88e5ff';
  ink.fillStyle=drag.subtract?'#ff686833':'#62d3ff33';
  ink.setLineDash([5,3]);
}
function traceRegion(x,y){
  const dx=x-drag.x,dy=y-drag.y;
  if(drag.region==='Lasso') drag.path.lineTo(x,y);
  else {
    drag.path=new Path2D();
    if(drag.region==='Box')drag.path.rect(drag.x,drag.y,dx,dy);
    else drag.path.ellipse(drag.x+dx/2,drag.y+dy/2,Math.abs(dx/2),Math.abs(dy/2),0,0,Math.PI*2);
  }
  ink.clearRect(0,0,outline.width,outline.height);
  ink.fill(drag.path,'evenodd');ink.stroke(drag.path);
}
function finishRegion(e){
  const commit=e?.type==='pointerup'&&outline.width===canvas.clientWidth&&outline.height===canvas.clientHeight;
  if(commit)traceRegion(...cursor(e));
  const selection=drag;drag=null;outline.hidden=true;
  if(!commit){draw();return}
  // Rasterize once, then use constant-time membership tests even for long lassos.
  const w=outline.width,h=outline.height;
  ink.clearRect(0,0,w,h);ink.fillStyle='#fff';ink.fill(selection.path,'evenodd');
  const pixels=ink.getImageData(0,0,w,h).data;
  const {positions:p,weights}=mesh;
  let facing;
  if(selection.front){
    facing=new Float32Array(p.length);
    normals({p,faces:mesh.levels.at(-1).faces},facing);
  }
  // Project through the inverse of each symmetry transform (its transpose).
  const views=symmetry.matrices.map(s=>rotation.map((_,i)=>{
    const k=i%3,j=i-k;
    return rotation[k]*s[j]+rotation[k+3]*s[j+1]+rotation[k+6]*s[j+2];
  }));
  function inside(i,m){
    if(facing&&m[2]*facing[i]+m[5]*facing[i+1]+m[8]*facing[i+2]<=0)return false;
    const x=p[i],y=p[i+1],z=p[i+2];
    const u=Math.floor(w/2+panX+scale*(m[0]*x+m[3]*y+m[6]*z));
    const v=Math.floor(h/2+panY-scale*(m[1]*x+m[4]*y+m[7]*z));
    return u>=0&&v>=0&&u<w&&v<h&&pixels[4*(v*w+u)+3]>=128;
  }
  const value=selection.subtract?0:1;
  let before=null;
  for(let i=0;i<weights.length;i++){
    if(weights[i]===value||!views.some(m=>inside(i*3,m)))continue;
    if(!before)before=snapshot(mesh);
    weights[i]=value;
  }
  if(before){
    checkpoint(`${selection.region} · ${value?'Add':'Subtract'} mask`,before);
    maskVisible=true;dirty|=MASK;controls();
  }
  draw();
}
