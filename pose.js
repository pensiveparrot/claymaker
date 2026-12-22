'use strict';
// Gather once, then reuse a dense workspace for slider changes. Only the
// active cage needs normals, but the operation includes hidden fine detail.
function partPose(mesh,id){
  const patch=islandPatch(mesh,id),ids=islandPatch(mesh,id,mesh.levels.length-1).vertices;
  const positions=new Float32Array(ids.length*3),weights=new Float32Array(ids.length);
  for(let i=0;i<ids.length;i++){
    const v=ids[i];weights[i]=mesh.weights[v];
    for(let k=0;k<3;k++)positions[3*i+k]=mesh.positions[3*v+k];
  }
  const source={positions,weights},working={positions:positions.slice(),weights};
  function write(out){
    for(let i=0;i<ids.length;i++){
      const j=3*ids[i];
      for(let k=0;k<3;k++)out[j+k]=working.positions[3*i+k];
    }
  }
  return {source,working,write,patch};
}
// Keep a fixed pivot and source while previewing, so moving a slider back to
// its starting value does not accumulate rounding errors across the sculpt.
function selectionCenter({positions,weights}){
  const center=[0,0,0];let total=0;
  for(let i=0;i<weights.length;i++){
    const influence=1-weights[i];
    total+=influence;
    for(let k=0;k<3;k++)center[k]+=positions[3*i+k]*influence;
  }
  return total?center.map(x=>x/total):null;
}
function transformPoints(source,out,origin,move,angles,factors){
  const {positions,weights}=source;
  const radians=angles.map(a=>a*Math.PI/180);
  const trig=w=>radians.flatMap(a=>[Math.cos(a*w),Math.sin(a*w)]);
  const full=trig(1);
  for(let v=0;v<weights.length;v++){
    const i=3*v,w=1-weights[v];
    if(!w)continue;
    // Interpolate the rotation itself, rather than collapsing partially masked
    // points toward the axis when the requested angle approaches 180 degrees.
    const [cx,sx,cy,sy,cz,sz]=w===1?full:trig(w);
    const x=(positions[i]-origin[0])*(1+(factors[0]-1)*w);
    const y=(positions[i+1]-origin[1])*(1+(factors[1]-1)*w);
    const z=(positions[i+2]-origin[2])*(1+(factors[2]-1)*w);
    const y1=y*cx-z*sx,z1=y*sx+z*cx;
    const x2=x*cy+z1*sy,z2=z1*cy-x*sy;
    out[i]=x2*cz-y1*sz+origin[0]+move[0]*w;
    out[i+1]=x2*sz+y1*cz+origin[1]+move[1]*w;
    out[i+2]=z2+origin[2]+move[2]*w;
  }
}
