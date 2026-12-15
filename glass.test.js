const assert=require('node:assert/strict')
const vm=require('node:vm')
const {lensPosition}=require('./app/src/main/assets/glass')
for(const width of [212,280,430]){
  for(let i=0;i<4;i++){
    assert.deepEqual(lensPosition(6+(i+.5)*width/4,6,width),{offset:i*100,tab:i})
  }
  assert.equal(lensPosition(-50,6,width).tab,0)
  assert.equal(lensPosition(width+100,6,width).tab,3)
}
const handlers={},pages=[]
const el={style:{setProperty(){},removeProperty(){}},classList:{add(){},remove(){},toggle(){}},
  addEventListener(k,f){handlers[k]=f},setPointerCapture(){},
  getBoundingClientRect(){return {left:0,width:292,top:700,bottom:760}}}
vm.runInNewContext(require('fs').readFileSync('app/src/main/assets/glass.js','utf8'),{
  $:()=>el,document:{...el,querySelectorAll:()=>[]},window:{matchMedia:()=>({matches:false})},
  navigate:page=>pages.push(page),performance:{now:()=>1}
})
const touch={isPrimary:true,pointerId:1,button:0,target:{closest:()=>el},clientX:41,clientY:730}
handlers.pointerdown(touch)
handlers.pointerup(touch)
assert.deepEqual(pages,[]) // a tap uses the normal click handler
handlers.pointerdown(touch)
handlers.pointermove({...touch,clientX:251})
handlers.lostpointercapture({...touch,type:'lostpointercapture'})
handlers.pointerup({...touch,type:'pointerup',clientX:251})
assert.deepEqual(pages,['cards'])
handlers.pointerdown(touch)
handlers.pointermove({...touch,clientX:115})
handlers.pointercancel({...touch,type:'pointercancel'})
assert.deepEqual(pages,['cards'])
console.log('Tab geometry, tap, drag and cancellation passed')
