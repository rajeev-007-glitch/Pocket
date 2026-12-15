const assert=require('node:assert/strict')
const vm=require('node:vm')
const {lensPosition,lensLift,followLens}=require('./app/src/main/assets/glass')
for(const width of [212,280,430]){
  for(let i=0;i<4;i++){
    assert.deepEqual(lensPosition(6+(i+.5)*width/4,6,width),{offset:i*100,tab:i})
  }
  assert.equal(lensPosition(-50,6,width).tab,0)
  assert.equal(lensPosition(width+100,6,width).tab,3)
}
for(const hz of [60,90,120]){
  let x=0
  for(let i=0;i<hz/10;i++)x=followLens(x,100,1000/hz)
  assert.ok(x>82&&x<83)
}
const handlers={},pages=[],frames=new Map()
let seq=0
const styles=new Map()
const el={getAttribute:()=>'page',style:{setProperty:(k,v)=>styles.set(k,v),removeProperty:k=>styles.delete(k)},classList:{add(){},remove(){},toggle(){}},
  addEventListener(k,f){handlers[k]=f},setPointerCapture(){},
  getBoundingClientRect(){return {left:0,width:292,top:700,bottom:760}}}
vm.runInNewContext(require('fs').readFileSync('app/src/main/assets/glass.js','utf8'),{
  requestAnimationFrame:f=>{frames.set(++seq,f);return seq},cancelAnimationFrame:id=>frames.delete(id),
  $:()=>el,document:{...el,querySelectorAll:()=>[]},window:{matchMedia:()=>({matches:false})},
  navigate:page=>pages.push(page),performance:{now:()=>1}
})
const touch={isPrimary:true,pointerId:1,button:0,target:{closest:()=>el},clientX:41,clientY:730}
for(const height of [60,70,80]){
  const {scale,shift}=lensLift(height,0)
  assert.ok(Math.abs(((height-12)*scale-height)/2-5)<.001)
  assert.equal(shift,0)
}
handlers.pointerdown(touch)
assert.ok(Number(styles.get('--lift'))>1.4)
handlers.pointerup(touch)
assert.ok(!styles.has('--lift'))
handlers.pointerdown(touch)
for(const dy of [12,-12,0]){
  handlers.pointermove({...touch,clientY:touch.clientY+dy})
  let time=1
  while(frames.size){
    const draw=frames.get(seq)
    frames.clear()
    draw(time+=8)
    assert.ok(time<600)
  }
  assert.equal(Math.sign(parseFloat(styles.get('--tilt'))),Math.sign(dy))
  assert.equal(styles.get('--drag'),'0%')
}
handlers.pointerup(touch)
assert.ok(!styles.has('--tilt'))
assert.deepEqual(pages,[]) // a tap uses the normal click handler
handlers.pointerdown(touch)
handlers.pointermove({...touch,clientX:251})
handlers.pointermove({...touch,clientX:253})
assert.equal(frames.size,1)
const callback=frames.get(seq)
frames.clear()
callback(9)
assert.ok(parseFloat(styles.get('--drag'))>0&&parseFloat(styles.get('--drag'))<100)
assert.equal(frames.size,1)
handlers.lostpointercapture({...touch,type:'lostpointercapture'})
handlers.pointerup({...touch,type:'pointerup',clientX:251})
assert.deepEqual(pages,['cards'])
handlers.pointerdown(touch)
handlers.pointermove({...touch,clientX:115})
handlers.pointercancel({...touch,type:'pointercancel'})
assert.equal(frames.size,0)
assert.deepEqual(pages,['cards'])
console.log('Tab geometry, tap, drag and cancellation passed')

const {glassMaps}=require('./app/src/main/assets/optics')
for(const density of [1,2]){
  const {w,h,shift,shine,scale}=glassMaps(100,40,20,10,8,density)
  const center=(h/2*w+w/2)*4,left=h/2*w*4,right=left+(w-1)*4
  assert.ok(scale>0&&Number.isFinite(scale))
  assert.deepEqual([...shift.slice(center,center+2)],[128,128])
  assert.equal(shine[center+3],0)
  assert.ok(shift[left]>128&&shift[right]<128)
  assert.ok(shine[left+3]>shine[right+3])
  assert.ok(shift[2*w+1]>128&&shift[shift.length-2*w+1]<128)
}
console.log('Glass refraction and directional highlights passed')
