const $=id=>document.getElementById(id),icon=(d,w=2)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+d+'"/></svg>',btn=(id,path,label='')=>$(id).innerHTML=icon(path)+label
btn('choose','M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16','Rutes')
btn('times','M20 14a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 14l3-4M9 2h6m-3 0v4m6 2 2-2','<span>Temps</span>')
btn('info','M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.3')
btn('flip','M3 8h18l-4-4M21 16H3l4 4')
btn('fit','M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15')
btn('loc','M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M12 11v2')
btn('prev','M15 5l-7 7 7 7');btn('forward','M9 5l7 7-7 7')
const map=L.map('map',{preferCanvas:true,zoomControl:false,zoomSnap:.1,minZoom:5,maxZoom:18,zoomAnimation:false}),group=L.layerGroup().addTo(map)
map.attributionControl.setPrefix(false)
L.Marker.mergeOptions({alt:'Marcador'})
const terrain=createTerrain()
const streets=MapArt.layer(terrain)
const fallback=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{className:'fallbackMap',attribution:'© <a href="https://osm.org/copyright">OpenStreetMap</a>'})
streets.on('tileerror',()=>{
 if(map.hasLayer(streets)&&!map.hasLayer(fallback))fallback.addTo(map).bringToBack()
})
streets.on('remove',()=>fallback.remove())
fallback.on('tileerror',()=>{
 if(map.hasLayer(fallback)){$('mapNotice').hidden=false;$('mapNotice').textContent='No s’han pogut carregar alguns carrers'}
})
fallback.on('tileload',()=>{if($('mapNotice').textContent.startsWith('No s’han'))$('mapNotice').hidden=true})
// Use the same projected line as Leaflet to keep arrows aligned under zoom.
const ArrowPath=L.Polyline.extend({
 _updatePath(){
  const g=this._renderer?._ctx
  if(!g||!this._renderer._drawing||this._map.getZoom()<13)return
  g.save();g.globalAlpha=1;g.strokeStyle='#3b2b0d';g.lineJoin=g.lineCap='round';g.lineWidth=2.2
  g.beginPath()
  for(const part of this._parts){
   let gap=48
   for(let i=1;i<part.length;i++){
    const p=part[i-1],q=part[i],len=p.distanceTo(q)
    if(len<.01)continue
    const u=(q.x-p.x)/len,v=(q.y-p.y)/len
    for(;gap<len;gap+=99){
     const x=p.x+u*gap,y=p.y+v*gap
     g.moveTo(x-u*2-v*3,y-v*2+u*3)
     g.lineTo(x+u*1.35,y+v*1.35)
     g.lineTo(x-u*2+v*3,y-v*2-u*3)
    }
    gap-=len
   }
  }
  g.stroke();g.restore()
 }
})
const Bend=L.CircleMarker.extend({
 _updatePath(){
  const g=this._renderer?._ctx
  if(!g||!this._renderer._drawing||!this.options.opacity||!a)return
  const p=this._point,bend=a.c[index]
  g.save();g.globalAlpha=1
  g.translate(p.x,p.y);g.lineWidth=2.5;g.strokeStyle='#121719';g.fillStyle='white'
  g.beginPath();g.arc(0,0,6,0,Math.PI*2);g.fill();g.stroke()
  if(bend&&this._map.getZoom()>=14&&mode!=='preview'&&(!marker||p.distanceTo(this._map.latLngToLayerPoint(marker.getLatLng()))>60)){
   g.lineWidth=2;g.strokeStyle='white';g.beginPath();g.moveTo(0,-6);g.lineTo(0,-15);g.stroke()
   g.translate(0,-27);g.fillStyle='#11161f';g.strokeStyle=accent()
   g.beginPath();g.arc(0,0,15,0,Math.PI*2);g.fill();g.stroke()
   g.scale(bend.a<0?-1:1,1);g.lineJoin=g.lineCap='round';g.lineWidth=2.5;g.strokeStyle='white'
   g.beginPath();g.moveTo(-6,7);g.lineTo(-6,1);g.quadraticCurveTo(-6,-3,-1,-3)
   g.lineTo(7,-3);g.lineTo(3,-7);g.moveTo(7,-3);g.lineTo(3,1);g.stroke()
  }
  g.restore()
 }
})
let coveredPath,flatMark=-1
function flatProgress(m){
 if(!a||!coveredPath||!map.hasLayer(streets))return
 const show=mode==='paused'||mode==='play'||mode==='gps'&&lastFix?.ok
 if(!show){if(flatMark>=0){coveredPath.setLatLngs([]);flatMark=-1}return}
 if(m===flatMark||flatMark>=0&&m>flatMark&&m-flatMark<4&&m<a.len)return
 flatMark=m
 let i=0,hi=a.d.length
 while(i<hi){const j=(i+hi)>>>1;if(a.d[j]<m)i=j+1;else hi=j}
 const segment=a.p.slice(0,i);segment.push(a.at(m));coveredPath.setLatLngs(segment)
}
let a,r,rev=false,pos=0,index=0,mode='preview',timer,watch,voice=true,spoken=-1,marker,follow=true,lastFix,stale,focusCurve
const km=m=>(m/1000).toFixed(1).replace('.',','),status=t=>{$('status').textContent=t;$('status').dataset.ready=String(t.startsWith('En directe'))}
function pin(p,html,size=32){return L.marker(p,{icon:L.divIcon({className:'',iconSize:[size,size],html}),interactive:false,keyboard:false}).addTo(group)}
const distance=m=>m>=1000?km(m)+' km':Math.round(m)+' m'
function fitMap(){
 if(!a)return
 const compact=$('map').clientWidth<540
 map.fitBounds(a.p,{paddingTopLeft:[compact?55:82,65],paddingBottomRight:[compact?65:86,78],animate:false})
}
function fit(){
 oneShot++;follow=false
 if(mode==='preview'){
  marker?.remove();marker=null;clearAccuracy();terrain.restore();status('Vista prèvia')
 }
 terrain.fit();fitMap()
}
function progress(show=true){
 const visible=mode!=='preview'&&show
 $('stats').hidden=visible||!$('timing').hidden;$('journey').hidden=!visible
 if(!visible)return
 $('travelled').textContent=distance(pos)+' de '+km(a.len)+' km'
 $('remaining').textContent='Falten '+distance(Math.max(0,a.len-pos))
 $('fill').style.width=(100*pos/a.len)+'%'
}
$('fit').onclick=fit;$('plus').onclick=()=>terrain.zoom(1.5);$('minus').onclick=()=>terrain.zoom(1/1.5);map.on('dragstart',()=>follow=false)
function stop(){
 resetLive();terrain.clear()
 cancelAnimationFrame(timer)
 mode='preview';spoken=-1;turnRetry=0;hush();if(marker)marker.remove();marker=null
}
// Use the first point in the active direction, even for an imported GPX.
function setDirections([lat,lon],start){
 const link=$('directions')
 const url=new URL('https://www.waze.com/ul')
 url.searchParams.set('ll',lat.toFixed(7)+','+lon.toFixed(7))
 url.searchParams.set('navigate','yes')
 link.href=url.href
 link.title='Com arribar-hi amb Waze · '+r.name+' · Sortida a '+start
 link.setAttribute('aria-label',link.title)
}
$('directions').onclick=()=>{if(mode==='play')pause()}
function select(route,reverse=false){
 setFocus(false);stop();group.clearLayers();r=route;applyCategory();rev=reverse;a=analyze(rev?r.p.slice().reverse():r.p)
 $('title').textContent=r.name;$('title').title=r.name;$('ref').textContent=r.ref;$('area').textContent=r.ref==='GPX'?'GPX · '+labels[rideMode]:rideMode==='rally'?r.area:labels[rideMode]+' · '+(r.area||'Maresme')
 const [s,e]=rev?[r.end,r.start]:[r.start,r.end]
 setDirections(a.p[0],s)
 $('ends').textContent=s+'   →   '+e
 $('stats').innerHTML=[[km(a.len),'km'],[a.c.length,'revolts'],[(1000*a.c.length/a.len).toFixed(1).replace('.',','),'revolts/km']].map(([n,t])=>'<div><strong>'+n+'</strong><small>'+t+'</small></div>').join('')
 $('seek').max=Math.ceil(a.len);fitMap();follow=false
 for(let [color,weight,opacity] of [['#040d17',17,.34],['#08131d',11,1],[accent(),7.2,1],['#fff2a1',2,.52]])L.polyline(a.p,{color,weight,opacity,smoothFactor:.25,interactive:false}).addTo(group)
 guidance.selectRoute()
 new ArrowPath(a.p,{smoothFactor:.25,interactive:false,weight:8}).addTo(group)
 flatMark=-1
 coveredPath=L.polyline([],{color:'#8295aa',weight:7.6,opacity:1,interactive:false,smoothFactor:.25}).addTo(group)
 pin(a.p[0],'<div class="pin start">'+icon('M5 19l7-15 7 15-7-3z')+'<span>'+s+'</span></div>')
 pin(a.p.at(-1),'<div class="pin">'+icon('M5 21V4q4-3 7 0t7 0v10q-4 3-7 0t-7 0')+'<span>'+e+'</span></div>')
 focusCurve=new Bend(a.p[0],{radius:44,interactive:false,color:'#121719',weight:3,fillColor:'white',fillOpacity:1}).addTo(group)
 chrono.change();alerts.change();status('Vista prèvia');controls();update(0);terrain.load()
}
btn('reset','M4 10a8 8 0 1 1 1 7M4 4v6h6')
$('reset').onclick=()=>select(r,rev)
function setFocus(on){
 document.body.classList.toggle('mapFocus',on)
 const b=$('focusMap')
 b.setAttribute('aria-pressed',String(on))
 b.title=on?'Mostra els controls':'Amplia el mapa'
 b.setAttribute('aria-label',b.title)
 b.innerHTML=icon(on?'M10 4v6H4m16 0h-6V4M4 14h6v6m4 0v-6h6':'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5')
}
setFocus(false)
$('focusMap').onclick=()=>setFocus(!document.body.classList.contains('mapFocus'))
function controls(){
 document.body.dataset.mode=mode
 if(mode!=='gps')$('correctDirection').hidden=true
 const sim=mode==='play'||mode==='paused'
 $('reset').hidden=!sim
 $('loc').setAttribute('aria-label',sim?'Centra la simulació':'La meva ubicació')
 $('demo').parentElement.hidden=mode==='gps'
 $('gps').classList.toggle('finish',mode==='gps')
 $('chart').setAttribute('aria-disabled',mode==='gps')
 audioButton()
 let live=mode==='gps',play=mode==='play'
 $('directions').hidden=live
 $('nav').hidden=live;$('flip').disabled=live;$('choose').disabled=live
 btn('gps',live?'M6 6h12v12H6z':'M3 11l18-8-8 18-2-8z',live?'Atura el GPS':'Inicia · GPS')
 btn('demo',play?'M8 5v14m8-14v14':'M6 4l13 8-13 8z',play?'Pausa':mode==='paused'?(pos>=a.len?'Repeteix':'Continua'):'Simula el tram')
 $('demo').hidden=live
}
const profiles=[
 {name:'Clàssic',desc:'Sentit i tipus de revolt',rate:1.04,pitch:1},
 {name:'F1 · 14',desc:'Ràdio de boxs · to greu i pausat',rate:.96,pitch:.84},
 {name:'MotoGP · 93',desc:'Avisos curts · to més agut i àgil',rate:1.15,pitch:1.12}
]
// Keep pre-V12 settings as the original Castilian option. Language is audio-only.
function voicesFor(list){return [0,1,2].map(n=>typeof list?.[n]==='string'?list[n]:'')}
let prefs={metres:false,offset:0,style:0,lang:'es',voices:voicesFor(),other:voicesFor()}
try{
 const saved=JSON.parse(localStorage.getItem('revolt-audio'))
 if(saved&&[0,1,2].includes(saved.style)&&Array.isArray(saved.voices)){
  prefs={metres:saved.metres===true,offset:[-.5,.5].includes(saved.offset)?saved.offset:0,style:saved.style,lang:saved.lang==='ca'?'ca':'es',voices:voicesFor(saved.voices),other:voicesFor(saved.other)}
 }
}catch{}
const synth=window.speechSynthesis
function deviceVoices(lang){
 const locale=lang+'-ES'
 return (synth?.getVoices?.()||[]).filter(v=>v.lang.split(/[-_]/)[0].toLowerCase()===lang).sort((a,b)=>Number(b.lang===locale)-Number(a.lang===locale))
}
function callout(m,v,style=prefs.style,enabled=typeof prefs!=='undefined'&&prefs.metres,lang=typeof prefs!=='undefined'&&prefs.lang){
 const distance=Math.round(m/10)*10
 const label=bendLabel(v)
 if(!enabled||distance<(lang==='ca'?10:30)||distance>200)return label
 return distance+' metres, '+label.toLowerCase()
}
let safetyAudio,speaking=false,speechId=0,ctx,playing=[],watchAudio,utterance
const tone=new Audio('test.mp3')
const recordings=new Map()
function loadAudio(file){
 if(!ctx)return Promise.resolve(null)
 if(!recordings.has(file)){
  const request=fetch(file).then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()})
    .then(b=>ctx.decodeAudioData(b)).catch(()=>{recordings.delete(file);return null})
  recordings.set(file,request)
 }
 return recordings.get(file)
}
// A persistent HTML media element plays the same recordings as the fallback.
// Start playback synchronously on the user's tap, even on a cold cache.
const radio=document.createElement('audio')
radio.preload='auto';radio.setAttribute('playsinline','');radio.hidden=true
document.body.append(radio)
const playable=new Map()
function radioSource(group,key){
 const id=group+'/'+key
 if(playable.has(id))return playable.get(id)
 return 'veu/'+group+'-'+Object.keys(paceNotes[group]).indexOf(key)+'.mp3'
}
function prepareRadio(name,data){
 if(!window.URL?.createObjectURL)return
 for(const [key,[start,end]] of Object.entries(paceNotes[name])){
  try{playable.set(name+'/'+key,URL.createObjectURL(new Blob([data.slice(start,end)],{type:'audio/mpeg'})))}catch{}
 }
}
function stopRadio(){
 radio.onplaying=radio.ontimeupdate=radio.onended=radio.onerror=null
 if(!radio.paused)radio.pause()
}
let talkingTurn=-1
function waitingForVoice(){return speaking&&talkingTurn>=0&&talkingTurn>spoken}
function speechLight(on){
 $('card').classList.toggle('speakingBend',on&&talkingTurn>=0&&talkingTurn===index)
 $('sound').classList.toggle('onAir',on)
 $('sayAgain').classList.toggle('onAir',on)
}
const packs=new Map(),buffers=new Map()
const bankFor=(uri,style)=>uri==='embeddedB'?1:uri==='embeddedA'?0:style===2?1:0
// Both packs contain independent CBR MPEG frames, 24 kHz mono. Join
// them for one media playback, which also works after the iOS tap.
const noteBytes=new Map(),metreBytes=new Map(),distanceJobs=new Map()
let pairURL
function loadDistances(name){
 if(!distanceJobs.has(name)){
  const request=fetch('metres-'+name+'.mp3?v=28').then(r=>{
   if(!r.ok)throw Error()
   return r.arrayBuffer()
  }).then(data=>{
   if(data.byteLength!==distances[name][200][1])throw Error()
   metreBytes.set(name,data)
   return data
  }).catch(()=>{distanceJobs.delete(name);return null})
  distanceJobs.set(name,request)
 }
 loadPack(name)
 return distanceJobs.get(name)
}
function joinedSource(group,keys){
 const bytes=noteBytes.get(group),numbers=metreBytes.get(group)
 if(!bytes||!numbers||!distances[group][keys[0]]||!paceNotes[group][keys[1]])return
 const [start,end]=paceNotes[group][keys[1]]
 const data=new Uint8Array(bytes,start,end-start)
 const header=data[0]===73&&data[1]===68&&data[2]===51?10+data[6]*2097152+data[7]*16384+data[8]*128+data[9]:0
 if(data[header]!==255)return
 const url=URL.createObjectURL(new Blob([numbers.slice(...distances[group][keys[0]]),data.subarray(header)],{type:'audio/mpeg'}))
 if(pairURL)URL.revokeObjectURL(pairURL)
 return pairURL=url
}
function loadPack(name){
 if(!packs.has(name)){
  const req=fetch('notes-'+name+'.mp3?v=28').then(r=>{if(!r.ok)throw Error();return r.arrayBuffer()})
   .then(b=>{if(b.byteLength!==Object.values(paceNotes[name]).at(-1)[1])throw Error();noteBytes.set(name,b);prepareRadio(name,b);return b})
   .catch(()=>{packs.delete(name);return null})
  packs.set(name,req)
 }
 return packs.get(name)
}
const defaultPack=prefs.lang+bankFor(prefs.voices[prefs.style],prefs.style)
loadPack(defaultPack)
if(prefs.metres)loadDistances(defaultPack)
function shortAudio(name,key){
 const k=name+key
 if(!buffers.has(k)){
  const meters=distances[name][key]
  const promise=(meters?loadDistances(name):loadPack(name)).then(async data=>{
   if(!data||!ctx)throw Error()
   const [from,to]=meters||paceNotes[name][key]
   return await ctx.decodeAudioData(data.slice(from,to))
  }).catch(()=>{buffers.delete(k);return null})
  buffers.set(k,promise)
 }
 return buffers.get(k)
}
function enableAudio(lang=prefs.lang){
 try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch{}
 try{
  if(!ctx||ctx.state==='closed')ctx=new (window.AudioContext||window.webkitAudioContext)()
  if(ctx.state!=='running')ctx.resume().catch(()=>{})
 }catch{}
 const group=lang+bankFor(prefs.voices[prefs.style],prefs.style)
 loadPack(group)
 if(prefs.metres)loadDistances(group)
}
function unlockVoice(){
 enableAudio()
 if(!ctx)return
 try{
  const node=ctx.createBufferSource()
  node.buffer=ctx.createBuffer(1,32,ctx.sampleRate);node.connect(ctx.destination)
  node.start()
 }catch{}
}
document.addEventListener('click',unlockVoice,{once:true,capture:true})
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&mode==='gps'&&voice)enableAudio()
})
let turnRetry=0,planCache,followUp,voiceLag=.12
function stopSounds(){
 stopRadio()
 for(const source of playing){source.onended=null;try{source.stop()}catch{}}
 playing=[];tone.pause()
 if(utterance){
  utterance.onstart=utterance.onend=utterance.onerror=null
  try{synth?.cancel()}catch{}
  utterance=null
 }
}
function hush(){
 clearTimeout(followUp)
 talkingTurn=-1;speechLight(false);speaking=false;++speechId;clearTimeout(watchAudio);clearTimeout(safetyAudio)
 stopSounds()
}
function parts(t,style){
 if(Array.isArray(t))return t
 if(clips['0'+t])return [t]
 const meters=t.match(/^(\d+) metres, /)
 const side=t.toLowerCase().match(/esquerra|dreta/),type=t.toLowerCase().match(/oberta|mitjana|tancada|paella/)
 return side&&type?[...(meters?[meters[1]]:[]),side[0]+type[0]]:[]
}
function spokenText(t,keys,lang,style){
 if(lang==='ca')return t
 if(esText[t])return esText[t]
 if(!keys.length)return t
 if(keys.length===2&&/^\d+$/.test(keys[0]))return keys[0]+' metros, '+esText[keys[1]]
 if(keys.length===3&&keys[0]==='Atenció')return 'Atención. '+esText[keys[1]]+' '+esText[keys[2]].toLowerCase()+'.'
 return keys.map(key=>esText[key]||key).join('. ').replace(/\.\./g,'.')
}
function note(msg){
 if($('modal').open&&$('voiceNote'))$('voiceNote').textContent=msg
 else if(mode==='preview')status(msg)
}
function talk(t,style=prefs.style,uri=prefs.voices[style],preview=false,fallbackText=t,lang=prefs.lang,turn=-1){
 if(!voice&&!preview)return
 hush();enableAudio(lang)
 const list=parts(fallbackText,style),text=spokenText(t,list,lang,style)
 const id=speechId,choice=['device-alert','tip'].includes(uri)?prefs.voices[style]:uri
 const bank=bankFor(choice,style),group=lang+bank
 const preferNative=choice&&choice!=='embeddedA'&&choice!=='embeddedB'
 const queue=preferNative?['system','media','clips']:['media','clips','system']
 talkingTurn=turn
 const before=spoken
 let attempt=0,confirmed=false
 const requested=performance.now()
 speaking=true
 const alive=()=>id===speechId&&speaking
 const pending=()=>turn<0||(!document.hidden&&(mode==='play'&&a.c[turn]?.m>=pos||
   mode==='gps'&&current&&a.c[turn]?.m>=current.n.m+(current.speed??current.n.pace??0)*Math.max(0,Date.now()-current.time)/1000))
 function finish(){
  if(!alive())return
  clearTimeout(watchAudio);clearTimeout(safetyAudio)
  stopRadio();talkingTurn=-1;speechLight(false);speaking=false;playing=[];utterance=null
  if(!preview&&mode==='gps'&&lastFix?.ok&&voice)readBend(pos,index)
 }
 function started(){
  if(!alive()||confirmed)return
  confirmed=true;speechLight(true)
  if(turn>=0){
   const latency=(performance.now()-requested)/1000-(radio.paused?0:radio.currentTime)
   if(latency>=0&&latency<.7)voiceLag=.63*voiceLag+.37*latency
  }
  if(turn>=0)spoken=Math.max(spoken,turn)
  $('sound').classList.remove('unavailable')
  $('retryAudio').hidden=true
  if(preview&&$('checkVoice'))$('checkVoice').textContent='Torna a provar la veu'
  clearTimeout(watchAudio)
 }
 function failed(){
  if(!alive())return
  hush()
  turnRetry=performance.now()+1300
  $('sound').classList.add('unavailable')
  $('retryAudio').hidden=mode!=='gps'&&mode!=='play'
  if($('checkVoice'))$('checkVoice').textContent='Àudio interromput · Torna-ho a provar'
  note('No s’ha pogut reproduir la veu. Comprova la sortida d’àudio i torna-ho a provar.')
 }
 function next(){
  if(!alive())return
  // A partial line must not consume a turn. Retry only while it is still ahead.
  if(confirmed){
   if(turn>=0&&spoken===turn)spoken=before
   confirmed=false;speechLight(false)
  }
  clearTimeout(watchAudio);clearTimeout(safetyAudio)
  const token=++attempt,valid=()=>alive()&&token===attempt
  stopSounds()
  if(!pending())return hush()
  const method=queue.shift()
  if(!method)return failed()
  // Limit time spent waiting for an unavailable voice, especially in a group of turns.
  watchAudio=setTimeout(()=>{if(valid()&&!confirmed)next()},preview?4500:mode==='play'?1900:turn>=0?950:1600)
  safetyAudio=setTimeout(()=>{if(valid())next()},preview?60000:turn>=0?(list.length===2?4600:3200):8300)
  if(method==='media'){
   try{
    const url=list.length===1&&paceNotes[group][list[0]]?radioSource(group,list[0]):list.length===2?joinedSource(group,list):null
    if(!url)return next()
    radio.src=url
    radio.muted=false
    radio.playbackRate=[1.04,1,1.12][style]
    const active=()=>valid()&&radio.src===new URL(url,document.baseURI).href
    const check=()=>{
     if(!active()||confirmed||radio.paused||radio.currentTime<.045)return
     if(!pending())return hush()
     started()
    }
    radio.ontimeupdate=check
    radio.onplaying=()=>{if(active())setTimeout(check,110)}
    radio.onended=()=>{
     if(!active())return
     const expected=list.reduce((sum,key)=>sum+((lang==='ca'?clips:esClips)[bank+key]?.[1]||.3),0)
     if(radio.currentTime<expected*.66)return next()
     started();finish()
    }
    radio.onerror=()=>{if(active()&&radio.error)next()}
    radio.play()?.catch(()=>{if(active())next()})
   }catch{if(valid())next()}
   return
  }
  if(method==='system'){
   if(!synth||!window.SpeechSynthesisUtterance)return next()
   try{
    const vs=deviceVoices(lang),v=vs.find(v=>v.voiceURI===choice)||vs[0]
    const u=utterance=new SpeechSynthesisUtterance(text),p=profiles[style]
    if(v)u.voice=v
    u.lang=v?.lang||lang+'-ES';u.rate=p.rate;u.pitch=p.pitch
    u.onstart=()=>{if(valid())pending()?started():hush()}
    u.onend=()=>{if(valid())confirmed?finish():next()}
    u.onerror=()=>{if(valid())next()}
    synth.resume?.();synth.speak(u)
   }catch{if(valid())next()}
   return
  }
  if(!ctx||!list.length)return next()
  async function segment(key){
   if(paceNotes[group][key]||distances[group][key]){
    const buf=await shortAudio(group,key)
    if(buf)return [buf,0,buf.duration]
   }
   const k=bank+key
   const clip=lang==='ca'?clips[k]:esClips[k]||esTips[k]
   if(!clip)throw Error()
   const buf=await loadAudio(lang==='ca'?'copilot-ca.mp3':esClips[k]?'copiloto-rr.mp3':'consells-es.mp3')
   if(!buf)throw Error()
   return [buf,...clip]
  }
  Promise.all(list.map(segment)).then(async segments=>{
   if(!valid())return
   if(ctx.state!=='running')await ctx.resume()
   if(!valid())return
   if(ctx.state!=='running')return next()
   if(!pending())return hush()
   const onset=ctx.currentTime+.026
   let at=onset
   for(const [i,[buf,from,dur]] of segments.entries()){
    const source=ctx.createBufferSource(),rate=uri==='tip'&&preview?1:[1.04,1,1.12][style]
    source.buffer=buf;source.playbackRate.value=rate;source.connect(ctx.destination)
    source.start(at,from,dur);playing.push(source);at+=dur/rate+.038
   }
   playing.at(-1).onended=()=>{if(valid()){started();finish()}}
   // Scheduling a source is insufficient if the iOS audio clock has stalled.
   clearTimeout(watchAudio)
   watchAudio=setTimeout(()=>{
    if(valid())ctx.state==='running'&&ctx.currentTime>onset?started():next()
   },170)
  }).catch(()=>{if(valid())next()})
 }
 next()
}
function audioButton(){
 $('sayAgain').hidden=!(mode==='play'||mode==='paused')||!a?.c[index]
 $('sayAgain').classList.toggle('silent',!voice)
 $('sayAgain').setAttribute('aria-label',voice?'Repeteix el revolt':'Activa el copilot')
 if(!voice||mode!=='gps'&&mode!=='play')$('retryAudio').hidden=true
 $('sound').setAttribute('aria-label',mode==='gps'?(voice?'Silencia la veu':'Activa la veu'):'Veu')
 $('sound').classList.toggle('muted',!voice)
 btn('sound','M3 9h4l5-4v14l-5-4H3z'+(voice?'M16 8q4 4 0 8m3-11q7 7 0 14':'M16 9l6 6m0-6-6 6'),'Veu')
 $('sound').title=mode==='gps'?(voice?'Silencia la veu':'Activa la veu'):profiles[prefs.style].name
}
function restoreVoice(){
 voice=true;turnRetry=0;hush();unlockVoice();audioButton()
 $('retryAudio').hidden=true
 if(mode==='play'&&a.c[index])return replayTurn()
 talk('Veu activada')
}
function replayTurn(){
 if(!['play','paused'].includes(mode)||!a.c[index])return
 voice=true;turnRetry=0;unlockVoice();audioButton()
 const b=a.c[index],gap=b.m-pos
 const sim=simulationPlan(a,rideMode)
 const msg=scheduledNote(b,gap,mode==='paused'?Infinity:sim.timeAt(b.m)-sim.timeAt(pos))
 talk(msg,prefs.style,prefs.voices[prefs.style],mode==='paused',msg,prefs.lang,mode==='paused'?-1:index)
}
$('sayAgain').onclick=replayTurn
$('retryAudio').onclick=restoreVoice
audioButton()
$('sound').onclick=()=>{
 if(mode==='gps'){
  if(!voice||$('sound').classList.contains('unavailable'))return restoreVoice()
  voice=false;audioButton();hush();return
 }
 if(mode==='play')pause()
 let style=prefs.style,lang=prefs.lang
 const selections={[lang]:[...prefs.voices],[lang==='ca'?'es':'ca']:[...prefs.other]}
 let chosen=selections[lang]
 modal('Veu del copilot','<p class="sub">El copilot canta el sentit i el tipus de revolt. Pots afegir la distància abans de cada avís.</p><div class="langs" role="group" aria-label="Idioma dels avisos"><button id="langCa" lang="ca">Català</button><button id="langEs">Castellà</button></div>'+profiles.map((p,i)=>'<button class="profile edge" id="style'+i+'"><div><b>'+p.name+'</b><small>'+p.desc+'</small></div><span>✓</span></button>').join('')+'<label for="systemVoice">Veu</label><select id="systemVoice"></select><label class="meterOption" for="speakMetres"><span>Canta els metres<small>Distància aproximada. Si hi ha poc temps, només sentiràs el revolt.</small></span><input id="speakMetres" type="checkbox" role="switch"></label><label for="anticipation">Anticipació dels avisos</label><select id="anticipation"><option value="-0.5">Més a prop del revolt (0,5 s més tard)</option><option value="0">Automàtica segons el ritme</option><option value="0.5">Amb més marge (0,5 s abans)</option></select><label for="phrase">Revolt de prova</label><select id="phrase"></select><small id="voiceNote" role="status"></small><div class="row"><button id="beep">Prova el so</button><button id="listen">▷ Escolta l’exemple</button></div><button id="saveVoice" class="primary">Desa i activa</button><button id="mute">'+(voice?'Silencia els avisos':'Activa els avisos')+'</button>')
 const meterToggle=$('speakMetres')
 meterToggle.checked=prefs.metres
 function example(){
  const msg=callout(150,examples[+$('phrase').value],style,meterToggle.checked,lang)
  $('voiceNote').textContent=spokenText(msg,parts(msg,style),lang,style)
  if(meterToggle.checked)loadDistances(lang+bankFor(chosen[style],style))
  return msg
 }
 meterToggle.onchange=()=>{hush();example()}
 $('phrase').onchange=example
 $('anticipation').value=String(prefs.offset)
 const examples=[]
 for(const [type,level] of [['Tancada',4],['Oberta',2],['Mitjana',3],['Paella',5]])for(const side of ['esquerra','dreta']){
 const name=bendLabel({type,side})
 $('phrase').add(new Option(name,examples.length));examples.push({side,type,level})
 }
 const selectVoice=$('systemVoice')
 function refresh(){
 const voices=deviceVoices(lang)
 $('langCa').setAttribute('aria-pressed',String(lang==='ca'))
 $('langEs').setAttribute('aria-pressed',String(lang==='es'))
 selectVoice.replaceChildren(new Option('Integrada · segons el perfil',''),new Option(lang==='ca'?'Ona · integrada':'Veu A · original','embeddedA'),new Option(lang==='ca'?'Pau · integrada':'Veu B · original','embeddedB'),...voices.map(v=>new Option(v.name+' · '+v.lang,v.voiceURI)))
 selectVoice.value=['embeddedA','embeddedB'].includes(chosen[style])||voices.some(v=>v.voiceURI===chosen[style])?chosen[style]:''
 example()
 }
 function changeLanguage(to){
  hush();lang=to;chosen=selections[lang];refresh();enableAudio(lang)
 }
 $('langCa').onclick=()=>changeLanguage('ca')
 $('langEs').onclick=()=>changeLanguage('es')
 function highlight(i){
 hush();style=i
 profiles.forEach((p,k)=>$('style'+k).setAttribute('aria-pressed',String(i===k)))
 refresh()
 }
 profiles.forEach((p,i)=>$('style'+i).onclick=()=>highlight(i))
 highlight(style)
 synth?.addEventListener?.('voiceschanged',refresh)
 const cleanupVoice=()=>{
 if($('modal').open&&$('systemVoice')===selectVoice)return
 $('modal').removeEventListener('close',cleanupVoice)
 synth?.removeEventListener?.('voiceschanged',refresh)
 if($('modal').open)return
 if(mode!=='gps'&&mode!=='play')hush()
 if(lang!==prefs.lang){recordings.delete(lang==='es'?'copiloto-rr.mp3':'copilot-ca.mp3')}
 }
 $('modal').addEventListener('close',cleanupVoice)
 selectVoice.onchange=()=>{chosen[style]=selectVoice.value;example()}
 $('beep').onclick=()=>{
 hush();enableAudio(lang);tone.currentTime=0
 tone.play().then(()=>note('Si has sentit el to, prem Escolta l’exemple. Si no, comprova el volum i la sortida d’àudio.')).catch(()=>note('Reproducció bloquejada. Obre RAL·LIURE al Safari i torna-ho a provar.'))
 }
 $('listen').onclick=()=>{const msg=example();talk(msg,style,chosen[style],true,msg,lang)}
 $('saveVoice').onclick=()=>{
 prefs={metres:meterToggle.checked,offset:Number($('anticipation').value),style,lang,voices:chosen,other:selections[lang==='ca'?'es':'ca'],embedded:true}
 recordings.delete(lang==='ca'?'copiloto-rr.mp3':'copilot-ca.mp3')
 if(lang==='ca')recordings.delete('consells-es.mp3')
 enableAudio(lang);voice=true;audioButton();$('modal').close()
 try{localStorage.setItem('revolt-audio',JSON.stringify(prefs));if(mode==='preview'&&!marker)status((lang==='ca'?'Català':'Castellà')+' · '+profiles[style].name)}catch{status('Veu activada només per a aquesta sessió')}
 }
 $('mute').onclick=()=>{voice=!voice;audioButton();$('modal').close();if(mode==='preview'&&!marker)status(voice?'Veu activada':'Avisos silenciats')}
}
// Use approach speed to schedule a short cue. Don't queue stale speech after a GPS jump.
function startVoice(m,label){
 const first=a.c.findIndex(b=>b.m>m)
 const speed=current?.speed??current?.n?.pace??0
 // Only announce a nearby first bend at the countdown. Don't consume
 // a distant note if the vehicle hasn't moved yet.
 if(voice&&first>=0&&first>spoken&&a.c[first].m-m<=Math.max(m<=10?18:8,speed*3.25)){
  const gap=a.c[first].m-m
  const msg=scheduledNote(a.c[first],gap,speed>1?gap/speed:Infinity)
  talk(msg,prefs.style,prefs.voices[prefs.style],false,msg,prefs.lang,first)
 }else talk(label)
}
// One time axis for preview movement and audio, independent of frame rate.
// These simulation speeds are never used as real-world driving advice.

function simulationPlan(track,vehicle){
 if(planCache?.track===track&&planCache.vehicle===vehicle)return planCache
 const step=Math.max(3,track.len/120000),n=Math.ceil(track.len/step)+1
 const speed=new Float32Array(n),times=new Float64Array(n)
 const factor=({four:.34,enduro:.48,moto:.81})[vehicle]||1
 speed.fill(29*factor)
 for(const b of track.c){
  const v=(b.type==='Paella'?9:[0,24,21,18,14.4,11.8][b.level])*factor
  const stop=Math.min(n-1,Math.ceil((b.last+6)/step))
  for(let k=Math.floor(b.m/step);k<=stop;k++)speed[k]=Math.min(speed[k],v)
 }
 for(let k=n-2;k>=0;k--)speed[k]=Math.min(speed[k],speed[k+1]+.58*step*factor)
 for(let k=1;k<n;k++){
  speed[k]=Math.min(speed[k],speed[k-1]+.45*step*factor)
  times[k]=times[k-1]+step/speed[k-1]
 }
 function timeAt(m){
  const i=Math.min(n-1,Math.floor(m/step))
  return times[i]+(m-step*i)/speed[i]
 }
 function advance(m,sec){
  let k=Math.floor(m/step)
  const t=timeAt(m)+sec
  while(k+1<n&&times[k+1]<=t)k++
  return Math.min(track.len,k*step+(t-times[k])*speed[k])
 }
 return planCache={track,vehicle,timeAt,advance}
}
function lineSeconds(b){
 const {lang,voices,style}=prefs
 const key=bankFor(voices[style],style)+b.side+b.type.toLowerCase()
 return ((lang==='ca'?clips:esClips)[key]?.[1]||1.14)/[1.04,1,1.12][style]
}
function prefixTime(gap){
 if(!prefs.metres)return 0
 const {lang,voices,style}=prefs
 const group=lang+bankFor(voices[style],style)
 const range=distances[group][Math.round(gap/10)*10]
 return range?(range[1]-range[0])/8000/[1.04,1,1.12][style]:0
}
// Include the time to start playback and allow for uncertainty between GPS fixes.
function speechMargin(){
 if(mode!=='gps')return .48
 return .56+Math.min(.4,voiceLag)+Math.min(.48,Math.max(0,Date.now()-(current?.time??Date.now()))/1350)
}
function scheduledNote(b,gap,seconds){
 const extra=prefixTime(gap)
 return callout(gap,b,prefs.style,extra>0&&seconds>=extra+lineSeconds(b)+speechMargin(),prefs.lang)
}
// Plan in seconds to the mapped entry, rather than a fixed distance.
// Disambiguate close sequences using the previous bend’s entry and apex.
function nextCue(track,m,i,said,eta,vehicle,duration,lag=.12){
 const turns=track.c
 if(i<0||!turns[i])return
 let j=Math.max(i,said+1)
 while(turns[j]&&eta(turns[j].m)<.42)j++
 const b=turns[j]
 if(!b||j>i+1)return
 const seconds=eta(b.m),length=duration(b)
 const margin=b.type==='Paella'?2.12:b.level>=4?1.92:b.level===3?1.76:1.58
 let lead=length+margin+(vehicle==='moto'?.26:0)+.16+(prefs.offset||0)
 const following=turns[j+1]
 if(following&&eta(following.m)-seconds<length+.55)lead+=.37
 let wait=seconds-lead,pair=0
 if(j>0){
  const prior=turns[j-1],prev=eta(prior.m)
  const space=seconds-prev
  // Once past the previous entry, avoid describing another bend while
  // still deep in a long curve unless the next one is already close.
  // Speak as a continuous pair only when the second phrase would
  // overrun its own entry. Otherwise wait for the first turn.
  pair=said===j-1?Math.max(0,Math.min(.78,length+.44-space)):0
  const link=pair||Math.min(0,Math.max(-.26,length+.68-space))
  const apex=eta(prior.apex)
  const margin=Math.max(1.83,length+.88)
  const release=Math.max(apex+.06,eta(prior.last)-.75)
  wait=Math.max(wait,prev-link,Math.min(release,seconds-margin),Math.min(apex,seconds-length-.62))
 }
 return {j,seconds,wait:Math.max(wait-Math.max(-.035,lag-.12),j?eta(turns[j-1].m)-pair: -Infinity),b}
}
function fixTrend(old,speed,time){
 if(!old||!Number.isFinite(speed)||!Number.isFinite(old.speed))return 0
 const dt=(time-old.time)/1000
 if(dt<=0||dt>2.6)return 0
 const raw=Math.max(-3,Math.min(2.5,(speed-old.speed)/dt))
 return (old.trend||0)+(raw-(old.trend||0))*(1-Math.exp(-dt/.42))
}
function readBend(m,i){
 clearTimeout(followUp)
 if(i<0||performance.now()<turnRetry||document.hidden||speaking||!voice)return
 const live=mode==='gps'
 let eta,age=0
 if(live){
  if(!lastFix?.ok||!current||current.acc>12||current.n.err>12||current.n.still)return
  const pace=current.speed??current.n.pace
  age=Math.max(0,(Date.now()-current.time)/1000)
  if(!Number.isFinite(pace)||pace<1.1||age>1.55)return
  const here=Math.max(m-4,Math.min(m+4,current.n.draw??m))
  const v=Math.min(48,pace)
  const accel=current.trend||0
  // Extrapolate just the initial part of a speed change. A new measurement
  // supersedes this estimate and its timer, even if the car has stopped.
  eta=x=>{
   const t=(x-here)/v
   const horizon=Math.min(accel<0?1.21:.91,Math.max(0,t*.53))
   return (x-here)/Math.max(v*.72,Math.min(v*1.29,v+accel*horizon))-age
  }
 }else if(mode==='play'){
  const sim=simulationPlan(a,rideMode),now=sim.timeAt(m)
  eta=x=>sim.timeAt(x)-now
 }else return
 // Schedule earlier by the recorded prefix length, but protect the
 // previous apex on linked turns. Use the actual gap at playback.
 const gapFor=b=>live?Math.max(0,b.m-m-(current.speed??current.n.pace??0)*age):b.m-m
 const duration=b=>{
  const base=lineSeconds(b),extra=prefixTime(gapFor(b))
  return extra&&eta(b.m)>=base+extra+speechMargin()?base+extra:base
 }
 const cue=nextCue(a,m,i,spoken,eta,rideMode,duration,live?Math.min(.52,voiceLag+.42*Math.max(0,age-.19)):voiceLag)
 if(!cue)return
 if(cue.wait>(live?.018:.054)){
  // Interpolate a short gap to the next GPS update. A newer fix cancels it.
  if(live&&age+cue.wait<1.52){
   const fix=current
   followUp=setTimeout(()=>{if(mode==='gps'&&current===fix&&lastFix?.ok)readBend(pos,index)},Math.ceil(cue.wait*1000))
  }
  return
 }
 const msg=scheduledNote(cue.b,gapFor(cue.b),cue.seconds)
 talk(msg,prefs.style,prefs.voices[prefs.style],false,msg,prefs.lang,cue.j)
}
let lastDrawn
function update(m,alert=false){
 m=Math.max(0,Math.min(m,a.len))
 $('meters').className='';$('desc').className=''
 pos=m;progress();$('seek').style.setProperty('--p',100*pos/a.len+'%');$('seek').value=m===a.len?Math.ceil(m):m
 $('seek').setAttribute('aria-valuetext',distance(m)+' de '+distance(a.len))
 let lo=0,hi=a.c.length
 while(lo<hi){const mid=(lo+hi)>>1;if(a.c[mid].m<m)lo=mid+1;else hi=mid}
 index=lo===a.c.length?-1:lo
 $('sayAgain').hidden=!(mode==='play'||mode==='paused')||index<0
 let v=a.c[index]
 let gap=Math.round((v?v.m:a.len)-m)
 const value=gap>=1000?km(gap)+'<em>km</em>':gap+'<em>m</em>'
 if($('meters').innerHTML!==value)$('meters').innerHTML=value
 guidance.show(m)
 if(alert&&voice&&v&&!speaking)readBend(m,index)
 if(alert)alerts.update()
 if(v&&lastDrawn===v&&alert)return
 lastDrawn=v;renderCoach(v)
 if(index!==talkingTurn)$('card').classList.remove('speakingBend')
 $('prev').disabled=index===0||!a.c.length;$('forward').disabled=index<0||index>=a.c.length-1
 $('count').textContent=(v?index+1:a.c.length)+' / '+a.c.length
 $('difficulty').hidden=!v;$('next').textContent=v?'Proper revolt':'Fi del tram'
 $('desc').textContent=v?bendLabel(v):m>=a.len?'Tram completat':'Fins a l’arribada'
 $('arrow').innerHTML=icon(!v?'M5 21V4q4-3 7 0t7 0v10q-4 3-7 0t-7 0':v.type==='Paella'?'M5 21V9a6 6 0 0 1 12 0v8m-4-4 4 4 4-4':v.level>=3?'M5 21v-8q0-5 5-5h10M15 3l5 5-5 5':'M5 21v-5q0-3 3-5l10-7m-8 0h8v8',2.6)
 $('arrow').style.transform=v?.a<0?'scaleX(-1)':''
 focusCurve.setLatLng(a.at(v?v.m:a.len))
 if(v){
 $('grade').textContent='Dificultat '+v.level+'/5';$('bars').innerHTML=Array.from({length:5},(_,i)=>'<i class="'+(i<v.level?'on':'')+'"></i>').join('')

 }
}
function orientVehicle(m){
 if(!marker||!a)return
 const el=marker.getElement()?.firstElementChild
 if(!el)return
 const heading=mode==='paused'||mode==='play'||(mode==='gps'&&lastFix?.ok)
 const angle=heading?bearing(a.at(m-9),a.at(m+14)):0
 el.style.transform='rotate('+angle+'deg)'
 el.classList.toggle('heading',!!heading)
}
function moveFlatVehicle(m){
 if(marker){
  const ll=a.at(m);marker.setLatLng(ll);orientVehicle(m)
  if(follow&&!$('map').style.visibility.includes('hidden')){
   const p=map.latLngToContainerPoint(ll).subtract(map.getSize().divideBy(2)).round()
   if(p.x||p.y)map.panBy(p,{animate:false})
  }
 }
}
function locate(q,zoom,m=pos){
 terrain.move(q,!!zoom,m);flatProgress(m)
 if(!marker)marker=pin(q,'<div class="vehiclePin" data-model="'+rideMode+'" role="img" aria-label="'+models[rideMode]+'"><div class="vehicleSkin"></div></div>',54).setZIndexOffset(999);else marker.setLatLng(q)
 orientVehicle(m)
 if(follow&&mode==='play'&&!zoom&&$('scene').hidden)return moveFlatVehicle(m)
 if(follow&&mode==='gps'&&!zoom&&$('scene').hidden){
  const offset=map.latLngToContainerPoint(q).subtract(map.getSize().divideBy(2)).round()
  if(offset.x||offset.y)map.panBy(offset,{animate:false})
  return
 }
 if(follow&&(zoom||!map.getCenter().equals(q,0.000001))&&($('scene').hidden||zoom))map.setView(q,zoom&&mode!=='preview'?16:zoom||map.getZoom(),{animate:false})
}
function pause(){
 if(speaking&&talkingTurn>=0&&talkingTurn===spoken)spoken--
 cancelAnimationFrame(timer);mode='paused';status('Simulació en pausa');controls();hush();terrain.refine()
}
// Separate frame-rate motion from map repainting, speech and panel updates.
let clock=0,displayPos=0,paintTime=0,simElapsed=0
function animateSimulation(now){
 if(mode!=='play')return
 const elapsed=Math.max(0,Math.min(530,now-clock))
 clock=now
 const plan=simulationPlan(a,rideMode)
 let target=waitingForVoice()?displayPos:plan.advance(displayPos,elapsed/1000)
 if(voice&&index>=0){
  const near=a.c[index].m
  if(talkingTurn===index&&speaking)target=Math.min(target,Math.max(displayPos,near-.08))
  else if(spoken<index&&near>displayPos+1&&performance.now()>=turnRetry)
   target=Math.min(target,Math.max(displayPos,near-.8))
 }
 simElapsed+=1000*Math.max(0,plan.timeAt(target)-plan.timeAt(displayPos))
 displayPos=target
 if(displayPos>pos&&(now-paintTime>=80||displayPos===a.len||pos<a.c[index]?.m&&displayPos>=a.c[index].m)){
  paintTime=now;stepSimulation(displayPos)
 }
 if(mode==='play'){
  if(waitingForVoice()){timer=requestAnimationFrame(animateSimulation);return}
  if($('scene').hidden)moveFlatVehicle(displayPos)
  else terrain.glide(displayPos)
  timer=requestAnimationFrame(animateSimulation)
 }
}
function stepSimulation(target){
 if(mode!=='play')return
 const next=Math.min(a.len,target??pos+1)
 if(simElapsed>0)chrono.simStep(next,simElapsed,1000*(next-pos)/simElapsed)
 simElapsed=0;update(next,true);locate(a.at(pos))
 if(pos>=a.len){pause();status('Simulació acabada');fit()}
}
$('demo').onclick=()=>{
 if(mode==='play')return pause()
 unlockVoice()
 const restart=pos>=a.len
 const resume=mode==='paused'&&!restart&&pos>0
 if(speaking)hush()
 oneShot++;clearAccuracy();mode='play';follow=true
 if(restart)update(0)
 controls();progress();status('Simulació')
 locate(a.at(pos),resume?null:15)
 if(!resume){chrono.simStart();spoken=-1;turnRetry=0}else chrono.simResume()
 if(voice){
  const bend=a.c[index]
  const plan=simulationPlan(a,rideMode)
  if(bend&&spoken<index&&plan.timeAt(bend.m)-plan.timeAt(pos)<=lineSeconds(bend)+prefixTime(bend.m-pos)+2.22)replayTurn()
  else if(!resume)talk('Simulació')
 }else status('Simulació · Veu apagada')
 simElapsed=0
 cancelAnimationFrame(timer);clock=paintTime=performance.now();displayPos=pos;timer=requestAnimationFrame(animateSimulation)
}
function seek(m){
 if(mode==='gps'||!Number.isFinite(m))return
 oneShot++;clearAccuracy();spoken=-1
 if(mode!=='paused')pause()
 else hush()
 turnRetry=0;displayPos=Math.min(a.len,Math.max(0,m))
 chrono.clear()
 follow=true;update(m);controls();locate(a.at(pos),16)
 status(pos>=a.len?'Simulació acabada':'Simulació en pausa')
}
$('seek').oninput=e=>seek(+e.target.value)
function jumpBend(step){
 const target=(index<0?a.c.length:index)+step
 const bend=a.c[target]
 if(bend)seek(Math.max(0,bend.m-1))
}
$('prev').onclick=()=>jumpBend(-1)
$('forward').onclick=()=>jumpBend(1)
$('flip').onclick=()=>select(r,!rev)
new ResizeObserver(()=>{
 map.invalidateSize({pan:false})
 if(!follow)fitMap()
}).observe($('map'))
function modal(title,html){
 $('heading').textContent=title;$('content').innerHTML=html
 $('modal').showModal();$('modal').scrollTop=0
}
$('gps').onclick=()=>{
 if(mode==='gps'){
  const hadSession=chrono.started
  select(r,rev)
  if(hadSession){status(chrono.saved?'Sessió parcial desada':'No s’ha pogut desar');chrono.history('gps')}
  return
 }
 if(!navigator.geolocation)return status('GPS no disponible')
 if(mode==='play')pause()
 oneShot++
 enableAudio()
 modal('Abans de sortir','<button id="changeStart"></button><button id="checkVoice">'+(voice?'Prova la veu del copilot':'Veu silenciada · Activa i prova')+'</button>'+routeNotice()+'<p>Amb el vehicle aturat, comprova el sentit del tram i activa la ubicació precisa. Espera que el GPS indiqui ±12 m o menys i que acabi el compte enrere de 3 segons. El compte enrere espera una lectura prou precisa a prop del traçat. Mantén RAL·LIURE en primer pla.</p><div class="intro"><b>Cronòmetre automàtic</b><p>La sessió es desa en aquest navegador des del final del compte enrere. Per registrar un temps de tram, espera a la sortida i travessa els 10 m inicials amb el GPS a punt. La meta és 10 m abans del final. Si comences més tard o perds el senyal, es conserva la sessió com a parcial, sense coordenades.</p></div><label class="closed"><input type="checkbox" id="closed"> Soc en un tram tancat al trànsit i vull veure la diferència de temps en directe.</label><p class="note">En carretera oberta veuràs la comparació al final. El límit del mapa pot estar desactualitzat. Respecta sempre la senyalització.</p><small>El dispositiu processa les dades del GPS. En 2D, OpenFreeMap o OpenStreetMap poden rebre la zona visible si falta cartografia local. Per a les rutes del catàleg, Open-Meteo rep punts aproximats del traçat.</small><button class="primary" id="start">Comença</button>')
 $('changeStart').textContent=$('ends').textContent+'  ⇄'
 $('changeStart').onclick=()=>{select(r,!rev);$('changeStart').textContent=$('ends').textContent+'  ⇄'}
 $('checkVoice').onclick=()=>{
  unlockVoice();voice=true;audioButton()
  const msg=callout(50,{side:'esquerra',type:'Tancada'})
  $('checkVoice').textContent='Provant la veu…'
  talk(msg,prefs.style,prefs.voices[prefs.style],true)
 }
 $('start').onclick=()=>{unlockVoice();turnRetry=0;const closed=$('closed').checked;$('modal').close();gps(closed)}
}
$('loc').onclick=locateOnce
$('choose').onclick=()=>openRoutes()
$('file').onchange=importFile
$('info').onclick=()=>{if(mode==='play')pause();modal('Com funciona RAL·LIURE',routeNotice()+'<p>Prem «Com arribar-hi» per obrir Waze amb el punt de sortida del sentit triat. Només s’envien les coordenades d’aquest punt. Si inverteixes el sentit, canvia la destinació. A les pistes, comprova els accessos abans de sortir.</p><p>Toca el logotip per tornar a l’inici o «Rutes» per veure la categoria actual.</p><p>En 3D la càmera segueix el recorregut. Arrossega per girar o inclinar la vista i toca la icona d’ubicació per recuperar el seguiment. En 2D, el nord sempre és a dalt. Amb dos dits pots apropar o allunyar la vista. El relleu, l’amplada del traçat i el perfil són orientatius. Toca el perfil per explorar el tram en simulació. Per veure els carrers, prem 2D. OpenStreetMap rep la zona visible. Les dades GPS i els fitxers GPX es processen al dispositiu.</p><p>Toca el senyal de velocitat per veure els límits en aquest sentit. El guió indica que el límit és desconegut o que el GPS és incert. En simulació, prem la fletxa circular per tornar a la vista prèvia. Si ocultes l’app, el seguiment GPS s’atura i es torna a comprovar quan hi tornes. El punt blanc marca l’inici estimat del proper revolt. La icona del vehicle estima la teva posició al tram a partir de la ubicació, el rumb i el moviment. Si surts del tram, mostra la lectura del mòbil. En 2D, el cercle mostra la lectura original del GPS i el seu marge aproximat. El color ambre indica poca precisió o un punt allunyat del traçat.</p><p>L’anàlisi agrupa canvis de rumb d’almenys 25°. La dificultat estima la curvatura màxima, de l’1 (revolt obert) al 5 (molt tancat). Pot confondre cruïlles i revolts.</p><p>El copilot adapta els avisos al temps estimat fins al revolt, a la durada de la frase i als revolts enllaçats. La geometria del mapa i els retards del GPS poden afectar el moment de l’avís. L’app no mesura l’estat del ferm ni la visibilitat. L’SCT només cobreix les incidències publicades. Configura l’app amb el vehicle aturat.</p><p>Els GPX només es conserven durant aquesta sessió. L’historial de temps es desa en aquest navegador. Els avisos de trànsit i vent es consulten per internet. Traçats de <a href="https://www.openstreetmap.org/copyright">OpenStreetMap (ODbL)</a> i OSRM. Relleu d’<a href="https://registry.opendata.aws/terrain-tiles/">AWS Terrain Tiles</a>. Cartografia © <a href="https://openstreetmap.org/copyright">OpenStreetMap</a> · <a href="https://openfreemap.org">OpenFreeMap</a> · © OpenMapTiles. <a href="cartography.txt">Llicències del mapa</a> · Leaflet. <a href="veus.txt">Crèdits de les veus integrades</a>.</p>')}
const guidance=createGuidance(),chrono=createChrono(),alerts=createAlerts()
initGarage()
if(location.hash==='#temps-orrius'||location.search==='?temps=orrius'){
 closeGarage();rideMode='car';select(routes[2],true);chrono.history('gps')
}
