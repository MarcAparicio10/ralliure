// Fixed public SCT feed. All matching happens locally, including for imported tracks.
const minute=60000
const noticeNames={
 MaintenanceWorks:'Obres',ConstructionWorks:'Obres',Accident:'Accident',AbnormalTraffic:'Retencions',
 NetworkManagement:'Restriccions',PoorEnvironmentConditions:'Mal temps',VehicleObstruction:'Vehicle a la via',
 GeneralObstruction:'Obstacle',EnvironmentalObstruction:'Obstacle natural',AnimalPresenceObstruction:'Animals',
 NonWeatherRelatedRoadConditions:'Ferm en mal estat',WeatherRelatedRoadConditions:'Ferm afectat',RoadOrCarriagewayOrLaneManagement:'Restriccions'
}
function parseSCT(source,now=Date.now()){
 const doc=new DOMParser().parseFromString(source,'application/xml')
 const all=(node,tag)=>Array.from(node.getElementsByTagNameNS('*',tag))
 const read=(node,tag)=>node.getElementsByTagNameNS('*',tag)[0]?.textContent.trim()||''
 const stamp=Date.parse(read(doc,'publicationTime'))
 if(doc.querySelector('parsererror')||!Number.isFinite(stamp)||!read(doc,'nationalIdentifier')||!all(doc,'payloadPublication').length)throw Error('Format SCT')
 const list=[],situations=all(doc,'situation')
 if(situations.length&&!all(doc,'situationRecord').length)throw Error('Sense registres llegibles')
 for(const situation of situations){
  if(read(situation,'informationStatus')!=='real')continue
  for(const record of all(situation,'situationRecord')){
   if(read(record,'validityStatus')!=='active'||Date.parse(read(record,'overallStartTime'))>now||Date.parse(read(record,'overallEndTime'))<now)continue
   const road=read(record,'roadNumber').toUpperCase()
   const type=(record.getAttributeNS('http://www.w3.org/2001/XMLSchema-instance','type')||'').split(':').pop()
   const closed=['roadClosed','carriagewayClosures','roadOrCarriagewayOrLaneManagement'].includes(read(record,'roadOrCarriagewayOrLaneManagementType'))||read(record,'networkManagementType')==='roadClosed'
   const title=closed?'Via tallada':noticeNames[type]||'Incidència'
   const coords=all(record,'pointCoordinates').map(p=>[parseFloat(read(p,'latitude')),parseFloat(read(p,'longitude'))])
    .filter(([x,y])=>x>39&&x<44&&y>-1&&y<4)
   const km=all(record,'referencePointDistance').map(x=>Number(x.textContent)/1000).filter(Number.isFinite)
   const id=record.getAttribute('id')||situation.getAttribute('id')
   list.push({id,title,road,coords,km})
  }
 }
 return {list,stamp}
}
function selectNotices(data,route,ref){
 const imported=ref==='GPX'||ref==='PISTA',result=[],seen=new Set()
 let south=90,north=-90,west=180,east=-180
 for(const [x,y] of route.p){
  south=Math.min(south,x);north=Math.max(north,x);west=Math.min(west,y);east=Math.max(east,y)
 }
 const near=([x,y])=>x>=south-.0015&&x<=north+.0015&&y>=west-.002&&y<=east+.002
 for(const entry of data.list){
  if(!imported&&!(Array.isArray(ref)?ref:[ref]).includes(entry.road))continue
  const projected=entry.coords.filter(near).map(p=>route.near(p)).filter(q=>q.err<=(imported?45:100)).map(q=>q.m).sort((a,b)=>a-b)
  if(imported&&!projected.length)continue
  // A segment can span the whole route, or only one end may be geocoded.
  // Never infer an exact warning distance by drawing a straight line between remote endpoints.
  const located=projected.length===entry.coords.length&&projected.length>0
  const start=located?projected[0]:null,end=located?projected.at(-1):null
  const key=entry.road+'|'+entry.title+'|'+entry.km.join('-')+'|'+(start==null?'':Math.round(start/100))
  if(seen.has(key))continue
  seen.add(key);result.push({...entry,start,end})
 }
 return result.sort((l,r)=>(l.start??Infinity)-(r.start??Infinity))
}
function weatherSample(data){
 const rows=(Array.isArray(data)?data:[data]).map(x=>x.current)
 if(!rows.length||rows.some(x=>!x||![x.wind_speed_10m,x.wind_gusts_10m,x.time].every(Number.isFinite)))throw Error('Format del vent')
 return {speed:Math.round(Math.max(...rows.map(x=>x.wind_speed_10m))),gust:Math.round(Math.max(...rows.map(x=>x.wind_gusts_10m))),stamp:Math.min(...rows.map(x=>x.time))*1000}
}
function createAlerts(){
 const traffic=L.layerGroup().addTo(map),warned=new Set(),windCache=new Map(),windJobs=new Set(),retryAfter=new Map()
 let data,notices=[],wind,windKey,coordinates,scope,windOpt=false,trafficError=false,windError=false
 let pendingTraffic=false,checked=0,threshold=50,lastRender=-Infinity
 const region=()=>a.p.some(([x,y])=>x>=40.47&&x<=42.9&&y>0&&y<3.45)
 let covered=false
 try{const t=Number(localStorage.getItem('revolt-gust'));if([30,50,70].includes(t))threshold=t}catch{}
 const fresh=(item,mins)=>!!item&&item.stamp<=Date.now()+5*minute&&Date.now()-item.stamp<mins*minute
 const format=ms=>new Date(ms).toLocaleString('ca-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
 const windOK=()=>fresh(wind,35)&&!windError
 const trafficOK=()=>covered&&fresh(data,45)&&!trafficError&&Date.now()-checked<5*minute
 const windy=()=>windOK()&&wind.gust>=threshold
 const markers=()=>trafficOK()?notices.filter(n=>n.start!=null).slice(0,20):[]
 async function request(url,xml=false){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12500)
  try{
   const res=await fetch(url,{signal:controller.signal,credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'})
   if(!res.ok)throw Error('HTTP '+res.status)
   return xml?await res.text():await res.json()
  }finally{clearTimeout(timer)}
 }
 function rebuild(){
  notices=data&&covered?selectNotices(data,a,r.roads?.length?r.roads:r.ref):[]
  traffic.clearLayers()
  for(const event of markers()){
   L.marker(a.at(event.start),{icon:L.divIcon({className:'riskPin',iconSize:[22,22],html:'!'}),interactive:false,keyboard:false}).addTo(traffic)
  }
  terrain.refresh();paint()
 }
 async function refresh(force=false){
  if(document.hidden)return
  const now=Date.now()
  if(covered&&!pendingTraffic&&(force||!checked||now-checked>=(trafficError?minute:2*minute))){
   pendingTraffic=true
   request('https://nap.dgt.es/datex2/sct/SituationPublication/all/content.xml',true).then(raw=>{
    data=parseSCT(raw);trafficError=false
   }).catch(()=>{trafficError=true}).finally(()=>{
    checked=Date.now();pendingTraffic=false;rebuild()
   })
  }
  if(coordinates&&!windJobs.has(windKey)&&(force||now>=(retryAfter.get(windKey)||0)&&(!wind||now-wind.checked>=10*minute||windError))){
   loadWind(windKey)
  }
  paint()
 }
 async function loadWind(key){
  windJobs.add(key)
  const url='https://api.open-meteo.com/v1/forecast?'+key+'&current=wind_speed_10m,wind_gusts_10m,wind_direction_10m&timeformat=unixtime'
  try{
   for(let attempt=0;attempt<2;attempt++){
    try{
     const item={...weatherSample(await request(url)),checked:Date.now()}
     if(!fresh(item,35))throw Error('Dades antigues')
     windCache.set(key,item);retryAfter.delete(key)
     if(key===windKey){wind=item;windError=false}
     return
    }catch(error){
     if(attempt||/HTTP 4/.test(error.message)||navigator.onLine===false)break
     await new Promise(resolve=>setTimeout(resolve,1800))
     if(document.hidden||key!==windKey)return
    }
   }
   retryAfter.set(key,Date.now()+2*minute)
   if(key===windKey)windError=true
  }finally{windJobs.delete(key);paint()}
 }
 function change(){
  warned.clear();lastRender=-Infinity
  if(scope!==r)windOpt=false
  scope=r;covered=region();windError=false
  const points=[...new Set([0,.5,1].map(f=>a.at(f*a.len).map(n=>n.toFixed(2)).join('|')))].sort().map(t=>t.split('|'))
  coordinates=r.ref==='GPX'&&!windOpt?'':'latitude='+points.map(x=>x[0]).join(',')+'&longitude='+points.map(x=>x[1]).join(',')
  windKey=coordinates;wind=windCache.get(windKey);windError=retryAfter.has(windKey)
  rebuild();refresh()
 }
 function ahead(){
  const m=mode==='gps'&&lastFix?.ok?pos:0
  return trafficOK()?notices.filter(n=>n.end==null||n.end+70>=m):[]
 }
 function paint(){
  const items=ahead(),near=items[0],active=mode==='gps'&&lastFix?.ok
  let label=!covered?'Sense cobertura SCT':!trafficOK()?(pendingTraffic&&!data?'Consultant l’SCT':data&&!trafficError?'SCT sense actualitzar':'SCT no disponible'):items.length?items.length+(items.length>1?' avisos':' avís'):'Cap avís de l’SCT'
  if(active&&near){
   label=near.title+(near.start==null?' · via':near.start>pos?' · '+distance(near.start-pos):' · zona')
  }
  const gust=!coordinates?'Activa el vent':windOK()?'Ratxes '+wind.gust+' km/h':windJobs.has(windKey)?'Vent…':'Vent sense dades'
  $('riskLabel').textContent=label;$('gustLabel').textContent=gust
  $('riskButton').classList.toggle('warn',!!near)
  $('windButton').classList.toggle('warn',windy())
  $('riskButton').classList.toggle('offline',!trafficOK())
  $('windButton').classList.toggle('offline',!windOK())
  if($('modal').open&&$('alertData'))details()
 }
 function notify(){
  if(mode!=='gps'||!lastFix?.ok||!voice||speaking||document.hidden)return
  const upcoming=a.c[index]
  if(upcoming&&upcoming.m-pos<=260&&upcoming.m-pos>=25&&spoken!==index)return
  const warningKey=item=>item.start==null?item.road+' '+item.title:item.id
  const incident=ahead().find(item=>!warned.has(warningKey(item))&&(item.start==null||item.start-pos<=900))
  if(incident){
   warned.add(warningKey(incident))
   const where=incident.start==null?'en aquesta carretera':isTrail()||r.ref==='GPX'?'a prop de la ruta':'al tram'
   talk('Atenció. '+incident.title+' '+where+'.',prefs.style,'device-alert',false,['Atenció',incident.title,where[0].toUpperCase()+where.slice(1)])
  }else if(windy()&&!warned.has('gust')){
   warned.add('gust');talk('Atenció. Es preveuen ratxes de vent.',prefs.style,'device-alert')
  }
 }
 function update(){
  if(mode!=='gps')return
  if(Math.abs(pos-lastRender)>8){paint();lastRender=pos}
  notify()
 }
 function details(){
  const panel=$('alertData')
  if(!panel)return
  panel.replaceChildren()
  function line(tag,content,cl=''){
   const el=document.createElement(tag);el.className=cl;el.textContent=content;panel.append(el)
  }
  line('h3','Ratxes de vent')
  if(windOK()){
   line('div',wind.gust+' km/h · vent '+wind.speed+' km/h',windy()?'accent':'')
   line('small','Màxims estimats en diversos punts de la ruta · '+format(wind.stamp)+'. No és una mesura presa a la carretera.')
  }else line('p',!coordinates?'Per consultar el vent, Open-Meteo necessita fins a tres punts del GPX arrodonits a dos decimals. No rep la teva ubicació en directe.':windJobs.has(windKey)?'Consultant la previsió…':'No hi ha cap previsió recent disponible.','note')
  line('h3','Incidències · Catalunya')
  if(!trafficOK())line('p',!covered?'Fora de l’àrea de cobertura de l’SCT.':pendingTraffic?'Consultant l’SCT…':trafficError?'No s’ha pogut contactar amb l’SCT.':data?'Dades antigues. Avisos de trànsit en pausa.':'Sense dades de l’SCT.','note')
  else if(!notices.length)line('p','No s’han publicat incidències que coincideixin amb el traçat. Hi pot haver perills.','note')
  if(covered&&data)line('small','SCT via DGT · Publicació '+format(data.stamp))
  if(trafficOK())for(const item of notices){
   line('b',item.title+' · '+(item.road||'via propera'),'eventName')
   const place=item.start==null?'Mateixa carretera · sense confirmar al tram':(isTrail()||r.ref==='GPX'?'A prop de la ruta':'Zona aproximada')+' · a '+distance(item.start)+' de la sortida'
   line('small',place+(item.km.length?' · PK '+[...new Set(item.km)].join(' – '):''))
  }
 }
 function open(){
  if(mode==='play')pause()
  modal('Avisos del tram','<div id="alertData"></div><button id="allowWind" hidden>Consulta el vent per a aquest GPX</button><label for="gustLimit">Avisa’m de les ratxes a partir de</label><select id="gustLimit"><option value="30">30 km/h</option><option value="50">50 km/h</option><option value="70">70 km/h</option></select><button id="again">Actualitza els avisos</button><button id="testAlert">Prova l’avís de vent</button><p class="note">Amb l’app visible, el trànsit s’actualitza cada 2 min i el vent cada 10 min. Pots definir el llindar de vent. Si tens el GPS i la veu actius, sentiràs l’avís quan hi hagi prou temps entre revolts. El triangle indica una zona aproximada. La incidència pot afectar el sentit contrari.</p><small>Fonts · <a href="https://nap.dgt.es/es/dataset/incidencias-sct" target="_blank" rel="noopener">Servei Català de Trànsit / DGT</a> · <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>)</small>')
  details()
  $('testAlert').hidden=mode==='gps'
  $('testAlert').onclick=()=>talk('Atenció. Es preveuen ratxes de vent.',prefs.style,'device-alert',true)
  $('modal').addEventListener('close',()=>{if(!$('modal').open&&mode!=='gps')hush()},{once:true})
  $('allowWind').hidden=!!coordinates
  $('allowWind').onclick=()=>{windOpt=true;$('allowWind').hidden=true;change()}
  $('gustLimit').value=threshold
  $('gustLimit').onchange=e=>{threshold=+e.target.value;try{localStorage.setItem('revolt-gust',threshold)}catch{};paint()}
  $('again').onclick=()=>{refresh(true);$('again').disabled=true;setTimeout(()=>{if($('again'))$('again').disabled=false},4000)}
 }
 $('riskButton').onclick=$('windButton').onclick=open
 function check(){
  if(!a)return
  if(document.hidden)return
  if(!trafficOK()&&traffic.getLayers().length){traffic.clearLayers();terrain.refresh()}
  refresh();notify()
 }
 setInterval(check,15000)
 document.addEventListener('visibilitychange',check)
 window.addEventListener('online',()=>a&&refresh(true))
 return {change,markers,update,start(){warned.clear();lastRender=-Infinity;refresh()},paint}
}
