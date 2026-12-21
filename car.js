function rimRadius(id){
 return ({four:.411,subaru:.322,evo:.32,delta:.311,models:.34784,modelx:.3776})[id]||.323
}
function rallyMesh(id,detail=false){
 if(id.startsWith('wheel-'))return sculptCar(detail,null,null,id.slice(6))
 if(isBike(id))return motoMesh(id,detail)
 if(id==='yaris')return sculptCar(detail)
 if(id==='modelx'||id==='models')return sculptCar(detail,id)
 return sculptCar(detail,null,id)
}
function heritage(id,detail,{grid,stripe,lens,trace,patch,oval,lettering,rail,runningGear,points,faces,normals}){
 const suv=id==='four',sub=id==='subaru',evo=id==='evo',delta=id==='delta'
 const {sin,cos,abs,PI}=Math,mix=(a,b,t)=>a+(b-a)*t,sat=x=>Math.min(1,Math.max(0,x))
 const [F,B,W,A,R,hood,trunk,topF,topR,H,fw,rw,nose,cowl,belt,tail,paint,rim]={
  subaru:[2.24,2.1,.887,1.26,.322,-1.153,1.445,-.391,.644,1.387,.608,.606,.683,.846,.958,.922,0x134cc2,0xe4ac42],
  evo:[2.21,2.14,.886,1.255,.32,-1.107,1.565,-.459,.928,1.435,.665,.662,.721,.848,.978,.942,0xc80d1e,0xecebf0],
  delta:[2.074,1.826,.883,1.24,.311,-1.02,1.73,-.462,1.364,1.38,.683,.685,.74,.842,.918,.916,0xf6f7fa,0xdde1e7],
  four:[2.324,2.636,.997,1.44,.411,-1.317,2.49,-.686,2.171,1.86,.774,.804,1.087,1.156,1.185,1.167,0x273c51,0xb6bfc7]
 }[id]
 const black=0x101217,dark=0x21232a,shadow=0x393e48,grey=0x89949e,silver=0xc0cedb,glass=0x162637,
  red=0x8f0616,led=0xff2c33,clear=0xebfbff,amber=0xff9525,white=0xf5f6ee,yellow=0xffda28
 const n=detail?54:24,lo=suv?.242:.121,arch=R+(suv?.065:.037)
 const line=(y)=>y<hood?mix(nose,cowl,sat((y+F)/(hood+F))**(sub?.745:evo?.858:.674)):y>trunk?mix(belt,tail,sat((y-trunk)/(B-trunk))**2):mix(cowl,belt,(y-hood)/(trunk-hood))
 const end=y=>sat(1-Math.min(F+y,B-y)/(suv||delta?.29:.48))**2
 const width=y=>W-(suv?.035:delta?.071:.057)*(1-Math.exp(-(((abs(y)-A)/.495)**(delta?4:2))))-(delta?.052:.066)*end(y)
 const sideWidth=(y,z)=>{
  const t=(z-lo)/(line(y)-lo)
  const crown=(sub?.049:evo?.029:delta?.021:.033)*sat((t-.711)/.289)**2
  const shoulder=(sub?.024:evo?.014:delta?.023:.019)*Math.exp(-(((t-.853)/.073)**2))
  const intake=(suv?.009:delta?.005:.018)*sin(PI*t*1.3)**2
  return width(y)-.046*(1-sat(t*4))**2-crown-.021+shoulder-intake
 }
 const move=(x,y,z)=>y-Math.sign(y)*end(y)*((delta?.11:suv?.117:.248)*x**6+.055*x*x+.038*sat((lo+.14-z)/.14))
 const side=(s,d=0)=>(y,z)=>{let x=s*sideWidth(y,z);return [x+s*d,move(x,y,z),z]}
 const base=(y)=>sideWidth(y,line(y))
 const panel=(d,y)=>(x,z)=>[x,move(x,y,z)+Math.sign(y)*d,z]
 const front=(d=.008)=>panel(d,-F),back=(d=.008)=>panel(d,B)
 const lip=(x,y,d=0)=>{const z=line(y)+.039*(1-(x/base(y))**4);return [x,move(x,y,z),z+d]}
 const roof=(x,y,d=0)=>[x,y,H-(sub?.048:suv?.026:.038)*(x/mix(fw,rw,(y-topF)/(topR-topF)))**(sub?2:4)-(sub?.052:delta?.012:evo?.032:.019)*((y-topF)/(topR-topF)*2-1)**2+d]
 const cap=(u,v,d=0)=>{const y=mix(topF,topR,v);return roof(u*mix(fw,rw,v),y,d)}
 function window(rear,u,t,d=0){
  const y=rear?trunk:hood,a=lip(u*base(y),y),b=cap(u,+rear)
  return [mix(a[0],b[0],t),mix(a[1],b[1],t)+(rear?1:-1)*((sub?.087:evo?.057:.043)*(1-u*u)*sin(t*PI)+d),mix(a[2],b[2],t)+d]
 }
 for(const s of [-1,1]){
  const paintSide=side(s)
  for(const [a,b,c] of [[-F,-A-arch],[-A-arch,-A+arch,-A],[-A+arch,A-arch],[A-arch,A+arch,A],[A+arch,B]]){
   grid(paint,c?n:detail?30:16,detail?24:12,(u,v)=>{
    const y=c?c-arch*cos(PI*u):mix(a,b,u)
    return paintSide(y,mix(c?R+arch*sin(PI*u):lo,line(y),v))
   })
  }
  for(const y of [-A,A]){
   const w=W-.018
   const tire=(d,t,r)=>[s*d,y+sin(t)*r,R+cos(t)*r]

   grid(black,n,1,(u,v)=>tire(W+.017-v*.256,PI*(u-.5),arch))
   grid(dark,n,1,(u,v)=>tire(w-.244,PI*(u-.5),v*(arch+.035)))
   for(let j of [-1,1])stripe(black,(t,z)=>[s*(w+.014-t*.23),y+j*arch,z],0,1,lo,R)
   grid(paint,n,6,(u,v)=>{
    const t=PI*(u-.5),d=arch+v*(delta?.108:.079)
    const py=y+d*sin(t),pz=R+d*cos(t)*(delta?1+v*.195:1)
    return [s*mix(W+.018+.009*sin(PI*v),sideWidth(py,pz)+.003,v*v),py,pz]
   })
   for(const k of [-1,1])grid(paint,6,3,(u,v)=>{
    const py=y+k*(arch+u*(delta?.108:.079)),pz=mix(lo,R,v)
    return [s*mix(W+.018+.009*sin(PI*u)-.062*(1-v),sideWidth(py,pz)+.003,u*u),py,pz]
   })
   runningGear(id,w,y,R,s)
  }
  const sill=A-arch
  stripe(suv||delta?black:paint,side(s,.012),-sill,sill,lo,lo+.101,22,6)
  stripe(suv?silver:dark,side(s,.016),-sill,sill,lo+.025,lo+.048,22)
  const glassSide=(d=0)=>(u,v)=>{
   const a=window(false,s,v),b=window(true,s,v),y=mix(a[1],b[1],u)
   return [mix(a[0],b[0],u)+s*(.026*sin(PI*v)+d+(base(mix(hood,trunk,u))-mix(base(hood),base(trunk),u))*(1-v)),y,mix(a[2],b[2],u)]
  }
  grid(suv?black:paint,n,12,glassSide())
  const win=(d)=>(u,v)=>{
   const r=(sub?.952:suv?.979:delta?.937:.951)
   const a=.031+.021*v+.042*(1-v)**9+.031*v**9
   const b=r-(suv?.011:sub?.099:.049)*v**2-.033*(1-v)**8-.038*v**11
   const t=.058+.863*v+.023*u**6-(sub?.088:.031)*v*(u**6+(1-u)**6)
   return glassSide(d)(mix(a,b,u),t)
  }

  grid(black,n,10,win(.005))
  stripe(glass,win(.011),.013,.985,.036,.946,n,9)
  const post=sub?.644:suv?.408:.476
  for(const j of sub?[post]:[post,suv?.716:.807])stripe(dark,win(.016),j-(sub?.014:.022),j+(sub?.014:.022),.01,.99,3,9)
  stripe(suv?silver:dark,win(.013),0,1,0,.037,28)
  const seam=side(s,.009),cut=suv?.145:sub?.386:.058
  for(const y of [-.876,cut,...(sub?[]:[suv?1.162:.994])]){
   trace(dark,seam,[y,line(y),y-.015,line(y)-.145,y>.65?A-arch-.132:y-.013,lo+.24,y>.65?A-arch-.131:y,lo+.091],.008)
   if(y>-.5){
    const l=y-.149,z=line(l)-.106
    oval(dark,s*(sideWidth(l,z)+.007),l,z,.015,.099,.026,10)
    oval(suv?silver:paint,s*(sideWidth(l,z)+.024),l,z+.009,.012,.08,.014,9)
   }
  }
  const my=hood+.247,mz=cowl+.11
  oval(black,s*(W-.044),my,mz-.04,.114,.05,.044)
  oval(suv?paint:black,s*(W+.046),my,mz,.114,.071,.061)
  oval(0x596875,s*(W+.048),my+.057,mz,.094,.017,.041)
  const d=side(s,.018)
  if(suv){
   stripe(black,d,-.956,.951,.483,.55,24,2)
   stripe(grey,side(s,.021),-.956,.951,.531,.548,24)
   stripe(silver,d,-1.006,-.78,.728,1.071,7,5)
   for(let i=0;i<3;i++)stripe(black,side(s,.026),-.983+i*.066,-.953+i*.066,.751,1.048,2,6)
  }else{
   if(sub){
    for(let i=0;i<3;i++)patch(yellow,d,[-.799+i*.118,.212,-.729+i*.118,.223,.702+i*.114,.88,.573+i*.114,.875],24)
    for(let j=0;j<6;j++){
     const y=.306+j*.098,z=.404+(j%3)*.06
     for(const a of [-1,1])patch(yellow,side(s,.024),[y-.068,z,y,z+.053*a,y+.066,z,y,z+.018*a])
    }
   }else if(delta){
    for(const [a,b,col] of [[0,.081,0x092461],[.081,.127,0x3eaffe],[.127,.189,0xf12a38],[.189,.246,0x3eaffe],[.246,.322,0x092461]]){
     grid(col,39,4,(u,v)=>d(-.874+u*1.746,.207+mix(a,b,v)+.298*sat((u-.38)/.62)**1.4))
    }
   }else{
    patch(white,d,[-.852,.221,-.46,.221,1.19,.867,.746,.898],31,6)
    patch(black,side(s,.022),[-.589,.204,-.196,.204,1.189,.873,1.093,.893],32,6)
   }
   const number=sub?'5':evo?'1':'4'
   stripe(white,side(s,.029),-.723,-.25,.408,.817,10,8)
   stripe(dark,side(s,.035),-.723,-.25,.76,.819,10)
   lettering('RALLIURE',white,(x,z)=>side(s,.04)(-s*x-.488,z),0,.789,.041)
   lettering(number,black,(x,z)=>side(s,.043)(-s*x-.488,z),0,.589,.268)
   stripe(sub?dark:red,(x,z)=>[s*x,A+arch+.014,z],W-.238,W+.009,.046,.314)
  }
 }
 for(const rear of [false,true]){
  const y=rear?B:-F,z=line(y),P=rear?back:front
  grid(paint,n,detail?27:16,(u,v)=>{const h=mix(lo,z,v);return P(0)((2*u-1)*sideWidth(y,h),h)})
  grid(paint,n,2,(u,v)=>{const x=base(y)*(2*u-1);return P(0)(x,mix(z,lip(x,y)[2],v))})
  grid(paint,n,16,(u,v)=>{const t=mix(y,rear?trunk:hood,v);return lip((2*u-1)*base(t),t)})
  const windshield=d=>(x,k)=>window(rear,x,k,d)
  grid(black,n,12,(u,v)=>window(rear,2*u-1,v))
  stripe(glass,windshield(.005),-.967,.967,.048,.946,n,11)
  if(!rear){
   stripe(suv?dark:sub?0x072d86:evo?red:0x071637,windshield(.012),-.969,.969,.77,.966,n,4)
   lettering(suv?'':sub?'SUBARU':evo?'MITSUBISHI':'LANCIA',(sub?yellow:white),(x,z)=>windshield(.018)(-x,z),0,.87,.123)
  }
  if(rear&&detail)for(let k=1;k<10;k++)stripe(0x303b43,windshield(.009),-.9,.9,k*.072,k*.072+.004,16)
  if(!rear||suv||delta)for(const x of rear?[0]:[-.415,.421])trace(black,windshield(.025),[x-.295,.096,x+.328,.152],.019)
  stripe(dark,P(.012),-.755,.755,lo+.015,lo+.054,n)
  stripe(suv?black:dark,P(.012),-.704,.704,suv?.412:.199,suv?.514:rear?.264:.379,n)
 }
 grid(black,1,1,(u,v)=>[(2*u-1)*(W-.19),mix(-F,B,v),lo+.025])
 grid(paint,18,18,(u,v)=>cap(2*u-1,v))
 const top=d=>(x,y)=>roof(x,y,d),bonnet=d=>(x,y)=>lip(x,y,d)
 if(suv){
  stripe(black,top(.008),-.576,.576,-.545,.559,16,14)
  stripe(0x24394c,top(.012),-.545,.545,-.511,.531,16,14)
  for(const s of [-1,1])stripe(black,top(.023),s*.703,s*.753,topF,topR,4,22)
  stripe(dark,back(),-.594,.594,.769,.837,n)
  stripe(silver,back(.018),-.598,.598,.807,.843,n)
  lettering('RANGE ROVER',silver,back(.014),0,1.056,.087)
  lettering('RANGE ROVER',silver,(x,z)=>front(.013)(-x,z),0,1.056,.079)
  stripe(black,front(),-.53,.53,.663,.99,n,7)
  for(let i=0;i<5;i++)stripe(grey,front(.014),-.516,.516,.694+i*.064,.721+i*.064,14)
  for(let i=-6;i<=6;i++)stripe(grey,front(.018),i*.078-.006,i*.078+.006,.679,.986)
  lens(0x0d493b,front(.02),-.321,.844,.084,.044)
  lens(0x0d493b,back(.024),-.431,.759,.078,.04)
 }else if(delta){
  for(const [w,c,d] of [[.241,0x0b2056,.008],[.167,0x32acf0,.011],[.089,0xf32136,.016]]){
   stripe(c,top(d),-w,w,topF,topR,8,7)
   stripe(c,bonnet(d),-w,w,-F+.04,hood,8,20)
  }
  stripe(black,front(),-.753,.753,.438,.728,n)
  stripe(silver,front(.016),-.274,.274,.452,.715,10)
  stripe(black,front(.023),-.261,.261,.461,.7,10)
  for(let i=-5;i<=5;i++)stripe(grey,front(.027),i*.045-.006,i*.045+.006,.465,.692)
  stripe(black,back(),-.774,.774,.582,.859,n)
 }else{
  stripe(white,top(.01),-.314,.314,-.081,.536,12,12)
  lettering(sub?'5':'1',black,(x,y)=>top(.022)(x,-y),0,-.238,.438)
  const t=-.233
  oval(paint,0,t,H+.007,.185,.136,.067)
  oval(dark,0,t-.099,H+.012,.135,.026,.031)
  stripe(dark,front(),-.738,.738,.458,nose-.015,n)
  stripe(silver,front(.015),-.45,.45,.205,.366,14)
  for(let i=0;i<6;i++)stripe(shadow,front(.021),-.446,.446,.21+.027*i,.225+.027*i,14)
  if(sub){
   const y=-1.506,z=line(y)+.124
   grid(paint,16,9,(u,v)=>[(u*2-1)*.321,y+.279*v,mix(z,line(y+.279)+.033,v)-.088*(2*u-1)**6])
   stripe(black,(x,h)=>[x,y-.005,h],-.271,.271,z-.091,z-.015,9)
   lens(0x163680,front(.065),0,.563,.088,.045)
   lettering('SUBARU',yellow,back(.013),0,.781,.069)
  }else{
   stripe(paint,front(.021),-.035,.035,.43,nose)
   for(let j of [-1,1])stripe(paint,front(.021),j*.208,j*.256,.45,nose)
   for(const [x,z] of [[0,.627],[-.038,.571],[.038,.571]])patch(led,front(.068),[x-.021,z,x,z+.032,x+.021,z,x,z-.032])
   lettering('LANCER',silver,back(.013),0,.817,.063)
  }
 }
 for(const s of [-1,1]){
  const f=d=>(x,z)=>front(d)(x*s,z),r=d=>(x,z)=>back(d)(x*s,z)
  if(suv){
   stripe(dark,f(.013),.535,.84,.667,1.008,12)
   for(const x of [.621,.768]){
    lens(grey,f(.028),x,.858,.075,.103)
    lens(clear,f(.036),x,.859,.067,.088)
    lens(0x819cb3,f(.041),x,.859,.047,.061)
    lens(white,f(.047),x,.871,.032,.042)
   }
   stripe(clear,f(.025),.56,.818,.699,.735,9)
   stripe(black,r(.015),.648,.874,.514,1.112,12)
   stripe(red,r(.022),.669,.85,.53,1.093,12)
   for(const z of [.643,.824,.986]){
    lens(z===.824?clear:led,r(.033),.755,z,.078,.076)
    lens(z===.824?grey:red,r(.042),.755,z,.046,.048)
   }
  }else{
   const z=tail-.243
   if(delta){
    for(const x of [.401,.626]){
     lens(silver,f(.019),x,.583,.104,.108)
     lens(clear,f(.033),x,.583,.089,.092)
     lens(0xa6c3e1,f(.04),x,.583,.064,.067)
    }
    for(let i=0;i<6;i++)stripe(black,bonnet(.008),s*.323,s*.557,-1.59+i*.068,-1.554+i*.068,8)
    stripe(clear,f(.03),.561,.721,.243,.337,9)
   }else{
    patch(clear,f(.024),[.262,nose-.037,.749,nose-.02,.71,.505,.336,.49],16)
    lens(0xa3b8c2,f(.036),.504,.591,.128,.057)
    lens(white,f(.04),.566,.597,.061,.049)
    patch(amber,f(.044),[.665,.546,.718,.536,.755,nose-.019,.674,nose-.022],7)
    lens(dark,f(.028),.578,.307,.14,.133)
    lens(silver,f(.033),.578,.307,.114,.11)
    lens(sub?0xffe189:clear,f(.038),.578,.307,.094,.094)
    for(let i=0;i<4;i++)stripe(dark,bonnet(.012),s*(sub?.39:.085),s*(sub?.541:.414),-1.837+i*.09,-1.775+i*.09,9)
   }
   const x=delta?.453:.323
   patch(black,r(.015),[x,z+.207,.769,z+.202,.754,z-.024,x+.02,z-.014],22)
   patch(red,r(.024),[x+.012,z+.183,.749,z+.186,.739,z-.001,x+.033,z+.004],22)
   patch(clear,r(.039),[x+.033,z+.164,x+.141,z+.165,x+(evo?.075:.138),z+.098,x+.046,z+.094],12)
   stripe(evo?led:amber,r(.045),.622,.721,z+.098,z+.169,10)
   stripe(led,r(.036),x+.068,.73,z+.025,z+.075,16)
  }
  if(suv||s===-1){
   for(const [c,d,p] of [[silver,.043,.073],[black,.049,.056]])lens(c,back(d),s*.525,suv?.307:.198,p,p*.815)
  }
 }
 const z=suv?.661:delta?.452:.531
 stripe(black,back(.029),-.279,.279,z-.081,z+.081,16)
 stripe(sub?yellow:white,back(.038),-.262,.262,z-.065,z+.065,16)
 lettering(suv?'L322':delta?'DELTA':sub?'WRC 97':'EVO VI',black,back(.043),0,z,.083)
 const h=suv?H:delta?H+.051:sub?1.187:1.295,y=suv?topR+.108:delta?topR+.21:B-.156,w=suv?.793:.722
 for(const s of [-1,1]){
  const start=suv?H-.083:delta?H-.092:tail
  for(const x of [w-.092,w-.031])patch(paint,(t,v)=>[s*x,t,v],[y-.203,start,y-.022,start,y+.091,h+.029,y-.097,h+.04],3)
  grid(paint,1,1,(u,v)=>[s*(w-.092+.061*u),mix(y-.022,y+.091,v),mix(start,h+.029,v)])
 }
 grid(suv?black:paint,20,6,(u,v)=>[w*(u*2-1),y-.113+v*.214,h+.049*v-.019*sin(v*PI)])
 grid(suv?dark:paint,16,5,(u,v)=>[w*(u*2-1),y-.113+v*.214,h+.049*v-.03])
 for(const k of [-1,1])if(sub||evo){
  const pt=(u,v,d)=>[k*(w-.027+d*.032),y-.138+u*.267-.032*v,h-.08+.113*v+.037*u]
  for(const t of [0,1])grid(paint,5,3,(u,v)=>pt(u,v,t))
  grid(paint,4,1,(u,v)=>pt(u,1,v))
  grid(dark,4,1,(u,v)=>pt(u,0,v))
  for(const t of [0,1])grid(paint,3,1,(u,v)=>pt(t,u,v))
 }
 if(sub||evo)grid(black,16,2,(u,v)=>[w*(u*2-1),y-.112+.226*v,h-.034+.047*v])
 for(const k of [-1,1])grid(suv?black:paint,7,1,(v,u)=>[w*k,y-.113+v*.214,h+.049*v-.03*u])
 stripe(suv?dark:paint,(x,t)=>[x,y+.102,h+t],-w,w,.009,.05,12)
 stripe(led,(x,t)=>[x,y+.109,h+t],-.217,.217,.015,.04)
 // Wrapped bumper corners, door pressings and model-specific light assemblies.
 for(const s of [-1,1]){
  const p=d=>(x,z)=>front(d)(s*x,z),q=d=>(x,z)=>back(d)(s*x,z),under=suv?.42:.169
  const flank=d=>side(s,d)
  const bright=sub?0xffdc5b:evo?0xf9fcff:0xd9e4ed
  function optic(f,x,z,r,depth,col){
   for(const [m,d,c] of [[1,0,0x15171d],[.91,.004,0x9097a1],[.81,.008,0x27323e],[.718,.012,0x8297aa],[.553,.016,0x283645],[.429,.019,col]]){
    lens(c,f(depth+d),x,z,r*m,r*m,detail?24:12)
   }
   if(detail){
    lens(clear,f(depth+.023),x-r*.21,z+r*.24,r*.155,r*.125,9)
    grid(col,15,1,(u,v)=>f(depth+.026)(x+cos(PI*(.02+.88*u))*r*(.73+.06*v),z-sin(PI*(.02+.88*u))*r*(.73+.06*v)))
   }
  }
  if(sub||evo){
   const Z=nose
   // Distinct WRC projector clusters with a swept corner indicator.
   patch(0x161b23,p(.048),[.271,Z-.031,.751,Z-.019,.722,.487,.326,.474],16,5)
   patch(0x8297aa,p(.054),[.294,Z-.047,.73,Z-.032,.701,.509,.342,.506],16,4)
   for(const [x,r] of sub?[[.406,.066],[.568,.083]]:[[.397,.076],[.58,.087]])optic(p,x,sub?.577:.598,r,.062,clear)
   patch(amber,p(.082),[.654,.523,.709,.523,.741,Z-.031,.667,Z-.041],7,4)
   trace(0xdceafb,p(.087),[.337,.507,.645,.517,.681,.533],.011)
   trace(bright,p(.08),[.292,Z-.042,.541,Z-.031,.725,Z-.03],.013)
   const cut=sub?.259:.245
   patch(0x141920,p(.027),[.019,.484,cut,.487,cut+.031,Z-.051,.018,Z-.065],13,4)
   if(evo){
    trace(black,p(.033),[.074,.44,.391,.439,.466,.406,.724,.405],.021)
    patch(black,p(.047),[.49,.202,.738,.2,.726,.397,.51,.404],11,6)
    optic(p,.613,.307,.093,.052,clear)
    trace(white,p(.034),[.728,.405,.745,.315,.741,.212,.707,.185],.016)
   }else{
    optic(p,.583,.309,.139,.048,0xffdb79)
    if(detail)lettering('STI',0xf02655,(x,z)=>front(.046)(-x,z),.17,.54,.037)
   }
   patch(0x141920,p(.028),[0,.201,.439,.201,.417,.377,0,.382],17,6)
   for(let j=0;j<5;j++)stripe(0x535f69,p(.035),0,.41,.214+j*.032,.222+j*.032,16,1)
   grid(paint,31,5,(u,v)=>p(.029+.026*sin(v*PI))(.716*u,.391+v*.068-.022*u*u))
   trace(black,p(.036),[0,.18,.412,.18,.51,.161,.695,.168],.036)
   trace(paint,p(.047),[0,.191,.412,.191,.51,.175,.695,.182],.017)
   // Painted quarter panel graphics and matching roof antennae.
   if(sub){
    for(let i=0;i<3;i++)patch(yellow,flank(.021),[-1.927+.075*i,.399,-1.89+.075*i,.414,-1.66+.055*i,.614,-1.706+.055*i,.608],6)
    lettering('SUBARU',yellow,(x,z)=>flank(.032)(-s*x-.49,z),0,.335,.072)
   }else{
    patch(white,flank(.02),[-1.986,.449,-1.923,.388,-1.609,.664,-1.676,.671],9)
    lettering('EVOLUTION',white,(x,z)=>flank(.023)(-s*x-.41,z),0,.317,.055)
   }
   if(detail){
    lettering(sub?'555':'RALLIART',bright,(x,z)=>flank(.03)(-s*x+1.339,z),0,.809,.061)
    for(let j=0;j<3;j++)stripe(j===1?white:sub?yellow:black,flank(.024),-.815,-.748,.436+j*.065,.481+j*.065,2)
   }
  }else if(delta){
   for(const x of [.401,.626])optic(p,x,.583,.105,.047,clear)
   for(let i=0;i<4;i++)stripe(0x555d64,p(.047),.027,.503,.217+.032*i,.229+.032*i,15)
   stripe(black,p(.02),0,.733,.383,.438,20)
   stripe(red,p(.024),0,.718,.403,.417,17)
   stripe(red,flank(.018),-.866,.868,.36,.379,24)
   trace(black,p(.022),[0,.168,.675,.168,.735,.191],.041)
   stripe(amber,p(.061),.577,.712,.346,.378,7)
   stripe(black,p(.051),.535,.729,.203,.338,10)
   stripe(0x8297aa,p(.061),.55,.717,.216,.33,9)
   for(let j=0;j<6;j++)stripe(clear,p(.065),.56+j*.025,.569+j*.025,.231,.318,2)
   if(s>0)patch(0x193261,p(.055),[-.047,.635,.047,.635,.033,.543,-.033,.543])
  }else{
   for(const x of [.618,.765])optic(p,x,.862,.091,.054,clear)
   stripe(amber,p(.071),.815,.846,.737,.964,4,5)
   stripe(grey,p(.048),0,.536,.643,.668,20)
   stripe(black,p(.036),0,.815,.549,.599,30)
   stripe(silver,p(.045),0,.803,.592,.603,30)
   stripe(black,p(.037),0,.501,.334,.478,20,6)
   stripe(0x141920,p(.046),.017,.478,.352,.462,15,5)
   optic(p,.682,.416,.081,.05,white)
   for(const t of [p,q]){
    stripe(0x21232a,t(.027),0,.726,.255,.32,19,3)
    stripe(grey,t(.039),0,.529,.249,.279,18,3)
   }
   // Liftgate seams, window rails and the L322's split tailgate.
   trace(black,q(.033),[0,.624,.604,.624,.635,.673,.632,1.119],.012)
   stripe(grey,q(.048),.016,.587,.62,.635,18)
   stripe(red,q(.051),.521,.765,.398,.43,11)
   stripe(black,flank(.015),-.953,.951,.292,.315,34)
   stripe(0x9097a1,flank(.022),-.951,.948,.315,.332,32)
  }
  for(const [start,dir] of [[-F,1],[B,-1]]){
   const gap=abs(start)-A-arch-.049
   const level=suv?.545:dir===1?.423:.405
   if(gap>.065){
    const t=start+gap*dir
    stripe(suv||delta?black:dark,flank(.012),start,t,level,level+(suv?.052:.02),16,2)
    stripe(suv?grey:paint,flank(.015),start,t,level+.022,level+.033,14)
    stripe(black,flank(.012),start,t,lo+.005,lo+.042,14)
    if(dir===-1){
     const y=start-Math.min(.248,gap)
     stripe(black,flank(.01),y,B,tail-.239,tail-.062,14,4)
     stripe(red,flank(.016),y+.017,B,tail-.223,tail-.076,14,4)
     stripe(led,flank(.021),y+.027,B,tail-.193,tail-.169,14)
    }
   }
  }
  if(!suv){
   trace(shadow,q(.016),[0,.438,.381,.438,.481,.485,.492,.607],.012)
   stripe(shadow,q(.019),0,.709,.389,.407,22)
   stripe(black,q(.026),0,.697,.156,.23,22,4)
   stripe(red,q(.031),.549,.698,.29,.315,8)
   const x=delta?.453:.323,z=tail-.243
   for(let j=0;j<3;j++)stripe(red,q(.048),x+.053,.726,z+.019+.029*j,z+.026+.029*j,14)
   for(let j=0;j<2;j++)stripe(0xff5448,q(.052),x+.058,.719,z+.035+.022*j,z+.044+.022*j,14)
   if(detail){
    for(let j=0;j<4;j++)stripe(dark,q(.055),.498+.043*j,.505+.043*j,z+.098,z+.164,2)
    lettering(delta?'HF':sub?'STI':'VI',delta?yellow:led,q(.028),.234,.731,.051)
   }
   // Steel tailpipe with a rolled edge.
   if(s<0)grid(silver,28,2,(u,v)=>[s*.525+.068*cos(u*PI*2),B-.14+v*.17,.198+.057*sin(u*PI*2)])
  }
  const ridge=suv?.656:.506
  trace(shadow,bonnet(.008),[s*ridge,-F+.04,s*(ridge+.055),-F+.35,s*(ridge+.082),hood-.038],.006)
  if(!suv)for(const y of [-F+.189])lens(grey,bonnet(.013),s*.456,y,.019,.023,12)
  if(detail&&!suv){
   trace(silver,side(s,.024),[hood+.2,cowl+.112,hood+.307,cowl+.112],.012)
   stripe(shadow,side(s,.014),-A+arch,A-arch,lo+.086,lo+.097,22)
  }
 }
 if(!suv){
  const at=delta?.21:.534
  oval(black,0,at,H+.002,.028,.045,.02)
  rail(black,[0,at,H],[0,at+.18,H+.274],.009,.004)
  if(sub||evo){
   for(const s of [-1,1])rail(black,[s*.455,B-.262,tail+.026],[s*.48,B-.139,h],.012)
   stripe(dark,(x,t)=>[x,y+.105,h+t],-w,w,.036,.055,12)
  }
 }
 return {points,faces,normals}
}
// Local coordinates in metres, X right, Y towards the rear, Z up.
// CPU path for browsers with no WebGL context. Reuse typed positions, normals
// and vertex colours while orbiting instead of allocating a copy per frame.
function createCarRaster(parent,detail=false){
 const canvas=document.createElement('canvas'),size=detail?1152:222
 canvas.width=canvas.height=size;canvas.className='meshView software';parent.append(canvas)
 const context=canvas.getContext('2d'),img=context.createImageData(size,size)
 const pixels=new Uint32Array(img.data.buffer),depth=new Float32Array(size*size)
 let mesh,last='',model='',alternate
 const glass=new Set([0x101e2d,0x162637,0x182431,0x24394c,0x46627a,0x30475e,0x1c3244,0x2f475d])
 const metal=new Set([0x525d6d,0x616d7f,0x59606b,0x89949e,0xecebf0,0xdde1e7,0x9097a1,0xa4afbf,0xc0cedb,0xfcc446,0xe4ac42,0xb6bfc7])
 function prepare(id){
  const {points,faces,normals}=rallyMesh(id,detail)
  const n=points.length,xyz=new Float32Array(n*6),mat=new Uint8Array(n*4),tri=new Uint32Array(faces.length*3)
  for(let i=0;i<n;i++){
   const k=i*6,u=normals[i],f=1/(Math.sqrt(u[0]*u[0]+u[1]*u[1]+u[2]*u[2])||1)
   xyz.set(points[i],k)
   for(let j=0;j<3;j++)xyz[k+3+j]=u[j]*f
  }
  let offset=0
  for(let j=0;j<faces.length;j++){
   const face=faces[j],c=face[3]
   let type=c===0x494b51?6:c===0x11151c||c===0x191d23||c===0x1e222b?5:glass.has(c)?1:metal.has(c)?2:c===0xf42631||c===0xff2c33||c===0xebfbff||c===0xdbeafa?3:Math.max(c>>16,c>>8&255,c&255)<82?4:0
   for(let v=0;v<3;v++){
    const i=face[v],k=i*4
    tri[offset++]=i*6;mat[k]=c>>16;mat[k+1]=c>>8;mat[k+2]=c;mat[k+3]=type
   }
  }
  return {xyz,mat,tri,P:new Float32Array(n*6)}
 }
 function triangle(P,a,b,c){
  const x=P[a],y=P[a+1],z=P[a+2],bx=P[b]-x,by=P[b+1]-y,cx=P[c]-x,cy=P[c+1]-y
  const det=bx*cy-by*cx
  if(Math.abs(det)<.001)return
  const x0=Math.max(0,Math.ceil(Math.min(x,P[b],P[c]))),x1=Math.min(size-1,Math.floor(Math.max(x,P[b],P[c])))
  const y0=Math.max(0,Math.ceil(Math.min(y,P[b+1],P[c+1]))),y1=Math.min(size-1,Math.floor(Math.max(y,P[b+1],P[c+1])))
  if(x1<x0||y1<y0)return
  const u=cy/det,v=-cx/det,p=-by/det,q=bx/det,bz=P[b+2]-z,cz=P[c+2]-z
  const r=P[a+3],g=P[a+4],t=P[a+5]
  const rb=P[b+3]-r,gb=P[b+4]-g,tb=P[b+5]-t,rc=P[c+3]-r,gc=P[c+4]-g,tc=P[c+5]-t
  for(let j=y0;j<=y1;j++){
   let f=(x0-x)*u+(j-y)*v,h=(x0-x)*p+(j-y)*q
   for(let i=x0,k=j*size+i;i<=x1;i++,k++,f+=u,h+=p){
    if(f<-.00001||h<-.00001||f+h>1.00001)continue
    const d=z+f*bz+h*cz
    if(d>depth[k]){
     depth[k]=d
     pixels[k]=0xff000000|(t+f*tb+h*tc)<<16|(g+f*gb+h*gc)<<8|(r+f*rb+h*rc)|0
    }
   }
  }
 }
 return (id,yaw,tilt,width)=>{
  const stamp=id+':'+Math.round(yaw*(detail?145:45))+':'+Math.round(tilt*97)
  if(canvas.style.width!==width+'px')canvas.style.width=canvas.style.height=width+'px'
  if(stamp===last)return
  if(model!==id){
   const next=alternate?.id===id?alternate.mesh:prepare(id)
   if(detail&&mesh)alternate={id:model,mesh}
   mesh=next;model=id
  }
  last=stamp
  const {xyz,tri,mat,P}=mesh,C=Math.cos(yaw),S=Math.sin(yaw),e=Math.sqrt(1-tilt*tilt)
  const factor=carScale(id,detail,tilt)*.5*size
  for(let i=0,j=0;i<P.length;i+=6,j+=4){
   const x=xyz[i],y=xyz[i+1],z=xyz[i+2],X=x*C-y*S,Y=x*S+y*C,d=Y*e+(z-.65)*tilt
   const k=factor/(1-d/12),py=(z-.65)*e-Y*tilt
   P[i]=size/2+X*k;P[i+1]=size/2-py*k;P[i+2]=k*d
   const nx=xyz[i+3]*C-xyz[i+4]*S,ny=xyz[i+3]*S+xyz[i+4]*C,nz=xyz[i+5]
   const R=ny*e+nz*tilt,up=nz*e-ny*tilt
   const vi=1/(12-d),vx=X*vi,vy=py*vi
   const nv=R-vx*nx-vy*up,dir=nv<0?-1:1
   const u=2*nv*nx+vx,v=2*nv*up+vy,ry=v+.165*u
   const key=Math.max(0,dir*(-.56*nx+.753*up+.421*R)),sky=Math.max(0,Math.min(1,(v+.04)*2.1))
   const shine=1-Math.min(1,Math.abs(nv)),fr=shine*shine*shine
   const panels=38*Math.max(0,1-Math.abs(ry-.59)*5)+33*Math.max(0,1-Math.abs(ry-.36)*23)+51*Math.max(0,1-Math.abs(u+.82)*5)
   const m=mat[j+3],shadow=.48+.52*Math.min(1,z*2.15)
   let base=.505+.426*key+.133*dir*nz+.067*sky
   let spec=panels*.62+15*sky+37*fr
   if(m===1){base=.53;spec=sky*36+fr*37+panels*.68}
   if(m===2){base=.59+sky*.31+key*.42;spec=panels+fr*50+sky*18}
   if(m===3){base=1.22;spec=8+panels*.3}
   if(m===6){base=.31+.82*Math.max(0,dir*nz)+.19*key;spec=panels*.57+10*sky+41*fr}
   if(m===5){base=.55+.47*key;spec=sky*8+panels*.33+fr*20}
   if(m===4){base=.58+.42*key;spec=4*sky+fr*8+panels*.116}
   P[i+3]=Math.min(255,shadow*(base*mat[j]+.94*spec))
   P[i+4]=Math.min(255,shadow*(base*mat[j+1]+spec))
   P[i+5]=Math.min(255,shadow*(base*mat[j+2]+spec*1.12))
  }
  pixels.fill(0);depth.fill(-Infinity)
  for(let i=0;i<tri.length;i+=3)triangle(P,tri[i],tri[i+1],tri[i+2])
  context.putImageData(img,0,0)
 }
}
function carScale(id,detail,t){
 if(id.startsWith('wheel-'))return .514/rimRadius(id.slice(6))
 const scale=({subaru:.375,evo:.375,delta:.414,yaris:.402,four:.325,moto:.54,enduro:.47})[id]||.328
 return scale*(detail?Math.min(1,.50/Math.max(.01,t)):.704)
}
