function direction(side){return side==='esquerra'?'a l’esquerra':'a la dreta'}
function bendLabel(c){
 return c.type==='Paella'?'Paella '+direction(c.side):(c.side==='esquerra'?'Esquerra':'Dreta')+' '+c.type.toLowerCase()
}
function advice(i){
 const c=a.c[i],next=a.c[i+1],linked=next&&next.m-c.m<105
 const left=c.side==='esquerra',tight=c.level>=4,hairpin=c.type==='Paella',label=bendLabel(c)
 let voice=left?'Deixa marge al centre.':'Deixa marge al voral.'
 let entry=tight?'Ajusta la velocitat amb la moto dreta abans d’inclinar-la. Deixa marge per si el revolt es tanca.':'Mira cap on gira la carretera. Adapta la velocitat a la distància que veus lliure.'
 let turn=left?'Deixa espai fins a l’eix de la calçada. Quan t’inclinis, mantén també el cap i l’espatlla dins del teu carril.':'Deixa espai al costat del voral. Vigila si hi ha graveta o sots i evita els canvis bruscos de direcció.'
 let exit='Quan vegis la sortida lliure, redreça la moto suaument i recupera el ritme de manera progressiva.'
 if(tight)voice='Ajusta el ritme abans de girar.'
 if(hairpin){entry='Anticipa’t al gir tancat. Entra a una velocitat que et permeti aturar-te dins del tram visible.';voice='Mira cap a la sortida.'}
 if(linked){
  exit='Tot seguit hi ha un altre revolt '+direction(next.side)+'. Deixa marge a banda i banda per canviar de direcció amb suavitat.'
  voice='Revolts enllaçats. Deixa marge.'
 }
 if(rideMode==='enduro'){
  voice='Revisa el ferm abans de girar.'
  entry='Comprova l’adherència i adapta el ritme abans del gir. Si la pista està tancada o és impracticable, gira cua.'
  turn='Mira la zona lliure de la pista. Evita les roderes fondes i deixa espai als altres usuaris.'
  exit=linked?'Tot seguit hi ha un revolt '+direction(next.side)+'. Mantén el control i la distància de seguretat.':'Abans de continuar, comprova que no hi hagi obstacles, persones ni animals a la sortida.'
 }
 if(rideMode==='four'){
  voice='Comprova el pas de l’eix posterior.'
  entry='Valora l’amplada del pas i l’estabilitat dels marges. Si tens dubtes, atura’t en un lloc segur i revisa el pas a peu.'
  turn='La roda posterior '+c.side+' descriu un radi més petit. Deixa prou espai perquè no caigui en un sot ni toqui cap roca.'
  exit='Comprova que la part del darrere ja ha passat abans de redreçar el vehicle. Deixa espai per als altres usuaris de la pista.'
 }
 const soundExit=exit
 if(linked&&rideMode==='moto')exit=exit.replace('Tot seguit','Uns '+Math.round((next.m-c.m)/5)*5+' m després')
 return {label,entry,turn,exit,voice,soundExit}
}
// Build a schematic, offset to the right of the centre line in both directions.
function diagram(c){
 const sweep=(c.type==='Paella'?158:c.level>=4?119:c.level===3?89:57)*Math.PI/180
 const sign=c.side==='dreta'?1:-1,pts=[]
 let x=0,y=0
 for(let j=0;j<=100;j++){
  const theta=sign*sweep*Math.max(0,Math.min(1,(j-24)/52))
  pts.push([x,y,theta])
  const step=j<24||j>=76?2.45:60*sweep/52
  x+=step*Math.sin(theta);y-=step*Math.cos(theta)
 }
 const extent=v=>[Math.min(...v),Math.max(...v)]
 const [l,h]=extent(pts.map(q=>q[0])),[t,b]=extent(pts.map(q=>q[1]))
 const xy=(j,offset=0)=>{
  const [u,v,a]=pts[j];return [(u+offset*Math.cos(a)).toFixed(2),(v+offset*Math.sin(a)).toFixed(2)].join(',')
 }
 const lane=pts.map((_,j)=>xy(j)).join(' '),track=pts.map((_,j)=>xy(j,11+sign*(2-5*Math.sin(Math.PI*j/100)**2))).join(' ')
 let svg='<svg class="sketch" role="img" aria-label="Esquema de revolt '+direction(c.side)+' dins del carril dret" viewBox="'+[l-37,t-37,h-l+74,b-t+74].join(' ')+'"><g fill="none" stroke-linejoin="round">'
 for(const [color,width,dash] of [['#788990',46,''],['#384249',43,''],['#d4dfe3',1.5,'7 5']])svg+='<polyline points="'+lane+'" stroke="'+color+'" stroke-width="'+width+'" stroke-dasharray="'+dash+'"/>'
 svg+='<polyline stroke="currentColor" stroke-width="3" points="'+track+'"/></g>'
 for(const [i,j] of [10,50,90].entries()){
  svg+='<g transform="translate('+track.split(' ')[j]+')"><circle r="9" stroke="#10171a" stroke-width="2" fill="currentColor"/><text y="4" text-anchor="middle" fill="#121619" font-size="12" font-weight="700">'+(i+1)+'</text></g>'
 }
 return svg+'</svg>'
}
function renderCoach(v){
 const el=$('coach'),gps=mode==='gps'
 el.hidden=!v||rideMode==='car'||(rideMode==='rally'&&gps)
 if(el.hidden)return
 el.disabled=gps
 const text=rideMode==='rally'?'Guia de l’especial':gps?advice(index).voice:rideMode==='moto'?'Traçada en moto':rideMode==='four'?'Pas del 4×4':'Lectura de la pista'
 el.innerHTML=icon(symbols[rideMode]||symbols.road)+'<span>'+text+'</span>'+(gps?'':icon(symbols.arrow))
}
function coachPage(i){
 if(!a.c[i]||mode==='gps')return
 if(mode==='play')pause()
 if(rideMode==='rally'){modal('Ral·li Catalunya',routeNotice());return}
 const q=advice(i),step=(n,title,tip)=>'<li><b>'+n+'</b><div><strong>'+title+'</strong> '+tip+'</div></li>'
 const html='<div class="guide"><div class="edge"><b>'+q.label+'</b><span>'+distance(a.c[i].m)+' des de l’inici</span></div>'+
 (rideMode==='moto'?diagram(a.c[i])+'<small>Esquema orientatiu del carril dret. La línia no representa la teva posició real.</small>':'')+
 '<ol>'+step(1,'Entrada.',q.entry)+step(2,'Revolt.',q.turn)+step(3,'Sortida.',q.exit)+'</ol>'+
 '<div class="edge gSteps"><button aria-label="Consell anterior" id="tipBack">'+icon('M15 5l-7 7 7 7')+'</button><button id="speakTip">'+icon('M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q7 7 0 14')+'Escolta</button><button id="tipNext" aria-label="Consell següent">'+icon('M9 5l7 7-7 7')+'</button></div><small id="tipNotice"></small></div>'
 const heading=(rideMode==='moto'?'Traçada':'Pista')+' · '+(i+1)+' / '+a.c.length
 if(!$('modal').open)modal(heading,html)
 else{$('heading').textContent=heading;$('content').innerHTML=html}
 $('tipBack').disabled=i===0;$('tipNext').disabled=i===a.c.length-1
 const change=j=>{hush();seek(Math.max(0,a.c[j].m-1));coachPage(j)}
 $('tipBack').onclick=()=>change(i-1);$('tipNext').onclick=()=>change(i+1)
 $('speakTip').onclick=()=>{talk(q.label+'. '+q.entry+' '+q.turn+' '+q.exit,prefs.style,'tip',true,[a.c[i].side+a.c[i].type.toLowerCase(),q.entry,q.turn,q.soundExit])}
}
