'use strict';
// Every file ClayMaker reads or writes. GLB lives in glb.js and glb-import.js,
// FBX in fbx.js and fbx-import.js, USD in usd.js.
// Readers walk the bytes once and writers fill one growing byte array, so time
// and memory follow the file size, with no string or object per line.
//
// To add a format, add one entry to MODEL_FORMATS at the end of this file. The
// import review, export menus, MCP tools and round-trip tests all read it.
const asBytes=data=>typeof data==='string'?new TextEncoder().encode(data):data instanceof Uint8Array?data:new Uint8Array(data);
const asText=bytes=>new TextDecoder().decode(bytes);
// 10^0 to 10^22 are exact doubles, so one division or product by any of them
// rounds correctly. That is what makes the fast number paths below exact.
const TENS=Float64Array.from({length:23},(_,i)=>Number('1e'+i));

// ---- Text in ----------------------------------------------------------
// Reads words and numbers in order. Calls never leave the current line; next()
// moves to the following line with content and is false at the end.
function textReader(data,{comment=0,note=null}={}){
  const bytes=asBytes(data),end=bytes.length;
  let at=bytes[0]===239&&bytes[1]===187&&bytes[2]===191?3:0,line=1,started=false;
  function blank(){
    for(;;){
      const c=bytes[at];
      // Every control character but a line break is a blank. A stray one inside a
      // record must not hold up a reader that waits for the end of the line.
      if(c<=32&&c!==10&&c!==13)at++;
      // A backslash before the line break continues an OBJ record.
      else if(c===92&&(bytes[at+1]===10||bytes[at+1]===13)){at+=bytes[at+1]===13&&bytes[at+2]===10?3:2;line++}
      else return;
    }
  }
  function skipLine(){
    while(at<end&&bytes[at]!==10&&bytes[at]!==13)at++;
    if(at<end){at+=bytes[at]===13&&bytes[at+1]===10?2:1;line++}
  }
  function next(){
    if(started)skipLine();
    for(started=true;;skipLine()){
      blank();
      if(at>=end)return false;
      const c=bytes[at];
      if(c===10||c===13)continue;
      if(comment&&c===comment){note?.(bytes,at,line);continue}
      return true;
    }
  }
  function ended(){blank();const c=bytes[at];return at>=end||c===10||c===13||comment>0&&c===comment}
  // Move past this exact word, or stay put.
  function take(word){
    blank();
    for(let i=0;i<word.length;i++)if(bytes[at+i]!==word.charCodeAt(i))return false;
    const c=bytes[at+word.length];
    if(c>32&&c!==comment)return false;
    at+=word.length;return true;
  }
  function word(){
    blank();const start=at;
    while(at<end&&bytes[at]>32&&!(comment&&bytes[at]===comment))at++;
    return asText(bytes.subarray(start,at));
  }
  // Everything left on the line, exactly as written.
  function rest(){
    const start=at;
    while(at<end&&bytes[at]!==10&&bytes[at]!==13)at++;
    return bytes.subarray(start,at);
  }
  // NaN when the next word is missing or is not a decimal number.
  function number(stop=0){
    blank();
    const start=at;
    let i=at,c=bytes[i],value=0,digits=0,power=0,any=false,long=false;
    const negative=c===45;
    if(negative||c===43)c=bytes[++i];
    for(;c>=48&&c<=57;c=bytes[++i]){
      any=true;
      if(digits<15){value=value*10+c-48;if(value)digits++}else{long=true;power++}
    }
    if(c===46)for(c=bytes[++i];c>=48&&c<=57;c=bytes[++i]){
      any=true;
      if(digits<15){value=value*10+c-48;if(value)digits++;power--}else long=true;
    }
    if(any&&(c===101||c===69)){
      let k=i+1,exponent=0;const down=bytes[k]===45;
      if(down||bytes[k]===43)k++;
      if(bytes[k]>=48&&bytes[k]<=57){
        for(;bytes[k]>=48&&bytes[k]<=57;k++)exponent=Math.min(9999,10*exponent+bytes[k]-48);
        power+=down?-exponent:exponent;i=k;c=bytes[i];
      }
    }
    at=i;
    if(!any||c>32&&c!==comment&&c!==stop){while(at<end&&bytes[at]>32)at++;return NaN}
    if(long||power>22||power<-22)return Number(String.fromCharCode.apply(null,bytes.subarray(start,i)));
    value=power<0?value/TENS[-power]:value*TENS[power];
    return negative?-value:value;
  }
  // An OBJ corner such as 7, -2, 7/1, 7//3 or 7/1/3. Returns the point number
  // and keeps the texture number, or 0 without one, for the caller.
  let texture=0;
  function corner(){
    const value=number(47);texture=0;
    if(bytes[at]===47){
      at++;
      if(bytes[at]!==47&&bytes[at]>32)texture=number(47)||0;
      while(at<end&&bytes[at]>32)at++;
    }
    return value;
  }
  return {next,ended,take,word,rest,number,corner,get texture(){return texture},get line(){return line},get at(){return at}};
}

// ---- Text out ---------------------------------------------------------
function textWriter(size=65536){
  let bytes=new Uint8Array(size),at=0;
  const scratch=new Uint8Array(40);
  function room(n){
    if(at+n<=bytes.length)return;
    const next=new Uint8Array(Math.max(2*bytes.length,at+n));next.set(bytes);bytes=next;
  }
  function text(s){room(s.length);for(let i=0;i<s.length;i++)bytes[at++]=s.charCodeAt(i)}
  // n is a whole number below 2^53, with this many of its digits after the point.
  function digits(n,decimals,negative){
    let k=0;
    const high=Math.floor(n/1e8);let low=n-high*1e8|0,rest=high;
    if(high)for(;k<8;){scratch[k++]=48+low%10;low=low/10|0}
    while(rest>2147483647){const next=Math.floor(rest/10);scratch[k++]=48+rest-10*next;rest=next}
    for(let v=high?rest|0:low;v;v=v/10|0)scratch[k++]=48+v%10;
    while(k<=decimals)scratch[k++]=48;
    let from=0;while(from<decimals&&scratch[from]===48)from++;
    room(k+2);
    if(negative)bytes[at++]=45;
    for(let i=k-1;i>=decimals;i--)bytes[at++]=scratch[i];
    if(from<decimals){bytes[at++]=46;for(let i=decimals-1;i>=from;i--)bytes[at++]=scratch[i]}
  }
  // The shortest plain decimal that puts a local float back exactly, once the
  // reader undoes the file's scale and center.
  function decimal(local,scale,center){
    const x=local*scale+center,size=Math.abs(x);
    if(!size){text('0');return}
    let places=6;
    if(size<1)for(let t=size;t<1&&places<20;t*=10)places++;
    else for(let t=size;t>=10&&places>0;t/=10)places--;
    for(;places<=22;places++){
      const n=Math.round(size*TENS[places]);
      if(n>9e15)break;
      const near=n/TENS[places];
      if(Math.fround(((x<0?-near:near)-center)/scale)===local){digits(n,places,x<0);return}
    }
    text(String(x));
  }
  // A number rounded to this many places, without zeros at its end.
  function fixed(x,places){
    const n=Math.round(Math.abs(x)*TENS[places]);
    if(n)digits(n,places,x<0);else text('0');
  }
  return {text,decimal,fixed,whole:n=>digits(n,0,false),done:()=>bytes.subarray(0,at)};
}
// Typed arrays travel inside JSON as base64, a quarter of their decimal size.
function toBase64(view){
  const bytes=new Uint8Array(view.buffer,view.byteOffset,view.byteLength),parts=[];
  for(let i=0;i<bytes.length;i+=24576)parts.push(btoa(String.fromCharCode.apply(null,bytes.subarray(i,i+24576))));
  return parts.join('');
}
function fromBase64(text,Type){
  let raw;
  try{raw=atob(text)}catch{throw Error('This project file is damaged: its packed numbers cannot be read.')}
  const bytes=new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
  if(bytes.length%Type.BYTES_PER_ELEMENT)throw Error('Invalid packed data');
  return new Type(bytes.buffer);
}

// ---- Shared mesh building ---------------------------------------------
// Collects a surface in the file's own units, then keeps it centered at unit
// size with the source transform, so exports return to the original place.
function meshBuilder(format){
  const points=growing(Float64Array,3072),faces=growing(Uint32Array,3072),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  let colors=null,skipped=0,crossed=0;
  const ring=[];
  function point(x,y,z,where){
    if(points.length>=3*MAX_POINTS)throw Error(`${format} exceeds ${MAX_POINTS.toLocaleString()} points. Reduce the mesh before importing.`);
    // NaN fails this comparison too.
    if(!(Math.abs(x)<=1e12&&Math.abs(y)<=1e12&&Math.abs(z)<=1e12))throw Error(`Invalid ${format} vertex${where}.`);
    if(x<lo[0])lo[0]=x;if(x>hi[0])hi[0]=x;if(y<lo[1])lo[1]=y;if(y>hi[1])hi[1]=y;if(z<lo[2])lo[2]=z;if(z>hi[2])hi[2]=z;
    points.add(x,y,z);return points.length/3-1;
  }
  // Paint the point added last, or point `id` when a file is painted in order
  // afterwards. Points before the first color stay bare.
  function color(r,g,b,scale=1,id=points.length/3-1){
    const at=4*id;
    colors??=growing(Uint8Array,Math.max(4096,at+4));
    if(colors.length<at)colors.append(new Uint8Array(at-colors.length));
    const channel=v=>{v=Math.round(v*scale);if(!(v>=0&&v<=255))throw Error(`Invalid ${format} color.`);return v};
    colors.add(channel(r),channel(g),channel(b));colors.push(255);
  }
  function triangle(a,b,c){
    if(faces.length>=MAX_INDICES)throw Error(`${format} exceeds ${MAX_TRIANGLES.toLocaleString()} triangles. Reduce the mesh before importing.`);
    faces.add(a,b,c);
  }
  // Any outline becomes triangles. Repeated corners cover no surface: drop
  // them, and count the outlines that vanish so the import can say so. A
  // `lenient` file keeps outlines that cross themselves, as a plain fan.
  function polygon(ids,where,lenient=false){
    const count=points.length/3;
    if(ids.length===3){
      const a=ids[0],b=ids[1],c=ids[2];
      if(Number.isInteger(a)&&Number.isInteger(b)&&Number.isInteger(c)&&a>=0&&b>=0&&c>=0&&a<count&&b<count&&c<count){
        if(a===b||b===c||a===c)skipped++;else triangle(a,b,c);
        return;
      }
    }
    ring.length=0;
    for(const v of ids){
      if(!(Number.isInteger(v)&&v>=0&&v<count))throw Error(`Invalid ${format} face index${where}.`);
      if(v!==ring.at(-1))ring.push(v);
    }
    while(ring.length>1&&ring[0]===ring.at(-1))ring.pop();
    if(ids.length<3)throw Error(`${format} face needs three corners${where}.`);
    if(ring.length<ids.length)skipped++;
    if(ring.length<3)return;
    if(ring.length===3){triangle(ring[0],ring[1],ring[2]);return}
    const fan=()=>{crossed++;for(let i=2;i<ring.length;i++)if(ring[i]!==ring[0]&&ring[i-1]!==ring[0]&&ring[i]!==ring[i-1])triangle(ring[0],ring[i-1],ring[i])};
    if(new Set(ring).size!==ring.length&&lenient){fan();return}
    if(new Set(ring).size!==ring.length)throw Error(`Triangulate the polygon${where} first. It meets itself.`);
    if(simpleFan(points.data,ring)){for(let i=2;i<ring.length;i++)triangle(ring[0],ring[i-1],ring[i]);return}
    let cut;
    try{cut=triangulate(flatOutline(points.data,ring))}catch{cut=null}
    // A bent quad may have no flat outline. Its first diagonal still fits.
    if(!cut&&ring.length===4)cut=[0,1,2,0,2,3];
    if(!cut&&lenient){fan();return}
    if(!cut)throw Error(`Triangulate the polygon${where} first. Its outline crosses itself.`);
    for(let i=0;i<cut.length;i+=3)triangle(ring[cut[i]],ring[cut[i+1]],ring[cut[i+2]]);
  }
  function finish(){
    if(!faces.length)throw Error(`No ${format} surface found.`);
    const model=importedMesh(points.data.subarray(0,points.length),faces.done(),lo,hi);
    if(colors){
      if(colors.length<model.paint.length)colors.append(new Uint8Array(model.paint.length-colors.length));
      model.paint=colors.done();
    }
    if(skipped)model.skippedFaces=skipped;
    return model;
  }
  return {point,color,triangle,polygon,finish,skip(){skipped++},get crossed(){return crossed},get count(){return points.length/3},get faceCount(){return faces.length/3}};
}
// Renderers split points wherever a texture or a hard edge changes, which
// would tear under a brush. Join exactly equal points of the same object.
function joinSeams(model){
  const {p,faces,weights,paint,owners,levels}=model,count=weights.length,ids=new Uint32Array(count),kept=[];
  const words=new Uint32Array(p.buffer,p.byteOffset,p.length),limit=(1<<Math.ceil(Math.log2(2*count+2)))-1,table=new Int32Array(limit+1).fill(-1);
  for(let v=0;v<count;v++){
    const x=p[3*v],y=p[3*v+1],z=p[3*v+2],owner=owners?.[v]??0;
    let h=Math.imul(x?words[3*v]:0,0x9E3779B1)^owner;h=Math.imul(h^h>>>15,0x85EBCA6B)^(y?words[3*v+1]:0);h=Math.imul(h^h>>>13,0xC2B2AE35)^(z?words[3*v+2]:0);h=Math.imul(h^h>>>16,0x9E3779B1);
    let slot=(h^h>>>15)&limit;
    for(;table[slot]>=0;slot=slot+1&limit){const q=kept[table[slot]];if(p[3*q]===x&&p[3*q+1]===y&&p[3*q+2]===z&&(owners?.[q]??0)===owner)break}
    if(table[slot]<0)table[slot]=kept.push(v)-1;
    ids[v]=table[slot];
  }
  if(kept.length===count)return {model,joined:0};
  const out=growing(Uint32Array,faces.length+3);
  for(let i=0;i<faces.length;i+=3){const a=ids[faces[i]],b=ids[faces[i+1]],c=ids[faces[i+2]];if(a!==b&&b!==c&&a!==c)out.add(a,b,c)}
  if(!out.length)return {model,joined:0};
  const next=singleLevel(new Float32Array(3*kept.length),new Float32Array(kept.length),out.done());
  kept.forEach((v,i)=>{next.p.set(p.subarray(3*v,3*v+3),3*i);next.mask[i]=weights[v];next.paint.set(paint.subarray(4*v,4*v+4),4*i)});
  const base=next.levels[0];base.source=levels[0].source;base.name=levels[0].name;
  if(owners)next.owners=Uint32Array.from(kept,v=>owners[v]);
  if(levels[0].partNames){
    const before=meshIslands(model).labels;
    base.partNames=meshIslands(next).groups.map(g=>levels[0].partNames[before[kept[g[0]]]]);
  }
  for(const key of ['notes','instances','skippedFaces'])if(model[key]!==undefined)next[key]=model[key];
  return {model:next,joined:count-kept.length};
}
function importedMesh(p,faces,lo,hi){
  const center=lo.map((v,k)=>(v+hi[k])/2),scale=Math.max(...hi.map((v,k)=>v-lo[k]))/2;
  if(!(scale>=1e-12))throw Error('Mesh has no usable extent.');
  const local=new Float32Array(p.length);
  for(let i=0;i<p.length;i++)local[i]=(p[i]-center[i%3])/scale;
  const model=singleLevel(local,new Float32Array(p.length/3),faces);
  model.levels[0].source={center,scale};
  return model;
}
function outlineNormal(p,ids){
  const area=[0,0,0],o=3*ids[0];
  for(let i=1;i<ids.length-1;i++){
    const v=3*ids[i],w=3*ids[i+1];
    for(let k=0;k<3;k++){const a=(k+1)%3,b=(k+2)%3;area[k]+=(p[v+a]-p[o+a])*(p[w+b]-p[o+b])-(p[v+b]-p[o+b])*(p[w+a]-p[o+a])}
  }
  return area;
}
const widest=area=>{const size=area.map(Math.abs);return size.indexOf(Math.max(...size))};
// Looking along the widest side, does every wedge from the first corner turn
// the same way without going around it? Then a plain fan covers the outline.
function simpleFan(p,ids){
  const area=outlineNormal(p,ids),axis=widest(area),a=(axis+1)%3,b=(axis+2)%3,o=3*ids[0];
  let turn=0;
  for(let i=1;i<ids.length-1;i++){
    const v=3*ids[i],w=3*ids[i+1],x=p[v+a]-p[o+a],y=p[v+b]-p[o+b],u=p[w+a]-p[o+a],z=p[w+b]-p[o+b],cross=x*z-y*u;
    if(cross*area[axis]<=0)return false;
    turn+=Math.atan2(Math.abs(cross),x*u+y*z);
  }
  return turn<2*Math.PI-1e-10;
}
// The outline seen along its widest side, counterclockwise, near unit size.
function flatOutline(p,ids){
  const area=outlineNormal(p,ids),axis=widest(area),flip=area[axis]<0,a=(axis+1)%3,b=(axis+2)%3,o=3*ids[0];
  const flat=ids.map(v=>[p[3*v+a]-p[o+a],p[3*v+b]-p[o+b]]),size=Math.max(1e-30,...flat.flat().map(Math.abs));
  return flat.map(([x,y])=>[x/size,(flip?-y:y)/size]);
}
const flatTone=(paint,j,k,base)=>Math.round(paint[j+k]+base[k]*(255-paint[j+3]));

// ---- OBJ --------------------------------------------------------------
// Diffuse colors and pictures by material name.
function readMTL(data){
  const file=textReader(data,{comment:35}),materials=new Map();let current=null;
  while(file.next()){
    if(file.take('newmtl')){current={color:null,picture:''};materials.set(asText(file.rest()).trim(),current)}
    else if(current&&file.take('Kd')){const rgb=[file.number(),file.number(),file.number()];if(rgb.every(v=>v>=0&&v<=1))current.color=rgb.map(v=>Math.round(255*v))}
    else if(current&&(file.take('map_Kd')||file.take('map_kd')))current.picture=asText(file.rest()).trim().split(/[\\/]/).pop().replace(/^(-\S+\s+(\S+\s+)*?)(?=\S+\.\w+$)/,'');
  }
  return materials;
}
function importOBJ(data,companions={}){
  const mesh=meshBuilder('OBJ'),polypaint=growing(Uint32Array,64),names=[],starts=[],ids=[];
  // Colors come from .mtl and picture files dropped together with the model.
  const dyes=new Map(),runs=[],spots=growing(Float64Array,1024),slots=growing(Uint32Array,1024),dyed=Object.keys(companions).length>0;
  const digit=c=>c>=48&&c<=57?c-48:c>=97&&c<=102?c-87:c>=65&&c<=70?c-55:-1;
  // ZBrush writes masks and polypaint as comments: #MRGB, then MMRRGGBB each.
  function note(bytes,at){
    if(bytes[at+1]!==77||bytes[at+2]!==82||bytes[at+3]!==71||bytes[at+4]!==66||bytes[at+5]!==32)return;
    for(let i=at+6;;i+=8){
      let value=0;
      for(let k=0;k<8;k++){const d=digit(bytes[i+k]);if(d<0)return;value=16*value+d}
      polypaint.push(value);
    }
  }
  const file=textReader(data,{comment:35,note});
  while(file.next()){
    if(file.take('v')){
      mesh.point(file.number(),file.number(),file.number(),' on line '+file.line);
      if(file.ended())continue;
      // Many programs append a color: v x y z r g b, each channel from 0 to 1.
      const r=file.number(),g=file.number(),b=file.number();
      if(r>=0&&r<=1&&g>=0&&g<=1&&b>=0&&b<=1&&file.ended())mesh.color(r,g,b,255);
    }else if(file.take('f')){
      ids.length=0;
      while(!file.ended()){
        const v=file.corner(),id=v<0?mesh.count+v:v-1,t=file.texture;ids.push(id);
        // The first texture spot of a point stands for all of them.
        if(dyed&&t&&id>=0&&id<mesh.count){
          while(slots.length<mesh.count)slots.push(0);
          if(!slots.data[id])slots.data[id]=t<0?spots.length/2+t+1:t;
        }
      }
      mesh.polygon(ids,' on line '+file.line);
    }else if(dyed&&file.take('vt')){spots.push(file.number());spots.push(file.ended()?0:file.number())}
    else if(dyed&&file.take('usemtl'))runs.push([mesh.faceCount,asText(file.rest()).trim()]);
    else if(dyed&&file.take('mtllib')){
      const name=asText(file.rest()).trim().split(/[\\/]/).pop();
      if(companions[name])for(const [key,value] of readMTL(companions[name]))dyes.set(key,value);
    }else if(file.take('o')||file.take('g')){
      const name=asText(file.rest()).trim();
      if(name&&name!=='default'&&name!=='off'){
        if(starts.at(-1)===mesh.faceCount){starts.pop();names.pop()}
        starts.push(mesh.faceCount);names.push(name.replace(/[\x00-\x1f]/g,' ').slice(0,48));
      }
    }
  }
  const model=mesh.finish();
  if(polypaint.length===model.weights.length)for(let v=0;v<polypaint.length;v++){
    const c=polypaint.data[v];
    model.weights[v]=1-(c>>>24)/255;model.paint.set([c>>>16&255,c>>>8&255,c&255,255],4*v);
  }
  if(names.length)namePieces(model,names,starts);
  if(dyes.size)dyePoints(model,dyes,runs,{spots,slots},companions);
  return model;
}
function dyePoints(model,dyes,runs,{spots,slots},companions){
  const {faces,paint}=model,maps=new Map();
  for(let r=0;r<runs.length;r++){
    const material=dyes.get(runs[r][1]);if(!material)continue;
    const bytes=material.picture&&companions[material.picture];
    let uv=null;
    if(bytes){uv=maps.get(material)?.uv??new Float32Array(2*model.weights.length).fill(NaN);maps.set(material,{bytes:asBytes(bytes),type:'',uv,first:0,factor:[1,1,1],clamp:[false,false]})}
    for(let j=3*runs[r][0],end=3*(runs[r+1]?.[0]??faces.length/3);j<end;j++){
      const v=faces[j],slot=slots.data[v]-1;
      if(uv&&slot>=0&&v<slots.length){uv[2*v]=spots.data[2*slot];uv[2*v+1]=1-spots.data[2*slot+1]}
      else if(material.color&&!paint[4*v+3])paint.set([...material.color,255],4*v);
    }
  }
  if(maps.size)model.textures=[...maps.values()];
}
// Give every connected piece the name of the object its first face came from.
function namePieces(model,names,starts){
  const {labels,groups}=meshIslands(model),list=new Array(groups.length).fill('');
  for(let i=0,next=0,name='';i<model.faces.length;i+=3){
    while(next<starts.length&&starts[next]<=i/3)name=names[next++];
    const part=labels[model.faces[i]];
    if(!list[part])list[part]=name;
  }
  if(list.some(Boolean))model.levels[0].partNames=list;
}
// Point and face records shared by OBJ exports and projects. `rgb` appends
// colors to each point; `polypaint` adds them as a ZBrush comment block too.
function writeGeometry(out,{positions,p,faces,levels,paint,weights,mask},{rgb=null,polypaint=false,groups=null}={}){
  const {scale,center}=levels?.[0].source??{scale:1,center:[0,0,0]},points=p??positions;
  for(let i=0,j=0;i<points.length;i+=3,j+=4){
    out.text('v ');out.decimal(points[i],scale,center[0]);out.text(' ');out.decimal(points[i+1],scale,center[1]);out.text(' ');out.decimal(points[i+2],scale,center[2]);
    if(rgb)for(let k=0;k<3;k++)out.text(' '+(flatTone(paint,j,k,rgb)/255).toFixed(4));
    out.text('\n');
  }
  if(polypaint){
    const shield=mask??weights,hex=v=>v.toString(16).padStart(2,'0');
    for(let v=0;v<points.length/3;v++){
      if(v%64===0)out.text((v?'\n':'')+'#MRGB ');
      out.text(hex(Math.round(255*(1-(shield?.[v]??0))))+[0,1,2].map(k=>hex(flatTone(paint,4*v,k,rgb))).join(''));
    }
    out.text('\n');
  }
  // Blender and engines list objects. ZBrush, the reader of polypaint, turns
  // groups into polygroups. Files with both lines confuse some loaders.
  let current=-1;
  for(let i=0;i<faces.length;i+=3){
    if(groups){const part=groups.labels[faces[i]];if(part!==current){current=part;out.text(`${polypaint?'g':'o'} ${groups.names[part]}\n`)}}
    out.text('f ');out.whole(faces[i]+1);out.text(' ');out.whole(faces[i+1]+1);out.text(' ');out.whole(faces[i+2]+1);out.text('\n');
  }
}
// OBJ has no spaces or non-ASCII in portable group names.
function namedGroups(model){
  const names=model.levels[0].partNames;
  if(!names||model.weights===undefined)return null;
  const seen=new Map();
  return {labels:meshIslands(model).labels,names:names.map((name,i)=>{
    const clean=(name||'Part '+(i+1)).normalize('NFKD').replace(/[^\x21-\x7e]+/g,'_').replace(/^_+|_+$/g,'')||'Part_'+(i+1),n=(seen.get(clean)??0)+1;
    seen.set(clean,n);return n>1?clean+'_'+n:clean;
  })};
}
function writeOBJ(model,rgb=null,polypaint=false){
  const out=textWriter(40*model.p.length/3+16*model.faces.length/3+256);
  writeGeometry(out,model,{rgb,polypaint,groups:namedGroups(model)});
  return out.done();
}
const obj=(model,rgb=null)=>asText(writeOBJ(model,rgb)).trimEnd();

// ---- OFF --------------------------------------------------------------
function importOFF(data){
  const mesh=meshBuilder('OFF'),file=textReader(data,{comment:35});
  // Letters say what follows the place of a point: C a color, N a normal, ST a
  // spot on a picture.
  const header=file.next()?file.word():'',kind=/^((?:ST|C|N)*)OFF$/.exec(header);
  if(!kind)throw Error('Expected an ASCII OFF file.');
  const spots=kind[1].includes('ST')?2:0,letters=kind[1].replace('ST',''),colored=letters.includes('C'),facing=letters.includes('N')?3:0;
  if(file.ended()&&!file.next())throw Error('Missing OFF counts.');
  const points=file.number(),polygons=file.number();file.number();
  if(!(Number.isInteger(points)&&Number.isInteger(polygons)&&points>=3&&polygons>=1&&file.ended())||points>MAX_POINTS||polygons>MAX_TRIANGLES)throw Error('Invalid or oversized OFF counts.');
  const ids=[],row=[],kept=growing(Float32Array,colored?4096:0);
  let width=0;
  for(let i=0;i<points;i++){
    const where=' '+(i+1);
    if(!file.next())throw Error('Missing OFF vertex'+where+'.');
    mesh.point(file.number(),file.number(),file.number(),where);
    if(kind[1]){
      row.length=0;while(!file.ended())row.push(file.number());
      row.length=Math.max(0,row.length-spots);
      if(colored){
        width||=Math.max(row.length,facing+3);
        if(row.length<width)throw Error('Missing OFF color at vertex'+where+'.');
        if(row.length>width)throw Error('Unexpected data at OFF vertex'+where+'.');
        kept.append(row);
      }
    }
    if(!file.ended())throw Error('Unexpected data at OFF vertex'+where+'.');
  }
  if(colored){
    // MeshLab writes the color before the normal, others after it. The whole
    // file decides: a color is never negative, and a normal is usually 1 long.
    const data=kept.data,misfit=(color,normal)=>{
      let bad=0;
      for(let i=0;i<kept.length;i+=width){
        let low=0,high=0,split=0;
        for(let k=i+color;k<i+color+width-facing;k++){low=Math.min(low,data[k]);high=Math.max(high,data[k]);split+=data[k]%1!==0}
        if(low<0||high>255)bad+=1e7;
        if(split&&high>1)bad++;
        if(Math.abs(Math.hypot(data[i+normal],data[i+normal+1],data[i+normal+2])-1)>.01)bad++;
      }
      return bad;
    },at=facing&&misfit(3,0)<=misfit(0,width-3)?3:0;
    // Full brightness is 1 in some files and 255 in others.
    let peak=0;for(let i=at;i<kept.length;i+=width)peak=Math.max(peak,data[i],data[i+1],data[i+2]);
    for(let i=0;i<points;i++)mesh.color(data[i*width+at],data[i*width+at+1],data[i*width+at+2],peak<=1?255:1,i);
  }
  for(let i=0;i<polygons;i++){
    const where=' at face '+(i+1);
    if(!file.next())throw Error('Missing OFF record'+where+'.');
    const size=file.number();
    if(!(Number.isInteger(size)&&size>=3&&size<=1024))throw Error('Invalid OFF corner count'+where+'.');
    ids.length=0;for(let k=0;k<size;k++)ids.push(file.number());
    mesh.polygon(ids,where);
    // Up to four numbers may follow: a color map entry or a face color.
    let extra=0;while(!file.ended()){file.number();extra++}
    if(extra>4)throw Error('Unexpected OFF data'+where+'.');
  }
  if(file.next())throw Error('Unexpected trailing OFF data.');
  return mesh.finish();
}
function writeOFF({p,faces,levels}){
  const out=textWriter(40*p.length/3+16*faces.length/3+256),{scale,center}=levels?.[0].source??{scale:1,center:[0,0,0]};
  out.text(`OFF\n${p.length/3} ${faces.length/3} 0\n`);
  for(let i=0;i<p.length;i+=3){out.decimal(p[i],scale,center[0]);out.text(' ');out.decimal(p[i+1],scale,center[1]);out.text(' ');out.decimal(p[i+2],scale,center[2]);out.text('\n')}
  for(let i=0;i<faces.length;i+=3){out.text('3 ');out.whole(faces[i]);out.text(' ');out.whole(faces[i+1]);out.text(' ');out.whole(faces[i+2]);out.text('\n')}
  return out.done();
}
const off=model=>asText(writeOFF(model));

// ---- STL --------------------------------------------------------------
// STL lists loose triangles. Exactly equal corners share one point again: O(1)
// each by hashing the raw bits. Nothing merely close is ever joined.
function cornerWeld(mesh){
  const points=growing(Float64Array,3072),probe=new Float64Array(3),words=new Int32Array(probe.buffer);
  let table=new Int32Array(8192).fill(-1),limit=8191;
  function slotOf(x,y,z){
    probe[0]=x;probe[1]=y;probe[2]=z;
    let h=words[0]^Math.imul(words[1],0x9E3779B1);
    h=Math.imul(h^h>>>15,0x85EBCA6B)^words[2];h=Math.imul(h^h>>>13,0xC2B2AE35)^words[3];
    h=Math.imul(h^h>>>16,0x9E3779B1)^words[4];h=Math.imul(h^h>>>15,0x85EBCA6B)^words[5];
    h=Math.imul(h^h>>>13,0xC2B2AE35);
    return (h^h>>>16)&limit;
  }
  return (x,y,z,where)=>{
    x+=0;y+=0;z+=0; // Minus zero is zero.
    let slot=slotOf(x,y,z);
    for(let p=points.data;table[slot]>=0;slot=slot+1&limit){const i=3*table[slot];if(p[i]===x&&p[i+1]===y&&p[i+2]===z)return table[slot]}
    const id=table[slot]=mesh.point(x,y,z,where);
    points.add(x,y,z);
    if(2*id>limit){
      limit=2*limit+1;table=new Int32Array(limit+1).fill(-1);
      const p=points.data;
      for(let v=0;v<=id;v++){let s=slotOf(p[3*v],p[3*v+1],p[3*v+2]);while(table[s]>=0)s=s+1&limit;table[s]=v}
    }
    return id;
  };
}
function importSTL(data){
  const bytes=asBytes(data),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),mesh=meshBuilder('STL'),weld=cornerWeld(mesh),xyz=new Float64Array(9);
  function facet(index){
    for(let k=0;k<9;k++)if(!(Math.abs(xyz[k])<=1e12))throw Error(`Invalid STL coordinate in triangle ${index+1}.`);
    const same=(i,j)=>xyz[i]===xyz[j]&&xyz[i+1]===xyz[j+1]&&xyz[i+2]===xyz[j+2];
    // Skip collapsed triangles before welding, so none leaves a loose point.
    if(same(0,3)||same(0,6)||same(3,6)){mesh.skip();return}
    mesh.triangle(weld(xyz[0],xyz[1],xyz[2],''),weld(xyz[3],xyz[4],xyz[5],''),weld(xyz[6],xyz[7],xyz[8],''));
  }
  const count=bytes.length>=84?view.getUint32(80,true):0;
  // Some binary files start with "solid". The exact length settles it.
  if(bytes.length===84+50*count&&bytes.length>=84){
    if(count>MAX_TRIANGLES)throw Error(`STL exceeds ${MAX_TRIANGLES.toLocaleString()} triangles. Reduce the mesh before importing.`);
    for(let i=0,at=96;i<count;i++,at+=50){for(let k=0;k<9;k++)xyz[k]=view.getFloat32(at+4*k,true);facet(i)}
    return mesh.finish();
  }
  const file=textReader(bytes);
  const expect=(words,what)=>{for(const w of words)if(!file.take(w))throw Error(`Expected "${words.join(' ')}" in STL${what}.`)};
  if(!file.next()||!file.take('solid'))throw Error('Expected a complete STL file.');
  let index=0,open=true;
  while(file.next()){
    const where=' at line '+file.line;
    if(!open){expect(['solid'],where);open=true;continue}
    if(file.take('endsolid')){open=false;continue}
    expect(['facet','normal'],where);
    for(let k=0;k<3;k++)if(!Number.isFinite(file.number()))throw Error('Invalid STL normal'+where+'.');
    if(!file.next())break;expect(['outer','loop'],where);
    for(let i=0;i<9;i+=3){
      if(!file.next())throw Error('Unfinished STL triangle'+where+'.');
      expect(['vertex'],where);xyz[i]=file.number();xyz[i+1]=file.number();xyz[i+2]=file.number();
      if(!file.ended())throw Error('Invalid STL vertex'+where+'.');
    }
    if(!file.next())break;expect(['endloop'],where);
    if(!file.next())break;expect(['endfacet'],where);
    facet(index++);
  }
  if(open)throw Error('STL ends in the middle of a solid.');
  return mesh.finish();
}
function binarySTL({p,faces,levels}){
  const count=faces.length/3,data=new DataView(new ArrayBuffer(84+50*count)),coord=sourceCoordinates(p,levels);
  data.setUint32(80,count,true);
  for(let i=0,at=84;i<faces.length;i+=3,at+=50){
    const a=faces[i]*3,b=faces[i+1]*3,c=faces[i+2]*3;
    const ux=p[b]-p[a],uy=p[b+1]-p[a+1],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vy=p[c+1]-p[a+1],vz=p[c+2]-p[a+2];
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx,length=Math.sqrt(x*x+y*y+z*z)||1;
    data.setFloat32(at,x/length,true);data.setFloat32(at+4,y/length,true);data.setFloat32(at+8,z/length,true);
    for(let k=0;k<3;k++){data.setFloat32(at+12+4*k,coord(a+k),true);data.setFloat32(at+24+4*k,coord(b+k),true);data.setFloat32(at+36+4*k,coord(c+k),true)}
  }
  return data.buffer;
}

// ---- PLY --------------------------------------------------------------
const PLY_TYPES={char:['getInt8',1],int8:['getInt8',1],uchar:['getUint8',1],uint8:['getUint8',1],short:['getInt16',2],int16:['getInt16',2],ushort:['getUint16',2],uint16:['getUint16',2],
  int:['getInt32',4],int32:['getInt32',4],uint:['getUint32',4],uint32:['getUint32',4],float:['getFloat32',4],float32:['getFloat32',4],double:['getFloat64',8],float64:['getFloat64',8]};
// The header names every column, so unknown columns and whole unknown element
// tables can be stepped over instead of refusing the file.
function plyHeader(bytes){
  const marker=/^end_header[ \t]*(\r\n|\n|\r)/m.exec(new TextDecoder('latin1').decode(bytes.subarray(0,65536)));
  if(!marker||!/^ply\s/.test(marker.input))throw Error('Expected a PLY header.');
  let format='';const elements=[];
  for(const line of marker.input.slice(0,marker.index).split(/\r\n?|\n/).slice(1)){
    const [kind,...rest]=line.trim().split(/\s+/);
    if(kind==='format'){format=rest[0];if(!['ascii','binary_little_endian','binary_big_endian'].includes(format)||rest[1]!=='1.0')throw Error('Choose PLY 1.0.')}
    else if(kind==='element'){
      const count=Number(rest[1]);
      if(!Number.isInteger(count)||count<0)throw Error('Invalid PLY element count.');
      elements.push({name:rest[0],count,columns:[]});
    }else if(kind==='property'){
      const list=rest[0]==='list',types=list?[rest[1],rest[2]]:[rest[0]],name=rest.at(-1);
      if(!elements.length||!types.every(t=>Object.hasOwn(PLY_TYPES,t))||rest.length!==(list?4:2))throw Error('Invalid PLY property.');
      elements.at(-1).columns.push({name,type:types.at(-1),counter:list?types[0]:null});
    }
  }
  if(!format)throw Error('Missing PLY format.');
  return {format,elements,start:marker.index+marker[0].length};
}
function importPLY(data){
  const bytes=asBytes(data),{format,elements,start}=plyHeader(bytes),mesh=meshBuilder('PLY');
  const vertices=elements.find(e=>e.name==='vertex'),surface=elements.find(e=>e.name==='face');
  if(!vertices?.count||!surface?.count)throw Error('PLY needs both points and faces. Point clouds have no surface to sculpt.');
  if(vertices.count>MAX_POINTS||surface.count>MAX_TRIANGLES)throw Error(`PLY exceeds ${MAX_POINTS.toLocaleString()} points or ${MAX_TRIANGLES.toLocaleString()} triangles.`);
  // One cursor for both encodings: read() returns the next value in the file.
  const file=format==='ascii'?textReader(bytes.subarray(start)):null,view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),little=format!=='binary_big_endian';
  let at=start;
  function read(type){
    if(file){const v=file.number();if(!Number.isFinite(v))throw Error('Invalid PLY record.');return v}
    const [method,size]=PLY_TYPES[type];
    if(at+size>bytes.length)throw Error('Truncated PLY mesh.');
    const v=view[method](at,little);at+=size;return v;
  }
  const column=(...names)=>vertices.columns.findIndex(c=>!c.counter&&names.includes(c.name));
  const axes=['x','y','z'].map(name=>column(name)),rgb=[['red','r','diffuse_red'],['green','g','diffuse_green'],['blue','b','diffuse_blue']].map(names=>column(...names));
  if(axes.includes(-1))throw Error('PLY points need X, Y and Z.');
  const colored=!rgb.includes(-1),shade=colored?{uchar:1,uint8:1,ushort:1/257,uint16:1/257,float:255,float32:255,double:255,float64:255}[vertices.columns[rgb[0]].type]:0;
  const corners=surface.columns.findIndex(c=>c.counter&&/^vertex_ind(ex|ices)$/.test(c.name));
  if(corners<0)throw Error('PLY faces need a vertex_indices list.');
  const row=[],ids=[];
  // Nearly every binary file stores plain float points and triangle lists.
  // Read those two tables straight from their fixed offsets.
  function quickPoints(){
    if(file||vertices.columns.some(c=>c.counter)||!axes.every(c=>/^float(32)?$/.test(vertices.columns[c].type)))return false;
    let stride=0;const at0=vertices.columns.map(c=>{const o=stride;stride+=PLY_TYPES[c.type][1];return o}),bytesOnly=!colored||rgb.every(c=>PLY_TYPES[vertices.columns[c].type][1]===1);
    if(!bytesOnly||at+stride*vertices.count>bytes.length)return false;
    const [x,y,z]=axes.map(c=>at0[c]),[r,g,b]=colored?rgb.map(c=>at0[c]):[0,0,0];
    for(let i=0;i<vertices.count;i++,at+=stride){
      mesh.point(view.getFloat32(at+x,little),view.getFloat32(at+y,little),view.getFloat32(at+z,little),' in vertex');
      if(colored)mesh.color(bytes[at+r],bytes[at+g],bytes[at+b]);
    }
    return true;
  }
  function quickFace(){
    if(file||surface.columns.length!==1||PLY_TYPES[surface.columns[0].counter][1]!==1||PLY_TYPES[surface.columns[0].type][1]!==4||bytes[at]!==3||at+13>bytes.length)return false;
    ids.length=3;ids[0]=view.getUint32(at+1,little);ids[1]=view.getUint32(at+5,little);ids[2]=view.getUint32(at+9,little);at+=13;return true;
  }
  for(const element of elements)if(element!==vertices||!quickPoints())for(let i=0;i<element.count;i++){
    if(element===surface&&quickFace()){mesh.polygon(ids,' in face');continue}
    const where=` in ${element.name} ${i+1}`;
    if(file&&!file.next())throw Error('Missing PLY record'+where+'.');
    for(let c=0;c<element.columns.length;c++){
      const {type,counter}=element.columns[c];
      if(!counter){row[c]=read(type);continue}
      const size=read(counter),mine=element===surface&&c===corners;
      if(!(Number.isInteger(size)&&size>=0&&size<=65535))throw Error('Invalid PLY list'+where+'.');
      if(mine)ids.length=0;
      for(let k=0;k<size;k++){const v=read(type);if(mine)ids.push(v)}
    }
    if(file&&!file.ended())throw Error('Unexpected PLY data'+where+'.');
    if(element===vertices){
      mesh.point(row[axes[0]],row[axes[1]],row[axes[2]],where);
      if(colored&&shade)mesh.color(row[rgb[0]],row[rgb[1]],row[rgb[2]],shade);
    }else if(element===surface)mesh.polygon(ids,where);
  }
  if(file?file.next():at!==bytes.length)throw Error('Unexpected data after the PLY mesh.');
  return mesh.finish();
}
function binaryPLY({p,faces,levels,paint},base){
  const header=asBytes(['ply','format binary_little_endian 1.0',`element vertex ${p.length/3}`,
    'property float x','property float y','property float z','property uchar red','property uchar green',
    'property uchar blue',`element face ${faces.length/3}`,'property list uchar int vertex_indices','end_header',''].join('\n'));
  const data=new DataView(new ArrayBuffer(header.length+p.length*5+faces.length/3*13)),coord=sourceCoordinates(p,levels);
  new Uint8Array(data.buffer).set(header);
  let at=header.length;
  for(let i=0,j=0;i<p.length;i+=3,j+=4,at+=15)for(let k=0;k<3;k++){data.setFloat32(at+4*k,coord(i+k),true);data.setUint8(at+12+k,flatTone(paint,j,k,base))}
  for(let i=0;i<faces.length;i+=3,at+=13){data.setUint8(at,3);for(let k=0;k<3;k++)data.setInt32(at+1+4*k,faces[i+k],true)}
  return data.buffer;
}

// ---- Projects ---------------------------------------------------------
// A project is an ordinary OBJ of the full sculpt. Editing data follows in
// short comment lines that other programs skip, even with fixed line buffers.
function writeProject({positions,weights,paint,levels,level}){
  const base=levels[0],fine=levels.at(-1).faces,out=textWriter(40*positions.length/3+16*fine.length/3+4096);
  const metadata=JSON.stringify({version:3,level,depth:levels.length,baseCount:base.count,
    splits:levels.some(l=>l.splitParts)?levels.slice(1).map(l=>l.splitParts??null):undefined,
    // A single level repeats the OBJ faces, so only layered ones are stored.
    faces:levels.length>1?toBase64(base.faces):undefined,
    mask:weights.some(Boolean)?toBase64(weights):undefined,paint:paint.some(Boolean)?toBase64(paint):undefined,
    source:base.source,rig:base.rig,layers:base.layers,partNames:base.partNames,finishes:base.finishes,locks:base.locks,look:base.look,lens:base.lens,view:base.view})
    .replace(/[^\x20-\x7e]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
  out.text('# Claymaker 4\n');
  writeGeometry(out,{positions,faces:fine,levels});
  for(let i=0;i<metadata.length;i+=96)out.text('# clay '+metadata.slice(i,i+96)+'\n');
  return out.done();
}
const encode=model=>asText(writeProject(model));
function decode(data){
  const bytes=asBytes(data);
  let start=0;while(bytes[start]<=32)start++;
  // A file that is cut short or damaged is said to be so, not left to the JSON parser's words.
  const notesOf=text=>{try{return JSON.parse(text)}catch{throw Error('This project file is cut short or damaged: its notes cannot be read.')}};
  if(bytes[start]===123)return readProject(notesOf(asText(bytes.subarray(start)))); // Legacy .clay
  const file=textReader(bytes),points=growing(Float64Array,3072),faces=growing(Uint32Array,3072),notes=growing(Uint8Array,4096);
  if(!file.next()||!file.take('#')||!file.take('Claymaker')||![3,4].includes(file.number()))throw Error('Not a ClayMaker project');
  while(file.next()){
    if(file.take('v')){
      if(points.length>=3*MAX_POINTS)throw Error('Project exceeds the point limit');
      points.add(file.number(),file.number(),file.number());
    }else if(file.take('f')){
      if(faces.length>=MAX_INDICES)throw Error('Project exceeds the triangle limit');
      const a=file.number(),b=file.number(),c=file.number();
      if(!(Number.isInteger(a)&&Number.isInteger(b)&&Number.isInteger(c)&&a>0&&b>0&&c>0&&a<=MAX_POINTS&&b<=MAX_POINTS&&c<=MAX_POINTS))throw Error('Invalid OBJ record');
      faces.add(a-1,b-1,c-1);
    }else if(file.take('#')&&file.take('clay')){notes.append(file.rest().subarray(1));continue}
    else throw Error('Unexpected OBJ record');
    if(!file.ended())throw Error('Invalid OBJ record');
  }
  const meta=notesOf(asText(notes.done())),shown=faces.done();
  if(meta.version===3){
    const count=points.length/3;
    meta.faces=meta.faces===undefined?shown:fromBase64(meta.faces,Uint32Array);
    meta.mask=meta.mask===undefined?new Float32Array(count):fromBase64(meta.mask,Float32Array);
    if(meta.paint!==undefined)meta.colors=fromBase64(meta.paint,Uint8Array);
  }
  const model=attachMetadata(readProject({...meta,p:points.done()}),meta),expected=model.levels.at(-1).faces;
  if(expected.length!==shown.length||!expected.every((v,i)=>v===shown[i]))throw Error('OBJ topology does not match subdivision data');
  return model;
}
const numbers=list=>Array.isArray(list)||ArrayBuffer.isView(list);
function readProject({version,p,faces,mask,baseCount,depth,level,source,colors,splits},local=false){
  if(![p,faces,mask].every(numbers))throw Error('Invalid project');
  if(source!==undefined){
    const {center,scale}=source;
    if(!Array.isArray(center)||center.length!==3||!center.every(Number.isFinite)||
       !Number.isFinite(scale)||scale<=0||!p.every(Number.isFinite))throw Error('Invalid source transform');
    if(!local)p=p.map((v,i)=>(v-center[i%3])/scale);
  }
  if(![1,2,3].includes(version)||!mask.length||mask.length>MAX_POINTS||
    p.length!==3*mask.length||!faces.length||faces.length%3||faces.length>MAX_INDICES||
    !p.every(x=>Number.isFinite(x)&&Math.abs(x)<10000)||!mask.every(x=>Number.isFinite(x)&&x>=0&&x<=1)||
    !faces.every(x=>Number.isInteger(x)&&x>=0&&x<mask.length))throw Error('Invalid project');
  if(colors!==undefined&&(!numbers(colors)||colors.length!==4*mask.length||
    !colors.every((v,i)=>Number.isInteger(v)&&v>=0&&v<=255&&v<=colors[i-i%4+3])))throw Error('Invalid vertex colors');
  const paint=new Uint8Array(colors??mask.length*4);
  const positions=new Float32Array(p),weights=new Float32Array(mask),indices=new Uint32Array(faces);
  if(version===1){
    const data=singleLevel(positions,weights,indices);
    data.levels[0].source=source;data.paint=paint;
    return data;
  }
  if(!Number.isInteger(depth)||depth<1||depth>MAX_LEVELS||!Number.isInteger(level)||level<0||level>=depth||
     !Number.isInteger(baseCount)||baseCount<1||baseCount>mask.length||
     (splits!==undefined&&(!Array.isArray(splits)||splits.length!==depth-1))||
     indices.some(i=>i>=baseCount))throw Error('Invalid subdivision data');
  let data=singleLevel(positions.subarray(0,3*baseCount),weights.subarray(0,baseCount),indices);
  data.levels[0].source=source;
  for(let i=1;i<depth;i++)data=subdivide(data,false,splits?.[i-1]??null);
  if(data.weights.length!==mask.length)throw Error('Invalid point count');
  return atLevel({positions,weights,paint,levels:data.levels},level);
}

// ---- Sums, pictures and packages --------------------------------------
// The sum that zip and PNG keep of their bytes. `crc` carries it on from earlier bytes.
const CRC_TABLE=Uint32Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xEDB88320^n>>>1:n>>>1;return n});
function crc32(bytes,crc=0){
  let c=~crc>>>0;
  for(let i=0;i<bytes.length;i++)c=CRC_TABLE[(c^bytes[i])&255]^c>>>8;
  return ~c>>>0;
}
function adler32(bytes){
  let a=1,b=0;
  // 5552 bytes are the most that can be added before the sums must be brought down.
  for(let i=0;i<bytes.length;){
    for(const end=Math.min(bytes.length,i+5552);i<end;i++){a+=bytes[i];b+=a}
    a%=65521;b%=65521;
  }
  return (b<<16|a)>>>0;
}
// A PNG of red, green and blue bytes, row after row from the top. The dots are
// stored as they are, not packed: the picture of a painted sculpt is small
// beside the scene it belongs to, and any reader can open it.
function writePNG(width,height,rgb){
  if(!(width>0&&height>0)||rgb.length!==3*width*height)throw Error(`A picture of ${width} by ${height} dots needs ${3*width*height} bytes, not ${rgb.length}.`);
  const row=3*width+1,raw=row*height,lines=new Uint8Array(raw);
  for(let y=0;y<height;y++)lines.set(rgb.subarray(3*width*y,3*width*(y+1)),row*y+1);
  // One stream of blocks of at most 65,535 bytes, each with its length said twice, and a sum at the end.
  const packed=new Uint8Array(2+5*Math.ceil(raw/65535)+raw+4);packed[0]=0x78;packed[1]=1;
  let at=2;
  for(let from=0;from<raw;from+=65535){
    const size=Math.min(65535,raw-from);
    packed[at]=Number(from+size>=raw);packed[at+1]=size&255;packed[at+2]=size>>8;packed[at+3]=~size&255;packed[at+4]=~size>>8&255;
    packed.set(lines.subarray(from,from+size),at+5);at+=5+size;
  }
  new DataView(packed.buffer).setUint32(at,adler32(lines));
  const out=new Uint8Array(8+25+13+12+packed.length+12),view=new DataView(out.buffer);
  out.set([137,80,78,71,13,10,26,10]);at=8;
  const chunk=(type,body)=>{
    view.setUint32(at,body.length);for(let i=0;i<4;i++)out[at+4+i]=type.charCodeAt(i);
    out.set(body,at+8);view.setUint32(at+8+body.length,crc32(out.subarray(at+4,at+8+body.length)));at+=12+body.length;
  };
  // Eight bits each of red, green and blue, in the colors of a screen.
  const head=new Uint8Array(13),sizes=new DataView(head.buffer);sizes.setUint32(0,width);sizes.setUint32(4,height);head[8]=8;head[9]=2;
  chunk('IHDR',head);chunk('sRGB',Uint8Array.of(0));chunk('IDAT',packed);chunk('IEND',new Uint8Array(0));
  return out;
}
// A zip that stores without packing, as a USD package must be. The bytes of
// every file begin at a multiple of `align`: the room is made in the spare
// field of the file's own header. `files` are {name, bytes} in their order.
function storedZip(files,align=64){
  const names=files.map(file=>new TextEncoder().encode(file.name)),spare=[],starts=[],sums=files.map(file=>crc32(file.bytes));
  let size=0;
  files.forEach((file,i)=>{
    const head=size+30+names[i].length;
    // A spare field has four bytes of its own, so a gap smaller than that grows by one step.
    let gap=(align-head%align)%align;if(gap&&gap<4)gap+=align;
    spare.push(gap);starts.push(size);size=head+gap+file.bytes.length;
  });
  const list=size,out=new Uint8Array(list+names.reduce((sum,name)=>sum+46+name.length,22)),view=new DataView(out.buffer);
  // What both headers say of a file: stored, dated the first day a zip can name, its sum and its size twice.
  const facts=(at,i)=>{
    view.setUint16(at,10,true);view.setUint16(at+8,33,true);view.setUint32(at+10,sums[i],true);
    view.setUint32(at+14,files[i].bytes.length,true);view.setUint32(at+18,files[i].bytes.length,true);view.setUint16(at+22,names[i].length,true);
  };
  files.forEach((file,i)=>{
    const at=starts[i],name=at+30;
    view.setUint32(at,0x04034b50,true);facts(at+4,i);view.setUint16(at+28,spare[i],true);out.set(names[i],name);
    if(spare[i]){view.setUint16(name+names[i].length,0x1986,true);view.setUint16(name+names[i].length+2,spare[i]-4,true)}
    out.set(file.bytes,name+names[i].length+spare[i]);
  });
  let at=list;
  files.forEach((file,i)=>{
    view.setUint32(at,0x02014b50,true);view.setUint16(at+4,10,true);facts(at+6,i);view.setUint32(at+42,starts[i],true);out.set(names[i],at+46);
    at+=46+names[i].length;
  });
  view.setUint32(at,0x06054b50,true);view.setUint16(at+8,files.length,true);view.setUint16(at+10,files.length,true);
  view.setUint32(at+12,at-list,true);view.setUint32(at+16,list,true);
  return out;
}
// Paint as a picture, for programs that draw no point colors. Every triangle
// owns a block of two by two dots. Three hold the colors of its corners and the
// fourth continues their run, so a reader that blends between dots shows the
// color the model shows at every place of the triangle. The blocks follow a
// Z-shaped path, which keeps triangles that lie together on the model together
// in the picture: a shrunken copy of it mixes neighbours, not strangers.
const ATLAS_TRIANGLES=2**21;
function paintAtlas({faces,paint},base){
  const total=faces.length/3;
  if(total>ATLAS_TRIANGLES)throw Error(`A picture of the paint holds ${ATLAS_TRIANGLES.toLocaleString('en-US')} triangles. This level has ${total.toLocaleString('en-US')}. Step down a level first.`);
  let bits=0;while(2**bits<total)bits++;
  const width=2<<(bits+1>>1),height=2<<(bits>>1),rgb=new Uint8Array(3*width*height),mean=[0,0,0];
  // Every second bit of a number: the Z-shaped path takes them in turn for across and down.
  const even=n=>{n&=0x55555555;n=(n|n>>1)&0x33333333;n=(n|n>>2)&0x0F0F0F0F;n=(n|n>>4)&0x00FF00FF;return (n|n>>8)&0xFFFF};
  // Where the block of a triangle begins, counted in dots from the top left.
  const across=t=>2*even(t),down=t=>2*even(t>>1);
  for(let t=0;t<total;t++){
    const a=4*faces[3*t],b=4*faces[3*t+1],c=4*faces[3*t+2],dot=3*(down(t)*width+across(t));
    for(let k=0;k<3;k++){
      const first=Math.min(255,flatTone(paint,a,k,base)),second=Math.min(255,flatTone(paint,b,k,base)),third=Math.min(255,flatTone(paint,c,k,base));
      rgb[dot+k]=first;rgb[dot+3+k]=second;rgb[dot+3*width+k]=third;rgb[dot+3*width+3+k]=Math.max(0,Math.min(255,second+third-first));
      mean[k]+=first+second+third;
    }
  }
  // Blocks that no triangle owns take the mean color, so that the rim of a shrunken copy stays clean.
  for(let t=total;4*t<width*height;t++){
    const dot=3*(down(t)*width+across(t));
    for(let k=0;k<3;k++)rgb[dot+k]=rgb[dot+3+k]=rgb[dot+3*width+k]=rgb[dot+3*width+3+k]=Math.round(mean[k]/(3*total));
  }
  return {width,height,rgb,across,down,at:t=>[across(t),down(t)]};
}

// ---- The format table -------------------------------------------------
// read(bytes) returns a model; write(model,{base}) returns bytes. `base` is
// the clay color as three numbers from 0 to 1, used where nothing is painted.
const MODEL_FORMATS={
  clay:{title:'ClayMaker project',suffix:'.clay.obj',button:'save',whole:true,read:decode,write:writeProject,
    about:'Everything stays editable.',use:'Every level, layer, mask and joint. Other programs still open it as OBJ.'},
  // Renderers must split points at texture seams, so joining is the default.
  glb:{title:'glTF 2.0',suffix:'.glb',also:['gltf'],button:'exportGLB',seams:true,read:(data,companions)=>importGLB(data,companions),write:(model,{base})=>binaryGLB(model,base),
    about:'All objects become one sculpt with named parts, in meters. Material and texture colors become paint.',use:'Blender, Unity, Unreal, Godot and the web. Shape and paint.'},
  motion:{title:'Animated glTF',suffix:'-motion.glb',button:'exportClip',needs:'rig',write:(model,{base})=>animatedGLB(model,base,model.levels[0].rig),
    use:'The same, with skeleton, shape keys and every clip.'},
  fbx:{title:'Autodesk FBX',suffix:'.fbx',button:'exportFBX',seams:true,read:(data,companions)=>importFBX(data,companions),write:(model,{base})=>writeFBX(model,{base}),
    about:'All meshes become one sculpt with named parts, in meters. Point colors, material colors and pictures become paint.',
    use:'Maya, 3ds Max, Cinema 4D, MotionBuilder, Unity and Unreal. Shape, paint, parts, skeleton, shape keys and every clip.'},
  usd:{title:'Universal Scene Description',suffix:'.usda',also:['usda','usdc','usdz'],button:'exportUSD',seams:true,read:(data,companions)=>importUSD(data,companions),write:(model,{base})=>writeUSDA(model,base),
    about:'Every mesh becomes a named part, in meters, with its place in the scene applied. Display colors become paint. Text, binary and packages open. Drop the files a scene builds on together with it.',
    use:'Blender, Houdini, Maya, Unreal and Omniverse. Shape, paint, parts and a material per finish. With joints: skeleton, shape keys and every clip.'},
  usdz:{title:'USDZ with a picture',suffix:'.usdz',button:'exportUSDZ',write:(model,{base})=>writeUSDZ(model,base),
    use:'iPhone and iPad, Keynote, and every program that draws no point colors. Paint as a picture, parts, skeleton and clips.'},
  obj:{title:'Wavefront OBJ',suffix:'.obj',button:'exportObj',read:importOBJ,write:model=>writeOBJ(model),
    about:'Polygons become triangles. Object names, point colors, ZBrush polypaint and masks are kept. Drop the .mtl and pictures together with the model to keep their colors.',use:'Nearly every 3D program. Shape and part names.'},
  dyed:{title:'OBJ with color',suffix:'-color.obj',button:'colorOBJ',write:(model,{base})=>writeOBJ(model,base,true),
    use:'ZBrush, MeshLab and Blender. Paint as point colors and polypaint.'},
  stl:{title:'STL',suffix:'.stl',button:'exportSTL',read:importSTL,write:binarySTL,
    about:'Matching corners join into shared points, even across touching shells. STL has no units and no color.',use:'3D printing. Shape only, so check the size in your slicer.'},
  ply:{title:'PLY 1.0',suffix:'.ply',button:'exportPLY',read:importPLY,write:(model,{base})=>binaryPLY(model,base),
    about:'Polygons become triangles. Point colors are kept as opaque paint. Other columns are skipped.',use:'MeshLab, CloudCompare and scanners. Shape and point colors.'},
  off:{title:'Object File Format · OFF',suffix:'.off',button:'exportOFF',read:importOFF,write:writeOFF,
    about:'Polygons become triangles. Point colors are kept, face colors are not.',use:'Geometry research tools. Shape only.'}
};
