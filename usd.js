'use strict';
// Universal Scene Description as text (.usda), the scene format shared by
// Blender, Houdini, Maya, Unreal and Omniverse. Parts become meshes under one
// root, each with its points, triangles, normals and one color per point. A
// finish becomes a UsdPreviewSurface material that reads those colors.
// Only the text form is written and read here. The binary forms (.usdc and
// .usdz) are recognized, and the error says how to get text from them.

// A prim name may hold letters, digits and underscores, and starts with no digit.
function usdName(text,fallback){
  const s=String(text||'').normalize('NFKD').replace(/[^A-Za-z0-9_]+/g,'_').replace(/^_+|_+$/g,'')||fallback;
  return /^[0-9]/.test(s)?'_'+s:s;
}
// Text between quotes, as the bytes of UTF-8: the writer below stores one byte per character.
const usdQuote=text=>'"'+String.fromCharCode(...new TextEncoder().encode(String(text).replace(/[\\"]/g,'\\$&'))).replace(/[\x00-\x1f]/g,c=>'\\x'+c.charCodeAt(0).toString(16).padStart(2,'0'))+'"';
function writeUSDA(model,baseColor){
  const {p,faces,levels,paint}=model,base=levels[0],{partNames,finishes}=base,{scale,center}=base.source??{scale:1,center:[0,0,0]};
  const root=usdName(base.name,'Sculpt'),normal=new Float32Array(p.length);normals(model,normal);
  const out=textWriter(118*p.length/3+10*faces.length+8192),tone=new Float64Array(256);
  for(let i=0;i<256;i++){const c=i/255;tone[i]=c<=.04045?c/12.92:((c+.055)/1.055)**2.4}
  out.text(`#usda 1.0\n(\n    defaultPrim = "${root}"\n    doc = "Written by ClayMaker"\n    metersPerUnit = 1\n    upAxis = "Y"\n)\n\ndef Xform "${root}" (\n    kind = "component"\n)\n{\n`);
  // Lists break into lines of eight, so the file stays readable and no line grows without end.
  const list=(label,count,each,note='')=>{
    out.text(`        ${label} = [`);
    for(let i=0;i<count;i++){if(i)out.text(i%8?', ':',\n            ');each(i)}
    out.text(']'+note+'\n');
  };
  const perPoint=' (\n            interpolation = "vertex"\n        )';
  const used=new Set,taken=new Set(['Looks']),place=new Uint32Array(p.length/3);
  function part(name,title,finish,vertices,offsets){
    let unique=name;for(let n=2;taken.has(unique);n++)unique=name+'_'+n;
    taken.add(unique);used.add(finish);
    const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity],count=vertices?vertices.length:p.length/3,at=i=>vertices?vertices[i]:i;
    for(let i=0;i<count;i++)for(let k=0,v=3*at(i);k<3;k++){const x=p[v+k]*scale+center[k];if(x<lo[k])lo[k]=x;if(x>hi[k])hi[k]=x}
    if(vertices)vertices.forEach((v,i)=>{place[v]=i});
    out.text(`    def Mesh "${unique}" (\n        prepend apiSchemas = ["MaterialBindingAPI"]\n    )\n    {\n`);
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
    out.text(`        uniform token subdivisionScheme = "none"\n`);
    if(title&&title!==unique)out.text(`        custom string userProperties:name = ${usdQuote(title)}\n`);
    out.text('    }\n\n');
  }
  const {groups}=meshIslands(model);
  if(partNames||finishes)groups.forEach((_,id)=>{
    const {vertices,offsets}=islandPatch(model,id);if(!offsets.length)return;
    const title=partNames?.[id]||'Part '+(id+1);
    part(usdName(title,'Part_'+(id+1)),title,finishes?.[id]??'Matte',vertices,offsets);
  });
  else part('Mesh','','Matte',null,null);
  out.text('    def Scope "Looks"\n    {\n');
  for(const finish of PART_FINISHES){
    if(!used.has(finish))continue;
    const [metal,rough]=GLTF_MATERIALS[finish],at=`</${root}/Looks/${finish}`;
    out.text(`        def Material "${finish}"\n        {\n            token outputs:surface.connect = ${at}/Surface.outputs:surface>\n\n            def Shader "Surface"\n            {\n                uniform token info:id = "UsdPreviewSurface"\n`);
    out.text(`                color3f inputs:diffuseColor.connect = ${at}/Color.outputs:result>\n`);
    if(finish==='Glow')out.text(`                color3f inputs:emissiveColor.connect = ${at}/Color.outputs:result>\n`);
    if(finish==='Lacquer')out.text('                float inputs:clearcoat = 1\n                float inputs:clearcoatRoughness = 0.05\n');
    out.text(`                float inputs:metallic = ${metal}\n`);
    if(finish==='Glass')out.text('                float inputs:opacity = 0.35\n');
    out.text(`                float inputs:roughness = ${rough}\n                token outputs:surface\n            }\n\n`);
    out.text(`            def Shader "Color"\n            {\n                uniform token info:id = "UsdPrimvarReader_float3"\n                string inputs:varname = "displayColor"\n                float3 outputs:result\n            }\n        }\n\n`);
  }
  out.text('    }\n}\n');
  return out.done();
}

// ---- Reading ----------------------------------------------------------
// A small reader for the text form: prims in braces, properties with values,
// transforms down the tree. Lists of numbers are read straight from the bytes.
function importUSDA(data){
  const bytes=asBytes(data),end=bytes.length;
  const starts=text=>[...text].every((c,i)=>bytes[i]===c.charCodeAt(0));
  if(starts('PXR-USDC'))throw Error('This is a binary USD file (.usdc). Save it as text (.usda), for example with Blender or usdcat, and open that.');
  if(starts('PK'))throw Error('This is a USD package (.usdz). Unpack it and save the scene as text (.usda), for example with Blender or usdcat.');
  let at=bytes[0]===239&&bytes[1]===187&&bytes[2]===191?3:0;
  if(!starts('#usda')&&!(at&&bytes[3]===35))throw Error('Expected a USD text file: it starts with #usda.');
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
        const value=simple?(shift<0?mantissa/TENS[-shift]:mantissa*TENS[shift]):Number(String.fromCharCode.apply(null,bytes.subarray(from,at)));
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
    if(!det)fail('A transform that flattens the model cannot be undone');
    const r=[(e*k-f*h)/det,(c*h-b*k)/det,(b*f-c*e)/det,0,(f*g-d*k)/det,(a*k-c*g)/det,(c*d-a*f)/det,0,(d*h-e*g)/det,(b*g-a*h)/det,(a*e-b*d)/det,0,0,0,0,1];
    for(let col=0;col<3;col++)r[12+col]=-(m[12]*r[col]+m[13]*r[4+col]+m[14]*r[8+col]);
    return r;
  }
  function opMatrix(name,v){
    const kind=name.split(':')[1];
    if(!v)return identity();
    if(kind==='translate'){const m=identity();m[12]=v[0];m[13]=v[1];m[14]=v[2];return m}
    if(kind==='scale'){const m=identity();m[0]=v[0];m[5]=v[1]??v[0];m[10]=v[2]??v[0];return m}
    if(kind==='transform'){if(v.length!==16)fail('A transform needs sixteen numbers');return Array.from(v)}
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
  let upZ=false,meters=.01,unresolved=0,meshes=0,sums=null,broken=0,loose=false;
  const ascii=(from,to)=>String.fromCharCode.apply(null,bytes.subarray(from,to));
  // Text between brackets after a prim, a variant or the file header: only a few entries matter.
  function metadata(layer){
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
      if(layer&&key==='upAxis')upZ=quoted().toUpperCase()==='Z';
      else if(layer&&key==='metersPerUnit'){const v=numbersOf();if(v&&v[0]>0)meters=v[0]}
      else if(layer&&key==='subLayers'){const from=at;skipValue();if(ascii(from,at).includes('@'))unresolved++}
      else if(key==='active'||key==='instanceable')found[key]=word();
      else if(!taken&&(key==='references'||key==='payload'||key==='inherits'||key==='specializes')){
        // What this prim builds on: prims of this file, named by their path, or other files.
        const list=found[key==='inherits'||key==='specializes'?key:'refs']??=[];
        const one=()=>{
          if(bytes[at]===64){skipValue();found.linked=true;blank(true);if(bytes[at]===60)skipValue()}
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
  const byPath=new Map,LISTS=new Set(['points','faceVertexCounts','faceVertexIndices','primvars:displayColor','primvars:displayColor:indices']);
  // "0:" or "0 :" before the first sample of a moving value.
  const firstMoment=()=>{const w=word();if(!w)fail('Expected a time');if(!w.endsWith(':')){blank();if(bytes[at]!==58)fail('Expected : after a time');at++}blank()};
  // Everything between two braces, up to and with the closing one.
  function inside(path){
    const props={},children=[],sets=[];
    for(;;){
      blank();
      if(at>=end)fail('Unclosed prim');
      if(bytes[at]===125){at++;return {props,children,sets}}
      const first=word();
      if(first==='def'||first==='over'||first==='class'){children.push(prim(first,path));continue}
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
          at++;set.variants.push({name,meta,...inside(null)});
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
        // Of a moving value, the first moment is the model.
        const value=read=>{
          if(!samples)return read();
          if(bytes[at]!==123)fail('Expected { for time samples');
          const open=at;at++;blank();firstMoment();const v=read();at=open;skipValue();return v;
        };
        if(LISTS.has(key)){
          if((props[key]===undefined||!samples)&&(triples||key!=='points'&&key!=='primvars:displayColor'))props[key]={at,samples};
          skipValue();
        }
        else if(key==='xformOpOrder')props[key]=texts();
        else if(key.startsWith('xformOp:')){if(props[key]===undefined||!samples)props[key]=value(numbersOf);else skipValue()}
        else if(key==='orientation'||key==='purpose'||key==='visibility'||key==='userProperties:name')props[key]=value(()=>{blank(true);return bytes[at]===34||bytes[at]===39?quoted():(skipValue(),'')});
        else if(key==='material:binding'){blank(true);if(bytes[at]===60){const from=++at;while(at<end&&bytes[at]!==62)at++;props.look=ascii(from,at).split('/').pop();at++}else skipValue()}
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
  function prim(kind,parent){
    blank(true);const type=bytes[at]===34?'':word();blank(true);
    if(bytes[at]!==34)fail('Expected the name of a prim');
    const name=quoted(),meta=metadata(false);
    blank();if(bytes[at]!==123)fail('Expected { after a prim');
    at++;
    const path=parent===null?null:parent+'/'+name,spec={kind,type,name,meta,...inside(path)};
    if(path!==null)byPath.set(path,spec);
    return spec;
  }
  // ---- Then the scene: every prim put together from what it builds on. ----
  // The strongest word counts: the prim itself, then what it inherits, its chosen
  // variants, and last the prims it refers to.
  const read=list=>{
    if(!list)return undefined;
    if(list.value===undefined){
      at=list.at;
      if(list.samples){if(bytes[at]!==123)fail('Expected { for time samples');at++;blank();firstMoment()}
      list.value=numbersOf();
    }
    return list.value??undefined;
  };
  function choose(source,choices,depth){
    for(const key in source.meta.variants)choices[key]??=source.meta.variants[key];
    if(depth<12)for(const kind of ['inherits','refs','specializes'])for(const path of source.meta[kind]??[]){const to=byPath.get(path);if(to)choose(to,choices,depth+1)}
  }
  function gather(source,choices,parts,depth){
    parts.push(source);
    const follow=kind=>{for(const path of source.meta[kind]??[]){const to=byPath.get(path);if(to&&depth<12)gather(to,choices,parts,depth+1);else unresolved++}};
    follow('inherits');
    for(const set of source.sets){
      const chosen=set.variants.find(v=>v.name===choices[set.name]);
      if(!chosen)continue;
      for(const key in chosen.meta.variants)choices[key]??=chosen.meta.variants[key];
      gather(chosen,choices,parts,depth);
    }
    follow('refs');follow('specializes');
    if(source.meta.linked)unresolved++;
  }
  function compose(specs,parent,shown,depth){
    if(depth>48)throw Error('Prims of this USD file build on each other in a circle.');
    const choices={},parts=[];
    for(const spec of specs)choose(spec,choices,0);
    for(const spec of specs)gather(spec,choices,parts,0);
    const pick=key=>{for(const part of parts)if(part.props[key]!==undefined)return part.props[key]},note=key=>{for(const part of parts)if(part.meta[key]!==undefined)return part.meta[key]};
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
      const own={points:read(pick('points')),faceVertexIndices:read(pick('faceVertexIndices')),faceVertexCounts:read(pick('faceVertexCounts')),
        'primvars:displayColor':read(pick('primvars:displayColor')),'primvars:displayColor:indices':read(pick('primvars:displayColor:indices')),spread:pick('spread'),orientation:pick('orientation'),look:pick('look')};
      if(own.points&&own.faceVertexIndices)addMesh(note('title')||pick('userProperties:name')||specs[0].name,own,world);else broken++;
    }
    if(type==='PointInstancer')unresolved++;
    // Children by name. One stands in the scene when any of its sources defines it:
    // an "over" alone only adjusts a prim that is kept somewhere else.
    const kids=new Map;
    for(const part of parts)for(const child of part.children){
      if(child.kind==='class')continue;
      if(!kids.has(child.name))kids.set(child.name,[]);
      kids.get(child.name).push(child);
    }
    for(const group of kids.values())if(loose||group.some(child=>child.kind==='def'))compose(group,world,!hidden&&type!=='PointInstancer',depth+1);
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
  // The header line, the file's notes, then the prims at the top.
  while(at<end&&bytes[at]!==10)at++;
  metadata(true);
  const roots=[];
  for(;;){
    blank();if(at>=end)break;
    const kind=word();
    if(kind!=='def'&&kind!=='over'&&kind!=='class')fail('Expected def, over or class');
    roots.push(prim(kind,''));
  }
  const adjusts=roots.some(root=>root.kind==='over'),scene=()=>{for(const root of roots)if(root.kind==='def'||loose&&root.kind==='over')compose([root],identity(),true,0)};
  scene();
  // A layer that only adjusts a scene kept elsewhere still holds its meshes. Better those than nothing.
  if(!meshes&&adjusts){
    loose=true;mesh=meshBuilder('USD');names=[];firsts=[];looks=[];unresolved=broken=0;sums=null;
    scene();
    if(meshes)notes.push('This file only adjusts a scene kept in another file. Its meshes were opened as they stand here.');
  }
  const left=broken?` ${broken} ${broken===1?'mesh was':'meshes were'} left out: ${broken===1?'its':'their'} points and faces are missing or do not fit together.`:'';
  if(!meshes)throw Error((unresolved||adjusts?'This USD file holds no mesh of its own. It points to other files, or only adjusts them.':'No USD mesh found.')+left);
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
  if(unresolved)notes.push(`${unresolved} ${unresolved===1?'part points':'parts point'} to other files or scattered copies. Those were not followed.`);
  if(sums)notes.push('Colors per face or per corner became one color per point.');
  if(left)notes.push(left.trim());
  if(mesh.crossed)notes.push(`${mesh.crossed} ${mesh.crossed===1?'polygon crosses itself and was':'polygons cross themselves and were'} filled as a fan.`);
  if(notes.length)model.notes=notes;
  return model;
}
