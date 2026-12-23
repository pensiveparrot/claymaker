'use strict';
// Ink figurine: a brush-wielding dancer on one planted foot, built entirely
// from model.js calls. Landmarks are read off the reference photo in its own
// 400 x 500 pixel frame. That camera looks down by 12 degrees, so P() turns a
// photo pixel and a depth into an upright world position.
const FIGURE_TILT=12*Math.PI/180;
function inkFigurine({detail=1}={}){
  const px=1/246,S=v=>v*px,cosT=Math.cos(FIGURE_TILT),tanT=Math.tan(FIGURE_TILT);
  const P=(x,y,z=0)=>[(x-197)*px,(250-y)*px/cosT+z*px*tanT,z*px];
  const kit=assembly(),cell=S(1.55/detail);
  const row=(q,...sizes)=>[...q,...sizes.map(S)];
  const tone={
    skin:[255,226,211],blush:[250,176,164],hair:[47,43,50],hairLight:[80,73,84],
    black:[44,42,50],deep:[27,25,32],tights:[88,67,64],tightsLight:[142,107,98],sleeve:[84,63,62],
    gold:[228,178,98],pale:[251,224,168],cream:[244,226,200],red:[188,26,40],crimson:[120,14,30],
    white:[246,243,240],silver:[206,204,212],ink:[58,54,68],teal:[52,190,190],violet:[108,91,160]
  };
  const blend=(a,b,t)=>mix3(a,b,clamp01(t));

  // ---- Joints ----
  const stand=kit.joint('Stand',-1,P(229,452,0));
  const body=kit.joint('Body',stand,P(247,412,-3));
  const hips=kit.joint('Hips',body,P(236,206,0));
  const chest=kit.joint('Chest',hips,P(221,172,1));
  const neck=kit.joint('Neck',chest,P(229,106,-1));

  // ---- Head frame ----
  // Local pixels: x to the viewer's right, y up from the eye line, z forward.
  const turn=(a,b,c)=>{ // roll, yaw, pitch in degrees
    const [r,y,p]=[a,b,c].map(d=>d*Math.PI/180),[cr,sr,cy,sy,cp,sp]=[Math.cos(r),Math.sin(r),Math.cos(y),Math.sin(y),Math.cos(p),Math.sin(p)];
    const rx=v=>[v[0],cp*v[1]+sp*v[2],-sp*v[1]+cp*v[2]],ry=v=>[cy*v[0]+sy*v[2],v[1],-sy*v[0]+cy*v[2]],rz=v=>[cr*v[0]+sr*v[1],-sr*v[0]+cr*v[1],v[2]];
    return v=>rz(ry(rx(v)));
  };
  const pose=turn(6.5,-3,3),eyeLine=P(228.6,67,1.5);
  const H=(x,y,z)=>add3(eyeLine,pose([x,y,z]),px);
  const Hdir=v=>unit3(pose(v));
  const head=kit.joint('Head',neck,H(0,-20,-4));

  // ---- Face ----
  // Each height stores half width, front depth, back depth and widest depth.
  const profile=[
    [-26.2,0,17.4,17.4,17.4],[-25.8,3.0,19.7,14.5,17.2],[-24.6,6.1,21.2,9,15.2],[-22.4,10.2,21.9,2,11.3],[-19.2,14.8,22.2,-5,7.6],
    [-15.0,19.2,22.7,-11,4.6],[-10.4,22.2,23.2,-16,2.6],[-5,24.0,23.6,-20,1.4],[1,24.6,23.6,-23,.6],[7,24.9,24,-25,0],
    [14,24.4,24.2,-26,-.6],[21,22.9,22.4,-26,-1.4],[29,19.6,17.6,-24,-2.4],[37,13.6,9.2,-18,-3.2],[42.6,6.2,0,-11,-4],[44.4,0,-4.4,-4.4,-4.4]
  ];
  const slices=spline(profile.map(r=>[r[0],...r.slice(1)]),96).sort((a,b)=>a[0]-b[0]);
  function slice(y){
    let i=1;while(i<slices.length-1&&slices[i][0]<y)i++;
    const a=slices[i-1],b=slices[i],t=clamp01((y-a[0])/Math.max(1e-6,b[0]-a[0]));
    return a.map((v,k)=>mix(v,b[k],t));
  }
  const bump=(x,y,cx,cy,rx,ry)=>Math.exp(-(((x-cx)/rx)**2+((y-cy)/ry)**2));
  // Small forms sit on top of the smooth head: nose, lips, sockets, chin.
  const forms=(x,y)=>{
    const s=Math.abs(x);
    return 1.45*bump(x,y,0,-10.2,2.0,2.0)+.75*bump(x,y,0,-5,1.9,5.4)-.9*bump(s,y,11.8,1,7.5,5.6)
      +.42*bump(x,y,0,-17.2,3.1,1.0)-.42*bump(x,y,0,-18.7,3.6,.62)+.5*bump(x,y,0,-20.2,2.5,1.0)+.55*bump(x,y,0,-24.2,3.4,1.9)
      +.55*bump(s,y,15.5,-8.5,6,5.5);
  };
  function faceZ(x,y){
    const [,w,f,,m]=slice(y),u=Math.min(.999,Math.abs(x)/Math.max(.01,w));
    return m+(f-m)*(1-u**2.25)**(1/2.05)+forms(x,y);
  }
  const faceRings=slices.map(([y,w,f,b,m])=>{
    if(w<.02)return [H(0,y,(f+b)/2)];
    return Array.from({length:112},(_,k)=>{
      // More columns in front, where the features are.
      const a=2*Math.PI*k/112,q=a-.34*Math.sin(a),s=Math.sin(q),c=Math.cos(q);
      const x=-w*Math.sign(s)*Math.abs(s)**(2/2.25),z=c>0?m+(f-m)*c**(2/2.05):m+(m-b)*-1*Math.abs(c)**(2/2.2);
      return H(x,y,c>0?z+forms(x,y)*Math.min(1,c*3):z);
    });
  });
  const face=stitch(faceRings);
  const unpose=(()=>{const e=[[1,0,0],[0,1,0],[0,0,1]].map(v=>pose(v));return q=>{const d=sub3(q,eyeLine);return e.map(v=>dot3(v,d)/px)}})();
  const facePart=kit.add(face,{name:'Face',finish:'Skin',bind:head,color:q=>{
    const [x,y,z]=unpose(q),s=Math.abs(x);
    if(z<4)return tone.skin;
    let c=blend(tone.skin,tone.blush,.52*bump(s,y,15.4,-8.2,5.8,3.4));
    c=blend(c,[240,150,142],.34*bump(x,y,0,-20,2.6,.9)+.16*bump(x,y,0,-11,1.2,1.0));
    return blend(c,[236,176,160],.45*bump(s,y,12,6.4,7,1.5));
  }});

  // ---- Eyes ----
  // Printed layers that follow the face, like the figurine: white, iris,
  // lashes. A folded lid hides under the lash line until a blink unrolls it.
  const eyeX=12.1;
  const onFace=(x,y,lift)=>H(x,y,faceZ(x,y)+lift);
  // Move printed points across the face, staying on its surface.
  const slide=(name,part,lift,target)=>kit.morph(name,part,(i,q)=>{const [x,y]=unpose(q),t=target(i,x,y);return t&&sub3(onFace(t[0],t[1],t[2]??lift),q)});
  const patch=(at,nu,nv,lift)=>{
    const p=[],faces=[],uv=[];
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
      const [x,y]=at(i/nu,j/nv);p.push(...onFace(x,y,lift));uv.push(i/nu,j/nv);
    }
    for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){
      const a=j*(nu+1)+i,b=a+1,c=b+nu+1,d=a+nu+1;faces.push(a,b,c,a,c,d);
    }
    return {p:Float32Array.from(p),faces:Uint32Array.from(faces),uv:Float32Array.from(uv)};
  };
  // Lash line and lower lid as heights over a normalized eye width t (-1..1,
  // positive toward the temple).
  const upper=t=>5.5*(1-Math.abs(t)**2.5)**.62*(1-.03*t)+(t>0?1.2*t*t:-.5*t*t);
  const lower=t=>-4.9*(1-Math.abs(t)**2.6)**.72+(t>0?1.2*t*t:-.5*t*t);
  const eyeHalf=6.5;
  for(const s of [-1,1]){
    const X=t=>s*(eyeX+eyeHalf*t),name=s<0?'Right eye':'Left eye'; // her right is the viewer's left
    const across=u=>[s*-Math.cos(Math.PI*u)];
    kit.add(patch((u,v)=>{const [t]=across(u);return [X(t),mix(lower(t),upper(t),v)]},44,26,.22),{name:name+' white',finish:'Glow',bind:head,color:(q,i,[u,v])=>{
      const [t]=across(u);
      return blend([255,251,250],[196,176,204],.95*ease(.55,1,v)+.35*ease(.6,1,Math.abs(t)));
    }});
    // Iris clipped to the opening, so it never spills over a lid.
    const cx=-.05,rx=4.75,ry=5.55,cy=.35;
    const iris=shift=>(u,v)=>{
      const a=2*Math.PI*u*s,r=v,t0=cx+shift/eyeHalf;
      let t=t0+rx/eyeHalf*r*Math.cos(a),y=cy+ry*r*Math.sin(a);
      t=Math.max(-.93,Math.min(.93,t));
      return [X(t),Math.max(lower(t)+.15,Math.min(upper(t)-.1,y))];
    };
    const disc=(()=>{
      const p=[],faces=[],info=[],spots=[],nu=80,nv=30,at=iris(0);
      const put=(u,v)=>{const [x,y]=at(u,v),a=2*Math.PI*u*s;p.push(...H(x,y,faceZ(x,y)+.42));info.push([v*Math.cos(a)*s,v*Math.sin(a),v]);spots.push([u,v])};
      put(0,0);for(let j=1;j<=nv;j++)for(let i=0;i<nu;i++)put(i/nu,j/nv);
      for(let i=0;i<nu;i++)faces.push(0,1+i,1+(i+1)%nu);
      for(let j=1;j<nv;j++)for(let i=0;i<nu;i++){const a=1+(j-1)*nu+i,b=1+(j-1)*nu+(i+1)%nu;faces.push(a,a+nu,b+nu,a,b+nu,b)}
      return {p:Float32Array.from(p),faces:Uint32Array.from(faces),info,spots};
    })();
    const irisPart=kit.add(disc,{name:name+' iris',finish:'Glow',bind:head,color:(q,i)=>{
      const [x,y,r]=disc.info[i];
      // Dark crown, violet middle, bright lower crescent.
      let c=blend([58,30,96],[128,84,190],ease(.55,-.35,y));
      c=blend(c,[206,170,244],.95*ease(-.2,-.85,y)*ease(.25,.75,r));
      c=blend(c,[238,176,226],.55*bump(x,y,0,-.62,.42,.22));
      c=blend(c,[38,18,66],.92*(1-ease(.26,.36,Math.hypot(x/.92,(y-.04)/1.12))));
      c=blend(c,[46,22,78],.95*ease(.86,.95,r));
      for(const t of [-.62,-.25,.2,.58])c=blend(c,[186,150,236],.30*bump(x,y,t,-.34,.06,.24));
      const lit=(cx,cy,rx,ry,k)=>k*(1-ease(.82,1.05,Math.hypot((x-cx)/rx,(y-cy)/ry)));
      c=blend(c,[255,255,255],Math.max(lit(-.34,.46,.25,.27,1),lit(.40,-.44,.14,.16,.95),lit(.18,.62,.09,.10,.8)));
      return c;
    }});
    // Glance aside: recompute the clipped iris, then slide every point there.
    const aside=iris(s*-1.5);slide('Glance',irisPart,.42,i=>aside(...disc.spots[i]));
    // Closed line, a gentle downward arc just above the lower lid.
    const shut=t=>-2.5-1.5*(1-Math.min(1,t*t))+(t>0?.9*t*t:0);
    const lidPart=kit.add(patch((u,v)=>{const [t]=across(u);return [X(t),upper(t)+.15+.03*(1-v)]},40,14,.72),{name:name+' lid',finish:'Skin',bind:head,color:(q,i,[u,v])=>blend(tone.skin,[240,186,170],.55*ease(.25,1,v))});
    slide('Blink',lidPart,.72,i=>{const v=1-Math.floor(i/41)/14,[t]=across(i%41/40),y=mix(upper(t)+.5,shut(t)-.1,v);return [X(t),y,.95]});
    // Upper lashes: a tapered stroke with a flick, then thin lower lashes.
    const crest=(u,v)=>{
      const [t0]=across(u),t=mix(-1,1.17,(t0+1)/2),hold=.9;
      const y=t<hold?upper(t):upper(hold)-(t-hold)*3.2,taper=(1-ease(.72,1.17,t)*.97)*(1-ease(-.7,-1,t)*.92);
      return [X(t),y-.55+mix(.9,2.05,ease(-1,.5,t))*taper*(v-.10)];
    };
    const lashPart=kit.add(patch(crest,40,6,.95),{name:name+' lashes',finish:'Glow',bind:head,color:(q,i,[u,v])=>blend([34,22,34],[92,50,62],.55*ease(.35,0,v))});
    slide('Blink',lashPart,.95,(i,x,y)=>{const u=i%41/40,v=Math.floor(i/41)/6,[t0]=across(u),t=mix(-1,1.17,(t0+1)/2),taper=(1-ease(.72,1.17,t)*.97)*(1-ease(-.7,-1,t)*.92);return [x,shut(Math.min(1,t))-(t>1?(t-1)*3:0)+1.5*taper*(v-.5),1.15]});
    kit.add(patch((u,v)=>{const [t0]=across(u),t=mix(-.35,.95,(t0+1)/2);return [X(t),lower(t)-.25+(v-.5)*.62*(1-Math.abs(t0)**4)]},24,2,.6),{name:name+' lower lash',finish:'Glow',bind:head,color:[122,72,78]});
    // Crease above the eye and a short, soft brow.
    const creasePart=kit.add(patch((u,v)=>{const [t0]=across(u),t=t0*.86;return [X(t),upper(t)+1.95-.25*t+(v-.5)*.5*(1-t0*t0)]},24,2,.5),{name:name+' crease',finish:'Glow',bind:head,color:[196,122,112]});
    slide('Blink',creasePart,.5,(i,x,y)=>[x,y-1.5]);
    const browPart=kit.add(patch((u,v)=>{const [t0]=across(u);return [s*(10.4+3.5*t0),10.6+.35*t0-.9*t0*t0+(v-.5)*2.7*Math.sqrt(Math.max(.0004,1-t0*t0))*(1-.36*t0)]},22,8,1.1),{name:(s<0?'Right':'Left')+' brow',finish:'Glow',bind:head,color:(q,i,[u,v])=>blend([134,78,74],[84,52,58],v)});
    slide('Brows up',browPart,1.1,(i,x,y)=>[x,y+1.5+.06*Math.abs(x)]);
  }
  // Mouth: one tapered line with a warm lower lip painted on the face.
  const mouthPart=kit.add(patch((u,v)=>{const t=2*u-1;return [3.0*t+.1,-18.6+.62*t*t+(v-.5)*.62*(1-t**4)]},24,2,.5),{name:'Mouth',finish:'Glow',bind:head,color:(q,i,[u])=>blend([176,72,78],[140,58,70],Math.abs(2*u-1))});

  slide('Smile',mouthPart,.5,(i,x,y)=>{const t=(x-.1)/3;return [x*1.22,y+1.5*t*t-.35]});
  kit.morph('Smile',facePart,(i,q)=>{
    const [x,y,z]=unpose(q);if(z<6)return null;
    const w=bump(Math.abs(x),y,12.5,-10.5,5.2,4.2);if(w<.02)return null;
    return pose([Math.sign(x)*.35*w*px,.95*w*px,.55*w*px]);
  });

  // ---- Ears ----
  for(const s of [-1,1]){
    const at=(x,y,z)=>H(s*x,y,z),t=[Hdir([s*.35,0,-1]),Hdir([0,1,.12]),Hdir([s,0,.35])];
    kit.add(skin([
      {shape:'ellipsoid',at:at(25.6,-3.4,-1.5),size:[S(4.6),S(7.6),S(2.2)],turn:t},
      {shape:'ellipsoid',at:at(24.6,-9.4,-.2),size:[S(2.6),S(3),S(1.7)],turn:t,blend:S(2)},
      {shape:'ellipsoid',at:at(28.2,-2.8,-.6),size:[S(3),S(5.4),S(1.7)],turn:t,op:'cut',blend:S(1)}
    ],{cell:S(.7)}),{name:(s<0?'Right':'Left')+' ear',finish:'Skin',bind:head,color:q=>blend(tone.skin,[246,176,160],.45*bump(...unpose(q).slice(0,2),s*26,-3,2.4,5))});
  }
  // ---- Hair ----
  // Locks lie on the skull: `out` points from the middle of the head.
  const skull=[0,14,-3],away=q=>unit3(sub3(q,H(...skull)));
  const comb=(q,k=1)=>{ // darker roots, cooler crown, fine strand variation
    const [x,y]=unpose(q),n=.5+.5*Math.sin(x*.55+y*.08);
    return blend(blend(tone.deep,tone.hair,.55+.45*n),tone.hairLight,.22*k*ease(16,44,y));
  };
  const strand=(name,points,{joint=head,sides=14,steps=26,edge=.45,ridge=.16,strands=3,out=away}={})=>
    kit.add(lock(points.map(([x,y,z,w,h])=>row(H(x,y,z),w,h)),{sides:Math.round(sides*detail),steps:Math.round(steps*detail),out,edge,ridge,strands}),{name,finish:'Hair',bind:joint,color:q=>comb(q)});
  // Skull cap: hugs the head, opens over the face, tightens at the nape.
  const cap=[
    {shape:'ellipsoid',at:H(0,17,-3.5),size:[S(28.2),S(31.5),S(29.2)],turn:[Hdir([1,0,0]),Hdir([0,1,0]),Hdir([0,0,1])]},
    {shape:'ellipsoid',at:H(0,-6,-10),size:[S(23.5),S(18),S(18.5)],turn:[Hdir([1,0,0]),Hdir([0,1,0]),Hdir([0,0,1])],blend:S(9)},
    {shape:'ellipsoid',at:H(0,2,34),size:[S(24.5),S(31),S(33)],turn:[Hdir([1,0,0]),Hdir([0,1,0]),Hdir([0,0,1])],op:'cut',blend:S(2.4)}
  ];
  kit.add(skin(cap,{cell:S(1.35/detail)}),{name:'Hair cap',finish:'Hair',bind:head,color:q=>{
    // Combed lines run from the parting toward each bun.
    const [x,y,z]=unpose(q),s=Math.sign(x)||1,a=Math.atan2(y-34,Math.hypot(x-s*40,z+6)),g=Math.max(0,Math.sin(a*30))**6;
    return blend(comb(q),tone.deep,.75*g+.6*bump(x,0,0,0,.8,1)*ease(6,-6,z));
  }});
  // Fringe, back row first. Tips stop at the brow and frame both eyes.
  const fringe=[
    ['Fringe L3',[[-3,45.5,8,.5,.8],[-14,39,15,5.6,2.6],[-22.5,27,15,6.4,2.8],[-27.4,13,11.4,5.4,2.4],[-29,1,8.6,2.6,1.4],[-28.6,-6,8,.0,.0]]],
    ['Fringe R3',[[5,45.5,8,.5,.8],[15,38.5,15,5.4,2.6],[23,27,14.4,6.0,2.7],[27.2,14,9.8,4.8,2.2],[28.2,4,7,2.2,1.3],[27.6,-3,6.4,.0,.0]]],
    ['Fringe L2',[[-2,46,8,.5,.8],[-9.6,40.6,17.6,5.2,2.6],[-17,30,20.6,6.4,2.9],[-22.6,18,18.2,5.6,2.6],[-25.4,8,15,3.0,1.6],[-26,1,13.2,.0,.0]]],
    ['Fringe R2',[[3.4,46,8,.5,.8],[11,40.4,17.4,5.2,2.6],[18.6,30,20.2,6.2,2.9],[23.6,18.4,17.2,5.2,2.5],[26,9,13.6,2.7,1.5],[26.2,2.4,12,.0,.0]]],
    ['Fringe L1',[[-1,46.6,8,.5,.8],[-5,41.4,20,4.6,2.5],[-10.4,32,25,5.4,2.8],[-15.8,22,25,5.2,2.6],[-20,13.4,21.6,3.3,1.8],[-22.2,6.6,18.8,.0,.0]]],
    ['Fringe R1',[[2.6,46.6,8,.5,.8],[7.6,41.2,20,4.6,2.5],[13.2,32,24.8,5.4,2.8],[18.4,22.4,24.2,5.0,2.6],[22.2,14,20.4,3.1,1.8],[24,7.4,17.4,.0,.0]]],
    ['Fringe centre L',[[-.4,46.8,8,.5,.8],[-1.2,41.6,21.6,3.1,2.4],[-2.6,30,28,3.9,2.8],[-3.4,18,29.6,3.9,2.4],[-3.5,10.6,28.8,3.0,1.6],[-3.3,7.6,28.2,.0,.0]]],
    ['Fringe centre R',[[2.4,46.8,8,.5,.8],[3.8,41.4,21.6,3.1,2.4],[6.2,30,27.6,3.9,2.8],[7.4,18,28.8,3.7,2.4],[7.4,11,27.8,2.7,1.6],[7.1,8.4,27.2,.0,.0]]],
    ['Fringe centre',[[1,47,8,.8,.8],[1.3,42,22.4,3.6,2.6],[1.8,30,29,4.6,3.1],[2.0,17.4,30.6,4.6,2.6],[2.0,9.2,29.6,3.5,1.7],[2.0,6.2,29,.0,.0]]]
  ];
  for(const [name,points] of fringe)strand(name,points,{ridge:.13});
  // Long side lock, tied with a white cord and finished with a tuft.
  const side=kit.joint('Side lock',head,H(-28,14,11));
  strand('Side lock back',[[-14,40,4,1.0,1.0],[-25,29,5,5.6,3.4],[-30,14,6,6.8,4.0],[-31.4,-2,8,6.2,3.8],[-31,-13,10,3.8,2.8],[-30.4,-18.6,11.4,2.0,1.9]],{joint:side,edge:.2});
  strand('Side lock',[[-13,40,9,1.0,1.0],[-23.4,29,13,4.8,2.8],[-27.6,14,15,6.2,3.4],[-28.8,-1,15,6.0,3.4],[-29.4,-12.6,13.6,4.0,2.8],[-30,-18.6,12.4,2.0,1.9]],{joint:side,edge:.2});
  strand('Side tuft',[[-30,-18.4,12,1.7,1.7],[-29.8,-23.4,12.4,3.2,2.7],[-29.2,-30,12.6,2.7,2.3],[-28.4,-37,12.4,.0,.0]],{joint:side,edge:.2});
  kit.add(tube([[-30.1,-17.2,12],[-30,-20,12.2]].map(q=>row(H(...q),2.6)),{sides:18}),{name:'Side cord',finish:'Matte',color:tone.white,bind:side});
  strand('Ear lock',[[24,22,5,1.4,1.2],[28.4,9,4.4,2.2,1.6],[29.6,-6,4.4,2.0,1.5],[28.6,-18,5.6,1.2,1.0],[26.8,-26,6.6,.0,.0]],{edge:.3});
  // The stray curl on the crown.
  const curl=kit.joint('Crown curl',head,H(2,46,2));
  strand('Crown curl',[[1.4,44,1,1.5,1.5],[-1,52,3,1.9,1.5],[-.4,59,5,1.7,1.3],[5,63.4,6,1.3,1.0],[10.4,61.4,6,.7,.6],[12.6,57,6,.0,.0]],{joint:curl,edge:.2,sides:10,out:()=>Hdir([0,0,1])});

  // ---- Buns, lacquer drums and gold ----
  const goldOf=(q,o,k=1)=>blend(tone.gold,tone.pale,k*ease(-.4,.9,dot3(unit3(sub3(q,o)),[-.3,.9,.3])));
  const bead=(name,at,r,color,finish,bind,stretch=1)=>kit.add(lathe(Array.from({length:11},(_,i)=>{const a=Math.PI*i/10;return [i%10?r*px*Math.sin(a):0,-r*px*stretch*Math.cos(a)]}),at,[0,1,0],18),{name,finish,bind,color});
  const tailRoots=[];
  for(const s of [-1,1]){
    const label=s<0?'Right':'Left',B=(x,y,z)=>H(s*x,y,z),axis=Hdir([s*.95,.26,-.1]),bunAt=B(43,33,-5);
    const bu=unit3(cross3(axis,Hdir([0,0,1]))),bw=unit3(cross3(axis,bu));
    tailRoots.push(B(40,24,-13));
    // Wound hair: a spiral groove painted into a ball.
    kit.add(skin([{shape:'ellipsoid',at:bunAt,size:[S(10.6),S(10.6),S(10.6)]},{shape:'cone',from:B(24,27,-4),to:bunAt,r1:S(9),r2:S(7),blend:S(5)}],{cell:S(1.15/detail)}),{name:label+' bun',finish:'Hair',bind:head,color:q=>{
      const d=sub3(q,bunAt),a=Math.atan2(dot3(d,bw),dot3(d,bu)),r=dot3(unit3(d),axis);
      return blend(comb(q,.4),tone.deep,.85*Math.max(0,Math.sin(2*a+r*8))**4);
    }});
    // Lacquer drum between bun and head, gold rims and four gold clasps.
    const drum=add3(bunAt,axis,-S(9.4)),turned=(r,h,w,d,color,finish,name)=>kit.add(lathe([[r-w,h-d],[r,h-d],[r+w*.4,h-d*.4],[r+w*.4,h+d*.4],[r,h+d],[r-w,h+d]].map(([a,b])=>[a*px,b*px]),drum,axis,56),{name,finish,bind:head,color});
    turned(13.4,0,3.6,3.9,tone.black,'Lacquer',label+' drum');
    turned(14.2,4.2,2.4,.9,q=>goldOf(q,drum),'Metal',label+' rim outer');
    turned(14.2,-4.0,2.4,.8,q=>goldOf(q,drum),'Metal',label+' rim inner');
    for(let i=0;i<4;i++){
      const a=(i+.42)*Math.PI/2,r=unit3(add3(bu.map(v=>v*Math.cos(a)),bw,Math.sin(a))),side=cross3(axis,r);
      kit.add(plate([[-2.1,-3.1],[2.1,-3.1],[2.1,3.1],[-2.1,3.1]].map(q=>q.map(S)),S(2.6),{bevel:S(.5),at:add3(drum,r,S(15)),right:side,up:axis}),{name:label+' clasp',finish:'Metal',bind:head,color:q=>goldOf(q,drum)});
    }
    // Openwork medallion facing the viewer: two rings and a coin lattice.
    const face=Hdir([s*.42,.06,.9]),mr=unit3(cross3(Hdir([0,1,0]),face)),mu=cross3(face,mr),disc=add3(bunAt,face,S(11.2));
    const M=(x,y,z=0)=>[0,1,2].map(k=>disc[k]+px*(mr[k]*x+mu[k]*y+face[k]*z));
    const loop=(r,w,z,name)=>{
      const n=36,p=[],faces=[];
      for(let i=0;i<n;i++)for(let j=0;j<8;j++){const a=2*Math.PI*i/n,b=2*Math.PI*j/8,q=r+w*Math.cos(b);p.push(...M(q*Math.cos(a),q*Math.sin(a),z+w*Math.sin(b)))}
      for(let i=0;i<n;i++)for(let j=0;j<8;j++){const a=i*8+j,b=i*8+(j+1)%8,c=(i+1)%n*8+j,d=(i+1)%n*8+(j+1)%8;faces.push(a,c,d,a,d,b)}
      kit.add({p:Float32Array.from(p),faces:Uint32Array.from(faces)},{name,finish:'Metal',bind:head,color:q=>goldOf(q,disc)});
    };
    loop(6.8,.72,0,label+' medallion');loop(2.5,.5,.3,label+' medallion eye');
    const wire=(name,pts,r,bind=head)=>kit.add(tube(pts.map((q,i)=>row(M(...q),i%(pts.length-1)?r:r*.6)),{sides:8,steps:pts.length>2?14:0}),{name,finish:'Metal',bind,color:q=>goldOf(q,disc)});
    for(let i=0;i<4;i++){
      const a=Math.PI/4+i*Math.PI/2,c=Math.cos(a),d=Math.sin(a);
      wire(label+' lattice',[[6.6*Math.cos(a-.72),6.6*Math.sin(a-.72)],[3.1*c,3.1*d,.6],[6.6*Math.cos(a+.72),6.6*Math.sin(a+.72)]],.44);
    }
    wire(label+' pin',[[-9.5*s,8.8,-1.5],[8.6*s,-8.4,-1.5]],.62);
    // Long gold tassel on its own hinge.
    const hang=M(s*2.4,-7,0),tassel=kit.joint(label+' tassel',head,hang),down=(y,x=0)=>add3(add3(hang,[0,-1,0],S(y)),[s*.045*y*px,0,0]);
    bead(label+' tassel knot',down(2),1.9,q=>goldOf(q,down(2)),'Metal',tassel);
    kit.add(lathe([[0,0],[1.1,.2],[1.5,2],[1.0,3.2],[1.5,4.2],[2.0,12],[2.45,34],[2.2,35.2],[0,35.2]].map(([a,b])=>[a*px,b*px]),down(3.4),unit3([s*.045,-1,0]),20,(a,t)=>t>.45?1-.12*Math.cos(10*a):1),{name:label+' tassel',finish:'Metal',bind:tassel,color:q=>blend(tone.gold,tone.pale,.5+.5*Math.sin(q[0]*900))});
  }

  // ---- Twin tails ----
  // Five strands share one path and drift apart toward their own tips.
  const chain=(name,path,parent,links)=>{
    const ids=[];
    for(let i=0;i<links;i++)ids.push(kit.joint(name+' '+(i+1),i?ids[i-1]:parent,path[Math.round(i*(path.length-1)/links)].slice(0,3)));
    return ids;
  };
  // Weight by distance along the chain: each link hands over to the next.
  const follow=(ids,path,parentShare=.5)=>q=>{
    let best=1e9,at=0;
    for(let i=0;i<path.length;i++){const d=(q[0]-path[i][0])**2+(q[1]-path[i][1])**2+(q[2]-path[i][2])**2;if(d<best){best=d;at=i}}
    const t=at/(path.length-1)*ids.length,i=Math.min(ids.length-1,Math.floor(t));
    return [ids[i],i===0?ease(-.05,.55,t):mix(parentShare,1,ease(0,.75,t-i))];
  };
  const sweeps=[
    [[186,40,-12,4.6],[179,70,-17,5.6],[160,101,-18,6.9],[129,127,-14,7.6],[101,146,-8,7.0],[85,162,-2,5.6],[84,177,3,4.2],[99,186,6,3.0],[124,189,8,1.8],[147,196,8,0]],
    [[271,49,-12,4.6],[273,80,-17,5.6],[286,114,-18,6.9],[306,144,-14,7.6],[326,169,-8,7.0],[339,187,-2,5.6],[338,202,3,4.2],[322,213,6,3.0],[298,221,8,1.8],[275,231,9,0]]
  ];
  sweeps.forEach((rows,k)=>{
    const s=k?1:-1,label=k?'Left':'Right';
    const path=spline(rows.map(([x,y,z,r],i)=>i?[...P(x,y,z),S(r)]:[...tailRoots[k],S(r)]),60);
    const ids=chain(label+' tail',path,head,7),bind=follow(ids,path);
    // Carry one frame down the path so strands do not twist against it.
    const frames=[];let up=[0,0,1];
    path.forEach((q,i)=>{const t=unit3(sub3(path[Math.min(i+1,60)],path[Math.max(i-1,0)]).slice(0,3));up=unit3(add3(up,t,-dot3(up,t)));frames.push([cross3(t,up),up])});
    const plan=[[0,.1,1,.92],[.82,.42,.93,.62],[-.80,.40,.89,.60],[.05,-.85,.95,.66],[1.2,-.2,.80,.30],[-1.2,-.15,.84,.30]];
    plan.forEach(([a,b,end,w],j)=>{
      const pts=[];
      for(let i=0;i<=12;i++){
        const u=i/12*end,n=Math.min(60,Math.round(u*60)),q=path[n],[e,g]=frames[n],r=q[3]||S(.2);
        // Tips fan out: strands leave the bundle in the last third.
        const spread=.62*r+S(4.2)*ease(.62,1,i/12)*(j?1:0),slim=i===12?0:1-ease(.55,1,i/12)*.72;
        const width=i===0?.55:1;
        pts.push([...[0,1,2].map(c=>q[c]+e[c]*a*spread+g[c]*b*spread*.8),i===12?0:r*w*slim*width+S(.25),i===12?0:r*w*.72*slim*width+S(.2)]);
      }
      kit.add(lock(pts,{sides:Math.round(12*detail),steps:Math.round(52*detail),edge:.22,ridge:.07,strands:2,out:q=>unit3(sub3(q,P(226,150,-40)))}),{name:label+' tail strand',finish:'Hair',bind,color:q=>comb(q,.6)});
    });
  });

  // ---- Body ----
  // Photo-space shorthand: E is a rounded volume, C a tapered limb.
  const E=(x,y,z,rx,ry,rz,blend=0,extra)=>({shape:'ellipsoid',at:P(x,y,z),size:[S(rx),S(ry),S(rz)],blend:S(blend),...extra});
  const L=(path,blend=0,steps=22)=>({shape:'limb',path:path.map(([x,y,z,r])=>[...P(x,y,z),S(r)]),blend:S(blend),steps});
  const C=(a,r1,b,r2,blend=0)=>({shape:'cone',from:P(...a),to:P(...b),r1:S(r1),r2:S(r2),blend:S(blend)});
  // Upright bends: everything above the waist follows Chest, below follows Hips.
  const spine=q=>{const t=ease(P(0,190)[1],P(0,156)[1],q[1]);return t>0?[chest,t]:[hips,1]};
  kit.add(skin([C([228.5,90,1],6.1,[229,108,-1],6.7),E(229,113,-3,19,7.2,8.6,7),E(252,113.5,-3,9.4,9.2,8.8,7),E(205,114.5,-3,9.0,9.0,8.6,7),C([253,114,-3],8.6,[252,124,8],7.6,4),C([204,115,-3],8.4,[201,130,-5],7.4,4)],{cell:S(1.45/detail)}),
    {name:'Neck and shoulders',finish:'Skin',bind:q=>{const t=ease(P(0,110)[1],P(0,97)[1],q[1]);return t>0&&Math.abs(q[0]-P(229,0)[0])<S(12)?[neck,t]:[chest,1]},color:q=>blend(tone.skin,tone.blush,.30*bump((q[0]/px+197),0,253,0,5,9)*ease(P(0,120)[1],P(0,112)[1],q[1]))});
  // Fitted black bodice. One smooth volume, closed to the collar.
  const bodice=skin([
    E(229,117,-1.5,20.5,9.2,10.6),E(222.5,133,.5,20.6,22,14.6,9),E(221.5,138,7,16.4,12.5,10.6,8),
    E(220.5,162,1,15.4,20,11.2,9),E(221.5,177,1,15.2,12,11.4,7),E(228,192,0,24.5,13,16.4,10),E(235,204,-1,31.4,12.5,20,9)
  ],{cell:S(1.35/detail)});
  // Gold cloud scrolls on the flank, as on the figurine's left side.
  const spiral=(cx,cy,r,turns,from,dir=1,n=26)=>Array.from({length:n},(_,i)=>{const t=i/(n-1),a=from+dir*turns*2*Math.PI*t,q=r*(1-t*.9);return [cx+q*Math.cos(a),cy+q*Math.sin(a)]});
  const inkOf=(lines,width)=>{ // coverage of the nearest tapered stroke
   const boxes=lines.map(l=>[0,1].flatMap(k=>[Math.min(...l.map(q=>q[k]))-2*width,Math.max(...l.map(q=>q[k]))+2*width]));
   return (x,y)=>{
    let best=0;
    for(const [k,line] of lines.entries()){
     const b=boxes[k];if(x<b[0]||x>b[1]||y<b[2]||y>b[3])continue;
     for(let i=1;i<line.length;i++){
      const [ax,ay]=line[i-1],[bx,by]=line[i],dx=bx-ax,dy=by-ay,t=clamp01(((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1));
      const w=width*(1-.62*Math.abs(2*(i-1+t)/(line.length-1)-1)**3),d=Math.hypot(x-ax-t*dx,y-ay-t*dy);
      if(d<w*1.6)best=Math.max(best,1-ease(w*.55,w*1.25,d));
     }
    }
    return best;
   };
  };
  const flank=inkOf([spiral(233,152,5.5,1.5,2.2),spiral(229,166,5.0,1.4,.4,-1),spiral(234,180,5.6,1.5,2.6),[[238,140],[236,148],[230,155],[226,164],[230,174],[236,182],[234,192]],spiral(224,186,3.6,1.2,1,-1),spiral(239,167,3.0,1.2,4)],.72);
  const photo=q=>[q[0]/px+197,250-(q[1]-q[2]*tanT)/px*cosT];
  kit.add(bodice,{name:'Bodice',finish:'Cloth',bind:spine,color:q=>{
    const [x,y]=photo(q);return blend(tone.black,tone.gold,q[2]>0?.95*flank(x,y):0);
  }});
  // Piping hugs the cloth: project every sample onto the bodice surface.
  const piping=(name,points,r=.85,color=tone.cream,bind=spine,target=bodice,finish='Metal',lift=.25)=>{
    const path=spline(points.map(([x,y,z])=>P(x,y,z)),Math.max(12,points.length*7)).map(q=>{const on=target?target.project(q):q;return target?add3(on,target.normal(on),S(lift)):on});
    kit.add(tube(path.map((q,i)=>row(q,i===0||i===path.length-1?r*.7:r)),{sides:8}),{name,finish,bind,color:typeof color==='function'?color:()=>color});
  };
  piping('Yoke piping',[[224,109,12],[219,115,12],[211,121,11],[204.5,126,7]]);
  piping('Yoke piping',[[225,109,12],[231,116,12],[238,121,10],[244,124,6]]);
  piping('Yoke piping',[[204.5,126,7],[211,122.5,13],[222,120.5,16],[234,121.5,13],[244,124,6]],.6,tone.gold);
  piping('Under-bust piping',[[203,142,6],[209,150,14],[219,153,17],[230,149,15],[240,141,7]]);
  piping('Waist piping',[[206,172,5],[212,181,11],[220,187,13],[228,180,12],[235,170,6]]);
  // Mandarin collar with a knotted clasp.
  const collarAt=P(229,108.5,-1),collarAxis=unit3(sub3(P(228.4,96,.6),collarAt));
  kit.add(lathe([[6.0,0],[9.3,-.5],[9.0,2],[8.0,6.5],[7.7,10.3],[7.2,10.9],[6.6,10.3],[6.4,5]].map(([a,b])=>[a*px,b*px]),collarAt,collarAxis,40),{name:'Collar',finish:'Cloth',bind:neck,color:tone.black});
  for(const [r,h,w] of [[7.75,10.4,.62],[9.25,-.2,.7]])kit.add(lathe([[r-w,h-w],[r+w*.4,h-w],[r+w,h],[r+w*.4,h+w],[r-w,h+w]].map(([a,b])=>[a*px,b*px]),collarAt,collarAxis,40),{name:'Collar piping',finish:'Metal',bind:neck,color:tone.cream});
  bead('Collar clasp',P(224.6,107.6,9.6),1.7,tone.pale,'Metal',chest,1.15);
  bead('Collar clasp',P(224.2,111.4,11),1.25,tone.gold,'Metal',chest);

  // ---- Legs ----
  // Opaque tights: warm over the knee, dark where the leg turns away.
  const nylon=q=>{const [x,y]=photo(q);return blend(blend(tone.tights,tone.tightsLight,.72*Math.max(bump(x,y,264,312,12,17),bump(x,y,247,296,11,18),.7*bump(x,y,268,262,11,40),.65*bump(x,y,232,250,12,30),.6*bump(x,y,265,342,8,22))),tone.deep,ease(232,222,y)*.88)};
  const planted=skin([
    E(236,206,-1,29,17,17.5),E(246,213,-6,18.5,15,11,9),
    L([[256.5,212,-1,19.6],[260.4,240,1.5,18.2],[263,270,3.4,15.4],[264,296,5.2,12.0],[263.8,313,5.6,10.9],[263.4,326,2.2,11.6],[261.8,343,-1.6,12.5],[258.6,361,-3.6,10.8],[253.6,382,-4.6,7.4],[248.6,402,-4.4,5.4],[246.2,414,-3.4,5.6],[242.6,429,0,6.2],[238.6,441,10,5.4]],7,34)
  ],{cell});
  const legBind=q=>{const [,y]=photo(q);if(y>404)return [body,ease(424,404,y)];const t=ease(262,214,y);return t>0?[hips,t]:[body,1]};
  kit.add(planted,{name:'Planted leg',finish:'Cloth',bind:legBind,color:nylon});
  const thigh=kit.joint('Raised thigh',hips,P(217,212,2),{axis:0}),shin=kit.joint('Raised shin',thigh,P(246,303,40),{axis:0}),foot=kit.joint('Raised foot',shin,P(228,291,-52),{axis:0});
  const raised=skin([
    L([[217.4,211,3,19.0],[224,236,12,18.0],[233.4,264,25,15.6],[241.6,287,36,12.8],[246.6,300,40.6,11.6],[246.2,304.4,32,11.6],[242.6,302,14,12.2],[238.2,298.6,-6,11.0],[233.2,295,-27,8.0],[229,291.6,-48,5.6],[226.6,288.6,-60,5.8],[224.2,284.6,-72,5.8],[222.4,278.6,-86,4.8]],0,34),
    E(247.4,302.4,44.4,8.6,9.0,7.6,5)
  ],{cell});
  const kneeAt=P(246,303,40),legBend=q=>{
    const back=ease(S(34),S(12),q[2]-kneeAt[2]+S(26)); // 0 along the thigh, 1 down the shin
    if(q[2]<P(0,0,-44)[2])return [foot,ease(P(0,0,-46)[2],P(0,0,-60)[2],q[2])];
    if(back>0&&photo(q)[1]>268)return [shin,back];
    return [thigh,ease(208,244,photo(q)[1])];
  };
  kit.add(raised,{name:'Raised leg',finish:'Cloth',bind:legBend,color:nylon});
  // Strap shoes: a glossy last, a gold sole line and a buckled strap.
  const shoe=(name,shapes,sole,strap,joint)=>{
    const last=skin(shapes,{cell:S(1.0/detail)});
    kit.add(last,{name,finish:'Lacquer',bind:joint,color:q=>blend(tone.ink,tone.deep,.35)});
    kit.add(tube(spline(sole,40).map((q,i)=>row(q,i&&i<40?.8:.4)),{sides:8}),{name:name+' sole trim',finish:'Metal',bind:joint,color:tone.gold});
    kit.add(tube(spline(strap,24).map((q,i)=>row(q,i&&i<24?1.15:.5)),{sides:8}),{name:name+' strap',finish:'Lacquer',bind:joint,color:tone.deep});
    bead(name+' buckle',strap[strap.length>>1],1.5,tone.pale,'Metal',joint);
  };
  shoe('Planted shoe',[
    E(236.6,445.2,18,7.4,4.4,11.4),C([239,441,8],6.0,[243,433,-3],6.2,4),E(247,424,-9,6.2,8.4,6.0,4),C([247.6,428,-11],4.2,[248.6,447.4,-13],2.0,3),
    {...E(242.6,425,4,6.0,8.4,8.4),op:'cut',blend:S(1.6)}
  ],[[245,440,2],[245,447.4,16],[240,450.4,27],[232.6,450.6,27],[229.4,447.4,17],[233,441,3]].map(q=>P(...q)),[[250.8,421,-6],[249.4,422.4,3],[244,424,8.6],[238.6,423,5.6],[238.4,420.6,-3]].map(q=>P(...q)),body);
  shoe('Raised shoe',[
    E(222.4,277.4,-90,6.6,8.4,4.6),C([223.4,282,-82],6.0,[226.8,289,-68],6.0,4),E(228.6,295,-58,6.0,6.4,7.2,4),C([229.6,299,-59],4.0,[230.4,309,-71],1.9,3),{...E(226,284,-60,5.8,7.6,7.6),op:'cut',blend:S(1.6)}
  ],[[229,287,-76],[228.4,279,-90],[225,271,-95],[219.6,271,-95],[216.6,279,-90],[219,287,-76]].map(q=>P(...q)),[[234,291,-54],[231.6,285.4,-54],[227,282.6,-55],[222.4,285,-56],[221.6,291,-57]].map(q=>P(...q)),foot);

  // ---- Arms and gloves ----
  const shoulderL=kit.joint('Left shoulder',chest,P(253,115,-3)),elbowL=kit.joint('Left elbow',shoulderL,P(249,145,41)),wristL=kit.joint('Left wrist',elbowL,P(195,121.6,43));
  const shoulderR=kit.joint('Right shoulder',chest,P(204,116,-3)),elbowR=kit.joint('Right elbow',shoulderR,P(192,171,-11)),wristR=kit.joint('Right wrist',elbowR,P(179.4,224,-13));
  const mesh2=(q,warm)=>blend(tone.sleeve,[128,96,90],.55*warm);
  const along=(a,b)=>{const d=sub3(b,a),l=dot3(d,d);return q=>dot3(sub3(q,a),d)/l};
  const sleeveL=skin([L([[253,118,0,8.5],[252.6,127,14,7.7],[251,138,31,7.2],[248.6,144.4,41,7.3],[239,141.6,44,7.5],[222,134,44.4,6.9],[205,126,43.6,5.3],[195.4,121.8,43,4.5]],0,30)],{cell:S(1.15/detail)});
  const upL=along(P(253,115,-3),P(249,145,41)),foreL=along(P(249,145,41),P(195,121.6,43));
  kit.add(sleeveL,{name:'Left sleeve',finish:'Cloth',bind:q=>{const t=foreL(q);return t>.02?[elbowL,ease(.0,.26,t)]:[shoulderL,ease(-.1,.34,upL(q))]},color:q=>mesh2(q,bump(foreL(q),0,.42,0,.34,1))});
  const sleeveR=skin([L([[203,121,-4,8.2],[199.4,136,-6.4,7.6],[195.6,154,-9,6.9],[192,171,-11,6.6],[188.4,187,-12,6.6],[184,205,-12.6,5.7],[179.8,222,-13,4.5]],0,30)],{cell:S(1.15/detail)});
  const upR=along(P(204,116,-3),P(192,171,-11)),foreR=along(P(192,171,-11),P(179.4,224,-13));
  kit.add(sleeveR,{name:'Right sleeve',finish:'Cloth',bind:q=>{const t=foreR(q);return t>0?[elbowR,ease(-.02,.3,t)]:[shoulderR,ease(-.05,.36,upR(q))]},color:q=>mesh2(q,bump(upR(q),0,.55,0,.4,1))});
  // A ring of any profile around a limb at one point.
  const cuff=(name,at,axis,r,half,color,finish,bind,bulge=.5)=>kit.add(lathe([[r-1,-half],[r,-half],[r+bulge,-half*.4],[r+bulge,half*.4],[r,half],[r-1,half]].map(([a,b])=>[a*px,b*px]),at,axis,32),{name,finish,bind,color});
  const armL=unit3(sub3(P(252,128,14),P(253,117,-2))),armR=unit3(sub3(P(198,144,-7),P(203,120,-4)));
  cuff('Left arm band',P(252.9,121.5,4.5),armL,8.5,1.7,tone.black,'Lacquer',shoulderL);cuff('Right arm band',P(202.4,124,-4.6),armR,8.4,1.7,tone.black,'Lacquer',shoulderR);
  // Five-petal gold blossoms on both bands.
  const blossom=(at,front,r,bind,name)=>{
    const [u,v]=sideAxes(front);
    for(let i=0;i<5;i++){
      const a=2*Math.PI*i/5+.3,d=add3(u.map(x=>x*Math.cos(a)),v,Math.sin(a)),c=add3(at,d,S(r));
      kit.add(skin([{shape:'ellipsoid',at:c,size:[S(r*.82),S(r*.62),S(r*.36)],turn:[d,cross3(front,d),front]}],{cell:S(.55)}),{name:name+' petal',finish:'Metal',bind,color:q=>blend(tone.pale,tone.gold,ease(.2,1.2,Math.hypot(...sub3(q,at))/S(r*1.6)))});
    }
    kit.add(skin([{shape:'ellipsoid',at:add3(at,front,S(.7)),size:[S(r*.42),S(r*.42),S(r*.42)]}],{cell:S(.45)}),{name:name+' heart',finish:'Metal',bind,color:tone.gold});
  };
  blossom(P(254.4,119.6,14.6),unit3([.12,.16,1]),2.5,shoulderL,'Left blossom');
  blossom(P(200.6,123.6,4.8),unit3([-.25,.1,1]),2.3,shoulderR,'Right blossom');
  // Hands. Every finger is one bent limb so knuckles stay slim.
  const glove=(name,shapes,color,finish,bind)=>{const m=skin(shapes,{cell:S(.62/detail),relax:2});kit.add(m,{name,finish,bind,color});return m};
  const palmL=P(184,115.6,43.6);
  glove('Left glove',[
    {...L([[196.4,122.4,43,4.3],[190,118.8,43.4,4.7],[184.6,115.4,43.8,5.0],[180.4,113,44,4.6]],0,10)},
    L([[182.4,110.4,45,2.7],[175.6,105.4,46,2.1],[168.4,101.2,47,1.8],[161.6,97.6,47.2,1.35]],2.4,10),
    L([[180.6,112.4,47,2.6],[172.4,108.8,49,2.05],[164,106,50,1.75],[156.4,103.6,50,1.3]],2.2,10),
    L([[179.6,115.8,48,2.5],[173.2,116.4,52,2.0],[168.6,119.4,51,1.8],[169.8,122.6,47,1.5]],2.0,10),
    L([[180.6,119.2,47,2.3],[175.6,121.6,50.4,1.85],[172.4,125,49,1.6],[174.6,127.4,45.4,1.35]],1.8,10),
    L([[187.4,111.4,46,2.6],[182.6,106.2,48.6,2.2],[176.8,103.2,50.4,1.9],[172.4,103.8,51.2,1.5]],2.4,10)
  ],q=>blend(tone.white,[214,196,204],.6*ease(.2,-.9,sleeveL?sub3(q,palmL)[1]/S(9):0)),'Matte',wristL);
  const handAxisL=unit3(sub3(P(182,114.4,44),P(196,122,43)));
  cuff('Left glove cuff',P(196.6,122.4,43),handAxisL,4.7,2.0,tone.black,'Lacquer',wristL);
  cuff('Left glove cord',P(190.4,119.0,43.4),handAxisL,4.9,.75,tone.red,'Lacquer',wristL);
  cuff('Left glove cord',P(186.8,116.9,43.6),handAxisL,5.2,.75,tone.red,'Lacquer',wristL);
  piping('Left glove tie',[[190.4,119,43.4],[188.6,117.9,49.6],[186.8,116.9,43.6]],.6,tone.red,()=>[wristL,1],null,'Lacquer');

  // ---- Great brush ----
  // One straight axis from the butt cap behind the shoulder to the ink tip.
  const butt=P(311.5,92,-66),tip=P(33.5,432.5,48),shaft=unit3(sub3(tip,butt)),span=Math.hypot(...sub3(tip,butt))/px;
  const R=t=>add3(butt,shaft,S(t)),[su,sv]=sideAxes(shaft),grip=(250-92)/(432.5-92)*span;
  const staff=kit.joint('Brush',wristR,R(grip)),tuft=kit.joint('Bristles',staff,R(span-112));
  const turnedOn=(name,rows,color,finish,sides=36,shape)=>kit.add(lathe(rows.map(([r,h])=>[r*px,h*px]),butt,shaft,sides,shape),{name,finish,bind:staff,color});
  const goldRod=q=>blend(tone.gold,tone.pale,ease(-.6,.9,dot3(unit3(sub3(q,add3(butt,shaft,dot3(sub3(q,butt),shaft)))),[-.55,.8,.2])));
  turnedOn('Lacquer shaft',[[0,40],[4.7,40],[4.9,60],[4.9,grip-20],[5.1,grip+24],[0,grip+24]],q=>blend(tone.red,tone.crimson,.25),'Lacquer');
  turnedOn('Butt cap',[[0,0],[6.4,0],[7.6,1.2],[8.2,3.4],[8.2,11],[7.4,12.4],[6.7,13],[6.7,44],[7.8,45],[7.8,48],[6.4,49.4],[0,49.4]],goldRod,'Metal');
  const g0=grip+14;
  turnedOn('Ferrule sleeve',[[0,g0-1],[8.0,g0-1],[9.4,g0+1],[9.4,g0+4.4],[7.8,g0+6],[7.6,g0+8],[7.6,g0+46],[8.8,g0+47],[9.6,g0+49.4],[8.8,g0+52],[5.8,g0+54],[5.6,g0+56.6],[8.8,g0+59],[10.8,g0+63.4],[10.8,g0+67],[8.8,g0+71.4],[6.4,g0+74],[0,g0+74]],goldRod,'Metal');
  // Square housing with four broad petals and four small brackets.
  const h0=g0+72,four=a=>{const c=Math.abs(Math.cos(a)),d=Math.abs(Math.sin(a));return 1/(c**7+d**7)**(1/7)};
  turnedOn('Ferrule block',[[0,h0],[8.6,h0],[9.8,h0+1.4],[9.8,h0+5],[8.8,h0+6.2],[8.8,h0+22],[10.2,h0+23.4],[11.2,h0+27],[10.4,h0+29],[0,h0+29]],goldRod,'Metal',64,four);
  for(let i=0;i<8;i++){
    const big=i%2===0,a=(big?0:Math.PI/4)+(i>>1)*Math.PI/2,out=unit3(add3(su.map(v=>v*Math.cos(a)),sv,-Math.sin(a))),side=cross3(shaft,out);
    // A petal is a bent bar: off the block, outward, then a flat raised tip.
    const line=big?[[9,h0+23],[15.4,h0+26.4],[25,h0+32],[35.6,h0+37.6],[42.4,h0+37]]:[[9.4,h0+19],[14.4,h0+13],[18.6,h0+4.4],[20.6,h0-3.6],[19.4,h0-9.4]];
    const p=[],faces=[],w=big?7.6:3.1,th=big?1.5:1.3,rows=line.length;
    line.forEach(([r,h],j)=>{
      const [r0,hh0]=line[Math.max(0,j-1)],[r1,hh1]=line[Math.min(rows-1,j+1)],l=Math.hypot(r1-r0,hh1-hh0),nr=-(hh1-hh0)/l,nh=(r1-r0)/l,wide=w*[1,.86,.94,1.06,.96][j];
      for(const [sx,sn] of [[-1,-1],[1,-1],[1,1],[-1,1]])p.push(...[0,1,2].map(k=>butt[k]+px*(out[k]*(r+sn*th*nr)+shaft[k]*(h+sn*th*nh)+side[k]*sx*wide)));
    });
    for(let j=1;j<rows;j++)for(let k=0;k<4;k++){const a0=4*(j-1)+k,b0=4*(j-1)+(k+1)%4;faces.push(a0,b0,b0+4,a0,b0+4,a0+4)}
    const e0=4*(rows-1);faces.push(0,2,1,0,3,2,e0,e0+1,e0+2,e0,e0+2,e0+3);
    kit.add(crisp({p:Float32Array.from(p),faces:Uint32Array.from(faces)}),{name:big?'Petal guard':'Bracket',finish:'Metal',bind:staff,color:goldRod});
  }
  // Fluted silver bristles closing to an ink-dark point.
  const b0=h0+26,bLen=span-b0,flutes=12;
  const bulb=[[0,0],[11,.2],[21,3],[29,10],[34.4,21],[36.6,34],[35.4,48],[31,62],[24,75],[15.6,86.5],[8,95],[3,100],[0,101.6]].map(([r,h])=>[r,h*bLen/101.6]);
  kit.add(lathe(spline(bulb.map(([r,h])=>[r,h,0]),64).map(([r,h])=>[Math.max(0,r)*px,(b0+h)*px]),butt,shaft,flutes*10,(a,t)=>1-.105*(.5+.5*Math.cos(flutes*a))**2.2*ease(.02,.2,t)*ease(1,.82,t)),{name:'Bristles',finish:'Cloth',
    bind:q=>[tuft,ease(b0+8,b0+62,dot3(sub3(q,butt),shaft)/px)],color:q=>{
    const h=dot3(sub3(q,butt),shaft)/px,d=sub3(q,R(h)),a=Math.atan2(-dot3(d,sv),dot3(d,su)),t=(h-b0)/bLen;
    const c=blend([232,229,232],[158,153,168],.72*(.5+.5*Math.cos(flutes*a))**2);
    return blend(blend(c,[150,140,164],.5*ease(.52,.74,t)),[44,38,58],ease(.68+.05*Math.cos(flutes*a),.94,t));
  }});
  // Red gauntlet closed around the shaft: four wrapped fingers and a thumb.
  const palmR=add3(R(grip-1),unit3(sub3(P(179.4,224,-13),R(grip))),S(5.2)),toPalm=unit3(sub3(palmR,R(grip-1))),lateral=cross3(shaft,toPalm);
  const wrap=(h,from,to,r,lead)=>Array.from({length:6},(_,i)=>{const a=mix(from,to,i/5)*Math.PI/180,q=add3(add3(R(h),toPalm,S((5.0+lead)*Math.cos(a))),lateral,S((5.0+lead)*Math.sin(a)));return [...q,S(r*(1-.05*i))]});
  const wr=P(179.4,224,-13);
  glove('Right gauntlet',[
    {shape:'limb',path:[[...wr,S(4.6)],[...mix3(wr,palmR,.55),S(4.9)],[...palmR,S(4.8)]],steps:8},
    {shape:'ellipsoid',at:palmR,size:[S(7.4),S(5.4),S(3.6)],turn:[shaft,lateral,toPalm],blend:S(3)},
    ...[-5.7,-1.9,1.9,5.6].map(h=>({shape:'limb',path:wrap(grip-1+h,18,232,2.15,1.7),steps:12,blend:S(1.4)})),
    {shape:'limb',path:wrap(grip-7.4,-22,-168,2.3,1.6),steps:12,blend:S(1.6)}
  ],q=>blend(tone.red,tone.crimson,.2),'Lacquer',wristR);
  const foreAxis=unit3(sub3(P(179.4,224,-13),P(186,198,-12.4)));
  cuff('Gauntlet cuff',P(180.4,219.4,-13),foreAxis,5.4,2.6,tone.red,'Lacquer',wristR,1.1);cuff('Gauntlet ring',P(181.2,215.4,-12.9),foreAxis,5.6,.8,tone.gold,'Metal',elbowR);
  cuff('Gauntlet band',P(184.8,201,-12.5),foreAxis,6.5,1.5,tone.black,'Lacquer',elbowR);cuff('Gauntlet band',P(187.6,189,-12.1),foreAxis,7.0,1.4,tone.red,'Lacquer',elbowR);

  // ---- Skirt ----
  // Panels hang from the hips and are pushed clear of the legs beneath.
  const clear=(q,gap)=>{
    let p=q;
    for(let k=0;k<6;k++){
      let worst=null,d=S(gap);
      for(const leg of [planted,raised,bodice]){const f=leg.field(...p)+(leg===bodice?S(gap-1.1):0);if(f<d){d=f;worst=leg}}
      if(!worst)break;
      const n=worst.normal(p);p=add3(p,unit3([n[0],n[1]*.25,Math.max(n[2],q[2]>0?.15:-9)]),S(gap)-d+S(.2));
    }
    return p;
  };
  const curve=pts=>{const c=spline(pts.map(q=>P(...q)),40);return v=>{const i=Math.min(39,Math.floor(v*40)),t=v*40-i;return mix3(c[i],c[i+1],t)}};
  const panel=(label,left,right,{bulge=0,gap=2.6,nu=22,nv=34,joints:ids,paint,trims=['left','right','hem']})=>{
    const a=curve(left),b=curve(right),at=(u,v)=>{
      const q=mix3(a(v),b(v),u),n=unit3(cross3(sub3(b(v),a(v)),sub3(a(Math.max(.02,v)-.02),a(Math.min(.98,v)+.02))),[0,0,1]);
      return clear(add3(q,n,S(bulge*4*u*(1-u))),gap);
    };
    const swing=(q,v)=>{const t=v*ids.length,i=Math.min(ids.length-1,Math.floor(t));return [ids[i],i?mix(.45,1,ease(0,.8,t-i)):ease(.02,.8,t)]};
    kit.add(cloth(at,Math.round(nu*detail),Math.round(nv*detail),S(1.3)),{name:label,finish:'Cloth',bind:(q,i,[,v])=>swing(q,v),color:(q,i,[u,v])=>paint?paint(u,v):tone.black});
    const edge=(pts,vs)=>kit.add(tube(pts.map((q,i)=>row(q,i&&i<pts.length-1?.95:.6)),{sides:8}),{name:label+' piping',finish:'Metal',color:tone.cream,bind:q=>{
      let best=1e9,v=0;pts.forEach((p,i)=>{const d=Math.hypot(...sub3(p,q));if(d<best){best=d;v=vs[i]}});return swing(q,v);
    }});
    const n=36,list=Array.from({length:n+1},(_,i)=>i/n);
    if(trims.includes('left'))edge(list.map(v=>at(0,v)),list);
    if(trims.includes('right'))edge(list.map(v=>at(1,v)),list);
    if(trims.includes('hem'))edge(list.map(u=>at(u,1)),list.map(()=>1));
  };
  const front=[kit.joint('Front panel 1',hips,P(236,190,17),{axis:0})];front.push(kit.joint('Front panel 2',front[0],P(248,222,28),{axis:0}));
  const rightSide=[kit.joint('Right panel 1',hips,P(208,190,3),{axis:2})];rightSide.push(kit.joint('Right panel 2',rightSide[0],P(203,220,3),{axis:2}));
  const leftSide=[kit.joint('Left panel 1',hips,P(262,186,0),{axis:2})];leftSide.push(kit.joint('Left panel 2',leftSide[0],P(280,212,-4),{axis:2}));
  const back=[kit.joint('Back panel 1',hips,P(236,190,-18),{axis:0})];back.push(kit.joint('Back panel 2',back[0],P(236,220,-24),{axis:0}));
  // Scrollwork: one stem with curling shoots, gold above and ivory below.
  const vine=(from,to,bend,n=22)=>Array.from({length:n},(_,i)=>{const t=i/(n-1),s=bend*Math.sin(Math.PI*t);return [mix(from[0],to[0],t)-(to[1]-from[1])*s,mix(from[1],to[1],t)+(to[0]-from[0])*s]});
  const upper1=inkOf([vine([27,2],[15,26],.22),vine([15,26],[25,44],-.26),spiral(23,11,5.2,1.6,3.3),spiral(11,16,4.6,1.5,.2,-1),spiral(27,23,4.4,1.5,2.6),spiral(9,29,4.0,1.4,5.6,-1),spiral(32,12,3.0,1.3,1.4,-1),spiral(20,33,3.6,1.4,4.2),
    vine([18,8],[8,8],.3,10),vine([24,18],[35,18],-.3,10),vine([14,22],[5,23],-.3,10)],.66);
  const lower1=inkOf([vine([25,40],[17,64],.24),spiral(28,43,5.4,1.7,3.0),spiral(14,41,4.8,1.6,.3,-1),spiral(28,56,5.0,1.6,2.6),spiral(12,54,4.6,1.5,.4,-1),spiral(21,62,3.4,1.4,4.6),spiral(35,49,3.0,1.3,1.2,-1),
    vine([22,48],[10,47],.3,10),vine([22,50],[36,62],-.2,12),vine([18,58],[7,62],.3,10),vine([30,36],[36,42],-.4,8)],.80);
  panel('Front panel',[[212,190,16],[215,205,22],[225,224,30],[234.6,241,38],[239.6,256,42]],[[261,188,17],[264,206,22],[265.6,226,26],[267,243,30],[268.4,258.4,33]],{bulge:3.4,nu:52,nv:84,joints:front,paint:(u,v)=>{
    const w=mix(48,29,ease(0,1,v)),x=20+(u-.5)*w,y=v*68,hem=ease(1,.93,Math.abs(2*u-1))*ease(1,.97,v);
    return blend(blend(tone.black,tone.gold,.92*upper1(x,y)*hem),tone.cream,.96*lower1(x,y)*hem);
  }});
  // Side and back panels share an edge, so the skirt reads as one cloth.
  const seamL=[[257,189,-19],[270,205,-25],[281,222,-29],[291,240,-31]],seamR=[[207,190,-13],[200,210,-19],[196,231,-22],[194,250,-23]];
  panel('Right side panel',seamR,[[212,190,15.6],[208,212,18],[205,234,18],[204,252,17]],{bulge:4.5,joints:rightSide,nu:22,trims:['right','hem']});
  panel('Left side panel',[[260.6,188,17],[272,201,18.4],[289,217,14],[306.4,233.4,7]],seamL,{bulge:12,joints:leftSide,nu:30,trims:['left','hem']});
  panel('Back panel',seamL,seamR,{bulge:7,joints:back,nu:36,trims:['hem']});
  // Waist sash, hip knots, the cord across the chest and its white tassel.
    const knot=(at,joint,label)=>{
    for(const [dx,dy,w,h,t] of [[-4.6,1,4.6,2.6,.5],[4.6,1,4.6,2.6,-.5],[-2.6,-5.4,1.5,5.2,.22],[2.8,-5.8,1.5,5.6,-.2]]){
      const u=unit3([Math.cos(t),Math.sin(t),0]),v=unit3([-Math.sin(t),Math.cos(t),0]);
      kit.add(skin([{shape:'ellipsoid',at:add3(at,[dx*px,dy*px,0]),size:[S(w),S(h),S(1.5)],turn:[u,v,[0,0,1]]}],{cell:S(.75)}),{name:label+' bow',finish:'Lacquer',bind:joint,color:tone.black});
    }
    kit.add(skin([{shape:'ellipsoid',at:add3(at,[0,0,S(1.2)]),size:[S(2),S(2),S(1.7)]}],{cell:S(.5)}),{name:label+' bow knot',finish:'Lacquer',bind:joint,color:tone.deep});
  };
  knot(add3(raised.project(P(208.6,226,24)),[0,0,S(3.4)]),rightSide[0],'Right hip');
  knot(add3(planted.project(P(279,222,14)),[S(2),0,S(4.4)]),leftSide[0],'Left hip');
  piping('Chest cord',[[241,126,9],[233,146,16],[222,164,13],[211,180,12],[206,190,14]],.62,tone.gold);
  const cordEnd=P(203.6,194,17),charm=kit.joint('Waist tassel',hips,cordEnd);
  bead('Waist tassel bead',add3(cordEnd,[0,-S(1.4),0]),1.9,tone.gold,'Metal',charm);
  kit.add(lathe([[0,0],[1.6,0],[2.0,2.4],[1.6,3.4],[2.4,5],[3.9,18],[3.7,19.4],[0,19.4]].map(([a,b])=>[a*px,b*px]),add3(cordEnd,[0,-S(3),0]),unit3([-.16,-1,.06]),22,(a,t)=>t>.55?1-.1*Math.cos(11*a):1),{name:'Waist tassel',finish:'Cloth',bind:charm,color:q=>blend(tone.white,[206,196,206],.5+.5*Math.sin(q[0]*1400))});
  // Thigh straps and the scroll case.
  const girdle=(points,r,color,name,finish='Lacquer',leg=raised,bind=thigh)=>{
    const path=spline([...points,points[0]].map(q=>P(...q)),44).map(q=>{const on=leg.project(q);return add3(on,leg.normal(on),S(.5))});
    kit.add(tube(path.map((q,i)=>row(q,r)),{sides:8}),{name,finish,bind,color});
  };
  girdle([[211,249,30],[229,247,36],[247,243,24],[244,246,4],[226,252,-6],[210,254,8]],1.15,tone.black,'Thigh strap');
  girdle([[223,279,42],[238,277,46],[253,273,34],[251,276,18],[236,282,12],[223,284,24]],1.3,tone.black,'Thigh strap');
  const caseAt=P(210.6,268,26),caseUp=unit3(sub3(P(205,252,20),P(217,287,33))),caseOut=unit3([-.9,.05,.42]);
  kit.add(plate([[-4.2,-17],[4.2,-17],[4.6,15],[-4.6,15]].map(q=>q.map(S)),S(5.4),{bevel:S(1.1),at:caseAt,right:unit3(cross3(caseUp,caseOut)),up:caseUp}),{name:'Scroll case',finish:'Lacquer',bind:thigh,color:[92,92,98]});
  for(const h of [-12,10])kit.add(plate([[-5,-1.3],[5,-1.3],[5,1.3],[-5,1.3]].map(q=>q.map(S)),S(6.6),{bevel:S(.5),at:add3(caseAt,caseUp,S(h)),right:unit3(cross3(caseUp,caseOut)),up:caseUp}),{name:'Scroll case band',finish:'Metal',bind:thigh,color:tone.gold});

  // ---- Stand and ink ----
  const top=P(238,450.8,24)[1],middleX=P(229,0,0)[0];
  // A thin disc: 13 of the photo's pixels, as its rim shows there.
  kit.add(lathe([[0,-13],[60,-13],[119,-13],[122.6,-12.4],[124.8,-10.6],[125.6,-8.2],[125.6,-6.4],[125.6,-4.2],[124.8,-1.6],[122.8,-.3],[120,0],[112,0],[60,0],[0,0]].map(([a,b])=>[a*px,b*px]),[middleX,top,0],[0,1,0],128),{name:'Stand',finish:'Matte',bind:stand,color:q=>blend(tone.violet,[92,76,142],ease(top-S(1),top-S(6),q[1]))});
  // Brush strokes frozen in clear resin, thick at the turn, dry at the tips.
  const inkTrail=(name,rows,joint)=>{
    const path=rows.map(([x,y,z,w,h])=>[...P(x,y,z),S(w),S(h)]);
    const part=kit.add(lock(path,{sides:Math.round(14*detail),steps:Math.round(60*detail),edge:.15,out:()=>[0,.25,1]}),{name,finish:'Glass',bind:joint,color:q=>{
      const x=q[0]/px+197,n=.5+.5*Math.sin(x*.21+q[1]*60);return blend(tone.teal,[150,226,214],.55*n);
    }});
    const origin=path[0].slice(0,3);kit.morph('Ink withdrawn',part,(i,q)=>sub3(origin,q).map(v=>v*.995));
  };
  const wind=kit.joint('Ink high',stand,P(196,112,-20),{axis:1}),mid=kit.joint('Ink middle',stand,P(280,272,-30),{axis:1}),low=kit.joint('Ink low',stand,P(262,372,-34),{axis:1});
  inkTrail('Ink stroke',[[78,100,-14,0,0],[104,101,-18,1.4,.7],[140,105,-24,3.0,1.1],[176,104,-28,4.6,1.3],[204,110,-32,5.4,1.4],[190,121,-34,5.6,1.4],[156,122,-32,4.4,1.2],[128,125,-28,2.2,.9],[112,130,-24,0,0]],wind);
  inkTrail('Ink stroke',[[118,131,-18,0,0],[142,136,-22,2.4,.9],[172,138,-26,3.4,1.1],[202,136,-30,2.6,.9],[226,130,-34,0,0]],wind);
  inkTrail('Ink stroke',[[344,266,-24,0,0],[322,266,-28,1.6,.8],[298,263,-32,2.8,1.0],[280,266,-34,4.0,1.2],[284,277,-34,4.6,1.3],[306,280,-32,4.4,1.3],[314,286,-30,3.6,1.1],[298,292,-30,2.4,.9],[276,289,-32,0,0]],mid);
  inkTrail('Ink stroke',[[386,374,-14,0,0],[356,371,-20,1.6,.8],[322,366,-26,2.8,1.0],[280,362,-32,3.8,1.2],[250,362,-36,3.6,1.1],[230,358,-36,0,0]],low);
  inkTrail('Ink stroke',[[232,366,-34,0,0],[246,378,-36,4.4,1.3],[276,382,-32,5.6,1.5],[312,380,-26,5.8,1.5],[332,388,-22,5.6,1.5],[326,400,-20,4.8,1.3],[300,401,-22,3.4,1.1],[270,397,-26,1.8,.8],[252,396,-28,0,0]],low);

  // ---- Performances ----
  const model=kit.build('Ink figurine'),base=model.levels[0],rig=base.rig,layers=base.layers;
  // She opens the way the reference was photographed: inked, through a lens, from a little above.
  base.look='Anime';base.lens='Normal';base.view=[0,FIGURE_TILT];
  const id=name=>{const i=rig.joints.findIndex(j=>j[0]===name);if(i<0)throw Error('No joint '+name);return i};
  const axes={x:0,y:1,z:2},layer=name=>layers.findIndex(l=>l.name===name);
  const act=(name,moves)=>{for(const [axis,keys] of Object.entries(moves)){const {track,at}=axisTrack(rig,id(name),axes[axis],true);setTrack(track,at,keys,'Flow')}};
  // A looping sway: amount in degrees, phase as a share of the clip.
  const wave=(amount,phase=0,cycles=1)=>Array.from({length:8*cycles},(_,k)=>{const f=Math.round(15*k/cycles);return [f,Math.round(100*amount*Math.sin(2*Math.PI*(cycles*f/120-phase)))/100]});
  // Replay a leader's keys later and at another strength, around the loop.
  const echo=(keys,lag,gain)=>Array.from({length:15},(_,k)=>[8*k,Math.round(100*gain*trackAngle([0,keys,'Flow'],(8*k-lag+120)%120))/100]);
  const tail=side=>Array.from({length:7},(_,i)=>`${side} tail ${i+1}`);

  rig.clip='Idle';
  act('Body',{z:wave(.8),x:wave(.5,.25)});act('Hips',{y:wave(1.6,.1),z:wave(-.9,.05)});
  act('Chest',{x:wave(1.3,.18,2),y:wave(-2.2,.14),z:wave(-.9,.1)});act('Neck',{z:wave(1.0,.2),y:wave(1.6,.2)});
  act('Head',{z:wave(2.4,.26),y:wave(3.6,.3),x:wave(1.4,.4)});
  act('Left shoulder',{x:wave(1.8,.3),z:wave(1.4,.2)});act('Left elbow',{y:wave(3.2,.35),z:wave(1.6,.4)});act('Left wrist',{z:wave(5.5,.45),x:wave(4,.5)});
  act('Right shoulder',{z:wave(1.5,.12),x:wave(1.2,.2)});act('Right elbow',{x:wave(1.8,.25)});act('Brush',{z:wave(1.4,.22)});act('Bristles',{z:wave(4.2,.38),x:wave(2.5,.45)});
  act('Raised thigh',{x:wave(1.8,.1)});act('Raised shin',{x:wave(3.4,.2)});act('Raised foot',{x:wave(4.5,.3)});
  for(const [side,sign] of [['Right',1],['Left',-1]])tail(side).forEach((name,i)=>act(name,{z:wave(sign*(1.5+.62*i),.22+.075*i),x:wave(.8+.3*i,.4+.07*i)}));
  for(const [side,at] of [['Right',.3],['Left',.36]])act(side+' tassel',{z:wave(6.5,at),x:wave(4,at+.1)});
  act('Side lock',{z:wave(2.6,.34),x:wave(2,.4)});act('Crown curl',{z:wave(6,.36,2)});act('Waist tassel',{z:wave(7,.24),x:wave(4,.3)});
  act('Front panel 1',{x:wave(2.2,.24)});act('Front panel 2',{x:wave(3.6,.32)});act('Back panel 1',{x:wave(-1.8,.26)});act('Back panel 2',{x:wave(-3,.34)});
  act('Left panel 1',{z:wave(2,.22)});act('Left panel 2',{z:wave(3.2,.3)});act('Right panel 1',{z:wave(1.6,.24)});act('Right panel 2',{z:wave(2.6,.32)});
  act('Ink high',{y:wave(5,.1),z:wave(1.4,.3)});act('Ink middle',{y:wave(-6,.35),z:wave(1.8,.5)});act('Ink low',{y:wave(5,.6),z:wave(-1.4,.7)});
  setPulse(layers,layer('Blink'),54,1,50,60,[[98,0],[101,1],[106,0]]);
  setPulse(layers,layer('Smile'),84,1,62,114);
  setPulse(layers,layer('Glance'),30,1,20,46);

  // Flourish: wind up, sweep the great brush overhead, flick, and settle.
  addClip(rig,layers,'Flourish');
  const sweep1=[[0,0],[10,2.5],[24,-34],[36,-92],[48,-104],[62,-98],[78,-48],[94,-2],[106,1]],twist=[[0,0],[12,10],[26,-9],[40,-17],[60,-14],[80,4],[96,3]];
  act('Body',{z:[[0,0],[12,1.4],[36,-2.4],[60,-1.8],[88,1.2]]});act('Hips',{y:echo(twist,-3,.55),z:[[0,0],[14,-2],[40,3],[84,-1.4]]});
  act('Chest',{y:twist,z:[[0,0],[12,3],[38,-7],[62,-5],[90,2]],x:[[0,0],[14,4],[40,-5],[70,1.5]]});act('Neck',{y:echo(twist,4,-.35)});
  act('Head',{y:[[0,0],[12,5],[34,-15],[56,-11],[86,3]],z:[[0,0],[14,-3],[40,6],[70,3],[96,-2]],x:[[0,0],[40,-7],[80,2]]});
  act('Right shoulder',{z:sweep1,x:[[0,0],[12,-8],[36,14],[60,10],[90,-3]]});act('Right elbow',{z:[[0,0],[12,1],[30,-14],[46,-6],[64,-10],[92,0]]});
  act('Right wrist',{z:[[0,0],[12,1],[30,-12],[44,14],[54,-6],[70,3],[94,-2]]});act('Brush',{z:[[0,0],[12,1],[30,-16],[46,8],[66,-4],[92,0]]});
  act('Bristles',{z:echo(sweep1,5,-.22),x:[[0,0],[28,10],[44,-12],[56,7],[72,-4]]});
  act('Left shoulder',{x:[[0,0],[14,-6],[40,10],[72,4]],z:[[0,0],[14,4],[40,-9],[78,2]]});act('Left elbow',{y:[[0,0],[16,10],[42,-26],[70,-12],[98,2]]});act('Left wrist',{z:[[0,0],[20,-10],[44,18],[74,6]]});
  act('Raised thigh',{x:[[0,0],[14,4],[40,-9],[70,-4],[96,2]]});act('Raised shin',{x:[[0,0],[18,-8],[44,12],[76,-4]]});act('Raised foot',{x:[[0,0],[22,8],[48,-10],[80,4]]});
  const pull=[[0,0],[10,-5],[26,12],[42,15],[58,-6],[72,-11],[88,5],[104,-2]];
  for(const [side,sign] of [['Right',1],['Left',.85]])tail(side).forEach((name,i)=>act(name,{z:echo(pull,4+4*i,sign*(.42+.10*i)),x:echo(pull,8+4*i,-.22-.05*i)}));
  for(const side of ['Right','Left'])act(side+' tassel',{z:echo(pull,8,1.5),x:echo(pull,12,-.9)});
  act('Side lock',{z:echo(pull,6,.55),x:echo(pull,10,-.4)});act('Crown curl',{z:echo(pull,6,1.3)});act('Waist tassel',{z:echo(pull,7,1.6)});
  for(const [name,gain,lag] of [['Front panel 1',-.55,5],['Front panel 2',-.8,9],['Back panel 1',.5,6],['Back panel 2',.75,10]])act(name,{x:echo(pull,lag,gain),z:echo(pull,lag,.3)});
  for(const [name,gain,lag] of [['Left panel 1',.7,5],['Left panel 2',.9,9],['Right panel 1',.35,5],['Right panel 2',.5,9]])act(name,{z:echo(pull,lag,gain)});
  act('Ink high',{y:[[0,0],[40,-16],[80,6]],z:[[0,0],[40,5],[80,-2]]});act('Ink middle',{y:[[0,0],[46,20],[86,-6]]});act('Ink low',{y:[[0,0],[50,-18],[90,6]]});
  setPulse(layers,layer('Ink withdrawn'),9,1,2,52);setPulse(layers,layer('Blink'),16,1,11,23);
  setPulse(layers,layer('Brows up'),38,1,24,70);setPulse(layers,layer('Smile'),66,1,40,108);
  switchClip(rig,layers,0);
  return model;
}
