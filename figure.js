'use strict';
// Use the same parent insertion as the Animate workshop, not a second rig.
function atelierBow(filigree=false){
  const scene=inkDancer(true,false,true,filigree),base=scene.levels[0];
  base.name='Atelier · Bow';
  insertAxis(base.rig,3,0);
  base.rig.joints[3][5]=[[30,-8],[45,14],[65,-6],[95,3]];
  return scene;
}
// Complete the head's three axes: X tilt carries Z roll carries Y turn.
function atelierTurn(filigree=false){
  const scene=atelierBow(filigree),base=scene.levels[0];
  base.name=filigree?'Atelier · Filigree':'Atelier · Three-axis turn';
  insertAxis(base.rig,4,2);
  base.rig.joints[4][5]=[[18,-4],[32,-7],[45,5],[65,8],[82,-3],[102,2]];
  return scene;
}
// Ink Dancer. Curves are laid out in the reference's 400 x 500 image plane;
// each cross-section also has a depth radius and a position along Z.
function inkDancer(expressive=false,kingfisher=false,atelier=false,filigree=false){
  expressive||=kingfisher||atelier;
  const p=[],faces=[],colors=[],runs=[],joints=[];
  const X=x=>(x-197)/246,Y=y=>(250-y)/246;
  function joint(name,parent,x,y,swing){return joints.push([name,parent,X(x),Y(y),swing])-1}
  const stand=joint('Plinth',-1,200,450,0),body=joint('Balance',stand,244,449,1.5),
    chest=joint('Torso',body,218,178,-3),head=joint('Head',chest,226,99,6),
    left=joint('Left ribbon',head,193,45,8),right=joint('Right ribbon',head,263,45,-9),
    leg=joint('Lifted leg',body,217,222,-6),arm=joint('Brush arm',chest,201,117,3),
    wand=joint('Brush staff',arm,173,247,-7),hand=joint('Glove',chest,249,119,-6),
    wind=joint('Ink trails',stand,201,251,4),
    leftDrop=joint('Left pendant',head,196,75,9),rightDrop=joint('Right pendant',head,256,75,-9);
  const tuft=joint('Bristles',wand,111,331,0),panel=joint('Brocade',body,218,172,0);
  // The overlapping embroidered flap swings from the belt, not the skirt hem.
  joints[panel].push([[16,-2],[33,-4],[57,1],[78,3],[96,2],[111,-1]]);
  // The tuft trails direction changes; its root stays seated in the ferrule.
  joints[tuft].push([[12,4],[35,1],[49,-3.5],[73,-4],[89,1],[108,3.5]]);
  // The head leads, then the ribbons and the brush follow at different times.
  joints[head].push([[24,6],[51,1],[84,-5],[108,-2]]);
  joints[left].push([[14,-3],[39,10],[71,-2],[96,-9]]);
  joints[right].push([[18,2],[43,-11],[69,1],[99,8]]);
  // The elbow sweeps across the rising shaft; stop short of the shoulder.
  joints[wand].push([[20,-6],[38,-8],[59,2],[86,atelier?3:8],[104,3]]);
  joints[wind].push([[36,5],[72,-2],[96,-4]]);
  const middle=joint('Waist eddy',wind,294,275,0),lower=joint('Ankle eddy',wind,301,388,0);
  joints[middle].push([[12,3],[32,-5],[63,4],[85,-3],[109,2]]);
  joints[lower].push([[19,-2],[42,6],[68,-4],[94,5],[112,-1]]);
  joints[leftDrop].push([[12,-8],[31,-13],[48,6],[70,2],[94,12],[111,-4]]);
  if(atelier)joints[rightDrop][4]=joints[leftDrop][4];
  joints[rightDrop].push(atelier?joints[leftDrop][5].map(([f,a])=>[f+5,a]):[[15,-4],[36,-10],[50,5],[75,1],[90,11],[106,-2]]);
  // Optional facial controllers reuse the same painted pieces and rest pose.
  const gaze=[],brows=[];
  if(expressive){
    for(const s of [-1,1]){
      const id=joint((s<0?'Left':'Right')+' gaze',head,226+s*12,69,0);
      gaze.push(id);joints[id].push([[12,0],[19,-8],[30,-8],[39,1],[56,0],[62,8],[76,8],[84,0],[95,-4],[107,0]]);
    }
    for(const s of [-1,1]){
      const id=joint((s<0?'Left':'Right')+' brow',head,226+s*18,59,0);
      brows.push(id);joints[id].push([[14,0],[23,-s*(s<0?14:5)],[30,-s*8],[46,0],[65,s*8],[81,0],[95,-s*(s>0?14:5)],[110,0]]);
    }
  }
  // Allocate controllers in stable order, independent of the draw order.
  const curl=atelier?joint('Crown curl',head,230,21,0):head;
  const elbow=atelier?joint('Glove elbow',hand,242,143,0):hand;
  const knee=atelier?joint('Raised knee',leg,234,292,0):leg;
  const tassels=filigree?[-1,1].map(s=>{
    const id=joint((s<0?'Left':'Right')+' tassel',head,226+s*47,39,0);
    joints[id].push([[14,-4],[30,8],[42,-7],[60,5],[81,-9],[101,3]].map(([t,a])=>[t+(s>0?4:0),a]));
    return id;
  }):[];
  const black=0x201c2c,hair=0x292333,silk=0x383044,shine=0x504458,gold=0xe6ac51,light=0xffda83,
    skin=0xffd5bd,cream=0xfff5d9,red=0xb41934,teal=0x28b7b5,jade=0x72e5da,plum=0x563962;
  let bone=stand;
  // A closed sweep, including single shared pole vertices at both ends.
  function sweep(color,path,z=0,sides=12){
    let last;
    for(let i=0;i<path.length;i++){
      const [x,y,r,d=r,depth=z]=path[i],a=path[i-1]||path[i],b=path[i+1]||path[i];
      const length=Math.hypot(b[0]-a[0],b[1]-a[1])||1,dx=(a[1]-b[1])/length,dy=(b[0]-a[0])/length;
      const start=p.length/3;
      for(let k=0;k<(r?sides:1);k++){
        const theta=k*2*Math.PI/sides,t=r*Math.cos(theta);
        p.push(X(x+t*dx),Y(y+t*dy),(depth+d*Math.sin(theta))/246);
        colors.push(color>>16,(color>>8)&255,color&255,255);
      }
      if(i)for(let k=0;k<sides;k++){
        const next=(k+1)%sides;
        if(i===1)faces.push(last,start+k,start+next);
        else if(!r)faces.push(last+k,start,last+next);
        else faces.push(last+k,start+k,start+next,last+k,start+next,last+next);
      }
      last=start;
    }
    if(runs.at(-1)?.[1]===bone)runs.at(-1)[0]=p.length/3;
    else runs.push([p.length/3,bone]);
  }
  // Subdivide flowing profiles with corner cutting, keeping the poles fixed.
  function flowing(color,path,z,sides){
    for(let pass=0;pass<2;pass++){
      const smooth=[path[0]];
      for(let i=1;i<path.length;i++)for(const t of [.25,.75]){
        smooth.push(path[i].map((v,k)=>path[i-1][k]*(1-t)+v*t));
      }
      smooth.push(path.at(-1));path=smooth;
    }
    sweep(color,path,z,sides);
  }
  function oval(color,x,y,z,w,h,d,tilt=0,sides=16){
    const path=[];
    for(let i=0;i<=10;i++){
      const t=Math.PI*i/10,s=i===10?0:Math.sin(t);
      path.push([x-tilt*Math.cos(t),y-h*Math.cos(t),w*s,d*s]);
    }
    sweep(color,path,z,sides);
  }
  function line(color,z,r,...xy){
    const pts=[];
    for(let i=0;i<xy.length;i+=2)pts.push([xy[i],xy[i+1],r]);
    const [x,y]=pts[0],[u,v]=pts.at(-1);
    sweep(color,[[x,y,0],...pts,[u,v,0]],z,8);
  }
  // Turned purple display stand, gold rim and ankle boot.
  sweep(0x745e96,[[229,447,0],[229,447,118,95],[229,449,124,98],[229,454,126,100],[229,470,126,100],[229,475,120,96],[229,475,0]],0,56);
  // Lavender top, lighter bevel and deep violet foot of the turned base.
  const glaze=[[169,151,201],[155,137,191],[166,145,200],[125,101,164],[93,74,128],[78,61,110]];
  for(let v=0;v<p.length/3;v++){
    const [r,g,b]=glaze[Math.min(5,Math.ceil(v/56))];
    colors[4*v]=r;colors[4*v+1]=g;colors[4*v+2]=b;
  }
  sweep(0x9882ba,[[229,446,0],[229,446,116,94],[229,448,123,99],[229,451,125,100],[229,452,0]],0,56);
  sweep(gold,[[229,467,0],[229,467,127,101],[229,469,127,101],[229,469,0]],0,56);
  for(let i=1;i<p.length;i+=3)p[i]-=p[i+1]*.23;
  bone=body;
  const stocking=0x65494f,meshSleeve=0x956e65;
  const stockingStart=p.length/3;
  flowing(stocking,[[254,194,0],[255,211,23],[262,252,18],[267,287,13],[264,306,12],[265,329,15],[262,352,13],[244,407,8],[244,426,9],[245,434,0]],0,24);
  // Sheer fabric warms over the knee; the boot narrows at the ankle and
  // extends forward into the gold-edged toe rather than a flat cylinder.
  for(let v=stockingStart;v<p.length/3;v++){
    const y=250-246*p[3*v+1],sheen=Math.exp(-(((y-298)/30)**2));
    if(atelier)p[3*v]+=5*Math.max(0,Math.min(1,(y-230)/40,(400-y)/70))/246;
    colors[4*v]+=Math.round(46*sheen);colors[4*v+1]+=Math.round(24*sheen);colors[4*v+2]+=Math.round(13*sheen);
  }
  const bootStart=p.length/3;
  if(atelier)flowing(black,[[245,398,0,0,0],[244,403,11,12,1],[244,417,10,12,2],
    [243,427,10,13,4],[240,437,11,14,11],[236,444,12,16,17],[234,449,11,14,19],[233,452,0,0,20]],7,20);
  else sweep(black,[[246,397,0],[245,407,9,11,1],[244,425,10,12,3],[241,439,12,15,10],[235,448,12,16,18],[233,452,0]],7,20);
  for(let v=bootStart;v<p.length/3;v++){
    const gloss=Math.round(29*Math.max(0,p[3*v+2]*8));
    for(let k=0;k<3;k++)colors[4*v+k]+=gloss;
  }
  oval(gold,237,449,19,13,4,15);oval(black,237,445,20,13,6,16);
  // Sweep across the instep in the XZ plane; bury both ends in the shoe.
  function band(color,x,y,z,rise,depth,r){
    const first=p.length/3,path=[];
    for(let k=0;k<=12;k++){
      const a=Math.PI*k/12,t=Math.sin(a),width=k===0||k===12?0:r;
      path.push([x-10*Math.cos(a),250+z+depth*t,width,width,250-y-rise*t]);
    }
    sweep(color,path,0,8);
    for(let v=first;v<p.length/3;v++){
      const i=3*v+1,old=p[i];p[i]=p[i+1];p[i+1]=-old;
    }
  }
  oval(0x9b776e,242,432,14,8,11,10,-3);
  if(atelier){
    band(black,242,430,6,2,18,1.9);
    band(gold,243,421,3,3,15,1.35);oval(light,243,424,19,2.6,2.6,2);
  }else{
    line(black,25,1.9,234,430,241,432,251,427);
    line(gold,20,1.6,235,421,244,425,254,419);oval(light,244,425,22,3,3,2);
  }
  bone=knee;
  const thighStart=p.length/3;
  if(atelier){
    joints[knee].push([[12,2],[30,11],[52,3],[68,-4],[80,-9],[104,2]]);
    // Build the folded leg in side view. Its centerline turns back in depth,
    // so a front-plane sweep would reverse the rings at the knee.
    const profile=[ // X, Y, depth, sagittal radius, lateral radius
      [211,188,8,0,0],[212,216,13,21,21],[217,245,20,21,22],
      [225,268,24,17,19],[231,284,25,15,16],[236,296,22,13,14],
      [239,304,14,12,13],[239,307,3,12,13],[236,304,-9,11,12],
      [231,295,-17,11,12],[224,279,-25,13,13],[216,258,-34,10,10],
      [206,239,-42,7,8],[202,230,-46,0,0]
    ];
    flowing(stocking,profile.map(([x,y,z,r,w])=>[197-z,y,r,w,x-197]),0,24);
    for(let v=thighStart;v<p.length/3;v++){
      const i=3*v,x=p[i];p[i]=p[i+2];p[i+2]=-x;
      const warmth=Math.max(0,(250-246*p[i+1]-273)/46);
      colors[4*v]+=Math.round(57*warmth);colors[4*v+1]+=Math.round(30*warmth);colors[4*v+2]+=Math.round(20*warmth);
    }
  }else flowing(stocking,[[210,190,0],[212,219,22],[219,245,23],[237,291,17],[247,307,14],[253,316,0]],10,24);
  const calfEnd=p.length/3;
  if(atelier){
    flowing(black,[[218,257,0,0,-34],[210,244,9,10,-38],[205,234,9,10,-45],[199,229,8,8,-57],[193,231,0,0,-67]],-42,16);
    // Gold ankle piping and a soft reflected edge on the tucked shoe.
    for(let v=calfEnd;v<p.length/3;v++){
      const ring=Math.ceil((v-calfEnd)/16),j=4*v;
      if(ring===6){colors[j]=226;colors[j+1]=174;colors[j+2]=94}
      else if(ring>8){const gloss=Math.max(0,Math.round(24*(p[3*v+1]*246-16)/12));for(let k=0;k<3;k++)colors[j+k]+=gloss}
    }
  }
  else sweep(black,[[252,313,0],[242,305,12],[218,270,13],[206,242,9],[200,235,0]],-10,18);
  bone=leg;
  line(gold,33,2,221,277,233,270,247,269);line(plum,32,4,224,283,237,276,248,275);
  const coatStart=p.length/3;
  // Layered bell coat, pleats, brocade and piping.
  bone=body;
  sweep(black,[[219,160,0],[220,174,20],[224,190,33],[233,219,56,30],[240,240,70,31],[240,247,59,25],[240,252,0]],0,32);
  for(let i=-3;i<=3;i++){
    const x=224+i*6,b=240+i*20,fold=p.length/3;
    sweep(i%2?silk:black,[[x,172,0],[x,184,6],[b-i*7,214,12],[b,239,13],[b+3,253-Math.abs(i)*4,0]],35-Math.abs(i)*5,16);
    // Cool reflected light along the raised silk folds below the belt.
    for(let v=fold;v<p.length/3;v++){
      const t=Math.max(0,Math.min(1,(p[3*v+2]*246-22+Math.abs(i)*5)/26)),shade=i%2?12:0;
      colors[4*v]=24+shade+Math.round(29*t*t);
      colors[4*v+1]=21+shade+Math.round(24*t*t);
      colors[4*v+2]=32+shade+Math.round(41*t);
    }
    line(gold,51-Math.abs(i)*5,1,x,183,b-i*6,213,b,240,b+5,246-Math.abs(i)*3);
  }
  line(light,53,1.7,176,234,205,246,241,251,278,246,306,233);
  for(let j=0;j<3;j++)for(const side of [-1,1]){
    const x=231+j*4,y=208+j*14;
    line(gold,54,1,x,y+6,x+side*8,y-1,x+side*5,y-5,x,y);
    oval(light,x+side*7,y-2,56,1.8,2.6,1,0,8);
  }
  // Twin embroidered vines follow the flared side panels of the robe.
  for(const s of [-1,1]){
    for(let j=0;j<3;j++){
      const x=231+s*(23+6*j)+3*j,y=205+j*12;
      line(gold,44,.8,x-s*4,y-7,x+s*2,y,x+s*3,y+5);
      line(light,45,.8,x+s*2,y,x+s*7,y-5,x+s*6,y,x+s*2,y);
      oval(gold,x-s*2,y+3,46,1.6,4,1,s*2,8);
    }
    for(let i=0;i<6;i++)oval(light,240+s*(8+i*9),248-i*i*.44,55,1.35,1.35,1,0,8);
  }
  const coatEnd=p.length/3;
  bone=chest;
  oval(skin,226,99,0,10,20,10);
  sweep(black,[[226,94,0],[226,100,14],[225,111,31],[222,126,32],[216,155,20],[220,182,24],[221,192,0]],3,28);
  line(gold,33,1.5,210,102,231,129,219,161,201,179);line(cream,32,1,241,104,211,137,206,161);
  oval(gold,219,170,19,25,8,13,1);oval(red,219,169,28,24,5,9,1);
  function enamel(x,y,z,w,h,d){
    const start=p.length/3;
    oval(teal,x,y,z,w,h,d);
    for(let v=start;v<p.length/3;v++){
      const t=Math.max(0,Math.min(1,(p[v*3+2]*246-z+d)/(2*d)+(p[v*3+1]*246-250+y)*.23/h));
      colors[4*v]=Math.round(13+140*t*t);colors[4*v+1]=Math.round(74+166*t);colors[4*v+2]=Math.round(93+136*t);
    }
  }
  oval(light,221,170,39,7,7,3);enamel(221,170,42,4,5.5,2.2);
  line(light,36,1.1,210,101,217,108,225,111,235,108,241,101);
  line(gold,36,1.3,208,103,216,112,225,115,235,112,243,104);
  oval(gold,225,113,38,4,5,2);enamel(225,113,40,2.3,3.3,1.4);
  // Porcelain face, swept fringe, violet eyes with paired catchlights.
  bone=head;
  oval(hair,226,57,-6,36,42,32,2,32);
  // Broad temples, full cheeks and a shorter tapered chin. Separate depth
  // samples keep the profile rounded behind the inset eyes.
  const faceStart=p.length/3,blink=[],smile=[],tips=[[],[]];
  flowing(skin,[[227,35,0,0,8],[227,41,22,18,9],[226,56,29,25,10],
    [226,69,29,26,10],[226,78,26,24,10],[226,87,18,19,11],
    [225,94,8,10,12],[225,96,0,0,13]],10,64);
  // Soft blush is paint on the cheek rather than floating geometry.
  for(let v=faceStart;v<p.length/3;v++){
    if(p[3*v+2]<.06)continue;
    const x=Math.abs(p[3*v]*246+197-226),y=250-p[3*v+1]*246;
    // Model the bridge and nose tip in the face mesh, tapering into the cheeks.
    const bridge=Math.exp(-((x/3.7)**2+((y-71)/8)**2));
    const tip=Math.exp(-((x/3.1)**2+((y-77)/3.6)**2));
    p[3*v+2]+=(1.65*bridge+2.6*tip)/246;
    const tint=Math.exp(-(((x-16)/7)**2+((y-76)/4.5)**2))+.25*tip;
    colors[4*v+1]-=Math.round((atelier?43:64)*tint);colors[4*v+2]-=Math.round((atelier?24:34)*tint);
    if(atelier){
      // Pull the cheek pads out and up toward the eyes. Fade out before
      // the center line and eyelids so Smile and Blink remain independent.
      const d=((x-13)/12)**2+((y-80)/6)**2;
      if(d<1){
        const w=(1-d)**2/246;
        smile.push(v,Math.sign(p[3*v]-X(226))*.42*w,1.12*w,.94*w);
      }
    }
  }
  for(const s of [-1,1]){
    const x=226+s*12;
    oval(skin,226+s*28,72,8,5,8,5);
    const eyeStart=p.length/3;
    oval(0xfff7f5,x,69,34,7.2,6.1,3,-s,24);
    if(expressive)bone=gaze[s<0?0:1];
    oval(0x4b2a6c,x,69,37,5.6,6.1,2,0,24);
    const iris=p.length/3;
    oval(0xaa7eee,x,70.6,39,4.6,3.9,1,0,24);
    for(let v=iris;v<p.length/3;v++){
      const t=Math.max(0,Math.min(1,(250-p[3*v+1]*246-66.7)/7.8));
      colors[4*v]=Math.round(87+122*t);colors[4*v+1]=Math.round(48+113*t);colors[4*v+2]=Math.round(149+104*t);
    }
    oval(0x291838,x,68,40,2.6,3.9,1);
    oval(0xffffff,x-1.6,66,42,1.6,1.7,.7);oval(0xffffff,x+2,71,42,1,1,.6);
    if(atelier){
      // A shallower eye opening and a soft upper-lid shadow, including
      // the moving iris. Keep the pivot and highlight placement coherent.
      for(let v=eyeStart;v<p.length/3;v++){
        const h=p[3*v+1]-Y(69);
        p[3*v+1]=Y(69)+h*.86;
        const shade=1-.26*Math.max(0,Math.min(1,h*246/5));
        for(let k=0;k<3;k++)colors[4*v+k]=Math.round(colors[4*v+k]*shade);
      }
    }
    bone=head;
    const lashStart=p.length/3;
    flowing(black,[[x-s*7,68,0],[x-s*4,63,1],[x+s,62,1.35],[x+s*6,64,1.2],[x+s*9,62,0]],40,10);
    if(atelier)for(let v=lashStart;v<p.length/3;v++)p[3*v+1]-=.85/246;
    if(expressive){
      // Compress the eye pieces under a dark curved lash, without welding them.
      for(let v=eyeStart;v<p.length/3;v++){
        const u=(p[3*v]*246+197-x)/8,y=250-p[3*v+1]*246,lash=v>=lashStart;
        const closed=70.8-1.8*u*u+(lash ? .48*(y-63) : .035*(y-69));
        blink.push(v,0,(y-closed)/246,(lash?3:-16)/246);
      }
      bone=brows[s<0?0:1];
    }
    flowing(hair,[[x-s*6,60,0],[x,57,.85],[x+s*4,58,.8],[x+s*6,59,0]],34,8);
    bone=head;
    const lower=p.length/3;
    flowing(0x825268,[[x+s*3,74,0],[x+s*6,73,.42],[x+s*7,70,0]],36,8);
    if(expressive)for(let v=lower;v<p.length/3;v++)blink.push(v,0,2/246,-12/246);
    oval(hair,226+s*32,55,8,8,32,15,-s*3);
    const ear=226+s*30;
    bone=s<0?leftDrop:rightDrop;
    oval(gold,ear,76,24,2,2,2);
    if(atelier)flowing(light,[[ear,76,0],[ear,78,.5],[ear,82,.56],[ear,86,.52],[ear,90,.55],[ear,94,0]],24,10);
    else line(light,24,.65,ear,76,ear,94);
    for(let k=0;k<3;k++)oval(k===1?jade:gold,ear,80+k*4,24,1.4,1.8,1.5,0,10);
    oval(gold,ear,94,24,3,5,2);
    // Domed enamel, darker at the rim with a pale upper reflection.
    enamel(ear,94,26,2.2,4.2,1.4);
    flowing(gold,[[ear,97,0],[ear,98,1.4],[ear,103,1],[ear+s,108,0]],24,10);
    bone=head;
    const b=226+s*36;
    oval(black,b,37,0,15,19,17,-s*6);
    const bezel=p.length/3;
    oval(gold,b,37,13,13,14,6);
    for(let v=bezel;v<p.length/3;v++){
      const t=(p[3*v+1]*246-199)/28;
      colors[4*v]=Math.round(165+90*t);colors[4*v+1]=Math.round(94+124*t);colors[4*v+2]=Math.round(43+84*t);
    }
    oval(hair,b,37,18,10,12,5);oval(light,b,37,24,4,5,3);
    for(let j=0;j<5;j++)oval(gold,b+8*Math.cos(j*1.257),37+8*Math.sin(j*1.257),22,2.6,3.4,2,0,10);
    // Crossed hairpins and a second chain behind the enamel rosette.
    line(gold,23,1.5,b-s*10,21,b+s*9,50);
    line(light,24,1,b+s*5,19,b-s*9,52);
    oval(light,b+s*5,19,25,2.2,3,2,0,10);
    if(filigree)bone=tassels[s>0?1:0];
    line(gold,18,.75,b+s*12,38,b+s*12,54,b+s*9,73);
    for(let k=0;k<3;k++)oval(k===2?jade:light,b+s*(12-k),55+9*k,19,1.5,2.8,1.5,0,8);
    line(gold,16,1.4,b+s*9,40,b+s*7,60,b+s*4,82);oval(light,b+s*4,84,16,2,7,2);
    bone=head; // The opposite ear and eye white must not inherit the chain.
  }
  const lipStart=p.length/3;
  flowing(0xb75d6b,[[222,83,0],[225,84.3,.6],[228,83.6,.55],[229,83,0]],34,8);
  if(expressive)for(let v=lipStart;v<p.length/3;v++){
    const x=(p[3*v]*246+197-225.5)/3.5;
    smile.push(v,1.6*x/246,2.1*x*x/246,-.25*x*x/246);
  }
  oval(skin,225,76,34,1.35,2,1.75);
  for(let i=-3;i<=3;i++){
    const x=226+i*5,b=226+i*9;
    flowing(i%2?hair:black,[[226,17,0],[x,25,7],[x+i*2,39,9],[b,50,6],[b+i*2,Math.abs(i)===3?77:62-Math.abs(i)*3,0]],27-Math.abs(i)*2,16);
    line(shine,36-Math.abs(i)*2,.65,x,28,x+i*2,39,b,46);
    flowing(i%2?black:hair,[[x+2,29,0],[x+i*2+3,45,2.6],[b+3,51,2],[b+i*2+1,Math.abs(i)===3?75:64-Math.abs(i)*3,0]],35-Math.abs(i)*2,8);
  }
  if(atelier){
    bone=curl;
    joints[bone].push([[15,4],[30,-12],[48,7],[71,-3],[89,10],[109,-4]]);
  }
  sweep(hair,[[230,25,0],[229,17,3],[230,10,2],[235,7,1],[242,11,0]],0);
  for(const s of [-1,1]){
    bone=s<0?left:right;
    const x=226+s*36;
    for(let i=0;i<3;i++){
      const a=s<0?84:340,y=s<0?155:205;
      flowing(i===1?silk:black,[[x,34,0],[x,55,9-i],[x+s*12,90,9-i],[a-s*27,y-37+i*5,7-i],[a-s*i*5,y-11,5-i],[a+s*2,y+6,4-i],[a-s*13,y+21,3-i*.6],[a-s*35,y+27+i*5,1.5],[a-s*54,y+24+i*6,0]],-13-i*4,14);
    }
  }
  // Lacquered brush, ferrules and individually striped bristles.
  bone=wand;
  function rod(x,y,u,v,r,color,z){
    const dx=(u-x)*.04,dy=(v-y)*.04;
    sweep(color,[[x,y,0],[x+dx,y+dy,r],[u-dx,v-dy,r],[u,v,0]],z,16);
  }
  const lacquer=p.length/3;
  rod(114,319,311,92,5,red,55);
  for(let v=lacquer;v<p.length/3;v++){
    const t=Math.min(1,Math.max(0,(p[3*v+2]*246-50)/10));
    colors[4*v]=Math.round(87+151*t);colors[4*v+1]=Math.round(8+38*t*t);colors[4*v+2]=Math.round(26+34*t);
  }
  const capStart=p.length/3;
  rod(283,126,312,91,8,gold,55);rod(301,101,314,90,9,light,55);
  rod(101,339,173,255,11,gold,55);rod(128,307,169,259,6,light,64);
  for(const [x,y,r] of [[170,256,10],[138,294,12],[126,309,14],[104,333,20]])oval(gold,x,y,58,r,r*.86,r);
  // Warm bronze edges and pale brass highlights along the staff fittings.
  for(let v=capStart;v<p.length/3;v++){
    const t=Math.min(1,Math.max(0,(p[v*3+2]*246-48)/16));
    const bright=colors[v*4+1]===218?20:0;
    colors[v*4]=Math.min(255,163+Math.round(92*t)+bright);
    colors[v*4+1]=99+Math.round(126*t)+bright;
    colors[v*4+2]=42+Math.round(109*t*t)+bright;
  }
  bone=tuft;
  const bristleStart=p.length/3;
  if(atelier){
    // A shared tapered profile carries the raised strands all the way to
    // the point. Sample both sides in the same local cross-section frame.
    const profile=[[111,331,0],[99,344,22],[86,358,32],[72,374,34],
      [59,392,29],[48,409,19],[39,424,8],[33,434,0]];
    flowing(0xe7e4e6,profile,50,32);
    for(let side of [1,-1])for(let i=-3;i<=3;i++){
      const a=i*.39,offset=Math.sin(a)*.94;
      const strand=profile.map(([x,y,r])=>[x+.8*r*offset,y+.6*r*offset,
        r*.18,r*.12,50+side*r*.96*Math.cos(a)]);
      flowing(i%2?0xd8d6dc:0xfffdf8,strand,50,8);
    }
  }else{
  sweep(cream,[[111,331,0],[92,347,27],[76,367,36],[56,396,30],[33,434,0]],50,32);
  for(let i=-3;i<=3;i++){
    const x=i*7;
    sweep(i%2?0xd6ced0:0xfffaee,[[106+x,337+x*.56,0],[85+x,350+x*.6,7,7,69-Math.abs(i)*3],[66+x,374+x*.6,8,8,80-Math.abs(i)*3],[48+x*.7,405+x*.45,5,5,70-Math.abs(i)*3],[33,434,0]],50,12);
  }
  for(let i=-3;i<=3;i++){
    const x=i*7;
    flowing(0xb8acb3,[[94+x,342+x*.56,0,0,57],[72+x,360+x*.6,1.5,1.5,89-Math.abs(i)*3],[53+x*.8,393+x*.5,2,2,85-Math.abs(i)*3],[33,434,0,0,50]],50,8);
  }
  }
  // The dipped tip fades through warm grey to deep violet ink. Keep the
  // strand topology and original paint near the gold socket intact.
  const ink=[53,46,62];
  for(let v=bristleStart;v<p.length/3;v++){
    const along=(250-246*p[3*v+1]-365)/65;
    const t=Math.min(1,Math.max(0,along)),amount=t*t*(3-2*t);
    for(let k=0;k<3;k++){
      const j=4*v+k;
      colors[j]=Math.round(colors[j]*(1-amount)+ink[k]*amount);
    }
  }
  bone=wand;
  rod(280,125,289,115,9,light,58);rod(298,107,305,99,10,gold,58);
  line(gold,94,5,57,320,80,339,108,348,124,373,126,396);
  line(light,99,1.6,58,318,80,336,109,345,126,373);
  line(light,88,3,84,338,109,309,137,330,117,356);
  bone=arm;
  sweep(meshSleeve,[[204,107,0],[198,121,13],[191,165,10],[181,207,9],[172,240,7],[171,250,0]],44,16);
  line(gold,56,1.5,193,121,184,165,171,220);oval(red,175,230,51,9,5,7);
  for(let i=0;i<3;i++)line(i===1?red:light,54,1.2,168+i,226-i*5,185+i,231-i*5);
  oval(black,173,245,58,9,14,9,0);for(let i=0;i<4;i++)oval(silk,168+i*3,246+i,66,2,6,2,-2,10);
  bone=elbow;
  const sleeveStart=p.length/3;
  if(atelier){
    joints[elbow].push([[12,1],[30,9],[48,3],[64,-2],[80,-7],[105,3]]);
    // One swept sleeve. The elbow rounds the turn before the wrist tapers.
    flowing(meshSleeve,[[251,105,0,0,24],[251,115,11,18,49],[248,129,10,11,68],
      [245,138,9,10,77],[239,144,9,10,81],[231,145,9,10,80],
      [222,141,10,11,75],[204,128,8,9,67],[187,117,7,8,62],[177,112,0,0,62]],45,20);
  }else sweep(meshSleeve,[[250,104,0],[251,116,12,13,45],[244,145,10,11,50],[237,151,0]],45,16);
  const sleeveEnd=p.length/3;
  bone=hand;
  oval(cream,253,114,atelier?62:50,12,12,12);oval(gold,255,116,atelier?72:60,7,7,5);
  // Keep the former forearm part number for an embroidered upper-arm seam.
  if(atelier)line(gold,79,.9,240,122,248,127,258,126);
  else sweep(meshSleeve,[[254,145,0],[242,144,10,11,54],[220,137,10,11,59],[190,119,7,8,62],[178,114,0]],61,16);
  // Warmer translucent-looking fabric at the elbow, fading into the cuff.
  for(let v=sleeveStart;v<p.length/3;v++){
    const j=4*v;
    if(colors[j]!==meshSleeve>>16)continue;
    const warmth=Math.round(34*Math.max(0,Math.min(1,(p[3*v+2]*246-42)/28)));
    colors[j]+=warmth;colors[j+1]+=Math.round(warmth*.76);colors[j+2]+=Math.round(warmth*.7);
  }
  bone=elbow;
  for(let i=0;i<3;i++)oval(i===1?red:cream,187+i*6,117+i*3,atelier?66+i*3:62,4,10,9,-4);
  oval(cream,176,111,63,11,7,7,5);
  // Taper each gloved finger through a bent knuckle.
  for(let i=0;i<4;i++){
    const x=156+i*2,y=99+i*5;
    sweep(cream,[[178,109+2*i,0],[175,109+2*i,2.2],[166,102+4*i,1.9],[x+2,y,1.35],[x,y+1,0]],65+i*.6,8);
  }
  // Pairs of brush-shaped trails curl behind the hand, waist and ankle.
  // Vary the depth as the strokes loop back, instead of flat parallel tubes.
  for(const [id,x,y,s,width] of [[wind,76,100,1,.65],[middle,343,264,-1,.82],[lower,356,367,-1,1]]){
    bone=id;
    for(let i=0;i<2;i++){
      const r=width*(i?1:.42),h=y+i*6;
      if(atelier&&id!==wind){
        // A broad return stroke with a fine, staggered leading edge.
        const a=id===lower?301:304,b=id===lower?387:273;
        flowing(i?0x279d9c:0x64c6b9,[[a+40,b-26+i*4,0],[a+13,b-16+i*3,2*r],
          [a-20,b-14+i*4,3*r],[a-25,b-3+i*3,5*r],[a+12,b-5+i*4,6*r],
          [a+24,b+8+i*2,5*r],[a+8,b+15+i*2,5*r],[a-18,b+12+i*3,3*r],[a-31,b+18+i*4,0]],-57,12);
        continue;
      }
      flowing(i?teal:jade,[[x,h,0,0,-61],[x+32*s,h-4,1.4*r,2*r,-65],
        [x+83*s,h+1,3*r,5*r,-68],[x+103*s,h+10,4*r,6*r,-60],
        [x+86*s,h+22,5*r,5*r,-48],[x+39*s,h+16,3*r,4*r,-43],[x+15*s,h+22,0,0,-47]],0);
    }
  }
  // Raised brocade tabard, side ties and boot straps. Append trim so existing
  // numbered selections on the staff and costume stay stable.
  bone=panel;
  if(atelier){
    // A shallow silk fold, thickest at the waist. Keep the original part
    // order so the two piped edges and eight ornaments remain selectable.
    const first=p.length/3;
    flowing(black,[[218,172,0,0],[220,179,9,3],[226,193,11,3],[233,207,12,3],
      [240,225,12,3],[246,242,13,3],[249,253,13,2],[251,258,0,0]],57,20);
    for(let v=first;v<p.length/3;v++){
      const sheen=Math.round(17*Math.max(0,p[3*v+2]*246-57)/3);
      colors[4*v]+=sheen;colors[4*v+1]+=sheen;colors[4*v+2]+=sheen;
    }
  }else sweep(black,[[218,172,0],[221,185,10,3],[238,219,12,4],[249,252,13,4],[251,258,0]],57,20);
  for(const s of [-1,1]){
    bone=panel;
    if(atelier)flowing(cream,[[221+s*8,182,0],[226+s*10,193,.9],[233+s*11,207,1],
      [240+s*11,225,1],[246+s*12,242,1],[249+s*11,252,1],[251,257,0]],59,8);
    else line(cream,61,1,221+s*9,185,238+s*12,219,249+s*12,252,251,257);
    for(let i=0;i<4;i++){
      const x=229+5*i,y=200+14*i;
      if(atelier)flowing(i%2?gold:light,[[x-1,y+6,0],[x+s*3,y+3,.9],[x+s*7,y,.85],
        [x+s*7,y-5,.7],[x+s*3,y-4,1],[x+s*2,y-1,.7],[x+s*5,y,0]],60.5,8);
      else line(light,63,.85,x,y+5,x+s*6,y,x+s*5,y-4,x+s*2,y-2,x+s*4,y);
    }
    bone=body;
    const x=275+s*5;
    line(black,44,2,275,229,x+s*5,224,x+s*7,230,275,229,x,242);
    oval(gold,x,242,45,1.3,2,1,0,8);
  }
  line(black,20,2,245,253,259,255,277,251);
  line(gold,22,.65,245,254,259,256,277,252);
  bone=leg;
  line(black,38,2,209,261,224,253,239,252);
  for(const s of [-1,1])line(black,42,1.6,223,254,223+9*s,249,223+10*s,255,223,254,223+s*4,264);
  oval(light,223,254,44,2,2,1);
  bone=wand;
  for(let i=0;i<4;i++){
    const x=163-9*i,y=269+11*i;
    rod(x-10,y-8,x+10,y+8,1.7,i%2?gold:light,72);
  }
  bone=elbow;
  line(cream,70,2.4,175,111,174,104,169,100);
  for(let i=0;i<3;i++)line(red,69,1,168-i*2,105+3*i,165-i*2,108+3*i);
  // Extra strands stay separate so the original brush and costume part
  // numbers survive. Each lining follows its own ribbon, not the head.
  for(const s of [-1,1]){
    bone=head;
    const x=226+s*12;
    const glint=p.length/3;
    flowing(0xffcef4,[[x-3,72,0],[x,73,.75],[x+2.4,72,0]],40.4,8);
    const flick=p.length/3;
    flowing(black,[[x+s*5,65,0],[x+s*7,65,.8],[x+s*9,64,0]],40,8);
    // These late accents must close too: tuck the reflection behind the face
    // and keep the outer flick attached to the descending upper lash.
    if(expressive){
      for(let v=glint;v<flick;v++)blink.push(v,0,2/246,-20/246);
      for(let v=flick;v<p.length/3;v++)blink.push(v,0,-4.8/246,3/246);
    }
    flowing(hair,[[226+s*4,20,0],[226+s*6,38,6],[226+s*12,49,4],[226+s*21,55,2],[226+s*24,65,0]],34,14);
    flowing(shine,[[226+s*5,25,0],[226+s*7,39,.85],[226+s*14,50,.6],[226+s*20,54,0]],40,8);
    bone=s<0?left:right;
    const a=s<0?84:340,y=s<0?155:205,b=226+s*36;
    flowing(0x805465,[[b,52,0],[b+s*10,91,2.2],[a-s*29,y-35,2.6],[a-s*4,y-12,2],[a-s*2,y+7,1.4],[a-s*16,y+22,0]],-7,10);
    flowing(hair,[[b,55,0],[b+s*19,103,3],[a-s*25,y-34,3],[a+s*4,y-15,2.5],[a+s*7,y+8,2],[a-s*20,y+32,1.2],[a-s*49,y+33,0]],-18,10);
  }
  // Append rather than interleave: saved part numbers from Glance still apply.
  if(kingfisher)for(const s of [-1,1]){
    const x=226+s*36;
    bone=joint((s<0?'Left':'Right')+' kingfisher',head,x,37,0);
    const lag=s<0?0:6;
    joints[bone].push([[10+lag,0],[26+lag,-s*12],[42+lag,s*5],[61+lag,-s*3],[86+lag,s*9],[108+lag,0]]);
    // Three overlapping lacquer feathers turn about the gold rosette.
    for(let i=0;i<3;i++){
      const dx=s*(6+i*6),dy=-18+i*5;
      const plume=(color,z,r)=>flowing(color,[[x,37,0],[x+dx*.45,37+dy*.35,r*.68],
        [x+dx*.85,37+dy*.72,r],[x+dx,37+dy,0]],z,10);
      plume(gold,27+i*.8,3.2);plume(i===1?teal:0x194651,28+i*.8,2.55);
      plume(light,30.5+i*.8,.38);
    }
    oval(gold,x,37,32,4.5,4.5,2);enamel(x,37,34,3.2,3.2,2);
    bone=head;
    line(light,24,.48,x+s*12,48,x+s*15,57,x+s*14,63,x+s*11,68);
    oval(teal,x+s*14,63,25,1.4,2,1,0,10);
  }
  let parentWeights;
  if(atelier){
    // Fine comb lines on the bangs, double knot at the neckline and a
    // lacquer heel strap. Keep the existing connected part IDs intact.
    bone=head;
    for(let i=-2;i<=2;i++){
      const x=226+i*7;
      flowing(0x64586a,[[226+i*3,23,0],[x,33,.44],[x+i*2,43,.55],[x+i*3,55,0]],37-Math.abs(i)*2,8);
    }
    // Pick out the ferrule and individual ties at the cuff.
    bone=wand;
    line(light,80,1.3,96,326,110,314,125,326,118,338);
    line(gold,79,2.1,92,328,110,311,130,328,119,344);
    bone=arm;
    for(let j=0;j<3;j++)line(red,70,.85,167+j*4,239,165+j*4,244,165+j*4,247);
    bone=chest;
    for(const s of [-1,1]){
      line(light,38,.8,224,110,224+s*6,114,224,118,224+s*4,122);
      line(gold,36,.65,222,163,222+s*9,157,222+s*13,146);
    }
    bone=body;
    band(black,244,415,2,2,12,1.8);
    band(gold,244,414,2,1.5,13,.75);
    oval(gold,237,416,12,2,2,1,0,10);
    // Append after the original boot. Preserve the rest prefix, face order
    // and part numbers; renew the chains' bindings, not their positions.
    if(filigree)for(const s of [-1,1]){
      const b=226+s*36,stud=b+s*11;
      bone=head;
      // Paired openwork leaves and a midnight enamel cabochon on each bun.
      for(const side of [-1,1]){
        const u=s*side;
        flowing(gold,[[b,47,0],[b+u*7,44,.9],[b+u*12,36,.9],[b+u*10,26,.7],[b+u*4,19,.6],[b,17,0]],26,8);
        flowing(light,[[b,27,0],[b+u*5,31,.65],[b+u*8,37,.8],[b+u*6,42,.7],[b+u*3,41,.45],[b+u*4,38,0]],27,8);
      }
      oval(gold,b,37,28,4,5,1.6,0,12);
      oval(0x342137,b,37,29,3,4,1.7,0,12);
      oval(cream,b-1,35,30.6,.85,1.2,.55,0,8);
      oval(gold,stud,39,18,2.2,2.6,2,0,10);
      bone=tassels[s>0?1:0];
      // A fine third drop, pivoted between the two existing chains.
      flowing(light,[[stud,39,0],[stud+s*2,47,.6],[stud+s*3,61,.42],[stud+s*4,76,.48],[stud+s*4,80,0]],18,8);
      oval(gold,stud+s*4,78,18,1.6,2,1.6,0,8);
      sweep(gold,[[stud+s*4,78,0],[stud+s*4,81,1.4],[stud+s*4,88,1],[stud+s*4,96,0]],18,10);
    }
    // Front-plane fit. Scale the temples and cant the eye line two image
    // units over 22. Transform rest pivots and morph vectors consistently.
    const headGroup=new Set([head,leftDrop,rightDrop,...gaze,...brows,curl,...tassels]);
    function tilt(a,i,vector=false){
      const x=a[i]-(vector?0:X(226)),y=a[i+1]-(vector?0:Y(69));
      a[i]=(vector?0:X(227))+x*11/12+y/12;
      a[i+1]=(vector?0:Y(69))+y-x/12;
    }
    for(const id of headGroup)tilt(joints[id],2);
    for(const track of [smile,blink])for(let i=1;i<track.length;i+=4)tilt(track,i,true);
    parentWeights=Array(p.length/3).fill(0);
    let v=0;
    for(const [end,id] of runs)for(;v<end;v++){
      const i=3*v,x=p[i]*246+197,y=250-p[i+1]*246;
      if(id===leftDrop||id===rightDrop){
        // Shorten around the stud before fitting the head, keeping the
        // hanging tip above the shoulder throughout the original clip.
        p[i+1]=Y(75+(y-75)*.63);
        const ear=id===leftDrop?196:256;
        p[i]=X(ear+(x-ear)*.8);
        const t=Math.min(1,Math.max(0,(y-78)/12));
        parentWeights[v]=Math.round(255*(1-t*t*(3-2*t)));
      }
      if(headGroup.has(id))tilt(p,i);
      if(id===left||id===right){
        // Follow the fitted pin at the root without shifting the full tail.
        const t=Math.min(1,Math.max(0,(y-43)/72));
        p[i]+=((id===left?6:1)*(1-t)+(id===left?-3:2)*t)/246;
        p[i+1]+=(id===left?3:-3)*(1-t)/246;
        // Bend all five overlapping strands together below the shoulder.
        // Height, not vertex order, aligns each fine lining with the lock.
        const side=id===left?0:1,u=Math.min(1,Math.max(0,(y-112)/(side?105:66)));
        if(u){
          const w=u*u*(3-2*u)/246;
          tips[side].push(v,(side?11:-12)*w,8*w*u,6*w);
        }
      }
      if(v>=coatStart&&v<coatEnd){
        // Lift the front folds at the hips beneath the longer brocade tab.
        const t=Math.max(0,(y-181)/70);
        p[i+1]+=t*(38-22*Math.min(1,Math.abs(x-238)/68))/246;
      }
      if(id===panel){
        // The raised trim and cloth follow the same rest-space wave.
        // Bind by height: embroidery and cloth have different sampling densities.
        const t=Math.min(1,Math.max(0,(y-185)/60));
        parentWeights[v]=Math.round(255*(1-t*t*(3-2*t)));
        const h=Math.min(1,Math.max(0,(y-182)/75));
        p[i+2]+=(11+4*h+2*h*Math.sin(h*8))/246;
      }
      if(id===leg&&y>238){
        const t=Math.min(1,(y-238)/60);
        p[i]-=t*6/246;p[i+2]+=t*13/246;
      }
      if(id===stand){p[i+1]+=.067*p[i+2];colors[4*v]*=.84;colors[4*v+1]*=.84;colors[4*v+2]*=.93}
    }
    for(const id of [left,right])tilt(joints[id],2);
  }
  const result=singleLevel(new Float32Array(p),new Float32Array(p.length/3),new Uint32Array(faces));
  const hinges=joints.map(()=>[2,0]);
  if(kingfisher)for(const id of [21,22])hinges[id]=[2,32/246];
  for(const id of tassels)hinges[id]=[2,18/246];
  for(const id of gaze)hinges[id]=[1,29/246];
  for(const id of brows)hinges[id]=[2,34/246];
  // Keep the twin tails close to the hair ornaments as the ends swing.
  hinges[left]=[2,-10/246,.3];hinges[right]=[2,-10/246,.3];
  hinges[middle]=[0,-57/246];hinges[lower]=[2,-57/246];
  hinges[panel]=[2,(atelier?68:57)/246];hinges[tuft]=[2,50/246];hinges[head]=[1,8/246];hinges[leg]=[0,10/246];hinges[hand]=[0,45/246];
  if(expressive)result.levels[0].layers=[{name:'Smile',amount:0,delta:smile,pulse:[65,1]},
    {name:'Blink',amount:0,delta:blink,pulse:[45,1,39,51,[[55,0],[59,.85],[64,0]]]}];
  if(atelier){
    for(const [side,delta] of tips.entries()){
      const frame=48+6*side;
      result.levels[0].layers.push({name:side?'Right flutter':'Left flutter',amount:0,delta,pulse:[frame,1,frame-24,frame+24]});
    }
    hinges[elbow]=[2,81/246,'mask'];
    hinges[knee]=[0,3/246,'mask'];
    // One weight per ring, including the two single-vertex poles.
    function blendRings(start,end,sides,from,to){
      parentWeights[start]=255;
      for(let v=start+1,ring=1;v<end-1&&ring<to;v+=sides,ring++){
        const t=Math.max(0,(ring-from)/(to-from));
        parentWeights.fill(Math.round(255*(1-t*t*(3-2*t))),v,v+sides);
      }
    }
    blendRings(sleeveStart,sleeveEnd,20,12,24);
    blendRings(thighStart,calfEnd,24,22,34);
    hinges[panel][2]='mask';
    for(const id of [leftDrop,rightDrop])hinges[id]=[2,24/246,'mask'];
  }
  result.paint.set(colors);Object.assign(result.levels[0],{name:atelier?'Ink Dancer · Atelier':kingfisher?'Ink Dancer · Kingfisher':expressive?'Ink Dancer · Glance':'Ink Dancer',rig:{joints,runs,hinges}});
  if(parentWeights){
    const rig=result.levels[0].rig;
    rig.parentWeights=parentWeights;
    // Fix the socket and ease the tuft away from the staff along its axis.
    // The support shoe and straps follow Plinth. Ease into Balance along
    // the shin, below the sampled knee clearance region.
    blendAlong(result,rig,body,[[0,Y(397),0],[0,Y(337),0]]);
    blendAlong(result,rig,tuft,[[X(101),Y(344),0],[X(62),Y(395.5),0]]);
  }
  return result;
}
