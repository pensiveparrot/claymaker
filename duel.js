'use strict';
// Dragon Duel: two original profiles. Every ridge, tooth and spark is a closed
// surface of its own. Build directly into the final buffers, without welding.
function dragonDuel(){
  const pieces=[];
  for(const side of [1,-1]){
    const fire=side===1,skin=fire?[194,62,38]:[38,132,155],dark=fire?[107,32,37]:[24,63,99];
    const light=fire?[252,143,53]:[93,213,210],horn=fire?[255,204,118]:[186,245,255];
    const eye=[255,243,143],black=[25,18,33],ivory=[255,235,193];
    // Endpoints in profile, depth, transverse radius, depth radius, tint,
    // tip taper, bowed center line, and a relative tessellation budget.
    function shape(x0,y0,x1,y1,z,r,d,color,taper=0,bow=0,weight=1){
      pieces.push({side,x0,y0,x1,y1,z,r,d,color,taper,bow,weight});
    }
    // Neck, throat and overlapping plates.
    shape(-.68,-.65,-.59,.25,-.03,.205,.16,skin,0,.11,12);
    shape(-.60,-.62,-.47,.10,.025,.092,.128,light,0,.078,5);
    for(let i=0;i<7;i++){
      const y=-.47+i*.076,x=-.63-.09*Math.cos(3*y);
      shape(x-.036,y+.04,x+.135,y-.05,.113,.052,.053,i%2?skin:dark,-.32,.008,2);
      shape(x-.06,y+.02,x-.23,y+.12,.002,.049,.047,light,.95,-.018);
    }
    // Skull, sweeping upper muzzle, separated lower jaw and dark mouth.
    shape(-.79,.155,-.37,.156,0,.189,.172,skin,0,0,14);
    shape(-.59,.16,-.206,.135,0,.088,.104,skin,0,-.023,8);
    shape(-.323,.135,-.192,.155,0,.062,.106,light,0,.008,3);
    shape(-.55,.034,-.26,-.138,0,.05,.08,skin,0,-.021,5);
    shape(-.536,.056,-.27,-.112,.035,.025,.068,dark,0,-.016,2);
    shape(-.62,.095,-.39,.058,.085,.072,.078,skin,0,0,4);
    for(let i=0;i<6;i++){
      const x=-.261-i*.036;
      shape(x,.095,x-.013,.017-(i===0?.043:0),.051,.013,.017,ivory,.95,-.004);
      if(i<4)shape(x-.05,-.109+i*.022,x-.037,-.042+i*.021,.04,.011,.014,ivory,.95);
    }
    // Crest and swept horns. The two silhouettes differ above the brow.
    for(let i=0;i<4;i++){
      const x=-.68+i*.067;
      shape(x,.27,x-.148,.43+.045*i,.008,.05,.05,dark,.95,-.02,2);
    }
    shape(-.625,.287,-1,fire?.54:.46,.052,.075,.066,horn,.98,.065,5);
    shape(-.645,.208,-.98,.32,.08,.057,.04,light,.98,.048,3);
    shape(-.628,.29,-.784,fire?.48:.59,.087,.052,.044,light,.95,.035,3);
    for(let i=0;i<3;i++)shape(-.615,.16-i*.037,-.855,.195-i*.073,.13,.039,.042,i===1?light:dark,.88,-.012,2);
    // Eyes, pupils, brow, nostrils and cheek scales on both sides.
    for(const sign of [-1,1]){
      shape(-.59,.211,-.405,.16,.137*sign,.062,.034,dark,0,-.005,3);
      shape(-.562,.201,-.435,.17,.164*sign,.039,.024,eye,0,-.004,3);
      shape(-.48,.154,-.488,.217,.186*sign,.012,.008,black,0,0,2);
      shape(-.482,.195,-.467,.195,.195*sign,.008,.005,ivory);
      shape(-.67,.29,-.389,.173,.144*sign,.043,.037,light,.58,.012,4);
      shape(-.29,.154,-.228,.174,.093*sign,.016,.011,black,0,.003);
      for(let i=0;i<4;i++)shape(-.65+i*.041,.102,-.61+i*.041,.069,.157*sign,.016,.012,light,.38);
    }
    // Opposing jets and flying embers.
    for(let i=-1;i<=1;i++)shape(-.236,.008+i*.013,.014,.008+i*.054,.013*i,.024,.024,i?light:horn,.35,i*.034,3);
    for(let i=0;i<9;i++){
      const x=-.025-.145*Math.sin(i*2.3)**2,y=(i%2?1:-1)*(.11+.021*i);
      shape(x,y,x+.021,y-Math.sign(y)*.045,.02,.008,.009,i%2?light:horn,.7);
    }
  }
  // Allocate the remaining budget by weight. Never round up beyond the cap.
  const sides=16,limit=65538,total=pieces.reduce((s,p)=>s+p.weight,0);
  let rings=Math.floor((limit-2*pieces.length)/sides),remaining=total;
  const points=2*pieces.length+rings*sides;
  const positions=new Float32Array(points*3),paint=new Uint8Array(points*4);
  const faces=new Uint32Array((points-2*pieces.length)*6);
  const circle=Array.from({length:sides},(_,j)=>{
    const angle=j*2*Math.PI/sides;
    return [Math.cos(angle),Math.sin(angle)];
  });
  let v=0,f=0;
  for(const part of pieces){
    const {side,x0,y0,x1,y1,z,r,d,color,taper,bow,weight}=part;
    const rows=Math.floor(rings*weight/remaining);rings-=rows;remaining-=weight;
    const dx=x1-x0,dy=y1-y0,len=Math.hypot(dx,dy),start=v;
    function triangle(a,b,c){faces[f++]=a;faces[f++]=side===1?b:c;faces[f++]=side===1?c:b}
    for(let i=0;i<=rows+1;i++){
      const pole=i===0||i===rows+1,t=i/(rows+1),a=2*t-1;
      const radius=pole?0:Math.sqrt(1-a*a)*(1-taper*a),curve=4*t*(1-t)*bow;
      for(let j=0;j<(pole?1:sides);j++){
        const h=curve+r*radius*circle[j][0];
        positions[3*v]=side*(x0+t*dx-dy*h/len);positions[3*v+1]=y0+t*dy+dx*h/len;
        positions[3*v+2]=z+d*radius*circle[j][1];
        for(let k=0;k<3;k++)paint[4*v+k]=color[k];paint[4*v+3]=255;v++;
      }
    }
    for(let j=0;j<sides;j++){
      let b=start+1+j,c=start+1+(j+1)%sides;
      triangle(start,c,b);
      for(let i=1;i<rows;i++,b+=sides,c+=sides){triangle(b,c,b+sides);triangle(c,c+sides,b+sides)}
      triangle(b,c,v-1);
    }
  }
  return atLevel({positions,weights:new Float32Array(points),paint,levels:[{count:points,faces,name:'Dragon Duel'}]},0);
}
