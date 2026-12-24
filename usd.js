'use strict';
// Universal Scene Description as text (.usda), the scene format shared by
// Blender, Houdini, Maya, Unreal and Omniverse. Parts become meshes under one
// root, each with its points, triangles, normals and one color per point. A
// finish becomes a UsdPreviewSurface material that reads those colors. A rig
// becomes a UsdSkel skeleton that the meshes are bound to, with one animation
// per clip and one blend shape per layer that a clip moves.
// The text form is written. Text, binary (.usdc) and packages (.usdz) are read.

// A prim name may hold letters, digits and underscores, and starts with no digit.
function usdName(text,fallback){
  const s=String(text||'').normalize('NFKD').replace(/[^A-Za-z0-9_]+/g,'_').replace(/^_+|_+$/g,'')||fallback;
  return /^[0-9]/.test(s)?'_'+s:s;
}
// Text between quotes, as the bytes of UTF-8: the writer below stores one byte per character.
const usdQuote=text=>'"'+String.fromCharCode(...new TextEncoder().encode(String(text).replace(/[\\"]/g,'\\$&'))).replace(/[\x00-\x1f]/g,c=>'\\x'+c.charCodeAt(0).toString(16).padStart(2,'0'))+'"';
// The first line of notes in every scene ClayMaker writes. The reader knows its own files by it.
const USD_SIGNATURE='Written by ClayMaker';
// A rig as UsdSkel holds it: every joint by its path, the place it is bound
// at, two joints for every point, a turn for every joint at every frame of
// every clip, and the layers that a clip moves.
function usdBones(model,rig,scale,center){
  validateRig(rig,model.weights.length);
  const {joints,hinges,parentWeights}=rig,count=model.p.length/3,total=joints.length;
  // A joint's path is its name under its parent's path. The name is plain and no
  // other joint has it, since some programs know a bone by its name alone.
  const paths=[],taken=new Set;
  joints.forEach(([name,parent],i)=>{
    const plain=usdName(name,'Joint_'+(i+1));
    let unique=plain;for(let n=2;taken.has(unique);n++)unique=plain+'_'+n;
    taken.add(unique);paths.push((parent<0?'':paths[parent]+'/')+unique);
  });
  const places=joints.map(([,,x,y],i)=>[x*scale+center[0],y*scale+center[1],(hinges?.[i]?.[1]??0)*scale+center[2]]);
  // One joint, or a joint and its parent with shares that add up to one.
  const ids=new Uint8Array(2*count),shares=new Float64Array(2*count);
  let v=0;
  for(const [end,id] of activeRuns(rig.runs,count))for(;v<end;v++){
    const w=hinges?.[id][2]?Math.fround(hingeWeight(model.p,3*v,joints[id],hinges[id],parentWeights)):1;
    if(!w){ids[2*v]=joints[id][1];shares[2*v]=1;continue}
    ids[2*v]=id;shares[2*v]=w;
    if(w<1){ids[2*v+1]=joints[id][1];shares[2*v+1]=1-w}
  }
  for(;v<count;v++)shares[2*v]=1;
  // The turn of every joint at every frame, as w x y z. Neighbors stay on one
  // side, so that a player turns the short way between two frames.
  function turns(moving){
    const q=new Float64Array(121*4*total);
    moving.joints.forEach((joint,i)=>{
      const axis=moving.hinges?.[i]?.[0]??2,extras=moving.turns?.[i];
      for(let f=0;f<=120;f++){
        const half=jointAngle(joint,f)*Math.PI/360;
        let r=[0,0,0,Math.cos(half)];r[axis]=Math.sin(half);
        for(let k=(extras?.length??0)-1;k>=0;k--){
          const h=trackAngle(extras[k],f,1)*Math.PI/360,s=Math.sin(h),c=Math.cos(h),t=[0,0,0];t[extras[k][0]]=s;
          const [x,y,z,w]=r;
          r=[c*x+t[0]*w+t[1]*z-t[2]*y,c*y-t[0]*z+t[1]*w+t[2]*x,c*z+t[0]*y-t[1]*x+t[2]*w,c*w-t[0]*x-t[1]*y-t[2]*z];
        }
        const at=4*(f*total+i),before=at-4*total;
        const flip=f&&r[3]*q[before]+r[0]*q[before+1]+r[1]*q[before+2]+r[2]*q[before+3]<0?-1:1;
        q[at]=flip*r[3];q[at+1]=flip*r[0];q[at+2]=flip*r[1];q[at+3]=flip*r[2];
      }
    });
    return q;
  }
  // Every layer that any clip moves, in layer order, as offsets at its full strength.
  const all=model.levels[0].layers,moved=new Set;
  if(all)for(const layer of activePulses(model,count)||[])moved.add(all.indexOf(layer));
  for(const {pulses} of rig.clips||[])for(const [i] of pulses)if(all?.[i]&&all[i].restoreAmount===undefined&&all[i].delta[0]<count)moved.add(i);
  const order=[...moved].sort((a,b)=>a-b),layers=order.map(i=>all[i]),named=new Set;
  const peakOf=k=>layers[k].pulse??rig.clips.find(c=>c.pulses.some(q=>q[0]===order[k])).pulses.find(q=>q[0]===order[k])[1];
  const shapes=layers.map((layer,k)=>{
    const plain=usdName(layer.name,'Shape_'+(k+1));let name=plain;for(let n=2;named.has(name);n++)name=plain+'_'+n;
    named.add(name);
    let length=0;while(length<layer.delta.length&&layer.delta[length]<count)length+=4;
    return {name,full:(peakOf(k)[1]-layer.amount)*scale,delta:layer.delta,length};
  });
  // How far a clip pushes a layer at a frame. Clips may push one layer to different strengths.
  const share=(k,pulse,frame)=>{
    if(!pulse)return 0;
    const [peak,target,start,end,keys]=pulse,full=peakOf(k)[1]-layers[k].amount;
    return (pulse===peakOf(k)||!full?1:(target-layers[k].amount)/full)*pulseWeight(peak,frame,start,end,keys);
  };
  const clips=[{title:rig.clip||'Sway',turns:turns(rig),pulse:k=>layers[k].pulse},...(rig.clips||[]).map(stored=>{
    const copy={...rig,joints:joints.map(j=>j.slice(0,4).concat(0))},pulses=new Map(stored.pulses);applyClip(copy,null,stored);
    return {title:stored.name,turns:turns(copy),pulse:k=>pulses.get(order[k])};
  })];
  const titles=new Set;
  clips.forEach((clip,c)=>{
    const plain=usdName(clip.title,'Clip_'+(c+1));let name=plain;for(let n=2;titles.has(name);n++)name=plain+'_'+n;
    titles.add(name);clip.name=name;
  });
  return {paths,places,ids,shares,shapes,share,clips};
}
// USD as a package: the scene as text and the paint as a picture, for phones
// and for every program that draws no point colors.
function writeUSDZ(model,baseColor){
  const atlas=paintAtlas(model,baseColor),name=usdName(model.levels[0].name,'Sculpt');
  return storedZip([{name:name+'.usda',bytes:writeUSDA(model,baseColor,{...atlas,file:name+'.png'})},{name:name+'.png',bytes:writePNG(atlas.width,atlas.height,atlas.rgb)}]);
}
// `picture` is the paint as an atlas with the name of its file: then every
// corner says where it lies in the picture, and the looks read their color there.
function writeUSDA(model,baseColor,picture=null){
  const {p,faces,levels,paint}=model,base=levels[0],{partNames,finishes,rig}=base,{scale,center}=base.source??{scale:1,center:[0,0,0]};
  const root=usdName(base.name,'Sculpt'),normal=new Float32Array(p.length);normals(model,normal);
  const bones=rig?usdBones(model,rig,scale,center):null;
  // Room for the whole text at once: a place in the picture for every corner takes 24 bytes more.
  const out=textWriter(118*p.length/3+(picture?34:10)*faces.length+8192),tone=new Float64Array(256);
  for(let i=0;i<256;i++){const c=i/255;tone[i]=c<=.04045?c/12.92:((c+.055)/1.055)**2.4}
  // A scene with a skeleton says how long its clips run: four seconds at thirty frames.
  out.text(`#usda 1.0\n(\n    defaultPrim = "${root}"\n    doc = "${USD_SIGNATURE}"\n${bones?'    endTimeCode = 120\n    framesPerSecond = 30\n':''}    metersPerUnit = 1\n${bones?'    startTimeCode = 0\n    timeCodesPerSecond = 30\n':''}    upAxis = "Y"\n)\n\ndef ${bones?'SkelRoot':'Xform'} "${root}" (\n    kind = "component"\n)\n{\n`);
  // Lists break into lines of eight, so the file stays readable and no line grows without end.
  const list=(label,count,each,note='',pad='        ')=>{
    out.text(`${pad}${label} = [`);
    for(let i=0;i<count;i++){if(i)out.text(i%8?', ':',\n    '+pad);each(i)}
    out.text(']'+note+'\n');
  };
  const perPoint=' (\n            interpolation = "vertex"\n        )',perJoint=' (\n            elementSize = 2\n            interpolation = "vertex"\n        )';
  const used=new Set,taken=new Set(bones?['Looks','Skeleton']:['Looks']),place=new Uint32Array(p.length/3);
  // The points of each shape, sorted once by the part they belong to.
  const labels=bones?.shapes.length&&(partNames||finishes)?meshIslands(model).labels:null;
  const moved=bones?.shapes.map(({delta,length})=>{
    const byPart=new Map;
    for(let i=0;i<length;i+=4){const id=labels?labels[delta[i]]:0;byPart.get(id)?.push(i)??byPart.set(id,[i])}
    return byPart;
  });
  function part(name,title,finish,vertices,offsets,id=0){
    let unique=name;for(let n=2;taken.has(unique);n++)unique=name+'_'+n;
    taken.add(unique);used.add(finish);
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],count=vertices?vertices.length:p.length/3,at=i=>vertices?vertices[i]:i;
    for(let i=0;i<count;i++)for(let k=0,v=3*at(i);k<3;k++){const x=p[v+k]*scale+center[k];if(x<lo[k])lo[k]=x;if(x>hi[k])hi[k]=x}
    if(vertices)vertices.forEach((v,i)=>{place[v]=i});
    out.text(`    def Mesh "${unique}" (\n        prepend apiSchemas = ["MaterialBindingAPI"${bones?', "SkelBindingAPI"':''}]\n    )\n    {\n`);
    out.text(`        float3[] extent = [(${lo.join(', ')}), (${hi.join(', ')})]\n`);
    const triangles=offsets?offsets.length:faces.length/3;
    list('int[] faceVertexCounts',triangles,()=>out.text('3'));
    list('int[] faceVertexIndices',3*triangles,i=>{const corner=offsets?offsets[i/3|0]+i%3:i;out.whole(vertices?place[faces[corner]]:faces[corner])});
    out.text(`        rel material:binding = </${root}/Looks/${finish}>\n`);
    list('normal3f[] normals',count,i=>{const v=3*at(i);out.text('(');out.fixed(normal[v],5);out.text(', ');out.fixed(normal[v+1],5);out.text(', ');out.fixed(normal[v+2],5);out.text(')')},perPoint);
    list('point3f[] points',count,i=>{const v=3*at(i);out.text('(');out.decimal(p[v],scale,center[0]);out.text(', ');out.decimal(p[v+1],scale,center[1]);out.text(', ');out.decimal(p[v+2],scale,center[2]);out.text(')')});
    // Colors are stored as light, not as screen values: USD's display color is linear.
    list('color3f[] primvars:displayColor',count,i=>{
      const v=4*at(i),a=paint[v+3];out.text('(');
      for(let k=0;k<3;k++){if(k)out.text(', ');out.fixed(tone[Math.min(255,Math.round(paint[v+k]+baseColor[k]*(255-a)))],6)}
      out.text(')');
    },perPoint);
    if(picture)list('texCoord2f[] primvars:st',3*triangles,i=>{
      // The middle of a dot, counted from the lower left as USD does.
      const k=i%3,t=(offsets?offsets[i/3|0]:i-k)/3;
      out.text('(');out.fixed((picture.across(t)+.5+Number(k===1))/picture.width,6);out.text(', ');out.fixed(1-(picture.down(t)+.5+Number(k===2))/picture.height,6);out.text(')');
    },' (\n            interpolation = "faceVarying"\n        )');
    if(bones){
      list('int[] primvars:skel:jointIndices',2*count,i=>out.whole(bones.ids[2*at(i>>1)+(i&1)]),perJoint);
      list('float[] primvars:skel:jointWeights',2*count,i=>out.text(String(bones.shares[2*at(i>>1)+(i&1)])),perJoint);
    }
    const own=bones?bones.shapes.map((shape,k)=>[shape,moved[k].get(id)]).filter(([,entries])=>entries):[];
    if(own.length){
      out.text(`        uniform token[] skel:blendShapes = [${own.map(([shape])=>`"${shape.name}"`).join(', ')}]\n`);
      out.text(`        rel skel:blendShapeTargets = [${own.map(([shape])=>`</${root}/${unique}/${shape.name}>`).join(', ')}]\n`);
    }
    if(bones)out.text(`        rel skel:skeleton = </${root}/Skeleton>\n`);
    out.text(`        uniform token subdivisionScheme = "none"\n`);
    if(title&&title!==unique)out.text(`        custom string userProperties:name = ${usdQuote(title)}\n`);
    for(const [{name,full,delta},entries] of own){
      out.text(`\n        def BlendShape "${name}"\n        {\n`);
      list('uniform vector3f[] offsets',entries.length,i=>{const e=entries[i];out.text('(');for(let k=1;k<4;k++){if(k>1)out.text(', ');out.text(String(Math.fround(full*delta[e+k])))}out.text(')')},'','            ');
      list('uniform int[] pointIndices',entries.length,i=>out.whole(vertices?place[delta[entries[i]]]:delta[entries[i]]),'','            ');
      out.text('        }\n');
    }
    out.text('    }\n\n');
  }
  const {groups}=meshIslands(model);
  if(partNames||finishes)groups.forEach((_,id)=>{
    const {vertices,offsets}=islandPatch(model,id);if(!offsets.length)return;
    const title=partNames?.[id]||'Part '+(id+1);
    part(usdName(title,'Part_'+(id+1)),title,finishes?.[id]??'Matte',vertices,offsets,id);
  });
  else part('Mesh','','Matte',null,null);
  if(bones){
    const {paths,places,shapes,clips}=bones,total=paths.length,row=([x,y,z])=>out.text(`( (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 1, 0), (${x}, ${y}, ${z}, 1) )`);
    const tokens=(label,names,pad)=>list(label,names.length,i=>out.text(`"${names[i]}"`),'',pad);
    out.text('    def Skeleton "Skeleton" (\n        prepend apiSchemas = ["SkelBindingAPI"]\n    )\n    {\n');
    // Every joint is bound where it stands, unturned. At rest it sits at that place seen from its parent.
    list('uniform matrix4d[] bindTransforms',total,i=>row(places[i]));
    tokens('uniform token[] joints',paths,'        ');
    const apart=i=>{const parent=rig.joints[i][1];return parent<0?places[i]:places[i].map((v,k)=>v-places[parent][k])};
    list('uniform matrix4d[] restTransforms',total,i=>row(apart(i)));
    out.text(`        rel skel:animationSource = </${root}/Skeleton/${clips[0].name}>\n`);
    // One animation per clip, the one on screen first. Only that one plays in another program.
    for(const clip of clips){
      const pad='            ';
      out.text(`\n        def SkelAnimation "${clip.name}"\n        {\n`);
      if(shapes.length){
        tokens('uniform token[] blendShapes',shapes.map(shape=>shape.name),pad);
        out.text(`${pad}float[] blendShapeWeights.timeSamples = {\n`);
        for(let f=0;f<=120;f++)out.text(`${pad}    ${f}: [${shapes.map((_,k)=>String(Math.fround(bones.share(k,clip.pulse(k),f)))).join(', ')}],\n`);
        out.text(`${pad}}\n`);
      }
      tokens('uniform token[] joints',paths,pad);
      out.text(`${pad}quatf[] rotations.timeSamples = {\n`);
      for(let f=0;f<=120;f++){
        out.text(`${pad}    ${f}: [`);
        for(let i=0;i<total;i++){
          const q=4*(f*total+i);if(i)out.text(', ');
          out.text('(');for(let k=0;k<4;k++){if(k)out.text(', ');out.fixed(clip.turns[q+k],7)}out.text(')');
        }
        out.text('],\n');
      }
      out.text(`${pad}}\n`);
      list('half3[] scales',total,()=>out.text('(1, 1, 1)'),'',pad);
      list('float3[] translations',total,i=>out.text(`(${apart(i).join(', ')})`),'',pad);
      if(clip.title!==clip.name)out.text(`${pad}custom string userProperties:name = ${usdQuote(clip.title)}\n`);
      out.text('        }\n');
    }
    out.text('    }\n\n');
  }
  out.text('    def Scope "Looks"\n    {\n');
  for(const finish of PART_FINISHES){
    if(!used.has(finish))continue;
    const [metal,rough]=GLTF_MATERIALS[finish],at=`</${root}/Looks/${finish}`,color=picture?'rgb':'result';
    out.text(`        def Material "${finish}"\n        {\n            token outputs:surface.connect = ${at}/Surface.outputs:surface>\n\n            def Shader "Surface"\n            {\n                uniform token info:id = "UsdPreviewSurface"\n`);
    out.text(`                color3f inputs:diffuseColor.connect = ${at}/Color.outputs:${color}>\n`);
    if(finish==='Glow')out.text(`                color3f inputs:emissiveColor.connect = ${at}/Color.outputs:${color}>\n`);
    if(finish==='Lacquer')out.text('                float inputs:clearcoat = 1\n                float inputs:clearcoatRoughness = 0.05\n');
    out.text(`                float inputs:metallic = ${metal}\n`);
    if(finish==='Glass')out.text('                float inputs:opacity = 0.35\n');
    out.text(`                float inputs:roughness = ${rough}\n                token outputs:surface\n            }\n\n`);
    if(picture){
      out.text(`            def Shader "Color"\n            {\n                uniform token info:id = "UsdUVTexture"\n                asset inputs:file = @${picture.file}@\n                token inputs:sourceColorSpace = "sRGB"\n                float2 inputs:st.connect = ${at}/Place.outputs:result>\n                token inputs:wrapS = "clamp"\n                token inputs:wrapT = "clamp"\n                float3 outputs:rgb\n            }\n\n`);
      out.text(`            def Shader "Place"\n            {\n                uniform token info:id = "UsdPrimvarReader_float2"\n                string inputs:varname = "st"\n                float2 outputs:result\n            }\n        }\n\n`);
    }else out.text(`            def Shader "Color"\n            {\n                uniform token info:id = "UsdPrimvarReader_float3"\n                string inputs:varname = "displayColor"\n                float3 outputs:result\n            }\n        }\n\n`);
  }
  out.text('    }\n}\n');
  return out.done();
}

// ---- Reading ----------------------------------------------------------
// USD comes as text (.usda), packed in binary (.usdc, and most .usd), or as a
// package of files (.usdz). Each file becomes the same tree of prims, and one
// composer turns the trees into a model. `companions` are other files the
// scene builds on, by name.
function importUSD(data,companions={}){
  const starts=(bytes,text)=>[...text].every((c,i)=>bytes[i]===c.charCodeAt(0));
  let files=companions;
  // One file as a tree of prims: text, binary, or the scene of a package.
  function open(bytes,first=false){
    if(starts(bytes,'PK')){
      const pack=usdPackage(bytes),scene=pack.files[pack.first];
      if(!/\.usd[ac]?$/i.test(pack.first))throw Error(`This USD package starts with "${pack.first}", not with a scene.`);
      if(!scene.stored)throw Error('This USD package is compressed. A .usdz has to store its files as they are: save it again with a USD program.');
      if(starts(scene.bytes,'PK'))throw Error('This USD package holds another package where its scene should be.');
      // The other files of the package are at hand for what the scene builds on.
      if(first){files={...companions};for(const name in pack.files)if(pack.files[name].stored)files[name]=pack.files[name].bytes}
      bytes=scene.bytes;
    }
    if(starts(bytes,'PXR-USDC'))return usdCrate(bytes);
    if(!starts(bytes,'#usda')&&!(bytes[0]===239&&bytes[1]===187&&bytes[2]===191&&bytes[3]===35))throw Error('Expected a USD file: as text it starts with #usda, in binary with PXR-USDC.');
    return usdText(bytes);
  }
  // Up, unit and signature are the scene's own. USD converts none of them for the files it builds on.
  const root=open(asBytes(data),true),{upZ,meters}=root;
  // 4 x 4 matrices as USD writes them: a point is a row and stands on the left.
  const identity=()=>[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  const times=(a,b)=>{const m=new Array(16);for(let r=0;r<4;r++)for(let c=0;c<4;c++)m[4*r+c]=a[4*r]*b[c]+a[4*r+1]*b[4+c]+a[4*r+2]*b[8+c]+a[4*r+3]*b[12+c];return m};
  function turn(axis,degrees){
    const a=degrees*Math.PI/180,c=Math.cos(a),s=Math.sin(a),m=identity(),i=(axis+1)%3,j=(axis+2)%3;
    m[5*i]=c;m[4*i+j]=s;m[4*j+i]=-s;m[5*j]=c;return m;
  }
  function inverse(m){
    // Affine: the turn-and-size block inverts by cofactors, the shift follows.
    const [a,b,c,,d,e,f,,g,h,k]=m,det=a*(e*k-f*h)-b*(d*k-f*g)+c*(d*h-e*g);
    if(!det)throw Error('A transform in this USD scene flattens the model and cannot be undone.');
    const r=[(e*k-f*h)/det,(c*h-b*k)/det,(b*f-c*e)/det,0,(f*g-d*k)/det,(a*k-c*g)/det,(c*d-a*f)/det,0,(d*h-e*g)/det,(b*g-a*h)/det,(a*e-b*d)/det,0,0,0,0,1];
    for(let col=0;col<3;col++)r[12+col]=-(m[12]*r[col]+m[13]*r[4+col]+m[14]*r[8+col]);
    return r;
  }
  function opMatrix(name,v){
    const kind=name.split(':')[1];
    if(!v)return identity();
    if(kind==='translate'){const m=identity();m[12]=v[0];m[13]=v[1];m[14]=v[2];return m}
    if(kind==='scale'){const m=identity();m[0]=v[0];m[5]=v[1]??v[0];m[10]=v[2]??v[0];return m}
    if(kind==='transform'){if(v.length!==16)throw Error('A transform in this USD scene does not have sixteen numbers.');return Array.from(v)}
    if(kind==='orient'){
      const [w,x,y,z]=v,n=Math.hypot(w,x,y,z)||1,a=w/n,b=x/n,c=y/n,d=z/n;
      return [1-2*(c*c+d*d),2*(b*c+a*d),2*(b*d-a*c),0,2*(b*c-a*d),1-2*(b*b+d*d),2*(c*d+a*b),0,2*(b*d+a*c),2*(c*d-a*b),1-2*(b*b+c*c),0,0,0,0,1];
    }
    const order=/^rotate([XYZ]{1,3})$/.exec(kind);
    if(!order)return identity();
    // rotateXYZ turns about X first, then Y, then Z.
    let m=identity();
    [...order[1]].forEach((letter,i)=>{m=times(m,turn('XYZ'.indexOf(letter),v[order[1].length>1?'XYZ'.indexOf(letter):0]))});
    return m;
  }
  let mesh=meshBuilder('USD'),names=[],firsts=[],looks=[];const notes=[];
  // `loose` is the second try at a file whose prims only adjust another file: then they are read as they stand.
  let meshes=0,sums=null,broken=0,loose=false,boned=false,dangling=0,scattered=0,shapes=[];
  // ---- Other files the scene builds on: companions given with it, or files of the same package. ----
  const layers=new Map,missing=new Set,foreign=new Set;
  function layerOf(asset){
    const tidy=asset.replace(/\\/g,'/').replace(/^(\.\/)+/,''),name=tidy.split('/').pop();
    if(layers.has(name))return layers.get(name);
    layers.set(name,null);
    // MaterialX, Alembic and the like: USD programs read them through plug-ins. Here they stay behind.
    if(!/\.usd[acz]?$/i.test(name)){foreign.add(name);return null}
    const key=files[tidy]!==undefined?tidy:files[name]!==undefined?name:Object.keys(files).find(other=>other.split('/').pop()===name);
    if(key===undefined){missing.add(name);return null}
    let layer;
    // A mistake in a companion names that file, so its line number means something.
    try{layer=open(asBytes(files[key]))}catch(error){throw Error(`${name}: ${error.message}`)}
    layers.set(name,layer);
    return layer;
  }
  // A file and the layers under it, strongest first.
  const stackOf=layer=>{
    if(layer.stack)return layer.stack;
    const stack=layer.stack=[layer];
    for(const asset of layer.under){const under=layerOf(asset);if(under)for(const one of stackOf(under))if(!stack.includes(one))stack.push(one)}
    return stack;
  };
  const lookup=(layer,path)=>{const found=[];for(const one of stackOf(layer)){const spec=one.byPath.get(path);if(spec)found.push(spec)}return found};
  // Where a link leads: the prim named by its path, or the default prim of that file. Nothing when the file was not given.
  const target=link=>{const layer=layerOf(link.asset);return layer?lookup(layer,link.path||'/'+(layer.start||layer.roots[0]?.name||'')):null};
  // ---- The scene: every prim put together from what it builds on. ----
  // The strongest word counts: the prim itself, then what it inherits, its chosen
  // variants, the prims it refers to, here or in another file, and last what it specializes.
  function choose(source,choices,seen){
    if(seen.has(source))return;
    seen.add(source);
    for(const key in source.meta.variants)choices[key]??=source.meta.variants[key];
    for(const kind of ['inherits','refs'])for(const path of source.meta[kind]??[])for(const to of lookup(source.layer,path))choose(to,choices,seen);
    for(const link of source.meta.links??[])for(const to of target(link)??[])choose(to,choices,seen);
    for(const path of source.meta.specializes??[])for(const to of lookup(source.layer,path))choose(to,choices,seen);
  }
  function gather(source,choices,parts){
    // A prim met twice adds nothing: files and prims may name each other in a circle.
    if(parts.includes(source))return;
    parts.push(source);
    const follow=found=>{if(!found)return;if(!found.length)dangling++;for(const to of found)gather(to,choices,parts)};
    // A class nobody wrote is no mistake: pipelines leave such hooks for later.
    for(const path of source.meta.inherits??[])for(const to of lookup(source.layer,path))gather(to,choices,parts);
    for(const set of source.sets){
      const chosen=set.variants.find(v=>v.name===choices[set.name]);
      if(!chosen)continue;
      for(const key in chosen.meta.variants)choices[key]??=chosen.meta.variants[key];
      gather(chosen,choices,parts);
    }
    for(const path of source.meta.refs??[])follow(lookup(source.layer,path));
    for(const link of source.meta.links??[])follow(target(link));
    for(const path of source.meta.specializes??[])for(const to of lookup(source.layer,path))gather(to,choices,parts);
  }
  // Everything a prim is put together from, strongest first.
  const partsOf=specs=>{
    const choices={},parts=[],seen=new Set;
    for(const spec of specs)choose(spec,choices,seen);
    for(const spec of specs)gather(spec,choices,parts);
    return parts;
  };
  // The prims a path leads to below a prim: children by name, level by level.
  function descend(kids,names){
    let group=kids.get(names[0]);
    for(let i=1;group&&i<names.length;i++){
      const next=[];
      for(const part of partsOf(group))for(const child of part.children)if(child.name===names[i]&&child.kind!=='class')next.push(child);
      group=next.length?next:undefined;
    }
    return group&&(loose||group.some(spec=>spec.kind==='def'))?group:undefined;
  }
  // `path` is where the prim stands in the finished scene.
  function compose(specs,parent,shown,depth,path){
    if(depth>48)throw Error('Prims of this USD file build on each other in a circle.');
    const parts=partsOf(specs);
    const holder=key=>{for(const part of parts)if(part.props[key]!==undefined)return part},pick=key=>holder(key)?.props[key],note=key=>{for(const part of parts)if(part.meta[key]!==undefined)return part.meta[key]};
    // A long list is read by the file that holds it.
    const list=key=>{const part=holder(key);return part&&part.layer.read(part.props[key])};
    const type=parts.find(part=>part.type)?.type??'';
    const hidden=!shown||note('active')==='false'||pick('visibility')==='invisible'||pick('purpose')==='guide'||pick('purpose')==='proxy';
    // Local placement: the first op named is applied last.
    let local=identity(),reset=false;
    for(const entry of pick('xformOpOrder')||[]){
      if(entry==='!resetXformStack!'){reset=true;continue}
      const undo=entry.startsWith('!invert!'),op=undo?entry.slice(8):entry,m=opMatrix(op,pick(op));
      local=times(undo?inverse(m):m,local);
    }
    const world=reset?local:times(local,parent);
    if(type==='Mesh'&&!hidden){
      const own={points:list('points'),faceVertexIndices:list('faceVertexIndices'),faceVertexCounts:list('faceVertexCounts'),
        'primvars:displayColor':list('primvars:displayColor'),'primvars:displayColor:indices':list('primvars:displayColor:indices'),spread:pick('spread'),orientation:pick('orientation'),look:pick('look')};
      if(own.points&&own.faceVertexIndices)addMesh(note('title')||pick('userProperties:name')||specs[0].name,own,world);else broken++;
    }
    // A solid has no points of its own: its sizes say it all.
    if(USD_SOLIDS.includes(type)&&!hidden)addMesh(note('title')||pick('userProperties:name')||specs[0].name,{...usdSolid(type,pick),'primvars:displayColor':list('primvars:displayColor'),look:pick('look')},world);
    if(USD_SHAPES.includes(type)&&!hidden)shapes.push(type);
    if(type==='Skeleton'||type==='SkelAnimation')boned=true;
    // Children by name. One stands in the scene when any of its sources defines it:
    // an "over" alone only adjusts a prim that is kept somewhere else.
    const kids=new Map;
    for(const part of parts)for(const child of part.children){
      if(child.kind==='class')continue;
      if(!kids.has(child.name))kids.set(child.name,[]);
      kids.get(child.name).push(child);
    }
    if(type==='PointInstancer'){
      // Scattered copies: each takes one of the shapes kept below this prim, sized, turned and moved.
      // The shapes themselves never stand in the scene.
      if(hidden)return;
      const spots=list('positions'),turns=list('orientationsf')??list('orientations'),sizes=list('scales'),picks=list('protoIndices'),tags=list('ids'),off=new Set(list('invisibleIds')??[]);
      // Their paths are written as the file that holds the list sees them.
      const home=holder('prototypes')?.path,kept=(pick('prototypes')||[]).map(to=>{
        const below=home&&to.startsWith(home+'/')?to.slice(home.length+1):to.startsWith(path+'/')?to.slice(path.length+1):'';
        return below?descend(kids,below.split('/')):undefined;
      });
      if(!spots||!picks||!kept.some(Boolean)){scattered++;return}
      let lost=false;
      for(let i=0;i<picks.length&&3*i+2<spots.length;i++){
        const group=kept[picks[i]];
        if(!group){lost=true;continue}
        if(off.has(tags&&i<tags.length?tags[i]:i))continue;
        let m=identity();
        if(sizes&&3*i+2<sizes.length){m[0]=sizes[3*i];m[5]=sizes[3*i+1];m[10]=sizes[3*i+2]}
        if(turns&&4*i+3<turns.length)m=times(m,opMatrix('xformOp:orient',turns.subarray(4*i,4*i+4)));
        const move=identity();move[12]=spots[3*i];move[13]=spots[3*i+1];move[14]=spots[3*i+2];
        compose(group,times(times(m,move),world),true,depth+1,path+'/'+group[0].name);
      }
      if(lost)scattered++;
      return;
    }
    for(const [name,group] of kids)if(loose||group.some(child=>child.kind==='def'))compose(group,world,!hidden,depth+1,path+'/'+name);
  }
  function addMesh(title,own,m){
    const points=own.points,ids=own.faceVertexIndices,counts=own.faceVertexCounts,first=mesh.count,count=points.length/3;
    // A mesh that cannot be drawn is left out, and the import says so. The others still open.
    let sound=points.length>=9&&points.length%3===0&&!!counts,needed=0;
    if(sound){for(let f=0;f<counts.length;f++)needed+=counts[f]>=0?counts[f]:Infinity;sound=needed<=ids.length}
    if(sound)for(let i=0;i<needed;i++){const v=ids[i];if(!(v>=0&&v<count&&Number.isInteger(v))){sound=false;break}}
    if(!sound){broken++;return}
    for(let i=0;i<points.length;i+=3){
      const x=points[i],y=points[i+1],z=points[i+2];
      let a=(x*m[0]+y*m[4]+z*m[8]+m[12])*meters,b=(x*m[1]+y*m[5]+z*m[9]+m[13])*meters,c=(x*m[2]+y*m[6]+z*m[10]+m[14])*meters;
      // Z up becomes Y up: a quarter turn about X.
      if(upZ)[b,c]=[c,-b];
      mesh.point(a,b,c,' '+(i/3+1)+' of '+title);
    }
    // A mirrored placement or a left-handed mesh lists its corners the other way round.
    const det=m[0]*(m[5]*m[10]-m[6]*m[9])-m[1]*(m[4]*m[10]-m[6]*m[8])+m[2]*(m[4]*m[9]-m[5]*m[8]),flip=(own.orientation==='leftHanded')!==(det<0);
    names.push(title);firsts.push(mesh.faceCount);looks.push(own.look||'');meshes++;
    const ring=[];let corner=0,total=0;
    for(let f=0;f<counts.length;f++){
      const size=counts[f];ring.length=0;
      for(let k=0;k<size;k++)ring.push(first+ids[corner+(flip?size-1-k:k)]);
      corner+=size;total+=size;
      if(size<3){mesh.skip();continue}
      mesh.polygon(ring,' '+(f+1)+' of '+title,true);
    }
    // Colors are light in USD. Paint wants screen values.
    const colors=own['primvars:displayColor'],picks=own['primvars:displayColor:indices'];
    if(!colors||colors.length<3)return;
    const values=picks?picks.length:colors.length/3,spread=own.spread||(values===count?'vertex':values===1?'constant':values===counts.length?'uniform':values===total?'faceVarying':'');
    const screen=c=>{c=Math.min(1,Math.max(0,c));return 255*(c<=.0031308?12.92*c:1.055*c**(1/2.4)-.055)},tint=(i,k)=>{const j=picks?picks[i]:i;return j>=0&&3*j+2<colors.length?colors[3*j+k]:NaN};
    if(spread==='vertex'||spread==='varying'){for(let i=0;i<count&&i<values;i++)if(tint(i,0)===tint(i,0))mesh.color(screen(tint(i,0)),screen(tint(i,1)),screen(tint(i,2)),1,first+i)}
    else if(spread==='constant'){if(tint(0,0)===tint(0,0))for(let i=0;i<count;i++)mesh.color(screen(tint(0,0)),screen(tint(0,1)),screen(tint(0,2)),1,first+i)}
    else if(spread==='uniform'||spread==='faceVarying'){
      // One color per face or per corner: each point takes the mean of what meets there.
      const sum=new Float64Array(4*count);corner=0;
      for(let f=0;f<counts.length;f++)for(let k=0;k<counts[f];k++,corner++){
        const v=ids[corner],i=spread==='uniform'?f:corner;if(!(v>=0&&v<count)||i>=values||tint(i,0)!==tint(i,0))continue;
        sum[4*v]+=tint(i,0);sum[4*v+1]+=tint(i,1);sum[4*v+2]+=tint(i,2);sum[4*v+3]++;
      }
      for(let v=0;v<count;v++){const n=sum[4*v+3];if(n)mesh.color(screen(sum[4*v]/n),screen(sum[4*v+1]/n),screen(sum[4*v+2]/n),1,first+v)}
      sums=true;
    }
  }
  // The prims at the top, by name, from the scene and the layers under it.
  const tops=new Map;
  for(const layer of stackOf(root))for(const spec of layer.roots){
    if(!tops.has(spec.name))tops.set(spec.name,[]);
    tops.get(spec.name).push(spec);
  }
  const defined=group=>group.some(spec=>spec.kind==='def'),adjusts=[...tops.values()].some(group=>!defined(group)&&group.some(spec=>spec.kind==='over'));
  const scene=()=>{for(const [name,group] of tops)if(defined(group)||loose&&group.some(spec=>spec.kind==='over'))compose(group,identity(),true,0,'/'+name)};
  scene();
  // A layer that only adjusts a scene kept elsewhere still holds its meshes. Better those than nothing.
  if(!meshes&&adjusts){
    loose=true;mesh=meshBuilder('USD');names=[];firsts=[];looks=[];shapes=[];broken=dangling=scattered=0;sums=null;
    scene();
    if(meshes)notes.push('This file only adjusts a scene kept in another file. Its meshes were opened as they stand here.');
  }
  const left=broken?` ${broken} ${broken===1?'mesh was':'meshes were'} left out: ${broken===1?'its':'their'} points and faces are missing or do not fit together.`:'';
  // Files the scene builds on that were not given, by name.
  const others=[...missing],named=others.slice(0,4).join(', ')+(others.length>4?` and ${others.length-4} more`:'');
  const kinds=[...new Set(shapes)].join(', ');
  if(!meshes){
    const why=others.length?`It builds on ${named}: open ${others.length===1?'that file':'those files'} together with it.`:adjusts?'It only adjusts a scene kept in another file.':'';
    // The names of the files go along, so the app can offer to fetch them.
    throw Object.assign(Error((why?'This USD file holds no mesh of its own. '+why:'No USD mesh found.'+(shapes.length?` The scene holds ${shapes.length} ${shapes.length===1?'shape of another kind':'shapes of other kinds'} (${kinds}), which ClayMaker does not read.`:''))+left),{missing:others});
  }
  const model=mesh.finish();
  namePieces(model,names,firsts);
  // ClayMaker's own materials carry the names of its finishes.
  if(looks.some(l=>PART_FINISHES.includes(l)&&l!=='Matte')){
    const {labels,groups}=meshIslands(model),list=new Array(groups.length).fill('');
    for(let i=0,next=0,look='';i<model.faces.length;i+=3){
      while(next<firsts.length&&firsts[next]<=i/3)look=looks[next++];
      const id=labels[model.faces[i]];if(!list[id])list[id]=PART_FINISHES.includes(look)?look:'Matte';
    }
    model.levels[0].finishes=list.map(f=>f||'Matte');
  }
  model.instances=meshes;
  // ClayMaker's own scenes need no joining of split points.
  if(root.doc===USD_SIGNATURE)model.own=true;
  // The files that were not given, by name: the app offers to fetch them.
  if(others.length)model.missing=others;
  if(others.length)notes.push(`This scene builds on ${others.length} other ${others.length===1?'file that was':'files that were'} not given: ${named}. Open ${others.length===1?'it':'them'} together with it to see the whole scene.`);
  if(foreign.size)notes.push(`What is kept in ${[...foreign].slice(0,4).join(', ')}${foreign.size>4?` and ${foreign.size-4} more`:''} was left out: ClayMaker reads USD files only.`);
  if(shapes.length)notes.push(`${shapes.length} ${shapes.length===1?'shape that is not a mesh was':'shapes that are not meshes were'} left out (${kinds}).`);
  if(dangling)notes.push(`${dangling} ${dangling===1?'reference inside the scene leads':'references inside the scene lead'} nowhere.`);
  if(scattered)notes.push(`${scattered} ${scattered===1?'set of scattered copies was':'sets of scattered copies were'} left out.`);
  if(boned)notes.push(root.doc===USD_SIGNATURE?'USD brings back the rest pose. To edit the motion, open the project or the animated GLB.':'The skeleton and its motion were left out. The model opens as its mesh stands in the file.');
  if(sums)notes.push('Colors per face or per corner became one color per point.');
  if(left)notes.push(left.trim());
  if(mesh.crossed)notes.push(`${mesh.crossed} ${mesh.crossed===1?'polygon crosses itself and was':'polygons cross themselves and were'} filled as a fan.`);
  if(notes.length)model.notes=notes;
  return model;
}
// Shapes of USD that are no meshes and cannot become one here. They are counted and named, not read.
const USD_SHAPES=['BasisCurves','NurbsCurves','NurbsPatch','Points','Volume','Cylinder_1','Capsule_1'];
// USD's own solids, and the sizes they are given by.
const USD_SOLIDS=['Sphere','Cube','Cylinder','Cone','Capsule','Plane'],USD_SIZES=new Set(['radius','size','height','width','length']);
// A solid as a mesh: a box, a sheet, or an outline turned about the shape's axis.
// Sizes that are not given are USD's own: a cube of 2, a radius of 1, a height of 2, and Z as the axis.
function usdSolid(type,pick){
  const sized=(key,usual)=>{const v=pick(key);return typeof v==='number'&&v>=0?v:usual},points=[],counts=[],ids=[];
  const axis=Math.max(0,'XYZ'.indexOf(String(pick('axis')??'Z').toUpperCase())),done=()=>({points:Float64Array.from(points),faceVertexCounts:Int32Array.from(counts),faceVertexIndices:Int32Array.from(ids)});
  // Across, across and along: along is the shape's axis, and the order keeps the faces looking outward.
  const put=(u,v,w)=>axis===2?points.push(u,v,w):axis===0?points.push(w,u,v):points.push(v,w,u);
  if(type==='Cube'){
    const h=sized('size',2)/2;
    for(let i=0;i<8;i++)points.push(i&1?h:-h,i&2?h:-h,i&4?h:-h);
    for(const face of [[0,2,3,1],[4,5,7,6],[0,1,5,4],[2,6,7,3],[0,4,6,2],[1,3,7,5]]){counts.push(4);ids.push(...face)}
    return done();
  }
  if(type==='Plane'){
    const w=sized('width',2)/2,l=sized('length',2)/2;
    put(-w,-l,0);put(w,-l,0);put(w,l,0);put(-w,l,0);counts.push(4);ids.push(0,1,2,3);
    return done();
  }
  // The outline from the bottom of the axis to its top: how far out, how far along.
  const capsule=type==='Capsule',r=sized('radius',capsule?.5:1),half=sized('height',capsule?1:2)/2,outline=[],AROUND=48,ARC=12;
  const arc=(from,to,lift)=>{for(let i=from;i<=to;i++){const a=Math.PI/2*i/ARC;outline.push([i===ARC||i===-ARC?0:r*Math.cos(a),lift+r*Math.sin(a)])}};
  if(type==='Sphere')arc(-ARC,ARC,0);
  else if(capsule){arc(-ARC,0,-half);arc(0,ARC,half)}
  else if(type==='Cone')outline.push([0,-half],[r,-half],[0,half]);
  else outline.push([0,-half],[r,-half],[r,half],[0,half]);
  // A ring of points for each step of the outline, a single point where it meets the axis.
  const rings=outline.map(([out,along])=>{
    const first=points.length/3;
    if(!out){put(0,0,along);return [first,1]}
    for(let k=0;k<AROUND;k++){const a=2*Math.PI*k/AROUND;put(out*Math.cos(a),out*Math.sin(a),along)}
    return [first,AROUND];
  });
  for(let j=0;j+1<rings.length;j++){
    const [low,lows]=rings[j],[high,highs]=rings[j+1];
    for(let k=0;k<AROUND;k++){
      const next=(k+1)%AROUND;
      if(lows===1&&highs===1)break;
      if(lows===1){counts.push(3);ids.push(low,high+next,high+k)}
      else if(highs===1){counts.push(3);ids.push(low+k,low+next,high)}
      else{counts.push(4);ids.push(low+k,low+next,high+next,high+k)}
    }
  }
  return done();
}
// Of several USD files opened together, the scene is the one no other builds on.
function usdRootOf(files){
  const names=Object.keys(files),named=new Set;
  for(const name of names){
    let layer;
    try{
      let bytes=asBytes(files[name]);
      if(bytes[0]===80&&bytes[1]===75){const pack=usdPackage(bytes);bytes=pack.files[pack.first].bytes}
      layer=bytes[0]===80&&bytes[1]===88?usdCrate(bytes):usdText(bytes);
    }catch{continue}
    const links=[...layer.under],walk=spec=>{
      for(const link of spec.meta.links??[])links.push(link.asset);
      for(const child of spec.children)walk(child);
      for(const set of spec.sets)for(const variant of set.variants)walk(variant);
    };
    layer.roots.forEach(walk);
    for(const asset of links){const other=asset.replace(/\\/g,'/').split('/').pop();if(other!==name)named.add(other)}
  }
  return names.find(name=>!named.has(name))??names[0];
}

// The text form: prims in braces, properties with values. Long lists of numbers
// are only located here, and read straight from the bytes when the composer asks.
function usdText(bytes){
  const end=bytes.length,byPath=new Map,layer={byPath,roots:[],under:[],upZ:false,meters:.01,start:'',doc:''};
  let at=bytes[0]===239&&bytes[1]===187&&bytes[2]===191?3:0;
  const fail=what=>{let line=1;for(let i=0;i<at&&i<end;i++)if(bytes[i]===10)line++;throw Error(`${what} in USD line ${line}.`)};
  // Skip spaces and comments. With `within`, stay on the current line.
  function blank(within=false){
    for(;at<end;at++){
      const c=bytes[at];
      if(c===35){while(at<end&&bytes[at]!==10)at++;at--;continue}
      if(c===10&&within)return;
      if(c!==32&&c!==9&&c!==13&&c!==10&&c!==59)return;
    }
  }
  // Names may hold colons and dots, and letters of any alphabet.
  const wordByte=c=>c>=48&&c<=58||c>=65&&c<=90||c>=97&&c<=122||c===95||c===46||c===33||c===45||c===43||c>=128;
  function word(){
    const from=at;while(at<end&&wordByte(bytes[at]))at++;
    return String.fromCharCode.apply(null,bytes.subarray(from,at));
  }
  function quoted(){
    const mark=bytes[at],triple=bytes[at+1]===mark&&bytes[at+2]===mark;at+=triple?3:1;
    const from=at;
    for(;at<end;at++){
      if(bytes[at]===92){at++;continue}
      if(bytes[at]===mark&&(!triple||bytes[at+1]===mark&&bytes[at+2]===mark))break;
      if(bytes[at]===10&&!triple)fail('Unclosed text');
    }
    if(at>=end)fail('Unclosed text');
    const text=new TextDecoder().decode(bytes.subarray(from,at)).replace(/\\x([0-9a-fA-F]{2})|\\(.)/g,(_,hex,c)=>hex?String.fromCharCode(parseInt(hex,16)):c==='n'?'\n':c==='t'?'\t':c);
    at+=triple?3:1;return text;
  }
  // What ends the quick walk through a list: its closing bracket, or a sign that could hide one.
  // Those are quotes, a note, a list or dictionary inside, a file name and a path.
  const STOPS=new Uint8Array(256);
  for(const sign of [93,34,39,35,91,123,64,60])STOPS[sign]=1;
  // Jump over one value of any kind: brackets may nest and may hold text.
  function skipValue(){
    blank(true);
    const open=bytes[at];
    if(open===34||open===39){quoted();return}
    if(open===60){while(at<end&&bytes[at]!==62)at++;at++;return}
    if(open===64){at++;while(at<end&&bytes[at]!==64)at++;at++;while(bytes[at]===64)at++;return}
    if(open===91||open===40||open===123){
      let depth=0;
      for(;at<end;at++){
        const c=bytes[at];
        if(c===91){
          // A list of plain numbers ends at the next ]. Points, normals and corners are most of a file,
          // so they are walked with one question per byte. Anything else falls back to the careful way.
          let to=at+1;
          while(to<end&&!STOPS[bytes[to]])to++;
          if(bytes[to]===93){at=to;if(!depth){at++;return}continue}
        }
        if(c===34||c===39){quoted();at--;continue}
        if(c===35){while(at<end&&bytes[at]!==10)at++;continue}
        if(c===64){at++;while(at<end&&bytes[at]!==64)at++;continue}
        if(c===91||c===40||c===123)depth++;
        else if(c===93||c===41||c===125){if(!--depth){at++;return}}
      }
      fail('Unclosed bracket');
    }
    while(at<end&&bytes[at]!==10&&bytes[at]!==40&&bytes[at]!==35&&bytes[at]!==41&&bytes[at]!==44&&bytes[at]!==93&&bytes[at]!==125)at++;
  }
  // Every number up to the bracket that closes the one at `at`.
  function numbers(into=growing(Float64Array,64)){
    let depth=0;
    for(;at<end;){
      const c=bytes[at];
      if(c===91||c===40){depth++;at++;continue}
      if(c===93||c===41){at++;if(!--depth)return into;continue}
      if(c===35){while(at<end&&bytes[at]!==10)at++;continue}
      if(c===45||c===43||c===46||c>=48&&c<=57){
        // Up to fifteen digits and a small exponent are exact this way. The rest goes the slow way.
        const from=at;let negative=false,mantissa=0,digits=0,shift=0,simple=true;
        if(c===45||c===43){negative=c===45;at++}
        if(bytes[at]===105||bytes[at]===73){word();into.push(negative?-Infinity:Infinity);continue}
        for(;at<end;at++){const d=bytes[at];if(d>=48&&d<=57){mantissa=mantissa*10+d-48;if(mantissa||digits)digits++}else break}
        if(bytes[at]===46)for(at++;at<end;at++){const d=bytes[at];if(d>=48&&d<=57){mantissa=mantissa*10+d-48;if(mantissa||digits)digits++;shift--}else break}
        if(bytes[at]===101||bytes[at]===69){
          at++;let sign=1,power=0;if(bytes[at]===45||bytes[at]===43){if(bytes[at]===45)sign=-1;at++}
          for(;at<end&&bytes[at]>=48&&bytes[at]<=57;at++)power=power*10+bytes[at]-48;
          shift+=sign*power;
        }
        if(at===from+(c===45||c===43?1:0))fail('Unreadable number');
        if(digits>15||shift>22||shift<-22)simple=false;
        // The slow way reads the digits without their sign: the sign is applied once, below.
        const value=simple?(shift<0?mantissa/TENS[-shift]:mantissa*TENS[shift]):Number(String.fromCharCode.apply(null,bytes.subarray(from+(c===45||c===43?1:0),at)));
        into.push(negative?-value:value);continue;
      }
      if(c===105||c===110||c===73||c===78){const w=word().toLowerCase();into.push(w==='inf'?Infinity:NaN);continue}
      if(c===32||c===44||c===10||c===13||c===9){at++;continue}
      fail('Unexpected sign in a list of numbers');
    }
    fail('Unclosed list');
  }
  const numbersOf=()=>{blank(true);if(bytes[at]===91||bytes[at]===40){const list=numbers();return list.data.subarray(0,list.length)}const w=word();return w===''||w==='None'?null:Float64Array.of(Number(w))};
  function texts(){
    blank(true);const list=[];
    if(bytes[at]!==91){if(bytes[at]===34||bytes[at]===39)list.push(quoted());else skipValue();return list}
    for(at++;at<end;){blank();if(bytes[at]===93){at++;return list}if(bytes[at]===44){at++;continue}if(bytes[at]===34||bytes[at]===39)list.push(quoted());else fail('Expected a name')}
    fail('Unclosed list');
  }
  const ascii=(from,to)=>String.fromCharCode.apply(null,bytes.subarray(from,to)),utf8=(from,to)=>new TextDecoder().decode(bytes.subarray(from,to));
  // Text between brackets after a prim, a variant or the file header: only a few entries matter.
  function metadata(top){
    const found={};
    blank();if(bytes[at]!==40)return found;
    for(at++;at<end;){
      blank();
      if(bytes[at]===41){at++;return found}
      if(bytes[at]===34||bytes[at]===39){quoted();continue}
      if(bytes[at]===44){at++;continue}
      if(bytes[at]===60){skipValue();continue}
      let key=word(),taken=false;
      if(['prepend','append','add','delete','reorder'].includes(key)){taken=key==='delete';blank(true);key=word()}
      if(!key)fail('Unexpected sign');
      blank(true);
      if(bytes[at]!==61){continue}
      at++;blank(true);
      if(top&&key==='upAxis')layer.upZ=quoted().toUpperCase()==='Z';
      else if(top&&key==='metersPerUnit'){const v=numbersOf();if(v&&v[0]>0)layer.meters=v[0]}
      else if(top&&key==='subLayers'){const from=at;skipValue();for(const found of utf8(from,at).matchAll(/@+([^@]+)@+/g))layer.under.push(found[1])}
      else if(top&&(key==='doc'||key==='defaultPrim')&&(bytes[at]===34||bytes[at]===39))layer[key==='doc'?'doc':'start']=quoted();
      else if(key==='active'||key==='instanceable')found[key]=word();
      else if(!taken&&(key==='references'||key==='payload'||key==='inherits'||key==='specializes')){
        // What this prim builds on: prims of this file, named by their path, or other files.
        const list=found[key==='inherits'||key==='specializes'?key:'refs']??=[];
        const one=()=>{
          if(bytes[at]===64){
            // Another file, and maybe the path of a prim in it.
            const from=at;skipValue();const link={asset:utf8(from,at).replace(/^@+|@+$/g,''),path:''};
            blank(true);if(bytes[at]===60){const start=++at;while(at<end&&bytes[at]!==62)at++;link.path=ascii(start,at);at++}
            (found.links??=[]).push(link);
          }
          else if(bytes[at]===60){const from=++at;while(at<end&&bytes[at]!==62)at++;list.push(ascii(from,at));at++}
          else skipValue();
          blank(true);if(bytes[at]===40)skipValue();
        };
        if(bytes[at]===91)for(at++;;){blank();if(at>=end)fail('Unclosed list');if(bytes[at]===93){at++;break}if(bytes[at]===44){at++;continue}one()}
        else one();
      }
      else if(key==='variants'&&bytes[at]===123){
        // Which form of the prim is switched on: { string shape = "round" }.
        found.variants={};
        for(at++;at<end;){
          blank();if(bytes[at]===125){at++;break}
          let name=word();for(blank(true);bytes[at]!==61&&at<end&&bytes[at]!==10;blank(true))name=word()||fail('Unexpected sign');
          if(bytes[at]!==61)continue;
          at++;blank(true);if(bytes[at]===34||bytes[at]===39)found.variants[name]=quoted();else skipValue();
        }
      }
      else if(key==='displayName')found.title=quoted();
      else skipValue();
    }
    fail('Unclosed bracket');
  }
  // ---- First the file as a tree of prims. Long lists are only located, not read. ----
  const LISTS=new Set(['points','faceVertexCounts','faceVertexIndices','primvars:displayColor','primvars:displayColor:indices','positions','orientations','orientationsf','scales','protoIndices','ids','invisibleIds']);
  // One path between angle brackets, or a list of them.
  const targets=()=>{
    blank(true);const found=[],one=()=>{const from=++at;while(at<end&&bytes[at]!==62)at++;found.push(ascii(from,at));at++};
    if(bytes[at]===60)one();
    else if(bytes[at]===91)for(at++;at<end;){blank();if(bytes[at]===93){at++;break}if(bytes[at]===60)one();else at++}
    else skipValue();
    return found;
  };
  // "0:" or "0 :" before the first sample of a moving value.
  const firstMoment=()=>{const w=word();if(!w)fail('Expected a time');if(!w.endsWith(':')){blank();if(bytes[at]!==58)fail('Expected : after a time');at++}blank()};
  // Everything between two braces, up to and with the closing one.
  // `path` is the address other prims may build on, and is missing inside a variant. `plain` is where the prim stands in any case.
  function inside(path,plain){
    const props={},children=[],sets=[],moved=new Set;
    for(;;){
      blank();
      if(at>=end)fail('Unclosed prim');
      if(bytes[at]===125){at++;return {props,children,sets}}
      const first=word();
      if(first==='def'||first==='over'||first==='class'){children.push(prim(first,path,plain));continue}
      if(first==='variantSet'){
        blank(true);if(bytes[at]!==34)fail('Expected the name of a variant set');
        const set={name:quoted(),variants:[]};blank(true);if(bytes[at]===61)at++;
        blank();if(bytes[at]!==123)fail('Expected { after a variant set');
        for(at++;;){
          blank();if(at>=end)fail('Unclosed variant set');
          if(bytes[at]===125){at++;break}
          if(bytes[at]!==34)fail('Expected the name of a variant');
          const name=quoted(),meta=metadata(false);
          blank();if(bytes[at]!==123)fail('Expected { after a variant');
          at++;set.variants.push({name,meta,layer,path:plain,...inside(null,plain)});
        }
        sets.push(set);continue;
      }
      if(first==='reorder'){while(at<end&&bytes[at]!==10)at++;continue}
      if(!first)fail('Unexpected sign');
      // A property: words up to its name, then maybe a value and notes.
      let label=first,kind='',list=false;
      for(;;){
        blank(true);
        if(bytes[at]===91&&bytes[at+1]===93){at+=2;list=true;continue}
        if(bytes[at]===61||bytes[at]===10||at>=end||bytes[at]===40||bytes[at]===125)break;
        const next=word();if(!next)fail('Unexpected sign');
        kind=label;label=next;
      }
      // Points and colors are lists of three numbers each: point3f[], float3[], color3d[] and the like.
      const triples=list&&/3[fdh]?$/.test(kind);
      if(bytes[at]===61){
        at++;blank(true);
        const samples=label.endsWith('.timeSamples'),key=samples?label.slice(0,-12):label;
        // Of a moving value, the first moment is the model, also where a resting value stands beside it.
        const settles=samples||!moved.has(key);
        if(samples&&settles)moved.add(key);
        const value=read=>{
          if(!samples)return read();
          if(bytes[at]!==123)fail('Expected { for time samples');
          const open=at;at++;blank();firstMoment();const v=read();at=open;skipValue();return v;
        };
        if(LISTS.has(key)){
          if(settles&&(triples||key!=='points'&&key!=='primvars:displayColor'))props[key]={at,samples};
          skipValue();
        }
        else if(key==='xformOpOrder')props[key]=texts();
        else if(key.startsWith('xformOp:')){if(settles)props[key]=value(numbersOf);else skipValue()}
        else if(key==='orientation'||key==='purpose'||key==='visibility'||key==='userProperties:name'||key==='axis'){if(settles)props[key]=value(()=>{blank(true);return bytes[at]===34||bytes[at]===39?quoted():(skipValue(),'')});else skipValue()}
        else if(USD_SIZES.has(key)){if(settles){const v=value(numbersOf);if(v&&v.length)props[key]=v[0]}else skipValue()}
        else if(key==='material:binding'){blank(true);if(bytes[at]===60){const from=++at;while(at<end&&bytes[at]!==62)at++;props.look=ascii(from,at).split('/').pop();at++}else skipValue()}
        else if(key==='prototypes')props[key]=targets();
        else skipValue();
        blank(true);
      }
      if(bytes[at]===40){
        // Notes on a property. How a color is spread over the mesh is one of them.
        const from=at;skipValue();
        if(label.replace('.timeSamples','')==='primvars:displayColor'){const m=/interpolation\s*=\s*"(\w+)"/.exec(ascii(from,Math.min(at,from+4000)));if(m)props.spread=m[1]}
      }
    }
  }
  // After def, over or class: an optional type, the name, notes, then the body.
  function prim(kind,parent,above){
    blank(true);const type=bytes[at]===34?'':word();blank(true);
    if(bytes[at]!==34)fail('Expected the name of a prim');
    const name=quoted(),meta=metadata(false);
    blank();if(bytes[at]!==123)fail('Expected { after a prim');
    at++;
    const path=parent===null?null:parent+'/'+name,plain=above+'/'+name,spec={kind,type,name,meta,layer,path:plain,...inside(path,plain)};
    if(path!==null)byPath.set(path,spec);
    return spec;
  }
  layer.read=list=>{
    if(!list)return undefined;
    if(list.value===undefined){
      at=list.at;
      if(list.samples){if(bytes[at]!==123)fail('Expected { for time samples');at++;blank();firstMoment()}
      list.value=numbersOf();
    }
    return list.value??undefined;
  };
  // The header line, the file's notes, then the prims at the top.
  while(at<end&&bytes[at]!==10)at++;
  metadata(true);
  for(;;){
    blank();if(at>=end)break;
    const kind=word();
    if(kind!=='def'&&kind!=='over'&&kind!=='class')fail('Expected def, over or class');
    layer.roots.push(prim(kind,'',''));
  }
  return layer;
}

// ---- Binary USD: the "crate" file (.usdc, and most .usd) ----
// The same scene as the text form, packed: every name once in a table, every prim
// and property as a path with a set of fields, long lists as raw numbers.
// Returns the prims as the text reader builds them, so one composer serves both.
function usdCrate(bytes){
  const fail=text=>{throw Error('Binary USD: '+text+'.')};
  // A damaged file sends the reader past the end of a table sooner or later. That is said in words.
  const guarded=work=>{try{return work()}catch(error){if(error instanceof RangeError||error instanceof TypeError)fail('the file is damaged or ends early');throw error}};
  return guarded(()=>usdCrateTables(bytes,fail,guarded));
}
function usdCrateTables(bytes,fail,guarded){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),end=bytes.length;
  const u32=at=>{if(at<0||at+4>end)fail('the file ends early');return view.getUint32(at,true)};
  // Sizes and places are 64-bit. No file ClayMaker opens needs more than 48 of them.
  const u64=at=>{const high=u32(at+4);if(high>0xffff)fail('a size is beyond belief');return high*4294967296+u32(at)};
  const i64=at=>{const high=view.getInt32(at+4,true);return high*4294967296+u32(at)};
  const version=bytes[8]<<16|bytes[9]<<8|bytes[10],form=[bytes[8],bytes[9],bytes[10]].join('.');
  if(version<0x000400)fail(`it was written in the old form ${form}, from before 2018. Save it again with a current USD program`);
  if(bytes[8]>0)fail(`it is in form ${form}, which is newer than this reader`);
  // LZ4, as USD wraps it: one byte counts the chunks, none means a single block.
  function unpack(from,size,room){
    if(size<1||from+size>end)fail('the file ends early');
    // LZ4 cannot grow a block more than 255 times, whatever a damaged file claims.
    room=Math.min(room,255*size+64);
    const out=new Uint8Array(room);let put=0,at=from+1;
    const block=stop=>{
      while(at<stop){
        const token=bytes[at++];let run=token>>4;
        if(run===15)for(let more=255;more===255&&at<stop;){more=bytes[at++];run+=more}
        if(at+run>stop||put+run>room)fail('a packed block is damaged');
        if(run>24){out.set(bytes.subarray(at,at+run),put);put+=run;at+=run}else for(const last=at+run;at<last;)out[put++]=bytes[at++];
        if(at>=stop)break;
        const back=bytes[at]|bytes[at+1]<<8;at+=2;
        let length=(token&15)+4;
        if((token&15)===15)for(let more=255;more===255&&at<stop;){more=bytes[at++];length+=more}
        let copy=put-back;
        if(!back||copy<0||put+length>room)fail('a packed block is damaged');
        for(const last=put+length;put<last;)out[put++]=out[copy++];
      }
    };
    if(!bytes[from])block(from+size);
    else for(let chunk=bytes[from];chunk>0;chunk--){const stop=at+4+u32(at);at+=4;if(stop>from+size)fail('a packed block is damaged');block(stop);at=stop}
    return out.subarray(0,put);
  }
  // Whole numbers are kept as steps from one to the next, each in as few bytes as it needs.
  function integers(from,size,count,Kind,wide=false){
    const width=wide?8:4,codes=width,values=width+(2*count+7>>3),data=unpack(from,size,values+width*count);
    if(data.length<values)fail('a packed list is damaged');
    const look=new DataView(data.buffer,data.byteOffset,data.byteLength),out=new Kind(count),big=at=>look.getInt32(at+4,true)*4294967296+look.getUint32(at,true);
    const common=wide?big(0):look.getInt32(0,true);
    let at=values,last=0;
    for(let i=0;i<count;i++){
      const code=data[codes+(i>>2)]>>2*(i&3)&3;
      if(!code)last+=common;
      else if(wide){if(code===1){last+=look.getInt16(at,true);at+=2}else if(code===2){last+=look.getInt32(at,true);at+=4}else{last+=big(at);at+=8}}
      else if(code===1){last+=look.getInt8(at);at++}
      else if(code===2){last+=look.getInt16(at,true);at+=2}
      else{last+=look.getInt32(at,true);at+=4}
      if(!wide)last|=0;
      out[i]=last;
    }
    return out;
  }
  // The table of contents, then the six tables it names.
  const sections={};
  {
    const toc=u64(16),count=u64(toc);
    for(let i=0;i<count&&i<64;i++){
      const at=toc+8+32*i;let name='';
      for(let k=0;k<16&&bytes[at+k];k++)name+=String.fromCharCode(bytes[at+k]);
      sections[name]={start:u64(at+16),size:u64(at+24)};
    }
    for(const name of ['TOKENS','STRINGS','FIELDS','FIELDSETS','PATHS','SPECS'])if(!sections[name])fail(`its table of ${name.toLowerCase()} is missing`);
  }
  let at=sections.TOKENS.start;
  const tokens=new TextDecoder().decode(unpack(at+24,u64(at+16),u64(at+8))).split('\0');
  const textCount=u64(sections.STRINGS.start),text=i=>i<textCount?tokens[u32(sections.STRINGS.start+8+4*i)]??'':'';
  at=sections.FIELDS.start;
  const fieldCount=u64(at),fieldNames=integers(at+16,u64(at+8),fieldCount,Uint32Array);
  at+=16+u64(at+8);
  const reps=unpack(at+8,u64(at),8*fieldCount);
  if(reps.length<8*fieldCount)fail('its table of fields is damaged');
  const repView=new DataView(reps.buffer,reps.byteOffset,reps.byteLength);
  at=sections.FIELDSETS.start;
  const fieldSets=integers(at+16,u64(at+8),u64(at),Uint32Array);
  at=sections.PATHS.start;
  const pathCount=u64(at),coded=u64(at+8);at+=16;
  if(pathCount>end||coded>pathCount)fail('its table of paths is damaged');
  const listed=(Kind,count)=>{const size=u64(at),list=integers(at+8,size,count,Kind);at+=8+size;return list};
  const pathIds=listed(Uint32Array,coded),elements=listed(Int32Array,coded),jumps=listed(Int32Array,coded),paths=new Array(pathCount).fill('');
  // The paths are a tree written depth first. A jump says what follows an entry:
  // its first child, its next sibling, both (the sibling that many entries on), or nothing.
  const met=new Uint8Array(coded);
  for(const waiting=[[0,'']];waiting.length;){
    let [i,parent]=waiting.pop();
    for(;;){
      // Each entry is met once. A damaged file must not send the reader in circles.
      if(i>=coded||met[i])fail('its table of paths is damaged');
      met[i]=1;
      const here=i++,token=elements[here],name=tokens[Math.abs(token)]??'';
      const path=parent===''?'/':token<0?parent+'.'+name:'{[.'.includes(name[0])||parent==='/'||parent.endsWith('}')?parent+name:parent+'/'+name;
      if(pathIds[here]<pathCount)paths[pathIds[here]]=path;
      const jump=jumps[here],child=jump>0||jump===-1,sibling=jump>=0;
      if(child&&sibling)waiting.push([here+jump,parent]);
      if(child)parent=path;
      if(!child&&!sibling)break;
    }
  }
  at=sections.SPECS.start;
  const specCount=u64(at);at+=8;
  if(specCount>end)fail('its table of prims is damaged');
  const specPaths=listed(Uint32Array,specCount),specSets=listed(Uint32Array,specCount),specOf=new Map;
  for(let i=0;i<specCount;i++)specOf.set(paths[specPaths[i]],i);
  // What a prim or property says: field name -> where its value is.
  const fieldsOf=path=>{
    const spec=specOf.get(path);if(spec===undefined)return null;
    const found={};
    for(let i=specSets[spec];i<fieldSets.length&&fieldSets[i]!==0xffffffff;i++){const f=fieldSets[i];if(f<fieldCount)found[tokens[fieldNames[f]]]=f}
    return found;
  };
  // ---- Values. Eight bytes each: flags, a type, and the value itself or its place in the file. ----
  const scratch=new DataView(new ArrayBuffer(4)),float=bits=>{scratch.setUint32(0,bits,true);return scratch.getFloat32(0,true)};
  const half=h=>{const e=h>>10&31,m=h&1023,s=h&32768?-1:1;return e===0?s*m/16777216:e===31?(m?NaN:s*Infinity):s*(1+m/1024)*2**(e-15)};
  const BOOL=1,UCHAR=2,INT=3,UINT=4,INT64=5,UINT64=6,HALF=7,FLOAT=8,DOUBLE=9,STRING=10,TOKEN=11,ASSET=12,MATRIX4=15,QUATD=16,QUATH=18,VEC2D=19,VEC3D=23,VEC3H=25,VEC4I=30,
    TOKENS=32,STRINGS=33,PATHS=34,REFERENCES=35,PATHLIST=40,TOKENLIST=41,SPECIFIER=42,VARIABILITY=44,CHOICES=45,SAMPLES=46,PAYLOAD=47,DOUBLES=48,TEXTS=50,VALUE=52,PAYLOADS=55,TIMECODE=56;
  const rep=f=>[repView.getUint32(8*f,true),repView.getUint32(8*f+4,true)];
  const typeOf=r=>r[1]>>>16&255,isList=r=>r[1]>>>31===1,place=r=>(r[1]&65535)*4294967296+r[0];
  // Raw numbers of one kind, copied out because the file does not line them up.
  const raw=(Kind,from,count)=>{const size=Kind.BYTES_PER_ELEMENT*count;if(from+size>end)fail('the file ends early');return new Kind(bytes.buffer.slice(bytes.byteOffset+from,bytes.byteOffset+from+size))};
  const halves=(from,count)=>{const out=new Float32Array(count);for(let i=0;i<count;i++)out[i]=half(view.getUint16(from+2*i,true));return out};
  // A dictionary is stepped over: each entry names a jump to where its value ends.
  const pastDictionary=from=>{
    let to=from+8,left=u64(from);
    if(left>end)fail('a dictionary is damaged');
    for(;left>0;left--){to+=4;const jump=i64(to);if(jump<8||to+jump>end)fail('a dictionary is damaged');to+=jump+8}
    return to;
  };
  function listOp(from,item){
    const head=bytes[from],kept=[[],[],[],[]];let to=from+1;
    // In the file: explicit, added, prepended, appended, deleted, ordered. The last two are stepped over.
    for(const [bit,slot] of [[2,1],[4,2],[32,0],[64,3],[8,-1],[16,-1]])if(head&bit){
      const count=u64(to);to+=8;
      for(let i=0;i<count;i++){const [entry,next]=item(to);to=next;if(slot>=0)kept[slot].push(entry)}
    }
    // In effect: what is put in front, what is set or added, what is put behind.
    return kept.flat();
  }
  const named=list=>to=>[list(u32(to)),to+4];
  const reference=to=>[{asset:text(u32(to)),path:paths[u32(to+4)]??''},pastDictionary(to+24)];
  const payload=to=>[{asset:text(u32(to)),path:paths[u32(to+4)]??''},to+(version>=0x000800?24:8)];
  function value([low,high],depth=0){
    const type=high>>>16&255,inlined=high>>>30&1,from=(high&65535)*4294967296+low;
    if(high>>>31)return list([low,high]);
    if(inlined){
      if(type===BOOL)return low!==0;
      if(type===UCHAR||type===UINT||type===UINT64||type>=SPECIFIER&&type<=VARIABILITY)return low;
      if(type===INT||type===INT64)return low|0;
      if(type===HALF)return half(low&65535);
      if(type===FLOAT||type===DOUBLE||type===TIMECODE)return float(low);
      if(type===STRING)return text(low);
      if(type===TOKEN||type===ASSET)return tokens[low]??'';
      // A matrix that only scales by small whole numbers, a vector of small whole numbers: one byte each.
      if(type===MATRIX4){const m=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];for(let k=0;k<4;k++)m[5*k]=low<<24-8*k>>24;return m}
      if(type>=VEC2D&&type<=VEC4I){const v=new Float64Array(2+(type-VEC2D>>2));for(let k=0;k<v.length;k++)v[k]=low<<24-8*k>>24;return v}
      return undefined;
    }
    if(type===INT64||type===UINT64)return i64(from);
    if(type===DOUBLE||type===TIMECODE)return view.getFloat64(from,true);
    if(type===MATRIX4)return Array.from(raw(Float64Array,from,16));
    if(type>=QUATD&&type<=QUATH){
      // Kept as x, y, z, w. The text form, and the composer, say w first.
      const q=type===QUATD?raw(Float64Array,from,4):type===QUATH?halves(from,4):raw(Float32Array,from,4);
      return Float64Array.of(q[3],q[0],q[1],q[2]);
    }
    if(type>=VEC2D&&type<=VEC4I){
      const size=2+(type-VEC2D>>2),kind=type-VEC2D&3;
      return Float64Array.from(kind===0?raw(Float64Array,from,size):kind===1?raw(Float32Array,from,size):kind===2?halves(from,size):raw(Int32Array,from,size));
    }
    if(type===TOKENLIST||type===PATHLIST||type===TEXTS){
      const count=u64(from),out=[];if(count>end)fail('a list is damaged');
      for(let i=0;i<count;i++){const id=u32(from+8+4*i);out.push(type===TOKENLIST?tokens[id]??'':type===PATHLIST?paths[id]??'':text(id))}
      return out;
    }
    if(type===DOUBLES)return raw(Float64Array,from+8,u64(from));
    if(type===CHOICES){const out={};for(let i=0,count=u64(from);i<count&&i<4096;i++)out[text(u32(from+8+8*i))]=text(u32(from+12+8*i));return out}
    if(type===TOKENS)return listOp(from,named(id=>tokens[id]??''));
    if(type===STRINGS)return listOp(from,named(text));
    if(type===PATHS)return listOp(from,named(id=>paths[id]??''));
    if(type===REFERENCES)return listOp(from,reference);
    if(type===PAYLOADS)return listOp(from,payload);
    if(type===PAYLOAD)return [payload(from)[0]];
    if(type===SAMPLES){const first=firstSample(from);return first&&depth<4?value(first,depth+1):undefined}
    if(type===VALUE&&depth<4)return value([u32(from),u32(from+4)],depth+1);
    return undefined;
  }
  // A moving value: a jump to its times, then a jump to its values, one for each time. The first moment is the model.
  function firstSample(from){
    let to=from+i64(from)+8;
    to+=i64(to);
    return u64(to)?[u32(to+8),u32(to+12)]:null;
  }
  function list(r){
    const type=typeOf(r),packed=r[1]>>>29&1;let from=place(r);
    if(!from)return type===TOKEN||type===STRING||type===ASSET?[]:new Float64Array(0);
    // Before form 0.5 a rank came first, before 0.7 the count had 32 bits.
    if(version<0x000500)from+=4;
    let count;
    if(version<0x000700){count=u32(from);from+=4}else{count=u64(from);from+=8}
    if(count>8*end)fail('a list is damaged');
    const squeezed=packed&&count>=16;
    if(type===INT||type===UINT||type===INT64||type===UINT64){
      const wide=type>=INT64,Kind=type===INT?Int32Array:type===UINT?Uint32Array:Float64Array;
      if(squeezed&&version>=0x000500)return integers(from+8,u64(from),count,Kind,wide);
      if(!wide)return raw(Kind,from,count);
      const out=new Float64Array(count);for(let i=0;i<count;i++)out[i]=i64(from+8*i);return out;
    }
    if(type===HALF||type===FLOAT||type===DOUBLE){
      const plain=()=>type===HALF?halves(from,count):raw(type===FLOAT?Float32Array:Float64Array,from,count);
      if(!squeezed||version<0x000600)return plain();
      // Packed decimals: whole numbers in disguise ("i"), or a short table and an index into it for each ("t").
      const code=bytes[from];
      if(code===105)return Float64Array.from(integers(from+9,u64(from+1),count,Int32Array));
      if(code!==116)fail('a list of decimals is damaged');
      const entries=u32(from+1),width=type===HALF?2:type===FLOAT?4:8;from+=5;
      const table=type===HALF?halves(from,entries):raw(type===FLOAT?Float32Array:Float64Array,from,entries);from+=width*entries;
      const picks=integers(from+8,u64(from),count,Uint32Array),out=new Float64Array(count);
      for(let i=0;i<count;i++)out[i]=table[picks[i]];
      return out;
    }
    if(type>=VEC2D&&type<=VEC4I){
      const size=(2+(type-VEC2D>>2))*count,kind=type-VEC2D&3;
      return kind===0?raw(Float64Array,from,size):kind===1?raw(Float32Array,from,size):kind===2?halves(from,size):raw(Int32Array,from,size);
    }
    if(type===TOKEN||type===STRING||type===ASSET){const out=[];for(let i=0;i<count;i++){const id=u32(from+4*i);out.push(type===STRING?text(id):tokens[id]??'')}return out}
    if(type>=QUATD&&type<=QUATH){
      // Kept as x, y, z, w each. The composer wants w first, as the text form has it.
      const q=type===QUATD?raw(Float64Array,from,4*count):type===QUATH?halves(from,4*count):raw(Float32Array,from,4*count),out=new Float64Array(4*count);
      for(let i=0;i<4*count;i+=4){out[i]=q[i+3];out[i+1]=q[i];out[i+2]=q[i+1];out[i+3]=q[i+2]}
      return out;
    }
    if(type===MATRIX4)return raw(Float64Array,from,16*count);
    if(type===BOOL||type===UCHAR)return raw(Uint8Array,from,count);
    return undefined;
  }
  // ---- The prims, as the text reader builds them. ----
  const LISTS={points:'triples','primvars:displayColor':'triples',faceVertexCounts:'whole',faceVertexIndices:'whole','primvars:displayColor:indices':'whole',
    positions:'triples',scales:'triples',orientations:'turns',orientationsf:'turns',protoIndices:'whole',ids:'whole',invisibleIds:'whole'};
  const fits=(r,kind)=>{const type=typeOf(r);return isList(r)&&(kind==='triples'?type>=VEC3D&&type<=VEC3H:kind==='turns'?type>=QUATD&&type<=QUATH:type>=INT&&type<=UINT64)};
  // Where a prim stands, whatever variant it is written in.
  const plain=path=>path.replace(/\{[^}]*\}/g,'');
  const child=(parent,name)=>parent==='/'||parent.endsWith('}')?parent+name:parent+'/'+name;
  const byPath=new Map,layer={byPath,roots:[],under:[],upZ:false,meters:.01,start:'',doc:''};
  const numbers=v=>typeof v==='number'?Float64Array.of(v):v&&typeof v!=='string'&&v.length!==undefined?v:null;
  function body(path,depth){
    if(depth>200)fail('its prims are nested too deep');
    const f=fieldsOf(path)??{},meta={},props={},children=[],sets=[],get=key=>f[key]===undefined?undefined:value(rep(f[key]));
    if(f.active!==undefined)meta.active=String(get('active'));
    for(const [field,key] of [['references','refs'],['payload','refs']])for(const entry of get(field)??[]){
      if(entry.asset)(meta.links??=[]).push(entry);else if(entry.path)(meta[key]??=[]).push(entry.path);
    }
    for(const [field,key] of [['inheritPaths','inherits'],['specializes','specializes']])for(const to of get(field)??[])if(to)(meta[key]??=[]).push(to);
    const chosen=get('variantSelection');if(chosen&&typeof chosen==='object')meta.variants=chosen;
    const title=get('displayName');if(typeof title==='string'&&title)meta.title=title;
    for(const name of new Set(get('properties')??[])){
      const own=fieldsOf(path+'.'+name);if(!own)continue;
      if(name==='material:binding'){const to=(own.targetPaths===undefined?[]:value(rep(own.targetPaths))??[])[0];if(to)props.look=to.split('/').pop();continue}
      if(name==='prototypes'){const to=own.targetPaths===undefined?null:value(rep(own.targetPaths));if(Array.isArray(to))props[name]=to.map(plain);continue}
      // Of a moving value, the first moment is the model.
      const first=(own.timeSamples!==undefined&&typeOf(rep(own.timeSamples))===SAMPLES?firstSample(place(rep(own.timeSamples))):null)??(own.default===undefined?null:rep(own.default));
      if(!first)continue;
      if(LISTS[name]){if(fits(first,LISTS[name]))props[name]={rep:first}}
      else if(name==='xformOpOrder'){const order=value(first);if(Array.isArray(order))props[name]=order}
      else if(name.startsWith('xformOp:')){const v=numbers(value(first));if(v)props[name]=v}
      else if(name==='orientation'||name==='purpose'||name==='visibility'||name==='userProperties:name'||name==='axis'){const v=value(first);if(typeof v==='string')props[name]=v}
      else if(USD_SIZES.has(name)){const v=value(first);if(typeof v==='number')props[name]=v}
      if(name==='primvars:displayColor'&&own.interpolation!==undefined){const spread=value(rep(own.interpolation));if(typeof spread==='string')props.spread=spread}
    }
    // Each name once: a damaged list must not multiply the work.
    for(const name of new Set(get('primChildren')??[]))children.push(prim(child(path,name),name,depth+1));
    for(const set of new Set(get('variantSetChildren')??[])){
      const variants=[],within=fieldsOf(`${path}{${set}=}`);
      for(const name of new Set(within?.variantChildren===undefined?[]:value(rep(within.variantChildren))??[]))variants.push({name,layer,path:plain(path),...body(`${path}{${set}=${name}}`,depth+1)});
      sets.push({name:set,variants});
    }
    return {meta,props,children,sets};
  }
  function prim(path,name,depth){
    const f=fieldsOf(path)??{},kind=['def','over','class'][f.specifier===undefined?1:value(rep(f.specifier))]??'over';
    const type=f.typeName===undefined?'':value(rep(f.typeName)),spec={kind,type:typeof type==='string'?type:'',name,layer,path:plain(path),...body(path,depth)};
    // Prims inside a variant have no address of their own, as in the text form.
    if(!path.includes('{'))byPath.set(path,spec);
    return spec;
  }
  const top=fieldsOf('/')??{},get=key=>top[key]===undefined?undefined:value(rep(top[key]));
  const up=get('upAxis'),size=get('metersPerUnit'),under=get('subLayers'),doc=get('documentation'),start=get('defaultPrim');
  layer.upZ=typeof up==='string'&&up.toUpperCase()==='Z';
  if(typeof size==='number'&&size>0)layer.meters=size;
  if(Array.isArray(under))layer.under=under.filter(asset=>typeof asset==='string'&&asset);
  if(typeof doc==='string')layer.doc=doc;
  if(typeof start==='string')layer.start=start;
  for(const name of new Set(get('primChildren')??[]))layer.roots.push(prim('/'+name,name,0));
  // Long lists are read when the composer asks for them, and only once.
  layer.read=list=>{if(!list)return undefined;if(list.value===undefined)list.value=guarded(()=>value(list.rep))??null;return list.value??undefined};
  return layer;
}
// A .usdz is a zip that stores its files as they are. The first one is the scene.
function usdPackage(bytes){
  const fail=text=>{throw Error('USD package: '+text+'.')};
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),files={};
  let at=bytes.length-22;
  // The list of files is found from the end of the zip.
  while(at>=0&&at>bytes.length-65600&&view.getUint32(at,true)!==0x06054b50)at--;
  if(at<0||view.getUint32(at,true)!==0x06054b50)fail('its list of files is missing');
  const count=view.getUint16(at+10,true);let first=null;
  at=view.getUint32(at+16,true);
  try{
    for(let i=0;i<count;i++){
      if(view.getUint32(at,true)!==0x02014b50)fail('its list of files is damaged');
      const method=view.getUint16(at+10,true),size=view.getUint32(at+20,true),nameLength=view.getUint16(at+28,true),local=view.getUint32(at+42,true);
      const name=new TextDecoder().decode(bytes.subarray(at+46,at+46+nameLength)),start=local+30+view.getUint16(local+26,true)+view.getUint16(local+28,true);
      if(start+size>bytes.length)fail('it ends early');
      files[name]={stored:method===0,bytes:bytes.subarray(start,start+size)};
      first??=name;
      at+=46+nameLength+view.getUint16(at+30,true)+view.getUint16(at+32,true);
    }
  }catch(error){
    if(error instanceof RangeError)fail('it ends early');
    throw error;
  }
  if(!first)fail('it is empty');
  return {first,files};
}
