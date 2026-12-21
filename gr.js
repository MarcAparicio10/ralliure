// Body surfaces in metres. +Y towards the rear, +Z up.
function sculptCar(detail=false,tesla,classic,focus){
 const points=[],faces=[],normals=[],pi=Math.PI,abs=Math.abs,cos=Math.cos,sin=Math.sin
 const paint=0xdce1ea,black=0x0d1015,trim=0x20242b,glass=0x182431,carbon=0x21232a,
  lamp=0xf42631,red=0x8f0616,ice=0xdbeafa,rubber=0x18191b,metal=0xa4afbf,alloy=0x525d6d
 const clamp=x=>Math.min(1,Math.max(x,0)),mix=(a,b,t)=>a+(b-a)*t
 const smooth=t=>clamp(t)**2*(3-2*clamp(t))
 const cross=([a,b,c],[d,e,f])=>[b*f-c*e,c*d-a*f,a*e-b*d]
 const sub=(p,q)=>[p[0]-q[0],p[1]-q[1],p[2]-q[2]]
 // A continuous surface deformation keeps panel gaps, lamps and trim registered.
 const isL=classic==='four',isD=classic==='delta',isE=classic==='evo',isS=classic==='subaru'
 const [frontEnd,rearEnd,shoulder,axle]=({subaru:[2.24,2.1,.68,1.26],evo:[2.21,2.14,.718,1.255],delta:[2.074,1.826,.74,1.24],four:[2.324,2.636,1.09,1.44],models:[2.49,2.49,.665,1.48],modelx:[2.5,2.5,.795,1.48]})[classic||tesla]||[2.1,1.895,.712,1.28]
 function formed(p){
  if(machining)return p
  let [x,y,z]=p
  const side=Math.abs(x),end=y<0?frontEnd:rearEnd,along=Math.abs(y)
  const reach=smooth((along-end+.52)/.48),out=Math.sign(y)
  const belt=y<0?shoulder:isL?1.16:isD?.915:isE?.94:isS?.92:tesla==='modelx'?1.18:1.027
  const deep=isL?.24:.134,span=belt-deep,t=(z-deep)/span
  if(reach>0&&t<1.38){
   const f=1-smooth((t-.97)/.34)
   const bumper=(isD?.034:isL?.043:tesla?.044:isE?.064:isS?.057:.036)*Math.exp(-(((t-.394)/.205)**2))
   const chin=.022*Math.exp(-(((t-.056)/.12)**2))
   const upper=.027*smooth((t-.79)/.23)
   p[1]+=out*reach*f*(bumper+chin-upper-(isD||isL?.064:.115)*side**4)
   p[0]*=1-.045*reach*f*(1-smooth(t/.34))
  }
  if(y<-1&&z>shoulder-.046){
   const f=smooth((along-1.05)/.29)*smooth((frontEnd-along)/.18)*smooth((z-shoulder+.046)/.08)
   const crease=(side-(.475+.1*(frontEnd-along)))/.078
   p[2]+=f*(.013*Math.exp(-crease*crease)-.007*Math.exp(-((crease+.95)**2)))
  }
  if(side>.55&&along<axle+.11){
   const f=smooth((side-.55)/.2)*(1-smooth((along-axle+.54)/.45))
   const lower=(z-(isL?.39:.255)-y*.024)/.06
   p[0]+=Math.sign(x)*f*(.018*Math.exp(-lower*lower)-.014*Math.exp(-(((z-.478)/.145)**2)))
  }
  return p
 }
 function rail(c,a,b,r1,r2=r1,n=10){
  const vec=sub(b,a),axis=abs(vec[2])>.72*Math.hypot(...vec)?[1,0,0]:[0,0,1]
  function unit(v){const l=Math.hypot(...v)||1;return v.map(k=>k/l)}
  const x=unit(cross(vec,axis)),y=unit(cross(vec,x))
  grid(c,n,1,(t,q)=>a.map((v,k)=>v+vec[k]*q+mix(r1,r2,q)*(x[k]*cos(t*2*pi)+y[k]*sin(t*2*pi))))
 }
 // Tyre, inner barrel, brake package and forged spokes. Positions in the
 // cross-section are fractions of the tyre radius, depths in metres.
 let machining=false
 function runningGear(id,w,Y,R,s){
  machining=true
  const gr=id==='yaris',subaru=id==='subaru',delta=id==='delta',suv=id==='four'
  const electric=id==='models'||id==='modelx'
  const [count,finish,bore,width]={
   yaris:[10,0x101217,.734,.22],subaru:[6,0xc79440,.704,.221],
   evo:[10,0xd4d8df,.709,.226],delta:[16,0xd6dae1,.687,.211],
   four:[7,0xb6bfc7,.658,.267],models:[10,0x9097a1,.768,.247],modelx:[10,0x454954,.756,.254]
  }[id]
  const n=detail?64:28,lip=gr?0x191d23:finish,spoke=gr?0x11151c:finish
  const circle=(d,a,r)=>[s*(w+d),Y+R*r*sin(a),R+R*r*cos(a)]
  const ring=(col,a,r,b,t,k=n)=>grid(col,k,1,(u,v)=>circle(mix(a,b,v),2*pi*u,mix(r,t,v)))
  const disc=d=>(x,z)=>[s*(w+d),Y+x,R+z]
  const edge=(c,...p)=>{for(let j=2;j<p.length;j+=2)ring(c,p[j-2],p[j-1],p[j],p[j+1])}
  // Rounded shoulders, tyre bead and recess. Keep the hub circular even on flared arches.
  ring(0x0b0d12,-width,0,-width,.953)
  edge(0x151619,-width,.953,-width+.017,.989,-.033,1,-.016,.991,-.004,.963)
  edge(0x1d1e22,-.004,.963,.004,.909,.007,.86,.006,bore+.053,.002,bore+.018)
  ring(0x101115,.002,bore+.018,.003,bore)
  if(detail){
   for(const [r,c] of [[.923,0x292c31],[.904,0x141519],[bore+.057,0x2d3034],[bore+.038,0x141519]])
    ring(c,.007,r,.0075,r+.009)
   for(let j=0;j<52;j++){
    const t=j*pi/26
    grid(0x0b0d10,2,1,(u,v)=>circle(-.005-u*.044,t+.032*u+.018*v,.978+.028*u))
    if(j%13<7)grid(0x2e3135,2,1,(u,v)=>circle(.008,t+.062*u+.019*v,.834+.048*v))
   }
   for(let i=1;i<=3;i++)ring(0x07090c,-.043-i*.036,1,-.053-i*.036,1)
  }
  edge(lip,.003,bore,.011,bore-.009,.012,bore-.026,.006,bore-.045)
  ring(gr?0x0c1016:0x282e37,.006,bore-.045,-.104,bore-.057)
  ring(0x07090c,-.118,bore,-.118,0)
  const rotor=bore*(Y<0?.811:.756)
  ring(0x4c505a,-.065,rotor,-.065,.205)
  ring(0x818994,-.062,rotor,-.062,rotor-.025)
  ring(0x2f343b,-.059,rotor*.61,-.059,.208)
  if(detail){
   for(let i=0;i<6;i++)ring(i%2?0x62676e:0x575a62,-.062,rotor*(.63+i*.05),-.062,rotor*(.634+i*.05))
   for(let j=0;j<18;j++)for(const r of [.71,.887]){
    const a=pi*(j+r)/9+r*.22
    lens(0x161a20,disc(-.06),R*rotor*r*sin(a),R*rotor*r*cos(a),.004,.004,6)
   }
  }
  const brake=suv?0x535b63:0xc9101a
  const a=Y<0?pi*.5:pi*1.5
  grid(brake,10,5,(u,v)=>circle(-.041-.006*(2*v-1)**2,a+(u-.5)*1.21,rotor*(.635+.436*v-.108*(u*2-1)**4)))
  if(detail){
   grid(0x860916,10,2,(u,v)=>circle(-.047-v*.026,a+(u-.5)*1.21,rotor*(1.071-.108*(u*2-1)**4)))
   grid(0xff4630,8,1,(u,v)=>circle(-.04,a+(u-.5)*.81,rotor*(.956+.019*v)))
   for(let j=0;j<3;j++)grid(brake,2,1,(u,v)=>circle(-.038,a+(j-1)*.233+u*.098,rotor*(.6+.273*v)))
  }
  // Loft a curved face with two bevels and recessed sidewalls; never use a decal for spokes.
  const halves=gr||subaru||suv||id==='modelx'?[-1,1]:[0]
  for(let i=0;i<count;i++){
   const angle=2*pi*(i+.5)/count
   const branch=gr?.202:subaru?.199:suv?.166:.127
   for(const branchSide of halves){
    const spokePoint=(t,v,d)=>{
     const r=mix(.165,bore-.016,t)
     const sweep=electric?(.214*t+.071*t*t):id==='evo'?.073*t:0
     const split=branchSide*branch*(gr?.16+.84*smooth((t-.015)/.99):.43+.57*t)
     const thick=id==='models'?.049+.027*t+.019*t**6:gr?.034-.009*t+.006*t**9:delta?.043-.012*t:subaru?.046-.008*t:suv?.058-.006*t:.052-.017*t
     const depth=gr?.009-.036*(1-t)**2-.007*t**6:.012-.034*(1-t)**2-.011*t**5
     return circle(depth-d,angle+sweep+split+thick*v/r,r)
    }
    const slices=detail?6:3
    grid(spoke,slices,detail?4:2,(u,v)=>spokePoint(u,v*2-1,.004*(2*v-1)**2))
    if(detail)for(const e of [-1,1]){
     grid(gr?0x1e222b:finish,5,1,(u,v)=>spokePoint(u,e*(1+v*.154),.004+v*.005))
     grid(gr?0x080a0f:0x33363e,4,1,(u,v)=>spokePoint(u,e*(1.154-.08*v),.009+.021*v))
    }
   }
  }
  edge(finish,-.032,.237,-.015,.207,-.011,.169,-.011,.062)
  ring(0x090c11,-.006,.106,-.006,0)
  ring(gr?0x222836:finish,-.004,.095,-.004,.083,28)
  if(detail){
   const nuts=delta?4:5
   for(let j=0;j<nuts;j++){
    const angle=(j+.5)*pi*2/nuts,x=R*.156*sin(angle),z=R*.156*cos(angle)
    lens(0x080a0f,disc(-.007),x,z,.014,.014,12)
    lens(0x787d84,disc(-.003),x,z,.009,.009,6)
    lens(0x262b33,disc(-.001),x,z,.006,.006,6)
   }
   if(gr)for(const [x,z,r] of [[.02,.014,0],[.005,.014,0],[.017,.005,.006]])
    grid(0x89949e,16,1,(u,v)=>disc(.001)((x+.002*v)*sin(u*pi*2),r+(z+.002*v)*cos(u*pi*2)))
   else lens(0x616d7f,disc(.001),0,0,.013,.013,12)
  }
  machining=false
 }

 function grid(c,n,m,P){
  if(!detail){n=n<=4?n:Math.max(4,Math.ceil(n*.58));m=m<=3?m:Math.max(3,Math.ceil(m*.57))}
  const start=points.length,st=n+1
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
   const k=points.push(formed(P(i/n,j/m)))-1
   if(i&&j)faces.push([k-st-1,k-st,k,c],[k-st-1,k,k-1,c])
  }
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
   const k=start+j*st+i
   normals.push(cross(sub(points[i<n?k+1:k],points[i?k-1:k]),sub(points[j<m?k+st:k],points[j?k-st:k])))
  }
 }
 const stripe=(c,P,l,r,b,t,n=1,m=1)=>grid(c,n,m,(u,v)=>P(mix(l,r,u),mix(b,t,v)))
 function lens(c,P,x,y,w,h,steps=16){
  grid(c,steps,1,(u,v)=>P(x+w*cos(u*2*pi)*v,y+h*sin(u*2*pi)*v))
 }
 function trace(c,P,path,width){
  for(let j=2;j<path.length;j+=2){
   const x=path[j-2],y=path[j-1],dx=path[j]-x,dy=path[j+1]-y,l=Math.hypot(dx,dy)||1
   grid(c,Math.max(1,Math.ceil(l/.075)),1,(u,v)=>P(x+u*dx+(v-.5)*dy*width/l,y+u*dy-(v-.5)*dx*width/l))
   if(detail)lens(c,P,x,y,width*.51,width*.51,6)
  }
 }
 function patch(c,P,p,n=4,m=2){
  grid(c,n,m,(u,v)=>P(...[0,1].map(i=>mix(mix(p[i],p[i+2],u),mix(p[i+6],p[i+4],u),v))))
 }
 function outline(c,P,p){
  const q=points.length
  for(let i=0;i<p.length;i+=2)points.push(formed(P(p[i],p[i+1])))
  const N=cross(sub(points[q+1],points[q]),sub(points[q+2],points[q]))
  for(let i=q;i<points.length;i++){normals.push(N);if(i>q+1)faces.push([q,i-1,i,c])}
 }
 function oval(c,x,y,z,w,d,h,n=14){
  grid(c,n,7,(u,v)=>[x+w*cos(2*pi*u)*sin(pi*v),y+d*sin(2*pi*u)*sin(pi*v),z+h*cos(pi*v)])
 }
 // Small panel lettering, mapped directly onto each surface.
 function lettering(t,c,P,x,y,h){
  if(!detail)return
  const font={A:'25755',B:'65656',C:'34443',D:'65556',E:'74647',F:'74644',G:'34553',H:'55755',I:'72227',J:'11152',K:'55655',L:'44447',M:'57555',N:'57775',O:'75557',P:'65644',Q:'75573',R:'65655',S:'74217',T:'72222',U:'55557',V:'55552',W:'55575',X:'55255',Y:'55222',Z:'71247',0:'75557',1:'26227',2:'71247',3:'71317',4:'55711',5:'74617',6:'74757',7:'71122',8:'75757',9:'75711'}
  const k=h/5
  for(let i=0;i<t.length;i++){
   const l=font[t[i]];if(!l)continue
   const x0=x+(4*i-t.length*2+.5)*k
   for(let j=0;j<5;j++)for(let n=0;n<3;n++)if(l[j]&(4>>n)){
    const start=n
    while(n<2&&l[j]&(2>>n))n++
    stripe(c,P,x0+k*start,x0+k*(n+1),y+h/2-(j+1)*k,y+h/2-j*k)
   }
  }
 }
 if(focus){
  const r=rimRadius(focus)
  runningGear(focus,.065,-1,r,1)
  for(const p of points){p[1]+=1;p[2]+=.65-r}
  return {points,faces,normals}
 }
 if(classic)return heritage(classic,detail,{grid,stripe,lens,trace,patch,oval,lettering,rail,runningGear,points,faces,normals})
 if(tesla){
 const X=tesla==='modelx',paint=X?0xf1b8c5:0x494b51,alloy=X?0x59606b:0x89949e
 const scale=X?1.18:1.087,wheelZ=.32*scale,arch=.354*scale
 // longitudinal stations: fender width, belt, roof crown
 const S=X?[
 [-2.5,.893,.795,.83],[-2.25,.966,.899,.935],[-1.52,.994,1.034,1.069],[-1.24,.988,1.044,1.115],[-.8,.975,1.06,1.439],[-.29,.97,1.079,1.644],[.22,.969,1.101,1.685],[.83,.98,1.137,1.661],[1.43,1.001,1.197,1.535],[1.99,.985,1.23,1.342],[2.31,.955,1.209,1.251],[2.5,.901,1.183,1.201]
 ]:[
 [-2.49,.864,.665,.705],[-2.25,.933,.79,.811],[-1.49,.977,.916,.922],[-1.17,.974,.91,.951],[-.69,.95,.93,1.198],[-.18,.946,.948,1.396],[.37,.946,.972,1.443],[.89,.957,1.015,1.395],[1.44,.988,1.063,1.26],[1.945,.968,1.081,1.127],[2.285,.928,1.052,1.095],[2.49,.871,1.023,1.044]]
 const profile=(y,k)=>{
  let i=0;while(i<S.length-2&&y>S[i+1][0])i++
  const a=S[Math.max(i-1,0)],b=S[i],c=S[i+1],d=S[Math.min(i+2,S.length-1)]
  const l=c[0]-b[0],t=clamp((y-b[0])/l)
  return mix(b[k],c[k],smooth(t))+l*t*(1-t)*((1-t)*(c[k]-a[k])/(c[0]-a[0])-t*(d[k]-b[k])/(d[0]-b[0]))
 }
 const L=S.at(-1)[0],A=X?-1.22:-1.136,B=X?2.15:1.932,H=X?1.18:1.024
 const round=(x,y,z)=>y-Math.sign(y)*smooth((abs(y)-1.82)/(L-1.82))*(.245*x**6+.065*x*x+.067*smooth((.33-z)/.16))
 const door=(y,z)=>profile(y,1)-.066*(1-smooth((z-.17)/.421))-.023*Math.exp(-(((z-.478-.058*y)/.126)**2))*smooth((1.37-abs(y))/.47)-.041*smooth((z-profile(y,2)+.145)/.145)+.009*Math.exp(-(((z-profile(y,2)+.123)/.041)**2))
 const side=(s,d=0)=>(y,z)=>{let x=s*(door(y,z)+d);return [x,round(x,y,z),z]}
 const N=detail?96:48
 for(const s of [-1,1]){
  const P=side(s)
  for(const [a,b,c] of [[-L,-1.48-arch],[-1.48-arch,-1.48+arch,-1.48],[-1.48+arch,1.48-arch],[1.48-arch,1.48+arch,1.48],[1.48+arch,L]]){
   grid(paint,detail?34:17,14,(t,u)=>{
    const y=c?c-arch*cos(pi*t):mix(a,b,t)
    return P(y,mix(c?wheelZ+arch*sin(pi*t):.16,profile(y,2),u))
   })
  }
  const wing=(y,t,d=0)=>{
   const z=profile(y,2),gap=profile(y,3)-z,k=smooth(gap/.19)
   const x=s*(door(y,z)-mix(.247,.131+.244*gap,k)*t+.033*sin(pi*t)+d)
   const h=z+gap*.924*t+.022*sin(pi*t)
   return [x,round(x,y,h),h]
  }
  const roof=(y,t,d=0)=>{
   const x=wing(y,1)[0]*t,z=mix(profile(y,3),wing(y,1)[2],t*t)+d
   return [x,round(x,y,z),z]
  }
  grid(paint,N,8,(u,t)=>wing(mix(-L,L,u),t))
  grid(paint,N,10,(u,t)=>roof(mix(-L,L,u),t))
  const pane=(y,t,d)=>{
   if(!X){
    y+=.19*t*t*Math.max(0,1-(y-A))-.24*t**4*Math.max(0,1-(B-y))
    t*=.987-.05*Math.max(0,y-1.1)
   }else t*=.957
   return roof(y,t,d)
  }
  const glassSide=(d)=>(u,v)=>{
   const w=Math.min(1,Math.max(0,v))
   const start=A+.093+.613*w**1.175+.111*(1-w)**16
   const end=B-.092-.536*w**1.84-.187*(1-w)**6
   const y=mix(start,end,u)
   const t=.068+w*.833+.158*u**4*(1-w)-(.048*u**5+.075*(1-u)**6)*w
   return wing(y,t,d)
  }
  grid(black,54,10,glassSide(.009))
  for(const [a,b,col] of [[.013,.448,glass],[.476,.796,0x182431],[.817,.981,0x101e2d]]){
   grid(X?col:0x12161a,detail?23:12,10,(t,v)=>glassSide(.017)(mix(a,b,t),.036+.927*v))
  }
  for(const q of [0,1])grid(metal,54,1,(u,j)=>glassSide(.023)(u,q+(q?-1:1)*j*(X?.029:.045)))

  for(const [a,b,col] of [[A,X?.27:-.19,0x24394c],[X?.27:-.19,X?1.03:.86,0x182431],[X?1.03:.86,B,0x1c3244]]){
   grid(X?col:0x12161a,40,20,(u,t)=>pane(mix(a,b,u),t,.01))
   grid(black,1,12,(u,t)=>pane(a+u*.017,t,.013))
  }
  if(detail){
   for(let j=1;j<=8;j++)grid(0x293848,9,1,(t,v)=>pane(B-.126*j+.005*v,t*.919,.013))
   grid(0x565960,14,1,(t,v)=>roof(mix(-L+.12,A,t),.73+.009*v,.009))
   grid(black,12,1,(t,v)=>roof(A+.112-.04*t+.014*v,t*.789,.014))
  }
  if(X)grid(trim,24,1,(u,t)=>roof(.24+.84*u,.398+.013*t,.014))
  for(const path of [[-.969,-.98,-.93,-.87],[.214,.199,.16,.16],[1.402,1.28,1.077,.96]]){
   const z=profile(path[0],2)
   trace(0x52525b,side(s,.004),[path[0],z,path[1],z-.186,path[2],.398,path[3],.226],.008)
  }
  for(const y of [.061,X?.379:1.175]){
   const z=profile(y,2)-.125
   stripe(trim,side(s,.008),y-.096,y+.096,z-.018,z+.018,5)
   stripe(metal,side(s,.013),y-.092,y+.092,z-.014,z+.014,5)
  }
  stripe(X?trim:0x353740,side(s,.004),-1.09,1.09,.16,.226,22)
  stripe(metal,side(s,.009),-1.08,1.08,.222,.235,18)
  const z=X?1.128:1.004
  oval(trim,s*.946,-.836,z-.052,.11,.061,.039)
  oval(black,s*1.049,-.82,z,.117,.083,.062)
  oval(paint,s*1.052,-.846,z+.021,.117,.07,.048)
  oval(metal,s*1.049,-.754,z,.092,.014,.04)
 }
 const nose=(s,d=0)=>(x,z)=>[x,round(x,s*L,z)+s*d,z]
 for(const s of [-1,1]){
  const y=s*L,z=profile(y,2),width=door(y,z)
  grid(paint,48,13,(u,v)=>{const h=mix(.16,z,v);return nose(s)((u*2-1)*door(y,h),h)})
  for(const k of [-1,1]){
   const edge=[1,.875,.75,.625,.5,.375,.25,.125,0].map(t=>[door(y,z)-.247*t+.033*sin(pi*t),z+(profile(y,3)-z)*.924*t+.022*sin(pi*t)])
   for(let i=0;i<16;i++)grid(paint,1,1,(u,v)=>{
    const a=i+u,t=a/8,x=i<8?(width-.247)*t:mix(edge[i-8][0],edge[i-7][0],u)
    return nose(s)(x*k,mix(z,i<8?mix(profile(y,3),edge[0][1],t*t):mix(edge[i-8][1],edge[i-7][1],u),v))
   })
  }
 }
 const F=(d)=>nose(-1,d),R=d=>nose(1,d)
 const led=0xebfbff,D=X?.134:0
 for(const s of [-1,1]){
  const f=d=>(x,z)=>F(d)(s*x,z+D),r=d=>(x,z)=>R(d)(s*x,z+H)
  // Continuous hood shut line, sculpted rocker and the chrome lower lip.
  const hood=(x,y)=>[s*x,round(x,y,profile(y,3)),profile(y,3)-.021*(x/.717)**2+.006]
  trace(0x3e4651,hood,[.327,-L+.04,.491,-2.208,.643,-1.744,.674,-1.259],.008)
  trace(0x252a31,side(s,.016),[-1.01,.209,.676,.204,1.032,.284],.021)
  trace(metal,side(s,.016),[-1.002,.225,.851,.222,1.036,.283],.012)
  trace(black,F(.037),[0,.159,s*.434,.161,s*.638,.184,s*.776,.216],.037)
  trace(metal,F(.042),[0,.163,s*.392,.165,s*.568,.188,s*.73,.267],.012)
  grid(0x252c35,18,3,(u,v)=>F(.041+v*.037)(s*.748*u,.165+.03*u**4-.014*v))
  for(let j=0;j<3;j++)stripe(0x525a66,F(.028),0,s*(.555-j*.027),.213+j*.044,.219+j*.044,12)
  if(X)for(const x of [.577,.673,.74]){
   lens(0x8297aa,f(.038),x,.601,.039,.025,14)
   lens(0x162637,f(.045),x,.602,.031,.021,12)
   lens(ice,f(.052),x,.604,.019,.012,10)
  }
  if(!X){
   trace(led,f(.053),[.395,.64,.551,.576,.721,.587,.792,.635,.815,.662],.016)
   trace(0xa4afbf,f(.048),[.476,.635,.63,.604,.741,.621],.014)
  }
  trace(ice,f(.049),[.427,.638,.632,.628,.744,.637,.806,.652],.012)
  trace(0x323645,f(.043),[.392,.652,.604,.665,.78,.682],.011)
  trace(black,r(.045),[0,-.191,.315,-.2,.414,-.273,.453,-.419,.583,-.45],.008)
  trace(0xed3841,r(.04),[.384,-.147,.673,-.17,.77,-.172,.811,-.112],.011)
  trace(0xc0cedb,r(.043),[.149,-.155,.401,-.138,.551,-.148],.011)
  grid(0x270c17,18,4,(u,v)=>{
   const y=L-(.36+.123*v)*u,zz=profile(y,2)-.213+.147*v+.114*u-.082*v*u
   return side(s,.014)(y,zz)
  })
  grid(lamp,18,2,(u,v)=>{
   const y=L-.432*u,zz=profile(y,2)-.113+.022*v+.033*u
   return side(s,.023)(y,zz)
  })
  for(const [col,lo,hi,d] of [[black,-.215,-.065,.017],[lamp,-.115,-.091,.028]]){
   grid(col,9,3,(u,v)=>{
    const z=mix(lo,hi,v),a=r(.026)(.778,z),b=side(s,d)(L,profile(L,2)+z)
    return a.map((a,i)=>mix(a,b[i],u))
   })
  }
  trace(0x18191b,R(.024),[0,.337,s*.512,.327,s*.722,.269],.017)
  trace(0xa4afbf,R(.03),[0,.173,s*.44,.173,s*.672,.222],.013)
  trace(0x20242b,side(s,.014),[1.952,.217,2.26,.243,2.464,.276],.026)
  trace(0x18191b,side(s,.014),[-2.441,.278,-2.146,.211,-1.94,.188],.021)
  if(detail){
   for(let i=0;i<4;i++)stripe(0x39404a,F(.023),s*.64,s*.739,.327+i*.023,.335+i*.023,5)
   for(let i=0;i<6;i++)stripe(0x780919,r(.031),.428+i*.048,.441+i*.048,-.143,-.115,2)
  }

  patch(trim,f(.012),[.368,.655,.838,.674,.78,.539,.54,.559],22)
  patch(glass,f(.019),[.407,.649,.827,.666,.748,.573,.55,.574],22)
  trace(led,f(.024),[.407,.643,.714,.635,.818,.661,.789,.615],.022)
  lens(ice,f(.028),.656,.602,.051,.019)
  patch(0x141920,F(.012),[0,.172,s*.59,.172,s*.463,.334+D*.36,0,.341+D*.36],14)
  patch(trim,F(.012),[s*.582,.31,s*.78,.259,s*.797,.454+D*.55,s*.681,.43+D*.4],12)
  trace(metal,F(.02),[s*.644,.33,s*.751,.349,s*.76,.406],.019)
  trace(trim,f(.012),[0,.611,.398,.631],.023)
  patch(black,r(.012),[.289,-.064,.87,-.062,.801,-.235,.354,-.181],24)
  patch(red,r(.019),[.302,-.074,.856,-.069,.789,-.218,.362,-.171],24)
  trace(lamp,r(.025),[.325,-.094,.761,-.096,.839,-.082,.78,-.193,.412,-.163],.026)
  patch(metal,r(.032),[0,-.121,.45,-.113,.36,-.148,0,-.161],12)
  trace(lamp,R(.021),[s*.574,.359,s*.76,.383],.022)
  patch(trim,R(.009),[0,.16,s*.736,.16,s*.523,.331,0,.361],16)
 }
 const badge=(p,z)=>{
  patch(metal,p,[-.077,z,.077,z,.061,z-.021,-.061,z-.021])
  patch(metal,p,[-.024,z-.015,.024,z-.015,.001,z-.091,-.001,z-.091])
  trace(ice,p,[-.078,z+.009,0,z+.016,.078,z+.009],.008)
 }
 badge(F(.027),.639+D);badge(R(.026),H-.024)
 patch(0x31353c,R(.015),[-.306,H-.242,.306,H-.242,.24,H-.416,-.24,H-.416])
 stripe(ice,R(.021),-.21,.21,H-.383,H-.282)
 lettering(X?'MODEL X':'MODEL S',black,R(.03),0,H-.333,.061)
 stripe(black,R(.018),-.32,.32,.184,.198,12)
 for(const x of [-.38,-.24,.24,.38])stripe(trim,R(.021),x,x+.019,.16,.32)
 stripe(red,R(.023),.412,.594,H-.304,H-.295)
 if(detail){
  const symbols=["111101111100100","010110010010111","111101101101111","111101101101111","110101101101110"]
  symbols.forEach((glyph,j)=>{for(let i=0;i<15;i++)if(glyph[i]==="1"){
   const x=.414+j*.037+i%3*.009,h=H-.254-Math.floor(i/3)*.007
   stripe(metal,R(.022),x,x+.009,h-.007,h)
  }})
 }
 grid(X?paint:trim,40,3,(u,v)=>{const x=(u-.5)*1.63;return [x,round(x,L,.9)-.09+.124*v,H+.021+.031*v-.03*x*x]})
 grid(black,1,1,(u,v)=>[(u-.5)*1.66,(v-.5)*4.68,.17])
 for(const s of [-1,1])for(const y of [-1.48,1.48]){
  const w=profile(y,1)-.02
  const wheel=(x,t,r)=>[s*x,y+sin(t)*r*scale,wheelZ+cos(t)*r*scale]
  runningGear(tesla,w,y,wheelZ,s)
  const spokes=detail?56:24
  grid(black,spokes,1,(u,t)=>wheel(w-.19*t+.014,pi*(u-.5),arch/scale+.001))
  grid(paint,spokes,4,(u,v)=>{
   const t=pi*(u-.5),r=arch+.059*v,py=y+sin(t)*r,z=wheelZ+cos(t)*r
   return [s*(door(py,z)+.002+.017*sin(v*pi)),py,z]
  })
 }
 return {points,faces,normals}
}
 // Piecewise cubic interpolation through photographed body stations.
 const S=[
 // y, outer wing, height at shoulder, crown, base of glass, inner roof
 [-2.10,.834,.665,.691,.765,.58],[-1.91,.853,.755,.768,.781,.59],
 [-1.59,.884,.829,.837,.775,.594],[-1.29,.895,.873,.895,.764,.572],
 [-1.075,.881,.894,1.03,.765,.546],[-.74,.853,.902,1.252,.759,.536],
 [-.468,.853,.922,1.391,.765,.526],[-.167,.841,.933,1.45,.777,.526],
 [.227,.844,.947,1.456,.777,.534],[.53,.859,.969,1.445,.769,.527],
 [.85,.895,.981,1.416,.728,.517],[1.147,.914,1.016,1.389,.71,.498],
 [1.311,.913,1.034,1.35,.699,.489],[1.54,.901,1.034,1.237,.672,.491],
 [1.769,.872,1.038,1.112,.679,.509],[1.895,.831,.996,1.031,.691,.495]]
 const profile=(y,k)=>{
  let i=0;while(i<S.length-2&&y>S[i+1][0])i++
  const a=S[Math.max(i-1,0)],b=S[i],c=S[i+1],d=S[Math.min(i+2,S.length-1)]
  const l=c[0]-b[0],t=clamp((y-b[0])/l)
  return mix(b[k],c[k],smooth(t))+l*t*(1-t)*((1-t)*(c[k]-a[k])/(c[0]-a[0])-t*(d[k]-b[k])/(d[0]-b[0]))
 }
 const round=(x,y,z)=>{
  const u=abs(x),front=smooth((-y-1.49)/.61),rear=smooth((y-1.32)/.575)
  return y+front*(.058*u*u+.139*(u/.85)**5+.056*smooth((z-.38)/.31)+.039*smooth((.22-z)/.128))
    -rear*(.064*u*u+.126*(u/.85)**5+.071*smooth((z-.425)/.43)+.041*smooth((.273-z)/.131))
 }
 const front=(d=0)=>(x,z)=>[x,round(x,-2.1,z)-d,z]
 const tail=(d=0)=>(x,z)=>[x,round(x,1.895,z)+d,z]
 // Fit the doors and wheel housings to one continuous belt line. The door
 // has a lower negative scallop and a broad shoulder above the rear wheel.
 const door=(y,z)=>{
  const w=profile(y,1),dz=profile(y,2)-z
  const rear=Math.exp(-((y-1.22)**2)/.151)
  const front=Math.exp(-((y+1.27)**2)/.107)
  const waist=1-Math.max(rear,front)
  return w-.039*smooth((.33-z)/.211)-.027*waist*smooth((.73-z)/.312)
    -.044*smooth((.106-dz)/.15)+.01*Math.exp(-((dz-.117)**2)/.0025)
    -.018*waist*Math.exp(-(((z-.442+y*.019)/.108)**2))
    +.021*rear*Math.exp(-((z-.8)**2)/.014)
    -.009*waist*Math.exp(-(((z-.63-y*.031)/.122)**2))
 }
 const N=detail?108:53
 const cap=(s,y,u,d=0)=>{
  const shoulder=profile(y,2),crown=profile(y,3),spread=crown-shoulder
  const x=u*profile(y,5),z=crown-(.011+.028*smooth(spread/.25))*u*u+d
  return [s*x,round(x,y,z),z]
 }
 // v=0 at the belt line, v=1 at the roof.
 const side=(s,y,v,d=0)=>{
  const a=cap(s,y,1),wx=profile(y,4),z0=profile(y,2)
  const f=smooth((y+1.35)/.78)*smooth((1.891-y)/.58)
  const x=mix(wx,abs(a[0]),v**(1.11+.42*f))
  const z=mix(z0,a[2],1-(1-v)**(1.57-f*.398))
  return [s*(x+d),round(x,y,z),z+d*.62]
 }
 const fender=(s,y,t)=>{
  const z=profile(y,2),x=profile(y,4),w=door(y,z)
  return [s*mix(x,w,t),round(mix(x,w,t),y,z),z+(.008+.019*smooth((y-.4)/.86))*sin(pi*t)]
 }
 const wheelZ=.323,arch=.351
 grid(0x101217,8,2,(u,v)=>[1.46*(u-.5),-2.026+3.861*v,.142])

 for(const s of [-1,1]){
  const stages=[-2.10,-1.28-arch,-1.28+arch,1.28-arch,1.28+arch,1.895]
  for(let k=0;k<5;k++){
   const arc=k%2
   const Y=t=>mix(stages[k],stages[k+1],arc?.5-.5*cos(pi*t):t)
   const panel=(t,u)=>{
    const y=Y(t),z=mix(arc?wheelZ+arch*sin(pi*t):.135,profile(y,2),u)
    return [s*door(y,z),round(door(y,z),y,z),z]
   }
   grid(paint,detail?36:14,detail?24:11,panel)
   if(!arc)for(const u of [0,1]){
    const y=Y(u)
    if(abs(abs(y)-1.28)<.37)grid(paint,1,4,(a,b)=>[s*(door(y,mix(.135,wheelZ,b))-.11*a),y,mix(.135,wheelZ,b)])
   }
  }
  grid(paint,detail?9:4,N,(u,t)=>fender(s,mix(-2.1,1.895,t),u))
  grid(paint,detail?13:7,N,(v,t)=>side(s,mix(-2.1,1.895,t),v))
  grid(paint,detail?9:4,N,(v,t)=>cap(s,mix(-2.1,1.895,t),v))
  for(let back of [false,true]){
   const y=back?1.895:-2.1,P=back?tail():front()
   for(let region=0;region<3;region++){
    const section=(u)=>region===0?cap(s,y,u):region===1?side(s,y,1-u):fender(s,y,u)
    grid(paint,13,detail?24:13,(u,t)=>{
     const [x,_,z]=section(u),h=mix(.135,z,t)
     const edge=door(y,profile(y,2))
     return P(x+s*smooth((abs(x)-.54)/Math.max(.05,edge-.54))*(door(y,h)-edge),h)
    })
   }
  }
  const surf=(d=0)=>(y,z)=>{const x=door(y,z)+d;return [s*x,round(x,y,z),z]}
  const outlineColor=0x68707a
  trace(outlineColor,surf(.008),[-.853,.893,-.859,.73,-.806,.39,-.756,.286,-.692,.263,.335,.245,.391,.261,.419,.289,.447,.578,.435,.952],.006)
  patch(0xe1e4e9,surf(.009),[-.871,.144,.889,.144,.803,.229,-.715,.205],13,2)
  trace(black,surf(.011),[-.877,.143,.898,.143],.023)
  lens(0x90959f,surf(.005),.262,.862,.10,.032)
  oval(paint,s*(door(.262,.865)+.015),.264,.87,.02,.088,.017)
  // Rounded triangular rear quarter, black window surround and separate A pillar.
  function windowGlass(t,u,d){
   const f=.067+u*.762,edge=(u-.51)/.51
   const y0=-.927+.692*u**1.18+.074*Math.exp(-u*16)
   const y1=1.062-.154*edge**2-.071*edge**6-.063*u
   const y=mix(y0,y1,t)
   const v=f+.151*t**2*(1-u)-.056*t**7*u-.055*(1-t)**5*u
   return side(s,y,v,d)
  }
  grid(black,36,14,(t,q)=>windowGlass(t,q,.012))
  for(const [a,b,col] of [[.016,.656,glass],[.693,.978,0x101e2d]]){
   grid(col,detail?24:12,12,(t,v)=>windowGlass(mix(a,b,t),.056+.872*v,.021))
  }
  grid(0x11151c,36,1,(t,q)=>windowGlass(t,.045+.022*q,.024))
  grid(black,5,4,(t,u)=>[s*(.687+.204*t),-.782+.039*t,.934+.052*u+.047*t])
  oval(black,.911*s,-.745,1.005,.121,.092,.073)
  oval(0x536278,.928*s,-.671,1.002,.087,.013,.047)
  oval(0xdce8fa,.965*s,-.82,1.004,.06,.008,.009)
  if(s<0&&detail)grid(0x767e89,38,1,(t,u)=>surf(.009)(1.078+(.085+u*.005)*cos(2*pi*t),.868+(.085+u*.005)*sin(2*pi*t)))
  // Join both halves of each screen on the same border, including the gasket.
  const wind=(back,t,u,d)=>{
   const a=back?1.208:-1.244,b=back?1.773:-.428
   const corner=t<=1?t*t*.055:.055+(t-1)*.172
   const y=mix(a,b,u)+corner*(back?-1:1)
   if(t<=1)return cap(s,y,t,d)
   const v=(t-1)*(back?.178+.31*u:.135+.358*(1-u))
   const p=side(s,y,1-v,d*smooth(v*9))
   p[2]+=d*(1-.62*smooth(v*9))
   return p
  }
  for(const rear of [false,true]){
   for(const [d,c,edge] of [[.008,black,0],[.015,glass,.037]]){
    const U=u=>mix(edge,1-edge,u)
    grid(c,12,detail?27:13,(t,u)=>wind(rear,t,U(u),d))
    grid(c,10,detail?27:13,(t,u)=>wind(rear,1+t*(1-2.2*edge),U(u),d))
   }
  }
  if(detail){
   for(let j=0;j<7;j++)grid(0x2a3945,12,1,(u,v)=>wind(true,u,.239+.091*j+.006*v,.021))
   grid(black,14,1,(t,v)=>wind(false,.98*t,.125+.028*t+.023*v,.022))
   grid(black,13,1,(t,v)=>wind(true,.717*t,.818-.041*t+.025*v,.022))
  }
  grid(0x161a20,12,detail?30:14,(t,u)=>cap(s,mix(-.43+.055*t*t,1.219-.055*t*t,u),t,.011))
  grid(0x161a20,4,22,(t,u)=>{
   const p=side(s,mix(-.375+.02*t,1.164-.016*t,u),1-.071*t,.009*t)
   p[2]+=.011-.006*t
   return p
  })
  grid(black,1,18,(t,u)=>side(s,mix(-.355,1.149,u),.932-.016*t,.013))

  // Vented roof lip, third brake lamp and side fences.
  grid(black,20,7,(u,v)=>[s*.647*u,1.182+.275*v-.089*u**4,1.403-.072*u*u-.018*sin(v*pi)])
  grid(black,10,1,(u,v)=>[s*.647*u,1.457-.089*u**4,1.403-.072*u*u-.045*v])
  grid(lamp,6,1,(u,v)=>[s*.235*u,1.461,1.388-.01*u*u-.016*v])
  grid(black,3,6,(u,v)=>[s*(.635-u*.037),1.174+v*.194,1.334-u*.075-.012*v])
  grid(0x171a20,16,5,(u,v)=>[s*.644*u,1.178+.27*v-.09*u**4,1.363-.072*u*u-.016*sin(v*pi)])
 }
 oval(black,0,1.068,1.422,.038,.104,.062)
 // The exhaust surrounds and inset tailgate follow the rear curvature.
 for(const s of [-1,1]){
  const back=d=>(x,z)=>tail(d)(s*x,z),nose=d=>(x,z)=>front(d)(s*x,z)
  patch(trim,back(.014),[0,.136,.72,.136,.505,.372,0,.372],10,5)
  patch(black,back(.019),[0,.133,.708,.133,.54,.22,0,.266],10,2)
  trace(black,back(.022),[0,.136,.794,.136],.022)
  patch(red,back(.016),[.62,.233,.795,.235,.794,.267,.65,.26])
  lens(black,back(.024),.479,.202,.112,.072)
  for(const [c,d,w,h] of [[metal,.054,.074,.062],[black,.058,.061,.05]])lens(c,back(d),.479,.202,w,h)
  for(const x of [.14,.278,.349])patch(black,back(.033),[x,.116,x+.015,.116,x+.015,.212,x,.21])
  trace(0x868996,back(.006),[0,.491,.416,.491,.49,.523,.525,.637,.557,.822],.009)
  patch(black,back(.025),[0,.905,.381,.895,.406,1.027,0,1.025],9,4)
  patch(black,back(.028),[.357,.897,.473,.805,.454,1.025,.355,1.025])
  patch(black,back(.032),[.452,.807,.753,.829,.789,1.009,.446,1.026],12,6)
  patch(0x640916,back(.042),[.484,.837,.735,.861,.747,.987,.482,.986],8,3)
  trace(lamp,back(.049),[.475,.854,.58,.857,.671,.892,.713,.969,.602,.989,.442,.992],.035)
  trace(0xff837e,back(.054),[.492,.85,.576,.854,.671,.888,.704,.96],.009)
  patch(0xd8e0e6,back(.057),[.492,.902,.597,.906,.621,.948,.491,.944])
  // Sweep the light around the rear quarter without crossing the flared wing.
  const tailCorner=(t,v,d)=>{
   const y=1.895-.461*t,z=mix(.841+.129*t+.039*t*t,1.008+.015*t+.003*sin(pi*t),v)
   const x=door(y,z)
   return [s*(x+.021+d),round(x,y,z)+.023*(1-t),z]
  }
  for(const [col,low,high,d] of [[black,0,1,0],[0x780919,.37,.948,.004],[lamp,.688,.878,.009],[0xffaaa0,.726,.779,.012]]){
   grid(col,detail?24:11,4,(t,v)=>tailCorner(t,mix(low,high,v),d))
   grid(col,5,4,(u,v)=>{
    const a=back(.04+d)(.706,mix(.838,.999,mix(low,high,v)))
    const b=tailCorner(0,mix(low,high,v),d)
    return a.map((q,k)=>mix(q,b[k],u))
   })
  }

  // Deep main intake, L-shaped ducts and tapered lamps.
  // Recessed opening, return lip and honeycomb, carried up the sides.
  const inlet=(u,t,v)=>{
   const edge=.518-.052*t-.016*(t*2-1)**12
   return nose(.014+.034*v)(u*(edge+.023*v),.154+.376*t+.02*(t*2-1)*v+.006*u**4)
  }
  grid(0x141920,18,16,(u,t)=>inlet(u,t,0))
  grid(0x191d23,18,4,(u,v)=>inlet(1,u,v))
  for(const k of [0,1])grid(0x1e222b,18,4,(u,v)=>inlet(u,k,v))
  grid(black,15,2,(u,v)=>nose(.054)(.458*u,.54+.016*v))
  patch(black,nose(.02),[.569,.531,.803,.541,.777,.199,.699,.202],6,5)
  trace(black,nose(.026),[0,.141,.77,.142],.034)
  patch(paint,nose(.032),[.542,.354,.688,.372,.69,.397,.531,.413])
  lens(0x354150,nose(.039),.727,.285,.045,.047)
  lens(ice,nose(.044),.724,.287,.029,.029)
  trace(black,nose(.022),[0,.627,.31,.641,.529,.686],.033)
  const lampFace=d=>(x,z)=>nose(.024+d)(x,z)
  patch(black,lampFace(.001),[.303,.642,.692,.583,.769,.696,.395,.675],22,5)
  patch(0x27323c,lampFace(.01),[.372,.639,.665,.602,.745,.68,.432,.671],18,5)
  const blade=(u,v,d)=>{
   const a=lampFace(.004+d)(.667+.084*v,.587+.108*v)
   const z=.655+.113*u+(.107-.102*u)*v
   const y=-2.09+.514*u,b=door(y,z)
   const q=[s*(b+.012+d),round(b,y,z),z]
   const t=Math.min(1,u*2.35)
   return a.map((f,k)=>mix(f,q[k],t))
  }
  grid(black,18,4,(u,v)=>blade(u,v,0))
  grid(0x586579,18,3,(u,v)=>blade(u,.241+.569*v,.007))
  grid(ice,18,1,(u,v)=>blade(.962*u,.173+.122*v,.013))
  grid(0xd0dff2,18,1,(u,v)=>blade(u,.872+.057*v,.013))

  trace(0x7c828e,(x,y)=>[s*x,round(x,y,.7),profile(y,3)-.023*(x/.58)**2+.006],[.393,-2.047,.517,-1.615,.558,-1.26],.008)
  // Grille moulding, aerodynamic end pieces and projector lenses.
  trace(0x303443,nose(.031),[0,.535,.447,.532,.477,.514,.518,.181],.019)
  trace(0x111316,nose(.04),[0,.136,.466,.136,.582,.15,.742,.171],.036)
  grid(black,23,2,(u,v)=>nose(.044+.044*v)(.746*u,.134+.024*u**4-.017*v))
  grid(0x333845,24,1,(u,v)=>nose(.089)(.743*u,.12+.026*u**4-.016*v))
  patch(0x141920,nose(.038),[.602,.521,.78,.519,.753,.406,.663,.395],9,4)
  trace(0x394659,nose(.052),[.582,.526,.708,.224,.769,.229],.013)
  for(const x of [.498,.584,.656]){
   const z=.646-(x-.5)*.064
   lens(0x89949e,lampFace(.016),x,z,.035,.025,15)
   lens(0x152536,lampFace(.023),x,z,.029,.021,15)
   lens(0xebfbff,lampFace(.03),x,z,.014,.013,14)
  }
  trace(ice,lampFace(.034),[.355,.644,.519,.621,.643,.604,.678,.619],.012)
  trace(0x101217,nose(.029),[.061,.646,.325,.658,.45,.676],.014)

  patch(0x111316,back(.044),[0,.271,.387,.249,.434,.236,.361,.159],12)
  grid(0x373c43,28,2,(u,v)=>back(.033+v*.035)(.479+.074*cos(2*pi*u),.202+.064*sin(2*pi*u)))
  trace(0x111316,back(.026),[0,.481,.441,.481,.487,.517,.534,.67],.009)
  trace(0xa6aeb6,back(.029),[0,.498,.412,.498,.473,.525],.007)
  const sk=(d)=>(y,z)=>[s*(door(y,z)+d),round(door(y,z),y,z),z]
  stripe(black,sk(.013),-.912,.912,.125,.186,26,3)
  patch(0x323742,sk(.019),[-.886,.151,.709,.149,.917,.219,.718,.184],28)
  trace(black,sk(.01),[-1.972,.19,-1.827,.149,-1.671,.151],.022)
  for(let i=0;i<2;i++)trace(0x3c4656,sk(.012),[-1.945,.431-i*.04,-1.878,.421-i*.04,-1.813,.403-i*.04],.012)
  if(detail){
   stripe(black,sk(.022),-.817,-.668,.653,.702,5,2)
   stripe(lamp,sk(.025),-.746,-.67,.656,.7,3)
   lettering('GR',0xfff9f1,(x,z)=>sk(.029)(-.742-s*x,z),0,.678,.034)
   for(let j=0;j<7;j++)stripe(0x242931,nose(.024),0,.44,.199+j*.047,.203+j*.047,11)
   for(let i=0;i<5;i++)trace(0x262934,back(.035),[.056+i*.061,.251,.04+i*.061,.139],.018)
  }

 }
 for(const [P,z] of [[tail,.965],[front,.634]]){
  const d=P===tail?.071:.059
  lens(black,P(d),0,z,.071,.05)
  for(const [w,h,v] of [[.063,.042,0],[.016,.039,0],[.052,.016,.017]])
   grid(metal,22,1,(u,t)=>P(d+.006)((w+t*.005)*cos(u*2*pi),z+v+(h+t*.005)*sin(u*2*pi)))
 }
 patch(black,tail(.017),[-.232,.658,.232,.658,.232,.773,-.232,.773],6,3)
 if(detail){
  // Model designation on the black rear plate.
  const glyphs=['111101101111101','111100111001111','111100111101111','110101110101101','101101010010010','010101111101101','110101110101101','111010010010111','111100111001111']
  stripe(red,tail(.026),-.176,-.071,.677,.755)
  for(const [i,k] of [2,3,4,5,6,7,8].entries())for(let j=0;j<15;j++)if(glyphs[k][j]==='1'){
   const z=.739-.013*Math.floor(j/3),x=-.167+.049*i+(j%3)*.012+(i>1?.022:0)
   stripe(ice,tail(.031),x,x+.012,z-.013,z)
  }
 }
 for(const [x,z] of [[.314,.973],[.315,.628],[-.323,.451]]){
  const p=x<0?front:tail
  stripe(black,p(.055),x-.061,x+.061,z-.024,z+.024)
  stripe(red,p(.058),x,x+.059,z-.024,z+.024)
  if(detail){
   trace(ice,p(.062),[x-.016,z+.013,x-.04,z+.013,x-.048,z,x-.04,z-.013,x-.015,z-.013,x-.015,z,x-.028,z],.006)
   trace(ice,p(.062),[x+.008,z-.016,x+.018,z+.014,x+.04,z+.014,x+.035,z,x+.014,z,x+.038,z-.016],.006)
  }
 }
 // Recessed rear tyres, split Y spokes, calipers and arched wheel openings.
 for(const s of [-1,1])for(const y of [-1.28,1.28]){
  const w=y>0?.88:.861
  const wheel=(x,t,r)=>[s*x,y+sin(t)*r,wheelZ+cos(t)*r]
  runningGear('yaris',w,y,wheelZ,s)
  const spokes=detail?56:24
  // Return the arch lip into the wheel well and keep the black liner
  // inside the stamped metal even when viewed nearly along the side.
  const flare=y<0?.075:.112
  const fenderPoint=(t,v)=>{
   const r=arch+flare*v,py=y+sin(t)*r,z=wheelZ+cos(t)*r
   const x=door(py,z)+.003+(.012+.008*(y>0))*(1-smooth(v))+.007*sin(pi*v)
   return [s*x,round(x,py,z),z]
  }
  grid(paint,spokes,7,(u,v)=>fenderPoint(pi*(u-.5),v))
  grid(0x15161a,spokes,1,(u,v)=>{
   const p=fenderPoint(pi*(u-.5),0);p[0]-=s*v*.255;return p
  })
  grid(0x12141a,spokes,1,(u,v)=>[s*(w-.238),y+sin(pi*(u-.5))*v*(arch+.026),wheelZ+cos(pi*(u-.5))*v*(arch+.026)])
  for(const sign of [-1,1]){
   const band=(u,v)=>{
    const py=y+sign*(arch+flare*u),z=.135+(wheelZ-.135)*v
    const x=door(py,z)+.003+v*((.012+.008*(y>0))*(1-smooth(u))+.007*sin(pi*u))
    return [s*x,round(x,py,z),z]
   }
   grid(paint,7,5,band)
   grid(0x12141a,3,5,(u,v)=>{const p=band(0,v);p[0]-=s*u*.22;return p})
  }

 }
 return {points,faces,normals}
}
