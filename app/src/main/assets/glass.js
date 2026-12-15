// Keep native clicks for taps, accessibility services and keyboard navigation.
// Dragging across tabs previews a destination until the finger lifts.
function lensPosition(x,left,width){
  const index=Math.max(0,Math.min(3,(x-left)*4/width-.5))
  return {offset:index*100,tab:Math.round(index)}
}

if(typeof module!=='undefined')module.exports={lensPosition}
else {
  const dock=$('dock')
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
  function track(e){
    const box=dock.getBoundingClientRect()
    const {offset,tab}=lensPosition(e.clientX,box.left+6,box.width-12)
    dock.style.setProperty('--drag',offset+'%')
    gesture.tab=tab
    for(const [i,t] of tabs.entries())t.classList.toggle('preview',i===tab)
    light(dock,e)
  }
  dock.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||!e.target.closest('button'))return
    gesture={id:e.pointerId,start:e.clientX,dragging:false}
    dock.classList.add('held')
    light(dock,e)
  })
  dock.addEventListener('pointermove',e=>{
    if(gesture?.id!==e.pointerId)return
    if(!gesture.dragging){
      if(Math.abs(e.clientX-gesture.start)<7)return
      gesture.dragging=true
      dock.setPointerCapture(e.pointerId)
      dock.classList.add('scrub')
    }
    track(e)
  })
  function finish(e){
    // Android transfers implicit capture from the pressed icon to the dock.
    if(e.type==='lostpointercapture'&&e.target!==dock)return
    if(gesture?.id!==e.pointerId)return
    const {dragging,tab}=gesture
    gesture=null
    dock.classList.remove('held','scrub')
    dock.style.removeProperty('--drag')
    tabs.forEach(t=>t.classList.remove('preview'))
    if(!dragging||e.type!=='pointerup')return
    suppressUntil=performance.now()+350
    const box=dock.getBoundingClientRect()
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
    el.addEventListener('pointermove',e=>light(el,e),{passive:true})
  }
}
