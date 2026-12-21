const summaries=new WeakMap()
function summary(route){
 if(summaries.has(route))return summaries.get(route)
 const t=analyze(route.p),origin=t.p[0]
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
 const path=Array.from({length:161},(_,i)=>{
  const p=t.at(i*t.len/160),x=dx(origin,p),y=-dy(origin,p)
  x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1)
  return [x,y]
 })
 const k=46/Math.max(1,x1-x0,y1-y0)
 const d=path.map(([x,y])=>[+(29+(x-(x0+x1)/2)*k).toFixed(1),+(29+(y-(y0+y1)/2)*k).toFixed(1)])
 const value={len:t.len,count:t.c.length,icon:'<svg aria-hidden="true" viewBox="0 0 58 58"><polyline points="'+d.join(' ')+'" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.3"/><circle cx="'+d[0][0]+'" cy="'+d[0][1]+'" r="3" fill="white"/></svg>'}
 summaries.set(route,value)
 return value
}
async function loadGPX(file){
 if(file.size>8000000)throw Error('El fitxer supera els 8 MB.')
 const source=await file.text()
 if(/<!DOCTYPE/i.test(source))throw Error('Fes servir un GPX sense declaracions externes.')
 const xml=new DOMParser().parseFromString(source,'application/xml')
 if(xml.documentElement.localName!=='gpx'||xml.querySelector('parsererror'))throw Error('El fitxer no és un GPX vàlid.')
 const segments=xml.getElementsByTagNameNS('*','trkseg')
 if(segments.length!==1||segments[0].parentNode.localName!=='trk')throw Error('El GPX ha de contenir un únic segment continu.')
 const p=[]
 let len=0,n=0
 for(const el of segments[0].children){
  if(el.localName!=='trkpt')continue
  if(++n>60000)throw Error('El GPX supera els 60.000 punts.')
  const point=['lat','lon'].map(k=>{
   const field=(el.getAttribute(k)||'').trim()
   if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(field))throw Error('Coordenades no vàlides al punt '+n+'.')
   return Number(field)
  })
  if(Math.abs(point[0])>=85||Math.abs(point[1])>180)throw Error('Punt '+n+' fora del mapa.')
  const d=p.length?dist(p.at(-1),point):0
  if(p.length&&d===0)continue
  if(d>250)throw Error('Hi ha un salt de més de 250 m al punt '+n+'.')
  len+=d;p.push(point)
 }
 if(p.length<3||len<100||len>200000)throw Error('Calen tres punts diferents i un recorregut d’entre 100 m i 200 km.')
 const named=(segments[0].parentNode.getElementsByTagNameNS('*','name')[0]?.textContent||'').replace(/\s*\(sentit invers\)$/,'').trim()
 return {p,name:(named||file.name.replace(/\.gpx$/i,'')).trim().slice(0,40)||'Ruta GPX',start:'Inici',end:'Final',ref:'GPX'}
}
async function importFile(e){
 const file=e.target.files[0];if(!file)return
 e.target.value=''
 const button=$('import'),err=$('fileError'),target=browseMode
 button.disabled=true;err.hidden=true
 try{
  const route=await loadGPX(file)
  if($('garage').hidden||target!==browseMode||mode==='gps')return
  const previous=routes.find(v=>v.ref==='GPX'&&v.genre===target&&v.p.length===route.p.length&&
   v.p.every(([lat,lon],i)=>route.p[i][0]===lat&&route.p[i][1]===lon))
  if(previous){enterRoute(previous,target);return}
  route.genre=target;routes.push(route);enterRoute(route,target)
 }catch(error){if($('garage').hidden||target!==browseMode||mode==='gps')return;err.textContent=error.message||'No s’ha pogut obrir el GPX.';err.hidden=false;$('garage').scrollTop=0}
 finally{button.disabled=false}
}
