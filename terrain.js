const FINE_DEM='https://s3.amazonaws.com/elevation-tiles-prod/terrarium/'
// Projected height field. Coordinates in local zoom-11 tile pixels, heights in metres.
function createTerrain(){
 const stride=1280,H=new Float32Array(stride*768),light=H.slice(),unit=57.15
 const ribbon=$('ribbon'),ink=ribbon.getContext('2d')
 let ground=$('ground');const road=$('road'),chart=$('chart'),ctx=road.getContext('2d')
 const small=()=>matchMedia('(max-width:760px) and (orientation:portrait),(max-width:560px)').matches
 let preference=true,failed=false,loaded=0,active=true,valid=false,points=[],profile=[],low,high,w,h,pixel,angle=0,C,S,scale,origX,origY,z=1,tilt=.66,dirty=false,frame,fix,coarse=false,refine,center,manual=false
 let zoneX=0,zoneY=0,zoneName='',generation=0
 function load(){
  abandonFrame()
  visual=0
  fingers.clear()
  let zone=r.zone||Object.keys(zones).find(key=>{
   const [u,v]=zones[key]
   return a.p.every(([lat,lon])=>{
    const i=(lon/360+.5)*2048-u,j=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*1024-v
    return i>.01&&i<4.99&&j>.01&&j<2.99
   })
  })
  // V31 · Outside the bundled areas, a 5×3 block of AWS Terrain tiles centred on the route.
  if(!zone){
   let i0=Infinity,i1=-Infinity,j0=Infinity,j1=-Infinity
   for(const [lat,lon] of a.p){
    const i=(lon/360+.5)*2048,j=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*1024
    i0=Math.min(i0,i);i1=Math.max(i1,i);j0=Math.min(j0,j);j1=Math.max(j1,j)
   }
   // The block that leaves the widest margin around the route.
   const pick=(lo,hi,n)=>{let best=null,score=-1;for(let k=Math.floor(hi)-n+1;k<=Math.floor(lo);k++){const m=Math.min(lo-k,k+n-hi);if(m>score){score=m;best=k}}return score>.02?best:null}
   const u=pick(i0,i1,5),v=pick(j0,j1,3)
   if(u!==null&&v!==null){zone='~'+u+','+v;zones[zone]=[u,v]}
  }
  if(zone&&zoneName===zone&&!failed){if(loaded===15)setup();return}
  zoneName=zone
  const token=++generation
  loaded=0;valid=failed=false;points=[];profile=[];fix=null;center=null
  texture=null;textureKey=null;textureTicket++
  $('relief').disabled=true;$('profile').hidden=true
  if(!zone){switchView(false);return}
  $('lens').hidden=true
  ;[zoneX,zoneY]=zones[zone]
  H.fill(0);light.fill(0)
  active=false
  if(preference){
   $('mapNotice').hidden=false;$('mapNotice').textContent='Carregant el relleu…'
   $('scene').hidden=false;$('compass').hidden=true;$('map').style.visibility='hidden'
   $('from').hidden=$('to').hidden=$('pilot').hidden=true
   ground.width=road.width=ribbon.width=1
   streets.remove()
  }else{switchView(false);$('mapNotice').hidden=true}
  const bad=()=>{if(token===generation&&!failed){failed=true;valid=false;switchView(false)}}
  const cn=document.createElement('canvas');cn.width=cn.height=256
  const g=cn.getContext('2d',{willReadFrequently:true})
  for(let x=zoneX;x<zoneX+5;x++)for(let y=zoneY;y<zoneY+3;y++){
   const img=new Image()
   img.onerror=bad
   img.onload=()=>{
    if(token!==generation||failed)return
    try{
     g.drawImage(img,0,0)
     tile(x,y,g.getImageData(0,0,256,256).data)
    }catch{bad()}
   }
   if(zone[0]==='~'){img.crossOrigin='anonymous';img.src=FINE_DEM+'11/'+x+'/'+y+'.png'}
   else img.src=x+'-'+y+'.png'
  }
 }
 const xy=([lat,lon])=>[(lon/360+.5)*524288-zoneX*256-.5,(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)*262144-zoneY*256-.5]
 function coarseHeight(x,y){
  if(x<0||y<0||x>=1279||y>=767)return 0
  let i=(x|0)+(y|0)*stride,u=x%1,v=y%1
  return ((1-u)*H[i]+u*H[i+1])*(1-v)+v*((1-u)*H[i+stride]+u*H[i+stride+1])
 }
 function coarseLight(x,y){
  if(x<0||y<0||x>=1279||y>=767)return 0
  let i=(x|0)+(y|0)*stride,u=x%1,v=y%1
  return ((1-u)*light[i]+u*light[i+1])*(1-v)+v*((1-u)*light[i+stride]+u*light[i+stride+1])
 }
 // V31 · Fine relief: 14 m elevation tiles (zoom 13) around the route, blended
 // into the 57 m field so the road, the mesh and the profile share one surface.
 let fine=null,fineToken=0,fineState='—'
 function fineAt(field,x,y,base){
  const fx=(x+zoneX*256+.5)*4-.5-fine.ox,fy=(y+zoneY*256+.5)*4-.5-fine.oy
  const W=fine.w
  if(fx<0||fy<0||fx>=W-1||fy>=fine.h-1)return base
  const i=(fx|0)+(fy|0)*W,u=fx%1,v=fy%1
  const val=((1-u)*field[i]+u*field[i+1])*(1-v)+v*((1-u)*field[i+W]+u*field[i+W+1])
  const edge=Math.min(fx,fy,W-1-fx,fine.h-1-fy)
  return base+(val-base)*Math.min(1,edge/48)
 }
 function height(x,y){
  const base=coarseHeight(x,y)
  return fine?fineAt(fine.F,x,y,base):base
 }
 function lightAt(x,y){
  const base=coarseLight(x,y)
  return fine?fineAt(fine.L,x,y,base):base
 }
 function point(ll){let [x,y]=xy(ll);return [x,y,height(x,y)]}
 function tile(x,y,b){
  for(let i=0;i<65536;i++)H[(x-zoneX)*256+i%256+stride*((y-zoneY)*256+(i>>8))]=Math.max(0,b[i*4]*256+b[i*4+1]+b[i*4+2]/256-32768)
  if(++loaded!==15)return
  // Northwest lighting, with soft occlusion on the leeward side of ridges.
  for(let i=stride;i<H.length-stride;i++){
   let x=(H[i-1]-H[i+1])/50,y=(H[i-stride]-H[i+stride])/50
   let sun=(.57-.72*x-.6*y)/Math.sqrt(1+x*x+y*y),shade=0
   for(let j=2;j<=14;j+=3)shade=Math.max(shade,(H[i-j*(stride+1)]-H[i])/j-24||0)
   light[i]=Math.max(0,sun)*Math.max(.3,1-shade/42)
  }
  initRenderer();setup()
 }
 let ride=[]
 function setup(){
  if(!a||loaded<15||failed)return
  abandonFrame()
  fine=null;fineToken++
  points=a.p.map(point)
  buildRide()
  buildRoad()
  valid=points.every(([x,y])=>x>=1&&y>=1&&x<1278&&y<766)
  $('relief').disabled=!valid
  $('relief').title=valid?'Relleu 3D':'Aquest GPX no té relleu local'
  profile=Array.from({length:301},(_,i)=>point(a.at(i*a.len/300))[2])
  low=Math.min(...profile);high=Math.max(...profile)
  $('axis').innerHTML=Array.from({length:5},(_,i)=>'<span>'+(i?km(a.len*i/4):0)+' km</span>').join('')
  for(const [id,name] of [['from',rev?r.end:r.start],['to',rev?r.start:r.end]]){
   $(id).lastElementChild.textContent=name
   $(id).firstElementChild.innerHTML=icon(id==='from'?'M5 20l7-16 7 16-7-3z':'M5 21V4q4-3 7 0t7 0v10q-4 3-7 0t-7 0')
  }
  // A location may arrive before its elevation tile. Re-sample at the
  // same XY position once all tiles are present, before centering the camera.
  if(fix)fix[2]=height(fix[0],fix[1])
  const available=valid&&(!fix||inside(fix))
  $('relief').disabled=!available
  if(valid){skin();warmArt();$('height').textContent='màx. '+Math.round(high)+' m'}
  switchView(preference&&available);fitScene()
  if(map.hasLayer(streets))streets.redraw()
  if(fix&&follow)center=fix
  if(valid)loadFine()
 }
 function buildRide(){
  ride=[]
  if(a.len<500000){
   for(let m=0;m<a.len;m+=6){
    const c=point(a.at(m))
    if(m>0&&m+6<a.len){
     const x=point(a.at(m-6)),y=point(a.at(m+6))
     for(let j=0;j<3;j++)c[j]=.5*c[j]+.25*(x[j]+y[j])
    }
    ride.push(c)
   }
   ride.push(points.at(-1))
  }
 }
 function loadFine(){
  const token=++fineToken
  if(!gpu||!valid||!points.length||r.ref==='GPX'&&a.len>60000){fineState=gpu?'no aplicable':'sense WebGL';return}
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
  for(const [x,y] of points){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}
  let pad=25,tx0,ty0,nx,ny
  for(;;){
   const g=(v,o)=>(v+o*256+.5)*4
   tx0=Math.floor(g(x0-pad,zoneX)/256);ty0=Math.floor(g(y0-pad,zoneY)/256)
   nx=Math.floor(g(x1+pad,zoneX)/256)-tx0+1;ny=Math.floor(g(y1+pad,zoneY)/256)-ty0+1
   if(nx*ny<=40||pad<=8)break
   pad-=6
  }
  if(nx*ny>40){fineState='zona massa gran';return}
  fineState='carregant '+nx*ny
  const W=nx*256,B=ny*256,F=new Float32Array(W*B).fill(NaN)
  const cn=document.createElement('canvas');cn.width=cn.height=256
  const g=cn.getContext('2d',{willReadFrequently:true})
  let left=nx*ny,loadedTiles=0
  const done=()=>{if(--left===0&&token===fineToken)finishFine(token,{ox:tx0*256,oy:ty0*256,w:W,h:B,F},loadedTiles/(nx*ny))}
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
   const img=new Image()
   img.crossOrigin='anonymous'
   img.onload=()=>{
    if(token!==fineToken)return
    try{
     g.drawImage(img,0,0)
     const b=g.getImageData(0,0,256,256).data
     for(let k=0;k<65536;k++)F[i*256+(k&255)+W*(j*256+(k>>8))]=Math.max(0,b[k*4]*256+b[k*4+1]+b[k*4+2]/256-32768)
     loadedTiles++
    }catch(e){fineState='bloquejat ('+(e?.name||'error')+')'}
    done()
   }
   img.onerror=()=>{fineState='error de xarxa';done()}
   img.src=FINE_DEM+'13/'+(tx0+i)+'/'+(ty0+j)+'.png'
  }
 }
 function finishFine(token,f,share){
  if(token!==fineToken)return
  if(share<.5){fineState+=' · '+Math.round(share*100)+'% rebut';return}
  const {F,w:W,h:B}=f
  // Missing tiles take the coarse field. Reject data that disagrees with it.
  const diffs=[]
  for(let y=0;y<B;y+=8)for(let x=0;x<W;x+=8){
   const i=x+y*W
   if(Number.isNaN(F[i]))continue
   const base=coarseHeight((f.ox+x+.5)/4-.5-zoneX*256,(f.oy+y+.5)/4-.5-zoneY*256)
   if(base>2)diffs.push(F[i]-base)
  }
  diffs.sort((p,q)=>p-q)
  if(diffs.length<50||Math.abs(diffs[diffs.length>>1])>35){fineState='descartat (no quadra)';return}
  for(let y=0;y<B;y++)for(let x=0;x<W;x++){
   const i=x+y*W
   if(Number.isNaN(F[i]))F[i]=coarseHeight((f.ox+x+.5)/4-.5-zoneX*256,(f.oy+y+.5)/4-.5-zoneY*256)
  }
  // Same northwest sun and leeward occlusion as the coarse field, at 4× the detail.
  const L=new Float32Array(W*B)
  for(let y=1;y<B-1;y++)for(let x=1;x<W-1;x++){
   const i=x+y*W
   const gx=(F[i-1]-F[i+1])/12.5,gy=(F[i-W]-F[i+W])/12.5
   const sun=(.57-.72*gx-.6*gy)/Math.sqrt(1+gx*gx+gy*gy)
   let shade=0
   for(let j=2;j<=14;j+=3){
    const k=j*4
    if(x-k<0||y-k<0)break
    shade=Math.max(shade,(F[i-k*(W+1)]-F[i])/j-24||0)
   }
   L[i]=Math.max(0,sun)*Math.max(.3,1-shade/42)
  }
  f.L=L;fine=f;fineState='detallat 14 m'
  points=a.p.map(point)
  buildRide();buildRoad()
  profile=Array.from({length:301},(_,i)=>point(a.at(i*a.len/300))[2])
  low=Math.min(...profile);high=Math.max(...profile)
  if(fix)fix[2]=height(fix[0],fix[1])
  if(center&&center!==fix)center=[center[0],center[1],height(center[0],center[1])]
  forestCells.clear();gpu?.reset();abandonFrame();request(true)
  if(map.hasLayer(streets))streets.redraw()
 }
 function inside([x,y]){return x>=0&&x<1279&&y>=0&&y<767}
 function abandonFrame(){
  queuedFrame=null;renderTicket++
 }
 function switchView(on){
  if(active!==on){abandonFrame();fingers.clear()}
  if(!on){$('lens').hidden=true;clearTimeout(refine);coarse=false}
  $('mapNotice').hidden=true
  if(!on&&!valid&&(failed||!zoneName||loaded===15)){
   $('mapNotice').textContent=failed?'Relleu no disponible · Vista 2D':'GPX fora del relleu local · Vista 2D'
   $('mapNotice').hidden=false
  }
  active=on
  $('scene').hidden=!on;$('compass').hidden=!on;$('map').style.visibility=on?'hidden':'visible'
  $('flat').setAttribute('aria-pressed',!on);$('relief').setAttribute('aria-pressed',on)
  $('profile').hidden=!valid||!on
  if(!on){
   map.invalidateSize()
   if(marker)orientVehicle(pos)
   if(follow&&marker)map.setView(marker.getLatLng(),Math.max(16,map.getZoom()),{animate:false})
   if(!map.hasLayer(streets))streets.addTo(map)
   flatProgress(pos)
  }
  else {streets.remove();request(true)}
 }
 function fitScene(){
  if(!valid)return
  const p=points[0],q=points.at(-1),aspect=road.clientHeight/Math.max(1,road.clientWidth)
  angle=-Math.min(1.13,.77*aspect)-Math.atan2(q[1]-p[1],q[0]-p[0])
  tilt=.71;z=1;manual=false;locked=true;zoomDrive=1;fixedTilt=refTilt();center=null;request(true)
 }
 let gpu,texture=null,textureKey,textureTicket=0
 let modelFor=null,modelFine=null,sightBoxes=[]
 let origin=[0,0,0],cx,cy,inv=0,cos=1,vertical=1,driving=false,visual=0,locked=true
 let fixedTilt=.305,zoomDrive=1,lastProfile=0
 let wide=false,horizon=.35
 try{wide=localStorage.getItem('ralliureCamera')==='alt'}catch{}
 const refTilt=()=>wide?.497:.305
 function updateLens(){
  const btn=$('lens')
  btn.hidden=!driving||!active||h<218
  const label=wide?'Vista propera':'Vista elevada'
  if(btn.title!==label){
   btn.title=label;btn.setAttribute('aria-label',label)
   btn.setAttribute('aria-pressed',String(wide))
  }
 }
 $('lens').onclick=()=>{
  wide=!wide;locked=true;zoomDrive=1;fixedTilt=refTilt()
  try{localStorage.setItem('ralliureCamera',wide?'alt':'prop')}catch{}
  abandonFrame();updateLens();request(true)
 }
 const still=matchMedia('(prefers-reduced-motion: reduce)')
 function initRenderer(){
  if(gpu!==undefined){gpu?.reset();return}
  function lost(){
   const fresh=document.createElement('canvas')
   ground.replaceWith(fresh);ground=fresh;fresh.id='ground';fresh.setAttribute('aria-hidden','true')
   gpu=null;$('scene').dataset.engine='raster';request(true)
  }
  try{gpu=landscape(ground,H,light,lost,{on:()=>!!fine||works.size>0,height:graded,light:lightAt})}catch{lost()}
  modelFor=null
  $('scene').dataset.engine=gpu?'mesh':'raster'
 }
 function skin(){
  if(!valid||textureKey===r.p)return
  const serial=++textureTicket;textureKey=r.p;texture=null
  if(r.ref==='GPX')return
  MapArt.surface(points,zoneX,zoneY).then(s=>{
   if(serial!==textureTicket)return
   forestCells.clear();abandonFrame()
   texture=s
   texture.data=s.canvas.getContext('2d').getImageData(0,0,2048,2048).data
   request(true)
  }).catch(()=>{})
 }
 function project([x,y,e]){
  const X=(x-origin[0])*unit,Y=(y-origin[1])*unit,Z=e-origin[2]
  const u=C*X-S*Y,v=S*X+C*Y
  const d=1-inv*(v*cos+Z*vertical*tilt/cos)
  const k=scale/Math.max(.09,d)
  return [cx+u*k,cy+(v*tilt-Z*vertical)*k,d]
 }
 // 1 when the camera sees the point, 0 when the relief stands in between.
 let eye=[0,0,0],viewpoint=0
 function seen(x,y,e){
  const dx=x-eye[0],dy=y-eye[1],D=Math.hypot(dx,dy)*unit
  if(D<75)return 1
  const n=Math.min(20,Math.ceil(D/45)),stop=1-Math.min(38,D*.2)/D,free=2.5+D*.004
  let over=0
  for(let i=1;i<=n;i++){
   const f=.1+(stop-.1)*i/n,t=graded(eye[0]+dx*f,eye[1]+dy*f)-(eye[2]+(e-eye[2])*f)
   if(t>over)over=t
  }
  return over<=free?1:Math.max(0,1-(over-free)/4)
 }
 function screen(p){
  const [x,y,d]=project(p)
  return d<.12?[-1000,-1000]:[x,y]
 }
 function camera(){
  w=road.clientWidth;h=road.clientHeight
  pixel=Math.min(perf.saver?1:devicePixelRatio,2,Math.sqrt(1300000/(w*h)))*perf.scale
  const W=Math.round(w*pixel),B=Math.round(h*pixel)
  if(road.width!==W||road.height!==B){road.width=ribbon.width=W;road.height=ribbon.height=B}
  for(const g of [ctx,ink]){g.setTransform(pixel,0,0,pixel,0,0);g.lineJoin=g.lineCap='round'}
  driving=!!(ride.length&&center&&follow&&(mode==='play'||mode==='paused'||mode==='gps'&&(lastFix?.ok||ready)))
  $('scene').classList.toggle('drive',driving)
  updateLens()
  const atCar=driving?roadPose(visual):null
  const corner=driving?Math.max(Math.abs(atCar.bend),Math.abs(roadPose(visual+22).bend)*.89):0
  if(driving&&locked){
   // Sampling by distance keeps the same camera pose on replay and while pausing.
   const heading=(b,f)=>{const a=roadAt(visual-b),p=roadAt(visual+f);return Math.atan2(p[0]-a[0],a[1]-p[1])}
   const b=heading(13,25),wrap=t=>Math.atan2(Math.sin(t-b),Math.cos(t-b))
   angle=still.matches?0:-(b+.23*wrap(heading(23,37))+.18*wrap(heading(5,20)))
  }
  C=Math.cos(angle);S=Math.sin(angle)
  const north=$('compass')
  const label=driving&&!locked&&angle===0?'Segueix el sentit de la marxa':'Orienta al nord'
  if(north.getAttribute('aria-label')!==label)north.setAttribute('aria-label',label)
  north.lastElementChild.style.transform='rotate('+angle+'rad)'
  cx=w/2;cy=h/2
  if(driving){
   const short=h<300
   const near=roadPose(visual-9),far=roadPose(visual+39)
   const grade=(far.p[2]-near.p[2])/Math.max(1,far.m-near.m)
   const curve=sat((corner-.185)*1.15)
   const lift=wide?.051:.105
   tilt=locked?still.matches?.532:Math.max(.224,Math.min(.64,refTilt()+lift*curve-.62*grade)):fixedTilt
   const focal=short?1.153:wide?1.105:1.04
   scale=Math.min(11.25,Math.max(3,Math.min(w,h)/(wide?63:44)))*zoomDrive
   origin=matched(center,visual)
   // Never look through the hillside: where the ground rises behind the vehicle, the camera
   // climbs just enough to see over it.
   const D=h*focal/scale
   const clear=t=>{
    const back=D*Math.sqrt(1-t*t),up=D*t
    for(let i=2;i<=11;i++){const f=i/10;if(graded(origin[0]+S*back*f/unit,origin[1]+C*back*f/unit)+3*f>origin[2]+up*f)return false}
    return true
   }
   if(!clear(tilt)){
    let a=tilt,b=.9
    for(let i=0;i<7;i++){const m=(a+b)/2;if(clear(m))b=m;else a=m}
    tilt=b
   }
   cos=Math.sqrt(1-tilt*tilt);vertical=cos
   if(!sky)sky=makeSky()
   cy=h*(short?.733:wide?.675:.722)
   horizon=cy/h-focal*tilt/cos
   sky.style.height=Math.max(9,100*horizon+7)+'%'
   sky.style.transform='translateX('+Math.round(Math.sin(angle)*11)+'%)'
   inv=scale/(h*focal)
   const ve=1/(inv*(cos+tilt*tilt/cos))
   eye=[origin[0]+S*ve/unit,origin[1]+C*ve/unit,origin[2]+ve*tilt/vertical]
   viewpoint=visual+zoomDrive*1e4+(fine?1e6:0)
   return
  }
  inv=0;cos=Math.sqrt(1-tilt*tilt);vertical=1.68*cos
  let top=Infinity,bottom=-Infinity,left=Infinity,right=-Infinity
  for(const [x,y,e] of points){
   const u=(C*x-S*y)*unit,v=(S*x+C*y)*unit*tilt-e*vertical
   top=Math.min(top,v);bottom=Math.max(bottom,v);left=Math.min(left,u);right=Math.max(right,u)
  }
  const narrow=small()||w<550,upper=h<350?83:narrow?105:117,lower=$('profile').offsetHeight+(h<350?26:narrow?42:56)
  const availableWidth=Math.max(90,w-(narrow?110:192)),tall=Math.max(68,h-upper-lower)
  const base=Math.min(availableWidth/Math.max(1,right-left),tall/Math.max(1,bottom-top))
  z=Math.min(z,Math.max(1,1/base));scale=Math.min(1.2,base*z)
  const x=(left+right)*.5/unit,y=((top+bottom)*.5+(low+high)*.5*vertical)/tilt/unit
  origin=[C*x+S*y,-S*x+C*y,(low+high)*.5];cx-=12;cy+=(upper-lower)*.5
  if(center){origin=center;cy=h*.54;if(!manual)scale=Math.max(scale,Math.min(w,h)/940)}
 }
 function terrain(){
  const view={w,h,cx,cy,origin,C,S,scale,tilt,vertical,inv,cos,pixel}
  if(gpu){syncModels(routeSights());gpu.draw(view,texture);return}
  const moving=driving&&(mode==='play'||mode==='gps')
  const ratio=Math.min(pixel,Math.sqrt((moving?152000:coarse?130000:780000)/(w*h)))
  const W=Math.round(w*ratio),B=Math.round(h*ratio)
  if(moving&&backgroundFrame(view,W,B))return
  queuedFrame=null;renderTicket++
  showGround(terrainPixels(view,W,B,H,light,texture))
 }
 // Coalesce software elevation work off the UI thread. The moving vehicle,
 // road, GPS and audio never wait for an old background.
 let painter,busy=false,queuedFrame,renderTicket=0,localSkin,localZone
 function showGround(image){
  if(ground.width!==image.width||ground.height!==image.height){ground.width=image.width;ground.height=image.height}
  ground.getContext('2d').putImageData(image,0,0)
 }
 function backgroundFrame(view,W,B){
  if(painter===null||typeof Worker==='undefined')return false
  function disable(){
   painter?.terminate();painter=null;busy=false;queuedFrame=null;request(true)
  }
  try{
   if(!painter){
    painter=new Worker('raster.js?v=26')
    painter.onerror=disable
    painter.onmessage=({data})=>{
     busy=false
     if(!active||!valid||!driving||gpu){queuedFrame=null;return}
     if(data.ticket===renderTicket&&data.generation===generation)showGround(data.image)
     if(queuedFrame){
      const latest=queuedFrame;queuedFrame=null
      backgroundFrame(...latest)
     }
    }
   }
   if(busy){queuedFrame=[view,W,B];return true}
   const msg={view,W,B,ticket:renderTicket,generation}
   if(localZone!==generation){msg.elevation=H;msg.light=light;localZone=generation}
   if(localSkin!==texture){localSkin=texture;msg.art=texture&&{data:texture.data,ox:texture.ox,oy:texture.oy,extent:texture.extent}}
   painter.postMessage(msg);busy=true;return true
  }catch{disable();return false}
 }
 function shade(g,c){
  if(!valid)return
  const step=Math.pow(2,12-c.z),ox=(c.x*step-zoneX)*256-.5,oy=(c.y*step-zoneY)*256-.5
  if(ox>1278||oy>766||ox+256*step<0||oy+256*step<0)return
  const mask=document.createElement('canvas'),n=384
  mask.width=mask.height=n
  const gr=mask.getContext('2d'),image=gr.createImageData(n,n),buf=image.data
  const d=256*step/n,interval=c.z<13?100:c.z<15?50:20
  for(let j=0,k=0;j<n;j++)for(let i=0;i<n;i++,k+=4){
   const x=ox+i*d,y=oy+j*d
   if(x<1||y<1||x>=1278||y>=766)continue
   const t=height(x,y)
   if(t<1)continue
   const b=lightAt(x,y)
   const k1=Math.abs(t-interval*Math.round(t/interval))
   const line=k1<Math.min(interval*.1,Math.max(.24,8*d))
   const val=line?180:b>.62?115:4
   buf[k]=val;buf[k+1]=val+12;buf[k+2]=val+18
   buf[k+3]=line?36:b>.62?80*(b-.62):137*(.62-b)
  }
  gr.putImageData(image,0,0);g.drawImage(mask,0,0,512,512)
 }
 function dot(x,y,c,size){
  ctx.beginPath();ctx.arc(x,y,size,0,7);ctx.fillStyle=c;ctx.fill();ctx.strokeStyle='#111619';ctx.lineWidth=2;ctx.stroke()
 }
 // A small local atlas of sunlit Mediterranean pines, firs, oak and scrub.
 // Generate the silhouettes once. Foliage instances are anchored to the map.
 const crowns=[],forestCells=new Map(),routeCells=new Set(),dropCells=new Set()
 const keyFor=(x,y)=>(x+1024)*65536+y
 function randomizer(seed){
  return ()=>{seed=Math.imul(seed,1664525)+1013904223|0;return (seed>>>0)/4294967296}
 }
 function crown(i){
  if(crowns[i])return crowns[i]
  const c=document.createElement('canvas');c.width=160;c.height=192
  const g=c.getContext('2d'),rnd=randomizer(47119+i*1943)
  const fir=i<4,oak=i>=8,shrub=i>=12
  const colors=[
   ['#112e2b','#163e34','#205040','#346247','#497951','#779854','#acbe73'],
   ['#172f2d','#213e2f','#354e30','#536936','#728740','#98a754','#d2c571'],
   ['#152e2d','#203f35','#285443','#446a44','#6e8d4a','#94a24a','#ceb963'],
   ['#132932','#183836','#264b41','#39614d','#5f7c4c','#829859','#a0b276']
  ][i%4]
  g.lineCap='round'
  const stroke=(x,y,X,Y,r,col)=>{g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.lineWidth=r;g.strokeStyle=col;g.stroke()}
  const tilt=(rnd()-.5)*12
  // Trunk only up to where the leaves hide it; shrubs have none in sight.
  const crownAt=shrub?150:fir?70:oak?95:70,lean=t=>80+tilt*(176-t)/118
  if(!shrub){
   for(let t=176;t>crownAt;t-=6)stroke(lean(t),t,lean(t-6),t-6,fir?4.5+(t-60)*.035:5+(t-60)*.04,'#312a20')
   stroke(lean(174)-1.6,174,lean(crownAt)-1.2,crownAt,1.6,'#8a6f55')
   if(!fir&&!oak)for(let k=0;k<5;k++){
    const x=80+(k-2)*15+rnd()*6
    stroke(lean(126),126+k%2*6,(lean(126)+x)/2,104,3.4,'#33291f');stroke((lean(126)+x)/2,104,x,78,2.3,'#33291f')
   }
  }
  const clusters=[]
  for(let j=0;j<(fir?84:60);j++){
   const h=rnd(),t=j*2.3999,span=fir?(7+46*h):54*Math.sqrt(1-(2*h-1)**2)
   let x=80+tilt*(1-h)+Math.cos(t)*span*(.54+.46*rnd()),y=fir?23+127*h:28+h*(oak?111:65)
   if(shrub)y=94+h*70
   const r=fir?5+h*7.5:9+rnd()*15
   clusters.push({x,y,r,d:Math.sin(t)})
  }
  clusters.sort((a,b)=>a.d-b.d)
  for(const {x,y,r,d} of clusters){
   const tone=(80-x)*.022+(82-y)*.014+d*.62
   for(let j=0;j<93;j++){
    const a=6.28*rnd(),k=Math.sqrt(rnd()),u=k*Math.cos(a),v=k*Math.sin(a)
    const b=r*(.046+.158*rnd())*(j<15?2.35:1)
    g.fillStyle=colors[Math.max(0,Math.min(6,Math.floor(tone+1.6-u-v*1.31+1.86*rnd()-(j<14?1:0))))]
    g.beginPath();g.ellipse(x+r*u,y+r*(v*.86+(fir?.7*Math.abs(u):0)),b,b*(fir?.41:.72),fir?u*.68:-.38,0,6.29);g.fill()
   }
  }
  return crowns[i]=c
 }
 // The same tree behind more and more air: colour fades with distance, never opacity.
 const hazed=new Map()
 function treeAt(i,level){
  if(!level)return crown(i)
  const key=i*4+level
  if(hazed.has(key))return hazed.get(key)
  const c=document.createElement('canvas');c.width=96;c.height=115
  const g=c.getContext('2d');g.drawImage(crown(i),0,0,96,115)
  g.globalCompositeOperation='source-atop';g.fillStyle=['','#9fbcc02e','#adc6c950','#bccfcd78'][level];g.fillRect(0,0,96,115)
  hazed.set(key,c);return c
 }

 function makeSky(){
  const cn=document.createElement('canvas')
  cn.id='sky';cn.width=1152;cn.height=272;cn.setAttribute('aria-hidden','true')
  ground.before(cn)
  const g=cn.getContext('2d'),r=randomizer(521)
  const gradient=g.createLinearGradient(0,0,0,272)
  for(const [x,c] of [[0,'#2679bf'],[.46,'#7dbae0'],[.82,'#cbdfea'],[1,'#ffe1b8']])gradient.addColorStop(x,c)
  g.fillStyle=gradient;g.fillRect(0,0,1152,272)
  const cloud=g.createImageData(1152,272),buf=cloud.data
  const noise=Float32Array.from({length:65536},r)
  function sample(x,y){
   const k=(x|0)+256*(y|0),u=x%1,v=y%1
   return ((1-u)*noise[k]+u*noise[k+1])*(1-v)+v*((1-u)*noise[k+256]+u*noise[k+257])
  }
  for(let y=0;y<272;y++)for(let x=0;x<1152;x++){
   const i=(x+y*1152)*4,u=x/170,v=y/54
   const v1=sample(u,v)+.47*sample(2*u,2*v)+.26*sample(4*u,4*v)+.15*sample(8*u,8*v)+.075*sample(16*u,16*v)
   buf[i]=255;buf[i+1]=250;buf[i+2]=240;buf[i+3]=(v1-1.015)*310
  }
  const layer=document.createElement('canvas');layer.width=1152;layer.height=272
  layer.getContext('2d').putImageData(cloud,0,0);g.drawImage(layer,0,0)
  const sun=g.createRadialGradient(304,181,0,304,181,254)
  sun.addColorStop(0,'#fff5bfdf');sun.addColorStop(1,'#ffe2a000')
  g.fillStyle=sun;g.fillRect(0,0,1152,272)
  // Distant haze behind the actual terrain. Draw only once in the sky atlas.
  const veil=g.createLinearGradient(0,127,0,272)
  veil.addColorStop(0,'#ffecdb00');veil.addColorStop(.79,'#ffefd299');veil.addColorStop(1,'#efe2c9')
  g.fillStyle=veil;g.fillRect(0,107,1152,165)
  for(const [x,y,radius,fill] of [[307,165,102,'#ffffe077'],[307,165,21,'#fffadaec']]){
   const bloom=g.createRadialGradient(x,y,0,x,y,radius)
   bloom.addColorStop(0,fill);bloom.addColorStop(1,'#fff5d400')
   g.fillStyle=bloom;g.fillRect(0,0,1152,272)
  }
  return cn
 }
 let sky,readyArt=0
 function warmArt(){
  if(readyArt)return
  const queue=window.requestIdleCallback||((fn)=>setTimeout(fn,45))
  const build=()=>{
   if(readyArt===1)sky??=makeSky()
   else if(readyArt===18)rockTile()
   else if(readyArt===19)roadMaterial()
   else crown(readyArt-2)
   if(++readyArt<20)queue(build)
  }
  readyArt=1;queue(build)
 }
 let contact,aggregate,leafShadow
 const banks=[]
 function shadeTree(){
  if(contact)return contact
  const c=document.createElement('canvas');c.width=128;c.height=64
  const g=c.getContext('2d');g.scale(2,1)
  const t=g.createRadialGradient(32,32,1,32,32,32)
  t.addColorStop(0,'#030e18af');t.addColorStop(.52,'#06101c74');t.addColorStop(1,'#11192a00')
  g.fillStyle=t;g.fillRect(0,0,64,64)
  return contact=c
 }
 function roadside(k){
  if(banks[k])return banks[k]
  const c=document.createElement('canvas');c.width=176;c.height=105
  const g=c.getContext('2d'),noise=randomizer(k*391+314)
  g.drawImage(shadeTree(),0,58,176,47)
  if(k<4){
   // Weathered granite with planes facing the same sun as the taller trees.
   for(let j=0;j<7;j++){
    const x=34+noise()*100,y=66+noise()*17,w=7+noise()*24,h=9+noise()*(k>1?45:24)
    const p=[[x-w,y-h*.09],[x-w*.69,y-h*.89],[x+w*.06,y-h],[x+w*.78,y-h*.72],[x+w,y],[x+w*.14,y+3]]
    for(let i=0;i<6;i++){
     g.beginPath();g.moveTo(x-w*.06,y-h*.61);g.lineTo(...p[i]);g.lineTo(...p[(i+1)%6]);g.closePath()
     g.fillStyle=['#7b7662','#b5a68c','#9e9179','#554f43','#494740','#665e4f'][i];g.fill()
    }
   }
  }
  for(let j=0;j<225;j++){
   const x=12+noise()*150,t=1-Math.abs(87-x)/89,y=75+noise()*14
   const high=(j<96?1:.6)*t*(k<4?23:48)*noise()
   g.strokeStyle=['#313b25','#646b2e','#828638','#a3a348','#baa452','#c9b267','#80782f'][noise()*7|0]
   g.lineWidth=.55+noise()*1.5;g.beginPath();g.moveTo(x,y)
   g.quadraticCurveTo(x,y-high*.67,x+(noise()-.5)*high,y-high);g.stroke()
  }
  return banks[k]=c
 }
 function verges(){
  const data=texture?.data
  if(!data)return
  const terrain=[],trail=isTrail(),start=Math.max(0,Math.floor((visual-145)/3))
  const stop=Math.min(spine.length,Math.floor((visual+234)/3))
  for(let i=start;i<stop;i++){
   const {p,nx,ny}=spine[i],raw=Math.imul(i+125,10619863)
   for(let side of [-1,1]){
    let v=Math.imul((raw^Math.imul(i+side,2246822519))>>>0,1597334677)>>>0
    const f=(v&1023)/1024
    const dist=roadHalf()+(trail?.8:1.36)+2.4*f
    const q=[p[0]+nx*side*dist,p[1]+ny*side*dist,p[2]]
    const x=(q[0]-texture.ox)*2048/texture.extent,y=(q[1]-texture.oy)*2048/texture.extent
    const off=((x|0)+(y|0)*2048)*4
    if(v%5===1||data[off+2]>data[off+1]||data[off]>data[off+1]+7)continue
    const [u,h0,d]=project(q),k=scale/d
    if(d<.38||u< -84||u>w+84||h0<0||h0>h+110||k<1.17)continue
    const type=(v>>>12)&7
    const slope=height(q[0],q[1])-p[2]
    const b=slope>.36&&type<4?type:4+type%4
    if(!backed(q[0],q[1],height(q[0],q[1]),h0,k*.4))continue
    if((v>>>20)%4!==0)terrain.push([d,u,h0,k*(2.5+f*3.1),b,false])
    if(((v>>>17)&7)<1){
     const n=side*(dist+1.6+f*5.8),z=[p[0]+nx*n,p[1]+ny*n,p[2]]
     z[2]=Math.min(p[2]+2.7,Math.max(p[2]-1.7,height(z[0],z[1])))
     const [a,b,r]=project(z)
     if(r>.32)terrain.push([r,a,b,k*(1.6+f*2.2),12+((v>>>24)&3),true])
    }
   }
  }
  terrain.sort((a,b)=>b[0]-a[0])
  for(const [d,x,y,size,index,bush] of terrain){
   if(bush)ink.drawImage(crown(index),x-size*.47,y-size*.96,size*.94,size*1.07)
   else ink.drawImage(roadside(index),x-size*.48,y-size*.465,size,size*.59)
  }
 }
 function roadMaterial(){
  if(aggregate)return
  const c=document.createElement('canvas');c.width=256;c.height=1024
  const g=c.getContext('2d'),b=g.createImageData(256,1024),r=randomizer(918)
  for(let i=0;i<b.data.length;i+=4){
   const col=(i>>2)&255,d=Math.abs(col-127.5)
   const spot=r(),v=spot<.501?0:255
   b.data[i]=b.data[i+1]=b.data[i+2]=v
   b.data[i+3]=r()*((d>112?54:24)+(spot<.03?34:0))
  }
  g.putImageData(b,0,0)
  for(let i=0;i<840;i++){
   const x=r()*256,y=r()*1024
   g.fillStyle=r()<.5?'#13181916':'#ddcebc15'
   g.fillRect(x,y,.4+r()*2,1+r()*12)
  }
  for(let i=0;i<24;i++){
   let x=9+r()*232,y=r()*1024
   g.beginPath();g.moveTo(x,y)
   for(let j=0;j<8;j++){x+=r()*9-4.1;y+=r()*11;g.lineTo(x,y)}
   g.lineWidth=.65+r()*.9;g.strokeStyle='#08142538';g.stroke()
  }
  aggregate=c
  const s=document.createElement('canvas');s.width=256;s.height=172
  const shadow=s.getContext('2d')
  shadow.filter='blur(3px)';shadow.globalAlpha=.81
  for(let j=0;j<28;j++){
   const a=j*2.39,m=Math.sqrt(r()),x=125+85*m*Math.cos(a),y=81+50*m*Math.sin(a)
   shadow.fillStyle='#0614264e';shadow.beginPath();shadow.arc(x,y,6+r()*25,0,6.29);shadow.fill()
  }
  leafShadow=s
 }

 let clearings=[]
 function grove(a,b){
  const key=keyFor(a,b)
  if(forestCells.has(key))return forestCells.get(key)
  const {data,ox,oy,extent}=texture,r=randomizer(Math.imul(a,4787191)^Math.imul(b,963481))
  const list=[]
  for(let j=0;j<7;j++)for(let i=0;i<7;i++){
   const x=a+(i+r())/7,y=b+(j+r())/7,u=(x-ox)*2048/extent,v=(y-oy)*2048/extent
   if(u<0||u>=2047||v<0||v>=2047)continue
   const m=((u|0)+(v|0)*2048)*4,green=data[m+1]-data[m],grass=green<36
   const meadow=green>=10&&data[m+1]-data[m+2]>16
   if(data[m+2]>data[m+1]+6||green<0&&!meadow&&data[m+1]-data[m+2]<38||grass&&r()>(meadow?(green>=16?.49:.168):.025))continue
   if(routeCells.has(keyFor(Math.floor(x*6),Math.floor(y*6)))||dropCells.has(keyFor(Math.floor(x*6),Math.floor(y*6))))continue
   if(clearings.some(c=>Math.abs(c[0]-x)<.55&&Math.abs(c[1]-y)<.55&&Math.hypot(c[0]-x,c[1]-y)*unit<c[2]))continue
   let e=height(x,y)
   if(e<2||e>2270)continue
   // An open wood: about half of the possible spots, and fewer still beside the road.
   const [gap,level]=besideRoad(x,y),keep=r()
   if(keep>(gap<45?.34:gap<110?.46:.56))continue
   const shrub=(grass&&r()<.49)||e>1980||r()<.104||gap<roadHalf()+13
   const type=shrub?3:e>1150||r()<.14?0:r()>.43?1:2
   const size=shrub?3+r()*4:type===2?8+r()*6:10+r()*8
   // Clear of the asphalt and its verge, crown included, and standing at the level of the road.
   if(gap<roadHalf()+3.5+size*.48)continue
   if(gap<60)e=graded(x,y)
   list.push([x,y,e,size,type*4+(r()*4|0),r()])
  }
  if(forestCells.size>1550)forestCells.delete(forestCells.keys().next().value)
  forestCells.set(key,list);return list
 }
 // Distance to the nearest point of the route (metres, up to about 110) and its height.
 const roadGrid=new Map()
 function besideRoad(x,y){
  const X=Math.floor(x),Y=Math.floor(y)
  let best=4,z=0
  for(let j=Y-1;j<=Y+1;j++)for(let i=X-1;i<=X+1;i++)for(const p of roadGrid.get(keyFor(i,j))||[]){
   const d=(p[0]-x)**2+(p[1]-y)**2
   if(d<best){best=d;z=p[2]}
  }
  return [Math.sqrt(best)*unit,z]
 }
 function scenery(){
  if(!texture?.data||!inv){for(const j of sightJobs)j.draw();return}
  const close=1/(inv*cos),spread=Math.min(660,Math.max(295,close*5.36))
  const X=Math.floor(origin[0]),Y=Math.floor(origin[1]),radius=Math.ceil(spread/unit)+1
  const trees=[]
  for(let j=Y-radius;j<=Y+radius;j++)for(let i=X-radius;i<=X+radius;i++){
   const dx=i+.5-origin[0],dy=j+.5-origin[1],fwd=(-S*dx-C*dy)*unit
   if(fwd<-close*.7-44||fwd>spread+42||Math.abs(C*dx-S*dy)*unit>(w*.56/scale)*(1+fwd/close)+85)continue
   for(const p of grove(i,j)){
    const depth=-(S*(p[0]-origin[0])+C*(p[1]-origin[1]))*unit
    if(depth>spread||depth<-close*.7)continue
    const [u,v,d]=project(p)
    if(d<.31||u< -114||u>w+114||v<12||v>h+195)continue
    const size=Math.min(235,p[3]*scale/d)
    if(size<3||u<-size*.58||u>w+size*.58||v>h+size)continue
    let opacity=sat((spread*(.6+.4*p[5])-depth)/(spread*.06))
    if(opacity<=.04)continue
    if(depth>70){
     // Lines of sight change slowly: each tree looks again every few metres.
     if(!(Math.abs(p[7]-viewpoint)<5+p[5]*4)){p[6]=seen(p[0],p[1],p[2]+p[3]*.75);p[7]=viewpoint}
     opacity*=p[6]
    }
    if(opacity>.04)trees.push([u,v,size,opacity,p[4],depth,p])
   }
  }
  trees.sort((a,b)=>b[5]-a[5])
  ink.save()
  const cut=Math.max(0,trees.length-Math.min(perf.trees,gpu||mode==='paused'?1580:1040))
  let job=0
  frontTrees=[]
  const wide=32,cols=roadColumns(wide),taken=new Map()
  // Does the tree stand between the camera and a farther stretch of road (or a tree that does)?
  function ahead(x,y,s,dep){
   const from=Math.floor((x-s*.36)/wide),to=Math.floor((x+s*.36)/wide),top=y-s*.93
   let hit=0
   for(let c=from;c<=to;c++){
    const t=taken.get(c);if(t&&top<t[1]&&y>t[0])hit=Math.max(hit,t[2])
    for(const q of cols.get(c)||[])if(q[2]>top&&q[2]<y+2&&(q[3]||q[1]>dep+7)){if(q[3])return -1;hit=Math.max(hit,q[4]+1)}
   }
   if(hit)for(let c=from;c<=to;c++){const t=taken.get(c);if(t){t[0]=Math.min(t[0],top);t[1]=Math.max(t[1],y);t[2]=Math.max(t[2],hit)}else taken.set(c,[top,y,hit])}
   return hit
  }
  for(let j=cut;j<trees.length;j++){
   const [x,y,s,full,k,dep,own]=trees[j],level=Math.min(3,Math.floor(4*sat((dep-90)/spread)))
   while(job<sightJobs.length&&sightJobs[job].depth>dep){ink.globalAlpha=1;sightJobs[job++].draw()}
   if(sightBoxes.length&&sightBoxes.some(b=>dep>b.depth-b.clear&&x>b.x0-s*.3&&x<b.x1+s*.3&&y-s*.5>b.y0&&y-s*.9<b.y1))continue
   // Trees that would hide the next bends are left out; others stand in front of farther legs.
   const over=ahead(x,y,s,dep)
   // …fading gently while moving.
   const aim=over<0?0:1,was=own[8]??aim
   own[8]=mode==='paused'?aim:was+Math.max(-.09,Math.min(.09,aim-was))
   if(own[8]<.03)continue
   const o=full*own[8]
   ink.globalAlpha=o
   if(s>18&&backed(own[0],own[1],own[2],y,s*.13)){
    ink.drawImage(shadeTree(),x-.49*s,y-.148*s,1.415*s,.37*s)
   }
   if(over>0){frontTrees.push([x,y,s,o,k,level,over-1]);continue}
   ink.drawImage(treeAt(k,level),x-s*.46,y-s*.96,s*.92,s*1.07)
  }
  ink.globalAlpha=1
  while(job<sightJobs.length)sightJobs[job++].draw()
  ink.restore()
 }
 let frontTrees=[]
 // Is there ground behind this spot on the screen? A shadow cannot fall on the sky.
 function backed(x,y,e,v,rise){
  const far=14/unit,qx=x-S*far,qy=y-C*far,q=project([qx,qy,Math.min(e+9,height(qx,qy))])
  return v-q[1]>rise
 }
 function treesInFront(leg){
  if(!frontTrees.length)return
  ink.save()
  for(const [x,y,s,o,k,level,after] of frontTrees){
   if(after!==leg)continue
   ink.globalAlpha=o;ink.drawImage(treeAt(k,level),x-s*.46,y-s*.96,s*.92,s*1.07)}
  ink.restore()
 }
 // Draw nearby building footprints back to front, at estimated roof heights.
 function houses(){
  if(!texture?.blocks?.size||!inv)return
  const bx=Math.floor(origin[0]/4),by=Math.floor(origin[1]/4),near=[]
  for(let i=bx-3;i<=bx+3;i++)for(let j=by-3;j<=by+3;j++){
   const group=texture.blocks.get(i+':'+j)
   if(!group)continue
   for(const b of group){
    const e=height(b.x,b.y),[x,y,d]=project([b.x,b.y,e])
    if(d<.26||d>5||x< -80||x>w+80||y<44||y>h+90)continue
    const depth=-(S*(b.x-origin[0])+C*(b.y-origin[1]))*unit
    if(depth<565)near.push({b,e,depth})
   }
  }
  near.sort((a,b)=>b.depth-a.depth)
  ink.save()
  function face(pts,color){
   ink.beginPath()
   for(const p of pts)ink.lineTo(p[0],p[1])
   ink.closePath();ink.fillStyle=color;ink.fill()
  }
  for(let k=Math.max(0,near.length-145);k<near.length;k++){
   const {b,e,depth}=near[k]
   const base=b.ring.map(([x,y])=>project([x,y,e-1]))
   const roof=b.ring.map(([x,y])=>project([x,y,e+b.high]))
   if(base.some(p=>p[2]<.18)||roof.some(p=>p[2]<.18))continue
   ink.globalAlpha=Math.max(.04,Math.min(1,(565-depth)/270))
   face(base.map(([x,y])=>[x+5,y+3]),'#061b2366')
   for(let i=1;i<base.length;i++){
    const u=base[i-1],v=base[i]
    if(v[0]>u[0])continue
    face([u,v,roof[i],roof[i-1]],v[1]<u[1]?'#b6ab94':'#747578')
   }
   face(roof,b.flat?'#dad4bb':'#c97653')
   ink.strokeStyle='#ffe8bdab';ink.lineWidth=.8;ink.stroke()
  }
  ink.restore()
 }
 // A continuous road surface in world space. Only the displayed ribbon is
 // smoothed; GPS, pace notes and timing keep the original centreline.
 const sat=x=>Math.max(0,Math.min(1,x))
 let spine=[]
 // The ground is shaped to the road, as real earthworks are: level with it at the edge, a short
 // cutting on the high side and a longer embankment on the low one. Quarter-cell nodes (14 m),
 // the same ones as the mesh, so that the road always rests on what is drawn.
 const works=new Map(),TAIL=45
 let tails=[[],[]]
 function shapeGround(){
  works.clear()
  const n=spine.length
  tails=n<30?[[],[]]:[0,1].map(k=>{
   const q=spine[k?n-1:0],b=spine[k?n-5:4],way=k?1:-1,grade=Math.max(-.12,Math.min(.12,(q.p[2]-b.p[2])/12))
   return Array.from({length:TAIL/3},(_,i)=>{
    const c=3*(i+1),x=q.p[0]+q.ny*unit*way*c/unit,y=q.p[1]-q.nx*unit*way*c/unit
    return [[x,y,q.p[2]+grade*c],c]
   })
  })
  // Past the ends the ground goes back to its own shape as the road fades.
  for(const {p,k:hold=1} of [...spine.map(q=>({p:q.p})),...tails.flat().map(t=>({p:t[0],k:1-sat((t[1]-9)/(TAIL-9))}))]){
   const X=Math.round(p[0]*4),Y=Math.round(p[1]*4)
   for(let j=Y-4;j<=Y+4;j++)for(let i=X-4;i<=X+4;i++){
    const d=Math.hypot(i/4-p[0],j/4-p[1])*unit,k=i*8192+j,c=works.get(k)
    if(d<50&&(!c||d<c[0]))works.set(k,[d,p[2],hold])
   }
  }
 }
 let pads=[]
 function node(i,j){
  let e=height(i/4,j/4)
  const c=works.get(i*8192+j)
  if(c){
   const up=e-c[1],t=sat((c[0]-roadHalf()-4)/(up>0?16:34))
   const shaped=c[1]+up*t*t*(3-2*t),h=c[2]*c[2]*(3-2*c[2])
   e+=(shaped-e)*h
  }
  // Level ground under each building, up to the edge of the road.
  for(const q of pads){
   const d=Math.hypot(i/4-q[0],j/4-q[1])*unit
   if(d<q[2]*1.6+18){
    const t=sat((d-q[2]-8)/(q[2]*.6+10)),k=(1-t*t*(3-2*t))*(c?sat((c[0]-roadHalf()-5)/9):1)
    e+=(q[3]-e)*k
   }
  }
  return e
 }
 function graded(x,y){
  const X=x*4,Y=y*4,i=Math.floor(X),j=Math.floor(Y),u=X-i,v=Y-j
  if(!u&&!v)return node(i,j)
  return ((1-u)*node(i,j)+u*node(i+1,j))*(1-v)+v*((1-u)*node(i,j+1)+u*node(i+1,j+1))
 }
 function buildRoad(){
  spine=[];forestCells.clear();routeCells.clear();dropCells.clear();roadGrid.clear()
  if(!ride.length)return
  const samples=[]
  for(let i=0;i<ride.length;i++){
   const p=ride[i],q=ride[i+1],b=ride[i-1]
   samples.push(p.map((x,j)=>q&&b?x*.72+(b[j]+q[j])*.14:x))
   if(q)samples.push(p.map((x,j)=>(x+q[j])*.5))
  }
  // A 57 m DEM cell may straddle both sides of a pass. Smooth only the
  // drawing samples, preserve the fixed route distances and original elevations.
  const heights=Float64Array.from(samples,p=>p[2])
  const weights=Array.from({length:14},(_,j)=>Math.exp(-j*j/62))
  for(let i=0;i<samples.length;i++){
   let tot=0,count=0
   for(let j=Math.max(0,i-13);j<=Math.min(samples.length-1,i+13);j++){
    const weight=weights[Math.abs(j-i)]
    tot+=heights[j]*weight;count+=weight
   }
   samples[i][2]=tot/count
  }
  // Round off the corners of the surveyed line (under a metre), so that the edges do not kink.
  for(let pass=0;pass<4;pass++){
   const old=samples.map(p=>[p[0],p[1]])
   for(let i=1;i<samples.length-1;i++)for(const k of [0,1])samples[i][k]=old[i][k]*.5+(old[i-1][k]+old[i+1][k])*.25
  }
  // Where the route doubles back at a junction, turn in an arc a car can follow.
  const tight=new Uint8Array(samples.length)
  for(let i=5;i<samples.length-5;i++){
   const [p,q,t]=[samples[i-5],samples[i],samples[i+5]],u=[q[0]-p[0],q[1]-p[1]],v=[t[0]-q[0],t[1]-q[1]]
   if(Math.abs(Math.atan2(u[0]*v[1]-u[1]*v[0],u[0]*v[0]+u[1]*v[1]))>2.35)for(let j=Math.max(1,i-9);j<=Math.min(samples.length-2,i+9);j++)tight[j]=1
  }
  if(tight.includes(1))for(let pass=0;pass<26;pass++){
   const old=samples.map(p=>[p[0],p[1]])
   for(let i=1;i<samples.length-1;i++)if(tight[i])for(const k of [0,1])samples[i][k]=old[i][k]*.5+(old[i-1][k]+old[i+1][k])*.25
  }
  for(let i=0;i<samples.length;i++){
   const p=samples[i],b=samples[Math.max(0,i-1)],f=samples[Math.min(samples.length-1,i+1)]
   const x=f[0]-b[0],y=f[1]-b[1],l=Math.max(.00001,Math.hypot(x,y))
   const ix=Math.floor(p[0]*6),iy=Math.floor(p[1]*6)
   for(let j=iy-1;j<=iy+1;j++)for(let k=ix-1;k<=ix+1;k++)routeCells.add(keyFor(k,j))
   const m=i===samples.length-2?(.5*(a.len+Math.floor((a.len-.00001)/6)*6)):Math.min(i*3,a.len)
   spine.push({p,m,nx:-y/l/unit,ny:x/l/unit})
  }
  for(const {p} of spine){const k=keyFor(Math.floor(p[0]),Math.floor(p[1])),l=roadGrid.get(k);if(l)l.push(p);else roadGrid.set(k,[p])}
  // Keep the first metres of a drop free of trees, so that the drop can be seen.
  if(routeDrops().length)for(const t of spine)for(const side of [-1,1])if(dropAt(t.m,side))
   for(const d of [9,15,21,27])dropCells.add(keyFor(Math.floor((t.p[0]+t.nx*d*side)*6),Math.floor((t.p[1]+t.ny*d*side)*6)))
  shapeGround();sightsFor=modelFor=null;routeSights();gpu?.reset()
  for(let i=0;i<spine.length;i++){
   const b=spine[Math.max(0,i-6)],f=spine[Math.min(spine.length-1,i+6)]
   const bend=(b.nx*f.ny-b.ny*f.nx)*unit*unit
   const q=spine[i]
   q.bend=bend
   const left=height(q.p[0]-q.nx*16,q.p[1]-q.ny*16)
   const right=height(q.p[0]+q.nx*16,q.p[1]+q.ny*16)
   q.bank=Math.max(-7,Math.min(7,(right-left)*.46))
   // Positive bend turns to the right in local tile coordinates.
   q.camber=-bend*.024
   const out=(roadHalf()+6.5)
   q.rise=[-1,1].map(s=>graded(q.p[0]+q.nx*out*s,q.p[1]+q.ny*out*s)-q.p[2])
  }
  const rises=spine.map(q=>q.rise)
  spine.forEach((q,i)=>{
   // Inside a bend each edge stops where it would come nearer to another stretch of the road
   // than to its own: the two sides then meet along the bisector, and never cross.
   let hi=99,lo=99
   for(let j=Math.max(0,i-15);j<=Math.min(spine.length-1,i+15);j++){
    if(j===i)continue
    const dx=(spine[j].p[0]-q.p[0])*unit,dy=(spine[j].p[1]-q.p[1])*unit,s=(dx*q.nx+dy*q.ny)*unit,d=dx*dx+dy*dy
    if(s>.05)hi=Math.min(hi,d/(2*s));else if(s<-.05)lo=Math.min(lo,-d/(2*s))
   }
   q.room=[-Math.max(.8,lo),Math.max(.8,hi)]
   q.rise=[0,1].map(s=>{let t=0,n=0;for(let j=Math.max(0,i-3);j<=Math.min(spine.length-1,i+3);j++){t+=rises[j][s];n++}return t/n})
  })

 }
 function roadPose(m){
  m=Math.min(a.len,Math.max(0,m))
  let i=Math.min(Math.floor(m/3),spine.length-1)
  while(i>0&&spine[i].m>m)i--
  while(i+1<spine.length&&spine[i+1].m<=m)i++
  const from=spine[i],to=spine[i+1]
  if(!to||from.m===m)return from
  const t=(m-from.m)/(to.m-from.m)
  return {m,bend:from.bend+(to.bend-from.bend)*t,p:from.p.map((p,j)=>p+(to.p[j]-p)*t)}
 }
 const roadAt=m=>driving&&spine.length?roadPose(m).p:point(a.at(m))
 function matched(q,m){
  if(!driving||!q||!spine.length)return q
  const p=roadAt(m)
  // Never move a displaced live GPS fix onto the path for presentation.
  if(mode==='gps'){
   const d=Math.hypot(p[0]-q[0],p[1]-q[1])*unit
   if(!lastFix?.ok||d>=8)return q
   return [q[0],q[1],p[2]+(q[2]-p[2])*sat((d-4)*.25)]
  }
  return p
 }
 // A single tileable cut-rock texture in road coordinates. Warm strata, dark
 // fissures, lichen and grass share one atlas for the entire length of a route.
 let escarpment
 function rockTile(){
  if(escarpment)return escarpment
  const c=document.createElement('canvas')
  c.width=1024;c.height=192
  const g=c.getContext('2d'),im=g.createImageData(1024,192),data=im.data
  const r=randomizer(12792),src=Float32Array.from({length:65536},r)
  const smooth=t=>t*t*(3-2*t)
  function stone(x,y){
   const X=Math.floor(x),Y=Math.floor(y),u=smooth(x-X),v=smooth(y-Y)
   const a=(Y&255)*256,b=((Y+1)&255)*256,l=X&255,m=(X+1)&255
   return (1-v)*((1-u)*src[a+l]+u*src[a+m])+v*((1-u)*src[b+l]+u*src[b+m])
  }
  for(let x=0;x<1024;x++){
   const shift=13*Math.sin(x*.02454)+11*Math.sin(x*.043)
   for(let y=0;y<192;y++){
    const i=4*(y*1024+x),z=y+shift+stone(x*.064,y*.03)*8
    const a=stone((x+z*.37)/36,z/22),b=stone((x-z*.21)/9,z/5)
    const strata=stone(x/42,z/8),grain=stone(x/3,z/2)
    const cut=Math.abs(stone((x+z*.46)/26,z/134)-.46)
    const veins=1-sat(cut*31)
    const lum=59*a+34*b+46*strata+21*grain+38*r()-54*veins
    const grass=sat((26+31*a+15*grain-y)*.074)+sat((y-162-14*b)*.069)
    const hue=lum*(.63+.37*sat((193-y)*.028))
    data[i]=66+hue-grass*59;data[i+1]=57+hue-grass*29;data[i+2]=49+hue*.824-grass*49;data[i+3]=255
   }
  }
  g.putImageData(im,0,0)
  return escarpment=c
 }
 // Road width by class: main (N-, C-xx), regional (B-, GI-, T-, L-), local (BV-, GIV-…), tracks.
 function roadHalf(){
  if(isTrail())return rideMode==='enduro'?3.3:4.5
  const ref=(r?.ref||'').toUpperCase()
  if(/^(N|A|AP|C)-\d{1,3}$/.test(ref)&&!/^C-\d{3}/.test(ref))return 7.45
  if(/^(B|GI|T|L)-\d{3}$/.test(ref))return 6.75
  if(/^(BV|BP|GIV|GIP|TV|TP|LV|LP)-\d+/.test(ref)||ref==='')return 6.1
  return 6.75
 }
 let roadNow=[]
 function inSight(q,i){
  if(!(Math.abs(q.at-viewpoint)<2+i%4)){q.vis=seen(q.p[0],q.p[1],q.p[2]+1)>=.5;q.at=viewpoint}
  return q.vis
 }
 // Every stretch of the route the camera can see: ahead, behind, and the other legs of a hairpin.
 function roadSections(){
  const half=roadHalf(),sections=roadNow=[]
  const start=Math.max(0,Math.floor((visual-1500)/3)),stop=Math.min(spine.length,Math.ceil((visual+2100)/3))
  let run=null
  function add(i,p,nx,ny,m,cap){
   const {bend,camber,room}=spine[i],[x,y,d]=project(p)
   const reach=half*1.7*scale/Math.max(.2,d),depth=-(S*(p[0]-origin[0])+C*(p[1]-origin[1]))*unit
   if(d<.2||d>6.9||x< -220-reach||x>w+220+reach||y>h+235+reach||y< -40||depth>18&&!inSight(spine[i],i)){run=null;return}
   if(!run){run=[];sections.push(run)}
   const k=scale/d
   // Exact perspective for an entire banked cross section. Denominator
   // changes across the road in bends and when the driver orbits the view.
   const du=(C*nx-S*ny)*unit,dv=(S*nx+C*ny)*unit
   const dd=-inv*(dv*cos+camber*tilt)
   const dx=du*k-(x-cx)*dd/d,dy=(dv*tilt-vertical*camber)*k-(y-cy)*dd/d
   run.push({x,y,d,m,bend,k,i,dx,dy,dr:dd/d,depth,cap,w:p,lo:cap===undefined?room[0]:-99,hi:cap===undefined?room[1]:99})
  }
  // The road does not end with a cut: it goes on past the start and the finish, and fades out.
  function tail(k){
   if(!tails[k]?.length)return
   let i=k?spine.length-2:1
   while(i>1&&i<spine.length-1&&(i%3===0||i%4===0||i%7===0))i+=k?-1:1
   const q=spine[k?spine.length-1:0]
   for(const [p,c] of k?tails[k]:[...tails[k]].reverse())add(i,p,q.nx,q.ny,q.m+(k?c:-c),c)
  }
  if(!start)tail(0)
  for(let i=start;i<stop;i++){
   const q=spine[i],n=spine[i+1]
   add(i,q.p,q.nx,q.ny,q.m)
   if(!n||i+1>=stop)continue
   // A turn on the spot needs steps in between, so that its outer edge comes out round.
   const turn=Math.atan2(q.nx*n.ny-q.ny*n.nx,q.nx*n.nx+q.ny*n.ny),steps=Math.min(8,Math.floor(Math.abs(turn)/.22))
   for(let j=1;j<=steps;j++){
    const t=j/(steps+1),c=Math.cos(turn*t),e=Math.sin(turn*t)
    add(i,q.p.map((v,k)=>v+(n.p[k]-v)*t),q.nx*c-q.ny*e,q.nx*e+q.ny*c,q.m+(n.m-q.m)*t)
   }
  }
  if(stop===spine.length)tail(1)
  // No floating scraps: a far stretch shows only if a fair length of it is in sight.
  roadNow=legs(sections.filter(l=>l.length>9||l[0].depth<140||l.at(-1).depth<140))
 }
 // Cut the road where it turns towards or away from the camera, and order the pieces so that
 // the nearer one is always painted over the farther one, with all of its layers.
 function legs(runs){
  const out=[]
  for(const run of runs){
   let from=0,far=run[0].depth,at=0,way=0
   for(let i=1;i<run.length;i++){
    const z=run[i].depth
    if(!way){if(Math.abs(z-run[0].depth)>9){way=Math.sign(z-run[0].depth);far=z;at=i}continue}
    if((z-far)*way>0){far=z;at=i}
    else if((far-z)*way>9){
     out.push(run.slice(from,at+2));from=Math.max(0,at-1);way=-way;far=z;at=i
    }
   }
   out.push(run.slice(from))
  }
  const list=out.filter(l=>l.length>1),n=list.length
  if(n<2)return list
  const half=roadHalf(),wide=24,cols=new Map()
  list.forEach((l,j)=>{for(const {x,y,k,dx,depth} of l){
   const r=Math.min(300,Math.abs(dx)*half+wide*.5)
   for(let c=Math.floor((x-r)/wide);c<=Math.floor((x+r)/wide);c++){
    let g=cols.get(c);if(!g)cols.set(c,g=new Map())
    const e=g.get(j),t=half*k*tilt+3
    if(!e)g.set(j,[y-t,y+t,depth,1]);else{e[0]=Math.min(e[0],y-t);e[1]=Math.max(e[1],y+t);e[2]+=depth;e[3]++}
   }
  }})
  // votes[i][j] > 0: i lies behind j where they meet on the screen
  const votes=Array.from({length:n},()=>new Float64Array(n))
  for(const g of cols.values()){
   const e=[...g]
   for(let u=0;u<e.length;u++)for(let v=u+1;v<e.length;v++){
    const [i,A]=e[u],[j,B]=e[v]
    if(A[0]>B[1]+4||B[0]>A[1]+4)continue
    const w=Math.max(-12,Math.min(12,A[2]/A[3]-B[2]/B[3]))
        votes[i][j]+=w;votes[j][i]-=w
   }
  }
  // Where the route turns on itself at a junction, the way ahead goes on top.
  list.forEach((l,i)=>list.forEach((q,j)=>{
   if(i===j||Math.abs(l.at(-1).m-q[0].m)>12||l[0].m>=q[0].m)return
   if([...l.slice(-12),...q.slice(0,12)].some(p=>p.hi<4||p.lo>-4)){votes[i][j]=1e4;votes[j][i]=-1e4}
  }))
  const mean=list.map(l=>l.reduce((t,p)=>t+p.depth,0)/l.length),left=new Set(list.keys()),order=[]
  while(left.size){
   // The next to paint: nothing still waiting lies behind it.
   let best=-1,cost=Infinity
   for(const i of left){
    let c=0;for(const j of left)if(j!==i&&votes[j][i]>0)c+=votes[j][i]
    c=c*1e4-mean[i];if(c<cost){cost=c;best=i}
   }
   order.push(list[best]);left.delete(best)
  }
  return order
 }
 function roadColumns(wide){
  const cols=new Map()
  for(const [leg,line] of roadNow.entries())for(const {x,y,k,depth,m} of line){
   if(depth<-12)continue
   const r=Math.min(400,roadHalf()*k)
   for(let c=Math.floor((x-r*.6)/wide);c<=Math.floor((x+r*.6)/wide);c++){let l=cols.get(c);if(!l)cols.set(c,l=[]);l.push([y,depth,y+roadHalf()*k*tilt,m>visual-40&&m<visual+420,leg])}
  }
  return cols
 }
 function paintRoad(leg){
  const trail=isTrail(),half=roadHalf(),f=half/7.45,sections=[leg]
  ink.save()
  function offset(p,r,z=0){
   const f=inv*tilt*z/p.d
   r=Math.max(p.lo,Math.min(p.hi,r))
   const den=1+r*p.dr-f
   return [p.x+(p.dx*r+(p.x-cx)*f)/Math.max(.15,den),p.y+(p.dy*r+(p.y-cy)*f-vertical*p.k*z)/Math.max(.15,den)]
  }
  // Edge coordinates shared by asphalt, shoulders, lane markings and verges.
  function band(left,right,color){
   const shape=new Path2D()
   // Painted lines stop where a tight bend leaves no room for them.
   const thin=Math.abs(right-left)<1.2,inner=Math.min(left,right),outer=Math.max(left,right),pieces=[]
   for(const line of sections){
    if(!thin){pieces.push(line);continue}
    let piece=[]
    for(const p of line)if(inner>=p.lo&&outer<=p.hi)piece.push(p);else{if(piece.length>1)pieces.push(piece);piece=[]}
    if(piece.length>1)pieces.push(piece)
   }
   for(const line of pieces){
    if(line.length<2)continue
    for(let i=0;i<line.length;i++){
     const {x,y,dx,dy,dr,lo,hi}=line[i],e=Math.max(lo,Math.min(hi,left)),r=e/Math.max(.15,1+dr*e)
     if(i===0)shape.moveTo(x+dx*r,y+dy*r)
     else shape.lineTo(x+dx*r,y+dy*r)
    }
    for(let i=line.length-1;i>=0;i--){
     const {x,y,dx,dy,dr,lo,hi}=line[i],e=Math.max(lo,Math.min(hi,right)),r=e/Math.max(.15,1+dr*e)
     shape.lineTo(x+dx*r,y+dy*r)
    }
    shape.closePath()
   }
   ink.fillStyle=color;ink.fill(shape)
   // The surface also covers the seam where both sides of a tight bend meet.
   if(left===-half&&right===half){ink.strokeStyle=color;ink.lineWidth=2;ink.stroke(shape)}
  }
  const fade=(a,b)=>{
   const g=ink.createLinearGradient(0,h*.25,0,h*.89)
   g.addColorStop(0,a);g.addColorStop(1,b);return g
  }
  roadMaterial()
  // Road cuts follow the cross-slope of the elevation field. At the high
  // side the shoulder flares into exposed, stratified rock, with a grass lip.
  const sorted=[]
  for(const line of sections)for(let j=1;j<line.length;j++){
   const p=line[j-1],q=line[j]
   if(p.k>.96&&q.k>.96)sorted.push([p,q,p.d+q.d])
  }
  sorted.sort((a,b)=>b[2]-a[2])
  function facet(a,b,c,d,fill){
   ink.fillStyle=fill;ink.beginPath()
   ink.moveTo(a[0],a[1]);ink.lineTo(b[0],b[1]);ink.lineTo(c[0],c[1]);ink.lineTo(d[0],d[1])
   ink.closePath();ink.fill()
  }
  const sunward=C*.71-S*.7
  for(const [p,q] of sorted)for(const side of [-1,1]){
   const a=spine[p.i].bank*side,b=spine[q.i].bank*side
   if(Math.max(a,b)<.94||p.cap>12||q.cap>12)continue
   const x=(half+1.79)*side
   const raw=t=>.79+Math.min(4.4,Math.max(0,t-.94)*.902)
   const room=t=>sat(((side>0?t.hi:-t.lo)-half-3)/6)
   const ground=t=>Math.max(0,spine[t.i].rise[side>0?1:0]+.25)*room(t)
   const highA=Math.min(ground(p),sat((a-.94)*1.34)*raw(a)),highB=Math.min(ground(q),sat((b-.94)*1.34)*raw(b))
   if(highA+highB<.3)continue
   const bright=side*sunward<0
   function rock(v,z){
    const shift=.76*Math.sin(.169*v.i)+.19*Math.sin(v.i*.731)
    return offset(v,x+side*(1.46+.76*z+shift),z*(1+.146*shift))
   }
   const A=offset(p,x),B=offset(q,x),D=rock(p,highA),E=rock(q,highB)
   facet(A,B,E,D,bright?'#908164':'#605c50')
   if(p.k>1.82&&highA+highB>.24){
    const dx=.5*(E[0]-D[0]+B[0]-A[0]),dy=.5*(E[1]-D[1]+B[1]-A[1])
    const vx=.5*(A[0]+B[0]-D[0]-E[0]),vy=.5*(A[1]+B[1]-D[1]-E[1])
    if(!perf.lite&&Math.abs(dx*vy-dy*vx)>1.3){
     ink.save();ink.clip()
     ink.transform(dx/32,dy/32,vx/192,vy/192,D[0],D[1])
     ink.drawImage(rockTile(),p.i%32*32,0,32,192,-1,-5,35,202)
     ink.restore()
     if(!bright)facet(A,B,E,D,'#1c243754')
    }
   }
   if(!perf.saver&&p.k>2.65&&highA>1.28){
    const l=p.k*(3.46+.94*Math.sin(.37*p.i))
    if(p.i%5!==1)ink.drawImage(roadside(p.i%8),A[0]-.52*l,A[1]-.49*l,l,l*.59)
    if(p.i%9===0)ink.drawImage(crown(12+(p.i%4)),D[0]-.57*l,D[1]-l*1.1,l*1.24,l*1.32)
   }
   facet(A,B,offset(q,x-.82*side),offset(p,x-.82*side),'#1417136a')
  }
  band(-half-2.46,half+2.46,'#16222054')
  band(-half-1.81,half+1.81,trail?'#715233':fade('#827559','#81785e'))
  band(-half-.956,half+.956,trail?'#8f6137':fade('#b4a389','#a29379'))
  band(-half-.25,half+.25,'#14202cc9')
  band(-half,half,trail?fade('#af7d4b','#b88e5b'):fade('#788291','#383e47'))
  for(const s of [-1,1]){
   band(s*half,s*(half-.56),'#14202e59')
   if(trail){
    band(s*.24*half,s*.74*half,'#5b2c1357')
    band(s*.36*half,s*.5*half,'#ddae74a1')
    band(s*.72*half,s*.87*half,'#603d2175')
   }else{
    band(s*1.12*f,s*5.89*f,'#a5a9a716')
    for(const a of [1.71*f,4.71*f]){
     band((a-.38)*s,(a+1.28)*s,'#19242f21')
     band(a*s,(a+.97)*s,'#11192528')
    }
    band(s*(half-.70),s*(half-1.1),'#1b243565')
    band(s*(half-.74),s*(half-1.04),'#fffce5ea')
   }
  }
  // World-locked road grain. The origin of each 3 m strip is fixed on the track.
  const tex=texture?.data,edge=half+1.34
  ink.save()
  for(const line of sections)for(let j=0;j<line.length-1;j++){
   const {x,y,k,dx,dy,i}=line[j],b=line[j+1]
   if(k<1.7||perf.lite)continue
   const horizontal=(dx+b.dx)*edge/256,vertical=(dy+b.dy)*edge/256
   ink.save()
   ink.transform(horizontal,vertical,(b.x-x)/48,(b.y-y)/48,x-horizontal*128,y-vertical*128)
   ink.drawImage(aggregate,0,(i%21)*48,256,48,0,0,256,49)
   ink.restore()
  }
  ink.restore()

  // Broken shade varies with tree cover and follows the road surface.
  for(const line of sections)for(const [at,{x,y,k,dx,dy,i}] of line.entries()){
   if(!tex||trail||perf.lite||k<1.35||i%4!==0)continue
   const {p,nx,ny}=spine[i]
   const u=(p[0]-texture.ox-nx*20)*2048/texture.extent,v=(p[1]-texture.oy-ny*20)*2048/texture.extent
   const j=4*((u|0)+2048*(v|0))
   if(tex[j+1]-tex[j]<14)continue
   const f=Math.sin(i*81.3),f0=half/7.45
   if(f<-.44)continue
   ink.save();ink.translate(x-dx*3*f0,y-dy*3*f0)
   ink.scale(k*f0*.8,k*f0*.4);ink.rotate(.37*f)
   ink.globalAlpha=(tex[j+1]-tex[j]>34?.78:.45)*sat((Math.min(at,line.length-1-at)-4)/12)
   ink.drawImage(leafShadow,-13,-10,24,18);ink.restore()
  }
  // Gold navigation thread over the lane markings. Leave the asphalt behind the car visible.
  const strokes=[]
  for(const whole of sections){
   const line=whole.filter(p=>p.cap===undefined||p.m<0)
   // Cut the first visible strip at the exact position between samples so
   // the line always starts under the marker, even in a heavily zoomed turn.
   let j=0
   while(j+1<line.length&&line[j+1].m<=visual)j++
   while(j<line.length-1){
    const p=line[j],k=Math.min(13,p.k),g=new Path2D()
    if(p.m<visual)g.moveTo(...screen(roadAt(visual)))
    else g.moveTo(p.x,p.y)
    do{
     j++
     const b=line[j];g.lineTo(b.x,b.y)
    }while(j<line.length-1&&Math.abs(Math.min(13,line[j].k)-k)<.09*k&&line[j].m-p.m<36)
    strokes.push({k,g,alpha:sat((648-p.m+visual)/350)*sat((7.7-p.d)/3.3)})
   }
  }
  for(const [width,edge,active] of [[1.66,1.22,'#1c1c214a'],[1.13,1.05,'#ffd13a55'],[.46,1.2,'#ffd137']]){
   for(const {k,g,alpha} of strokes){
    ink.globalAlpha=alpha
    ink.strokeStyle=active
    ink.lineWidth=width*k+edge;ink.stroke(g)
   }
  }
  ink.globalAlpha=1
  if(!trail){
   ink.lineCap='butt'
   for(const line of sections)for(let i=0;i+1<line.length;i++){
    const p=line[i],q=line[i+1]
    if(p.i%3||p.k<.82)continue
    ink.strokeStyle=p.m<visual?'#fffdeaaf':'#fff0a59e'
    ink.lineWidth=Math.max(.56,p.k*.19)
    ink.beginPath();ink.moveTo(p.x,p.y);ink.lineTo(q.x,q.y);ink.stroke()
   }
   ink.lineCap='round'
  }
  // Form the barrier out of raised metal sections. All the feet, faces,
  // highlights and shadows use the same perspective as the road.
  const lines=(a,b,color,width)=>{
   ink.beginPath();ink.moveTo(a[0],a[1]);ink.lineTo(b[0],b[1])
   ink.strokeStyle=color;ink.lineWidth=width;ink.stroke()
  }
  if(!trail)for(const [p,q] of sorted)for(const side of [-1,1]){
   if(p.cap!==undefined||q.cap!==undefined)continue
   const r=side*(half+1.03),k=p.k,index=p.i
   if(spine.slice(Math.max(0,p.i-4),p.i+6).some(t=>(side>0?t.room[1]:-t.room[0])<half+2.2))continue
   // Nor around the tip of a junction so sharp that the road turns on itself.
   if((side>0?-Math.max(p.lo,q.lo):Math.min(p.hi,q.hi))<4.2)continue
   const a=spine[index],b=spine[q.i]
   const rail=t=>t.bend*side<-.156||t.bank*side< -2.57||dropAt(t.m,side)>0
   const base=offset(p,r),next=offset(q,r)
   if(rail(a)&&rail(b)&&a.bank*side<1.38){
    const dark=side*sunward>0
    facet(base,next,offset(q,r-side*1.14),offset(p,r-side*1.14),'#10182468')
    if(index%2===0&&k>1.28){
     facet(offset(p,r-.135),offset(p,r+.135),offset(p,r+.135,1.19),offset(p,r-.135,1.19),'#404751')
     lines(base,offset(p,r,1.14),'#717a80',Math.max(.7,k*.17))
    }
    const near=offset(p,r,.806),far=offset(q,r,.806)
    const capA=offset(p,r,1.41),capB=offset(q,r,1.41)
    facet(near,far,capB,capA,dark?'#626970':'#97a3a9')
    lines(near,far,'#283039',Math.max(.6,k*.16))
    if(k>2.2){
     lines(offset(p,r,1.07),offset(q,r,1.07),dark?'#424d58':'#67727a',k*.16)
     lines(offset(p,r,1.21),offset(q,r,1.21),dark?'#94a0a4':'#d6dddd',k*.104)
    }
    lines(capA,capB,dark?'#b8c2c1':'#fff4d7',Math.max(.64,k*.134))
    if(index%4===0&&k>2){
     lines(offset(p,r,1.52),offset(p,r,1.37),side>0?'#ffb329':'#fcffeb',Math.max(1.45,.387*k))
    }
   }else if(index%7===0&&k>1.12){
    const px=base[0],py=base[1],top=offset(p,r,2.13)
    lines(base,[px+k*1.67,py+.5*k],'#08122255',.43*k)
    lines(base,top,'#313b41',.534*k)
    lines([px-.068*k,py],[top[0]-.068*k,top[1]],'#f6f7ec',.414*k)
    lines(offset(p,r,1.79),offset(p,r,1.53),'#1c2431',.489*k)
    lines(offset(p,r,1.69),offset(p,r,1.62),side>0?'#ffbf35':'#fffee6',.239*k)
   }
  }
  // Barranc: vorada vermella i blanca al costat de la caiguda, i una franja vermella cap al buit.
  if(routeDrops().length)for(const line of sections)for(const side of [-1,1]){
   const e=side*(half+(trail?.45:1.62))
   for(let from=0;from<line.length;from++){
    if(!dropAt(line[from].m,side)||line[from].k<.7)continue
    let to=from;while(to+1<line.length&&line[to+1].k>=.7&&dropAt(line[to+1].m,side))to++
    const strip=line.slice(from,to+1),n=strip.length
    if(n>2)for(const t of [1,.86,.73,.61,.5,.4,.31,.22,.14]){
     ink.beginPath()
     for(const p of strip)ink.lineTo(...offset(p,e))
     for(let j=n-1;j>=0;j--)ink.lineTo(...offset(strip[j],e+side*t*Math.min(9,3+dropDepth(strip[j].m,side)*.09)*sat(Math.min(j,n-1-j)/7)))
     ink.closePath();ink.fillStyle='#05080c18';ink.fill()
    }
    from=to
   }
  }
  if(routeDrops().length)for(const [p,q] of sorted)for(const side of [-1,1]){
   const lvl=dropAt(p.m,side)
   if(!lvl||!dropAt(q.m,side))continue
   const e=side*(half+(trail?.45:1.62)),k=p.k
   // Loose stones on the lip of the drop, close to the camera.
   if(k>1.3&&!perf.lite&&p.i%2===0){
    const r=.7+.6*Math.abs(Math.sin(p.i*1.7)),st=offset(p,e+side*(.5+r),.15),z=Math.max(1.2,k*.34*r)
    ink.fillStyle=(p.i>>1)%3?'#7a7466':'#5f5a50';ink.beginPath();ink.ellipse(st[0],st[1],z*1.25,z*.72,Math.sin(p.i)*.6,0,6.29);ink.fill()
   }
   const inner=e-side*.42
   facet(offset(p,inner,.12),offset(q,inner,.12),offset(q,e,.12),offset(p,e,.12),(p.i>>1)%2?'#f6f3ea':'#e0262b')
   if(p.i%4===0&&k>1.05){
    lines(offset(p,e),offset(p,e,1.05),'#1d232b',Math.max(1.2,k*.3))
    lines(offset(p,e,.55),offset(p,e,1.0),lvl>1?'#ff3030':'#ff7a30',Math.max(1,k*.24))
   }
  }
  for(const line of sections)for(let j=0;j+1<line.length;j++){
   // Chequered line across the start and the finish.
   const p=line[j],q=line[j+1],from=p.cap!==undefined&&q.cap===undefined,to=p.cap===undefined&&q.cap!==undefined
   if(!from&&!to||p.k<1)continue
   const mix=(u,v,t)=>[u[0]+(v[0]-u[0])*t,u[1]+(v[1]-u[1])*t],n=10,e=half-(trail?0:1.1),at=from?.52:0
   for(let r=0;r<2;r++)for(let c=0;c<n;c++){
    const u=e*(2*c/n-1),v=e*(2*(c+1)/n-1),t=at+r*.24
    facet(mix(offset(p,u),offset(q,u),t),mix(offset(p,v),offset(q,v),t),mix(offset(p,v),offset(q,v),t+.245),mix(offset(p,u),offset(q,u),t+.245),(r+c)%2?'#15181dd9':'#f7f4ead9')
   }
  }
  for(const line of sections){
   const rest=line.filter(p=>p.cap!==undefined)
   if(rest.length<2)continue
   if(rest[0].cap>rest.at(-1).cap)rest.reverse()
   const u=rest[0],v=rest.at(-1),g=ink.createLinearGradient(u.x,u.y,v.x,v.y),X=v.x-u.x,Y=v.y-u.y,L=X*X+Y*Y||1
   for(const p of rest)g.addColorStop(sat(((p.x-u.x)*X+(p.y-u.y)*Y)/L),'rgba(0,0,0,'+sat(p.cap/(TAIL-4)*1.05)+')')
   const wide=half+9
   ink.save();ink.globalCompositeOperation='destination-out';ink.fillStyle=g;ink.beginPath()
   for(const p of rest)ink.lineTo(...offset(p,-wide))
   for(const p of [...rest].reverse())ink.lineTo(...offset(p,wide))
   ink.closePath();ink.fill()
   const m=offset(v,-wide),n=offset(v,wide);ink.strokeStyle='#000';ink.lineWidth=Math.max(5,v.k*2.5);ink.beginPath();ink.moveTo(m[0],m[1]);ink.lineTo(n[0],n[1]);ink.stroke()
   ink.restore()
  }
  for(const line of sections)for(const {x,y,dx,dy,k,m,i} of line){
   if(i%14||m<visual+15||m>a.len-9||k<1.6||Math.abs(m-(a.c[index]?.m??a.len))<8)continue
   const b=spine[i+1];if(!b)continue
   const [X,Y]=screen(b.p)
   ink.save();ink.translate(x,y);ink.rotate(Math.atan2(Y-y,X-x))
   ink.strokeStyle='#241d11bc';ink.lineWidth=Math.max(1.35,k*.62);ink.beginPath()
   ink.moveTo(-.67*k,-.84*k);ink.lineTo(.64*k,0);ink.lineTo(-.67*k,.84*k);ink.stroke();ink.strokeStyle='#ffdc50';ink.lineWidth=Math.max(.96,k*.34);ink.stroke();ink.restore()
  }
  ink.restore()
 }

 // ---- Llocs singulars i barrancs de cada tram (landmarks.js, ravines.js) ----
 // Maquetes i etiquetes dels llocs amagades fins que estiguin ben acabades.
 const SHOW_SIGHTS=true,BUILT=new Set(['church','chapel','sanctuary','castle','hut','ruins'])
 let dropsFor=null,drops=[],sightsFor=null,sightList=[],chipText='',chipSeen=-1,labelFont='',sightJobs=[],sightTags=[]
 function routeDrops(){
  if(dropsFor===a)return drops
  dropsFor=a;chipSeen=-1;chipText=''
  const list=r&&r.ref!=='GPX'&&(typeof ravines!=='undefined'&&ravines[r.name])||[]
  drops=list.map(q=>rev?{s:-q.s,a:(1-q.b)*a.len,b:(1-q.a)*a.len,k:q.k,d:q.d}:{s:q.s,a:q.a*a.len,b:q.b*a.len,k:q.k,d:q.d}).sort((p,q)=>p.a-q.a)
  return drops
 }
 function dropDepth(m,side){
  let d=0
  for(const q of routeDrops()){if(q.a>m+3)break;if(q.s===side&&m>=q.a-3&&m<=q.b+3)d=Math.max(d,q.d)}
  return d
 }
 function dropAt(m,side){
  let k=0
  for(const q of routeDrops()){if(q.a>m+3)break;if(q.s===side&&m>=q.a-3&&m<=q.b+3&&q.k>k)k=q.k}
  return k
 }
 function routeSights(){
  if(sightsFor===a)return sightList
  sightsFor=a
  pads=[]
  if(!SHOW_SIGHTS){sightList=[];clearings=[];return sightList}
  const list=r&&r.ref!=='GPX'&&(typeof landmarks!=='undefined'&&landmarks[r.name])||[]
  sightList=list.map(q=>{
   let [x,y]=xy([q.lat,q.lon])
   // The drawn road is a little wider than the real one: step the building back from its edge.
   if(BUILT.has(q.t)){
    let best=9,at
    const ends=tails.flatMap((l,k)=>l.map(([p])=>({p,nx:spine[k?spine.length-1:0].nx,ny:spine[k?spine.length-1:0].ny})))
    for(const t of [...spine,...ends]){const d=(t.p[0]-x)**2+(t.p[1]-y)**2;if(d<best){best=d;at=t}}
    if(at){
     const d=Math.sqrt(best)*unit,side=(x-at.p[0])*at.nx+(y-at.p[1])*at.ny<0?-1:1,[nx,ny]=[at.nx*unit*side,at.ny*unit*side]
     const g=(q.o?q.o[0]:0)*Math.PI/180,L=q.o?q.o[1]:22,W=q.o?q.o[2]:10
     const reach=Math.abs(Math.cos(g)*nx-Math.sin(g)*ny)*L/2+Math.abs(Math.sin(g)*nx+Math.cos(g)*ny)*W/2
     const need=roadHalf()+4+reach-d
     if(need>0){x+=nx*need/unit;y+=ny*need/unit}
    }
   }
   return {...q,x,y}
  })
  pads=sightList.filter(q=>BUILT.has(q.t)).map(q=>{
   const R=q.o?Math.hypot(q.o[1],q.o[2])/2:12,k=R*.6/unit
   return [q.x,q.y,R,[[0,0],[k,0],[-k,0],[0,k],[0,-k]].reduce((t,[u,v])=>t+graded(q.x+u,q.y+v)/5,0)]
  })
  clearings=sightList.filter(q=>!['peak','pass','viewpoint','lake','waterfall'].includes(q.t)).map(q=>[q.x,q.y,q.t==='castle'||q.t==='sanctuary'?34:22])
  forestCells.clear()
  return sightList
 }
 const sightStyle={church:['#f2c66d','cross'],chapel:['#f2c66d','cross'],sanctuary:['#f2c66d','cross'],castle:['#e0a77e','tower'],ruins:['#c9a98d','tower'],
  monument:['#d8d2c4','obelisk'],peak:['#a7dcb1','peak'],pass:['#a7dcb1','pass'],viewpoint:['#ffd137','eye'],hut:['#ff9a6b','hut'],waterfall:['#86ccff','drop'],lake:['#86ccff','drop']}
 const sightName={church:'Església',chapel:'Ermita',sanctuary:'Santuari',castle:'Castell',ruins:'Restes',monument:'Monument',peak:'Cim',pass:'Coll',viewpoint:'Mirador',hut:'Refugi',waterfall:'Cascada',lake:'Llac'}
 function glyph(g,kind,x,y,r){
  g.beginPath()
  if(kind==='cross'){g.moveTo(x,y-r);g.lineTo(x,y+r);g.moveTo(x-r*.62,y-r*.32);g.lineTo(x+r*.62,y-r*.32)}
  else if(kind==='tower'){g.moveTo(x-r*.7,y+r);g.lineTo(x-r*.7,y-r*.7);g.lineTo(x-r*.35,y-r*.7);g.lineTo(x-r*.35,y-r*.3);g.lineTo(x,y-r*.3);g.lineTo(x,y-r*.7);g.lineTo(x+r*.35,y-r*.7);g.lineTo(x+r*.35,y-r*.3);g.lineTo(x+r*.7,y-r*.3);g.lineTo(x+r*.7,y+r)}
  else if(kind==='obelisk'){g.moveTo(x-r*.35,y+r);g.lineTo(x-r*.2,y-r*.55);g.lineTo(x,y-r);g.lineTo(x+r*.2,y-r*.55);g.lineTo(x+r*.35,y+r)}
  else if(kind==='peak'){g.moveTo(x-r,y+r*.7);g.lineTo(x,y-r*.8);g.lineTo(x+r,y+r*.7);g.closePath()}
  else if(kind==='pass'){g.moveTo(x-r,y+r*.7);g.lineTo(x-r*.45,y-r*.7);g.lineTo(x,y);g.lineTo(x+r*.45,y-r*.7);g.lineTo(x+r,y+r*.7)}
  else if(kind==='eye'){g.ellipse(x,y,r,r*.55,0,0,6.29);g.moveTo(x+r*.3,y);g.arc(x,y,r*.3,0,6.29)}
  else if(kind==='hut'){g.moveTo(x-r*.8,y+r*.8);g.lineTo(x-r*.8,y-r*.1);g.lineTo(x,y-r*.85);g.lineTo(x+r*.8,y-r*.1);g.lineTo(x+r*.8,y+r*.8);g.closePath()}
  else {g.moveTo(x,y-r);g.bezierCurveTo(x+r*.9,y,x+r*.6,y+r*.9,x,y+r*.9);g.bezierCurveTo(x-r*.6,y+r*.9,x-r*.9,y,x,y-r)}
  g.stroke()
 }
 function tag(g,x,y,q,alpha,big){
  const [color,kind]=sightStyle[q.t]||sightStyle.monument
  labelFont||=getComputedStyle(document.body).fontFamily||'system-ui'
  const text=q.n+(q.e&&(q.t==='peak'||q.t==='pass')?' · '+q.e+' m':'')
  g.save();g.globalAlpha=alpha;g.font=(big?'600 12.5px ':'600 11px ')+labelFont
  const tw=Math.min(g.measureText(text).width,big?220:170),H=big?24:20,W=tw+H+8
  const left=Math.max(4,Math.min(w-W-(y<h*.75?66:4),x-W/2)),top=y-H
  g.fillStyle='#0d1219d9';g.beginPath();g.roundRect(left,top,W,H,H/2);g.fill()
  g.strokeStyle=color+'99';g.lineWidth=1;g.stroke()
  g.strokeStyle=color;g.lineWidth=1.6;g.lineJoin=g.lineCap='round';glyph(g,kind,left+H/2+1,top+H/2,H*.27)
  g.fillStyle='#f4f1e8';g.textBaseline='middle';g.fillText(text,left+H+2,top+H/2+.5,tw)
  if(y<h){g.strokeStyle='#0d1219aa';g.lineWidth=1;g.beginPath();g.moveTo(x,top+H);g.lineTo(x,y+6);g.stroke()}
  g.restore()
 }
 // Landmark solids go to the GPU once per route (and again when the fine relief arrives).
 function syncModels(list){
  if(!gpu?.models)return
  if(modelFor===a&&modelFine===!!fine)return
  modelFor=a;modelFine=!!fine
  try{const data=list.length?sightModels(list,{xy,height:graded,unit}):null;gpu.models(data)}catch(e){console.warn(e);gpu.models(null)}
 }
 function sights(){
  sightJobs=[];sightTags=[];sightBoxes=[]
  const list=routeSights()
  if(!list.length||!driving||!gpu)return
  const car=roadPose(visual).p,shown=[]
  // The camera's own position, so a label shows only when its model is in sight.
  for(const q of list){
   const dx=(q.x-car[0])*unit,dy=(q.y-car[1])*unit,dist=Math.hypot(dx,dy)
   if(dist>(q.t==='peak'||q.t==='lake'?4200:2600))continue
   const e=graded(q.x,q.y),[u,v,d]=project([q.x,q.y,e])
   if(d<.3||u<-200||u>w+200||v< -120||v>h+120)continue
   // Hidden behind a ridge between the car and the landmark?
   const built=['church','chapel','sanctuary','castle','hut','ruins'].includes(q.t)
   const aim=e+(built?(q.t==='church'||q.t==='sanctuary'?14:6):2)
   let hidden=!inv
   for(let i=2;i<30&&!hidden;i++){
    const f=i/30,x=eye[0]+(q.x-eye[0])*f,y=eye[1]+(q.y-eye[1])*f
    if(graded(x,y)>eye[2]+(aim-eye[2])*f+1.5)hidden=true
   }
   if(hidden)continue
      const R=q.o?q.o[1]/2+3:built?14:3,top=q.top??(built?12:3)
   // Screen box of the model: trees standing behind it are not drawn over it.
   if(built){
    let x0=1e9,x1=-1e9,y0=1e9,y1=-1e9
    for(const [ox,oy] of [[-R,-R],[R,-R],[R,R],[-R,R]])for(const z of [e-2,e+top]){
     const [px,py,pd]=project([q.x+ox/unit,q.y+oy/unit,z]);if(pd<.2)continue
     x0=Math.min(x0,px);x1=Math.max(x1,px);y0=Math.min(y0,py);y1=Math.max(y1,py)
    }
    if(x1>x0)sightBoxes.push({x0,x1,y0,y1,depth:-(S*(q.x-origin[0])+C*(q.y-origin[1]))*unit,clear:dist<600?110:20,q,dist})
   }
   if(dist>(built?900:2200))continue
   const [lx,ly]=project([q.x,q.y,e+top+5])
   shown.push({q,x:lx,y:ly-6,dist,fade:Math.max(.82,Math.min(1,(2600-dist)/900))})
  }
  shown.sort((p,q)=>p.dist-q.dist)
  sightTags=shown.slice(0,small()?1:2)
 }
 // A road behind a building must not be painted over it: cut the building's outline out.
 function buildingsInFront(leg){
  for(const b of sightBoxes){
   if(b.dist>900||!b.q.mesh)continue
   const g=(b.q.o?b.q.o[0]:0)*Math.PI/180,cg=Math.cos(g),sg=Math.sin(g),L=(b.q.o?b.q.o[1]:22)/2+1,W=(b.q.o?b.q.o[2]:12)/2+1
   // Building axes, seen from above: along (east-based angle) and across.
   const local=(x,y)=>{const e=(x-b.q.x)*unit,n=-(y-b.q.y)*unit;return [e*cg+n*sg,n*cg-e*sg]}
   const [ex,ey]=local(eye[0],eye[1]),veil=new Path2D()
   let n=0
   for(const p of leg){
    if(p.x<b.x0-60||p.x>b.x1+60||p.y<b.y0-40||p.y>b.y1+40)continue
    const [px,py]=local(p.w[0],p.w[1])
    // Does the line of sight cross the footprint before it reaches the road?
    let from=0,to=.995
    for(const [u,v,r] of [[ex,px-ex,L],[ey,py-ey,W]]){
     if(Math.abs(v)<1e-6){if(Math.abs(u)>r)to=-1;continue}
     const i=(-r-u)/v,j=(r-u)/v;from=Math.max(from,Math.min(i,j));to=Math.min(to,Math.max(i,j))
    }
    if(from>=to)continue
    const rad=Math.max(10,(roadHalf()+6)*p.k)
    veil.moveTo(p.x+rad,p.y);veil.arc(p.x,p.y,rad,0,6.29);n++
   }
   if(!n)continue
   const m=b.q.mesh,shape=new Path2D()
   for(let i=0;i<m.length;i+=9){
    const u=project([m[i],m[i+1],m[i+2]]),v=project([m[i+3],m[i+4],m[i+5]]),t=project([m[i+6],m[i+7],m[i+8]])
    if(u[2]<.2||v[2]<.2||t[2]<.2)continue
    const turn=(v[0]-u[0])*(t[1]-u[1])-(v[1]-u[1])*(t[0]-u[0]),[c,d]=turn<0?[t,v]:[v,t]
    shape.moveTo(u[0],u[1]);shape.lineTo(c[0],c[1]);shape.lineTo(d[0],d[1]);shape.closePath()
   }
   ink.save();ink.clip(veil);ink.globalAlpha=1;ink.fillStyle='#000';ink.globalCompositeOperation='destination-out';ink.fill(shape,'nonzero');ink.restore()
  }
 }
 function sightLabels(){
  const placed=[],[vx,vy]=screen(roadAt(visual))
  for(const s of sightTags){
   if(placed.some(p=>Math.abs(p[0]-s.x)<150&&Math.abs(p[1]-s.y)<26))continue
   if(s.y<(small()?118:84)+(chipText?52:0)||s.x<20||s.x>w-80)continue
   if(!BUILT.has(s.q.t)&&s.dist<90||Math.abs(s.x-vx)<130&&Math.abs(s.y-vy)<75)continue
   placed.push([s.x,s.y]);tag(ink,s.x,s.y,s.q,Math.min(1,s.fade*1.15),s.dist<900)
  }
 }
 const hexCache=new Map()
 function hex(c){
  if(!hexCache.has(c))hexCache.set(c,[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)))
  return hexCache.get(c)
 }
 const tint=(c,k)=>'rgb('+c.map(v=>Math.min(255,Math.round(v*k))).join(',')+')'
 // Overview (not driving): landmarks as pins, ravines as red edges beside the route.
 function previewMarks(){
  const list=routeDrops()
  if(list.length){
   ink.save();ink.lineCap='butt'
   for(const q of list){
    const pts=[]
    for(let m=q.a;m<=q.b+.1;m+=Math.max(6,(q.b-q.a)/40))pts.push(screen(point(a.at(Math.min(m,q.b)))))
    if(pts.length<2)continue
    ink.beginPath()
    for(let i=0;i<pts.length;i++){
     const p=pts[i],n=pts[Math.min(pts.length-1,i+1)],b=pts[Math.max(0,i-1)]
     let dx=n[0]-b[0],dy=n[1]-b[1],l=Math.hypot(dx,dy)||1
     ink.lineTo(p[0]-dy/l*7*q.s,p[1]+dx/l*7*q.s)
    }
    ink.strokeStyle=q.k>1?'#ff3b30':'#ff8a3d';ink.lineWidth=q.k>1?3.4:2.6;ink.stroke()
   }
   ink.restore()
  }
  const sightsNow=routeSights()
  const placed=[]
  for(const q of sightsNow){
   const [x,y,d]=project([q.x,q.y,height(q.x,q.y)])
   if(d<.2||x<0||x>w||y<0||y>h)continue
   const [color]=sightStyle[q.t]||sightStyle.monument
   ink.fillStyle='#0d1219';ink.beginPath();ink.arc(x,y,4.6,0,6.29);ink.fill()
   ink.fillStyle=color;ink.beginPath();ink.arc(x,y,3,0,6.29);ink.fill()
   if(placed.some(p=>Math.abs(p[0]-x)<140&&Math.abs(p[1]-y)<24)||placed.length>=6)continue
   placed.push([x,y]);tag(ink,x,y-6,q,.92,false)
  }
 }
 function hazardChip(){
  const el=$('hazard');if(!el)return
  let text='',level=0,idx=-1
  if(driving&&(mode==='play'||mode==='paused'||mode==='gps')){
   const list=routeDrops()
   for(let i=0;i<list.length;i++){
    const q=list[i]
    if(q.b<visual)continue
    if(q.a-visual>160)break
    const side=q.s>0?'a la dreta':'a l’esquerra'
    text=(q.k>1?'Barranc ':'Desnivell ')+side+' · '+q.d+' m'+(q.a>visual+8?' · en '+Math.round((q.a-visual)/10)*10+' m':'')
    level=q.k;idx=i;break
   }
  }
  if(text!==chipText){
   chipText=text;el.hidden=!text;el.dataset.level=level
   if(text)el.querySelector('span').textContent=text
  }
  if(idx>=0&&idx!==chipSeen){chipSeen=idx;if(mode==='gps'&&level>1)try{navigator.vibrate?.([90,60,90])}catch{}}
 }
 function paintPath(){
  ink.clearRect(0,0,w,h)
  const weight=small()?4.8:6.4
  if(!driving){
   ink.beginPath()
   for(let p of points)ink.lineTo(...screen(p))
   for(let [color,t] of [['#0c1826b0',weight+6],['#151a21',weight+3],[accent(),weight]]){
    ink.strokeStyle=color;ink.lineWidth=t;ink.stroke()
   }
   previewMarks();hazardChip()
   return
  }
  // Render samples are independent of timing and GPS matching.
  roadSections();sights();scenery();if(!perf.saver)houses();if(!perf.saver)verges();roadNow.forEach((leg,i)=>{paintRoad(leg);buildingsInFront(leg);treesInFront(i)});sightLabels();hazardChip()
  const y=Math.max(0,horizon-.116)
  const mist=ink.createLinearGradient(0,h*y,0,h*(y+.302))
  mist.addColorStop(0,'#fff2dc00');mist.addColorStop(.32,'#ffecce36');mist.addColorStop(.61,'#bfdded15');mist.addColorStop(1,'#cfecff00')
  ink.fillStyle=mist;ink.fillRect(0,h*y,w,h*.302)
 }
 function cue(v){
  if(driving&&(v?.m??a.len)-visual>2300)return
  const [x,y,d]=project(roadAt(v?.m??a.len))
  if(d<.2||d>6||x<0||x>w||y<0||y>h)return
  if(!driving){dot(x,y,'white',5);return}
  if(v&&v.m-visual<4)return
  if(Math.hypot(x-cx,y-cy)<Math.min(53,5.4*scale+3))return
  const side=v?.side==='esquerra'?-1:1
  ctx.save();ctx.translate(x,y)
  dot(0,0,'white',6)
  if(y>(small()?117:100)){
   ctx.strokeStyle='white';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-5);ctx.lineTo(0,-15);ctx.stroke()
   dot(0,-28,'#171b20',16)
   ctx.strokeStyle=accent();ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,-28,15,0,7);ctx.stroke()
   ctx.translate(0,-28);ctx.scale(side,1);ctx.strokeStyle='white';ctx.lineWidth=2.6;ctx.beginPath()
   if(v){
    ctx.moveTo(-6,7);ctx.lineTo(-6,1);ctx.quadraticCurveTo(-6,-3,-1,-3)
    ctx.lineTo(7,-3);ctx.lineTo(3,-7);ctx.moveTo(7,-3);ctx.lineTo(3,1)
   }else{ctx.moveTo(-5,7);ctx.lineTo(-5,-6);ctx.lineTo(6,-6);ctx.lineTo(6,0);ctx.lineTo(-5,0)}
   ctx.stroke()
  }
  ctx.restore()
 }
 function route(){
  ctx.clearRect(0,0,w,h);ctx.lineJoin=ctx.lineCap='round'
  const weight=small()?4:5.5
  if(!driving&&pos>0&&(mode==='play'||mode==='paused'||(mode==='gps'&&(lastFix?.ok||ready)))){
   ctx.beginPath()
   for(let i=0;i<points.length&&a.d[i]<=pos;i++)ctx.lineTo(...screen(points[i]))
   ctx.lineTo(...screen(point(a.at(pos))))
   ctx.lineWidth=weight+1;ctx.strokeStyle='#405161';ctx.stroke()
   ctx.lineWidth=weight*.62;ctx.strokeStyle='#98aabc';ctx.stroke()
  }
  if(mode!=='gps'||lastFix?.ok)cue(a.c[index])
  for(let id of ['from','to']){
   let [x,y]=screen(id==='from'?points[0]:points.at(-1)),el=$(id),color=id==='from'?accent():'white'
   el.hidden=driving&&(id==='from'||a.len-visual>2300||project(points.at(-1))[2]>10.9)||x<0||x>w||y<0||y>h||(fix&&Math.hypot(x-screen(fix)[0],y-screen(fix)[1])<110)
   if(el.hidden)continue
   let margin=el.offsetWidth/2+6
   if(margin*2>w-62||y<(small()?83:75)||y>h-$('profile').offsetHeight-5){
    el.hidden=true;dot(x,y,color,7);continue
   }
   const tools=document.querySelector('.tools'),top=tools.offsetTop-tools.offsetHeight/2
   const gap=y>top+12&&y<top+tools.offsetHeight+66?w-tools.offsetLeft:0
   let px=Math.max(margin,Math.min(w-margin-gap,x))
   const labelTop=y-el.offsetHeight-(small()?16:23)
   const overlaps=['status','notices','layers','compass','roadBoard'].some(key=>{
    const bar=$(key)
    if(bar.hidden)return false
    const box=bar.getBoundingClientRect(),base=road.getBoundingClientRect()
    return labelTop<box.bottom-base.top+4&&labelTop+el.offsetHeight>box.top-base.top-4&&px+margin>box.left-base.left&&px-margin<box.right-base.left
   })
   if(overlaps){el.hidden=true;dot(x,y,color,7);continue}
   if(id==='to'&&!$('from').hidden&&Math.abs(parseFloat($('from').style.top)-y)<45&&Math.abs(parseFloat($('from').style.left)-px)<margin+$('from').offsetWidth/2){
    el.hidden=true;dot(x,y,color,7);continue
   }
   el.style.left=px+'px';el.style.top=y+'px'
   ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(px,y-(small()?16:23));ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke()
   dot(x,y,color,7);dot(x,y,'#111',2)
  }
  for(const event of alerts.markers()){
   const [x,y]=screen(roadAt(event.start))
   if(driving&&event.end!=null&&event.end+70<visual)continue
   ctx.save();ctx.translate(x,y)
   ctx.fillStyle='#ffbc58';ctx.strokeStyle='#19160d';ctx.lineWidth=2
   ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(13,9);ctx.lineTo(-13,9);ctx.closePath();ctx.fill();ctx.stroke()
   ctx.fillStyle='#141714';ctx.textAlign='center';ctx.font='bold 15px Arial';ctx.fillText('!',0,6);ctx.restore()
  }
  pilot(fix,visual)
  if(!driving||mode==='paused'||performance.now()-lastProfile>180){drawProfile();lastProfile=performance.now()}
 }
 const cursor=$('pilot'),renderCar=createCarView(cursor)
 function pilot(q,m){
  if(!active||!valid||!q||!scale){cursor.hidden=true;return}
  if(cursor.hidden)cursor.hidden=false
  const [x,y]=screen(matched(q,m))
  if(x < -100||x>w+100||y < -100||y>h+100){cursor.hidden=true;return}
  let rotation=0
  const arrow=(mode==='gps'&&lastFix?.ok)||mode==='paused'||mode==='play'
  if(arrow){
   const [u,v]=screen(roadAt(m-7)),[b,c]=screen(roadAt(m+9))
   rotation=Math.atan2(c-v,b-u)+Math.PI/2
  }
  cursor.classList.toggle('heading',!!arrow)
  cursor.classList.add('solid')
  {
   const back=roadAt(m-6),front=roadAt(m+6)
   const yaw=angle+Math.atan2(front[0]-back[0],back[1]-front[1])
   const grade=(front[2]-back[2])/Math.max(2,Math.min(6,m)+Math.min(6,a.len-m))
   const pitch=driving?Math.max(.115,Math.min(.935,tilt+cos*Math.cos(yaw)*grade)):tilt
   const size=driving?Math.min(168,Math.max(63,18.15*scale),h*.403):61
   const bike=isBike(rideMode)
   let lean=0
   if(bike&&driving){
    // Lean into the bend: the change of heading over the next metres, as at a calm pace.
    const h=(u,v)=>{const p=roadAt(u),q=roadAt(v);return Math.atan2(q[1]-p[1],q[0]-p[0])}
    const turn=h(m+3,m+15)-h(m-15,m-3)
    lean=Math.max(-.58,Math.min(.58,Math.atan2(Math.sin(turn),Math.cos(turn))*(rideMode==='moto'?.95:.6)))
   }
   renderCar(rideMode==='four'||bike?rideMode:document.body.dataset.car||'yaris',yaw,pitch,size,lean)
   cursor.style.setProperty('--shadowW',Math.round(size*(bike?.2:.358))+'px')
   cursor.style.setProperty('--shadowA',rotation+'rad')
   cursor.style.transform='translate3d('+x+'px,'+(y-size*.063)+'px,0)'
  }
 }
 function glide(m){
  if(!active||!valid||!fix)return
  visual=m;fix=point(a.at(m))
  if(follow){
   center=fix
   if(gpu||performance.now()-lastCpu>37)request(true)
  }else if(!follow)pilot(fix,m)
 }
 function drawProfile(){
  let W=chart.clientWidth,B=chart.clientHeight
  let t=point(a.at(pos))[2]
  $('height').textContent=(mode!=='gps'||lastFix?.ok?Math.round(t)+' m  /  ':'')+'màx. '+Math.round(high)+' m'
  if(!B)return
  let f=chart.getContext('2d');if(chart.width!==Math.round(W*pixel)||chart.height!==Math.round(B*pixel)){chart.width=Math.round(W*pixel);chart.height=Math.round(B*pixel)}
  f.setTransform(pixel,0,0,pixel,0,0);f.clearRect(0,0,W,B);f.lineWidth=1
  let y=t=>B-5-(B-11)*(t-low)/Math.max(1,high-low),x=pos/a.len*(W-10)+5
  let grad=f.createLinearGradient(0,0,0,B)
  grad.addColorStop(0,accent()+'59');grad.addColorStop(1,accent()+'04')
  f.strokeStyle='#ffffff21';f.setLineDash([3,5])
  for(let i=0;i<=4;i++){let p=5+i*(W-10)/4;f.beginPath();f.moveTo(p,0);f.lineTo(p,B);f.stroke()}
  f.setLineDash([]);f.beginPath();profile.forEach((v,i)=>f.lineTo(5+(W-10)*i/300,y(v)))
  f.strokeStyle=accent();f.lineWidth=1.8;f.stroke();f.lineTo(W-5,B);f.lineTo(5,B);f.fillStyle=grad;f.fill()
  for(const q of routeDrops()){f.fillStyle=q.k>1?'#ff3b30':'#ff8a3d';f.fillRect(5+(W-10)*q.a/a.len,B-3,Math.max(2,(W-10)*(q.b-q.a)/a.len),3)}
  if(mode!=='gps'||lastFix?.ok){
   if(pos>0){
    f.fillStyle='#11151bc2';f.fillRect(0,0,x,B)
    f.fillStyle='#ffd137';f.fillRect(x-1,0,2,B)
   }
   f.fillStyle='white';f.beginPath();f.arc(x,y(t),4,0,7);f.fill()
  }
 }
 let lastCpu=0
 function request(background=false){
  if(!active||!valid)return
  dirty ||= background
  if(!frame)frame=requestAnimationFrame(ts=>{
   frame=0;if(!active||!valid||!road.clientWidth||!road.clientHeight)return
   const start=performance.now()
   // Draw at the screen's rate (60/90/120 Hz), or 30 fps in battery saver.
   if(!perf.due(start)){request(dirty);return}
   if(dirty){
    // Give the browser an opportunity to start the audio device first.
    if(mode==='play'&&waitingForVoice()&&start-lastCpu<145){request(true);return}
    camera();terrain();paintPath();dirty=false;lastCpu=performance.now()
    route()
    if(driving&&(mode==='play'||mode==='gps'))perf.frame(start,performance.now()-start,ts)
    return
   }
   route()
  })
 }
 function move(q,reset,m=pos){
  visual=m
  fix=point(q)
  if(!valid)return
  const outside=!inside(fix)
  $('relief').disabled=outside
  if(!active&&preference&&!outside){switchView(true);fitScene()}
  if(!active)return
  if(outside){switchView(false);return}
  if(reset){abandonFrame();locked=true;manual=false;zoomDrive=1;fixedTilt=refTilt()}
  if(follow){
   if(reset)z=1
   center=fix;request(true)
  }else request()
 }
 function interactive(){
  coarse=true;request(true);clearTimeout(refine);refine=setTimeout(()=>{coarse=false;request(true)},140)
 }
 function zoom(factor){
  if(!Number.isFinite(factor)||factor<=0)return
  if(!active)return map.setZoom(map.getZoom()+Math.log2(factor))
  if(driving){zoomDrive=Math.max(.38,Math.min(2.3,zoomDrive*factor));interactive();return}
  if(!manual&&center&&follow)z=Math.max(z,Math.min(w,h)/1600/(scale/z))
  manual=true;z=Math.min(40,Math.max(.55,z*factor));interactive()
 }
 const fingers=new Map()
 // A tap, or the last finger lifting after a pinch, should not unlock
 // the compass. Start a new drag only after deliberate movement.
 let pinching=false,dragging=false
 road.onpointerdown=e=>{
  if(e.pointerType==='mouse'&&e.button!==0)return
  road.setPointerCapture(e.pointerId)
  if(!fingers.size)pinching=dragging=false
  fingers.set(e.pointerId,e)
  if(fingers.size>1)pinching=true
 }
 road.onpointerup=road.onpointercancel=road.onlostpointercapture=e=>fingers.delete(e.pointerId)
 road.onpointermove=e=>{
  const prev=fingers.get(e.pointerId)
  if(!prev)return
  if(pinching){
   fingers.set(e.pointerId,e)
   if(fingers.size!==2)return
   const other=[...fingers.values()].find(p=>p.pointerId!==e.pointerId)
   const d=p=>Math.hypot(p.clientX-other.clientX,p.clientY-other.clientY)
   const from=d(prev),to=d(e)
   if(Math.min(from,to)>10)zoom(to/from)
   return
  }
  const dx=e.clientX-prev.clientX,dy=e.clientY-prev.clientY
  if(!dragging&&Math.hypot(dx,dy)<5)return
  dragging=true;fingers.set(e.pointerId,e)
  if(locked&&driving)fixedTilt=tilt
  locked=false
  angle+=dx*.009
  if(driving)fixedTilt=Math.min(.91,Math.max(.225,fixedTilt-dy*.003))
  else tilt=Math.min(.94,Math.max(.34,tilt-dy*.003))
  interactive()
 }
 road.onwheel=e=>{e.preventDefault();zoom(Math.exp(-e.deltaY*.0015))}
 chart.onpointerdown=e=>{if(mode!=='gps'){chart.setPointerCapture(e.pointerId);chart.onpointermove(e)}}
 chart.onpointermove=e=>{if(mode!=='gps'&&chart.hasPointerCapture(e.pointerId))seek(Math.min(1,Math.max(0,(e.offsetX-5)/(chart.clientWidth-10)))*a.len)}
 $('flat').onclick=()=>{preference=false;switchView(false)}
 $('relief').onclick=()=>{if(!valid)return;preference=true;switchView(true);if(follow&&fix){center=fix;request(true)}else fitScene()}
 $('compass').onclick=()=>{
  locked=!!(driving&&!locked&&angle===0)
  angle=0;abandonFrame();request(true)
 }
 new ResizeObserver(()=>{if(!manual&&!center&&active&&valid)fitScene();else request(true)}).observe(road)
 $('relief').disabled=true
 return {load,tile,setup,shade,move,glide,zoom,fit:fitScene,detail:()=>fineState+' · '+($('scene').dataset.engine||'?'),restore(){abandonFrame();visual=0;fix=center=null;$('relief').disabled=!valid;if(valid&&preference)switchView(true)},refresh:()=>request(),refine:()=>{abandonFrame();request(true)},clear(){abandonFrame();visual=0;fix=null;center=null;$('relief').disabled=!valid;request(true)},fail(){failed=true;valid=false;$('relief').disabled=true;switchView(false)}}
}
