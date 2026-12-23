'use strict';
// Every brush in one table. The brush rail, option panels, shortcuts, cursor
// colors and stroke rules read these traits, so a new brush is one entry.
//
//   icon     path data on a 24 x 24 grid          help   one line in the panel
//   key      single-key shortcut                  panel  id of its options group
//   reverse  Alt digs instead of raising          erases works with a pen eraser
//   pins     can hold open borders                linked can follow the surface
//   steady   integrates along frozen normals      grab   keeps the points it caught
//   shift(out, q)  optional rule: write x, y, z of the full-strength offset at
//                  one point. q holds x y z, normal nx ny nz, dx dy dz to the
//                  brush center, distance 0 to 1, radius, and delta x y z.
const BRUSHES={
  Standard:{icon:'M4 20l5-1L21 7l-4-4L5 15z M5 15l4 4 M14 6l4 4',help:'Raise the surface along its own direction.',reverse:true,erases:true,steady:true,linked:true},
  Move:{icon:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3',title:'Move · Free or constrained drag',panel:'moveOptions',grab:true,pins:true},
  Pull:{icon:'M3 20c5 0 6-3 7-7s4-8 11-9M21 4l-6-1M21 4l-3 5',title:'Pull · Draw out horns, tails and strands · U',key:'u',help:'Clay follows the pointer. Draw out horns, tails and hair, then remesh for even triangles.',pins:true,linked:true},
  Clay:{icon:'M2 9l10-5 10 5-10 5z M2 13l10 5 10-5 M2 17l10 5 10-5',help:'Fill low spots first, then build flat layers.',reverse:true,erases:true,steady:true,linked:true},
  Layer:{icon:'M2 17h4V9h12v8h4 M2 21h20 M6 5h12 M12 2v6',title:'Layer · Limit buildup within each stroke · B',key:'b',describedby:'layerHelp',panel:'layerOptions',reverse:true,erases:true,linked:true},
  Crease:{icon:'M2 6h5l5 14 5-14h5 M12 3v8',help:'Cut a sharp valley. Alt raises a ridge.',reverse:true,erases:true,linked:true},
  Smooth:{icon:'M2 8q5-5 10 0t10 0 M2 13q5-5 10 0t10 0 M2 18q5-5 10 0t10 0',title:'Smooth · Hold Shift with any brush',help:'Average out bumps. Hold Shift with any brush to smooth at once.',pins:true,linked:true,settles:true},
  Relax:{icon:'M2 17Q12 6 22 17M3 8h18M7 4 3 8l4 4m10-8 4 4-4 4',title:'Relax · Even out spacing along the surface',help:'Slide points along the surface to even out spacing. Use low strength to keep ridges sharp.',pins:true,linked:true,settles:true},
  Mask:{icon:'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M12 3v18 M5 7h7M3 11h9M4 15h8M7 19h5',title:'Mask tools · M',key:'m',panel:'maskTools',reverse:true,erases:true,linked:true},
  Pinch:{icon:'M2 12h7l-4-4m4 4-4 4M22 12h-7l4-4m-4 4 4 4M12 4v16',help:'Draw points together to sharpen an edge. Alt spreads them.',reverse:true,erases:true,linked:true},
  Flatten:{icon:'M3 18h18M5 14h14M12 3v8m-4-4 4 4 4-4',help:'Press the surface onto its average plane.',reverse:true,linked:true},
  Polish:{icon:'M2 19l5-6h10l5 6M2 10h20M9 7l3-4 3 4',title:'Polish · Trim peaks or fill valleys',describedby:'polishHelp',reverse:true,linked:true},
  Stamp:{icon:'M4 18v-3q0-2 3-2h3V9a4 4 0 1 1 4 0v4h3q3 0 3 2v3zM5 21h14',title:'Stamp · A',key:'a',panel:'stampTools',reverse:true,erases:true},
  Paint:{icon:'M12 2C6 2 2 6 2 12s4 10 10 10c3 0 4-2 2-4s0-4 2-4h2c6 0 5-12-6-12z M7 11h1M10 7h1M15 7h1M18 10h1',title:'Vertex paint · P',key:'p',panel:'paintTools',reverse:true,erases:true,linked:true}
};
const trait=(name,key)=>!!BRUSHES[name]?.[key];
// Plugins call this too. The first brush of a name wins, so saved strokes and
// shortcuts keep their meaning.
function addBrush(name,rules){
  if(BRUSHES[name]&&BRUSHES[name]!==rules)throw Error(`A brush named ${name} already exists.`);
  if(!/^[\w &-]{1,16}$/.test(name)||typeof rules?.icon!=='string')throw Error('A brush needs a name of up to 16 letters and an icon path.');
  if(rules.shift&&typeof rules.shift!=='function')throw Error('The shift rule must be a function.');
  if(!BRUSHES[name])rules={reverse:true,erases:true,linked:true,...rules};
  BRUSHES[name]=rules;
  const button=document.createElement('button'),svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS('http://www.w3.org/2000/svg','path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');path.setAttribute('d',rules.icon);svg.append(path);button.append(svg,name);
  button.id=name.toLowerCase().replace(/\W+/g,'-')+'Brush';
  button.title=rules.title??(rules.help?`${name} · ${rules.help}`:name);
  if(rules.describedby)button.setAttribute('aria-describedby',rules.describedby);
  button.classList.toggle('active',name===brush);button.setAttribute('aria-pressed',name===brush);
  button.onclick=()=>{
    $('brushes').querySelector('.active')?.classList.remove('active');button.classList.add('active');brush=name;controls();
    button.scrollIntoView({block:'nearest',inline:'nearest'});
    $('navDraw').click();
    if(rules.panel||rules.help)$('sculptMode').click();
  };
  $('brushes').append(button);
  const shortcut=button.cloneNode(true);shortcut.removeAttribute('id');
  shortcut.onclick=()=>button.click();
  $('picker').append(shortcut);
  return button;
}
