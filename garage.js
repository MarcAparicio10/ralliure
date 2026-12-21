const models={car:'Toyota GR Yaris',moto:'Ducati Panigale V2',enduro:'KTM 300 EXC',four:'Range Rover Vogue L322 · 2007',rally:'Toyota GR Yaris'}
const labels={road:'Trams',car:'Cotxe',moto:'Moto',rally:'Ral·li Catalunya',enduro:'Enduro',four:'Tot terreny 4×4'}
const routeColor='#ffd137'
const symbols={
 road:'M4 20 9 4m11 16L15 4m-3 15v-3m0-4v-2m0-4V5',
 car:'M3 11l2-6h14l2 6M2 9l2 1m18-1-2 1M3 11h18l1 2v5H2v-5l1-2M4 18v2m16-2v2M5 14h2m12 0h-2',
 moto:'M8 16a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 0 1 6.6 0zm14.5 0a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 0 1 6.6 0zM19 16l-4-11h-3M4.6 16l5.5-7H16l-4 7H4.6m7.4 0L7 9H3',
 rally:'M4 21V4q4-3 8 0t8 0v11q-4 3-8 0t-8 0m4-12v11m8-9v11M4 9q4-3 8 0t8 0M12 4v11',
 enduro:'M2 19 8 7l4 7m-2 5 7-15 6 15H2m12-9 3 2 2-2',
 four:'M2 17V9l3-5h10l3 5 4 2v6h-2M5 17H2m6 0h7M3 9h15M10 4v10M8 17.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0zm12 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0z',
 arrow:'M5 12h14m-6-6 6 6-6 6', upload:'M4 15v5h16v-5M12 15V4m-5 5 5-5 5 5'
}
let rideMode='car',browseMode='car',roadMode='car'
const isTrail=(type=rideMode)=>type==='four'||type==='enduro'
const accent=()=>routeColor
function applyCategory(){
 document.body.dataset.ride=rideMode
 $('pilot').dataset.model=rideMode
 btn('choose',symbols[rideMode],'Rutes')
 $('choose').title='Canvia de ruta · '+labels[rideMode]
 $('choose').setAttribute('aria-label','Rutes · '+labels[rideMode])
 $('coach').hidden=true
}
function goHome(){
 if(mode==='gps'){
  modal('Torna a l’inici?', '<p>Si ja ha acabat el compte enrere, es conservarà el temps de sessió com a parcial.</p><button id="keepDriving">Continua el tram</button><button id="stopAndHome" class="primary">Atura el GPS i torna a l’inici</button>')
  $('keepDriving').onclick=()=>$('modal').close()
  $('stopAndHome').onclick=()=>{
   $('modal').close()
   if(mode==='gps')select(r,rev)
   goHome()
  }
  return
 }
 openRoutes('car')
 $('garage').querySelector('.brand').focus({preventScroll:true})
}
const raceCars=[
 ['yaris','Toyota','GR Yaris','#f7f8fa'],
 ['subaru','Subaru','Impreza WRC','#4287ff'],
 ['evo','Mitsubishi','Lancer Evo VI','#ff4b45'],
 ['delta','Lancia','Delta Integrale','#7ad9f9'],
 ['models','Tesla','Model S P100D','#a8afb8'],
 ['modelx','Tesla','Model X P100D','#f1b8c5']
]
function chooseCar(id){
 const [key,make,type]=raceCars.find(c=>c[0]===id)||raceCars[0]
 models.car=models.rally=make+' '+type
 document.body.dataset.car=key
 if(['car','rally'].includes(browseMode))$('model').textContent=models.car
 if(['car','rally'].includes(rideMode)){
  marker?.getElement()?.firstElementChild?.setAttribute('aria-label',models.car)
  $('pilot').setAttribute('aria-label',models.car);terrain.refresh()
 }
 for(const b of $('cars').children)b.setAttribute('aria-pressed',String(b.dataset.choice===key))
}
function initCars(){
 for(const [id,brand,model,color] of raceCars){
  const b=document.createElement('button')
  b.dataset.choice=id;b.style.setProperty('--paint',color)
  b.innerHTML='<span class="showroom"><img alt="" src="'+id+'-hero.webp?v=27"></span><span class="carText"><small>'+brand+'</small><b>'+model+'</b></span>'
  b.onclick=()=>{chooseCar(id);try{localStorage.setItem('ralliure-car',id)}catch{}}
  $('cars').append(b)
 }
 let id
 try{id=localStorage.getItem('ralliure-car')}catch{}
 chooseCar(id)
}

function initGarage(){
 initCars()
 $('inspect').onclick=inspectCar
 document.querySelectorAll('button.brand').forEach(button=>button.onclick=goHome)
 $('coach').onclick=()=>coachPage(index)
 $('modal').addEventListener('close',()=>{if(!$('modal').open&&$('tipNotice')){hush();$('content').replaceChildren()}})
 routes.forEach(t=>{t.genre='car';t.area='Maresme'})
 routes.push(...extraRoutes)
 try{
  const saved=localStorage.getItem('revolt-catalog')
  if(Object.hasOwn(models,saved))rideMode=saved
 }catch{}
 for(const arr of [['categories','road','enduro','four'],['variants','car','moto','rally']]){
  const [id,...choices]=arr
  for(const key of choices){
   const b=document.createElement('button')
   b.dataset.category=key
   b.innerHTML=icon(symbols[key],1.8)+'<span>'+(key==='four'?'<span class="fullDirt">Tot terreny </span>4×4':labels[key])+'</span>'
   b.onclick=()=>showCategory(key==='road'?roadMode:key)
   $(id).append(b)
  }
 }
 btn('import',symbols.upload,'<span>Importa </span>GPX')
 $('import').onclick=()=>$('file').click()
 $('leave').onclick=closeGarage
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('modal').open&&!$('garage').hidden&&r)closeGarage()})
 openRoutes()
}
function routeCard(v){
 const i=routes.indexOf(v),t=summary(v),b=document.createElement('button'),meta=previews[i]
 b.dataset.i=i;b.className='course'
 b.setAttribute('aria-current',v===r&&rideMode===browseMode?'true':'false')
 const tag=v.stage||v.ref
 let view=t.icon
 if(meta){
  const pts=meta.path.split(' '),[x,y]=pts[0].split(','),[u,w]=pts.at(-1).split(',')
  view='<img alt="" loading="lazy" src="view'+i+'.webp"><svg viewBox="0 0 800 388" aria-hidden="true"><polyline points="'+meta.path+'" stroke="currentColor" fill="none" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><g stroke="#0a1113" stroke-width="4"><circle cx="'+x+'" cy="'+y+'" r="11" fill="currentColor"/><circle cx="'+u+'" cy="'+w+'" r="11" fill="white"/></g></svg>'
 }
 b.innerHTML='<span class="scenery">'+view+'<span class="code">'+tag+'</span><span class="county">'+(v.area||'GPX local')+'</span></span><span class="courseText"><span class="courseName"><strong></strong>'+icon(symbols.arrow)+'</span><span class="trip"></span></span><span class="courseStats"><span>'+km(t.len)+' <small>km</small></span><span>'+t.count+' <small>revolts</small></span><span>'+(meta?meta.max+' <small>m màx.</small>':v.ref==='GPX'?'GPX':(1000*t.count/Math.max(1,t.len)).toFixed(1).replace('.',',')+' <small>revolts/km</small>')+'</span></span>'
 b.querySelector('strong').textContent=v.name
 b.querySelector('.trip').textContent=v.start+'  →  '+v.end
 b.onclick=()=>enterRoute(v,browseMode)
 return b
}
function showCategory(key){
 browseMode=key
 $('inspection').hidden=!['car','rally','four'].includes(key)
 $('cars').hidden=!['car','rally'].includes(key)
 $('vehicleInfo').dataset.model=key
 $('model').textContent=models[key]
 if(!isTrail(key))roadMode=key
 $('garage').dataset.kind=key
 $('fileError').hidden=true
 $('variants').hidden=isTrail(key)
 for(const el of $('garage').querySelectorAll('[data-category]')){
  el.setAttribute('aria-pressed',el.dataset.category===key||el.dataset.category==='road'&&!isTrail(key))
 }
 const list=routes.filter(v=>v.genre===key)
 $('gHeading').textContent=({car:'Trams en cotxe',moto:'Trams en moto',rally:'Ral·li Catalunya',enduro:'Enduro en moto',four:'Tot terreny 4×4'})[key]
 $('total').textContent=' / '+list.length+' '+(key==='rally'?'ESPECIALS':'RUTES')
 const info={
  car:'',moto:'Repàs de la traçada de cada revolt amb un esquema del carril i consells de veu.',
  rally:'Trams del RallyRACC i trams històrics del Ral·li Catalunya i del Rally Costa Brava, sobre les carreteres actuals. Les sortides i arribades són aproximades. Consulta la font a ⓘ.',
  enduro:'Pistes de muntanya de tot Catalunya obertes a vehicles de motor segons OpenStreetMap. Comprova els permisos, l’estat del ferm i les normes dels parcs naturals abans de sortir.',
  four:'Pistes de tot Catalunya obertes a vehicles de motor segons OpenStreetMap. Consulta les restriccions d’accés, els tancaments per neu i les normes dels parcs naturals abans de sortir.'
 }
 $('gNote').textContent=info[key];$('gNote').hidden=!info[key]
 $('routeList').replaceChildren(...list.map(routeCard))
 $('more').replaceChildren();$('more').hidden=key!=='moto'
 if(key==='moto'){
  const title=document.createElement('h2'),grid=document.createElement('div')
  title.textContent='Més trams amb guia de moto';grid.className='moreGrid'
  grid.append(...routes.filter(v=>v.genre==='car'&&v.ref!=='GPX').map(routeCard))
  $('more').append(title,grid)
 }
 $('garage').scrollTop=0
}
function openRoutes(category=rideMode){
 if(mode==='gps')return
 if(mode==='play')pause()
 oneShot++;hush()
 $('leave').hidden=!r
 $('garage').hidden=false
 document.querySelector('main').inert=document.querySelector('header').inert=true
 showCategory(category)
}
function closeGarage(){
 $('garage').hidden=true
 document.querySelector('main').inert=document.querySelector('header').inert=false
 $('choose').focus({preventScroll:true})
}
function enterRoute(v,key){
 if(mode==='gps')return
 closeGarage()
 const changed=rideMode!==key||r!==v
 rideMode=key
 try{localStorage.setItem('revolt-catalog',key)}catch{}
 if(changed)select(v)
}
function routeNotice(){
 const link=r.url?'<a target="_blank" rel="noopener noreferrer" href="'+r.url+'">'+(rideMode==='rally'?(r.url.includes('rallyracc')?'Guia original del RallyRACC':'Font del tram històric'):'Informació de la zona')+' ↗</a>':''
 if(isTrail())return '<div class="intro"><b>'+labels[rideMode]+' · Accés sense confirmar</b><p>Circula només per pistes autoritzades per al teu vehicle. Comprova els permisos i les restriccions locals. L’SCT no confirma si la pista és oberta. La dificultat dels revolts no indica la del terreny.</p>'+link+'</div>'
 if(rideMode==='rally')return '<div class="intro"><b>'+(r.stage?r.area+' · '+r.stage:r.ref==='GPX'?'Ral·li · GPX':r.area)+'</b><p>Recorregut orientatiu sobre vies actuals. La sortida i l’arribada poden diferir de les de l’especial històrica. A les vies obertes respecta els límits i el sentit de circulació.</p>'+link+'</div>'
 if(rideMode==='moto')return '<div class="intro"><b>Moto · Guia de traçada</b><p>Obre «Traçada en moto» abans de sortir per repassar els revolts. El copilot afegeix consells quan hi ha prou temps. El GPS no distingeix la teva posició dins del carril.</p></div>'
 return ''
}
