'use strict';
// A mannequin with known joints. `arm` is the angle below the horizontal.
function person({arm=45,head=1,legs=.47,gap=.055,cell=.012,skirt=false,sleeves=false}={}){
  const a=arm*Math.PI/180,shoulder=[.105,.8,0],way=[Math.cos(a),-Math.sin(a)],at=d=>[shoulder[0]+.015+way[0]*d,shoulder[1]+way[1]*d,0];
  const truth={Hips:[0,legs+.05,0],Chest:[0,.68,0],Neck:[0,.83,0],Head:[0,.88,0],'Left arm':at(0),'Left forearm':at(.17),'Left hand':at(.31),
    'Left thigh':[gap,legs+.02,0],'Left shin':[gap+.004,legs*.53,.004],'Left foot':[gap+.006,legs*.1,-.004]};
  const parts=[{shape:'limb',path:[[0,legs+.03,0,.075],[0,.6,0,.068],[0,.72,0,.082],[0,.79,0,.06]]},{shape:'limb',blend:.02,path:[[0,.78,0,.036],[0,.87,0,.03]]},
    {shape:'ellipsoid',at:[0,.88+.06*head,.006],size:[.055*head,.07*head,.062*head],blend:.015}];
  for(const s of [1,-1]){
    const m=q=>[s*q[0],q[1],q[2]],row=(q,r)=>[...m(q),r];
    if(sleeves)parts.push({shape:'limb',path:[row([.06,.785,0],.044),row(at(.05),.046),row(at(.16),.056)]});
    parts.push({shape:'limb',blend:.02,path:[row([.06,.785,0],.036),row(at(.03),.034),row(at(.17),.026),row(at(.3),.018),row(at(.36),.022),row(at(.41),.012)]});
    parts.push({shape:'limb',blend:.015,path:[row([gap-.002,legs+.03,0],.052),row([gap,legs*.86,0],.043),row([gap+.004,legs*.53,.004],.036),row([gap+.006,legs*.3,-.004],.034),row([gap+.006,legs*.1,-.004],.022)]});
    parts.push({shape:'limb',blend:.012,path:[row([gap+.006,.028,-.02],.022),row([gap+.008,.022,.05],.02),row([gap+.01,.014,.085],.012)]});
  }
  if(skirt)parts.push({shape:'cone',from:[0,.56,0],to:[0,.3,0],r1:.08,r2:.15,blend:.02});
  for(const [k,v] of Object.entries(truth))if(k.startsWith('Left'))truth[k.replace('Left','Right')]=[-v[0],v[1],v[2]];
  const {p,faces}=skin(parts,{cell});
  return {model:singleLevel(Float32Array.from(p),new Float32Array(p.length/3),Uint32Array.from(faces)),truth};
}
