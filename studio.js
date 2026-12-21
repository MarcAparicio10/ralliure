// Small perspective renderer shared by the map and the turntable.
// Rendering the body on its own canvas keeps its resolution independent of the terrain.
function carGL(canvas,detail){
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true,premultipliedAlpha:true,powerPreference:'low-power'})
 if(!gl)return
 const program=gl.createProgram()
 function shader(type,src){
  const sh=gl.createShader(type)
  gl.shaderSource(sh,src);gl.compileShader(sh)
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
  gl.attachShader(program,sh);gl.deleteShader(sh)
 }
 shader(gl.VERTEX_SHADER,`
 precision highp float;
 attribute vec3 P,N,C;
 attribute float M;
 uniform vec4 pose;uniform float mirror;
 uniform vec2 zoom,lean;
 varying vec3 norm,albedo,view,pos;
 varying float mat,z;
 vec3 camera(vec3 p){
   p.xz=vec2(lean.x*p.x+lean.y*p.z,lean.x*p.z-lean.y*p.x);
   vec2 q=mat2(pose.x,pose.y,-pose.y,pose.x)*p.xy;
   return vec3(q.x,p.z*pose.w-q.y*pose.z,q.y*pose.w+p.z*pose.z);
 }
 void main(){
   vec3 p=camera(vec3(P.xy,P.z*(1.-2.*mirror)))-vec3(0.,.65*pose.w,.65*pose.z);
   float w=1.-p.z/12.;
   gl_Position=vec4(p.xy*zoom,-p.z*.22,w);
   view=vec3(0.,0.,12.)-p;
   pos=P;norm=camera(N);albedo=C;mat=M;z=P.z;
 }`)
 shader(gl.FRAGMENT_SHADER,`
 precision highp float;
 varying vec3 norm,albedo,view,pos;
 varying float mat,z;
 uniform vec4 pose;uniform float mirror,outdoor;
 float sq(float x){return x*x;}
 float softbox(float t,float w,float blur){return 1.-smoothstep(w,w+blur,abs(t));}
 void main(){
   vec3 V=normalize(view),N=normalize(norm);
   if(dot(N,V)<0.)N=-N;
   vec3 R=reflect(-V,N);
   float nv=clamp(dot(N,V),0.,1.);
   float up=dot(N.yz,pose.wz),h=dot(R.yz,pose.wz);
   float f=sq(sq(1.-nv));
   float key=max(0.,dot(N,vec3(-.532,.731,.425)));
   float fill=max(0.,dot(N,vec3(.77,.37,-.51)));
   // Reflections of the cyclorama, side softboxes and overhead strips.
   vec3 ray=normalize(R+vec3(0.,0.,12.)*.038-view*.038);
   float beam=ray.y+.165*ray.x;
   float flank=softbox(ray.x+.86,.028,.11)*softbox(ray.y-.16,.44,.18);
   float ceiling=softbox(beam-.65,.10,.08)*smoothstep(-.78,-.17,ray.z);
   float ribbon=softbox(beam-.475,.007,.022);
   float upper=softbox(ray.y-.33-.18*ray.x,.009,.038)*smoothstep(-.52,.04,ray.x);
   float sun=pow(max(0.,dot(R,normalize(vec3(-.6,.64,.48)))),90.);
   float bounce=smoothstep(-.9,-.35,h)*(1.-smoothstep(-.31,-.015,h));
   float rim=softbox(ray.x-.795,.035,.15)*softbox(ray.y-.19,.43,.15);
   vec3 env=mix(vec3(.016,.022,.044),vec3(.34,.45,.57),smoothstep(.0,.27,h))+
    vec3(.32,.33,.31)*bounce+vec3(.64,.73,.85)*smoothstep(.38,1.,h);
   vec3 panels=vec3(1.,.945,.84)*(.285*ceiling+.24*ribbon+.41*flank+.89*sun)
                      +vec3(.72,.86,1.)*(.46*rim+.27*upper);
   // On the stage: open sky above, warm sun, olive ground below, in place of the studio softboxes.
   vec3 sky=mix(vec3(.19,.2,.13),vec3(.47,.64,.83),smoothstep(-.14,.32,h))+vec3(.62,.72,.84)*smoothstep(.45,1.,h);
   env=mix(env,sky+vec3(1.,.9,.72)*sun*.7,outdoor);
   panels=mix(panels,vec3(1.,.95,.84)*(.9*sun+.16*ceiling)+vec3(.72,.86,1.)*.12*upper,outdoor);
   vec3 base=albedo*(vec3(.49,.54,.615)+vec3(.44,.411,.36)*key+.17*fill+.16*up);
   float lum=dot(albedo,vec3(.23,.64,.13));
   float ao=.48+.52*smoothstep(-.01,.50,z);
   float highlight=pow(max(0.,dot(R,normalize(vec3(.47,.68,-.52)))),10.);
   vec3 paint;
   if(mat<.5){
    float gloss=.71-.42*lum;
    paint=base*(1.-.19*lum*max(up,0.))*(.85+.15*smoothstep(-.2,.17,h))+env*(.095+.30*f)
      +panels*gloss+vec3(.141,.155,.17)*(highlight+.59*softbox(h-.09,.019,.075));
    paint+=vec3(.09,.11,.13)*pow(1.-nv,2.)+.052*bounce;
   }else if(mat<1.5){
    float sweep=smoothstep(-.22,.6,ray.y+.48*ray.x);
    vec3 tint=mix(vec3(.01,.023,.047),vec3(.076,.124,.165),sweep);
    paint=tint+albedo*.18+env*(.13+.42*f)+panels*.58;
    paint+=vec3(.075,.089,.092)*softbox(ray.y+.45*ray.x-.35,.155,.038);
   }else if(mat<2.5){
    paint=albedo*(.46+.57*key+.52*smoothstep(-.18,.64,h)+.4*bounce)+panels*1.17+
     (.115+.22*f)*env+vec3(.28)*softbox(h-.06,.008,.068);
   }else if(mat<3.5){
    paint=albedo*(1.12+.14*key)+panels*.58+.12*env;
    ao=.96;
   }else if(mat<4.5){
    paint=albedo*(.62+.51*key+.11*fill)+env*.026+.025*f;
   }else if(mat<5.5){
    paint=albedo*(.55+.45*key+.18*up)+panels*.142+env*(.029+.11*f);
   }else if(mat<6.5){
    // Pressed glass, dark reflector housing and prismatic facets.
    float ribs=sin(pos.x*410.)*sin(pos.z*164.);
    paint=albedo*(.94+.155*ribs+.23*up)+panels*.86+(.075+.24*f)*env;
   }else if(mat>9.5){
    float sheen=smoothstep(-.36,.74,ray.y+.36*ray.x);
    paint=vec3(.017,.019,.024)+vec3(.058,.063,.071)*sheen+env*(.042+.21*f)+panels*.16;
   }else if(mat>8.5){
    float crown=smoothstep(.04,.87,up);
    paint=albedo*(.28+crown*.89+.18*key)+panels*.43+env*(.042+.14*f)
     +vec3(.29,.30,.32)*softbox(h-.29,.03,.165)+.11*highlight+.08*bounce;
   }else if(mat>7.5){
    // Black satin forged alloy, a narrow clear-coat highlight over a dark base.
    float brush=.94+.06*sin(680.*pos.z+48.*pos.y);
    paint=albedo*(.62+.49*key+.14*fill)*brush+env*(.038+.13*f)+panels*.24
     +vec3(.09,.098,.112)*softbox(h-.13,.015,.057);
   }else{
    // Perforated grille in object space, fades at small scales.
    vec2 p=pos.xz*vec2(38.,64.);
    p.x+=.5*mod(floor(p.y),2.);
    vec2 q=fract(p)-.5;
    float frame=smoothstep(.35,.47,max(abs(q.y),abs(q.x)*.84+abs(q.y)*.43));
    paint=mix(vec3(.027,.033,.041),vec3(.145,.16,.18)*(.84-.9*q.y),frame)+.03*env;
   }
   float opacity=mix(1.,.23*(1.-smoothstep(.05,1.,z)),mirror);
   gl_FragColor=vec4(clamp(paint*ao,0.,1.)*opacity,opacity);
 }
`)
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 gl.useProgram(program)
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0)
 const mirror=gl.getUniformLocation(program,'mirror')
 gl.uniform1f(gl.getUniformLocation(program,'outdoor'),detail?0:1)
 const pose=gl.getUniformLocation(program,'pose'),zoom=gl.getUniformLocation(program,'zoom'),tip=gl.getUniformLocation(program,'lean')
 const attrs=['P','N','C','M'].map(name=>gl.getAttribLocation(program,name))
 const meshes=new Map()
 function material(c){
  if(c===0x12161a)return 10
  if(c===0x494b51)return 9
  if([0x11151c,0x191d23,0x1e222b].includes(c))return 8
  if([0x858b96,0x454954,0xc79440,0xd4d8df,0xd6dae1].includes(c))return 2
  if(c===0x141920)return detail?7:5
  if([0x780919,0x640916,0x8f0616,0xc10821,0x8297aa,0x72899a,0xff9525,0xa3b8c2].includes(c))return 6
  if(c===0xe9ece8||c===0xf0b51d)return 4
  if([0x151619,0x1d1e22,0x21232a,0x191b21,0x111316,0x18191b,0x101217].includes(c))return 4
  if([0x525d6d,0x616d7f,0x59606b,0x89949e,0xecebf0,0xdde1e7,0x9097a1].includes(c))return 2
  if([0x465964,0x1b50bb,0x2b4461,0x273c51,0x152536].includes(c))return 0
  if([0x101e2d,0x182431,0x162637,0x24394c,0x46627a,0x30475e,0x1c3244,0x2f475d,0x465d72].includes(c))return 1
  if([0xa4afbf,0x323641,0x495360,0xc0cedb,0xfcc446,0xe4ac42,0xb6bfc7,0x89949e].includes(c))return 2
  if([0xf42631,0xdbeafa,0xff2c33,0xebfbff,0x8f0616,0xc10821].includes(c))return 3
  if([0x18191b,0x111316,0x101217].includes(c))return 4
  return Math.max(c>>16,c>>8&255,c&255)<90&&c!==0x465967?5:0
 }
 function upload(id){
  const {points,faces,normals}=rallyMesh(id,detail)
  // Surface grids share vertices within each material. Reuse those attributes
  // for all adjacent triangles, with 16-bit indices on the navigation mesh.
  const small=points.length<65536
  const indexed=small||!!gl.getExtension('OES_element_index_uint')
  const index=indexed?new (small?Uint16Array:Uint32Array)(faces.length*3):null
  const data=new Float32Array(indexed?points.length*10:faces.length*30)
  const types=new Map()
  let k=0,cursor=0
  for(const [a,b,c,col] of faces){
   if(index){
    index[cursor++]=a;index[cursor++]=b;index[cursor++]=c
   }
   const A=points[a],B=points[b],D=points[c]
   const x=B[0]-A[0],y=B[1]-A[1],z=B[2]-A[2],u=D[0]-A[0],v=D[1]-A[1],w=D[2]-A[2]
   const fallback=[y*w-z*v,z*u-x*w,x*v-y*u],type=types.get(col)??material(col)
   types.set(col,type)
   for(const i of [a,b,c]){
    if(index){
     k=i*10
     if(data[k+3]||data[k+4]||data[k+5])continue
    }
    let n=normals?.[i]||fallback,mag=Math.hypot(...n)
    if(mag<1e-10){n=fallback;mag=Math.hypot(...n)||1}
    data[k++]=points[i][0];data[k++]=points[i][1];data[k++]=points[i][2]
    data[k++]=n[0]/mag;data[k++]=n[1]/mag;data[k++]=n[2]/mag
    data[k++]=(col>>16)/255;data[k++]=(col>>8&255)/255;data[k++]=(col&255)/255
    data[k++]=type
   }
  }
  if(meshes.size>=2){
   const oldest=meshes.keys().next().value
   const out=meshes.get(oldest)
   gl.deleteBuffer(out.buf)
   if(out.ibo)gl.deleteBuffer(out.ibo)
   meshes.delete(oldest)
  }
  const buf=gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)
  let ibo=null
  if(index){
   ibo=gl.createBuffer()
   gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo)
   gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,index,gl.STATIC_DRAW)
  }
  meshes.set(id,{buf,ibo,small,count:faces.length*3})
 }
 return (id,yaw,t,lean=0)=>{
  if(!meshes.has(id))upload(id)
  const {buf,ibo,small,count}=meshes.get(id)
  gl.bindBuffer(gl.ARRAY_BUFFER,buf)
  attrs.forEach((loc,i)=>{gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,i===3?1:3,gl.FLOAT,false,40,i*12)})
  gl.viewport(0,0,canvas.width,canvas.height)
  const s=carScale(id,detail,t)
  gl.uniform2f(zoom,s,s*canvas.width/canvas.height)
  gl.uniform2f(tip,Math.cos(lean),Math.sin(lean))
  gl.uniform4f(pose,Math.cos(yaw),Math.sin(yaw),t,Math.sqrt(1-t*t))
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  if(ibo)gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ibo)
  function render(){
   if(ibo)gl.drawElements(gl.TRIANGLES,count,small?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT,0)
   else gl.drawArrays(gl.TRIANGLES,0,count)
  }
  if(detail&&id==='models'&&t<.62){
   gl.uniform1f(mirror,1);render();gl.clear(gl.DEPTH_BUFFER_BIT)
   gl.uniform1f(mirror,0)
  }
  render()
 }
}
function createCarView(parent,detail=false){
 const canvas=document.createElement('canvas')
 const pixels=Math.round(168*Math.min(3,Math.max(1.5,globalThis.devicePixelRatio||1)))
 canvas.className='meshView';canvas.width=detail?1280:pixels;canvas.height=detail?774:pixels
 let draw,previous='',fallback
 const replace=()=>{canvas.remove();draw=null;fallback=createCarRaster(parent,detail);previous=''}
 try{draw=carGL(canvas,detail)}catch{}
 if(!draw)return createCarRaster(parent,detail)
 parent.append(canvas)
 let args
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();replace();if(args)fallback(...args)},{once:true})
 return (id,yaw,tilt,width,lean=0)=>{
  if(!draw)return fallback(id,yaw,tilt,width)
  args=[id,yaw,tilt,width]
  if(!detail)canvas.style.width=canvas.style.height=width+'px'
  const key=id+':'+Math.round(yaw*190)+':'+Math.round(tilt*130)+':'+Math.round(lean*120)
  if(key===previous&&!detail)return
  previous=key
  try{draw(id,yaw,tilt,lean)}catch{replace();fallback(...args)}
 }
}
let stageCar,drawCar,spin=0,contactLayer
// Project each contact patch with the same lens as the bodywork.
function garageShadow(id,yaw,t){
 const g=contactLayer.getContext('2d')
 const [axle,x,front,back]=({yaris:[1.28,.8,2.1,1.9],delta:[1.24,.79,2.07,1.82],subaru:[1.26,.78,2.24,2.1],evo:[1.255,.78,2.21,2.14],four:[1.44,.88,2.324,2.636],moto:[.71,.055,.95,.9],enduro:[.74,.05,1,.95]})[id]||[1.48,.86,2.49,2.49]
 const C=Math.cos(yaw),S=Math.sin(yaw),cos=Math.sqrt(1-t*t)
 const project=(a,b)=>{
  const X=C*a-S*b,Y=S*a+C*b,k=carScale(id,true,t)*240/(1-(Y*cos-.65*t)/12)
  return [240+X*k,145+k*(Y*t+.65*cos)]
 }
 g.clearRect(0,0,480,290)
 for(const [w,dy,alpha] of [[1.14,8,.21],[1,3,.44],[.89,1,.67]]){
  g.beginPath()
  for(const [a,b] of [[-x,-front],[x,-front],[x,back],[-x,back]])g.lineTo(...project(a*w,b*w))
  g.closePath()
  g.filter='blur('+dy+'px)';g.fillStyle='rgba(3,6,12,'+alpha+')';g.fill()
 }
 g.filter='none'
 for(const side of [-1,1])for(const end of [-1,1]){
  const [u,v]=project(side*x,axle*end)
  g.save();g.translate(u,v);g.scale(1,.17+.62*t)
  const contact=g.createRadialGradient(0,0,1,0,0,24)
  contact.addColorStop(0,'#000005');contact.addColorStop(.4,'#02040bd1');contact.addColorStop(1,'#02040b00')
  g.fillStyle=contact;g.fillRect(-24,-24,48,48);g.restore()
 }
}
function inspectCar(){
 let id=['car','rally'].includes(browseMode)?document.body.dataset.car:browseMode
 const name=()=>isBike(id)||id==='four'?models[id]:models.car
 cancelAnimationFrame(spin)
 if(!stageCar){
  stageCar=document.createElement('div');stageCar.id='stageCar'
  contactLayer=document.createElement('canvas');contactLayer.width=480;contactLayer.height=290
  contactLayer.className='contactLayer';contactLayer.setAttribute('aria-hidden','true')
  stageCar.append(contactLayer)
  drawCar=createCarView(stageCar,true)
 }
 let graphite=id==='models'
 stageCar.classList.toggle('graphite',graphite)
 let yaw=graphite?-2.48:2.377,pitch=graphite?.34:.165,touch,closeup=false,selected=-1
 modal('Garatge','<div id="displayCar"><button id="enlargeCar" aria-pressed="false" aria-label="Amplia el cotxe">＋</button></div><div class="carAngles"><button>Frontal</button><button>Perfil</button><button>Posterior</button><button>Llanda</button><button>Zenital</button></div><p class="rotateHint" aria-live="polite">Arrossega per girar el vehicle i ajustar la inclinació.</p>')
 $('heading').textContent=name()
 $('displayCar').append(stageCar)
 stageCar.setAttribute('role','img');stageCar.setAttribute('aria-label',$('heading').textContent)
 const angles=document.querySelectorAll('.carAngles button')
 function paint(){
  if(!stageCar.isConnected||!stageCar.parentElement)return
  const wheel=selected===3
  stageCar.classList.toggle('wheel',wheel)
  if(!wheel)garageShadow(id,yaw,pitch)
  drawCar(wheel?'wheel-'+id:id,yaw,pitch,420)
  stageCar.style.setProperty('--mag',closeup?'1.52':'1')
  angles.forEach((b,i)=>b.setAttribute('aria-pressed',String(selected===i)))
 }
 function redraw(){cancelAnimationFrame(spin);spin=requestAnimationFrame(paint)}
 stageCar.onpointerdown=e=>{stageCar.setPointerCapture(e.pointerId);touch=[e.clientX,e.clientY,yaw,pitch]}
 stageCar.onlostpointercapture=()=>{touch=null}
 stageCar.onpointermove=e=>{
  if(!touch)return
  if(selected!==3)selected=-1
  yaw=touch[2]+(e.clientX-touch[0])*.014
  pitch=Math.max(.035,Math.min(1,touch[3]+(touch[1]-e.clientY)*.004))
  if(selected===3){
   yaw=Math.max(.691,Math.min(2.46,yaw))
   pitch=Math.min(.49,pitch)
  }
  redraw()
 }
 $('enlargeCar').onclick=e=>{
  closeup=!closeup
  e.currentTarget.textContent=closeup?'−':'＋'
  e.currentTarget.setAttribute('aria-pressed',String(closeup))
  e.currentTarget.setAttribute('aria-label',selected===3?(closeup?'Redueix la llanda':'Amplia la llanda'):closeup?'Redueix el cotxe':'Amplia el cotxe')
  redraw()
 }
 angles.forEach((b,i)=>b.onclick=()=>{
  selected=i
  yaw=[Math.PI,Math.PI*.5,0,1.76,0][i];pitch=i===4?1:i===3?.071:graphite?(i===1?.238:.375):.124
  closeup=false
  const btn=$('enlargeCar')
  btn.textContent='＋'
  btn.setAttribute('aria-pressed','false')
  btn.setAttribute('aria-label',i===3?'Amplia la llanda':'Amplia el cotxe')
  const caption=i===3?(id==='yaris'?'Llanda forjada negra · Pinça vermella i disc perforat':'Llanda davantera · Arrossega per girar-la.'):'Arrossega per girar el vehicle i ajustar la inclinació.'
  document.querySelector('#content .rotateHint').textContent=caption
  stageCar.setAttribute('aria-label',$('heading').textContent+(i===3?', '+caption:''))
  redraw()
 })
 // Another vehicle chosen from the list below the stage.
 function show(next){
  id=next;graphite=id==='models';selected=-1;closeup=false
  stageCar.classList.toggle('graphite',graphite)
  yaw=graphite?-2.48:2.377;pitch=graphite?.34:.165
  angles[3].hidden=isBike(id)
  $('heading').textContent=name();stageCar.setAttribute('aria-label',name())
  $('modal').scrollTo({top:0,behavior:'smooth'})
  redraw()
 }
 angles[3].hidden=isBike(id)
 $('content').append(fleet(show))
 paint()
}
