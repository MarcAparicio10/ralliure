// Cada solicitud y cada sesión tienen identidad propia. Las respuestas viejas se descartan.
const opts={enableHighAccuracy:true,maximumAge:0,timeout:10000}
let matcher,probeTimer,accuracyRing
function clearAccuracy(){
 accuracyRing?.remove();accuracyRing=null
}
function showAccuracy(q,acc,weak){
 if(typeof L==='undefined')return
 const color=weak?'#ffb03d':'#73dbff'
 if(!accuracyRing)accuracyRing=L.circle(q,{interactive:false,radius:acc,fillOpacity:.14,opacity:.88,weight:1.75}).addTo(map)
 accuracyRing.setLatLng(q).setRadius(acc).setStyle({color,fillColor:color})
}

let serial=0,oneShot=0,countdown,ready=false,current,lock,stamp=0,peak=0,reason=''
function fresh(f){
 const c=f?.coords,age=Date.now()-f?.timestamp
 return c&&Number.isFinite(c.latitude)&&Math.abs(c.latitude)<85&&Number.isFinite(c.longitude)&&Math.abs(c.longitude)<=180&&
  Number.isFinite(c.accuracy)&&c.accuracy>0&&c.accuracy<=20&&age>=-1000&&age<=5000
}
async function keepAwake(){
 if(mode!=='gps'||document.hidden||lock||!navigator.wakeLock)return
 const token=serial
 try{
  const w=await navigator.wakeLock.request('screen')
  if(mode!=='gps'||token!==serial||document.hidden||lock){await w.release();return}
  lock=w;w.addEventListener('release',()=>{if(lock===w)lock=null})
 }catch{}
}
function resetLive(){
 stopGlide();matcher=null;clearTimeout(probeTimer);clearAccuracy()
 serial++;oneShot++;stamp=0;reason='';delete $('status').dataset.quality
 clearInterval(countdown);clearTimeout(stale);countdown=null;ready=false;current=lastFix=null
 if(watch!=null)navigator.geolocation?.clearWatch(watch)
 watch=null
 lock?.release().catch(()=>{});lock=null
}
function suspend(message,drop=true){
 $('correctDirection').hidden=true
 stopGlide();matcher?.reset()
 $('status').dataset.quality='lost'
 clearInterval(countdown);countdown=null;ready=false;current=lastFix=null
 if(drop){marker?.remove();marker=null;clearAccuracy();terrain.clear()}
 if(typeof flatProgress==='function')flatProgress(0)
 if(reason!==message){hush();reason=message}
 if(typeof guidance!=='undefined')guidance.show(0,true)
 terrain.refresh();focusCurve?.setStyle({opacity:0,fillOpacity:0})
 status(message);$('next').textContent='Copilot en espera';$('count').textContent=''
 $('meters').textContent='—';$('desc').textContent=message;$('desc').className='long'
 $('coach').hidden=true;$('arrow').innerHTML='';$('difficulty').hidden=true
 chrono.invalidate(message);lastDrawn=null;progress(false);alerts.paint()
}
function beginCheck(){
 let left=3
 const tick=()=>{
  if(!current||mode!=='gps')return
  if(Date.now()-current.time>4500)return suspend('Sense senyal GPS')
  if(!left){
   clearInterval(countdown);countdown=null;ready=true
   // The start gate must not count any part of the countdown.
   chrono.arm?.(Date.now())
   track();if(mode==='gps')startVoice(peak,'Copilot a punt');return
  }
  status('GPS connectat · ±'+current.acc+' m')
  $('next').textContent='Activant el copilot';$('meters').className='';$('meters').textContent=String(left)
  $('desc').textContent='GPS connectat';talk(String(left));left--
 }
 countdown=setInterval(tick,1000);tick()
}
function finishGPS(){
 const show=chrono.finish()
 select(r,rev);show()
 status(!chrono.saved?'No s’ha pogut desar':chrono.valid?'Temps desat':'Sessió parcial desada')
 talk('Fi del tram')
}
function track(){
 const {n,acc,time,speed}=current
 const reliable=acc<=12&&(n.err??0)<=12
 const sample=m=>{if(reliable)chrono.sample(m,time,speed,acc)}
 if(!lastFix){
  const returning=chrono.progress>0&&chrono.progress<a.len-10
  peak=n.m;lastFix=n;sample(peak)
  if(returning&&reliable&&peak>=a.len-10)return finishGPS()
  status('GPS connectat · ±'+acc+' m')
  $('next').textContent='Al tram';$('meters').className='waiting';$('desc').className='long'
  $('meters').textContent='GPS a punt';$('desc').textContent='Esperant moviment per confirmar el sentit'
  return
 }
 const margin=Math.max(6,Math.min(20,speed==null?acc*1.55:acc))
 if(n.m<peak-Math.max(14,margin))return suspend('Comprova el sentit')
 const crossed=lastFix.m<=10&&n.m>10&&speed>=1.5&&n.m-lastFix.m>=Math.min(4,acc)
 if(!lastFix.ok&&!crossed&&(n.still||n.m<lastFix.m+margin)){
  status('GPS connectat · ±'+acc+' m')
  if(n.m<=10)sample(n.m)
  return
 }
 // No vuelvas a anunciar una curva por pequeñas oscilaciones del receptor.
 peak=Math.max(peak,n.m);n.ok=true;lastFix=n
 status('En directe · GPS ±'+acc+' m')
 focusCurve.setStyle({opacity:1,fillOpacity:1})
 if(reliable)sample(n.m)
 if(reliable&&n.m>=a.len-10)return finishGPS()
 update(peak,reliable)
}
function watchRoute(){
 matcher=new RoadMatcher(a)
 const token=serial
 const active=()=>mode==='gps'&&serial===token&&!document.hidden
 // Coalesced or stalled watches get one independent request. Never accept
 // it after a newer fix, a route change, permission denial or a hidden page.
 let pending=false,outage=0
 const recover=()=>{
  if(pending||!active()||!navigator.geolocation?.getCurrentPosition)return
  pending=true
  const at=stamp,epoch=outage
  try{
   navigator.geolocation.getCurrentPosition(f=>{
    pending=false
    if(active()&&epoch===outage&&at===stamp&&fresh(f))receive(f)
   },()=>{pending=false},opts)
  }catch{pending=false}
 }
 function arm(){
  clearTimeout(probeTimer)
  probeTimer=setTimeout(recover,3200)
 }
 const error=e=>{
  if(!active())return
  outage++;clearTimeout(stale)
  if(e.code===1){chrono.invalidate('Permís GPS denegat');select(r,rev);status('Permet l’accés a la ubicació al navegador');window.gpsBlocked?.()}
  else {suspend('Cercant senyal GPS…');arm()}
 }
 const receive=f=>{
  if(!active()||!f||!Number.isFinite(f.timestamp)||f.timestamp<=stamp)return
  // Old/future callbacks cannot reset the watchdog or poison the monotonic stamp.
  const age=Date.now()-f.timestamp
  if(age< -1000||age>2500){
   if(!stamp&&!current)suspend('GPS imprecís')
   return
  }
  if(typeof followUp!=='undefined')clearTimeout(followUp)
  clearTimeout(stale)
  const c=f.coords
  // An isolated high uncertainty fix is neither a measured crossing nor a GPS outage.
  // Keep the watchdog anchored to the previous good fix instead of resetting it.
  if(!fresh(f)&&ready&&chrono.running&&current&&c?.accuracy>20&&f.timestamp-current.time<3000){
   $('status').dataset.quality='weak'
   status('GPS fluix · ±'+Math.ceil(c.accuracy)+' m')
   arm()
   stale=setTimeout(()=>{if(active())suspend('Sense senyal GPS')},Math.max(1,4500-(Date.now()-stamp)))
   return
  }
  if(!fresh(f)){
   if(f.timestamp<=Date.now()+1000)stamp=f.timestamp
   const margin=Number.isFinite(c?.accuracy)&&c.accuracy>20?' · ±'+Math.ceil(c.accuracy)+' m':''
   arm();return suspend('GPS imprecís'+margin)
  }
  if(stamp&&f.timestamp-stamp>4500)suspend('Sense senyal GPS')
  stamp=f.timestamp;arm()
  stale=setTimeout(()=>{if(active())suspend('Sense senyal GPS')},Math.max(1,4500-(Date.now()-stamp)))
  const q=[c.latitude,c.longitude],acc=Math.ceil(c.accuracy)
  const speed=Number.isFinite(c.speed)&&c.speed>=0&&c.speed<90?c.speed:null
  const swap=$('correctDirection')
  swap.hidden=true
  if(!ready&&!chrono.started&&acc<=12&&(speed==null||speed<1.5)&&dist(q,a.p.at(-1))<=35&&dist(q,a.p[0])>75){
   suspend('Ets a l’arribada')
   $('meters').className='waiting';$('meters').textContent='Sentit invers'
   $('desc').textContent='Comprova el sentit abans de sortir'
   swap.textContent='Sortida des de '+(rev?r.start:r.end)
   swap.hidden=false
   swap.onclick=()=>{
    if(!active()||swap.hidden)return
    const closed=chrono.closed
    select(r,!rev);gps(closed)
   }
   return
  }
  const n=matcher.hit(q,{time:stamp,acc,speed,heading:c.heading})
  if(n.skip)return
  if(n.problem)return suspend(n.problem)
  if(n.outside){
   showAccuracy(q,acc,true)
   const notify=reason!=='Fora del tram'
   suspend('Fora del tram',false);locate(q,marker?null:16)
   $('desc').textContent='A '+distance(n.err)+' del tram'
   if(notify)talk('Fora del tram')
   return
  }
  const weak=acc>12||n.err>12
  $('status').dataset.quality=weak?'weak':'good'
  showAccuracy(q,acc,weak)
  if(weak){
   // A stream of low quality fixes must not keep an old arrow alive.
   // Preserve the clock during a brief dip. On prolonged loss hide the old
   // turn and wait for a reliable match before resuming guidance.
   if(ready&&current&&stamp-current.time>3000){
    suspend('Precisió GPS insuficient')
    $('status').dataset.quality='weak'
    return
   }
   if(chrono.weak)chrono.weak(stamp);else chrono.invalidate('Precisió GPS insuficient')
   if(ready&&current&&chrono.started){
    status('GPS fluix · ±'+acc+' m')
    return
   }
   if(!ready||!lastFix?.ok){
    if(countdown!==null)hush()
    clearInterval(countdown);countdown=null;ready=false;current=lastFix=null
    stopGlide();matcher.reset();locate(q,marker?null:16)
    status('GPS fluix · ±'+acc+' m')
    $('next').textContent='Copilot en espera';$('meters').className='waiting'
    $('meters').textContent='GPS fluix';$('desc').className='long'
    $('desc').textContent=acc>12?'Cal una precisió de 12 m o millor':'Acosta’t al traçat del tram'
    return
   }
  }
  reason='';current={n,speed,acc,time:stamp,trend:typeof fixTrend==='function'?fixTrend(current,speed,stamp):0}
  if(chrono.started&&!ready&&!weak)ready=true
  if(ready)track()
  else if(countdown===null)beginCheck()
  if(active()&&current)drawMatched(n,stamp)
 }
 try{arm();watch=navigator.geolocation.watchPosition(receive,error,opts)}
 catch{error({code:1})}
}
function gps(closed=false){
 stop();chrono.start('gps',closed);alerts.start();update(0);mode='gps';controls();follow=true
 suspend('Cercant el GPS…');talk('Cercant la ubicació');keepAwake();watchRoute()
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&mode==='play')pause()
 if(mode!=='gps')return
 if(document.hidden){resetLive();suspend('GPS en pausa')}
 else {suspend('Cercant el GPS…');keepAwake();watchRoute()}
})
function locateOnce(){
 if(marker&&mode!=='preview'){
  follow=true;const m=marker.getLatLng();return locate([m.lat,m.lng],16,mode==='gps'?visualM??pos:pos)
 }
 if(mode==='gps')return
 if(!navigator.geolocation)return status('Ubicació no disponible')
 const request=++oneShot
 const active=()=>request===oneShot&&mode==='preview'
 const error=()=>{if(active())status('Revisa el permís d’ubicació')}
 status('Cercant la ubicació…')
 try{
  navigator.geolocation.getCurrentPosition(f=>{
   if(!active())return
   if(!fresh(f))return status('Ubicació imprecisa. Torna-ho a provar.')
   showAccuracy([f.coords.latitude,f.coords.longitude],f.coords.accuracy,f.coords.accuracy>12)
   follow=true;locate([f.coords.latitude,f.coords.longitude],15)
   status('La meva ubicació · ±'+Math.ceil(f.coords.accuracy)+' m')
  },error,opts)
 }catch{error()}
}
