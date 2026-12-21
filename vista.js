// One elevation grid, with positions in the same frame as the route and vehicle.
function landscape(canvas,H,light,onLoss,field){
 const gl=canvas.getContext('webgl',{alpha:true,antialias:!globalThis.perf?.saver,preserveDrawingBuffer:false,premultipliedAlpha:false,powerPreference:globalThis.perf?.saver?'low-power':'high-performance'})
 if(!gl)return null
 const program=gl.createProgram()
 // Slopes from screen-space derivatives: bare rock on steep ground, snow only where it can lie.
 const slopes=!!gl.getExtension('OES_standard_derivatives')
 function shader(type,text){
  const s=gl.createShader(type);gl.shaderSource(s,text);gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(program,s);gl.deleteShader(s)
 }
 shader(gl.VERTEX_SHADER,`
  precision highp float;
  attribute vec4 geo;
  uniform vec3 centre;
  uniform vec4 axes,projection,clipper;
  varying vec2 uv;
  varying vec3 info;
  void main(){
   vec2 v=(geo.xy-centre.xy)*57.15;
   vec2 p=vec2(dot(v,axes.xy),dot(v,vec2(-axes.y,axes.x)));
   float z=geo.z-centre.z;
   float range=-p.y*axes.w-z*projection.w;
   float d=1.+range*projection.z;
   float depth=projection.z>0.?d-.20:range*.000023;
   gl_Position=vec4(p.x*clipper.x+clipper.z*d,(z*projection.y-p.y*axes.z)*clipper.y+clipper.w*d,depth,d);
   uv=geo.xy;
   info=vec3(geo.z,geo.w,range);
  }`)
 shader(gl.FRAGMENT_SHADER,(slopes?'#extension GL_OES_standard_derivatives : enable\n#define SLOPE\n':'')+`
  precision highp float;
  uniform sampler2D topo,grain;
  uniform vec3 tile;
  uniform float horizon,snowline;
  varying vec2 uv;
  varying vec3 info;
  void main(){
   vec2 st=(uv-tile.xy)*tile.z;
   vec3 tint=texture2D(topo,st).rgb;
   float inside=smoothstep(.0,.08,min(min(st.x,st.y),min(1.-st.x,1.-st.y)));
   // Two scales of canopy, rock and scrub. Decorrelated rotations suppress
   // grid artefacts as the hills turn relative to the camera.
   vec2 world=mat2(.845,.535,-.535,.845)*uv;
   vec3 drift=texture2D(grain,world*.0043).rgb;
   vec2 off=(drift.rg-.5)*.021;
   vec3 small=texture2D(grain,uv*.37+off).rgb;
   vec3 fine=texture2D(grain,world*.125+off).rgb;
   vec3 noise=texture2D(grain,uv*.031+off).rgb;
   float meadow=texture2D(grain,world*.0023).r;
   float fade=smoothstep(1300.,2350.,info.x);
   float crag=clamp(.65*noise.r+.32*drift.b+.24*meadow,0.,1.);
   vec3 low=mix(vec3(.145,.29,.198),vec3(.49,.53,.26),meadow);
   vec3 vegetation=mix(mix(low,vec3(.52,.49,.39),fade),tint,inside);
   float water=max(1.-smoothstep(.0,1.3,info.x),smoothstep(.018,.075,vegetation.b-vegetation.g));
   float forest=smoothstep(.03,.17,vegetation.g-vegetation.r);
   float sun=clamp(info.y*.98+.095,0.,1.);
   float grainLight=(fine.g-.5)*.39+(fine.r-.5)*.18+(noise.g-.5)*.39+(small.b-.5)*.25;
   vec3 shade=vec3(.05,.088,.134)+vegetation*vec3(.24,.32,.37);
   vec3 lit=vegetation*vec3(1.05,1.,.79)+vec3(.19,.132,.068);
   vec3 soil=mix(shade,lit,pow(sun,1.34));
   float patches=smoothstep(.61,.91,crag)*(.12+.26*forest);
   soil=mix(soil,vec3(.34,.32,.262)*(.73+.59*sun),patches);
   soil*=1.+grainLight*(.55+forest*.66)+.22*(meadow-.5)+.19*(drift.b-.5);
   soil+=vec3(.082,.048,.009)*(smoothstep(.49,.84,noise.b))*(.46+.54*sun);
   vec3 sea=mix(vec3(.034,.192,.28),vec3(.151,.493,.564),.39+noise.b*.25+fine.b*.09);
   // Local ground texture, then cooler mid-distance hills and warm haze.
   vec3 moss=mix(vec3(.84,.9,.91),vec3(1.09,1.055,.925),noise.r);
   float lift=horizon*(1.-smoothstep(80.,450.,info.z));
   soil*=mix(vec3(1.),moss,lift);
   soil+=vec3(.039,.042,.016)*smoothstep(.26,.87,drift.r)*forest;
   #ifdef SLOPE
   float slope=length(vec2(dFdx(info.x),dFdy(info.x)))/max(.001,57.15*max(length(dFdx(uv)),length(dFdy(uv))));
   #else
   float slope=.3;
   #endif
   float rock=smoothstep(.72,1.25,slope+(noise.g-.5)*.35)*(1.-water);
   vec3 stone=mix(vec3(.40,.385,.35),vec3(.63,.6,.54),fine.r)*(.5+.62*sun);
   soil=mix(soil,stone,rock*.82);
   float snow=smoothstep(snowline-60.,snowline+160.,info.x+(drift.r-.5)*280.)*(1.-smoothstep(.8,1.3,slope))*(1.-water);
   // Far snow sinks into the haze instead of glaring over the sky.
   snow*=1.-.75*horizon*smoothstep(900.,3200.,info.z);
   soil=mix(soil,vec3(.86,.9,.96)*(.6+.46*sun),snow);
   vec3 col=mix(soil,sea,water);
   float distance=max(0.,info.z);
   float mist=1.-exp(-distance*mix(.000028,.00081,horizon));
   vec3 fog=mix(vec3(.30,.49,.611),vec3(.938,.886,.79),smoothstep(.33,1.,mist));
   col=mix(col,fog,mist);
   float alpha=1.-smoothstep(3920.,5250.,distance)*horizon;
   gl_FragColor=vec4(col,alpha);
  }`)
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 gl.useProgram(program)
 const loc=k=>gl.getUniformLocation(program,k)
 const u=Object.fromEntries(['centre','axes','projection','clipper','tile','horizon','snowline'].map(k=>[k,loc(k)]))
 // Seasonal snow line in the Catalan Pyrenees (metres), by month.
 gl.uniform1f(u.snowline,[1700,1700,1800,2000,2300,2650,3600,3600,3600,3200,1950,1750][new Date().getMonth()])
 function texture(id,name,repeat){
  const t=gl.createTexture();gl.activeTexture(gl.TEXTURE0+id);gl.bindTexture(gl.TEXTURE_2D,t)
  gl.uniform1i(loc(name),id)
  for(const param of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,param,repeat?gl.REPEAT:gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
 }
 texture(1,'grain',true)
 const noise=new Uint8Array(256*256*4)
 let seed=327
 for(let i=0;i<noise.length;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;noise[i]=seed>>>24}
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,256,256,0,gl.RGBA,gl.UNSIGNED_BYTE,noise)
 gl.generateMipmap(gl.TEXTURE_2D)
 texture(0,'topo',false)
 const n=241,idx=[],vertices=new Float32Array(n*n*4)
 for(let row=0;row<n-1;row++){
  if(row)idx.push(row*n)
  for(let col=0;col<n;col++)idx.push(row*n+col,(row+1)*n+col)
  if(row!==n-2)idx.push((row+2)*n-1)
 }
 const indexBuffer=gl.createBuffer(),terrainBuffer=gl.createBuffer()
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(idx),gl.STATIC_DRAW)
 gl.bindBuffer(gl.ARRAY_BUFFER,terrainBuffer)
 const att=gl.getAttribLocation(program,'geo');gl.enableVertexAttribArray(att);gl.vertexAttribPointer(att,4,gl.FLOAT,false,0,0)
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clearColor(0,0,0,0)
 let xc=0,yc=0,step=0,skin
 // Concentrate the same vertex budget on the bends near the camera.
 // Every subdivision still samples the original DEM (and its light field).
 // Keeping the transition rings on integer cells avoids seams when recentering.
 function ring(t){
  const u=Math.abs(t)
  return Math.sign(t)*(u<=40?u*.25:u<=72?10+(u-40)*.5:u<=96?26+u-72:50+(u-96)*3)
 }
 function mesh(x,y,s,drive){
  const mark=drive?-1:s,span=drive?4:18*s
  if(step===mark&&Math.abs(x-xc)<span&&Math.abs(y-yc)<span)return
  // Whole steps of the outer ring, so distant hills keep the same vertices as the view moves.
  xc=Math.round(x/3)*3;yc=Math.round(y/3)*3;step=mark
  const coord=Float32Array.from({length:n},(_,i)=>drive?ring(i-120):(i-120)*s)
  function sample(field,m,a,b){
   return (1-b)*((1-a)*field[m]+a*field[m+1])+b*((1-a)*field[m+1280]+a*field[m+1281])
  }
  let k=0
  // The fine relief, where loaded, near the route.
  if(field?.on()){
   for(let j=0;j<n;j++){
    const iy=yc+coord[j],v=Math.min(766.9999,Math.max(0,iy))
    for(let i=0;i<n;i++){
     const ix=xc+coord[i],u=Math.min(1278.9999,Math.max(0,ix))
     vertices[k++]=ix;vertices[k++]=iy
     vertices[k++]=field.height(u,v);vertices[k++]=field.light(u,v)
    }
   }
   gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.DYNAMIC_DRAW)
   return
  }
  for(let j=0;j<n;j++){
   const iy=yc+coord[j],v=Math.min(766.9999,Math.max(0,iy)),row=(v|0)*1280,b=v%1
   for(let i=0;i<n;i++){
    const ix=xc+coord[i],u=Math.min(1278.9999,Math.max(0,ix)),m=row+(u|0),a=u%1
    vertices[k++]=ix;vertices[k++]=iy
    vertices[k++]=sample(H,m,a,b);vertices[k++]=sample(light,m,a,b)
   }
  }
  gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.DYNAMIC_DRAW)
 }
 // Landmark models: lit solids in the same frame, depth-tested against the relief.
 const solid=gl.createProgram()
 for(const [type,text] of [[gl.VERTEX_SHADER,`
  precision highp float;
  attribute vec3 pos,normal,color;
  attribute float mat;
  uniform vec3 centre;
  uniform vec4 axes,projection,clipper;
  varying vec3 col,nrm,wp;
  varying float range,mt;
  void main(){
   vec2 v=(pos.xy-centre.xy)*57.15;
   vec2 p=vec2(dot(v,axes.xy),dot(v,vec2(-axes.y,axes.x)));
   float z=pos.z-centre.z;
   range=-p.y*axes.w-z*projection.w;
   float d=1.+range*projection.z;
   float depth=projection.z>0.?d-.20:range*.000023;
   gl_Position=vec4(p.x*clipper.x+clipper.z*d,(z*projection.y-p.y*axes.z)*clipper.y+clipper.w*d,depth,d);
   col=color;nrm=normal;mt=mat;wp=vec3(pos.xy*57.15,pos.z);
  }`],[gl.FRAGMENT_SHADER,`
  precision highp float;
  uniform float horizon;
  varying vec3 col,nrm,wp;
  varying float range,mt;
  float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  void main(){
   vec3 n=normalize(nrm);
   vec3 base=col;
   float detail=1.-smoothstep(140.,420.,range);
   vec2 along=normalize(vec2(-n.y,n.x)+vec2(1e-4,0.));
   if(mt>.5&&mt<1.5&&abs(n.z)<.6){
    // Rubble masonry: courses with staggered joints and a little colour per stone.
    float row=floor(wp.z/.58),u=dot(wp.xy,along)/(1.+.5*hash(vec2(row,3.)))+row*.37;
    float joint=max(1.-smoothstep(.0,.07,fract(wp.z/.58)),1.-smoothstep(.0,.05,fract(u)));
    base*=mix(1.,(.88+.17*hash(vec2(row,floor(u))))*(1.-.17*joint),detail);
   }else if(mt>1.5&&mt<2.5){
    // Arab tiles: channels down the slope, overlapping rows.
    vec2 down=normalize(n.xy+vec2(1e-4,0.)),across=vec2(-down.y,down.x);
    float c=dot(wp.xy,across)/.3,r=dot(wp.xy,down)/.42;
    float tile=.84+.16*sin(fract(c)*6.2832)-.14*(1.-smoothstep(.0,.12,fract(r)));
    base*=mix(1.,tile*(.92+.14*hash(vec2(floor(c),floor(r)))),detail);
   }else if(mt>3.5){
    base*=mix(1.,.86+.14*smoothstep(.1,.5,fract(wp.z/.18)),detail);
   }
   // Same northwest sun as the relief, sky light from above, warm bounce from the ground.
   float sun=max(0.,dot(n,normalize(vec3(-.656,-.547,.52))));
   float sky=.5+.5*n.z;
   vec3 c=base*(vec3(.64,.66,.70)*(.72+.28*sky)+vec3(1.,.93,.80)*sun*.52+vec3(.12,.10,.07)*(1.-sky)+.07);
   float distance=max(0.,range);
   float mist=1.-exp(-distance*mix(.000028,.00081,horizon));
   vec3 fog=mix(vec3(.30,.49,.611),vec3(.938,.886,.79),smoothstep(.33,1.,mist));
   gl_FragColor=vec4(mix(c,fog,mist),1.);
  }`]]){
  const sh=gl.createShader(type);gl.shaderSource(sh,text);gl.compileShader(sh)
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
  gl.attachShader(solid,sh);gl.deleteShader(sh)
 }
 gl.linkProgram(solid)
 if(!gl.getProgramParameter(solid,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(solid))
 const su=Object.fromEntries(['centre','axes','projection','clipper','horizon'].map(k=>[k,gl.getUniformLocation(solid,k)]))
 const sa=['pos','normal','color','mat'].map(k=>gl.getAttribLocation(solid,k))
 const solidBuffer=gl.createBuffer()
 let solidCount=0
 function models(data){
  gl.bindBuffer(gl.ARRAY_BUFFER,solidBuffer)
  gl.bufferData(gl.ARRAY_BUFFER,data&&data.length?data:new Float32Array(10),gl.STATIC_DRAW)
  solidCount=data?data.length/10:0
  gl.bindBuffer(gl.ARRAY_BUFFER,terrainBuffer)
 }
 canvas.addEventListener('webglcontextlost',onLoss,{once:true})
 return {reset(){step=0},models,draw(v,surface){
  const {w,h,cx,cy,origin:o,C,S,scale,tilt,vertical,inv,cos,pixel}=v
  gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,terrainBuffer);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,indexBuffer)
  gl.enableVertexAttribArray(att);gl.vertexAttribPointer(att,4,gl.FLOAT,false,0,0)
  if(skin!==surface){
   skin=surface
   if(skin){
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,skin.canvas)
    gl.uniform3f(u.tile,skin.ox,skin.oy,1/skin.extent)
   }else{
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([75,104,72,255]))
    gl.uniform3f(u.tile,-1,-1,1)
   }
   gl.generateMipmap(gl.TEXTURE_2D)
  }
  const ratio=Math.min(pixel,Math.sqrt(1650000/(w*h)))
  const W=Math.round(w*ratio),B=Math.round(h*ratio)
  if(canvas.width!==W||canvas.height!==B){canvas.width=W;canvas.height=B}
  gl.viewport(0,0,W,B)
  mesh(o[0],o[1],inv?1:Math.max(1,Math.ceil(Math.hypot(w,h/tilt)/scale/57.15/188)),!!inv)
  gl.uniform3f(u.centre,...o);gl.uniform4f(u.axes,C,-S,tilt,cos)
  gl.uniform4f(u.projection,0,vertical,inv,vertical*tilt/cos)
  gl.uniform4f(u.clipper,2*scale/w,2*scale/h,2*cx/w-1,1-2*cy/h)
  gl.uniform1f(u.horizon,inv?1:0)
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  gl.drawElements(gl.TRIANGLE_STRIP,idx.length,gl.UNSIGNED_SHORT,0)
  if(solidCount){
   gl.useProgram(solid)
   gl.uniform3f(su.centre,...o);gl.uniform4f(su.axes,C,-S,tilt,cos)
   gl.uniform4f(su.projection,0,vertical,inv,vertical*tilt/cos)
   gl.uniform4f(su.clipper,2*scale/w,2*scale/h,2*cx/w-1,1-2*cy/h)
   gl.uniform1f(su.horizon,inv?1:0)
   gl.disableVertexAttribArray(att)
   gl.bindBuffer(gl.ARRAY_BUFFER,solidBuffer)
   sa.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,i<3?3:1,gl.FLOAT,false,40,i*12)})
   gl.drawArrays(gl.TRIANGLES,0,solidCount)
   sa.forEach(a=>gl.disableVertexAttribArray(a))
   gl.bindBuffer(gl.ARRAY_BUFFER,terrainBuffer)
  }
 }}
}
