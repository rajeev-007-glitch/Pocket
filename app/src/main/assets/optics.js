// Convex glass model inspired by https://kube.io/blog/liquid-glass-css-svg/
// Lengths are CSS pixels. The raster density changes only the sampling grid.
function glassMaps(width,height,radius,bezel,depth,density=1){
  const w=Math.max(1,Math.round(width*density)),h=Math.max(1,Math.round(height*density))
  const radiusPx=Math.min(width/2,height/2,radius)
  const edge=Math.min(bezel,radiusPx)
  const shift=new Uint8ClampedArray(w*h*4)
  const shine=new Uint8ClampedArray(w*h*4)
  // The slope of a quarter superellipse gives the angle to the surface normal.
  // Precompute transmitted ray travel once along the edge, then rotate per pixel.
  const samples=256, travel=new Float32Array(samples+1)
  let peak=0
  for(let i=0;i<=samples;i++){
    const u=1-(i+.5)/(samples+1)
    const z=Math.cbrt(1-u*u*u)
    const incidence=Math.atan((u*u)/(z*z))
    const transmitted=Math.asin(Math.sin(incidence)/1.5)
    const distance=(depth+edge*z)*Math.tan(incidence-transmitted)
    travel[i]=distance
    peak=Math.max(peak,distance)
  }
  const cx=width/2-radiusPx,cy=height/2-radiusPx
  for(let j=0;j<h;j++){
    const y=(j+.5)*height/h-height/2
    const dy=y-Math.min(cy,Math.max(-cy,y))
    for(let i=0;i<w;i++){
      const k=(j*w+i)*4
      shift[k]=shift[k+1]=128
      shift[k+3]=255
      const x=(i+.5)*width/w-width/2
      const dx=x-Math.min(cx,Math.max(-cx,x))
      const len=Math.sqrt(dx*dx+dy*dy)
      const d=radiusPx-len
      if(!len||d<0||d>=edge)continue
      const nx=dx/len,ny=dy/len
      const distance=travel[Math.round(samples*d/edge)]
      const amplitude=127*distance/peak
      shift[k]=128-nx*amplitude
      shift[k+1]=128-ny*amplitude
      // A strong upper-left glint and a weaker reflection on the opposite edge.
      const light=-.6*nx-.8*ny
      const intensity=.055+light*light*(light>0 ? .68 : .39)
      const rim=Math.exp(-d*1.35)+.16*Math.pow(1-d/edge,3)
      shine[k]=245;shine[k+1]=252;shine[k+2]=255
      shine[k+3]=255*intensity*rim
    }
  }
  // SVG multiplies (channel/255 - .5) by scale, hence twice the peak.
  return {w,h,shift,shine,scale:2*peak}
}

function installOptics(){
  if(!window.ResizeObserver||!window.SVGFEImageElement||!window.SVGFEDisplacementMapElement||
    !window.CSS?.supports('backdrop-filter','url("#pocket-probe")')||
    !/Chrom(e|ium)\//.test(navigator.userAgent))return
  const ns='http://www.w3.org/2000/svg'
  const make=(name,attrs)=>{
    const el=document.createElementNS(ns,name)
    for(const [key,value] of Object.entries(attrs))el.setAttribute(key,value)
    return el
  }
  const defs=document.querySelector('svg defs')
  const canvas=document.createElement('canvas')
  const ctx=canvas.getContext('2d')
  if(!ctx||!defs)return
  const targets=[
    ['#lens',9,12]
  ]
  const controls=new Map()
  function refresh(el){
    const state=controls.get(el)
    if(document.documentElement.dataset.glass!=='on'){
      state.filter?.remove()
      state.filter=null
      state.key=''
      el.removeAttribute('data-optics')
      el.style.removeProperty('--optics')
      return
    }
    const width=el.offsetWidth,height=el.offsetHeight
    if(!width||!height)return
    const cssRadius=getComputedStyle(el).borderTopLeftRadius
    const radius=cssRadius.endsWith('%')?Math.min(width,height)/2:parseFloat(cssRadius)
    const key=[width,height,radius].join('/')
    if(key===state.key)return
    const {id,edge,depth}=state
    const density=Math.min(window.devicePixelRatio||1,1.25,Math.sqrt(65000/(width*height)))
    const {w,h,shift,shine,scale}=glassMaps(width,height,radius,edge,depth,density)
    canvas.width=w;canvas.height=h
    const image=(pixels,result)=>{
      ctx.putImageData(new ImageData(pixels,w,h),0,0)
      const uri=canvas.toDataURL('image/png')
      const node=make('feImage',{x:0,y:0,width,height,preserveAspectRatio:'none',result,href:uri})
      node.setAttributeNS('http://www.w3.org/1999/xlink','xlink:href',uri)
      return node
    }
    const filter=make('filter',{id,x:0,y:0,width,height,filterUnits:'userSpaceOnUse',
      primitiveUnits:'userSpaceOnUse','color-interpolation-filters':'sRGB'})
    filter.append(
      image(shift,'vectors'),
      make('feDisplacementMap',{in:'SourceGraphic',in2:'vectors',scale,xChannelSelector:'R',yChannelSelector:'G',result:'bent'}),
      image(shine,'glints'),
      make('feBlend',{in:'glints',in2:'bent',mode:'screen'})
    )
    if(state.filter)state.filter.replaceWith(filter)
    else defs.append(filter)
    state.key=key
    state.filter=filter
    el.style.setProperty('--optics','url("#'+id+'")')
    el.dataset.optics='ready'
  }
  let timer
  function schedule(){
    clearTimeout(timer)
    timer=setTimeout(()=>{
      for(const node of controls.keys()){
        try{refresh(node)}catch{node.removeAttribute('data-optics')}
      }
      canvas.width=canvas.height=1
    },75)
  }
  const resize=new ResizeObserver(schedule)
  targets.forEach(([selector,edge,depth],i)=>{
    const el=document.querySelector(selector)
    if(!el)return
    controls.set(el,{id:'pocket-glass-'+i,edge,depth})
    resize.observe(el)
  })
  new MutationObserver(schedule).observe(document.documentElement,{attributes:true,attributeFilter:['data-glass']})
  schedule()
}
if(typeof module!=='undefined')module.exports={glassMaps}
else installOptics()

if(typeof window!=='undefined'){
  let settle
  window.addEventListener('scroll',()=>{
    const root=document.documentElement
    if(root.dataset.glass!=='on')return
    if(!settle)root.dataset.scrolling=''
    clearTimeout(settle)
    settle=setTimeout(()=>{
      delete root.dataset.scrolling
      settle=null
    },140)
  },{passive:true})
}
