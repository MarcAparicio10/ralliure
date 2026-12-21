// One elevation grid, with positions in the same frame as the route and vehicle.
function landscape(canvas,H,light,onLoss,field){
 const gl=canvas.getContext('webgl',{alpha:true,antialias:!globalThis.perf?.saver,preserveDrawingBuffer:false,premultipliedAlpha:false,powerPreference:'low-power'})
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
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(idx),gl.STATIC_DRAW)
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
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
  xc=Math.round(x);yc=Math.round(y);step=mark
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
 canvas.addEventListener('webglcontextlost',onLoss,{once:true})
 return {reset(){step=0},draw(v,surface){
  const {w,h,cx,cy,origin:o,C,S,scale,tilt,vertical,inv,cos,pixel}=v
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
 }}
}
