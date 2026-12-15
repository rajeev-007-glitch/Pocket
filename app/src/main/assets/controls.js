const historyPages=[]
const deviceScheme=window.matchMedia?.('(prefers-color-scheme: dark)')
const transparency=window.matchMedia?.('(prefers-reduced-transparency: reduce), (prefers-contrast: more)')
function applyGlass(){
  const enabled=!transparency?.matches&&localStorage.glassStyle!=='off'
  root.dataset.glass=enabled?'on':'off'
  $('glassToggle').setAttribute('aria-checked',String(enabled))
  $('glassToggle').disabled=!!transparency?.matches
  if(transparency?.matches)$('glassHint').textContent='Limited by device accessibility settings'
  else $('glassHint').textContent='Soft reflections and frosted panels'
}
$('glassToggle').onclick=()=>{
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
  historyPages.push({page,tab,cursor:new Date(cursor),query:$('search').value,y:window.scrollY||0})
  if(historyPages.length>40)historyPages.shift()
}
function pocketBack(){
  for(const id of ['picker','appearance','cardModal','modal']){
    if($(id).open){$(id).close();return true}
  }
  if($('setup').open)return window.backFromSetup()
  if($('preferences').open){$('preferences').close();return true}
  const previous=historyPages.pop()
  if(previous){
    page=previous.page
    tab=previous.tab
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
