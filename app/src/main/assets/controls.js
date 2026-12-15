const historyPages=[]
const deviceScheme=window.matchMedia?.('(prefers-color-scheme: dark)')
const transparency=window.matchMedia?.('(prefers-reduced-transparency: reduce), (prefers-contrast: more)')
function applyGlass(){
  const enabled=!transparency?.matches&&localStorage.glassStyle!=='off'
  root.dataset.glass=enabled?'on':'off'
  $('glassToggle').setAttribute('aria-checked',String(enabled))
  $('quickGlass').setAttribute('aria-checked',String(enabled))
  $('glassState').textContent=transparency?.matches?'Device limited':enabled?'On':'Off'
  $('quickGlass').disabled=$('glassToggle').disabled=!!transparency?.matches
  if(transparency?.matches)$('glassHint').textContent='Limited by device accessibility settings'
  else $('glassHint').textContent='Elastic lens and edge reflections'
}
$('quickGlass').onclick=$('glassToggle').onclick=()=>{
  localStorage.glassStyle=root.dataset.glass==='on'?'off':'on'
  applyGlass()
}
transparency?.addEventListener?.('change',applyGlass)
applyGlass()
const themeNames={system:'Device',light:'Light',dark:'Dark'}
function applyTheme(){
  const mode=['light','dark'].includes(localStorage.mode)?localStorage.mode:'system'
  const night=window.Inbox?.nightMode?.()??deviceScheme?.matches
  const effective=mode==='system'?(night?'dark':'light'):mode
  root.dataset.mode=effective
  window.Inbox?.darkBars?.(effective==='dark')
  $('appearanceValue').textContent=themeNames[mode]
  for(const key of Object.keys(themeNames)){
    $(key+'Mode').setAttribute('aria-pressed',String(key===mode))
  }
}
deviceScheme?.addEventListener?.('change',applyTheme)
for(const key of Object.keys(themeNames)){
  $(key+'Mode').onclick=()=>{localStorage.mode=key;applyTheme()}
}
applyTheme()
$('appearanceMenu').onclick=()=>$('appearance').showModal()
$('settings').onclick=()=>$('preferences').showModal()

function rememberPage(where){
  if(where===page)return
  historyPages.push({page,tab,section,selectedDay,cursor:new Date(cursor),query:$('search').value,y:window.scrollY||0})
  if(historyPages.length>40)historyPages.shift()
}
function pocketBack(){
  for(const id of ['picker','calendar','appearance','cardModal','modal']){
    if($(id).open){$(id).close();return true}
  }
  if($('setup').open)return window.backFromSetup()
  if($('preferences').open){$('preferences').close();return true}
  const previous=historyPages.pop()
  if(previous){
    page=previous.page
    tab=previous.tab
    section=previous.section
    selectedDay=previous.selectedDay
    cursor=previous.cursor
    $('search').value=previous.query
    paint()
    window.scrollTo(0,previous.y)
    return true
  }
  if(page!=='overview'){
    page='overview';tab='All';paint();window.scrollTo(0,0)
    return true
  }
  return false
}

// A single picker serves bank names, card issuers and transaction fields.
function choose(title,options,value,onChoose,bank=false){
  const query=$('pickQuery')
  $('pickTitle').textContent=title
  query.value=''
  query.hidden=!bank&&options.length<7
  query.placeholder=bank?'Search by name or initials':'Search options'
  function draw(){
    const text=query.value.trim()
    const key=normalName(text)
    const list=$('pickRows')
    list.replaceChildren()
    for(const opt of options){
      if(key&&!normalName(opt.label+' '+(opt.alias||'')).includes(key))continue
      const item=button('pickRows','',()=>{onChoose(opt.value);$('picker').close()})
      if(bank){
        const monogram=document.createElement('i')
        monogram.textContent=opt.alias.split('|')[0].slice(0,2).toUpperCase()
        monogram.className='monogram tint'+(opt.index%5)
        item.append(monogram)
      }
      const caption=document.createElement('span')
      caption.textContent=opt.label
      item.append(caption)
      item.setAttribute('aria-pressed',String(opt.value===value))
    }
    if(bank&&text&&text.length<=64&&!options.some(o=>normalName(o.label)===key)){
      button('pickRows','Use “'+text+'”',()=>{onChoose(text);$('picker').close()})
    }
    if(!list.children.length)list.textContent='No matching options'
    list.scrollTop=0
  }
  query.oninput=draw
  draw()
  $('picker').showModal()
}
function bankField(input,title){
  input.readOnly=true
  input.placeholder='Choose a bank'
  input.className='bankField'
  input.setAttribute('aria-haspopup','dialog')
  input.onclick=()=>choose(title,bankCatalog.map(([label,alias],index)=>({label,value:label,alias,index}))
    .sort((a,b)=>a.label.localeCompare(b.label)),input.value,value=>{input.value=value},true)
  input.onkeydown=e=>{
    if(e.key==='Enter'||e.key===' '){e.preventDefault();input.onclick()}
  }
}
function refreshPickers(container){
  for(const field of container.querySelectorAll('select')){
    if(field.id==='kind')continue
    if(!field.trigger){
      const trigger=document.createElement('button')
      trigger.type='button'
      trigger.className='choice'
      trigger.setAttribute('aria-haspopup','dialog')
      const title=()=>field.parentNode.firstChild.textContent
      trigger.onclick=()=>choose(title(),Array.from(field.options).filter(o=>!o.hidden&&!o.disabled)
        .map(o=>({value:o.value,label:o.textContent})),field.value,v=>{
          field.value=v
          field.dispatchEvent(new Event('change',{bubbles:true}))
          refreshPickers(container)
        })
      field.hidden=true
      field.after(trigger)
      field.trigger=trigger
    }
    field.trigger.textContent=field.selectedOptions[0]?.textContent||'Choose'
    field.trigger.setAttribute('aria-label',field.parentNode.firstChild.textContent+' · '+field.trigger.textContent)
  }
}

// The counter samples WebView animation callbacks only during a user test.
let frameProbe
$('frameTest').onclick=()=>{
  $('appearance').close()
  $('preferences').close()
  const output=$('frameRate')
  output.hidden=false
  output.textContent='Sampling…'
  let start=performance.now(),last=start,count=0
  if(frameProbe)cancelAnimationFrame(frameProbe)
  function measure(now){
    if(now-start>=15000){
      output.hidden=true
      frameProbe=null
      return
    }
    count++
    if(now-last>=500){
      output.textContent=Math.round(count*1000/(now-last))+' FPS'
      count=0
      last=now
    }
    frameProbe=requestAnimationFrame(measure)
  }
  frameProbe=requestAnimationFrame(measure)
}

let calendarCursor
function drawCalendar(){
  const year=calendarCursor.getFullYear(),m=calendarCursor.getMonth()
  $('calendarPeriod').textContent=calendarCursor.toLocaleDateString('en-IN',{month:'long',year:'numeric'})
  const counts=new Map()
  for(const x of db.items){
    if(x.type==='Ignored'||x.incoming||x.monthOnly)continue
    const d=new Date(x.time)
    if(month(d)!==month(calendarCursor))continue
    counts.set(d.getDate(),(counts.get(d.getDate())||0)+1)
  }
  $('dates').replaceChildren()
  const today=iso(new Date())
  for(let i=1;i<=new Date(year,m+1,0).getDate();i++){
    const day=new Date(year,m,i),key=iso(day),count=counts.get(i)||0
    const cell=button('dates',String(i),()=>showCalendarSelection(key))
    if(i===1)cell.style.gridColumnStart=String((day.getDay()+6)%7+1)
    cell.setAttribute('aria-label',date(day)+', '+count+' entries')
    if(today===key)cell.setAttribute('aria-current','date')
    cell.setAttribute('aria-pressed',String(key===selectedDay))
    if(count)cell.className='hasActivity'
  }
}
function showCalendarSelection(key){
  $('calendar').close()
  if(key){
    rememberPage('activity')
    page='activity'
    section=''
    tab='All'
    $('search').value=''
    window.scrollTo(0,0)
  }
  cursor=new Date(calendarCursor)
  selectedDay=key
  paint()
}
$('period').onclick=$('activityPeriod').onclick=()=>{
  calendarCursor=new Date(cursor)
  drawCalendar()
  $('calendar').showModal()
}
$('clearDay').onclick=()=>{selectedDay='';paint()}
$('wholeMonth').onclick=()=>showCalendarSelection('')
$('currentMonth').onclick=()=>{
  calendarCursor=new Date()
  calendarCursor.setDate(1)
  showCalendarSelection('')
}
function slideMonth(node,direction){
  if(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)return
  node.animate?.([{transform:'translateX('+direction*24+'px)',opacity:.4},{transform:'translateX(0)',opacity:1}],
    {duration:240,easing:'ease-out'})
}
function stepCalendar(n){
  calendarCursor.setMonth(calendarCursor.getMonth()+n)
  drawCalendar()
  slideMonth($('calendarPeriod'),n)
}
$('earlier').onclick=()=>stepCalendar(-1)
$('later').onclick=()=>stepCalendar(1)
function monthSwipe(node,step){
  let start,blockUntil=0
  node.addEventListener('pointerdown',e=>{
    if(e.isPrimary&&e.button===0){
      start={id:e.pointerId,x:e.clientX,y:e.clientY}
      blockUntil=0
    }
  })
  node.addEventListener('pointermove',e=>{
    if(start?.id===e.pointerId&&Math.abs(e.clientX-start.x)>10)node.setPointerCapture(e.pointerId)
  })
  node.addEventListener('pointercancel',()=>{start=null})
  node.addEventListener('pointerup',e=>{
    if(start?.id!==e.pointerId)return
    const dx=e.clientX-start.x,dy=e.clientY-start.y
    start=null
    if(Math.abs(dx)<36||Math.abs(dx)<Math.abs(dy)*1.4)return
    blockUntil=performance.now()+400
    step(dx<0?1:-1)
  })
  node.addEventListener('click',e=>{
    if(e.detail&&performance.now()<blockUntil){e.preventDefault();e.stopImmediatePropagation()}
  },true)
}
monthSwipe($('homeMonth'),move)
monthSwipe($('activityMonth'),move)
monthSwipe($('calendarMonth'),stepCalendar)

// Backdrop taps are retargeted to the dialog. Check both ends of the
// gesture so scrolling inside a sheet cannot accidentally dismiss it.
for(const id of ['preferences','appearance','calendar']){
  const sheet=$(id)
  let press=null
  function outside(e){
    if(e.target!==sheet)return false
    const r=sheet.getBoundingClientRect()
    return e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom
  }
  sheet.addEventListener('pointerdown',e=>{
    press=e.isPrimary&&e.button===0&&outside(e)?{x:e.clientX,y:e.clientY}:null
  })
  sheet.addEventListener('pointercancel',()=>{press=null})
  sheet.addEventListener('click',e=>{
    const start=press
    press=null
    if(!start||!outside(e)||Math.hypot(e.clientX-start.x,e.clientY-start.y)>10)return
    e.preventDefault()
    sheet.close()
  })
}
