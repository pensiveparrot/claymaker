'use strict';
const sheet=$('sheetPreview'),sheetDialog=$('sheetDialog');
const sheetAngles={Front:views.front,Right:views.side,Back:views.backView,Left:views.leftView,
  Top:views.topView,Bottom:views.bottomView,Isometric:views.isoView,
  'Left ¾':[Math.PI/4,.23],'Right ¾':[-Math.PI/4,.23],'Rear ¾':[-3*Math.PI/4,.23]};
const sheetSets={Technical:['Front','Right','Back','Top'],Showcase:['Current','Left ¾','Right ¾','Rear ¾']};
let sheetTone='Dark';
const sheetMenus=['Top left','Top right','Bottom left','Bottom right'].map((label,i)=>{
  const menu=document.createElement('select');menu.setAttribute('aria-label',label);
  for(const name of [...Object.keys(sheetAngles),'Current'])menu.add(new Option(name,name));
  menu.value=sheetSets.Technical[i];menu.onchange=drawSheet;
  $('sheetViews').append(menu);return menu;
});
for(const button of $('sheetPresets').children){
  button.onclick=()=>{
    sheetMenus.forEach((menu,i)=>menu.value=sheetSets[button.textContent][i]);
    drawSheet();
  };
}
for(const button of $('sheetBackground').children){
  button.onclick=()=>{sheetTone=button.textContent;drawSheet()};
}
$('sheetLabels').onchange=drawSheet;
$('openSheet').onclick=()=>{sheetDialog.showModal();drawSheet()};
$('closeSheet').onclick=()=>sheetDialog.close();
// The sheet gives its memory back, unless it was opened again before the word of its closing arrived.
sheetDialog.onclose=()=>{if(!sheetDialog.open)sheet.width=sheet.height=1};
$('saveSheet').onclick=()=>{
  const name=(mesh.levels[0].name||'Sculpt')+'-views.png';
  sheet.toBlob(blob=>{
    if(!blob){notify('Could not export model sheet.',true);return}
    download(name,blob);sheetDialog.close();notify('Download requested · '+name);
  },'image/png');
};
// The box around points as one view shows them. Through a lens (one over the
// eye's distance) each point shrinks toward the middle with its depth.
function sheetBounds(p,m,vertices=null,lens=0){
  let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
  const count=vertices?.length??p.length/3;
  for(let j=0;j<count;j++){
    const i=3*(vertices?vertices[j]:j),shrink=lens?1-lens*(m[2]*p[i]+m[5]*p[i+1]+m[8]*p[i+2]):1;
    const x=(m[0]*p[i]+m[3]*p[i+1]+m[6]*p[i+2])/shrink;
    const y=(m[1]*p[i]+m[4]*p[i+1]+m[7]*p[i+2])/shrink;
    left=Math.min(left,x);right=Math.max(right,x);
    bottom=Math.min(bottom,y);top=Math.max(top,y);
  }
  return {matrix:m,x:(left+right)/2,y:(bottom+top)/2,span:Math.max(right-left,top-bottom)};
}
function drawSheet(){
  const names=sheetMenus.map(menu=>menu.value);
  for(const button of $('sheetPresets').children){
    button.setAttribute('aria-pressed',sheetSets[button.textContent].every((name,i)=>name===names[i]));
  }
  for(const button of $('sheetBackground').children)button.setAttribute('aria-pressed',button.textContent===sheetTone);
  const tiles=names.map(name=>sheetBounds(mesh.p,name==='Current'?rotation:viewMatrix(...sheetAngles[name]),solo?.vertices));
  const fit=1.64/Math.max(.000001,...tiles.map(tile=>tile.span));
  const ctx=sheet.getContext('2d'),size=1024,labels=$('sheetLabels').checked;
  sheet.width=sheet.height=size*2;
  const dark=sheetTone==='Dark';
  if(sheetTone!=='Clear'){
    ctx.fillStyle=dark?'#22252c':'#f1f2f5';ctx.fillRect(0,0,sheet.width,sheet.height);
    ctx.fillStyle=dark?'#393c44':'#d3d5db';
    ctx.fillRect(size-1,0,2,sheet.height);ctx.fillRect(0,size-1,sheet.width,2);
  }
  // Reuse the live WebGL context at a fixed pixel resolution, then restore
  // its drawing buffer before the browser presents the frame. No camera edits.
  // A sheet is a drawing to measure from, so every tile is flat.
  const {width,height}=canvas,through=lens;
  try{
    canvas.width=canvas.height=size;lens=0;
    tiles.forEach(({matrix,x,y},i)=>{
      const left=i%2*size,top=Math.floor(i/2)*size;
      renderModel(matrix,[fit,fit,-fit*x,-fit*y+(labels ? .055 : 0)],false);
      ctx.drawImage(canvas,left,top);
      if(labels){
        ctx.textAlign='center';ctx.font='600 34px Segoe UI, sans-serif';
        ctx.fillStyle=dark?'#d6d9e2':'#383c46';
        ctx.fillText(names[i].toUpperCase(),left+size/2,top+size-48);
      }
    });
  }finally{
    canvas.width=width;canvas.height=height;lens=through;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    renderModel(rotation,[2*scale/w,2*scale/h,2*panX/w,-2*panY/h],true);
  }
}
