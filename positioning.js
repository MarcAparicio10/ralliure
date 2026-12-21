// Index positions in metres, using short cells to avoid scanning large GPX tracks per fix.
class RoadMatcher {
 constructor(route){
  this.route=route
  this.origin=route.p[0]
  this.scale=111195*Math.cos(this.origin[0]*Math.PI/180)
  this.index=new Map()
  this.xy=route.p.map(p=>this.project(p))
  this.reset()
  for(let i=1;i<this.xy.length;i++){
   const [u,v]=this.xy[i-1],[x,y]=this.xy[i]
   if(u===x&&v===y)continue
   for(let j=Math.floor(Math.min(u,x)/80);j<=Math.floor(Math.max(u,x)/80);j++){
    for(let k=Math.floor(Math.min(v,y)/80);k<=Math.floor(Math.max(v,y)/80);k++){
     const id=j+':'+k
     if(!this.index.has(id))this.index.set(id,[])
     this.index.get(id).push(i)
    }
   }
  }
 }
 project(p){return [(p[1]-this.origin[1])*this.scale,dy(this.origin,p)]}
 reset(){this.last=null;this.filter=null;this.recent=[];this.rest=null}
 hit(q,fix){
  const [x,y]=this.project(q),{time,acc,speed,heading}=fix
  const route=this.route,prev=this.last,dt=prev?(time-prev.time)/1000:0
  if(prev&&dt<=0)return {skip:true}
  const angleKnown=Number.isFinite(speed)&&speed>2&&speed<90&&Number.isFinite(heading)&&heading>=0&&heading<360
  const speedKnown=Number.isFinite(speed)&&speed>=0&&speed<90
  const v=speedKnown?speed:(prev?.v??0)
  const moving=prev&&prev.v!=null
  const pace=moving&&speedKnown?(prev.v+v)*.5:v
  const target=prev?(this.filter?.m??prev.m)+pace*dt:0
  const pad=prev?Math.max(14,prev.acc+acc+4):0
  const reach=prev?pad+dt*(speedKnown?Math.max(v,prev.v??0)+12:77)+3*dt*dt:Infinity
  const ids=new Set()
  for(let j=Math.floor(x/80)-1;j<=Math.floor(x/80)+1;j++)
   for(let k=Math.floor(y/80)-1;k<=Math.floor(y/80)+1;k++)
    for(const i of this.index.get(j+':'+k)||[])ids.add(i)
  let best=null,closest=Infinity
  const matches=[]
  for(const i of ids){
   const [ax,ay]=this.xy[i-1],[bx,by]=this.xy[i],u=bx-ax,b=by-ay
   const frac=Math.min(1,Math.max(0,((x-ax)*u+(y-ay)*b)/(u*u+b*b)))
   const err=Math.hypot(x-ax-frac*u,y-ay-frac*b)
   closest=Math.min(closest,err)
   if(err>28)continue
   const m=route.d[i-1]+frac*(route.d[i]-route.d[i-1])
   if(prev&&Math.abs(m-prev.m)>reach)continue
   const roadHeading=Math.atan2(u,b)*180/Math.PI
   const angle=angleKnown?Math.abs(delta(heading-roadHeading)):0
   const drift=prev?Math.abs(m-target):0
   const cost=speedKnown?.32:moving?.19:.05
   const score=err+Math.min(18,angle/9)+(prev?Math.min(32,drift*cost):0)
   const hit={m,err,heading:roadHeading,score,angle}
   matches.push(hit)
   if(!best||score<best.score)best=hit
  }
  if(closest>28)return {outside:true,err:closest===Infinity?route.near(q).err:closest}
  if(!best||best.err>closest+Math.max(6,acc*.8))return {problem:'Salt del GPS'}
  if(angleKnown&&best.angle>95)return {problem:'Sentit contrari'}
  // At intersections, don't guess a section when multiple candidates are equally credible.
  if(matches.some(p=>Math.abs(p.m-best.m)>45&&p.score-best.score<Math.max(2,acc*.4)))return {problem:'Posició ambigua'}
  if(best.err>Math.min(26,12+acc))return {outside:true,err:best.err}
  if(prev&&Math.abs(best.m-prev.m)>dt*82+Math.max(10,acc+prev.acc))return {problem:'Salt del GPS'}
  const measured=best.m
  // A phone may omit speed entirely at rest. Lock only after a compact
  // cluster, then compare against its fixed centre so slow travel still exits.
  const window=this.recent
  if(speedKnown&&speed>=.65||dt>3){window.length=0;this.rest=null}
  else{
   window.push({m:measured,time})
   while(window.length>16||time-window[0].time>3200)window.shift()
   if(this.rest!==null&&Math.abs(measured-this.rest)>Math.max(3,Math.min(10,acc*1.14))){
    this.rest=null;window.splice(0,window.length-1)
   }
   if(this.rest===null&&window.length>=3&&time-window[0].time>=1250){
    const marks=window.map(p=>p.m).sort((a,b)=>a-b)
    const radius=Math.max(2,Math.min(7,acc*.8))
    if(marks.at(-1)-marks[0]<=radius*2&&Math.abs(measured-window[0].m)<radius)
     this.rest=marks[Math.floor(marks.length/2)]
   }
   if(this.rest!==null&&!speedKnown)best.m=this.rest
  }
  // Ignore motion smaller than the uncertainty when the receiver reports a stop.
  if(prev&&speedKnown&&speed<.65&&prev.reported&&prev.v<.65){
   if(Math.abs(best.m-prev.m)>Math.max(10,acc+prev.acc))return {problem:'Salt del GPS'}
   best.m=prev.m
  }
  // Filter position and velocity along the route. Timing continues to use
  // measured crossings, never a projected or animated marker.
  const stopped=speedKnown?speed<.65:this.rest!==null
  const variance=Math.max(1.5,acc*.5)**2
  let f=this.filter
  if(!f||dt>3||stopped){
   f=this.filter={m:best.m,v:stopped?0:(speedKnown?v:null),xx:variance,xv:0,vv:speedKnown?.55:225,reported:speedKnown}
  }else{
   const measuredV=(best.m-prev.m)/dt
   const velocity=f.v??(speedKnown?v:Math.min(60,Math.max(0,measuredV)))
   const useSpeed=speedKnown&&Math.abs(v-velocity)<12+dt*9&&Math.abs(measuredV-v)*dt<pad+dt*dt*4
   const mid=useSpeed?(f.reported?(velocity+v)/2:v):velocity
   const predicted=f.m+dt*mid
   const accel=useSpeed?1.15:2.55
   const dv2=(dt*accel)**2
   const xx=f.xx+(useSpeed?(.48*dt)**2:2*f.xv*dt+dt*dt*f.vv)+dv2*dt*dt/4
   const xv=useSpeed?0:f.xv+dt*(f.vv+dv2/2)
   const innovation=best.m-predicted
   const gain=xx/(xx+variance)
   const slack=Math.min(6,acc*.78)
   const estimate=predicted+gain*innovation
   f.m=Math.max(best.m-slack,Math.min(best.m+slack,estimate))
   f.v=useSpeed?v:Math.max(0,Math.min(80,velocity+innovation*xv/(xx+variance)))
   f.vv=useSpeed?.55:Math.max(.05,f.vv+dv2-xv*xv/(xx+variance))
   f.xx=(1-gain)*xx;f.xv=(1-gain)*xv;f.reported=useSpeed
  }
  this.last={time,m:best.m,acc,v:f.v,reported:f.reported}
  best.draw=Math.min(route.len,Math.max(0,f.m))
  best.still=stopped
  best.pace=f.v;best.rawM=measured
  return best
 }
}
let drawFrame=0,visualM=null,visualTime=0
function stopGlide(){
 cancelAnimationFrame(drawFrame);visualM=null;visualTime=0
}
function drawMatched(n,time){
 const to=n.draw??n.m
 const from=visualM
 const start=performance.now(),interval=time-visualTime
 const age=Math.max(0,Date.now()-time)
 const duration=Math.max(0,Math.min(205,interval*.32,260-age,3600/Math.max(1,(to-from)*1000/Math.max(1,interval))))
 cancelAnimationFrame(drawFrame);visualTime=time
 const interpolate=from!=null&&duration>35&&Math.abs(from-to)>.4&&Math.abs(from-to)<80&&!matchMedia('(prefers-reduced-motion: reduce)').matches
 const first=interpolate?from:to
 locate(a.at(first),marker?null:16,first)
 visualM=first
 if(!interpolate)return
 function advance(now){
  if(mode!=='gps'||!marker||document.hidden)return
  const t=Math.min(1,Math.max(0,(now-start)/duration))
  visualM=from+(to-from)*t
  if(t===1){locate(a.at(to),null,to);return}
  if($('scene').hidden)moveFlatVehicle(visualM)
  else terrain.glide(visualM)
  drawFrame=requestAnimationFrame(advance)
 }
 drawFrame=requestAnimationFrame(advance)
}
