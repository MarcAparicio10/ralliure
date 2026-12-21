// Lookup is keyed by the original geometry. A reversed route also reverses
// the interval boundaries, then uses the speed for the opposite direction.
function planRoad(track,rows,back){
 const limits=[]
 const input=rows||[[0,0,0]]
 for(let j=0;j<input.length;j++){
  const i=back?input.length-j-1:j
  const start=back?Math.max(0,track.len-(input[i+1]?.[0]??track.len)):input[i][0]
  const value=input[i][back?2:1]
  if(limits.at(-1)?.value!==value)limits.push({start,value})
 }
 function floor(items,m){
  let lo=0,hi=items.length
  while(lo<hi){const j=(lo+hi)>>1;if(items[j].start<=m)lo=j+1;else hi=j}
  return lo-1
 }
 function at(m,uncertainty=0){
  const i=Math.max(0,floor(limits,m))
  const item=limits[i],after=limits[i+1]
  const ambiguous=uncertainty>0&&((i&&m-item.start<uncertainty)||(after&&after.start-m<=uncertainty))
  const next=after?.value&&after.start-m<=300&&!ambiguous?after:null
  return {value:ambiguous?0:item.value,next}
 }
 return {limits,at}
}

function createGuidance(){
 const sign=$('roadSign'),face=$('limitNow'),ahead=$('limitAhead'),board=$('roadBoard')
 let book,previous='',lastDriving
 new ResizeObserver(([entry])=>{
  const {height,width}=entry.contentRect
  board.classList.toggle('low',height<397)
  board.classList.toggle('tiny',height<288||width<355)
 }).observe(board.parentElement)
 function selectRoute(){
  book=planRoad(a,r.ref==='GPX'?null:speedProfiles[lapKey(r.p)],rev)
  previous='';lastDriving=null
 }
 function show(m,clear=false){
  if(!book)return
  const live=mode==='gps'
  const unavailable=clear||live&&(!lastFix?.ok||!current||current.acc>12||current.n.err>12)
  const {value,next}=unavailable?{value:0}:book.at(m,live?Math.max(current.acc,current.n.err||0):0)
  const label=live?'GPS':mode==='preview'?'Sortida':'Sim.'
  const remaining=next?Math.max(1,Math.ceil(next.start-m)):0
  const key=[value,next?.value,remaining,label,unavailable].join(',')
  if(previous===key)return
  previous=key
  sign.disabled=live
  face.textContent=value||'—'
  face.classList.toggle('empty',!value)
  $('limitLabel').textContent=label
  sign.setAttribute('aria-label',(value?'Límit cartogràfic de '+value+' km/h':'Límit desconegut')+(live?'':'. Mostra els límits'))
  ahead.hidden=!next
  if(next){
   $('limitAfter').textContent=next.value
   $('limitGap').textContent='en '+remaining+' m'
   ahead.classList.toggle('slower',!!value&&next.value<value)
  }
 }
 sign.onclick=()=>{
  if(mode==='gps'||!book)return
  if(mode==='play')pause()
  const kmMark=m=>(m/1000).toFixed(2).replace('.',',')
  const rows=book.limits.map(({start,value},i)=>{
   const end=book.limits[i+1]?.start??a.len
   return '<li><span>'+kmMark(start)+' – '+kmMark(end)+' km</span><strong>'+(value?value+' km/h':'Sense dades')+'</strong></li>'
  }).join('')
  modal('Límits en aquest sentit','<ol id="limitList">'+rows+'</ol><p>Les distàncies es compten des de la sortida. El guió indica que no hi ha una dada fiable. Comprova sempre la senyalització de la via.</p><small>© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · 19/12/2026 · ODbL. Les obres, els canvis recents i els panells variables no s’actualitzen en directe.</small>')
 }
 return {selectRoute,show}
}
