// Keep native clicks for taps, accessibility services and keyboard navigation.
// Dragging across tabs previews a destination until the finger lifts.
function lensPosition(x,left,width){
  const index=Math.max(0,Math.min(3,(x-left)*4/width-.5))
  return {offset:index*100,tab:Math.round(index)}
}

// The resting lens is inset 6px per side. Lift it 5px beyond both rims,
// then bias the overhang toward the finger with resistance near the limit.
function lensLift(height,dy){
  return {scale:(height+10)/(height-12),shift:6*Math.tanh(dy/15)}
}

// Time-based easing keeps the same response at 60, 90 and 120 Hz.
function followLens(current,target,ms){
  const gap=(target-current)*Math.exp(-ms/58)
  return Math.abs(gap)<.12?target:target-gap
}

if(typeof module!=='undefined')module.exports={lensPosition,lensLift,followLens}
else {
  const dock=$('dock'),lens=$('lens')
  const tabs=['navOverview','navActivity','navPlans','navCards'].map($)
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)')
  let gesture=null
  let suppressUntil=0
  function light(node,event){
    if(reduced.matches)return
    const box=node.getBoundingClientRect()
    node.style.setProperty('--light-x',(event.clientX-box.left)+'px')
    node.style.setProperty('--light-y',(event.clientY-box.top)+'px')
  }
  // Sample the latest pointer once per display frame. Geometry stays fixed
  // throughout a gesture, even when the glass lifts beyond its resting bounds.
  function draw(now){
    const g=gesture
    if(!g)return
    g.frame=0
    const ms=Math.max(1,Math.min(34,now-g.time))
    g.time=now
    const target=g.horizontal?lensPosition(g.x,g.box.left+6,g.box.width-12).offset:g.pressed*100
    const dy=g.y-g.startY
    g.offset=reduced.matches?target:followLens(g.offset,target,ms)
    g.dy=reduced.matches?dy:followLens(g.dy,dy,ms)
    const tab=Math.round(g.offset/100)
    const lag=target-g.offset
    lens.style.setProperty('--drag',g.offset+'%')
    if(!reduced.matches){
      lens.style.setProperty('--stretch',String(1.22+.23*Math.tanh(Math.abs(lag)/55)))
      lens.style.setProperty('--tilt',lensLift(g.height,g.dy).shift+'px')
      lens.style.setProperty('--glide',Math.max(-28,Math.min(28,lag*.5))+'%')
    }
    if(g.tab!==tab){
      g.tab=tab
      tabs.forEach((t,i)=>t.classList.toggle('preview',i===tab))
    }
    if(g.offset!==target||g.dy!==dy)g.frame=requestAnimationFrame(draw)
  }
  dock.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||!e.target.closest('button'))return
    const box=dock.getBoundingClientRect()
    const height=dock.offsetHeight||box.bottom-box.top
    const pressed=lensPosition(e.clientX,box.left+6,box.width-12).tab
    gesture={id:e.pointerId,start:e.clientX,startY:e.clientY,
      offset:pressed*100,dy:0,time:performance.now(),
      box,height,pressed,dragging:false,horizontal:false}
    if(!reduced.matches){
      lens.style.setProperty('--drag',pressed*100+'%')
      lens.style.setProperty('--lift',String(lensLift(height,0).scale))
    }
    dock.classList.add('held')
    light(dock,e)
  })
  dock.addEventListener('pointermove',e=>{
    if(gesture?.id!==e.pointerId)return
    if(Math.abs(e.clientX-gesture.start)>=7)gesture.horizontal=true
    if(!gesture.dragging){
      if(!gesture.horizontal&&Math.abs(e.clientY-gesture.startY)<1)return
      gesture.dragging=true
      dock.setPointerCapture(e.pointerId)
      dock.classList.add('scrub')
    }
    gesture.x=e.clientX
    gesture.y=e.clientY
    if(!gesture.frame){
      gesture.time=performance.now()
      gesture.frame=requestAnimationFrame(draw)
    }
  })
  function finish(e){
    // Android transfers implicit capture from the pressed icon to the dock.
    if(e.type==='lostpointercapture'&&e.target!==dock)return
    if(gesture?.id!==e.pointerId)return
    const {dragging,horizontal,pressed,box,frame}=gesture
    if(frame)cancelAnimationFrame(frame)
    gesture=null
    dock.classList.remove('held','scrub')
    for(const key of ['drag','stretch','lift','tilt','glide'])lens.style.removeProperty('--'+key)
    tabs.forEach(t=>t.classList.remove('preview'))
    if(!dragging||e.type!=='pointerup')return
    suppressUntil=performance.now()+350
    const tab=horizontal?lensPosition(e.clientX,box.left+6,box.width-12).tab:pressed
    if(!horizontal&&tabs[tab].getAttribute('aria-current')==='page')return
    if(e.clientY>=box.top-32&&e.clientY<=box.bottom+32)
      navigate(['overview','activity','plans','cards'][tab])
  }
  for(const event of ['pointerup','pointercancel','lostpointercapture'])
    document.addEventListener(event,finish,true)
  dock.addEventListener('click',e=>{
    if(e.detail&&performance.now()<suppressUntil){
      e.preventDefault()
      e.stopImmediatePropagation()
    }
  },true)
  for(const el of document.querySelectorAll('.bar button,#create,#tools button,.hero')){
    el.addEventListener('pointerdown',e=>light(el,e))

  }
}
