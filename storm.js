'use strict';
// Ink Storm: the figurine's brush has just painted a dragon, and it is awake.
// The scene that shows ClayMaker at its limit. inkStorm() is the cage with
// every joint. stormScales() carves thousands of overlapping scales into the
// subdivided dragon, one height for each of its millions of points.
const DRAGON={
  // x, y, z, radius: out of the wet brush, behind her, and over her head.
  path:[[-.60,-.62,.14,.005],[-.80,-.70,-.06,.017],[-.76,-.80,-.36,.031],[-.36,-.78,-.62,.047],[.16,-.62,-.68,.062],[.68,-.44,-.56,.078],[1.00,-.14,-.40,.092],[.98,.22,-.42,.102],[.58,.44,-.56,.110],[.04,.46,-.62,.114],
    [-.50,.52,-.56,.113],[-.88,.76,-.40,.108],[-.90,1.12,-.26,.101],[-.58,1.37,-.12,.093],[-.16,1.42,.02,.086],[.17,1.34,.16,.080]],
  forward:[.78,-.24,.58],columns:22,rings:430,sides:100
};
// The spine as evenly spaced frames: center, forward, up and side. Carried
// back from the head, so the dragon looks where it goes and never twists.
function dragonSpine(){
  if(dragonSpine.kept)return dragonSpine.kept;
  const rows=spline(DRAGON.path,900),n=rows.length,frames=Array(n),along=[0];
  for(let i=1;i<n;i++)along.push(along[i-1]+Math.hypot(...sub3(rows[i],rows[i-1])));
  let up=[0,1,0];
  for(let i=n-1;i>=0;i--){const t=unit3(sub3(rows[Math.min(n-1,i+1)],rows[Math.max(0,i-1)]));up=unit3(add3(up,t,-dot3(up,t)));frames[i]=[rows[i].slice(0,3),t,up,cross3(t,up),rows[i][3]]}
  // Scales grow with the body: count them along the way.
  const rowsAt=[0];for(let i=1;i<n;i++)rowsAt.push(rowsAt[i-1]+(along[i]-along[i-1])/(.36*Math.max(.02,(rows[i][3]+rows[i-1][3])/2)));
  const length=along.at(-1),find=u=>{const s=clamp01(u)*length;let lo=0,hi=n-1;while(hi-lo>1){const m=lo+hi>>1;if(along[m]<=s)lo=m;else hi=m}return [lo,(s-along[lo])/(along[hi]-along[lo]||1)]};
  const at=u=>{const [i,t]=find(u),a=frames[i],b=frames[Math.min(n-1,i+1)];return [mix3(a[0],b[0],t),unit3(mix3(a[1],b[1],t)),unit3(mix3(a[2],b[2],t)),unit3(mix3(a[3],b[3],t)),mix(a[4],b[4],t)]};
  return dragonSpine.kept={at,row:u=>{const [i,t]=find(u);return mix(rowsAt[i],rowsAt[Math.min(n-1,i+1)],t)}};
}
// Height of the hide at row w and v around (0 = spine, .5 = belly): 0 to 1.
function hide(w,v){
  const side=Math.abs(v-Math.round(v))*2;
  if(side>.74){const x=w*.62-Math.floor(w*.62);return (.35+.65*x)*Math.min(1,8*(1-x))*ease(.74,.80,side)}
  let best=0;const from=Math.ceil(w);
  for(let j=from;j<from+2;j++){
    const x=(j-w)/1.9,c=v*DRAGON.columns-(j&1)*.5,y=2*(c-Math.round(c));
    if(x<=1&&x<=.55+.45*Math.sqrt(1-y*y))best=Math.max(best,(.22+.78*x)*(1-.22*y*y));
  }
  return best*(1-ease(.70,.74,side));
}
function hideColor(w,v,h){
  const side=Math.abs(v-Math.round(v))*2,back=mix3([20,20,34],[52,50,112],ease(.12,.62,side)),belly=mix3([150,96,44],[236,200,128],h),rim=mix3(back,[72,206,196],.85*ease(.62,.95,h)*ease(.18,.66,side));
  return mix3(mix3(back.map(c=>c*(.45+.55*h)),rim,.75),belly,ease(.72,.77,side));
}
function inkDragon(){
  const kit=assembly(),{at,row}=dragonSpine(),night=[26,26,46],deep=[14,14,24],teal=[70,204,194],foam=[178,238,226],gold=[216,172,92],ivory=[240,228,206],red=[176,34,48];
  // Two chains leave one still joint behind her back, so the ends swing most.
  const anchor=.56,joint=(name,parent,u,q=at(u)[0])=>kit.joint(name,parent,q,{axis:2}),root=joint('Dragon',-1,anchor),stops=[[anchor,root]],back=[],front=[];
  for(let i=1;i<=9;i++)back.push(joint('Dragon tail '+i,i>1?back.at(-1):root,anchor*(1-i/9.6)));
  for(let i=1;i<=6;i++)front.push(joint('Dragon neck '+i,i>1?front.at(-1):root,anchor+(1-anchor)*i/6.6));
  const chain=[[anchor,root],...front.map((id,i)=>[anchor+(1-anchor)*(i+1)/6.6,id])],rear=[[anchor,root],...back.map((id,i)=>[anchor*(1-(i+1)/9.6),id])];
  // Which joint holds place u, shared with the one before it.
  const hold=u=>{
    const list=u>=anchor?chain:rear,step=Math.abs(list[1][0]-anchor),q=Math.abs(u-anchor)/step,j=Math.min(list.length-1,Math.floor(q+.5));
    return j?[list[j][1],ease(j-.5,j+.5,Math.min(q,j+.5))]:list[0][1];
  };
  // ---- Body: one closed skin from the brush tip to the skull ----
  const {rings,sides}=DRAGON,loops=[[at(0)[0]]],uv=[0,0];
  for(let i=0;i<=rings;i++){
    const u=i/rings,[c,,up,side,r]=at(u),loop=[];
    for(let k=0;k<sides;k++){
      const a=2*Math.PI*k/sides,down=Math.abs(k/sides-Math.round(k/sides))*2,w=r*(1-.12*ease(.7,1,down)+.10*Math.exp(-((down/.10)**2)));
      loop.push(add3(add3(c,up,w*1.06*Math.cos(a)),side,-w*Math.sin(a)));uv.push(u,k/sides);
    }
    loops.push(loop);
  }
  loops.push([at(1)[0]]);uv.push(1,0);
  kit.add({...stitch(loops),uv:Float32Array.from(uv)},{name:'Dragon body',finish:'Lacquer',bind:(q,i,[u])=>hold(u),color:(q,i,[u,v])=>hideColor(row(u),v,.55)});
  // Flames along the spine, bent toward the tail.
  for(let i=0;i<74;i++){
    const u=.05+.93*i/74,[c,t,up,side,r]=at(u),base=add3(c,up,r*.98),tall=r*(1.05+.35*Math.sin(i*1.9)),lean=(i%2?1:-1)*r*.12;
    const spot=(a,b,w,h)=>[...add3(add3(add3(base,up,a*tall),t,-b*tall),side,lean*a),w*r,h*r];
    kit.add(lock([spot(-.25,-.12,.34,.12),spot(.25,.10,.40,.11),spot(.68,.52,.24,.07),spot(1,1.12,0,0)],{sides:8,steps:9,edge:.2,out:()=>side}),{name:'Dragon crest',finish:'Hair',bind:hold(u),color:q=>mix3([24,60,84],teal,ease(.2,1.5,dot3(sub3(q,base),up)/tall))});
  }
  // ---- Head, in its own frame: forward, up, side ----
  const F=unit3(DRAGON.forward),S=unit3(cross3(F,[0,1,0])),U=cross3(S,F),O=add3(at(1)[0],F,.035),H=(x,y,z)=>add3(add3(add3(O,F,x),U,y),S,z),turn=[F,U,S],limb=(points,blend)=>({shape:'limb',path:points.map(([x,y,z,r])=>[...H(x,y,z),r]),blend}),orb=(at0,size,more={})=>({shape:'ellipsoid',at:H(...at0),size,turn,...more});
  const headJoint=kit.joint('Dragon head',front.at(-1),O,{axis:2}),jaw=kit.joint('Dragon jaw',headJoint,H(.0,-.045,0),{axis:0}),both=make=>[-1,1].flatMap(s=>make(s));
  const skinTone=(q)=>{const d=sub3(q,O),y=dot3(d,U),x=dot3(d,F),n=.5+.5*Math.sin(x*150)*Math.sin(dot3(d,S)*170+y*90);return mix3(mix3(night,[54,52,116],.6*n),mix3(gold,ivory,.3),ease(.0,-.045,y)*.9)};
  kit.add(skin([orb([-.01,.022,0],[.125,.088,.092]),orb([.15,.008,0],[.155,.044,.062],{blend:.05}),orb([.285,.028,0],[.038,.030,.050],{blend:.03}),
    ...both(s=>[limb([[.015,.080,s*.040,.026],[.085,.082,s*.062,.022],[.150,.052,s*.058,.010]],.022),orb([-.035,-.018,s*.072],[.080,.052,.036],{blend:.03}),limb([[.05,-.022,s*.070,.016],[.17,-.026,s*.058,.014],[.285,-.004,s*.040,.013]],.016),
      orb([.318,.040,s*.026],[.016,.011,.012],{op:'cut',blend:.008}),orb([.080,.046,s*.080],[.034,.022,.022],{op:'cut',blend:.010})])],{cell:.0052}),{name:'Dragon skull',finish:'Lacquer',bind:headJoint,color:skinTone});
  // The mouth is open: a roar at rest, wider in the storm.
  const J=(x,y,z)=>{const c=Math.cos(-.42),s=Math.sin(-.42);return H(x*c-y*s,-.052+x*s+y*c,z)},jawPart=(x,y,z,r)=>[...J(x,y,z),r];
  kit.add(skin([{shape:'limb',path:[jawPart(-.03,.0,0,.040),jawPart(.10,-.008,0,.036),jawPart(.235,-.002,0,.024)]},...both(s=>[{shape:'limb',path:[jawPart(-.02,.010,s*.052,.026),jawPart(.10,.010,s*.046,.016),jawPart(.225,.012,s*.024,.012)],blend:.03}]),
    {shape:'ellipsoid',at:J(.10,.045,0),size:[.125,.034,.030],turn:[unit3(sub3(J(1,0,0),J(0,0,0))),unit3(sub3(J(0,1,0),J(0,0,0))),S],op:'cut',blend:.012}],{cell:.0052}),{name:'Dragon jaw',finish:'Lacquer',bind:jaw,color:skinTone});
  kit.add(lock([[...J(.00,.022,0),.026,.010],[...J(.08,.030,0),.026,.010],[...J(.17,.050,0),.020,.008],[...J(.235,.085,0),0,0]],{sides:14,steps:18,edge:.2,out:()=>U}),{name:'Dragon tongue',finish:'Skin',bind:jaw,color:red});
  const fang=(from,to,r,bind)=>kit.add(tube([[...from,r],[...mix3(from,to,.55),r*.62],[...to,.0004]],{sides:8,steps:6}),{name:'Dragon fang',finish:'Lacquer',bind,color:ivory});
  both(s=>{
    fang(H(.262,-.004,s*.036),H(.268,-.062,s*.040),.0085,headJoint);fang(J(.205,.010,s*.022),J(.225,.070,s*.026),.0075,jaw);
    for(let i=0;i<5;i++){const x=.215-.038*i;fang(H(x,-.022,s*(.050+.004*i)),H(x+.003,-.046,s*(.050+.004*i)),.0048,headJoint);if(i<4)fang(J(x-.03,.018,s*(.028+.005*i)),J(x-.026,.042,s*(.028+.005*i)),.0044,jaw)}
    return [];
  });
  both(s=>{
    // Eyes: gold fire around a slit.
    const eye=H(.082,.046,s*.066);kit.add(skin([{shape:'ellipsoid',at:eye,size:[.0265,.020,.020],turn}],{cell:.0032}),{name:'Dragon eye',finish:'Glow',bind:headJoint,color:q=>{const d=sub3(q,eye),x=dot3(d,F)/.0265,y=dot3(d,U)/.020,r=Math.hypot(x,y);return Math.abs(x)<.16&&r<.86?[20,10,12]:mix3([255,226,120],[230,96,30],ease(.25,.95,r))}});
    // Horns with one branch, ringed near the root.
    const horn=[[-.045,.070,.045,.021],[-.125,.150,.078,.018],[-.215,.200,.112,.014],[-.300,.275,.128,.009],[-.345,.355,.120,.0008]].map(([x,y,z,r])=>[...H(x,y,s*z),r]),tine=[[-.185,.185,.102,.012],[-.225,.150,.150,.009],[-.290,.150,.185,.0008]].map(([x,y,z,r])=>[...H(x,y,s*z),r]);
    const bone=q=>{const d=dot3(sub3(q,O),U);return mix3(mix3(gold,ivory,ease(.08,.32,d)),[120,78,40],.5*ease(.4,1,Math.sin(d*320))*ease(.2,.08,d))};
    for(const line of [horn,tine])kit.add(tube(line,{sides:12,steps:26}),{name:'Dragon horn',finish:'Lacquer',bind:headJoint,color:bone});
    // Ear, mane and beard.
    kit.add(lock([[...H(-.050,.040,s*.082),.020,.010],[...H(-.120,.052,s*.140),.030,.009],[...H(-.215,.075,s*.170),0,0]],{sides:10,steps:12,edge:.3,out:()=>U}),{name:'Dragon ear',finish:'Skin',bind:headJoint,color:q=>mix3(night,teal,ease(.09,.17,Math.abs(dot3(sub3(q,O),S))))});
    for(let i=0;i<13;i++){
      const a=.15+2.45*i/12,y=Math.cos(a),z=s*Math.sin(a),long=.20+.07*Math.sin(i*2.3),curl=.05*Math.sin(i*1.7),from=[-.055,.015+.078*y,.078*z],mid=[-.055-.55*long,.015+(.078+.45*long)*y+.02,(.085+.42*long)*z],end=[-.055-1.15*long,.015+(.078+.36*long)*y+curl+.03,(.085+.38*long)*z];
      kit.add(lock([[...H(...from),.020,.011],[...H(...mix3(from,mid,.55)),.026,.011],[...H(...mid),.018,.007],[...H(...end),0,0]],{sides:9,steps:15,edge:.35,out:()=>add3(mix3([0,0,0],U,y),S,z)}),{name:'Dragon mane',finish:'Hair',bind:headJoint,color:q=>mix3([22,46,72],foam,ease(.05,.30,Math.hypot(...sub3(q,O))))});
    }
    for(let i=0;i<4;i++){const x=.03+.05*i,l=.075+.02*(i%2);kit.add(lock([[...J(x,-.028,s*(.040-.006*i)),.011,.008],[...J(x-.02,-.028-l*.6,s*(.050-.004*i)),.012,.007],[...J(x-.06,-.028-l,s*(.048-.004*i)),0,0]],{sides:8,steps:10,edge:.3,out:()=>S}),{name:'Dragon beard',finish:'Hair',bind:jaw,color:q=>mix3([30,70,92],foam,ease(.10,.22,Math.hypot(...sub3(q,J(.08,0,0)))))})}
    return [];
  });
  // Whiskers trail behind on three joints each.
  both(s=>{
    const line=[[.292,.018,.050,.0085],[.335,.050,.115,.0075],[.300,.105,.185,.0065],[.200,.130,.235,.0055],[.090,.095,.275,.0045],[-.010,.110,.330,.0032],[-.095,.165,.375,.0005]].map(([x,y,z,r])=>[...H(x,y,s*z),r]),word=s<0?'left':'right',ids=[];
    for(const [i,k] of [[0,0],[1,2],[2,4]])ids.push(kit.joint(`Dragon ${word} whisker ${i+1}`,i?ids[i-1]:headJoint,line[k].slice(0,3),{axis:2}));
    const reach=line.map((q,i)=>line.slice(1,i+1).reduce((sum,r,k)=>sum+Math.hypot(...sub3(r.slice(0,3),line[k].slice(0,3))),0)),place=q=>{let best=0,far=Infinity;line.forEach((r,i)=>{const d=Math.hypot(...sub3(q,r.slice(0,3)));if(d<far){far=d;best=i}});return best};
    kit.add(tube(line,{sides:8,steps:54}),{name:'Dragon whisker',finish:'Hair',bind:q=>{const i=place(q);return i<2?ids[0]:i<4?[ids[1],ease(1.5,3,i)]:[ids[2],ease(3.5,5,i)]},color:q=>mix3(gold,foam,ease(0,reach.at(-1),reach[place(q)]))});return [];
  });
  // ---- Legs. The one nearest to her holds the pearl. ----
  const leg=(u,sideways,name,reach,pearl)=>{
    const [c,t,up,side,r]=at(u),bind=hold(u),s=sideways,hip=add3(c,side,s*r*.55),knee=add3(add3(add3(c,side,s*r*(1.7+reach)),up,-r*.7),t,-r*.9),foot=add3(add3(add3(c,side,s*r*(1.9+1.5*reach)),up,-r*2.1),t,r*.7),toes=unit3(sub3(foot,knee)),wide=unit3(cross3(toes,up));
    const shape=[{shape:'limb',path:[[...hip,r*.50],[...mix3(hip,knee,.6),r*.40],[...knee,r*.27],[...mix3(knee,foot,.6),r*.21],[...foot,r*.23]]}],claws=[];
    for(let i=0;i<4;i++){
      const a=i<3?(i-1)*.62:Math.PI,out=unit3(add3(mix3([0,0,0],toes,i<3?.85:.5),wide,Math.sin(a)*.9+(i<3?0:0))),spread=i<3?out:unit3(add3(mix3([0,0,0],toes,-.6),up,-.7)),mid=add3(foot,spread,r*.55),tip=add3(add3(foot,spread,r*.86),up,-r*.22);
      shape.push({shape:'limb',path:[[...foot,r*.17],[...mid,r*.13],[...tip,r*.10]],blend:r*.08});claws.push([tip,add3(add3(tip,spread,r*.34),up,-r*.42)]);
    }
    kit.add(skin(shape,{cell:.0092}),{name,finish:'Lacquer',bind,color:q=>{const d=dot3(sub3(q,c),up)/r,n=.5+.5*Math.sin(q[0]*210)*Math.sin(q[1]*190+q[2]*160);return mix3(mix3(deep,[50,48,108],.65*n),teal,.35*ease(-1.4,-2.2,d))}});
    for(const [from,to] of claws)kit.add(tube([[...from,r*.095],[...add3(mix3(from,to,.5),up,r*.05),r*.07],[...to,.0006]],{sides:8,steps:7}),{name:'Dragon claw',finish:'Lacquer',bind,color:ivory});
    for(let i=0;i<3;i++)kit.add(lock([[...add3(knee,up,r*.1*i),r*.16,r*.07],[...add3(add3(knee,side,s*r*(.35+.1*i)),up,r*(.25+.25*i)),r*.14,r*.05],[...add3(add3(knee,side,s*r*(.75+.2*i)),up,r*(.55+.45*i)),0,0]],{sides:8,steps:9,edge:.3,out:()=>t}),{name:'Dragon tuft',finish:'Hair',bind,color:q=>mix3([24,60,84],teal,ease(0,1,Math.hypot(...sub3(q,knee))/r))});
    if(!pearl)return;
    const heart=add3(add3(foot,toes,r*.55),up,-r*.62),size=r*.60;
    kit.add(skin([{shape:'ellipsoid',at:heart,size:[size,size,size]}],{cell:.0085}),{name:'Dragon pearl',finish:'Glow',bind,color:q=>{const d=unit3(sub3(q,heart));return mix3([255,250,226],[255,186,120],ease(-.2,.9,Math.hypot(d[0]+.45,d[1]-.5)*.6))}});
    for(let i=0;i<5;i++){const a=i*1.256,out=[Math.cos(a),.35,Math.sin(a)],from=add3(heart,out,size*.72);kit.add(lock([[...from,size*.42,size*.2],[...add3(add3(from,out,size*.5),[0,1,0],size*.7),size*.34,size*.14],[...add3(add3(from,out,size*.35),[0,1,0],size*(1.7+.4*(i%2))),0,0]],{sides:9,steps:12,edge:.2,out:()=>out}),{name:'Pearl flame',finish:'Glass',bind,color:q=>mix3([255,196,110],[244,92,60],ease(0,2.2,(q[1]-heart[1])/size))})}
  };
  leg(.795,1,'Dragon foreleg',.35,true);leg(.775,-1,'Dragon foreleg',.15,false);leg(.375,1,'Dragon hind leg',.1,false);leg(.355,-1,'Dragon hind leg',.3,false);
  // The tail ends in a brush of its own.
  for(let i=0;i<9;i++){const u=.055+.008*i,[c,t,up,side,r]=at(u),a=i*2.4,out=add3(mix3([0,0,0],up,Math.cos(a)),side,Math.sin(a)),l=.12+.03*(i%3);kit.add(lock([[...add3(c,out,r*.7),.010,.006],[...add3(add3(c,out,r+l*.5),t,-l*.4),.015,.006],[...add3(add3(c,out,r+l*.7),t,-l*1.2),0,0]],{sides:8,steps:10,edge:.3,out:()=>out}),{name:'Dragon tail flame',finish:'Hair',bind:hold(u),color:q=>mix3([24,60,84],foam,ease(.02,l,Math.hypot(...sub3(q,c))))})}

  const model=kit.build('Ink dragon'),{rig}=model.levels[0],id=name=>rig.joints.findIndex(j=>j[0]===name);model.levels[0].look='Anime';
  const turnTo=(name,axis,keys)=>{const {track,at:slot}=axisTrack(rig,id(name),axis,true);setTrack(track,slot,keys,'Flow')};
  // Two takes with the figurine's own names, so they play with hers.
  rig.clip='Idle';
  swayChain(rig,id('Dragon tail 1'),{axis:2,degrees:2.2,lag:9,growth:1.10});swayChain(rig,id('Dragon tail 1'),{axis:1,degrees:3.0,lag:9,growth:1.08,offset:20});
  swayChain(rig,id('Dragon neck 1'),{axis:2,degrees:1.5,lag:9,growth:1.10,offset:10});swayChain(rig,id('Dragon neck 1'),{axis:1,degrees:2.2,lag:9,growth:1.05,offset:35});
  turnTo('Dragon jaw',0,[[0,0],[50,3],[90,-2]]);
  addClip(rig,null,'Flourish');
  swayChain(rig,id('Dragon tail 1'),{axis:2,degrees:3.6,lag:8,growth:1.10,cycles:2});swayChain(rig,id('Dragon tail 1'),{axis:1,degrees:4.4,lag:8,growth:1.08,offset:20,cycles:2});
  swayChain(rig,id('Dragon neck 1'),{axis:2,degrees:2.6,lag:8,growth:1.12,offset:10});swayChain(rig,id('Dragon neck 1'),{axis:1,degrees:3.6,lag:8,growth:1.08,offset:35});
  turnTo('Dragon jaw',0,[[0,0],[22,8],[40,-14],[62,-16],[80,4],[100,0]]);
  switchClip(rig,null,0);
  return model;
}
function inkStorm(){
  const scene=combine(inkFigurine(),inkDragon()),base=scene.levels[0];
  base.name='Ink Storm';base.look='Studio';base.view=[-.10,.04];return scene;
}
// Carve and color the hide at the finest level: one height for every point.
function stormScales(model){
  const {levels,positions:p,paint}=model,cage=levels[0],fine=levels.at(-1),total=fine.count??model.weights.length,name=cage.partNames.indexOf('Dragon body');
  if(name<0)throw Error('There is no dragon here.');
  const {at,row}=dragonSpine(),{labels}=meshIslands(model),uv=new Float32Array(2*total).fill(NaN),spots=Array.from({length:601},(_,i)=>at(i/600)),facing=new Float32Array(p.length);
  // Points of the cage look up their place on the spine. The search starts
  // near the last answer, because neighbors follow each other in the file.
  let near=0;
  const far=(q,i)=>{const [c]=spots[i];return (q[0]-c[0])**2+(q[1]-c[1])**2+(q[2]-c[2])**2};
  for(let v=0;v<cage.count;v++)if(labels[v]===name){
    const q=[p[3*v],p[3*v+1],p[3*v+2]];let best=near;
    if(far(q,near)>.03)for(let i=0;i<=600;i+=6)if(far(q,i)<far(q,best))best=i;
    for(let step=1;step;){step=0;for(const i of [best-1,best+1,best-4,best+4])if(i>=0&&i<=600&&far(q,i)<far(q,best)){best=i;step=1}}
    near=best;const [c,t,up,side]=spots[best],d=sub3(q,c);
    uv[2*v]=clamp01(best/600+dot3(d,t)/5.6);uv[2*v+1]=(Math.atan2(-dot3(d,side),dot3(d,up))/(2*Math.PI)+1)%1;
  }
  // Every later point lies between two earlier ones.
  for(let l=1;l<levels.length;l++){
    const {parents}=levels[l];
    for(let v=levels[l-1].count,j=0;v<levels[l].count;v++,j+=2){
      const a=parents[j],b=parents[j+1];if(labels[v]!==name)continue;
      let x=uv[2*a+1],y=uv[2*b+1];if(Math.abs(x-y)>.5)x<y?x++:y++;
      uv[2*v]=(uv[2*a]+uv[2*b])/2;uv[2*v+1]=(x+y)/2%1;
    }
  }
  normals({p,faces:fine.faces},facing);let carved=0;
  for(let v=0;v<total;v++)if(labels[v]===name){
    const u=uv[2*v],w=row(u),h=hide(w,uv[2*v+1]),r=at(u)[4],lift=.075*r*(h-.5)*ease(.004,.03,u),c=hideColor(w,uv[2*v+1],h);
    for(let k=0;k<3;k++){p[3*v+k]+=lift*facing[3*v+k];paint[4*v+k]=c[k]}
    carved++;
  }
  return carved;
}
