'use strict';
// FBX from Maya, 3ds Max, MotionBuilder, Cinema 4D, Blender, Mixamo and many
// more: binary or text, versions 6.0 to 7.7. Every mesh lands where its scene
// puts it, in meters and Y up, with names, point or material colors and pictures.
function requireFBX(ok,reason){if(!ok)throw Error('FBX: '+reason)}

// Undo zlib compression into exactly `size` bytes. Codes are looked up in one
// step from a table, so the work grows with the data and nothing else.
function inflate(data,size){
  const out=new Uint8Array(size),broken='compressed data is damaged.';
  let at=2,hold=0,bits=0,done=0;
  const fill=n=>{while(bits<n){hold|=(at<data.length?data[at]:0)<<bits;at++;bits+=8}};
  const take=n=>{fill(n);const v=hold&(1<<n)-1;hold>>>=n;bits-=n;return v};
  function table(lengths){
    const counts=new Uint16Array(16),next=new Uint16Array(16);let most=1,code=0;
    for(const l of lengths)if(l){counts[l]++;if(l>most)most=l}
    for(let l=1;l<16;l++){code=code+counts[l-1]<<1;next[l]=code}
    const codes=new Uint16Array(1<<most);
    for(let symbol=0;symbol<lengths.length;symbol++){
      const l=lengths[symbol];if(!l)continue;
      let c=next[l]++,mirrored=0;for(let i=0;i<l;i++){mirrored=mirrored<<1|c&1;c>>=1}
      for(let i=mirrored;i<codes.length;i+=1<<l)codes[i]=symbol<<4|l;
    }
    return codes;
  }
  const symbol=codes=>{fill(15);const e=codes[hold&codes.length-1],l=e&15;requireFBX(l,broken);hold>>>=l;bits-=l;return e>>4};
  let fixed=null;
  for(let last=0;!last;){
    last=take(1);const kind=take(2);requireFBX(kind<3&&at-(bits>>3)<=data.length,broken);
    if(!kind){
      hold>>>=bits&7;bits-=bits&7;const n=take(16);take(16);at-=bits>>3;hold=bits=0;
      requireFBX(done+n<=size&&at+n<=data.length,broken);out.set(data.subarray(at,at+n),done);done+=n;at+=n;continue;
    }
    let words,spans;
    if(kind===1)[words,spans]=fixed??=[table(Uint8Array.from({length:288},(_,i)=>i<144?8:i<256?9:i<280?7:8)),table(new Uint8Array(30).fill(5))];
    else{
      const n=take(5)+257,m=take(5)+1,k=take(4)+4,short=new Uint8Array(19),lengths=new Uint8Array(n+m),order=[16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
      for(let i=0;i<k;i++)short[order[i]]=take(3);
      const codes=table(short);
      for(let i=0;i<n+m;){
        const s=symbol(codes);if(s<16){lengths[i++]=s;continue}
        const value=s===16?lengths[i-1]:0;let repeat=s===16?3+take(2):s===17?3+take(3):11+take(7);
        requireFBX(i+repeat<=n+m,broken);while(repeat--)lengths[i++]=value;
      }
      words=table(lengths.subarray(0,n));spans=table(lengths.subarray(n));
    }
    for(let s;(s=symbol(words))!==256;){
      if(s<256){requireFBX(done<size,broken);out[done++]=s;continue}
      const i=s-257,a=i<8||i===28?0:(i>>2)-1,length=(i===28?258:i<8?i+3:((4+(i&3))<<a)+3)+take(a);
      const d=symbol(spans),b=d<4?0:(d>>1)-1,back=(d<4?d+1:((2+(d&1))<<b)+1)+take(b);
      requireFBX(back<=done&&done+length<=size,broken);
      for(let j=0;j<length;j++,done++)out[done]=out[done-back];
    }
  }
  requireFBX(done===size,broken);return out;
}

// ---- Files to nodes: {name, props, nodes}. Long lists decode when asked. ----
const FBX_TYPES={d:Float64Array,f:Float32Array,i:Int32Array,l:BigInt64Array,b:Uint8Array,c:Uint8Array};
function readFBXBinary(bytes){
  // Files from old workstations put the high byte first.
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),coder=new TextDecoder(),low=!bytes[22],version=view.getUint32(23,low),wide=version>=7500,step=wide?8:4;
  let at=27;
  const size=()=>{const v=wide?Number(view.getBigUint64(at,low)):view.getUint32(at,low);at+=step;return v};
  function property(end){
    const type=String.fromCharCode(bytes[at++]),Type=FBX_TYPES[type];
    if(Type){
      const count=view.getUint32(at,low),packed=view.getUint32(at+4,low),n=view.getUint32(at+8,low),from=at+=12;at+=n;
      requireFBX(at<=end&&count<=MAX_FILE_BYTES,'truncated list.');
      return {list(){
        const raw=packed?inflate(bytes.subarray(from,from+n),count*Type.BYTES_PER_ELEMENT):bytes.slice(from,from+n);
        const width=Type.BYTES_PER_ELEMENT;requireFBX(raw.length===count*width,'truncated list.');
        if(!low&&width>1)for(let i=0;i<raw.length;i+=width)raw.subarray(i,i+width).reverse();
        return new Type(raw.buffer,0,count);
      }};
    }
    const from=at;
    switch(type){
      case 'S':case 'R':{const n=view.getUint32(at,low);at+=4+n;requireFBX(at<=end,'truncated text.');const part=bytes.subarray(from+4,at);return type==='S'?coder.decode(part):part}
      case 'D':at+=8;return view.getFloat64(from,low);case 'F':at+=4;return view.getFloat32(from,low);
      case 'L':at+=8;return view.getBigInt64(from,low);case 'I':at+=4;return view.getInt32(from,low);
      case 'Y':at+=2;return view.getInt16(from,low);case 'C':case 'B':case 'Z':at++;return bytes[from];
    }
    requireFBX(false,'unknown data type.');
  }
  function node(limit,depth){
    requireFBX(at+3*step+1<=limit&&depth<40,'truncated file.');
    const end=size(),count=size();size();const n=bytes[at++];
    if(!end)return null;
    requireFBX(end<=limit&&end>at,'truncated file.');
    const name=coder.decode(bytes.subarray(at,at+n)),props=[],nodes=[];at+=n;
    for(let i=0;i<count;i++)props.push(property(end));
    while(at<end){const child=node(end,depth+1);if(!child)break;nodes.push(child)}
    at=end;return {name,props,nodes};
  }
  const nodes=[];
  while(at+3*step+1<=bytes.length){const next=node(bytes.length,0);if(!next)break;nodes.push(next)}
  return {version,nodes};
}
function readFBXText(bytes){
  const text=new TextDecoder().decode(bytes),end=text.length;let at=0;
  function space(){
    for(;at<end;at++){
      const c=text.charCodeAt(at);
      if(c===59){at=text.indexOf('\n',at);if(at<0)at=end}else if(c>32&&c!==0xfeff)return;
    }
  }
  const stop=/[,\s{}]/g;
  function value(){
    const c=text[at];
    if(c==='"'){const to=text.indexOf('"',at+1);requireFBX(to>0,'unfinished text.');const v=text.slice(at+1,to).replace(/&quot;/g,'"');at=to+1;return v}
    if(c==='*'){
      const from=text.indexOf(':',at)+1,to=text.indexOf('}',at);requireFBX(from>0&&to>0,'unfinished list.');at=to+1;
      return {list:()=>from>to?new Float64Array(0):Float64Array.from(text.slice(from,to).replace(/;.*/g,'').split(','),Number)};
    }
    stop.lastIndex=at;const hit=stop.exec(text),word=text.slice(at,hit?hit.index:end);at+=word.length;
    // Long ids would lose digits as numbers.
    return word.length<16&&word!==''&&!isNaN(word)?Number(word):/^-?\d+$/.test(word)?word:isNaN(word)?word:Number(word);
  }
  function block(depth){
    const nodes=[];requireFBX(depth<40,'blocks are nested too deeply.');
    for(;;){
      space();if(at>=end)return nodes;
      if(text[at]==='}'){at++;return nodes}
      const colon=text.indexOf(':',at);if(colon<0){at=end;return nodes}
      const name=text.slice(at,colon).trim(),props=[];requireFBX(name.length<80,'unreadable text near "'+name.slice(0,30)+'".');at=colon+1;
      // Lists may wrap before or after a comma.
      for(let more=true;more;){
        for(;at<end&&(text[at]===' '||text[at]==='\t');)at++;
        if(!/[\r\n{}]/.test(text[at]??'}'))props.push(value());
        const from=at;space();more=text[at]===',';if(more){at++;space()}else if(text[at]!=='{'&&text[at]!=='}')at=from;
      }
      let children=[];if(text[at]==='{'){at++;children=block(depth+1)}
      nodes.push({name,props,nodes:children});
    }
  }
  const nodes=block(0),header=nodes.find(n=>n.name==='FBXHeaderExtension');
  return {version:Number(header?.nodes.find(n=>n.name==='FBXVersion')?.props[0]??/FBX (\d+)\.(\d+)/.exec(text)?.slice(1).reduce((a,b)=>a*1000+b*100,0)??0),nodes};
}

// ---- Nodes to a scene ----
const fbxChild=(node,name)=>node?.nodes.find(n=>n.name===name);
const fbxNumbers=node=>{const first=node?.props[0];return !node?null:first?.list?first.list():Float64Array.from(node.props,Number)};
function fbxPlace(setting){
  const move=([x,y,z],s=1)=>[1,0,0,0,0,1,0,0,0,0,1,0,s*x,s*y,s*z,1],grow=([x,y,z])=>[x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1];
  const spin=(angles,order)=>[...order].reduce((m,letter)=>{
    const axis='XYZ'.indexOf(letter),a=angles[axis]*Math.PI/180,c=Math.cos(a),s=Math.sin(a),u=(axis+1)%3,v=(axis+2)%3,turn=GLTF_IDENTITY.slice();
    turn[5*u]=turn[5*v]=c;turn[4*u+v]=s;turn[4*v+u]=-s;return glbProduct(turn,m);
  },GLTF_IDENTITY);
  const back=m=>[0,1,2,3].flatMap(c=>[0,1,2,3].map(r=>m[4*r+c])),none=[0,0,0],one=[1,1,1],get=(name,rest=none)=>{const v=setting(name,rest);return v.length>=3&&v.every(Number.isFinite)?v:rest};
  // Extra turns and other axis orders count only when the node says so.
  const active=!!setting('RotationActive',[0])[0]&&!setting('RotationSpaceForLimitOnly',[0])[0],order=active?['XYZ','XZY','YZX','YXZ','ZXY','ZYX','XYZ'][setting('RotationOrder',[0])[0]]??'XYZ':'XYZ',pivot=get('RotationPivot'),middle=get('ScalingPivot');
  const turn=[...(active?[spin(get('PreRotation'),'XYZ')]:[]),spin(get('Lcl Rotation'),order),...(active?[back(spin(get('PostRotation'),'XYZ'))]:[])].reduce(glbProduct),scale=get('Lcl Scaling',one);
  return {turn,scale,inherit:setting('InheritType',[1])[0],
    local:[move(get('Lcl Translation')),move(get('RotationOffset')),move(pivot),turn,move(pivot,-1),move(get('ScalingOffset')),move(middle),grow(scale),move(middle,-1)].reduce(glbProduct),
    // Moves only this mesh, not what hangs below it.
    own:[move(get('GeometricTranslation')),spin(get('GeometricRotation'),'XYZ'),grow(get('GeometricScaling',one))].reduce(glbProduct)
  };
}
function importFBX(data,companions={}){
  const bytes=asBytes(data),binary=asText(bytes.subarray(0,18))==='Kaydara FBX Binary',{version,nodes}=binary?readFBXBinary(bytes):readFBXText(bytes);
  requireFBX(version,'this is not an FBX file.');
  requireFBX(version>=6000,`this file has the old format ${(version/1000).toFixed(1)}. Save it again as FBX 2009 or newer.`);
  const old=version<7000,inside=name=>nodes.filter(n=>n.name===name).flatMap(n=>n.nodes),tables=new WeakMap(),templates=new Map();
  const rows=node=>{
    if(!node)return new Map();
    if(!tables.has(node))tables.set(node,new Map((fbxChild(node,'Properties70')??fbxChild(node,'Properties60'))?.nodes.map(p=>[p.props[0],p.props.slice(p.name==='P'?4:3).map(v=>typeof v==='bigint'?Number(v):v)])));
    return tables.get(node);
  };
  for(const type of inside('Definitions'))if(type.name==='ObjectType'){const template=fbxChild(type,'PropertyTemplate');if(template)templates.set(type.props[0],rows(template))}
  const setting=(node,name,rest)=>rows(node).get(name)??templates.get(node.name)?.get(name)??rest;
  // Objects by id, and who belongs to whom.
  const objects=new Map(),kids=new Map(),up=new Map(),id=v=>String(v),key=node=>id(node.props[0]);
  for(const node of inside('Objects'))if(node.props.length)objects.set(key(node),node);
  for(const {props:[kind,from,to,what]} of inside('Connections')){
    const a=id(from),b=id(to),child=objects.get(a);if(!child)continue;
    if(!kids.has(b))kids.set(b,[]);kids.get(b).push([child,what]);
    if(kind==='OO'&&child.name==='Model'&&objects.get(b)?.name==='Model'&&a!==b)up.set(a,b);
  }
  const below=(node,name)=>(kids.get(key(node))??[]).filter(([child])=>child.name===name);
  // Which way is up, and how long is one unit?
  const world=nodes.find(n=>n.name==='GlobalSettings')??inside('Objects').find(n=>n.name==='GlobalSettings'),global=(name,rest)=>Number(rows(world).get(name)?.[0]??rest);
  const unit=global('UnitScaleFactor',1)/100,root=Array(16).fill(0);root[15]=1;
  ['CoordAxis','UpAxis','FrontAxis'].forEach((name,row)=>{const axis=global(name,[0,1,2][row]);requireFBX([0,1,2].includes(axis),'unknown axes.');root[4*axis+row]=unit*(global(name+'Sign',1)<0?-1:1)});
  requireFBX(unit>0&&root.slice(0,12).filter(Boolean).length===3,'unknown axes.');
  const side=root[0]*(root[5]*root[10]-root[6]*root[9])-root[4]*(root[1]*root[10]-root[2]*root[9])+root[8]*(root[1]*root[6]-root[2]*root[5]);
  const places=new Map();
  function place(node,depth=0){
    const name=key(node);if(places.has(name))return places.get(name);
    requireFBX(depth<1000,'objects contain each other.');
    const own=fbxPlace((what,rest)=>setting(node,what,rest)),above=objects.get(up.get(name)),parent=above&&place(above,depth+1);
    let all=own.local,turn=own.turn;
    if(parent){
      turn=glbProduct(parent.turn,own.turn);all=glbProduct(parent.all,own.local);
      // A joint may refuse to be stretched by its parent, or take the stretch
      // along its own axes. Its place still follows the parent in full.
      if(own.inherit!==1&&(own.inherit===2||new Set(parent.scale).size>1)){
        const grow=([x,y,z])=>[x,0,0,0,0,y,0,0,0,0,z,0,0,0,0,1],plain=m=>[...m.slice(0,12),0,0,0,1],undo=[0,1,2,3].flatMap(c=>[0,1,2,3].map(r=>parent.turn[4*r+c]));
        let stretch=glbProduct(undo,plain(parent.all));if(own.inherit===2)stretch=glbProduct(stretch,grow(parent.scale.map(v=>1/(v||1))));
        all=[...[turn,stretch,grow(own.scale)].reduce(glbProduct).slice(0,12),...all.slice(12)];
      }
    }
    const result={all,turn,scale:own.scale,own:own.own};places.set(name,result);return result;
  }
  // Where the points of a mesh are at rest: moved by shape keys that are on,
  // then held by the bones as they stand. Points without a bone follow the mesh.
  function settle(shape,model,raw){
    const {all,own}=place(model),deformers=below(shape,'Deformer').map(([d])=>d),type=d=>d.props[old?1:2],points=Float64Array.from(raw),out=new Float64Array(points.length),m=glbProduct(all,own);
    for(const blend of deformers)if(type(blend)==='BlendShape')for(const [channel] of below(blend,'Deformer')){
      const share=Number(setting(channel,'DeformPercent',[fbxChild(channel,'DeformPercent')?.props[0]??0])[0]),shapes=below(channel,'Geometry').map(([g])=>g),full=[...(fbxNumbers(fbxChild(channel,'FullWeights'))??[100])];
      if(!share)continue;
      shapes.forEach((target,k)=>{
        // Shapes in between fade in and out again on the way to the last one.
        const [before,peak,after]=[full[k-1]??0,full[k]??100,full[k+1]],w=after!==undefined&&share>peak?Math.max(0,(after-share)/(after-peak)):k&&share<before?0:(share-before)/(peak-before||1),ids=fbxNumbers(fbxChild(target,'Indexes'))??[],moves=fbxNumbers(fbxChild(target,'Vertices'))??[];
        for(let i=0;i<ids.length;i++)for(let a=0;a<3;a++)points[3*ids[i]+a]+=w*(moves[3*i+a]??0);
      });
    }
    const total=new Float64Array(points.length/3);
    const lay=(m,v,w)=>{const x=points[3*v],y=points[3*v+1],z=points[3*v+2];for(let a=0;a<3;a++)out[3*v+a]+=w*(m[a]*x+m[4+a]*y+m[8+a]*z+m[12+a]);total[v]+=w};
    for(const skin of deformers)if(type(skin)==='Skin')for(const [cluster] of below(skin,'Deformer')){
      const bone=below(cluster,'Model')[0]?.[0],bind=fbxNumbers(fbxChild(cluster,'Transform')),ids=fbxNumbers(fbxChild(cluster,'Indexes'))??[],weights=fbxNumbers(fbxChild(cluster,'Weights'))??[];
      if(!bone||bind&&bind.length!==16)continue;
      const held=[place(bone).all,...(bind?[[...bind]]:[]),own].reduce(glbProduct);
      for(let i=0;i<ids.length;i++)if(weights[i]>0&&ids[i]<total.length)lay(held,ids[i],weights[i]);
    }
    for(let v=0;v<total.length;v++){if(!total[v])lay(m,v,1);else for(let a=0;a<3;a++)out[3*v+a]/=total[v]}
    return {points:out,det:m[0]*(m[5]*m[10]-m[6]*m[9])-m[4]*(m[1]*m[10]-m[2]*m[9])+m[8]*(m[1]*m[6]-m[2]*m[5])};
  }

  // ---- Meshes ----
  const mesh=meshBuilder('FBX'),names=[],owners=growing(Uint32Array,1024),pictures=new Map(),textures=[],notes=[],label=node=>{const text=String(node.props[old?0:1]??'');return (text.includes('\0\x01')?text.split('\0\x01')[0]:text.replace(/^.*::/,'')).replace(/[\x00-\x1f]/g,' ').slice(0,48)};
  let skipped=0;
  // Where a layer keeps the value of one corner: by corner, point or polygon.
  function reader(layer,values,width,indices){
    const list=fbxNumbers(fbxChild(layer,values));if(!list?.length)return null;
    const by=String(fbxChild(layer,'MappingInformationType')?.props[0]),through=/Index/.test(String(fbxChild(layer,'ReferenceInformationType')?.props[0])),index=through?fbxNumbers(fbxChild(layer,indices)):null;
    const pick=/PolygonVert/.test(by)?c=>c:/Vert/.test(by)?(c,v)=>v:/Polygon/.test(by)?(c,v,p)=>p:()=>0;
    return (c,v,p,k)=>{const at=pick(c,v,p),slot=index?.length?index[at]:at;return slot>=0?list[width*slot+k]:undefined};
  }
  function look(material){
    const color=setting(material,'DiffuseColor',setting(material,'Diffuse',null)),share=setting(material,'DiffuseFactor',[1])[0],rgb=color?.length>=3?color.slice(0,3).map(v=>Math.max(0,Math.min(1,v*share))):null;
    let picture=null;
    for(const [texture,what] of below(material,'Texture'))if(what===undefined||/^(DiffuseColor|Maya\|baseColor|3dsMax\|.*(base_?color|diffuse).*map)$/i.test(what)){
      const file=String(fbxChild(texture,'RelativeFilename')?.props[0]||fbxChild(texture,'FileName')?.props[0]||'').split(/[\\/]/).pop();
      const content=below(texture,'Video').map(([video])=>fbxChild(video,'Content')?.props).find(p=>p?.length&&p[0]?.length);
      picture=companions[file]?asBytes(companions[file]):content?content[0] instanceof Uint8Array?content[0]:fromBase64(content.join('').replace(/\s+/g,''),Uint8Array):null;
      if(!picture&&file)notes.push(`The picture ${file.slice(0,60)} is not in the file. Drop it together with the model to get its colors.`);
      if(picture)break;
    }
    return {rgb,picture};
  }
  function add(shape,model){
    const raw=fbxNumbers(fbxChild(shape,'Vertices')),corners=fbxNumbers(fbxChild(shape,'PolygonVertexIndex'));
    if(!raw?.length||!corners?.length){skipped++;return}
    const count=raw.length/3,slot=new Int32Array(Math.ceil(count)).fill(-1),owner=names.length;requireFBX(Number.isInteger(count),'invalid points.');
    const {points,det}=settle(shape,model,raw);requireFBX(Number.isFinite(det),'invalid points.');
    for(const c of corners){const v=c<0?~c:c;requireFBX(v<count,'a polygon uses a point that does not exist.');slot[v]=0}
    const first=mesh.count;
    for(let v=0;v<count;v++)if(!slot[v]){
      const x=points[3*v],y=points[3*v+1],z=points[3*v+2];
      slot[v]=mesh.point(...[0,1,2].map(a=>root[a]*x+root[4+a]*y+root[8+a]*z),'');owners.push(owner);
    }
    names.push(label(model));
    // Paint: corner colors if there are any, else pictures and material colors.
    const layer=name=>shape.nodes.find(n=>n.name===name),paint=reader(layer('LayerElementColor'),'Colors',4,'ColorIndex'),spot=reader(layer('LayerElementUV'),'UV',2,'UVIndex'),pickMaterial=reader(layer('LayerElementMaterial'),'Materials',1,'');
    const looks=paint?[]:below(model,'Material').map(([material])=>{if(!pictures.has(material))pictures.set(material,look(material));return pictures.get(material)}),sums=new Float64Array(4*(mesh.count-first)),spread=new Map();
    const ids=[],polygon=[];let part=0;
    for(let c=0;c<corners.length;c++){
      const v=corners[c]<0?~corners[c]:corners[c],to=slot[v],at=4*(to-first),surface=looks.length?looks[Math.max(0,pickMaterial?.(c,v,part,0)??0)]??looks[0]:null;
      ids.push(to);
      if(paint){const r=paint(c,v,part,0);if(r!==undefined){for(let k=0;k<3;k++)sums[at+k]+=Math.max(0,Math.min(1,paint(c,v,part,k)));sums[at+3]++}}
      else if(surface?.picture&&spot){
        if(!spread.has(surface))spread.set(surface,new Float32Array(2*(mesh.count-first)).fill(NaN));
        const uv=spread.get(surface),j=2*(to-first);if(isNaN(uv[j])){uv[j]=spot(c,v,part,0);uv[j+1]=1-spot(c,v,part,1)}
      }else if(surface?.rgb&&!sums[at+3]){for(let k=0;k<3;k++)sums[at+k]=surface.rgb[k];sums[at+3]=1}
      if(corners[c]<0){polygon.push(ids.length);part++}
    }
    // Without a last mark the polygon at the end is open.
    if(ids.length!==(polygon.at(-1)??0))polygon.push(ids.length);
    for(const [surface,uv] of spread)textures.push({bytes:surface.picture,type:'',uv,first,factor:[1,1,1],clamp:[false,false]});
    let start=0;const outline=[];
    for(const stop of polygon){
      outline.length=0;for(let i=start;i<stop;i++)outline.push(ids[i]);start=stop;
      if(det*side<0)outline.reverse();
      if(outline.length>2)mesh.polygon(outline,'',true);else mesh.skip();
    }
    tints.push([first,sums]);
  }
  const tints=[];
  for(const model of objects.values())if(model.name==='Model'){
    if(old){if(fbxChild(model,'Vertices'))add(model,model);continue}
    for(const [shape] of below(model,'Geometry'))if(shape.props[2]==='Mesh')add(shape,model);else skipped++;
  }
  requireFBX(mesh.faceCount,'no polygon meshes in this scene.');
  const model=mesh.finish();
  // One plain gray everywhere is a default, not a choice of color.
  const plain=tints.every(([,sums])=>{for(let i=0;i<sums.length;i+=4)if(sums[i+3]&&(sums[i]!==sums[i+1]||sums[i]!==sums[i+2]||sums[i]!==tints[0][1][0]*sums[i+3]||sums[i]>.95*sums[i+3]||sums[i]<.3*sums[i+3]))return false;return true});
  if(!plain)for(const [first,sums] of tints)for(let i=0;i<sums.length;i+=4)if(sums[i+3]){for(let k=0;k<3;k++)model.paint[4*first+i+k]=Math.round(255*sums[i+k]/sums[i+3]);model.paint[4*first+i+3]=255}
  model.owners=owners.done();model.instances=names.length;
  nameOwners(model,names);
  if(textures.length)model.textures=textures;
  const own=nodes.find(n=>n.name==='Creator')?.props[0]==='ClayMaker';
  if([...objects.values()].some(o=>o.name==='Deformer'||o.name==='AnimationStack'))notes.push(own?'FBX brings back the rest pose. To edit the motion, open the project or the animated GLB.':'Bones, shape keys and animation from other programs are not editable here. The rest pose was imported.');
  if(mesh.crossed)notes.push(`${mesh.crossed} ${mesh.crossed===1?'polygon crosses':'polygons cross'} themselves and may look folded.`);
  if(skipped)notes.push(`${skipped} ${skipped===1?'object without polygons was':'objects without polygons were'} skipped.`);
  model.notes=[...new Set(notes)];
  return model;
}
