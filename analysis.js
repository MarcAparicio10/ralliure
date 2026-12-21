const dx=(a,b)=>(b[1]-a[1])*111195*Math.cos((a[0]+b[0])*Math.PI/360),dy=(a,b)=>(b[0]-a[0])*111195
const dist=(a,b)=>Math.hypot(dx(a,b),dy(a,b)),bearing=(a,b)=>Math.atan2(dx(a,b),dy(a,b))*180/Math.PI,delta=(x)=>(x+540)%360-180
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)
function analyze(p){
 let d=[0],c=[]
 for(let i=1;i<p.length;i++)d.push(d[i-1]+dist(p[i-1],p[i]))
 let len=d.at(-1)
 function at(m){
 if(m<=0)return p[0];if(m>=len)return p.at(-1)
 let i=0,j=d.length-1
 while(j-i>1){let k=(i+j)>>1;if(d[k]<m)i=k;else j=k}
 return mix(p[i],p[j],(m-d[i])/(d[j]-d[i]))
 }
 let part
 for(let m=20+(len%10)/2;m<=len-20+0.00001;m+=10){
 let turn=delta(bearing(at(m+5),at(m+25))-bearing(at(m-25),at(m-5)))/3
 if(Math.abs(turn)<2)continue
 if(!part||turn*part.a<0||m-part.last>30){part={a:0,m:m-15,last:m,peak:0};c.push(part)}
 part.last=m;part.a+=turn;part.peak=Math.max(part.peak,Math.abs(turn))
 }
 // The 50 m heading filter above detects a bend before the line actually
 // turns. Locate its entry and exit on the original polyline. Discard
 // isolated low-angle drift and split the gap between neighbouring bends.
 c=c.filter(v=>Math.abs(v.a)>=25)
 const turns=[]
 for(let j=1;j+1<p.length;j++){
  const m=d[j],r=Math.min(5,m,len-m)
  if(r<.5||m===d[j-1])continue
  const change=delta(bearing(at(m),at(m+r))-bearing(at(m-r),at(m)))
  if(Math.abs(change)>.18)turns.push({m,change,span:Math.min(d[j+1]-m,m-d[j-1])})
 }
 let cursor=0
 c=c.map((v,i)=>{
  const left=i?Math.max(v.m-5,(c[i-1].last+v.m+15)/2):Math.max(0,v.m-5)
  const right=Math.min(v.last+20,c[i+1]?(v.last+c[i+1].m+15)/2:len)
  while(cursor<turns.length&&turns[cursor].m<left)cursor++
  const arcs=[]
  let total=0
  for(let k=cursor;k<turns.length&&turns[k].m<=right;k++){
   const h=turns[k]
   if(h.change*v.a<=0)continue
   const weight=Math.abs(h.change)
   total+=weight;arcs.push({...h,weight})
  }
  function edge(reverse){
   let budget=Math.min(8,total*.115)
   for(let j=0;j<arcs.length;j++){
    const t=arcs[reverse?arcs.length-1-j:j]
    budget-=t.weight
    if(budget<=0){
     const pad=Math.min(9,t.span*.44)*Math.min(1,(total-t.weight)/15)
     return reverse?Math.min(right,t.m+pad):Math.max(left,t.m-pad)
    }
   }
   return reverse?v.last:v.m
  }
  const m=edge(false),last=edge(true)
  // Locate the strongest change of heading inside this particular bend.
  let apex=m,best=-Infinity
  for(let x=m;x<=last;x+=2){
   const strength=delta(bearing(at(x),at(x+15))-bearing(at(x-15),at(x)))*Math.sign(v.a)
   if(strength>best){best=strength;apex=x}
  }
  const angle=Math.abs(v.a),r=573/v.peak
  // A single short kink in a sparsely sampled road can have a high
  // instantaneous curvature. Don't label every 25° deflection "tancada".
  const sharpness=r<38?5:r<60?4:r<95?3:r<155?2:1
  const level=Math.min(sharpness,angle<37?3:angle<55?4:5)
  return {...v,m,last,apex,level,type:angle>145?'Paella':level>=4?'Tancada':level>=3?'Mitjana':'Oberta',side:v.a>0?'dreta':'esquerra'}
 })
 return {p,c,len,d,at,near(q,previous){
 let best={err:Infinity},local={err:Infinity}
 for(let i=1;i<p.length;i++){
 let a=p[i-1],b=p[i],l=d[i]-d[i-1];if(!l)continue
 let t=Math.max(0,Math.min(1,(dx(a,q)*dx(a,b)+dy(a,q)*dy(a,b))/l**2)),err=dist(q,mix(a,b,t))
 const m=d[i-1]+l*t
 let close=previous!=null&&Math.abs(m-previous)<80
 if(err<best.err||close&&err<local.err){
  const hit={err,m,heading:bearing(a,b)}
  if(err<best.err)best=hit
  if(close&&err<local.err)local=hit
 }
 }return local.err<best.err+5&&local.err<=28?local:best
 }}
}
