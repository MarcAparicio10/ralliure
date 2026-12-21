// Low-power canvas fallback. Project terrain samples front to back on each ray.
function terrainPixels(v,W,B,H,sun,tex){
 const {w,h,cx,cy,C,S,scale,origin,cos,tilt,vertical,inv}=v
 const pattern=terrainPixels.grit??=(()=>{
  let s=9362957
  return Float32Array.from({length:65536},()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return s/2147483648})
 })()
 function sample(x,y){
  const a=Math.floor(x),b=Math.floor(y),u=x-a,v=y-b
  const i=a&255,j=(a+1)&255,l=(b&255)<<8,h=((b+1)&255)<<8
  return ((1-u)*pattern[l+i]+u*pattern[l+j])*(1-v)+v*((1-u)*pattern[h+i]+u*pattern[h+j])
 }
 const im=new ImageData(W,B),buf=im.data
 const texels=tex?.data,sy=B/h,dy=scale*sy,sx=w/W
 const back=inv?-.92/(inv*cos):-(h/scale/tilt+2200)
 const far=inv?5200:h/scale/tilt+2200
 for(let col=0;col<W;col++){
  const u=(col*sx-cx)/scale
  let bottom=B
  for(let m=back;m<far&&bottom>0;){
   const d=1+m*inv*cos
   let x=origin[0]+(C*u*d-S*m)/57.15,y=origin[1]+(-S*u*d-C*m)/57.15
   const i=(x|0)+1280*(y|0),a=x%1,b=y%1
   const valid=x>0&&x<1279&&y>0&&y<767
   const t=valid?((1-a)*H[i]+a*H[i+1])*(1-b)+b*((1-a)*H[i+1280]+a*H[i+1281]):0
   const l=valid?((1-a)*sun[i]+a*sun[i+1])*(1-b)+b*((1-a)*sun[i+1280]+a*sun[i+1281]):.35
   const row=cy*sy-(m*tilt+(t-origin[2])*vertical)*dy/Math.max(.12,d-inv*(t-origin[2])*vertical*tilt/cos)
   const fog=1-Math.exp(-Math.max(0,m)*(inv?.00081:.000026))
   m+=Math.max(.35,Math.min(inv?40:110,d*d*.83/dy/tilt))
   if(row>=bottom)continue
   let r=68,g=101,blue=66
   if(texels){
    let u=(x-tex.ox)*2048/tex.extent,v=(y-tex.oy)*2048/tex.extent
    if(u>=0&&u<2047&&v>=0&&v<2047){
     let j=((u|0)+2048*(v|0))*4,du=u-(u|0),dv=v-(v|0)
     let a=(1-du)*(1-dv),b=du*(1-dv),c=(1-du)*dv,d=du*dv
     r=texels[j]*a+texels[j+4]*b+texels[j+8192]*c+texels[j+8196]*d
     g=texels[j+1]*a+texels[j+5]*b+texels[j+8193]*c+texels[j+8197]*d
     blue=texels[j+2]*a+texels[j+6]*b+texels[j+8194]*c+texels[j+8198]*d
    }
   }
   let k=.389+l*l*.91,lake=t<1||blue>g+15
   const X=.84*x+.53*y,Y=.84*y-.53*x
   const detail=inv?1/Math.max(1,d*.22):0
   const shade=inv?12*sample(X*1.12,Y*1.12)+detail*(11*sample(X*9.41,Y*9.41)+13*sample(x*41.51,y*41.51)+11*sample(X*131.5,Y*131.5)):0
   const rr=lake?27:r*k+32*l+shade,gg=lake?87:g*k+15+shade,bb=lake?112:blue*k*.74+24+shade
   const top=Math.max(0,Math.floor(row))
   while(bottom>top){
    let j=4*((--bottom)*W+col),noise=((Math.imul(j^(j>>>7),1597334677)>>>24)-127)*.014,flat=1-fog
    buf[j]=flat*rr+fog*(87+151*fog*fog)+noise;buf[j+1]=flat*gg+fog*(132+88*fog*fog)+noise
    buf[j+2]=flat*bb+fog*(158+39*fog*fog)+noise;buf[j+3]=255
   }
  }
 }
 return im
}

// This same file can be used as a worker or as a synchronous fallback.
if(typeof document==='undefined'&&typeof self!=='undefined'){
 let elevation,sun,art
 self.onmessage=({data})=>{
  const {view,W,B,ticket,generation}=data
  if(data.elevation){elevation=data.elevation;sun=data.light}
  if('art' in data)art=data.art
  const image=terrainPixels(view,W,B,elevation,sun,art)
  self.postMessage({image,ticket,generation},[image.data.buffer])
 }
}
