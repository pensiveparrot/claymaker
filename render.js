'use strict';
// Every look draws the same vertex streams from one WebGL 2 context:
//   Clay    fast shaded sculpting surface, one pass
//   Anime   two flat tones, tinted outlines and a hard cast shadow
//   Studio  soft light, reflections and occlusion, refined while the view rests
const canvas=document.querySelector('canvas');
const gl=canvas.getContext('webgl2',{antialias:true});
if(!gl){
  document.getElementById('status').textContent='WebGL 2 unavailable. Enable graphics acceleration.';
  throw Error('WebGL 2 required');
}
const LOOKS=['Clay','Anime','Studio'];
let look='Clay';
// A lens is how far the eye stands from the middle of the model, counted in
// model radii. Flat has no eye: every sight line runs the same way.
const LENSES={Flat:0,Long:7,Normal:3.5,Wide:2.2};
// One over the eye's distance, in model units. A point at depth z toward the
// eye is drawn 1/(1-lens*z) times its flat size. Zero is the flat view.
let lens=0;
// Uniform locations are looked up once per program, not once per frame.
function makeProgram(vertex,fragment){
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const s=gl.createShader(type);
    gl.shaderSource(s,'#version 300 es\n'+source);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(program,s);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  const places=new Map(),bones=gl.getUniformLocation(program,'bones');
  // Its own unit: two kinds of texture must never share one.
  if(bones){gl.useProgram(program);gl.uniform1i(bones,7)}
  return {program,at(name){
    if(!places.has(name))places.set(name,gl.getUniformLocation(program,name));
    return places.get(name);
  }};
}
const vertexInputs=`
precision highp float;precision highp int;
layout(location=0) in vec3 position;
layout(location=1) in vec3 normal;
layout(location=2) in float mask;
layout(location=3) in vec4 paint;
layout(location=4) in uint kind;
layout(location=5) in uvec2 held;
uniform mat3 rotation;
uniform vec4 viewport;
uniform bool showMask;
uniform bool posed;
uniform sampler2D bones;
uniform float lens;
vec3 at,facing;
// Where a point of the view lands. Flat keeps its distance as depth. Through
// a lens the picture shrinks with distance, and depth is stored as one over
// it, which stays a straight line across a triangle on screen.
vec4 seen(vec3 p,vec2 shift){
  float w=1.-lens*p.z;
  return vec4(p.xy*viewport.xy+(viewport.zw+shift)*w,lens>0.?w-.1:-p.z/100.,w);
}
// From a point toward the eye, in view space.
vec3 eye(vec3 p){return vec3(-lens*p.xy,1.-lens*p.z);}
// During playback the joints move each point here, on the graphics card: by
// its own joint, softened toward the joint before it.
void stand(){
  at=position;facing=normal;
  if(!posed)return;
  int j=int(held.x);float w=float(held.y)/65535.;
  vec4 a=texelFetch(bones,ivec2(0,j),0),b=texelFetch(bones,ivec2(1,j),0),c=texelFetch(bones,ivec2(2,j),0);
  if(w<1.){
    int k=int(texelFetch(bones,ivec2(3,j),0).x);
    a=mix(texelFetch(bones,ivec2(0,k),0),a,w);b=mix(texelFetch(bones,ivec2(1,k),0),b,w);c=mix(texelFetch(bones,ivec2(2,k),0),c,w);
  }
  vec4 q=vec4(position,1.);at=vec3(dot(a,q),dot(b,q),dot(c,q));facing=vec3(dot(a.xyz,normal),dot(b.xyz,normal),dot(c.xyz,normal));
}
`;
const clayProgram=makeProgram(vertexInputs+`
out vec4 pigment;
out vec3 N;
out vec3 E;
out float masked;
void main(){
  stand();
  vec3 p=rotation*at;
  gl_Position=seen(p,vec2(0.));E=eye(p);
  N=rotation*facing;
  masked=showMask?mask:0.;
  pigment=paint;
}`,`
precision highp float;
in vec3 N;
in vec3 E;
in float masked;
in vec4 pigment;
uniform bool showPaint;
uniform vec3 clay;
uniform vec3 light;
uniform vec2 finish;
uniform float lens;
out vec4 color;
void main(){
  vec3 n=normalize(N),V=lens>0.?normalize(E):vec3(0,0,1);
  float diffuse=max(0.,dot(n,light)*.78+.22);
  float spec=pow(max(0.,dot(n,normalize(light+V))),24.);
  float rim=pow(1.-clamp(dot(n,V),0.,1.),3.);
  vec3 base=showPaint?pigment.rgb+clay*(1.-pigment.a):clay;
  vec3 lit=base*(finish.x+.76*diffuse)+vec3(finish.y*spec)+vec3(.24,.28,.33)*rim;
  color=vec4(lit*(1.-.73*masked),1.);
}`);
// Lit looks share one vertex stage and one shadow lookup.
const litVertex=vertexInputs+`
out vec4 pigment;
out vec3 N;
out vec3 P;
out float masked;
flat out uint K;
uniform vec2 jitter;
void main(){
  stand();
  P=rotation*at;
  gl_Position=seen(P,jitter);
  N=rotation*facing;K=kind;
  masked=showMask?mask:0.;
  pigment=paint;
}`;
const litInputs=`
precision highp float;precision highp int;precision highp sampler2DShadow;
in vec3 N;
in vec3 P;
in float masked;
in vec4 pigment;
flat in uint K;
uniform vec3 clay;
uniform vec3 light;
uniform vec2 finish;
uniform int layer;
uniform sampler2DShadow shade;
uniform mat3 lamp;
uniform vec4 lampFit;
uniform float lens;
out vec4 color;
// From this spot of the surface toward the eye. Flat: straight out of the screen.
vec3 toEye(){return lens>0.?normalize(vec3(-lens*P.xy,1.-lens*P.z)):vec3(0,0,1);}
// Offset along the normal instead of biasing depth: thin hair keeps contact.
float lightAt(sampler2DShadow map,mat3 basis,vec4 fit,vec3 p,float spread){
  vec3 q=(basis*p-fit.xyz)*fit.w*.5+.5;
  float texel=1./float(textureSize(map,0).x),sum=0.;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)sum+=texture(map,vec3(q.xy+vec2(i,j)*texel*spread,1.-q.z));
  return sum/9.;
}
`;
const lazyPrograms={
  // Expanded back faces. The line takes a darker shade of its own surface.
  outline:()=>makeProgram(vertexInputs+`
out vec4 pigment;
flat out uint K;
uniform vec2 stroke;
uniform vec3 light;
void main(){
  stand();
  vec3 p=rotation*at,m=rotation*facing;
  gl_Position=seen(p,vec2(0.));float w=gl_Position.w;
  // A hair behind the surface it outlines: a thousandth of a unit either way.
  gl_Position.z+=lens>0.?1e-4*lens/w:.00001;
  // Line weight as an inker varies it: fine on hair and small hard parts,
  // full on skin and cloth, and heavier where the form turns from the lamp.
  float fine=kind==2u?.72:kind==4u||kind==5u?.8:kind==1u?1.:1.1;
  float heavy=mix(.8,1.3,smoothstep(-.6,.6,-dot(normalize(m),light)));
  // Push outward the way the normal points on screen, by the same width at any distance.
  gl_Position.xy+=normalize(m.xy*w+p.xy*lens*m.z+vec2(1e-5,0))*stroke*fine*heavy*w;
  pigment=paint;K=kind;
}`,`
precision highp float;precision highp int;
in vec4 pigment;
flat in uint K;
uniform vec3 clay;
out vec4 color;
void main(){
  if(K>=6u)discard;
  vec3 base=pigment.rgb+clay*(1.-pigment.a);
  vec3 rich=max(vec3(0.),mix(vec3(dot(base,vec3(.2126,.7152,.0722))),base,1.3));
  color=vec4(K==1u?base*vec3(.58,.30,.27):K==4u?base*vec3(.42,.27,.16):rich*.30+vec3(.02,.012,.03),1.);
}`),
  anime:()=>makeProgram(litVertex,litInputs+`
void main(){
  int k=int(K);
  if((layer==1)!=(k==7))discard;
  vec3 n=normalize(N),V=toEye();
  vec3 base=pigment.rgb+clay*(1.-pigment.a);
  float facing=clamp(dot(n,V),0.,1.),edge=1.-facing;
  if(k==7){
    // Clear resin: the rim gathers colour, the middle lets the scene through.
    float rim=smoothstep(.45,1.,edge);
    float a=mix(.50,.86,rim);
    vec3 c=mix(base,mix(base,vec3(.88,1.,.98),.72),max(rim*.8,smoothstep(.93,.985,dot(n,normalize(light+V)))));
    color=vec4(c*a,a);return;
  }
  float day=smoothstep(.30,.62,lightAt(shade,lamp,lampFit,P+n*.006,1.3));
  float d=dot(n,light),w=max(fwidth(d),.012),h=max(0.,dot(n,normalize(light+V)));
  vec3 c;
  if(k==6)c=base*mix(.90,1.,day);
  else{
    float soft=k==1?.10:k==3?.07:.03;
    float lit=smoothstep(-soft-w,soft+w,d-.05)*day;
    vec3 tint=k==1?vec3(.925,.715,.695):vec3(.63,.585,.72);
    vec3 dark=base*tint*(.94+.1*finish.x);
    // A shadow gains color as it loses light. Skin has its own warm shadow.
    if(k!=1)dark=max(vec3(0.),mix(vec3(dot(dark,vec3(.2126,.7152,.0722))),dark,1.18));
    // Black is drawn as a deep blue-grey: where the lamp reaches it, dark clay
    // turns a little lighter and cooler, so both tones stay readable.
    float deep=1.-smoothstep(.10,.42,dot(base,vec3(.2126,.7152,.0722)));
    vec3 bright=base+deep*vec3(.050,.058,.085);
    if(k==4){
      // Painted metal: hard bands of one reflected studio, not a gradient.
      float r=n.y*.52+n.x*sign(light.x)*.34+n.z*.40;
      c=mix(base*vec3(.46,.38,.34),base*vec3(.80,.73,.66),smoothstep(-w,w+.05,r-.10));
      c=mix(c,base*1.08+.03,smoothstep(-w,w+.05,r-.40));
      c=mix(c,min(vec3(1.),base*.55+vec3(.52,.49,.42)),smoothstep(-w,w+.04,r-.76));
      c*=mix(.76,1.,day);
    }else{
      c=mix(dark*mix(.86,1.,smoothstep(-.75,-.35,d)),bright,lit);
      if(k==1){
        // Light bleeds warm across the edge of a shadow on skin.
        float bleed=smoothstep(-.30,-.02,d-.05)*(1.-smoothstep(.0,.20,d-.05))*day;
        c=mix(c,base*vec3(1.,.80,.74),.42*bleed);
      }else if(k==2){
        // One bright ring across the hair, broken up by the locks themselves.
        float ring=1.-smoothstep(.02,.075+w,abs(n.y*.86+n.x*light.x*.35-.50));
        c+=(base*1.1+vec3(.10,.09,.13)+deep*vec3(.03,.04,.07))*ring*facing*mix(.18,1.,lit);
        c+=vec3(.035,.03,.05)*smoothstep(.2,1.,n.y)*lit;
      }else if(k==3)c+=(base*.5+vec3(.045,.045,.06))*smoothstep(.62,.98,h)*lit;
      else if(k==5){
        c+=vec3(.80,.80,.82)*smoothstep(-w,w+.02,h-.955)*day;
        c+=(base*.45+.06)*smoothstep(.0,.06+w,n.x*-sign(light.x)-.62)*facing;
      }
    }
    // Flat tops catch no rim: only rounded, organic surfaces do.
    float rim=(k==1||k==2||k==3||k==5?1.:.0)*smoothstep(.60,.60+.12+w,edge)*smoothstep(-.15,.4,dot(n.xy,normalize(light.xy+vec2(1e-4))));
    c+=(base*.42+.045)*rim*mix(.35,1.,day);
    // A cool edge light keeps black hair and cloth apart from a dark room.
    c+=deep*vec3(.10,.13,.20)*rim*mix(.35,1.,day);
  }
  color=vec4(c*(1.-.73*masked),1.);
}`),
  studio:()=>makeProgram(litVertex,litInputs+`
uniform sampler2DShadow dome;
uniform mat3 domeLamp;
uniform vec4 domeFit;
uniform vec3 up;
// A photographed studio: warm floor, grey walls and two soft boxes.
vec3 room(vec3 r,float rough){
  float y=dot(r,up);
  vec3 c=mix(vec3(.17,.135,.115),vec3(.40,.375,.36),smoothstep(-.5-rough,.2+rough,y));
  c=mix(c,vec3(.70,.70,.72),smoothstep(.15-rough*.5,1.+rough*.3,y));
  c+=vec3(3.1,2.95,2.75)*smoothstep(.90-rough*.6,.95+rough*.08,dot(r,light))*(1.-.72*rough);
  c+=vec3(.95,1.05,1.25)*smoothstep(.84-rough*.6,.92+rough*.1,dot(r,normalize(vec3(-sign(light.x)*.94,.12,.12))))*(1.-.72*rough);
  return c;
}
void main(){
  int k=int(K);
  if((layer==1)!=(k==7))discard;
  vec3 n=normalize(N),V=toEye(),base=pow(pigment.rgb+clay*(1.-pigment.a),vec3(2.2));
  if(k==1)base*=vec3(.97,.86,.80);
  if(k==4)base=mix(base,vec3(dot(base,vec3(.34))),.14)*1.12;
  float rough=k==1?.50:k==2?.36:k==3?.66:k==4?.34:k==5?.13:k==6?.22:k==7?.10:.60;
  float metal=k==4?1.:0.,facing=clamp(dot(n,V),0.,1.);
  vec3 f0=mix(vec3(k==5?.055:.04),base,metal),r=reflect(-V,n);
  vec3 fresnel=f0+(max(vec3(1.-rough),f0)-f0)*pow(1.-facing,5.);
  // domeLamp's third row is the direction toward this sky sample.
  vec3 sky=vec3(domeLamp[0][2],domeLamp[1][2],domeLamp[2][2]);
  float open=lightAt(dome,domeLamp,domeFit,P+n*.008,1.5),key=lightAt(shade,lamp,lampFit,P+n*.006,1.5);
  float d=dot(n,light);
  vec3 wrap=k==1?vec3(.32,.13,.09):vec3(0.);
  vec3 sun=max(vec3(0.),(d+wrap)/(1.+wrap))*mix(key,1.,k==1?.08:0.)*vec3(1.86,1.74,1.60);
  vec3 fill=vec3(.70,.70,.74)*open*2.*max(0.,dot(n,sky))*(.55+.45*dot(sky,up));
  fill+=vec3(.20,.165,.14)*(.6-.4*dot(n,up));
  vec3 c=base*(1.-metal)*(sun*.82+fill*(.55+finish.x));
  if(k==1)c+=base*vec3(.10,.03,.02)*pow(1.-facing,2.);
  if(k==6)c=c*.55+base*.62;
  vec3 h=normalize(light+V);float a=rough*rough,t=dot(n,h);
  float lobe=a*a/(3.1416*pow(t*t*(a*a-1.)+1.,2.))*.25;
  c+=min(lobe,6.)*fresnel*max(d,0.)*key*2.2*(.4+finish.y*3.);
  c+=room(r,rough)*fresnel*mix(open,1.,.25);
  if(k==2)c+=vec3(.055,.05,.06)*pow(clamp(1.-abs(n.y-.5)*3.,0.,1.),2.)*open;
  float alpha=k==7?mix(.60,.95,pow(1.-facing,1.6)):1.;
  if(k==7)c=base*(.62+.5*open)+room(r,rough)*fresnel*1.2;
  color=vec4(c*(1.-.73*masked)*alpha,alpha);
}`),
  depth:()=>makeProgram(vertexInputs+`
uniform mat3 lamp;
uniform vec4 lampFit;
flat out uint K;
void main(){
  stand();
  vec3 q=(lamp*(rotation*at)-lampFit.xyz)*lampFit.w;
  gl_Position=vec4(q.xy,-q.z,1.);K=kind;
}`,`
precision highp float;precision highp int;
flat in uint K;
void main(){if(K==7u)discard;}`),
  // An invisible floor under the model that only receives shadow.
  floor:()=>makeProgram(`
precision highp float;
uniform mat3 rotation;
uniform vec4 viewport;
uniform vec4 ground;
uniform vec2 jitter;
uniform float lens;
out vec3 P;
out vec2 spot;
void main(){
  vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;spot=q;
  P=rotation*vec3(ground.x+q.x*ground.w,ground.y,ground.z-q.y*ground.w);
  float w=1.-lens*P.z;
  gl_Position=vec4(P.xy*viewport.xy+(viewport.zw+jitter)*w,lens>0.?w-.1:-P.z/100.,w);
}`,`
precision highp float;precision highp sampler2DShadow;
in vec3 P;
in vec2 spot;
uniform sampler2DShadow shade,dome;
uniform mat3 lamp,domeLamp;
uniform vec4 lampFit,domeFit;
uniform vec4 tone;
out vec4 color;
float lightAt(sampler2DShadow map,mat3 basis,vec4 fit){
  vec3 q=(basis*P-fit.xyz)*fit.w*.5+.5;float s=0.;
  if(any(lessThan(q.xy,vec2(0.)))||any(greaterThan(q.xy,vec2(1.))))return 1.;
  float texel=1.5/float(textureSize(map,0).x);
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)s+=texture(map,vec3(q.xy+vec2(i,j)*texel,1.-q.z));
  return s/9.;
}
void main(){
  float dark=1.-lightAt(shade,lamp,lampFit);
  if(tone.w>0.)dark=mix(dark,1.-lightAt(dome,domeLamp,domeFit),tone.w);
  else dark=smoothstep(.35,.65,dark);
  float a=dark*tone.x*(1.-smoothstep(.55,1.,length(spot)));
  color=vec4(vec3(.055,.05,.10)*a*(tone.w>0.?.2:1.),a);
}`),
  // Average the samples, then develop them like film.
  develop:()=>makeProgram(`
void main(){gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0.,1.);}`,`
precision highp float;
uniform sampler2D frame;
uniform vec2 tone;
out vec4 color;
void main(){
  vec4 c=texelFetch(frame,ivec2(gl_FragCoord.xy),0)*tone.x;
  if(tone.y>0.){color=c;return;}
  vec3 x=c.rgb/max(c.a,1e-4)*.92;
  x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);
  color=vec4(pow(clamp(x,0.,1.),vec3(1./2.2))*c.a,c.a);
}`)
};
const programs={};
const programFor=name=>programs[name]??=lazyPrograms[name]();
gl.useProgram(clayProgram.program);gl.enable(gl.DEPTH_TEST);gl.enable(gl.CULL_FACE);
const uniform=name=>clayProgram.at(name);
const buffers=[3,3,1,4].map((size,i)=>{
  const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);
  gl.enableVertexAttribArray(i);
  gl.vertexAttribPointer(i,size,i===3?gl.UNSIGNED_BYTE:gl.FLOAT,i===3,0,0);return b;
});
const triangles=gl.createBuffer(),edges=gl.createBuffer(),finishBuffer=gl.createBuffer();
gl.bindBuffer(gl.ARRAY_BUFFER,finishBuffer);gl.vertexAttribIPointer(4,1,gl.UNSIGNED_BYTE,0,0);
// Whole-number inputs need whole-number defaults while their lists are off.
gl.vertexAttribI4ui(4,0,0,0,0);gl.vertexAttribI4ui(5,0,65535,0,0);
gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles);
let wire=false,edgeSource=null;
function drawWire(faces){
  gl.useProgram(clayProgram.program);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,edges);
  if(edgeSource!==faces){
    const indices=new Uint32Array(faces.length*2);
    for(let i=0;i<faces.length;i++){
      indices[2*i]=faces[i];
      indices[2*i+1]=faces[i%3===2?i-2:i+1];
    }
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
    edgeSource=faces;
  }
  gl.uniform1i(uniform('showPaint'),0);
  gl.uniform3f(uniform('clay'),.1,.09,.08);
  gl.drawElements(gl.LINES,faces.length*2,gl.UNSIGNED_INT,0);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles);
}
// Clear parts are drawn a second time, over the rest. Keep their triangles in
// a short list of their own instead of sending the whole model twice.
const clearLists=new WeakMap();
function clearList(faces){
  const list=mesh.levels[0].finishes,known=clearLists.get(faces);
  if(known?.finishes===list)return known;
  const {labels}=meshIslands(mesh),glass=list.map(f=>f==='Glass'),out=growing(Uint32Array,3072);
  for(let i=0;i<faces.length;i+=3)if(glass[labels[faces[i]]])out.add(faces[i],faces[i+1],faces[i+2]);
  const entry=known??{buffer:gl.createBuffer()};entry.finishes=list;entry.count=out.length;
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,entry.buffer);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,out.done(),gl.STATIC_DRAW);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles);
  clearLists.set(faces,entry);return entry;
}
// While something moves, shadows may come from a coarser level: its triangles
// use the same points, so nothing needs to be uploaded or kept in step.
const shadowBuffers=new WeakMap();
function roughFaces(faces){
  if(faces!==mesh.faces)return faces;
  for(const level of mesh.levels.slice(0,mesh.level))if(level.faces.length>=120000||level===mesh.levels[mesh.level-1])return level.faces;
  return faces;
}
function withFaces(faces,main,draw){
  if(faces===main){draw(faces.length);return}
  if(!shadowBuffers.has(faces)){const b=gl.createBuffer();gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,b);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,faces,gl.STATIC_DRAW);shadowBuffers.set(faces,b)}
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,shadowBuffers.get(faces));draw(faces.length);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles);
}
// One byte per point, rebuilt only when the topology or a finish changes.
let finishKey=[],hasGlass=false;
function uploadFinishes(){
  const list=mesh.levels[0].finishes,faces=mesh.levels.at(-1).faces;
  if(finishKey[0]===list&&finishKey[1]===faces)return;
  finishKey=[list,faces];hasGlass=!!list?.includes('Glass');
  if(!list){gl.disableVertexAttribArray(4);gl.vertexAttribI4ui(4,0,0,0,0);return}
  const codes=list.map(f=>PART_FINISHES.indexOf(f)),{labels}=meshIslands(mesh),data=new Uint8Array(labels.length);
  for(let v=0;v<data.length;v++)data[v]=codes[labels[v]]??0;
  gl.bindBuffer(gl.ARRAY_BUFFER,finishBuffer);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW);
  gl.enableVertexAttribArray(4);
}
// Bounds feed the shadow camera. Scan again only after the points moved.
let boundsKey=null,bounds=null,geometryVersion=0;
function modelBounds(){
  if(boundsKey===geometryVersion)return bounds;
  const p=mesh.p,lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<p.length;i+=3)for(let k=0;k<3;k++){const x=p[i+k];if(x<lo[k])lo[k]=x;if(x>hi[k])hi[k]=x}
  boundsKey=geometryVersion;
  return bounds={lo,hi,center:lo.map((x,k)=>(x+hi[k])/2),radius:Math.max(.001,Math.hypot(...lo.map((x,k)=>hi[k]-x))/2)};
}
// Depth map seen from one direction in view space. Rows of the basis are the
// lamp's right, up and toward-light axes, stored column first for GL.
function shadowMap(size){
  const texture=gl.createTexture(),target=gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,size,size);
  for(const [name,value] of [[gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE],[gl.TEXTURE_COMPARE_FUNC,gl.LEQUAL],
    [gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,name,value);
  gl.bindFramebuffer(gl.FRAMEBUFFER,target);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,texture,0);
  gl.drawBuffers([gl.NONE]);gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  return {texture,target,size,basis:new Float32Array(9),fit:new Float32Array(4)};
}
const lamps3={};
function cast(name,size,direction,matrix,faces,main=faces){
  const map=lamps3[name]??=shadowMap(size),{center:[x,y,z],radius}=modelBounds();
  const l=Math.hypot(...direction),t=direction.map(v=>v/l);
  const u=Math.abs(t[1])<.95?[t[2],0,-t[0]]:[1,0,0],q=u[0]*t[0]+u[1]*t[1]+u[2]*t[2];
  for(let k=0;k<3;k++)u[k]-=q*t[k];
  const m=Math.hypot(...u);for(let k=0;k<3;k++)u[k]/=m;
  const v=[t[1]*u[2]-t[2]*u[1],t[2]*u[0]-t[0]*u[2],t[0]*u[1]-t[1]*u[0]];
  map.basis.set([u[0],v[0],t[0],u[1],v[1],t[1],u[2],v[2],t[2]]);
  const c=[0,1,2].map(k=>matrix[k]*x+matrix[k+3]*y+matrix[k+6]*z);
  map.fit.set([u,v,t].map(a=>a[0]*c[0]+a[1]*c[1]+a[2]*c[2]));map.fit[3]=1/(radius*1.02);
  const {program,at}=programFor('depth');
  gl.useProgram(program);gl.bindFramebuffer(gl.FRAMEBUFFER,map.target);gl.viewport(0,0,map.size,map.size);
  gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.CULL_FACE);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,3);
  gl.uniformMatrix3fv(at('rotation'),false,matrix);gl.uniformMatrix3fv(at('lamp'),false,map.basis);gl.uniform4fv(at('lampFit'),map.fit);gl.uniform1i(at('posed'),Number(playback.on));
  withFaces(faces,main,length=>gl.drawElements(gl.TRIANGLES,length,gl.UNSIGNED_INT,0));
  gl.disable(gl.POLYGON_OFFSET_FILL);gl.enable(gl.CULL_FACE);
  return map;
}
function bindMap({at},name,map,unit){
  gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,map.texture);gl.activeTexture(gl.TEXTURE0);
  gl.uniform1i(at(name),unit);
  gl.uniformMatrix3fv(at(name==='dome'?'domeLamp':'lamp'),false,map.basis);
  gl.uniform4fv(at(name==='dome'?'domeFit':'lampFit'),map.fit);
}
function surfaceUniforms({program,at},matrix,viewport,overlays,sun=light){
  gl.useProgram(program);
  gl.uniform4fv(at('viewport'),viewport);gl.uniform1i(at('posed'),Number(playback.on));
  gl.uniformMatrix3fv(at('rotation'),false,matrix);gl.uniform1f(at('lens'),lens);
  gl.uniform1i(at('showMask'),overlays&&(maskVisible||!!preview?.highlight));
  gl.uniform3fv(at('clay'),clay);
  gl.uniform3fv(at('light'),sun);
  gl.uniform2fv(at('finish'),finish);
}
// Translucent parts go last: back walls, then front walls, without hiding
// each other from the depth buffer.
function drawLit(kit,faces){
  gl.uniform1i(kit.at('layer'),0);
  gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_INT,0);
  if(!hasGlass)return;
  const {buffer,count}=clearList(faces);
  gl.uniform1i(kit.at('layer'),1);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffer);gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,triangles);
  gl.depthMask(true);gl.disable(gl.BLEND);
}
function drawFloor(matrix,viewport,sun,dome,tone,shift=[0,0]){
  const kit=programFor('floor'),{program,at}=kit,{lo,center,radius}=modelBounds();
  gl.useProgram(program);
  gl.uniformMatrix3fv(at('rotation'),false,matrix);gl.uniform4fv(at('viewport'),viewport);gl.uniform2fv(at('jitter'),shift);gl.uniform1f(at('lens'),lens);
  gl.uniform4f(at('ground'),center[0],lo[1]-.001,center[2],radius*2.2);gl.uniform4fv(at('tone'),tone);
  bindMap(kit,'shade',sun,0);bindMap(kit,'dome',dome||sun,1);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false);gl.disable(gl.CULL_FACE);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  gl.enable(gl.CULL_FACE);gl.depthMask(true);gl.disable(gl.BLEND);
}
// Outline width follows the model's size on screen, within readable limits.
let animeKey='';
function drawAnime(matrix,viewport,overlays,faces,exact){
  // A frame that differs from the last one is in motion. The next one rests.
  const key=[geometryVersion,...matrix,...viewport,...light,lens].join(),rough=exact||key===animeKey?faces:roughFaces(faces);animeKey=key;
  if(rough!==faces)draw();
  const sun=cast('sun',2048,light,matrix,rough,faces);
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,canvas.width,canvas.height);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  drawFloor(matrix,viewport,sun,null,[.42,0,0,0]);
  const line=programFor('outline'),unit=viewport[1]*canvas.height/2;
  // Nearly one width on screen at any distance, as inked lines are: a figure seen
  // whole keeps a readable line, a close-up does not turn into rope.
  const width=Math.min(3.2,Math.max(1.1,1+unit*.0016));
  gl.useProgram(line.program);gl.uniform1i(line.at('posed'),Number(playback.on));
  gl.uniform4fv(line.at('viewport'),viewport);gl.uniformMatrix3fv(line.at('rotation'),false,matrix);gl.uniform1f(line.at('lens'),lens);
  gl.uniform3fv(line.at('clay'),clay);gl.uniform3fv(line.at('light'),light);gl.uniform2f(line.at('stroke'),2*width/canvas.width,2*width/canvas.height);
  gl.cullFace(gl.FRONT);gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_INT,0);gl.cullFace(gl.BACK);
  const kit=programFor('anime');
  surfaceUniforms(kit,matrix,viewport,overlays);gl.uniform2f(kit.at('jitter'),0,0);bindMap(kit,'shade',sun,0);
  drawLit(kit,faces);
}
// Studio averages many cheap samples. Each one moves the key light within
// its soft box, looks at one patch of sky and shifts the pixel grid slightly.
let film=null,studioCount=0,studioKey='';
const STUDIO_SAMPLES=64;
function filmFor(width,height){
  if(film?.width===width&&film.height===height)return film;
  if(film)for(const t of [film.frame,film.total])gl.deleteTexture(t.texture);
  if(!gl.getExtension('EXT_color_buffer_float')&&!gl.getExtension('EXT_color_buffer_half_float'))throw Error('Studio look needs floating-point color buffers.');
  function layer(depth){
    const texture=gl.createTexture(),target=gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D,texture);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA16F,width,height);
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,texture,0);
    if(depth){
      const r=gl.createRenderbuffer();gl.bindRenderbuffer(gl.RENDERBUFFER,r);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,width,height);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,r);
    }
    return {texture,target};
  }
  film={width,height,frame:layer(true),total:layer(false)};studioCount=0;return film;
}
function present(texture,scale,raw){
  const {program,at}=programFor('develop');
  gl.useProgram(program);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(at('frame'),0);gl.uniform2f(at('tone'),scale,raw?1:0);
  gl.disable(gl.DEPTH_TEST);gl.drawArrays(gl.TRIANGLES,0,3);gl.enable(gl.DEPTH_TEST);
}
function drawStudio(matrix,viewport,overlays,faces,count){
  const {frame,total,width,height}=filmFor(canvas.width,canvas.height);
  const key=[geometryVersion,...matrix,...viewport,...light,...finish,...clay,overlays,width,height,lens].join();
  if(key!==studioKey){
    studioKey=key;studioCount=0;
    gl.bindFramebuffer(gl.FRAMEBUFFER,total.target);gl.clear(gl.COLOR_BUFFER_BIT);
  }
  const kit=programFor('studio'),fresh=!studioCount&&count<STUDIO_SAMPLES,rough=fresh?roughFaces(faces):faces,end=Math.min(STUDIO_SAMPLES,studioCount+count),up=[matrix[3],matrix[4],matrix[5]];
  for(;studioCount<end;studioCount++){
    // Low-discrepancy sequences keep partial averages usable immediately.
    const i=studioCount+.5,a=i*2.399963,r=Math.sqrt(i/STUDIO_SAMPLES)*.11;
    const spin=(i*.7548777)%1*2*Math.PI,height2=1-1.12*((i*.5698403)%1),ring=Math.sqrt(Math.max(0,1-height2*height2));
    const world=[ring*Math.cos(spin),height2,ring*Math.sin(spin)];
    const sky=[0,1,2].map(k=>matrix[k]*world[0]+matrix[k+3]*world[1]+matrix[k+6]*world[2]);
    const sun=cast('sun',2048,[light[0]+r*Math.cos(a),light[1]+r*Math.sin(a),light[2]],matrix,rough,faces);
    const dome=cast('dome',1024,sky,matrix,rough,faces);
    const shift=[((i*.8191725)%1-.5)*2/width,((i*.6710436)%1-.5)*2/height];
    gl.bindFramebuffer(gl.FRAMEBUFFER,frame.target);gl.viewport(0,0,width,height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    drawFloor(matrix,viewport,sun,dome,[.62,0,0,.55],shift);
    surfaceUniforms(kit,matrix,viewport,overlays);gl.uniform2fv(kit.at('jitter'),shift);gl.uniform3fv(kit.at('up'),up);
    bindMap(kit,'shade',sun,0);bindMap(kit,'dome',dome,1);
    drawLit(kit,faces);
    gl.bindFramebuffer(gl.FRAMEBUFFER,total.target);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    present(frame.texture,1,true);gl.disable(gl.BLEND);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,width,height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  present(total.texture,1/studioCount,false);
}
function uploadAttributes(){
  if(dirty||pendingAttributes.length){
    if(dirty&GEOMETRY)geometryVersion++;
    [mesh.p,n,preview?.highlight??mesh.mask,mesh.paint.subarray(0,mesh.mask.length*4)].forEach((data,i)=>{
      const full=dirty&(1<<i),local=pendingAttributes[i];
      if(!full&&!local)return;
      if(i>1)studioKey='';
      const spans=i<2?pendingRanges:full?null:local.ranges();
      gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);
      if(spans){
        const width=i===3?4:1;
        for(const {start,length} of spans)gl.bufferSubData(gl.ARRAY_BUFFER,start*4,data,start*width,length*width);
      }else gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
    });dirty=0;pendingRanges=null;pendingAttributes.length=0;
  }
}
// ---- Playback -------------------------------------------------------------
// The graphics card holds the resting points and moves them by their joints,
// so a clip plays at the speed of drawing. Pausing brings back the exact pose
// with rebuilt normals, which every tool and export uses.
const playback={on:false,key:[],buffer:gl.createBuffer(),bones:null,boxes:null,rest:null,pulses:null,moved:null,weights:[]};
function beginPlayback(rig,rest,normals,pulses){
  const count=rest.length/3,runs=activeRuns(rig.runs,count);
  if(rig.joints.length>256||gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)<8)return false;
  const key=[rest,rig.runs,rig.parentWeights,JSON.stringify([rig.hinges,rig.joints.map(j=>j.slice(1,4))])];
  if(playback.key.length!==key.length||key.some((v,i)=>v!==playback.key[i])){
    // Which joint holds each point, how firmly, and how far its points reach.
    const held=new Uint16Array(2*count),boxes=rig.joints.map(()=>[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity]);let v=0;
    for(const [end,id] of runs){
      const joint=rig.joints[id],hinge=rig.hinges?.[id],soft=hinge?.[2],box=boxes[id];
      for(;v<end;v++){
        held[2*v]=id;held[2*v+1]=soft?Math.round(65535*hingeWeight(rest,3*v,joint,hinge,rig.parentWeights)):65535;
        for(let k=0;k<3;k++){const x=rest[3*v+k];if(x<box[k])box[k]=x;if(x>box[3+k])box[3+k]=x}
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,playback.buffer);gl.bufferData(gl.ARRAY_BUFFER,held,gl.STATIC_DRAW);
    playback.key=key;playback.boxes=boxes;
  }
  playback.bones??=gl.createTexture();
  gl.bindBuffer(gl.ARRAY_BUFFER,playback.buffer);gl.vertexAttribIPointer(5,2,gl.UNSIGNED_SHORT,0,0);gl.enableVertexAttribArray(5);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffers[0]);gl.bufferData(gl.ARRAY_BUFFER,rest,gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER,buffers[1]);gl.bufferData(gl.ARRAY_BUFFER,normals,gl.DYNAMIC_DRAW);
  dirty&=~GEOMETRY;pendingRanges=null;
  Object.assign(playback,{on:true,rig,rest,pulses,moved:pulses?rest.slice():null,weights:[]});return true;
}
function playbackFrame(frame){
  const {rig,rest,pulses,moved,boxes}=playback,{world}=rigWorld(rig,frame),joints=rig.joints.length,data=new Float32Array(16*joints),lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  world.forEach((m,j)=>{data.set(m,16*j);data[16*j+12]=Math.max(0,rig.joints[j][1])});
  gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,playback.bones);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,4,joints,0,gl.RGBA,gl.FLOAT,data);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);gl.activeTexture(gl.TEXTURE0);
  // Shape keys move few points. Send only the stretch that changed.
  if(pulses){
    const now=pulses.map(({amount,pulse:[peak,target,start,end,keys]})=>(target-amount)*pulseWeight(peak,frame,start,end,keys)),changed=pulses.filter((_,i)=>now[i]!==(playback.weights[i]??0));
    if(changed.length){
      let first=rest.length,last=0;
      const each=(delta,work)=>{for(let i=0;i<delta.length&&3*delta[i]<rest.length;i+=4)work(3*delta[i],i)};
      for(const {delta} of changed)each(delta,j=>{moved[j]=rest[j];moved[j+1]=rest[j+1];moved[j+2]=rest[j+2];if(j<first)first=j;if(j>last)last=j});
      pulses.forEach(({delta},i)=>{const w=now[i];if(w)each(delta,(j,at)=>{if(j>=first&&j<=last)for(let k=0;k<3;k++)moved[j+k]+=w*delta[at+1+k]})});
      gl.bindBuffer(gl.ARRAY_BUFFER,buffers[0]);gl.bufferSubData(gl.ARRAY_BUFFER,4*first,moved,first,last+3-first);
    }
    playback.weights=now;
  }
  // Room for the shadows: every joint's box, where it and its parent stand.
  boxes.forEach((box,j)=>{
    if(box[0]>box[3])return;
    for(const m of rig.hinges?.[j][2]?[world[j],world[rig.joints[j][1]]]:[world[j]])for(let row=0;row<3;row++){
      let low=m[4*row+3],high=low;for(let k=0;k<3;k++){const a=m[4*row+k]*box[k],b=m[4*row+k]*box[3+k];low+=Math.min(a,b);high+=Math.max(a,b)}
      if(low<lo[row])lo[row]=low;if(high>hi[row])hi[row]=high;
    }
  });
  boundsKey=++geometryVersion;bounds={lo,hi,center:lo.map((x,k)=>(x+hi[k])/2),radius:Math.max(.001,Math.hypot(...lo.map((x,k)=>hi[k]-x))/2)};
  return world;
}
function endPlayback(){
  if(!playback.on)return;
  playback.on=false;gl.disableVertexAttribArray(5);dirty|=GEOMETRY;pendingRanges=null;
}
// `samples` only affects Studio: a few per frame on screen, all for a file.
function renderModel(matrix,viewport,overlays,samples=STUDIO_SAMPLES){
  uploadAttributes();
  const faces=solo?.faces||mesh.faces;
  if(look!=='Clay'){
    uploadFinishes();
    if(look==='Anime')drawAnime(matrix,viewport,overlays,faces,samples>=STUDIO_SAMPLES&&!!snapshotName);
    else drawStudio(matrix,viewport,overlays,faces,samples);
    if(overlays&&wire){
      surfaceUniforms(clayProgram,matrix,viewport,false);
      gl.clear(gl.DEPTH_BUFFER_BIT);gl.colorMask(false,false,false,false);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1);
      gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_INT,0);
      gl.colorMask(true,true,true,true);gl.disable(gl.POLYGON_OFFSET_FILL);drawWire(faces);
    }
    return;
  }
  gl.viewport(0,0,canvas.width,canvas.height);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  surfaceUniforms(clayProgram,matrix,viewport,overlays);
  gl.uniform1i(uniform('showPaint'),1);
  if(overlays&&wire){gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,1)}
  gl.drawElements(gl.TRIANGLES,faces.length,gl.UNSIGNED_INT,0);
  if(overlays&&wire){gl.disable(gl.POLYGON_OFFSET_FILL);drawWire(faces)}
}
