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
  try{gpu=landscape(ground,H,light,lost,{on:()=>!!fine,height,light:lightAt})}catch{lost()}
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
 function screen(p){
  const [x,y,d]=project(p)
  return d<.12?[-1000,-1000]:[x,y]
 }
 function camera(){
  w=road.clientWidth;h=road.clientHeight
  const moving=mode==='play'||mode==='gps'
  pixel=Math.min(perf.saver?1:devicePixelRatio,2,Math.sqrt((moving?1150000:2200000)/(w*h)))*(moving?perf.scale:Math.max(.8,perf.scale))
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
   cos=Math.sqrt(1-tilt*tilt);vertical=cos
   if(!sky)sky=makeSky()
   origin=matched(center,visual)
   cy=h*(short?.733:wide?.675:.722)
   const focal=short?1.153:wide?1.105:1.04
   horizon=cy/h-focal*tilt/cos
   sky.style.height=Math.max(9,100*horizon+7)+'%'
   sky.style.transform='translateX('+Math.round(Math.sin(angle)*11)+'%)'
   scale=Math.min(11.25,Math.max(3,Math.min(w,h)/(wide?63:44)))*zoomDrive
   inv=scale/(h*focal)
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
  if(gpu){gpu.draw(view,texture);return}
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
 const crowns=[],forestCells=new Map(),routeCells=new Set()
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
  stroke(80,176,80+tilt,58,8,'#312a20')
  stroke(78,176,78+tilt,58,2,'#907357')
  if(!shrub)for(let k=0;k<8;k++){
   const j=114+12*rnd(),dx=(k%2?1:-1)*rnd()*45
   stroke(80+tilt*.46,j,80+dx,j-rnd()*44,2.1,'#443a2d')
  }
  const clusters=[]
  for(let j=0;j<(fir?84:60);j++){
   const h=rnd(),t=j*2.3999,span=fir?(7+46*h):54*Math.sqrt(1-(2*h-1)**2)
   let x=80+tilt*(1-h)+Math.cos(t)*span*(.54+.46*rnd()),y=fir?23+127*h:28+h*(oak?111:65)
   if(shrub)y=94+h*70
   const r=fir?5+h*7.5:9+rnd()*15
   if(!fir&&j%3===0)stroke(80,shrub?172:140,x,y,3,'#392c21')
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
  veil.addColorStop(0,'#ffecdb00');veil.addColorStop(.79,'#ffefd299');veil.addColorStop(1,'#b3c9df')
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
    if((v>>>20)%4!==0)terrain.push([d,u,h0,k*(2.5+f*3.1),b,false])
    if(((v>>>17)&7)<3){
     const n=side*(dist+1.6+f*5.8),z=[p[0]+nx*n,p[1]+ny*n,p[2]]
     z[2]=Math.min(p[2]+2.7,Math.max(p[2]-1.7,height(z[0],z[1])))
     const [a,b,r]=project(z)
     if(r>.32)terrain.push([r,a,b,k*(4+f*6.7),12+((v>>>24)&3),true])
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
   if(routeCells.has(keyFor(Math.floor(x*6),Math.floor(y*6))))continue
   if(clearings.some(c=>Math.abs(c[0]-x)<.55&&Math.abs(c[1]-y)<.55&&Math.hypot(c[0]-x,c[1]-y)*unit<c[2]))continue
   const e=height(x,y)
   if(e<2||e>2270)continue
   const shrub=(grass&&r()<.49)||e>1980||r()<.104
   const type=shrub?3:e>1150||r()<.14?0:r()>.43?1:2
   const size=shrub?4+r()*6:type===2?10+r()*7:13+r()*10
   list.push([x,y,e,size,type*4+(r()*4|0),r()])
  }
  if(forestCells.size>1550)forestCells.delete(forestCells.keys().next().value)
  forestCells.set(key,list);return list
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
    const opacity=Math.min(1,(spread-depth)/(spread*.56))*(1-.67*sat((depth/spread-p[5]*.52)/.36))
    if(opacity>.044)trees.push([u,v,size,opacity,p[4],depth])
   }
  }
  trees.sort((a,b)=>b[5]-a[5])
  ink.save()
  const cut=Math.max(0,trees.length-Math.min(perf.trees,gpu||mode==='paused'?1580:1040))
  let job=0
  for(let j=cut;j<trees.length;j++){
   const [x,y,s,o,k,dep]=trees[j]
   while(job<sightJobs.length&&sightJobs[job].depth>dep){ink.globalAlpha=1;sightJobs[job++].draw()}
   ink.globalAlpha=o
   if(s>18){
    ink.drawImage(shadeTree(),x-.49*s,y-.148*s,1.415*s,.37*s)
   }
   ink.drawImage(crown(k),x-s*.46,y-s*.96,s*.92,s*1.07)
  }
  ink.globalAlpha=1
  while(job<sightJobs.length)sightJobs[job++].draw()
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
 function buildRoad(){
  spine=[];forestCells.clear();routeCells.clear()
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
  for(let i=0;i<samples.length;i++){
   const p=samples[i],b=samples[Math.max(0,i-1)],f=samples[Math.min(samples.length-1,i+1)]
   const x=f[0]-b[0],y=f[1]-b[1],l=Math.max(.00001,Math.hypot(x,y))
   const ix=Math.floor(p[0]*6),iy=Math.floor(p[1]*6)
   for(let j=iy-1;j<=iy+1;j++)for(let k=ix-1;k<=ix+1;k++)routeCells.add(keyFor(k,j))
   const m=i===samples.length-2?(.5*(a.len+Math.floor((a.len-.00001)/6)*6)):Math.min(i*3,a.len)
   spine.push({p,m,nx:-y/l/unit,ny:x/l/unit})
  }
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
  }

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
  if(isTrail())return rideMode==='enduro'?4.9:5.8
  const ref=(r?.ref||'').toUpperCase()
  if(/^(N|A|AP|C)-\d{1,3}$/.test(ref)&&!/^C-\d{3}/.test(ref))return 7.45
  if(/^(B|GI|T|L)-\d{3}$/.test(ref))return 6.75
  if(/^(BV|BP|GIV|GIP|TV|TP|LV|LP)-\d+/.test(ref)||ref==='')return 6.1
  return 6.75
 }
 function paintRoad(){
  const trail=isTrail(),start=Math.max(0,Math.floor((visual-235)/3)),stop=Math.min(spine.length,Math.ceil((visual+660)/3))
  const half=roadHalf(),f=half/7.45
  const sections=[]
  let run=null
  for(let i=start;i<stop;i++){
   const {p,nx,ny,m,bend}=spine[i],a=project(p)
   const [x,y,d]=a
   if(d<.225||d>7.8||x< -220||x>w+220||y>h+235||y< -40){run=null;continue}
   if(!run){run=[];sections.push(run)}
   const k=scale/d,camber=spine[i].camber
   // Exact perspective for an entire banked cross section. Denominator
   // changes across the road in bends and when the driver orbits the view.
   const du=(C*nx-S*ny)*unit,dv=(S*nx+C*ny)*unit
   const dd=-inv*(dv*cos+camber*tilt)
   const dx=du*k-(x-cx)*dd/d,dy=(dv*tilt-vertical*camber)*k-(y-cy)*dd/d
   run.push({x,y,d,m,bend,k,i,dx,dy,dr:dd/d})
  }
  ink.save()
  function offset(p,r,z=0){
   const f=inv*tilt*z/p.d
   const den=1+r*p.dr-f
   return [p.x+(p.dx*r+(p.x-cx)*f)/Math.max(.15,den),p.y+(p.dy*r+(p.y-cy)*f-vertical*p.k*z)/Math.max(.15,den)]
  }
  // Edge coordinates shared by asphalt, shoulders, lane markings and verges.
  function band(left,right,color){
   const shape=new Path2D()
   for(const line of sections){
    if(line.length<2)continue
    for(let i=0;i<line.length;i++){
     const {x,y,dx,dy,dr}=line[i],r=left/Math.max(.15,1+dr*left)
     if(i===0)shape.moveTo(x+dx*r,y+dy*r)
     else shape.lineTo(x+dx*r,y+dy*r)
    }
    for(let i=line.length-1;i>=0;i--){
     const {x,y,dx,dy,dr}=line[i],r=right/Math.max(.15,1+dr*right)
     shape.lineTo(x+dx*r,y+dy*r)
    }
    shape.closePath()
   }
   ink.fillStyle=color;ink.fill(shape)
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
   if(Math.max(a,b)<.94)continue
   const x=(half+1.79)*side
   const raw=t=>.79+Math.min(4.4,Math.max(0,t-.94)*.902)
   const highA=sat((a-.94)*1.34)*raw(a),highB=sat((b-.94)*1.34)*raw(b)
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
    if(p.i%3===0)ink.drawImage(crown(12+(p.i%4)),D[0]-.57*l,D[1]-l*1.1,l*1.24,l*1.32)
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
    band(s*1.17,s*3.61,'#5b2c1357')
    band(s*1.75,s*2.46,'#ddae74a1')
    band(s*3.53,s*4.28,'#603d2175')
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
  for(const line of sections)for(const {x,y,k,dx,dy,i} of line){
   if(!tex||perf.lite||k<1.35||i%4!==0)continue
   const {p,nx,ny}=spine[i]
   const u=(p[0]-texture.ox-nx*20)*2048/texture.extent,v=(p[1]-texture.oy-ny*20)*2048/texture.extent
   const j=4*((u|0)+2048*(v|0))
   if(tex[j+1]-tex[j]<14)continue
   const f=Math.sin(i*81.3)
   if(f<-.44)continue
   ink.save();ink.translate(x-dx*5,y-dy*5)
   ink.scale(k,k*.48);ink.rotate(.37*f)
   ink.globalAlpha=tex[j+1]-tex[j]>34?.78:.45
   ink.drawImage(leafShadow,-13,-10,24,18);ink.restore()
  }
  // Gold navigation thread over the lane markings. Leave the asphalt behind the car visible.
  const strokes=[]
  for(const line of sections){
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
   const r=side*(half+1.03),k=p.k,index=p.i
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
  if(routeDrops().length)for(const [p,q] of sorted)for(const side of [-1,1]){
   const lvl=dropAt(p.m,side)
   if(!lvl||!dropAt(q.m,side))continue
   const e=side*(half+(trail?.45:1.62)),k=p.k,band=side*(lvl>1?2.6:1.8)
   const g=[offset(p,e),offset(q,e),offset(q,e+band),offset(p,e+band)]
   const fill=ink.createLinearGradient(g[0][0],g[0][1],g[3][0],g[3][1])
   fill.addColorStop(0,lvl>1?'#ff2d2d5e':'#ff6a2d48');fill.addColorStop(1,'#ff2d2d00')
   facet(...g,fill)
   const inner=e-side*.42
   facet(offset(p,inner,.12),offset(q,inner,.12),offset(q,e,.12),offset(p,e,.12),(p.i>>1)%2?'#f6f3ea':'#e0262b')
   if(p.i%4===0&&k>1.05){
    lines(offset(p,e),offset(p,e,1.05),'#1d232b',Math.max(1.2,k*.3))
    lines(offset(p,e,.55),offset(p,e,1.0),lvl>1?'#ff3030':'#ff7a30',Math.max(1,k*.24))
   }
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
 const SHOW_SIGHTS=false
 let dropsFor=null,drops=[],sightsFor=null,sightList=[],chipText='',chipSeen=-1,labelFont='',sightJobs=[],sightTags=[]
 function routeDrops(){
  if(dropsFor===a)return drops
  dropsFor=a;chipSeen=-1;chipText=''
  const list=r&&r.ref!=='GPX'&&(typeof ravines!=='undefined'&&ravines[r.name])||[]
  drops=list.map(q=>rev?{s:-q.s,a:(1-q.b)*a.len,b:(1-q.a)*a.len,k:q.k,d:q.d}:{s:q.s,a:q.a*a.len,b:q.b*a.len,k:q.k,d:q.d}).sort((p,q)=>p.a-q.a)
  return drops
 }
 function dropAt(m,side){
  let k=0
  for(const q of routeDrops()){if(q.a>m+3)break;if(q.s===side&&m>=q.a-3&&m<=q.b+3&&q.k>k)k=q.k}
  return k
 }
 function routeSights(){
  if(sightsFor===a)return sightList
  sightsFor=a
  if(!SHOW_SIGHTS){sightList=[];clearings=[];return sightList}
  const list=r&&r.ref!=='GPX'&&(typeof landmarks!=='undefined'&&landmarks[r.name])||[]
  sightList=list.map(q=>{const [x,y]=xy([q.lat,q.lon]);return {...q,x,y}})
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
 // Models in metres: footprint rings around the landmark, oriented east-west.
 function shapes(t){
  const box=(x0,y0,x1,y1,z0,z1,c,roof)=>({ring:[[x0,y0],[x1,y0],[x1,y1],[x0,y1]],z0,z1,c,roof})
  const oct=(cx,cy,R,z0,z1,c,roof)=>({ring:Array.from({length:8},(_,i)=>[cx+R*Math.cos(i*.785+.39),cy+R*Math.sin(i*.785+.39)]),z0,z1,c,roof})
  const stone='#dccdb0',ochre='#e2c597',roof='#b0603f'
  if(t==='church')return [box(-11,-5,9,5,0,9,stone,['gable',4.5,roof]),box(-16,-3,-11,3,0,7,stone,['gable',3,roof]),box(9,-3.2,15.4,3.2,0,23,ochre,['pyramid',5,roof])]
  if(t==='sanctuary')return [box(-16,-7,12,7,0,12,stone,['gable',5.5,roof]),box(12,-4,20,4,0,30,ochre,['pyramid',6,roof]),box(-14,7,6,19,0,10,'#d9ccb0',['gable',4,roof])]
  if(t==='chapel')return [box(-6,-3.5,6,3.5,0,6,'#ded3bb',['gable',3,roof]),box(5.4,-2.4,6.4,2.4,0,10.5,'#ded3bb',['flat'])]
  if(t==='castle')return [box(-14,-14,14,-11,0,9,stone,['crenel']),box(-14,11,14,14,0,9,stone,['crenel']),box(-14,-11,-11,11,0,9,stone,['crenel']),box(11,-11,14,11,0,9,stone,['crenel']),oct(0,0,6.5,0,22,ochre,['crenel']),oct(13,13,3.6,0,13,stone,['crenel']),oct(-13,-13,3.6,0,13,stone,['crenel'])]
  if(t==='ruins')return [box(-8,-6,8,-4.5,0,4.5,'#b7a588',['flat']),box(-8,-4.5,-6.5,5,0,6.5,'#b7a588',['flat']),box(3,3.5,8,5,0,3,'#b7a588',['flat'])]
  if(t==='hut')return [box(-5,-3.5,5,3.5,0,3.2,'#cfc6b3',['gable',2.6,'#c0392b'])]
  if(t==='peak')return [box(-1.6,-1.6,1.6,1.6,0,1.6,'#9a9488',['flat']),box(-.18,-.18,.18,.18,1.6,6.2,'#3b3f45',['flat']),box(-1.3,-.15,1.3,.15,4.6,5,'#3b3f45',['flat'])]
  if(t==='pass'||t==='viewpoint')return [box(-.12,-.12,.12,.12,0,2.4,'#4a4f57',['flat']),box(-1.1,-.06,1.1,.06,2.1,2.9,t==='pass'?'#f4f1e8':'#ffd137',['flat'])]
  return []
 }
 function sights(){
  sightJobs=[];sightTags=[]
  const list=routeSights()
  if(!list.length||!driving)return
  const car=roadPose(visual).p,eye=car[2]+38,shown=[]
  const sun=[-.62,.48,.62]
  for(const q of list){
   const dx=(q.x-car[0])*unit,dy=(q.y-car[1])*unit,dist=Math.hypot(dx,dy)
   if(dist>(q.t==='peak'||q.t==='lake'?4200:2600))continue
   const e=height(q.x,q.y),[u,v,d]=project([q.x,q.y,e])
   if(d<.3||u<-200||u>w+200||v< -120||v>h+120)continue
   // Hidden behind a ridge between the car and the landmark?
   let hidden=false
   for(let i=1;i<14&&!hidden;i++){
    const f=i/14,x=car[0]+(q.x-car[0])*f,y=car[1]+(q.y-car[1])*f
    if(height(x,y)>eye+(e+12-eye)*f+3)hidden=true
   }
   if(hidden)continue
   q.e??=null
   const parts=dist<1800?shapes(q.t):[],faces=[]
   for(const part of parts){
    const ring=part.ring.map(([mx,my])=>[q.x+mx/unit,q.y-my/unit])
    const base=ring.map(([x,y])=>project([x,y,e-2+part.z0]))
    const top=ring.map(([x,y])=>project([x,y,e+part.z1]))
    if(base.some(p=>p[2]<.2))continue
    const col=hex(part.c)
    for(let i=0;i<ring.length;i++){
     const j=(i+1)%ring.length,A=base[i],B=base[j]
     if((B[0]-A[0])*(top[i][1]-A[1])-(B[1]-A[1])*(top[i][0]-A[0])>0)continue
     const ex=part.ring[j][0]-part.ring[i][0],ey=part.ring[j][1]-part.ring[i][1],l=Math.hypot(ex,ey)||1
     const lit=.52+.5*Math.max(0,(ey*sun[0]-ex*sun[1])/l)
     faces.push([(A[2]+B[2])/2,[A,B,top[j],top[i]],tint(col,lit)])
    }
    const [kind,rise,rc]=part.roof
    const cx=part.ring.reduce((s,p)=>s+p[0],0)/ring.length,cy=part.ring.reduce((s,p)=>s+p[1],0)/ring.length
    if(kind==='pyramid'){
     const apex=project([q.x+cx/unit,q.y-cy/unit,e+part.z1+rise])
     for(let i=0;i<ring.length;i++){const j=(i+1)%ring.length;faces.push([(top[i][2]+top[j][2])/2-.001,[top[i],top[j],apex],tint(hex(rc),.62+.38*((i%2)?.3:1))])}
    }else if(kind==='gable'){
     const [p0,p1,p2,p3]=part.ring,mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2]
     const long=Math.abs(p1[0]-p0[0])>=Math.abs(p2[1]-p1[1])
     const r1=long?mid(p0,p3):mid(p0,p1),r2=long?mid(p1,p2):mid(p3,p2)
     const R=[r1,r2].map(([mx,my])=>project([q.x+mx/unit,q.y-my/unit,e+part.z1+rise]))
     const T=top
     const slopes=long?[[T[0],T[1],R[1],R[0]],[T[3],T[2],R[1],R[0]]]:[[T[0],T[3],R[1],R[0]],[T[1],T[2],R[1],R[0]]]
     slopes.forEach((f,i)=>faces.push([(f[0][2]+f[1][2])/2-.002,f,tint(hex(rc),i?.62:.95)]))
    }else{
     faces.push([Math.min(...top.map(p=>p[2]))-.003,top,tint(col,.9)])
     if(kind==='crenel'&&dist<900)for(let i=0;i<ring.length;i++){
      const t1=top[i],t2=top[(i+1)%ring.length],k=scale/Math.max(.2,t1[2])
      for(let s=.15;s<.95;s+=.3)faces.push([t1[2]-.004,[[t1[0]+(t2[0]-t1[0])*s,t1[1]+(t2[1]-t1[1])*s],[t1[0]+(t2[0]-t1[0])*(s+.15),t1[1]+(t2[1]-t1[1])*(s+.15)],[t1[0]+(t2[0]-t1[0])*(s+.15),t1[1]+(t2[1]-t1[1])*(s+.15)-k*1.1],[t1[0]+(t2[0]-t1[0])*s,t1[1]+(t2[1]-t1[1])*s-k*1.1]],tint(col,.8)])
     }
    }
   }
   faces.sort((p,q)=>q[0]-p[0])
   const fade=Math.max(.15,Math.min(1,(2600-dist)/900))
   const depth=-(S*(q.x-origin[0])+C*(q.y-origin[1]))*unit
   if(parts.length)sightJobs.push({depth,draw(){
    ink.save();ink.globalAlpha=fade
    const k=scale/d;ink.fillStyle='#06121c38';ink.beginPath();ink.ellipse(u+k*3,v+k*1.2,k*17,k*6,0,0,6.29);ink.fill()
    for(const [,pts,c] of faces){ink.beginPath();for(const p of pts)ink.lineTo(p[0],p[1]);ink.closePath();ink.fillStyle=c;ink.fill();ink.strokeStyle='#2b241c30';ink.lineWidth=.6;ink.stroke()}
    ink.restore()
   }})
   const crest=parts.length?Math.max(...parts.map(p=>p.z1+(p.roof[1]>0?p.roof[1]:0))):0
   const [lx,ly]=project([q.x,q.y,e+crest+4])
   shown.push({q,x:lx,y:ly-6,dist,fade})
  }
  shown.sort((p,q)=>p.dist-q.dist)
  sightJobs.sort((p,q)=>q.depth-p.depth)
  sightTags=shown.slice(0,small()?2:3)
 }
 function sightLabels(){
  const placed=[]
  for(const s of sightTags){
   if(placed.some(p=>Math.abs(p[0]-s.x)<150&&Math.abs(p[1]-s.y)<26))continue
   placed.push([s.x,s.y]);tag(ink,s.x,Math.max(30,s.y),s.q,Math.min(1,s.fade*1.15),s.dist<900)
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
  sights();scenery();if(!perf.saver)houses();if(!perf.saver)verges();paintRoad();sightLabels();hazardChip()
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
  const solid=rideMode==='car'||rideMode==='rally'||rideMode==='four'
  cursor.classList.toggle('solid',solid)
  if(solid){
   const back=roadAt(m-6),front=roadAt(m+6)
   const yaw=angle+Math.atan2(front[0]-back[0],back[1]-front[1])
   const grade=(front[2]-back[2])/Math.max(2,Math.min(6,m)+Math.min(6,a.len-m))
   const pitch=driving?Math.max(.115,Math.min(.935,tilt+cos*Math.cos(yaw)*grade)):tilt
   const size=driving?Math.min(168,Math.max(63,18.15*scale),h*.403):61
   renderCar(rideMode==='four'?'four':document.body.dataset.car||'yaris',yaw,pitch,size)
   cursor.style.setProperty('--shadowW',Math.round(size*.358)+'px')
   cursor.style.setProperty('--shadowA',rotation+'rad')
   cursor.style.transform='translate3d('+x+'px,'+(y-size*.063)+'px,0)'
   return
  }
  cursor.style.transform='translate3d('+x+'px,'+y+'px,0) rotate('+rotation+'rad)'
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
