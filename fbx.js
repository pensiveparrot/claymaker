'use strict';
// Binary FBX 7.4, for Maya, 3ds Max, MotionBuilder, Cinema 4D, Unity, Unreal
// and everything else that prefers it for characters. Shape, paint, names and
// finishes come from the sculpt. Bones, weights, shape keys and motion come
// from the animated glTF writer, so both files always tell the same story.
// Lengths are centimeters, the one unit that every FBX reader agrees on.
const FBX_SECOND=46186158000n;

// A node is [name, properties, children]. Whole numbers are written as 32-bit
// integers, bigints as 64-bit ones, and fbxReal() marks decimals.
const fbxReal=v=>({real:v});
const FBX_LISTS=[[Float64Array,'d'],[Float32Array,'f'],[Int32Array,'i'],[BigInt64Array,'l']];
function packFBX(nodes){
  let bytes=new Uint8Array(1<<20),view=new DataView(bytes.buffer),at=0;
  const coder=new TextEncoder();
  function room(n){
    if(at+n<=bytes.length)return;
    const next=new Uint8Array(Math.max(2*bytes.length,at+n));next.set(bytes);bytes=next;view=new DataView(bytes.buffer);
  }
  const u32=v=>{room(4);view.setUint32(at,v,true);at+=4};
  const raw=list=>{room(list.length);bytes.set(list,at);at+=list.length};
  const mark=letter=>{room(1);bytes[at++]=letter.charCodeAt(0)};
  function property(v){
    const list=FBX_LISTS.find(([Type])=>v instanceof Type);
    if(list){mark(list[1]);u32(v.length);u32(0);u32(v.byteLength);raw(new Uint8Array(v.buffer,v.byteOffset,v.byteLength))}
    else if(v instanceof Uint8Array){mark('R');u32(v.length);raw(v)}
    else if(typeof v==='string'){const text=coder.encode(v);mark('S');u32(text.length);raw(text)}
    else if(typeof v==='bigint'){mark('L');room(8);view.setBigInt64(at,v,true);at+=8}
    else if(typeof v==='boolean'){mark('C');room(1);bytes[at++]=Number(v)}
    else if(typeof v==='object'){mark('D');room(8);view.setFloat64(at,v.real,true);at+=8}
    else{mark('I');room(4);view.setInt32(at,v,true);at+=4}
  }
  function write([name,properties=[],children=null]){
    const start=at,label=coder.encode(name);
    u32(0);u32(properties.length);u32(0);room(1);bytes[at++]=label.length;raw(label);
    const body=at;for(const v of properties)property(v);
    view.setUint32(start+8,at-body,true);
    if(children){for(const node of children)write(node);room(13);bytes.fill(0,at,at+13);at+=13}
    view.setUint32(start,at,true);
  }
  raw(coder.encode('Kaydara FBX Binary  \0\x1a\0'));u32(7400);
  for(const node of nodes)write(node);
  room(200);bytes.fill(0,at,at+200);at+=13;
  // The closing marks belong to the fixed time and file id in the header.
  raw([0xfa,0xbc,0xab,0x09,0xd0,0xc8,0xd4,0x66,0xb1,0x76,0xfb,0x83,0x1c,0xf7,0x26,0x7e]);at+=4;
  at+=16-at%16;u32(7400);at+=120;raw([0xf8,0x5a,0x8c,0x6a,0xde,0xf5,0xd9,0x7e,0xec,0xe9,0x0c,0xe3,0x75,0x8f,0x29,0x0b]);
  return bytes.slice(0,at).buffer;
}

// One row of a Properties70 block. The type decides how values are stored.
function fbxSetting(name,type,...values){
  const kinds={int:'Integer',enum:'',KTime:'Time',Number:'','double':'Number',ColorRGB:'Color',KString:'',bool:''},animated=/^(Lcl|Number|Color)/.test(type);
  const store=type==='int'||type==='enum'||type==='bool'||type==='KTime'||type==='KString'?v=>v:fbxReal;
  return ['P',[name,type,kinds[type]??'',animated?'A':'',...values.map(store)]];
}
const fbxSettings=(...rows)=>['Properties70',[],rows];

function writeFBX(model,{base}){
  const {p,faces,levels,paint}=model,count=p.length/3,own=levels[0],coord=sourceCoordinates(p,levels),objects=[],links=[];
  let last=1000000n;
  const object=(kind,name,Class,type,children,properties=[])=>{const id=++last;objects.push([kind,[id,name+'\0\x01'+Class,type,...properties],children]);return id};
  const join=(child,parent,property=null)=>links.push(['C',property?['OP',child,parent,property]:['OO',child,parent]]);

  // ---- Materials: one per named part, colored like it ----
  const {labels,groups}=meshIslands(model),parts=groups.length,sums=new Float64Array(4*parts);
  for(let v=0;v<count;v++){const id=labels[v];if(id<0)continue;for(let k=0;k<3;k++)sums[4*id+k]+=flatTone(paint,4*v,k,base);sums[4*id+3]++}
  const rig=own.rig,separate=!rig&&own.partNames?.some(Boolean)&&parts<=512,looks=new Map(),lookOf=new Uint32Array(parts);
  const single=parts>64&&!separate;
  for(let id=0;id<parts;id++){
    const finish=own.finishes?.[id]??'Matte',name=single?finish:own.partNames?.[id]||(parts>1?`Part ${id+1}`:own.name||'Clay'),key=name+'\n'+finish;
    if(!looks.has(key))looks.set(key,{name,finish,sum:[0,0,0,0],index:looks.size});
    const look=looks.get(key);for(let k=0;k<4;k++)look.sum[k]+=sums[4*id+k];lookOf[id]=look.index;
  }
  const materials=[...looks.values()].map(({name,finish,sum})=>{
    const [metal,rough]=GLTF_MATERIALS[finish],color=[0,1,2].map(k=>sum[k]/(255*(sum[3]||1))),shine=100*(1-rough)**2;
    return object('Material',name,'Material','',[['Version',[102]],['ShadingModel',['phong']],['MultiLayer',[0]],fbxSettings(
      fbxSetting('DiffuseColor','ColorRGB',...color),fbxSetting('DiffuseFactor','Number',1),fbxSetting('SpecularColor','ColorRGB',.2,.2,.2),fbxSetting('SpecularFactor','Number',1-rough),
      fbxSetting('Shininess','Number',shine),fbxSetting('ShininessExponent','Number',shine),fbxSetting('ReflectionFactor','Number',metal),
      ...(finish==='Glow'?[fbxSetting('EmissiveColor','ColorRGB',...color),fbxSetting('EmissiveFactor','Number',1)]:[]),
      ...(finish==='Glass'?[fbxSetting('TransparencyFactor','Number',.65),fbxSetting('Opacity','Number',.35)]:[]))]);
  });

  // ---- Surfaces ----
  const facing=new Float32Array(p.length);normals(model,facing);
  // Points `ids` in file order; `offsets` are where their triangles start.
  function surface(name,ids,offsets,where){
    const n=ids?.length??count,corners=new Int32Array(3*(offsets?.length??faces.length/3)),points=new Float64Array(3*n),normal=new Float64Array(3*n),colors=new Float64Array(4*n).fill(1);
    for(let i=0;i<n;i++){
      const v=ids?ids[i]:i,lost=!(facing[3*v]||facing[3*v+1]||facing[3*v+2]);
      for(let k=0;k<3;k++){points[3*i+k]=100*coord(3*v+k);normal[3*i+k]=lost?Number(k===1):facing[3*v+k];colors[4*i+k]=flatTone(paint,4*v,k,base)/255}
    }
    const kinds=new Int32Array(corners.length/3),used=[];
    for(let t=0;t<kinds.length;t++){
      const from=offsets?offsets[t]:3*t,look=lookOf[labels[faces[from]]];let slot=used.indexOf(look);if(slot<0)slot=used.push(look)-1;kinds[t]=slot;
      for(let k=0;k<3;k++){const v=faces[from+k],i=where?where[v]:v;corners[3*t+k]=k===2?~i:i}
    }
    const layer=(kind,typed)=>['LayerElement',[],[['Type',[kind]],['TypedIndex',[typed]]]],same=used.length<2;
    const shape=object('Geometry',name,'Geometry','Mesh',[['GeometryVersion',[124]],['Vertices',[points]],['PolygonVertexIndex',[corners]],
      ['LayerElementNormal',[0],[['Version',[101]],['Name',['']],['MappingInformationType',['ByVertice']],['ReferenceInformationType',['Direct']],['Normals',[normal]]]],
      ['LayerElementColor',[0],[['Version',[101]],['Name',['Paint']],['MappingInformationType',['ByPolygonVertex']],['ReferenceInformationType',['IndexToDirect']],['Colors',[colors]],['ColorIndex',[corners.map(v=>v<0?~v:v)]]]],
      ['LayerElementMaterial',[0],[['Version',[101]],['Name',['']],['MappingInformationType',[same?'AllSame':'ByPolygon']],['ReferenceInformationType',['IndexToDirect']],['Materials',[same?new Int32Array(1):kinds]]]],
      ['Layer',[0],[['Version',[100]],layer('LayerElementNormal',0),layer('LayerElementColor',0),layer('LayerElementMaterial',0)]]]);
    const node=object('Model',name,'Model','Mesh',[['Version',[232]],fbxSettings(fbxSetting('InheritType','enum',1),fbxSetting('DefaultAttributeIndex','int',0)),['Shading',[true]],['Culling',['CullingOff']]]);
    join(node,0n);join(shape,node);for(const look of used)join(materials[look],node);
    return {shape,node};
  }
  const title=own.name||'Sculpt',stacks=[];
  if(separate){
    const where=new Uint32Array(count);
    for(let id=0;id<parts;id++){
      const {vertices,offsets}=islandPatch(model,id);if(!offsets.length)continue;
      vertices.forEach((v,i)=>{where[v]=i});surface(own.partNames[id]||`Part ${id+1}`,vertices,offsets,where);
    }
  }else{
    const {shape,node}=surface(title);
    if(rig)fbxMotion(model,rig,{shape,node,title,object,join,stacks});
  }

  // ---- The file around them ----
  const kinds=new Map();for(const [kind] of objects)kinds.set(kind,(kinds.get(kind)??0)+1);
  const end=4n*FBX_SECOND,stamp=['CreationTimeStamp',[],Object.entries({Version:1000,Year:1970,Month:1,Day:1,Hour:10,Minute:0,Second:0,Millisecond:0}).map(([k,v])=>[k,[v]])];
  return packFBX([
    ['FBXHeaderExtension',[],[['FBXHeaderVersion',[1003]],['FBXVersion',[7400]],['EncryptionType',[0]],stamp,['Creator',['ClayMaker']]]],
    ['FileId',[Uint8Array.of(0x28,0xb3,0x2a,0xeb,0xb6,0x24,0xcc,0xc2,0xbf,0xc8,0xb0,0x2a,0xa9,0x2b,0xfc,0xf1)]],['CreationTime',['1970-01-01 10:00:00:000']],['Creator',['ClayMaker']],
    ['GlobalSettings',[],[['Version',[1000]],fbxSettings(...Object.entries({UpAxis:1,UpAxisSign:1,FrontAxis:2,FrontAxisSign:1,CoordAxis:0,CoordAxisSign:1,OriginalUpAxis:1,OriginalUpAxisSign:1}).map(([k,v])=>fbxSetting(k,'int',v)),
      fbxSetting('UnitScaleFactor','double',1),fbxSetting('OriginalUnitScaleFactor','double',1),fbxSetting('TimeMode','enum',6),fbxSetting('TimeSpanStart','KTime',0n),fbxSetting('TimeSpanStop','KTime',end),fbxSetting('CustomFrameRate','double',30))]],
    ['Documents',[],[['Count',[1]],['Document',[++last,'','Scene'],[fbxSettings(fbxSetting('ActiveAnimStackName','KString',stacks[0]??'')),['RootNode',[0n]]]]]],['References',[],[]],
    ['Definitions',[],[['Version',[100]],['Count',[objects.length+1]],['ObjectType',['GlobalSettings'],[['Count',[1]]]],...[...kinds].map(([kind,n])=>['ObjectType',[kind],[['Count',[n]]]])]],
    ['Objects',[],objects],['Connections',[],links],
    ['Takes',[],[['Current',[stacks[0]??'']],...stacks.map(name=>['Take',[name],[['FileName',[name+'.tak']],['LocalTime',[0n,end]],['ReferenceTime',[0n,end]]]])]]
  ]);
}

// Bones, skin, shape keys and takes, read from the animated glTF of the same model.
function fbxMotion(model,rig,{shape,node,title,object,join,stacks}){
  const file=openGLTF(animatedGLB(model,[1,1,1],rig)),{doc}=file,{placed}=glbNodes(doc),{joints}=doc.skins[0],mesh=doc.meshes[0],attributes=mesh.primitives[0].attributes,count=model.p.length/3;
  const read=(id,kind,type,components)=>gltfAccessor(file,id,kind,[type],components),matrix=([x,y,z])=>Float64Array.of(1,0,0,0,0,1,0,0,0,0,1,0,x,y,z,1);
  const at=joints.map(id=>placed.get(id).slice(12,15).map(v=>100*v)),slot=new Map(joints.map((id,i)=>[id,i])),up=joints.map(()=>-1);
  joints.forEach((id,i)=>{for(const next of doc.nodes[id].children??[])up[slot.get(next)]=i});
  const bones=joints.map((id,i)=>{
    const {name}=doc.nodes[id],from=up[i]<0?[0,0,0]:at[up[i]],reach=up.map((q,k)=>q===i?Math.hypot(...at[k].map((v,a)=>v-at[i][a])):0),size=Math.max(...reach)||10;
    const bone=object('Model',name,'Model','LimbNode',[['Version',[232]],fbxSettings(fbxSetting('InheritType','enum',1),fbxSetting('DefaultAttributeIndex','int',0),fbxSetting('Lcl Translation','Lcl Translation',...at[i].map((v,a)=>v-from[a]))),['Shading',[true]],['Culling',['CullingOff']]]);
    join(object('NodeAttribute',name,'NodeAttribute','LimbNode',[fbxSettings(fbxSetting('Size','double',size)),['TypeFlags',['Skeleton']]]),bone);return bone;
  });
  bones.forEach((bone,i)=>join(bone,up[i]<0?0n:bones[up[i]]));
  // Every bone lists the points it holds. Unused bones stay in the skeleton.
  const ids=read(attributes.JOINTS_0,'joint','VEC4',[5121,5123]),shares=read(attributes.WEIGHTS_0,'weight','VEC4',[5126]),held=bones.map(()=>[growing(Int32Array,64),growing(Float64Array,64)]);
  for(let v=0;v<count;v++){
    // Exactly one in total, or a figure far from the origin would drift.
    let total=0;for(let k=0;k<4;k++)total+=shares.read(v,k);
    for(let k=0;k<4;k++){const w=shares.read(v,k)/total;if(w>0){const [list,weights]=held[ids.read(v,k)];list.push(v);weights.push(w)}}
  }
  const skin=object('Deformer',title,'Deformer','Skin',[['Version',[101]],['Link_DeformAcuracy',[fbxReal(50)]]]);join(skin,shape);
  held.forEach(([list,weights],i)=>{
    const cluster=object('Deformer',doc.nodes[joints[i]].name,'SubDeformer','Cluster',[['Version',[100]],['UserData',['','']],...(list.length?[['Indexes',[list.done()]],['Weights',[weights.done()]]]:[]),['Transform',[matrix(at[i].map(v=>-v))]],['TransformLink',[matrix(at[i])]]]);
    join(cluster,skin);join(bones[i],cluster);
  });
  object('Pose',title,'Pose','BindPose',[['Type',['BindPose']],['Version',[100]],['NbPoseNodes',[bones.length+1]],...[[node,[0,0,0]],...bones.map((bone,i)=>[bone,at[i]])].map(([id,where])=>['PoseNode',[],[['Node',[id]],['Matrix',[matrix(where)]]]])]);
  // Shape keys hold only the points they move.
  const channels=(mesh.primitives[0].targets??[]).map((target,k)=>{
    const name=mesh.extras.targetNames[k],move=read(target.POSITION,'shape','VEC3',[5126]),tilt=read(target.NORMAL,'shape','VEC3',[5126]),size=100*placed.get(1)[0],list=growing(Int32Array,64),points=growing(Float64Array,192),slopes=growing(Float64Array,192);
    for(let v=0;v<count;v++){
      const d=[0,1,2].map(a=>move.read(v,a)),s=[0,1,2].map(a=>tilt.read(v,a));
      if(d.some(Boolean)||s.some(Boolean)){list.push(v);points.add(d[0]*size,d[1]*size,d[2]*size);slopes.add(...s)}
    }
    const channel=object('Deformer',name,'SubDeformer','BlendShapeChannel',[['Version',[100]],['DeformPercent',[fbxReal(0)]],['FullWeights',[Float64Array.of(100)]]]);
    join(object('Geometry',name,'Geometry','Shape',[['Version',[100]],['Indexes',[list.done()]],['Vertices',[points.done()]],['Normals',[slopes.done()]]]),channel);return channel;
  });
  if(channels.length){const blend=object('Deformer',title,'Deformer','BlendShape',[['Version',[100]]]);join(blend,shape);for(const channel of channels)join(channel,blend)}
  // Each clip is a take. Turns become angles, which most programs show and edit.
  const flags={LINEAR:0x6104,STEP:0x6102},key=seconds=>BigInt(Math.round(seconds*30))*(FBX_SECOND/30n),end=4n*FBX_SECOND;
  for(const {name,channels:tracks,samplers} of doc.animations){
    const stack=object('AnimationStack',name,'AnimStack','',[fbxSettings(...['LocalStart','ReferenceStart'].map(n=>fbxSetting(n,'KTime',0n)),...['LocalStop','ReferenceStop'].map(n=>fbxSetting(n,'KTime',end)))]),layer=object('AnimationLayer','Base','AnimLayer','',[]);
    stacks.push(name);join(layer,stack);
    const drive=(target,property,label,rows,times,kind)=>{
      if(rows.every(([,values])=>values.every(v=>Math.abs(v)<1e-9)))return;
      const curves=object('AnimationCurveNode',label,'AnimCurveNode','',[fbxSettings(...rows.map(([part,values])=>fbxSetting('d|'+part,'Number',values[0])))]);join(curves,layer);join(curves,target,property);
      for(const [part,values] of rows)join(object('AnimationCurve','','AnimCurve','',[['Default',[fbxReal(values[0])]],['KeyVer',[4008]],['KeyTime',[times]],['KeyValueFloat',[Float32Array.from(values)]],
        ['KeyAttrFlags',[Int32Array.of(flags[kind])]],['KeyAttrDataFloat',[Float32Array.of(0,0,9.419963346924634e-30,0)]],['KeyAttrRefCount',[Int32Array.of(values.length)]]]),curves,'d|'+part);
    };
    for(const {sampler,target} of tracks){
      const {input,output,interpolation}=samplers[sampler],clock=read(input,'time','SCALAR',[5126]),times=BigInt64Array.from({length:clock.count},(_,i)=>key(clock.read(i,0)));
      if(target.path==='rotation'){
        const q=read(output,'turn','VEC4',[5126]),angles=eulerTrack(clock.count,(i,k)=>q.read(i,k));
        drive(bones[slot.get(target.node)],'Lcl Rotation','R',['X','Y','Z'].map((part,k)=>[part,angles[k]]),times,interpolation);
      }else{
        const w=read(output,'weight','SCALAR',[5126]);
        channels.forEach((channel,k)=>drive(channel,'DeformPercent','DeformPercent',[['DeformPercent',Array.from(times,(_,i)=>100*w.read(i*channels.length+k,0))]],times,'LINEAR'));
      }
    }
  }
}
// Quaternions to X, Y, Z angles that never jump by a full or half turn
// between neighbors, so a program that blends the angles blends the pose.
function eulerTrack(count,at){
  const out=[0,1,2].map(()=>new Float64Array(count)),still=[0,1,2].map(k=>{for(let i=0;i<count;i++)if(Math.abs(at(i,k))>1e-7)return false;return true}),lone=still.filter(Boolean).length>=2?still.indexOf(false):-1,near=(v,to)=>v-360*Math.round((v-to)/360);
  if(lone<0&&still.every(Boolean))return out;
  for(let i=0;i<count;i++){
    const [x,y,z,w]=[0,1,2,3].map(k=>at(i,k)),before=out.map(list=>i?list[i-1]:0),degrees=180/Math.PI;
    // A plain hinge keeps its one angle, however far it turns.
    if(lone>=0){out[lone][i]=near(2*Math.atan2([x,y,z][lone],w)*degrees,before[lone]);continue}
    const sine=Math.max(-1,Math.min(1,2*(w*y-z*x))),flat=Math.abs(sine)>.9999999;
    const a=flat?[2*Math.atan2(x,w)*degrees,90*Math.sign(sine),0]:[Math.atan2(2*(w*x+y*z),1-2*(x*x+y*y))*degrees,Math.asin(sine)*degrees,Math.atan2(2*(w*z+x*y),1-2*(y*y+z*z))*degrees];
    const fits=[a,[a[0]+180,180-a[1],a[2]+180]].map(list=>list.map((v,k)=>near(v,before[k]))),far=list=>list.reduce((sum,v,k)=>sum+Math.abs(v-before[k]),0),best=far(fits[1])<far(fits[0])-1e-9?fits[1]:fits[0];
    for(let k=0;k<3;k++)out[k][i]=best[k];
  }
  return out;
}
