// Fixed distance gates make forward and reverse runs comparable within each direction.
// The database contains no location fixes, only a route key, splits and summaries.
function lapKey(points){
 let hash=2166136261
 for(const p of points)for(const value of p)hash=Math.imul(hash^Math.round(value*1e6),16777619)
 return (hash>>>0).toString(36)+'-'+points.length
}
function lapTime(ms){
 if(!Number.isFinite(ms))return '—'
 const ticks=Math.max(0,Math.floor(ms/100))
 return String(Math.floor(ticks/600)).padStart(2,'0')+':'+String(Math.floor(ticks/10)%60).padStart(2,'0')+','+ticks%10
}
function lapDiff(ms){
 if(!Number.isFinite(ms))return '—'
 const tenths=Math.round(Math.abs(ms)/100)
 return (tenths===0?'±':ms<0?'−':'+')+(tenths<600?(tenths/10).toFixed(1).replace('.',',')+' s':lapTime(tenths*100))
}
class Passage {
 constructor(length,ref,sim=false){
  this.start=sim?0:10;this.end=sim?length:length-10
  this.sections=Math.min(1200,Math.ceil((this.end-this.start)/20))
  this.ref=Array.isArray(ref?.splits)&&ref.splits.length===this.sections+1&&ref.splits.every(Number.isFinite)?ref:null
  this.elapsed=0;this.max=null;this.delta=null
  this.splits=[0];this.vel=[];this.sim=sim
 }
 velocity(m,time,speed,accuracy,p){
  // Prefer receiver speed. If unavailable, use distance over a full second or more.
  let v=Number.isFinite(speed)&&speed>=0?speed:null
  this.anchor??=p
  if(time-this.anchor.time>=1000){
   if(v==null&&accuracy<=15)v=1000*(m-this.anchor.m)/(time-this.anchor.time)
   this.anchor={m,time}
  }
  if(v!=null&&v<90&&accuracy<=20){
   this.vel.push(v*3.6)
   if(this.vel.length>3)this.vel.shift()
   if(this.sim||this.vel.length===3){
    const value=this.sim?v*3.6:[...this.vel].sort((a,b)=>a-b)[1]
    this.max=Math.max(this.max||0,Math.round(value))
   }
  }
 }
 put(m,time,speed=null,accuracy=0){
  if(this.done||this.rejected||!Number.isFinite(time)||!Number.isFinite(m))return
  const p=this.prev
  if(p&&time<=p.time)return
  if(!p){
   if(m>this.start){this.rejected='Inici fora de la zona de sortida';return}
   this.prev={m,time}
   if(this.sim)this.zero=time
   return
  }
  m=Math.max(p.m,m)
  const dt=time-p.time,dm=m-p.m
  if(!this.sim&&(dt>8000||dm>dt*.085+Math.max(20,accuracy*2))){
   this.rejected='Salt del senyal GPS';return
  }
  this.prev={m,time}
  // Keep the receiver's timestamps for ordering and speed. Only the time
  // interpolation at the starting line is bounded by the countdown.
  const before=Math.max(p.time,this.armedAt??p.time)
  const when=point=>before+(time-before)*(point-p.m)/dm
  if(this.zero==null){
   if(m<=this.start)return
   if(time<=before){this.rejected='Sortida abans del compte enrere';return}
   this.zero=when(this.start)
  }
  const pos=Math.min(this.end,m)
  this.elapsed=(m>=this.end?when(this.end):time)-this.zero
  const f=(pos-this.start)*this.sections/(this.end-this.start)
  const limit=pos===this.end?this.sections:Math.floor(f)
  while(this.splits.length<=limit){
   const gate=this.start+this.splits.length*(this.end-this.start)/this.sections
   this.splits.push(Math.round(when(gate)-this.zero))
  }
  if(this.ref){
   const i=Math.min(Math.floor(f),this.sections-1),s=this.ref.splits
   this.delta=this.elapsed-(s[i]+(f-i)*(s[i+1]-s[i]))
  }
  this.velocity(m,time,speed,accuracy,p)
  if(m>=this.end)this.done=true
 }
}
function createChrono(){
 const storage='revolt-splits-1'
 let db={},memoryOnly=false,key,run,live=false,tick,simTime=0,kind
 // Reload before each commit. An installed shortcut and a second tab can
 // have different in-memory histories, even on the same device.
 const dirtyScores=new Set()
 const isRecord=x=>Number.isFinite(x?.at)&&Number.isFinite(x?.time)&&x.time>=0
 function readScores(){
  const raw=localStorage.getItem(storage)
  if(raw==null)return {}
  const parsed=JSON.parse(raw)
  if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))throw Error('Registre malmès')
  const result={}
  for(const [id,value] of Object.entries(parsed)){
   if(!/^[a-z0-9]+-\d+-[rf](?:-moto|-enduro|-four|-rally)?\/(gps|sim)$/.test(id))continue
   const recent=Array.isArray(value?.recent)?value.recent.filter(isRecord):[]
   const best=isRecord(value?.best)?value.best:recent.reduce((b,x)=>!b||x.time<b.time?x:b,null)
   if(best)result[id]={best,recent}
  }
  return result
 }
 function mergeScores(old,local){
  if(!old||!local)return local
  const best=old.best.time<local.best.time?old.best:local.best
  const rows=[...local.recent,...old.recent].sort((a,b)=>b.at-a.at)
  const recent=rows.filter((x,i)=>rows.findIndex(y=>x.at===y.at&&x.time===y.time)===i).slice(0,8)
  return {best,recent}
 }
 function syncScores(){
  try{
   const fresh=readScores()
   for(const id of dirtyScores){
    if(db[id])fresh[id]=mergeScores(fresh[id],db[id])
    else delete fresh[id]
   }
   db=fresh
   memoryOnly=dirtyScores.size>0
   return true
  }catch{memoryOnly=true;return false}
 }
 syncScores()
 // Each attempt is committed separately, without a trace or coordinates.
 // Never promote an interrupted or late-start session to the splits table.
 const prefix='ralliure-sessions-1/'
 let session=null,sessionError=false,lastSave=0
 const cache=new Map(),pendingWrites=new Set()
 function storedAttempts(k){
  const raw=localStorage.getItem(prefix+k)
  if(raw==null)return []
  const rows=JSON.parse(raw)
  if(!Array.isArray(rows))throw Error('Sessions malmeses')
  return rows.filter(x=>x&&Number.isFinite(x.at)&&Number.isFinite(x.duration))
 }
 function readAttempts(k){
  if(pendingWrites.has(k))return cache.get(k)||[]
  try{
   return storedAttempts(k)
  }catch{sessionError=true}
  return cache.get(k)||[]
 }
 function writeAttempts(k,rows){
  cache.set(k,rows)
  try{
   if(rows.length){
    const old=storedAttempts(k)
    const recent=[...rows,...old.filter(x=>!rows.some(y=>x.at===y.at))]
    const merged=recent.sort((a,b)=>b.at-a.at).slice(0,10)
    localStorage.setItem(prefix+k,JSON.stringify(merged))
    cache.set(k,merged)
   }
   else localStorage.removeItem(prefix+k)
   pendingWrites.delete(k)
  }catch{pendingWrites.add(k)}
  sessionError=pendingWrites.size>0
 }
 function snapshot(final=false){
  if(!session||session.finished)return
  const now=Date.now()
  const valid=run.done&&!run.rejected
  const row={at:session.at,duration:Math.max(0,now-session.at),progress:session.progress,
   official:valid?Math.round(run.elapsed):null,partial:run.zero!=null?Math.round(run.elapsed):null,
   lastValid:run.zero!=null?run.prev?.m:null,
   max:run.max,reason:valid?'Tram complet':run.rejected||(final?'Aturada manual abans de la meta':'Registre parcial'),
   car:session.car,finished:final||valid}
  session.finished=row.finished;session.duration=row.duration
  writeAttempts(session.key,[row,...readAttempts(session.key).filter(v=>v.at!==row.at)].slice(0,10))
  lastSave=now
 }
 function arm(t){
  if(!run||run.sim||run.done)return
  if(!session){
   session={key,at:t,progress:0,car:models[rideMode]}
   snapshot()
   tick=setInterval(render,100)
  }
  if(!run.rejected&&run.zero==null)run.armedAt=t
  render()
 }
 function retryPending(){
  if(dirtyScores.size)save()
  for(const id of [...pendingWrites])writeAttempts(id,cache.get(id))
 }
 window.addEventListener('pagehide',()=>{snapshot();retryPending()})
 window.addEventListener('pageshow',()=>{retryPending();syncScores()})
 function reasonText(why){
  return why==='Cercant senyal GPS…'||why==='Sense senyal GPS'?'Pèrdua del senyal GPS':why
 }
 function sessionHistory(source){
  if(source!=='gps')return
  const wrap=document.createElement('div')
  wrap.className='attempts'
  const add=(parent,tag,value)=>{
   const e=document.createElement(tag);e.textContent=value;parent.append(e);return e
  }
  const date=t=>new Date(t).toLocaleString('ca-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})
  const attempts=readAttempts(key)
  if(attempts.length){
   add(wrap,'h3','Sessions GPS')
   for(const item of attempts){
    const row=add(wrap,'div','')
    row.className='attempt'
    const valid=Number.isFinite(item.official)
    const active=session?.key===key&&session.at===item.at&&!session.finished
    const state=active?'live':valid?'complete':'partial'
    row.dataset.state=state
    add(row,'strong',active?'En curs':valid?'Complet':'Parcial').className='attemptStatus'
    add(row,'b',(valid?'Tram · ':'Sessió · ')+lapTime(valid?item.official:item.duration))
    add(row,'small',date(item.at))
    if(!valid){
     const completed=Math.max(0,Math.min(a.len,Number(item.progress)||0))
     const why=active?run?.rejected||'Registre en curs':item.reason||'Registre parcial'
     const last=Number.isFinite(item.lastValid)?Math.max(0,Math.min(a.len,item.lastValid)):null
     const detail=last!=null?'Últim control vàlid a '+Math.round(last).toLocaleString('ca-ES')+' m':
      completed>=a.len-10?'Arribada sense temps complet':Math.floor(completed).toLocaleString('ca-ES')+' m de '+Math.ceil(a.len).toLocaleString('ca-ES')+' m'
     add(row,'span',reasonText(why))
     add(row,'small',detail)
     const meter=add(row,'progress','')
     meter.max=a.len;meter.value=last??completed;meter.setAttribute('aria-label','Distància registrada')
    }else add(row,'span','Tram complet · '+distance(a.len))
    if(!valid&&Number.isFinite(item.partial))add(row,'small','Parcial fins a l’últim control vàlid · '+lapTime(item.partial))
    if(valid)add(row,'small','Des del compte enrere · '+lapTime(item.duration))
    if(item.car)add(row,'small',item.car+(Number.isFinite(item.max)?' · Màx. '+item.max+' km/h':''))
   }
  }
  const base=lapKey(r.p)
  for(const direction of ['r','f'])for(const type of ['car','moto','rally','enduro','four']){
   const sibling=base+'-'+direction+(type==='car'?'':'-'+type)
   if(sibling===key)continue
   const entry=db[sibling+'/gps'],other=readAttempts(sibling)
   if(!entry?.best&&!other.length)continue
   const panel=add(wrap,'details','')
   panel.open=!attempts.length&&!db[key+'/gps']
   add(panel,'summary',labels[type]+' · '+(direction==='r'?r.end+' → '+r.start:r.start+' → '+r.end))
   if(entry?.best)add(panel,'p','Millor temps · '+lapTime(entry.best.time))
   for(const row of entry?.recent||[])add(panel,'p',date(row.at)+' · '+lapTime(row.time))
   for(const row of other)if(!Number.isFinite(row.official))add(panel,'p',date(row.at)+' · Sessió '+lapTime(row.duration)+' · '+reasonText(row.reason))
  }
  if(!wrap.childElementCount&&!db[key+'/gps'])add(wrap,'p','Cap registre GPS d’aquest traçat en aquest navegador. Les versions anteriors a la V17 només desaven passades completes.')
  $('content').querySelector('.switcher').after(wrap)
 }
 const table=()=>db[key+'/'+kind]||{}
 const set=(id,v)=>{if($(id).textContent!==v)$(id).textContent=v}
 function save(id){
  if(id)dirtyScores.add(id)
  if(!syncScores())return
  try{
   localStorage.setItem(storage,JSON.stringify(db));dirtyScores.clear();memoryOnly=false
  }catch{memoryOnly=true}
 }
 function clear(){
  snapshot(true);session=null
  clearInterval(tick);tick=null;run=null;simTime=0
  $('timing').hidden=true;$('journey').classList.remove('timed')
 }
 function change(){clear();key=lapKey(r.p)+(rev?'-r':'-f')+(rideMode==='car'?'':'-'+rideMode)}
 function start(source,closed=false){
  clear();retryPending();syncScores();kind=source;live=source==='sim'||closed
  run=new Passage(a.len,table().best,source==='sim')
  if(source==='sim')run.put(0,0)
 }
 function render(){
  if(!run)return
  const full=run.done&&!run.rejected
  const active=run.zero!=null&&!run.rejected
  if(session&&!session.finished&&Date.now()-lastSave>=5000)snapshot()
  const duration=session?(session.finished?session.duration:Math.max(0,Date.now()-session.at)):0
  if(!active&&!run.rejected&&!session)return
  $('timing').hidden=false
  $('journey').classList.add('timed')
  $('stats').hidden=true
  let total=run.elapsed
  if(active&&!full&&mode==='gps')total+=Math.min(8000,Math.max(0,Date.now()-run.prev.time))
  set('lapClock',active?lapTime(total):session?lapTime(duration):'—')
  $('timing').dataset.state=full?'done':run.rejected?'partial':active?'record':'wait'
  set('timeLabel',session&&!active?'Sessió':!active?'Parcial':full?(kind==='sim'?'Fi · sim.':'Temps final'):'Temps')
  const diff=active&&(live||full)?run.delta:null
  set('lapDelta',lapDiff(diff))
  set('deltaLabel',!active?'Sense temps':!run.ref?(full?'Referència':'1a passada'):!live&&!full?'Δ al final':'Δ millor')
  $('lapDelta').className=Number.isFinite(diff)&&Math.abs(diff)>=50?(diff<0?'gain':'loss'):''
  set('lapSpeed',run.max==null?'—':String(run.max))
  set('speedLabel',kind==='sim'?'Màx. sim. km/h':'Màx. km/h')
  if(session&&active&&!full&&diff==null){
   set('deltaLabel','Sessió');set('lapDelta',lapTime(duration))
  }
  if(session&&!active){
   const why=run.rejected||''
   const hint=why.startsWith('Inici')?'Inici tardà':why.includes('Precisió')?'GPS fluix':why.includes('sortida')?'Sortida':why.includes('pausa')?'En pausa':why.includes('Fora')?'Fora tram':why.includes('sentit')?'Sentit':why?'Senyal GPS':'Sortida'
   set('deltaLabel',run.rejected?'Parcial':'Esperant')
   set('lapDelta',hint)
  }
  if((sessionError||memoryOnly)&&kind==='gps')set('speedLabel','Sense desar')
  $('timing').title=run.rejected||'Comparació amb la millor passada anterior en el mateix sentit'
 }
 function sample(m,t,v,accuracy){
  if(!run||run.done)return
  if(session)session.progress=Math.max(session.progress,m)
  if(run.rejected){
   const prev=run.partial
   if(prev&&t>prev.time&&t-prev.time<8000)run.velocity(m,t,v,accuracy,prev)
   run.partial={m,time:t};render();return
  }
  run.put(m,t,v,accuracy)
  if(run.done){
   syncScores()
   const history=table(),entry={time:Math.round(run.elapsed),max:run.max,delta:run.delta,at:Date.now()}
   history.recent=[entry,...(history.recent||[])].slice(0,8)
   if(!history.best||entry.time<history.best.time||entry.time===history.best.time&&!history.best.splits)history.best={...entry,splits:run.splits}
   db[key+'/'+kind]=history;save(key+'/'+kind)
  }
  if(run.done||run.rejected)snapshot(run.done)
  if(run.done||run.rejected&&!session)clearInterval(tick)
  else if(kind==='gps'&&run.zero!=null&&!tick)tick=setInterval(render,100)
  render()
 }
 function invalidate(why){
  if(!session){clearInterval(tick);tick=null}
  if(!run||run.done)return
  run.anchor=run.partial=null;run.vel=[]
  if(run.rejected){snapshot();return}
  if(run.zero==null){run.prev=null;snapshot();return}
  run.rejected=why;snapshot();render()
 }
 function finish(){
  snapshot(true)
  const result=run,log=session
  return ()=>{run=result;session=log;render()}
 }
 function history(source){
  if(mode==='play')pause()
  snapshot();retryPending();syncScores()
  const records=db[key+'/'+source]||{},best=records.best
  const summary=best?'<div class="recordHero"><small>Millor temps · '+(source==='sim'?'simulació':'GPS')+'</small><strong>'+lapTime(best.time)+'</strong><span>Màxima de la passada · '+(Number.isFinite(best.max)?best.max:'—')+' km/h</span></div>':'<p class="empty">Encara no hi ha cap temps complet en aquest sentit i modalitat.</p>'
  const rows=(records.recent||[]).map(item=>'<li><span>'+new Date(item.at).toLocaleString('ca-ES',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})+'</span><b>'+lapTime(item.time)+'</b><span>'+lapDiff(item.delta)+'</span><span>'+(Number.isFinite(item.max)?item.max:'—')+'</span></li>').join('')
  const canForget=mode!=='gps'&&(best||source==='gps'&&readAttempts(key).length)
  const html='<div id="courseName"></div>'+((run?.rejected&&source===kind)?'<p class="note">Sense temps oficial · '+reasonText(run.rejected)+'</p>':'')+'<div class="switcher"><button id="realTimes" aria-pressed="'+(source==='gps')+'">GPS</button><button id="simTimes" aria-pressed="'+(source==='sim')+'">Simulació</button></div>'+summary+(rows?'<ul class="results"><li><span>Data</span><span>Temps</span><span>Δ millor</span><span>km/h</span></li>'+rows+'</ul>':'')+
  '<p class="note">El delta compara el teu temps de pas amb el del teu millor registre al mateix punt. Si és negatiu, has trigat menys. La primera passada fixa la referència.</p>'+
  (source==='gps'?'<p class="note">La sessió comença quan acaba el compte enrere. El temps de tram es mesura des de 10 m després de l’inici fins a 10 m abans de l’arribada. La velocitat màxima filtra els pics del GPS i pot diferir de la del velocímetre. En carretera oberta, el delta apareix al final.</p>':'<p class="note">La pausa atura el cronòmetre. Saltar a un altre revolt o moure el control de progrés invalida la passada. Les dades són simulades.</p>')+
  '<small>'+(memoryOnly||sessionError?'No es poden desar les dades. Només es conserven durant aquesta sessió.':'Els registres es desen en aquest navegador, separats per traçat, sentit i modalitat.')+'</small>'+(canForget?'<button id="forget">Esborra aquests temps</button>':'')
  if(!$('modal').open)modal('Temps',html);else $('content').innerHTML=html
  $('courseName').textContent=labels[rideMode]+' · '+(r.name===r.start+'–'+r.end?'':r.name+' · ')+$('ends').textContent
  $('realTimes').onclick=()=>history('gps');$('simTimes').onclick=()=>history('sim')
  sessionHistory(source)
  if(canForget)$('forget').onclick=()=>{
   if($('forget').dataset.confirm){delete db[key+'/'+source];if(source==='gps')writeAttempts(key,[]);save(key+'/'+source);history(source)}
   else{$('forget').dataset.confirm='1';$('forget').textContent='Confirma que vols esborrar els temps d’aquest sentit'}
  }
 }
 $('times').onclick=()=>history(mode==='play'||mode==='paused'?'sim':'gps')
 return {change,start,sample,clear,invalidate,finish,
  arm,history,get closed(){return live},
  get progress(){return session?.progress||0},get started(){return !!session},
  get valid(){return !!run?.done&&!run.rejected},
  get saved(){return !sessionError&&!memoryOnly},
  weak(t){if(run?.prev&&t-run.prev.time>3000)invalidate('Precisió GPS insuficient')},

  simStart(){start('sim');render()},
  simResume(){
   if(!run){start('sim');invalidate('Canvi manual de posició')}
  },
  simStep(m,elapsed,rate){simTime+=elapsed;sample(m,simTime,rate,0)},
  get running(){return !!run&&run.zero!=null&&!run.rejected&&!run.done}
 }
}
