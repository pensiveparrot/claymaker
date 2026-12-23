'use strict';
// Characters as data. A recipe is a JSON file: parts, joints, layers and clips
// that model.js, autorig.js and rig.js turn into a finished project. People,
// scripts and AI models can write one, and ClayMaker opens it like any model.
// The schema below is plain JSON on purpose. The app checks files against it
// and tools/clay_mcp.py hands it to AI clients, so there is only one of it.
const RECIPE_SCHEMA={
  "type":"object","required":["parts"],"additionalProperties":false,
  "properties":{
    "claymaker":{"const":"recipe"},
    "name":{"$ref":"#/$defs/label"},
    "look":{"enum":["Clay","Anime","Studio"]},
    "lens":{"enum":["Flat","Long","Normal","Wide"],"description":"How near the eye stands when the project opens. Flat keeps sizes true at any depth. Normal reads like a photograph."},
    "view":{"type":"array","minItems":2,"maxItems":2,"items":{"type":"number","minimum":-360,"maximum":360},"description":"Opening camera [turn, tilt] in degrees. Positive turn goes toward the Left view, positive tilt toward the Top view."},
    "detail":{"type":"number","minimum":0.25,"maximum":4,"description":"Multiplies the points of every part. 1 is a finished look, 0.5 a quick draft."},
    "parts":{"type":"array","minItems":1,"maxItems":400,"items":{"oneOf":[{"$ref":"#/$defs/clay"},{"$ref":"#/$defs/tube"},{"$ref":"#/$defs/lock"},{"$ref":"#/$defs/cloth"},{"$ref":"#/$defs/lathe"},{"$ref":"#/$defs/plate"},{"$ref":"#/$defs/solid"}]}},
    "skeleton":{"enum":["person"],"description":"Fit 17 joints into the clay parts that name no joint: Hips, Spine, Chest, Neck, Head, and Left/Right arm, forearm, hand, thigh, shin, foot. The figure must stand upright and face +Z. Left is its own left, at +X."},
    "softness":{"type":"number","minimum":0,"maximum":2,"description":"How far a bend spreads over the skin. 1 is as wide as the limb, 0 is rigid."},
    "joints":{"type":"array","minItems":1,"maxItems":128,"items":{"$ref":"#/$defs/joint"}},
    "layers":{"type":"array","minItems":1,"maxItems":8,"items":{"$ref":"#/$defs/layer"}},
    "clips":{"type":"array","minItems":1,"maxItems":16,"items":{"$ref":"#/$defs/clip"}}
  },
  "$defs":{
    "label":{"type":"string","minLength":1,"maxLength":48,"description":"A name of 1 to 48 characters."},
    "n":{"type":"number","minimum":-1000000,"maximum":1000000,"description":"A length in your own units."},
    "size":{"type":"number","minimum":0.000001,"maximum":1000000,"description":"A positive length in your own units."},
    "point":{"type":"array","minItems":3,"maxItems":3,"items":{"$ref":"#/$defs/n"},"description":"[x, y, z]. Y is up and +Z faces the viewer."},
    "row4":{"type":"array","minItems":4,"maxItems":4,"items":{"$ref":"#/$defs/n"},"description":"[x, y, z, radius]"},
    "row5":{"type":"array","minItems":5,"maxItems":5,"items":{"$ref":"#/$defs/n"},"description":"[x, y, z, half width, half thickness]. Zero makes a sharp tip."},
    "row2":{"type":"array","minItems":2,"maxItems":2,"items":{"$ref":"#/$defs/n"}},
    "color":{"oneOf":[{"type":"string","pattern":"^#[0-9a-fA-F]{6}$"},{"type":"array","minItems":3,"maxItems":3,"items":{"type":"integer","minimum":0,"maximum":255}}],"description":"#rrggbb or [red, green, blue]"},
    "finish":{"enum":["Matte","Skin","Hair","Cloth","Metal","Lacquer","Glow","Glass"]},
    "tint":{"type":"array","minItems":1,"maxItems":64,"description":"Soft spots of color, for blush, gradients and markings. A large spot makes a gradient.","items":{"type":"object","required":["at","radius","color"],"additionalProperties":false,"properties":{"at":{"$ref":"#/$defs/point"},"radius":{"$ref":"#/$defs/size"},"color":{"$ref":"#/$defs/color"},"strength":{"type":"number","minimum":0,"maximum":1,"description":"1 covers fully in the middle. Default 1."},"mirror":{"$ref":"#/$defs/mirror"}}}},
    "mirror":{"type":"boolean","description":"Add a copy on the other side of x = 0. Left in a name becomes Right."},
    "follows":{"oneOf":[{"type":"string","minLength":1,"maxLength":48},{"type":"array","minItems":1,"maxItems":32,"items":{"type":"string","minLength":1,"maxLength":48}}],"description":"The joint this part follows rigidly, or a chain of joints it bends along. Leave it out for skin and clothes: they follow every joint nearby, softly."},
    "detail":{"type":"number","minimum":0.25,"maximum":4,"description":"Multiplies the points of this part only."},
    "shape":{"oneOf":[
      {"type":"object","required":["shape","at","size"],"additionalProperties":false,"properties":{"shape":{"const":"ball"},"at":{"$ref":"#/$defs/point"},"size":{"type":"array","minItems":3,"maxItems":3,"items":{"$ref":"#/$defs/size"},"description":"Radii along x, y and z."},"turn":{"$ref":"#/$defs/turn"},"blend":{"$ref":"#/$defs/blend"},"cut":{"$ref":"#/$defs/cut"},"mirror":{"$ref":"#/$defs/mirror"}}},
      {"type":"object","required":["shape","path"],"additionalProperties":false,"properties":{"shape":{"const":"limb"},"path":{"type":"array","minItems":2,"maxItems":64,"items":{"$ref":"#/$defs/row4"},"description":"A smooth curve of [x, y, z, radius]. One limb can be a whole arm: shoulder, elbow, wrist, fingertips."},"blend":{"$ref":"#/$defs/blend"},"cut":{"$ref":"#/$defs/cut"},"mirror":{"$ref":"#/$defs/mirror"}}},
      {"type":"object","required":["shape","from","to","r1","r2"],"additionalProperties":false,"properties":{"shape":{"const":"cone"},"from":{"$ref":"#/$defs/point"},"to":{"$ref":"#/$defs/point"},"r1":{"$ref":"#/$defs/size"},"r2":{"$ref":"#/$defs/size"},"blend":{"$ref":"#/$defs/blend"},"cut":{"$ref":"#/$defs/cut"},"mirror":{"$ref":"#/$defs/mirror"}}}]},
    "turn":{"type":"array","minItems":3,"maxItems":3,"items":{"type":"number","minimum":-360,"maximum":360},"description":"Degrees around x, then y, then z."},
    "blend":{"type":"number","minimum":0,"maximum":1000000,"description":"How widely this shape melts into the ones before it."},
    "cut":{"type":"boolean","description":"Carve this shape out instead of adding it."},
    "clay":{"type":"object","required":["make","shapes"],"additionalProperties":false,"properties":{"make":{"const":"clay"},"name":{"$ref":"#/$defs/label"},"color":{"$ref":"#/$defs/color"},"finish":{"$ref":"#/$defs/finish"},"tint":{"$ref":"#/$defs/tint"},"joint":{"$ref":"#/$defs/follows"},"mirror":{"$ref":"#/$defs/mirror"},"detail":{"$ref":"#/$defs/detail"},"shapes":{"type":"array","minItems":1,"maxItems":200,"items":{"$ref":"#/$defs/shape"},"description":"Shapes that melt into one skin. For bodies, heads, hands and creatures."}}},
    "tube":{"type":"object","required":["make","path"],"additionalProperties":false,"properties":{"make":{"const":"tube"},"name":{"$ref":"#/$defs/label"},"color":{"$ref":"#/$defs/color"},"finish":{"$ref":"#/$defs/finish"},"tint":{"$ref":"#/$defs/tint"},"joint":{"$ref":"#/$defs/follows"},"mirror":{"$ref":"#/$defs/mirror"},"detail":{"$ref":"#/$defs/detail"},"path":{"type":"array","minItems":2,"maxItems":128,"items":{"$ref":"#/$defs/row4"},"description":"A round cord through these points: piping, straps, horns, whiskers, lash lines."}}},
    "lock":{"type":"object","required":["make","path"],"additionalProperties":false,"properties":{"make":{"const":"lock"},"name":{"$ref":"#/$defs/label"},"color":{"$ref":"#/$defs/color"},"finish":{"$ref":"#/$defs/finish"},"tint":{"$ref":"#/$defs/tint"},"joint":{"$ref":"#/$defs/follows"},"mirror":{"$ref":"#/$defs/mirror"},"detail":{"$ref":"#/$defs/detail"},"path":{"type":"array","minItems":2,"maxItems":64,"items":{"$ref":"#/$defs/row5"},"description":"A flat strand with crisp edges: hair, ribbons, feathers, flames, leaves."},"face":{"$ref":"#/$defs/face"},"ridge":{"type":"number","minimum":0,"maximum":0.5,"description":"Depth of combed grooves. Try 0.12 for hair."}}},
    "face":{"type":"array","minItems":3,"maxItems":3,"items":{"type":"number","minimum":-1,"maximum":1},"description":"Direction the flat side looks toward."},
    "cloth":{"type":"object","required":["make","grid"],"additionalProperties":false,"properties":{"make":{"const":"cloth"},"name":{"$ref":"#/$defs/label"},"color":{"$ref":"#/$defs/color"},"finish":{"$ref":"#/$defs/finish"},"tint":{"$ref":"#/$defs/tint"},"joint":{"$ref":"#/$defs/follows"},"mirror":{"$ref":"#/$defs/mirror"},"detail":{"$ref":"#/$defs/detail"},"grid":{"type":"array","minItems":2,"maxItems":32,"items":{"type":"array","minItems":2,"maxItems":32,"items":{"$ref":"#/$defs/point"}},"description":"Rows of points, top row first, each from the viewer's left to right. A smooth panel passes through all of them. Move points in and out for folds."},"thickness":{"$ref":"#/$defs/size"},"wrap":{"type":"boolean","description":"Join the last column to the first, for skirts and sleeves."}}},
    "lathe":{"type":"object","required":["make","profile"],"additionalProperties":false,"properties":{"make":{"const":"lathe"},"name":{"$ref":"#/$defs/label"},"color":{"$ref":"#/$defs/color"},"finish":{"$ref":"#/$defs/finish"},"tint":{"$ref":"#/$defs/tint"},"joint":{"$ref":"#/$defs/follows"},"mirror":{"$ref":"#/$defs/mirror"},"detail":{"$ref":"#/$defs/detail"},"profile":{"type":"array","minItems":2,"maxItems":64,"items":{"$ref":"#/$defs/row2"},"description":"[radius, height] pairs spun around the axis: stands, cups, buttons, bells."},"at":{"$ref":"#/$defs/point"},"axis":{"$ref":"#/$defs/face"}}},
    "plate":{"type":"object","required":["make","outline","depth"],"additionalProperties":false,"properties":{"make":{"const":"plate"},"name":{"$ref":"#/$defs/label"},"color":{"$ref":"#/$defs/color"},"finish":{"$ref":"#/$defs/finish"},"tint":{"$ref":"#/$defs/tint"},"joint":{"$ref":"#/$defs/follows"},"mirror":{"$ref":"#/$defs/mirror"},"detail":{"$ref":"#/$defs/detail"},"outline":{"type":"array","minItems":3,"maxItems":256,"items":{"$ref":"#/$defs/row2"},"description":"[right, up] corners of a flat piece: badges, blades, buckles, armor."},"depth":{"$ref":"#/$defs/size"},"bevel":{"type":"number","minimum":0,"maximum":1000000,"description":"Width of the slanted edge."},"at":{"$ref":"#/$defs/point"},"turn":{"$ref":"#/$defs/turn"}}},
    "solid":{"type":"object","required":["make","shape","size"],"additionalProperties":false,"properties":{"make":{"const":"solid"},"name":{"$ref":"#/$defs/label"},"color":{"$ref":"#/$defs/color"},"finish":{"$ref":"#/$defs/finish"},"tint":{"$ref":"#/$defs/tint"},"joint":{"$ref":"#/$defs/follows"},"mirror":{"$ref":"#/$defs/mirror"},"detail":{"$ref":"#/$defs/detail"},"shape":{"enum":["Sphere","Box","Cylinder","Capsule","Torus"]},"size":{"type":"array","minItems":3,"maxItems":3,"items":{"$ref":"#/$defs/size"},"description":"Full width, height and depth."},"at":{"$ref":"#/$defs/point"},"turn":{"$ref":"#/$defs/turn"}}},
    "axis":{"enum":["X","Y","Z"]},
    "joint":{"type":"object","required":["name","at"],"additionalProperties":false,"properties":{"name":{"$ref":"#/$defs/label"},"parent":{"type":"string","maxLength":48,"description":"A joint listed earlier or fitted by skeleton. Leave it out for a root."},"at":{"$ref":"#/$defs/point"},"axis":{"$ref":"#/$defs/axis"},"skin":{"type":"boolean","description":"Should parts without a joint follow this one? Default true, but false for joints added to a fitted skeleton."}}},
    "layer":{"type":"object","required":["name","push"],"additionalProperties":false,"properties":{"name":{"$ref":"#/$defs/label"},"amount":{"type":"number","minimum":0,"maximum":1,"description":"Strength at rest. Default 0."},"push":{"type":"array","minItems":1,"maxItems":32,"description":"Soft pushes that together make an expression or a shape change.","items":{"type":"object","required":["part","at","radius","by"],"additionalProperties":false,"properties":{"part":{"$ref":"#/$defs/label"},"at":{"$ref":"#/$defs/point"},"radius":{"$ref":"#/$defs/size"},"by":{"$ref":"#/$defs/point"},"mirror":{"$ref":"#/$defs/mirror"}}}}}},
    "keys":{"type":"array","minItems":1,"maxItems":120,"items":{"type":"array","minItems":2,"maxItems":2,"items":{"type":"number","minimum":-180,"maximum":180}},"description":"[frame, degrees] pairs in order. A clip has 120 frames and loops in four seconds. Start at frame 0 if the loop should not pass through the rest pose."},
    "clip":{"type":"object","required":["name"],"additionalProperties":false,"properties":{
      "name":{"$ref":"#/$defs/label"},
      "motion":{"enum":["Idle","Walk","Run","Wave"],"description":"Start from a ready-made motion. Needs the joints of a person. Tracks replace what they name."},
      "tracks":{"type":"array","minItems":1,"maxItems":384,"items":{"type":"object","required":["joint","axis","keys"],"additionalProperties":false,"properties":{"joint":{"$ref":"#/$defs/label"},"axis":{"$ref":"#/$defs/axis"},"keys":{"$ref":"#/$defs/keys"},"curve":{"enum":["Flow","Smooth","Linear","Hold"]}}},"description":"One track per joint and axis. X tilts, Y turns, Z rolls. Default curve Flow."},
      "sway":{"type":"array","minItems":1,"maxItems":32,"items":{"type":"object","required":["joint"],"additionalProperties":false,"properties":{"joint":{"$ref":"#/$defs/label"},"axis":{"$ref":"#/$defs/axis"},"degrees":{"type":"number","minimum":-90,"maximum":90,"description":"Swing of the first joint. Default 8."},"lag":{"type":"number","minimum":0,"maximum":40,"description":"Frames each following joint comes later. Default 6."},"growth":{"type":"number","minimum":0.2,"maximum":3,"description":"Swing of each joint compared with the one before. Default 1.2."},"cycles":{"enum":[1,2,3]},"offset":{"type":"number","minimum":-120,"maximum":120,"description":"Frames to delay the whole chain."}}},"description":"Follow-through for hair, tails and ribbons: a joint and everything below it."},
      "layers":{"type":"array","minItems":1,"maxItems":8,"items":{"type":"object","required":["layer","frame"],"additionalProperties":false,"properties":{"layer":{"$ref":"#/$defs/label"},"frame":{"type":"integer","minimum":1,"maximum":119,"description":"When the layer is strongest."},"amount":{"type":"number","minimum":0,"maximum":1,"description":"Strength at that frame. Default 1."},"start":{"type":"integer","minimum":0,"maximum":118,"description":"When it begins. Default 0."},"end":{"type":"integer","minimum":2,"maximum":120,"description":"When it is over. Default 120."}}},"description":"Pulse a layer once per loop, for blinks and smiles."}
    }}
  }
};
// Enough JSON Schema for the rules above, with errors that name the place.
function checkData(value,rule,where='recipe',root=RECIPE_SCHEMA){
  const fail=text=>{throw Error(`${where}: ${text}.`)};
  if(rule.$ref)return checkData(value,{...root.$defs[rule.$ref.split('/').pop()]},where,root);
  if(rule.const!==undefined){if(value!==rule.const)fail('expected '+JSON.stringify(rule.const));return}
  if(rule.enum){if(!rule.enum.includes(value))fail('choose one of '+rule.enum.join(', '));return}
  if(rule.oneOf){
    const options=rule.oneOf.map(r=>r.$ref?root.$defs[r.$ref.split('/').pop()]:r),kind=Array.isArray(value)?'array':typeof value;
    const fits=options.filter(r=>r.type===kind);
    if(!fits.length)fail('expected '+(rule.description||options.map(r=>r.type).join(' or ')));
    if(kind!=='object'){if(fits[0].pattern&&!RegExp(fits[0].pattern).test(value))fail('expected '+rule.description);return checkData(value,fits[0],where,root)}
    // Objects say what they are in one field, such as make or shape.
    const [key]=Object.entries(options[0].properties).find(([,r])=>r.const!==undefined),chosen=fits.find(r=>r.properties[key].const===value[key]);
    if(!chosen)throw Error(`${where}.${key}: choose one of ${options.map(r=>r.properties[key].const).join(', ')}.`);
    return checkData(value,chosen,where,root);
  }
  if(rule.type==='object'){
    if(!value||typeof value!=='object'||Array.isArray(value))fail('expected an object');
    for(const key of rule.required||[])if(value[key]===undefined)fail('missing '+key);
    for(const [key,item] of Object.entries(value)){
      if(!Object.hasOwn(rule.properties,key))fail(`unknown field ${key.slice(0,40)}. Known fields: ${Object.keys(rule.properties).join(', ')}`);
      checkData(item,rule.properties[key],`${where}.${key}`,root);
    }
  }else if(rule.type==='array'){
    const {minItems:low,maxItems:high}=rule;
    if(!Array.isArray(value)||value.length<low||value.length>high){
      const unit=root.$defs[rule.items.$ref?.split('/').pop()]?.type==='number'||rule.items.type==='number'?'numbers':'items';
      fail(`expected ${low===high?low:low+' to '+high} ${unit}${rule.description?.startsWith('[')?' '+rule.description:''}`);
    }
    value.forEach((item,i)=>checkData(item,rule.items,`${where}[${i}]`,root));
  }else if(rule.type==='string'){
    if(typeof value!=='string'||value.length<(rule.minLength??0)||value.length>(rule.maxLength??1e9)||/[\x00-\x1f]/.test(value))fail(`expected text of ${rule.minLength??0} to ${rule.maxLength} characters`);
  }else if(rule.type==='boolean'){if(typeof value!=='boolean')fail('expected true or false')}
  else if(!Number.isFinite(value)||value<rule.minimum||value>rule.maximum||rule.type==='integer'&&!Number.isInteger(value))fail(`expected a ${rule.type==='integer'?'whole ':''}number from ${rule.minimum} to ${rule.maximum}`);
}
const swapSide=text=>text.replace(/Left|Right|left|right/,w=>({Left:'Right',Right:'Left',left:'right',right:'left'})[w]);
const flipX=([x,...rest])=>[-x,...rest];
// Rows of a rotation in degrees: around x first, then y, then z.
function turnRows([a,b,c]=[0,0,0]){
  const [x,y,z]=[a,b,c].map(d=>d*Math.PI/180),[cx,sx,cy,sy,cz,sz]=[Math.cos(x),Math.sin(x),Math.cos(y),Math.sin(y),Math.cos(z),Math.sin(z)];
  return [[cz*cy,cz*sy*sx-sz*cx,cz*sy*cx+sz*sx],[sz*cy,sz*sy*sx+cz*cx,sz*sy*cx-cz*sx],[-sy,cy*sx,cy*cx]];
}
const PART_BUILDERS={
  clay({shapes},detail){
    const list=[];
    for(const {shape,turn,cut,mirror,...rest} of shapes)for(const flip of mirror?[false,true]:[false]){
      const s=flip?flipX:q=>q,one={...rest,op:cut?'cut':'add',shape:shape==='ball'?'ellipsoid':shape};
      for(const key of ['at','from','to'])if(rest[key])one[key]=s(rest[key]);
      if(rest.path)one.path=rest.path.map(s);
      // Mirrored turns run the other way around y and z. The kernel wants the
      // local axes in world space, which are the columns of the rotation.
      if(turn){const m=turnRows(flip?[turn[0],-turn[1],-turn[2]]:turn);one.turn=[0,1,2].map(k=>m.map(r=>r[k]))}
      list.push(one);
    }
    const solid=clayField(list).shapes.filter(s=>!s.cut);if(!solid.length)throw Error('it needs a shape that adds clay');
    const span=Math.max(...[0,1,2].map(k=>Math.max(...solid.map(s=>s.hi[k]))-Math.min(...solid.map(s=>s.lo[k]))));
    return skin(list,{cell:span/(100*detail)});
  },
  tube:({path},detail)=>tube(path,{sides:Math.max(6,Math.round(14*Math.sqrt(detail))),steps:path.length>2?Math.round(10*detail*(path.length-1)):0}),
  lock:({path,face,ridge=0},detail)=>lock(path,{sides:Math.max(6,Math.round(16*Math.sqrt(detail))),steps:Math.round(12*detail*(path.length-1)),ridge,...(face&&{out:()=>face})}),
  cloth({grid,thickness,wrap:closed=false},detail){
    const cols=grid[0].length;if(grid.some(r=>r.length!==cols))throw Error('grid: every row needs the same number of points');
    const rows=closed?grid.map(r=>[...r,r[0]]):grid,step=Math.max(1,Math.round(8*detail)),nu=step*(rows[0].length-1),nv=step*(rows.length-1);
    // A smooth surface through all points: along each row, then down.
    const along=(list,t)=>{
      const n=list.length-1,at=i=>closed&&list===along.row?list[(i+n)%n]:list[Math.max(0,Math.min(n,i))],i=Math.min(n-1,Math.floor(t*n)),u=t*n-i;
      const [a,b,c,d]=[at(i-1),list[i],list[i+1],at(i+2)];
      return b.map((_,k)=>.5*(2*b[k]+(c[k]-a[k])*u+(2*a[k]-5*b[k]+4*c[k]-d[k])*u*u+(3*b[k]-a[k]-3*c[k]+d[k])*u*u*u));
    };
    const lines=rows.map(r=>{along.row=r;return Array.from({length:nu+1},(_,i)=>along(r,i/nu))});along.row=null;
    const all=grid.flat(),span=Math.max(...[0,1,2].map(k=>Math.max(...all.map(q=>q[k]))-Math.min(...all.map(q=>q[k]))));
    return cloth((u,v)=>along(lines.map(l=>l[Math.round(u*nu)]),v),nu,nv,thickness??.012*span,closed);
  },
  lathe:({profile,at=[0,0,0],axis=[0,1,0]},detail)=>lathe(profile,at,axis,Math.max(8,Math.round(40*Math.sqrt(detail)))),
  plate({outline,depth,bevel=0,at=[0,0,0],turn}){const m=turnRows(turn);return plate(outline,depth,{bevel,at,right:m.map(r=>r[0]),up:m.map(r=>r[1])})},
  solid({shape,size,at=[0,0,0],turn},detail){
    const {p,faces}=primitive(shape,detail<.6?1:detail<1.6?2:3),reach=[0,0,0],m=turnRows(turn),q=new Float32Array(p.length);
    for(let i=0;i<p.length;i++)reach[i%3]=Math.max(reach[i%3],Math.abs(p[i]));
    for(let i=0;i<p.length;i+=3){const v=[0,1,2].map(k=>p[i+k]/reach[k]*size[k]/2);for(let k=0;k<3;k++)q[i+k]=at[k]+dot3(m[k],v)}
    return {p:q,faces};
  }
};
const softSpot=(q,at,radius)=>{const d=((q[0]-at[0])**2+(q[1]-at[1])**2+(q[2]-at[2])**2)/(radius*radius);return d<1?(1-d)**2:0};
function buildRecipe(data){
  checkData(data,RECIPE_SCHEMA);
  const kit=assembly(),hex=c=>typeof c==='string'?[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)):c,pieces=[];
  data.parts.forEach((part,index)=>{
    const where=`recipe.parts[${index}]`,{make,name=`${make[0].toUpperCase()+make.slice(1)} ${index+1}`,color=[214,150,120],finish='Matte',mirror=false,joint}=part;
    let shape;
    try{shape=PART_BUILDERS[make](part,(data.detail??1)*(part.detail??1))}catch(error){throw Error(`${where}: ${error.message.replace(/\.$/,'')}.`)}
    const base=hex(color),spots=(part.tint||[]).flatMap(({at,radius,color,strength=1,mirror})=>[[at,radius,hex(color),strength],...(mirror?[[flipX(at),radius,hex(color),strength]]:[])]);
    for(const flip of mirror?[false,true]:[false]){
      const {p,faces}=shape,own=flip?{p:p.map((x,i)=>i%3?x:-x),faces:faces.map((_,i)=>faces[i-i%3+[0,2,1][i%3]])}:shape;
      const paint=spots.length?q=>{const at=flip?flipX(q):q;let c=base;for(const [spot,radius,to,strength] of spots){const w=strength*softSpot(at,spot,radius);if(w)c=mix3(c,to,w)}return c}:base;
      const side=text=>flip?swapSide(text):text,title=side(name);
      kit.add(own,{name:flip&&title===name?(name+' mirrored').slice(0,48):title,color:paint,finish});
      pieces.push({name:flip&&title===name?name+' mirrored':title,where,count:p.length/3,joint:joint===undefined?null:[].concat(joint).map(side)});
    }
  });
  for(const [i,{name,push}] of (data.layers||[]).entries())push.forEach(({part,at,radius,by,mirror},k)=>{
    const id=findName(pieces.map(p=>p.name),part,'part',`recipe.layers[${i}].push[${k}].part`);
    kit.morph(name,id,(_,q)=>{const a=softSpot(q,at,radius),b=mirror?softSpot(q,flipX(at),radius):0;return a||b?[by[0]*(a-b),by[1]*(a+b),by[2]*(a+b)]:null});
  });
  const raw=kit.build(data.name||'Recipe'),count=raw.weights.length;
  const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<raw.positions.length;i++){const k=i%3,x=raw.positions[i];if(x<lo[k])lo[k]=x;if(x>hi[k])hi[k]=x}
  // Your units in, the working size inside, and back again on export.
  const model=importedMesh(raw.positions,raw.faces,lo,hi),base=model.levels[0],old=raw.levels[0],{center,scale}=base.source;
  model.paint.set(raw.paint);base.name=data.name||'Recipe';
  for(const key of ['partNames','finishes'])if(old[key])base[key]=old[key];
  if(base.finishes?.every(f=>f==='Matte'))delete base.finishes;
  if(old.layers)base.layers=old.layers.map(l=>({...l,amount:data.layers.find(x=>x.name===l.name)?.amount??0,delta:l.delta.map((x,i)=>i%4?x/scale:x)}));
  if(base.layers)for(const l of base.layers)if(l.amount){for(let i=0;i<l.delta.length;i+=4)for(let k=0;k<3;k++)model.positions[3*l.delta[i]+k]+=l.amount*l.delta[i+k+1]}
  if(data.look&&data.look!=='Clay')base.look=data.look;
  if(data.lens&&data.lens!=='Flat')base.lens=data.lens;
  if(data.view)base.view=data.view.map(d=>d*Math.PI/180);
  const starts=[];pieces.reduce((sum,p)=>{starts.push(sum);return sum+p.count},0);
  if(data.joints||data.skeleton)base.rig=recipeRig(data,model,pieces,starts,q=>q.map((x,k)=>(x-center[k])/scale));
  else{const named=pieces.find(p=>p.joint);if(named)throw Error(`${named.where}.joint: no joint called ${named.joint[0]}. The recipe has no joints.`)}
  if(data.clips)recipeClips(data,model);
  if(base.rig)validateRig(base.rig,count);
  return model;
}
// Only the given pieces, as a model of their own.
function somePieces(model,pieces,starts,ids){
  const map=new Int32Array(model.weights.length).fill(-1),origin=[];
  for(const id of ids)for(let v=starts[id];v<starts[id]+pieces[id].count;v++)map[v]=origin.push(v)-1;
  const p=new Float32Array(3*origin.length),faces=[];
  origin.forEach((v,i)=>{for(let k=0;k<3;k++)p[3*i+k]=model.positions[3*v+k]});
  for(let i=0;i<model.faces.length;i+=3)if(map[model.faces[i]]>=0)faces.push(map[model.faces[i]],map[model.faces[i+1]],map[model.faces[i+2]]);
  return {part:singleLevel(p,new Float32Array(origin.length),Uint32Array.from(faces)),origin};
}
function recipeRig(data,model,pieces,starts,place){
  const loose=pieces.flatMap((p,i)=>p.joint?[]:[i]),rows=[],skinned=[],fitted=data.skeleton==='person';
  if(fitted){
    if(!loose.length)throw Error('recipe.skeleton: a person needs clay parts that name no joint.');
    const {joints,hinges}=fitPerson(somePieces(model,pieces,starts,loose).part);
    joints.forEach(([name,parent,x,y],i)=>{rows.push([name,parent,[x,y,hinges[i][1]],hinges[i][0]]);skinned.push(true)});
  }
  (data.joints||[]).forEach(({name,parent,at,axis,skin},i)=>{
    const where=`recipe.joints[${i}]`,names=rows.map(r=>r[0]),known=names.indexOf(name);
    if(known>=0&&known<PERSON.length&&fitted&&!rows[known].moved){
      // Correct a fitted joint. Its place in the skeleton stays.
      if(parent!==undefined&&parent!==names[rows[known][1]])throw Error(`${where}.parent: ${name} belongs to ${names[rows[known][1]]??'no joint'} in a fitted person.`);
      rows[known][2]=place(at);if(axis)rows[known][3]='XYZ'.indexOf(axis);rows[known].moved=true;return;
    }
    if(known>=0)throw Error(`${where}: two joints are called ${name}.`);
    if(rows.length>=128)throw Error(`${where}: a skeleton has at most 128 joints.`);
    rows.push([name,parent===undefined?-1:findName(names,parent,'joint',`${where}.parent`),place(at),axis?'XYZ'.indexOf(axis):2]);skinned.push(skin??!fitted);
  });
  const rig=rigFrom(rows),names=rows.map(r=>r[0]),count=model.weights.length,bones=new Uint8Array(count),share=new Uint8Array(count);
  // Skin some pieces to some joints. Both lists use the numbers of the rig.
  function follow(ids,joints,where){
    if(!ids.length||!joints.length)return;
    const local=joints.map(j=>{let up=rows[j][1];while(up>=0&&!joints.includes(up))up=rows[up][1];return up<0?-1:joints.indexOf(up)});
    joints.forEach((j,i)=>{if(local[i]>=0&&joints[local[i]]!==rows[j][1])throw Error(`${where}: ${names[j]} and ${names[joints[local[i]]]} have a joint between them that is left out.`)});
    const {part,origin}=somePieces(model,pieces,starts,ids),own=rigFrom(joints.map((j,i)=>[names[j],local[i],rows[j][2],rows[j][3]]));
    skinToJoints(part,own,{softness:data.softness??1});
    let v=0;for(const [end,j] of own.runs)for(;v<end;v++){bones[origin[v]]=joints[j];share[origin[v]]=own.parentWeights?.[v]??0}
  }
  follow(loose,rows.flatMap((_,i)=>skinned[i]?[i]:[]),'recipe.joints');
  pieces.forEach((piece,i)=>{
    if(!piece.joint)return;
    const ids=piece.joint.map(name=>findName(names,name,'joint',piece.where+'.joint')).sort((a,b)=>a-b);
    if(ids.length>1)follow([i],ids,piece.where+'.joint');else bones.fill(ids[0],starts[i],starts[i]+piece.count);
  });
  const soft=new Uint8Array(rows.length);
  for(let v=0;v<count;v++){
    if(rig.runs.at(-1)?.[1]===bones[v])rig.runs.at(-1)[0]=v+1;else rig.runs.push([v+1,bones[v]]);
    if(share[v])soft[bones[v]]=1;
  }
  if(soft.some(Boolean)){rig.hinges=rig.hinges.map((h,i)=>soft[i]?[...h,'mask']:h);rig.parentWeights=Array.from(share)}
  return rig;
}
const findName=(list,name,kind,where)=>{const i=list.indexOf(name);if(i<0)throw Error(`${where}: no ${kind} called ${name}. Known: ${list.slice(0,40).join(', ')||'none'}.`);return i};
// Write motion, tracks, sway and layer pulses into the active clip.
function fillClip(rig,layers,{motion,tracks,sway,layers:pulses},where){
  const names=rig.joints.map(j=>j[0]);
  if(motion){try{applyMotion(rig,motion)}catch(error){throw Error(`${where}.motion: ${error.message}`)}}
  (tracks||[]).forEach(({joint,axis,keys,curve='Flow'},k)=>{
    if(!keys.every(([f],n)=>Number.isInteger(f)&&f>=0&&f<120&&(!n||f>keys[n-1][0])))throw Error(`${where}.tracks[${k}].keys: use whole frames from 0 to 119 in rising order.`);
    const {track,at}=axisTrack(rig,findName(names,joint,'joint',`${where}.tracks[${k}].joint`),'XYZ'.indexOf(axis),true);setTrack(track,at,keys.map(q=>q.slice()),curve);
  });
  (sway||[]).forEach(({joint,axis='Z',...options},k)=>swayChain(rig,findName(names,joint,'joint',`${where}.sway[${k}].joint`),{growth:1.2,...options,axis:'XYZ'.indexOf(axis)}));
  (pulses||[]).forEach(({layer,frame,amount=1,start=0,end=120},k)=>{
    const id=findName((layers||[]).map(l=>l.name),layer,'layer',`${where}.layers[${k}].layer`);
    try{setPulse(layers,id,frame,amount,start,end)}catch(error){throw Error(`${where}.layers[${k}]: ${error.message}`)}
  });
  tidyTurns(rig);
}
function recipeClips(data,model){
  const base=model.levels[0],{layers}=base,rig=base.rig??={joints:[['Root',-1,0,0,0]],hinges:[[2,0]],runs:[[model.weights.length,0]]};
  data.clips.forEach((clip,i)=>{if(i)addClip(rig,layers,clip.name);fillClip(rig,layers,clip,`recipe.clips[${i}]`);rig.clip=clip.name});
  // Clips trade places when you switch. The first one opens.
  if(!rig.clips)return;
  const order=c=>data.clips.findIndex(x=>x.name===c.name);
  switchClip(rig,layers,rig.clips.findIndex(c=>c.name===data.clips[0].name));rig.clips.sort((a,b)=>order(a)-order(b));
}
function isRecipe(bytes){
  const start=asText(bytes.subarray(0,4096)).replace(/^\ufeff/,'').trimStart();
  return start.startsWith('{')&&(/"claymaker"\s*:\s*"recipe"/.test(start)||/"make"\s*:\s*"(clay|tube|lock|cloth|lathe|plate|solid)"/.test(start));
}
function readRecipe(bytes){
  let data;
  try{data=JSON.parse(asText(bytes).replace(/^\ufeff/,''))}catch(error){throw Error('This recipe is not valid JSON. '+error.message)}
  return buildRecipe(data);
}
