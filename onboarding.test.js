// Exercise startup, form transitions and persistence without a device.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const assets='app/src/main/assets/'
class Element{
  constructor(){this.children=[];this.value='';this.parentNode={};this.style={setProperty(){}};this.dataset={}}
  get options(){return this.children}
  addEventListener(name,fn){this[name]=fn}
  setPointerCapture(){}
  setAttribute(k,v){this[k]=v}
  prepend(node){this.children.unshift(node)}
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(){this.children=[];this.value=''}
  add(option){if(!this.children.length)this.value=option.value;this.append(option)}
  showModal(){this.open=true}
  close(){this.open=false}
  removeAttribute(key){delete this[key]}
  querySelectorAll(selector){if(selector==='select')return [];return this.pages||=Array.from({length:4},()=>new Element())}
}
function boot(localStorage,inbox){
  const nodes={}
  for(const m of fs.readFileSync(assets+'index.html','utf8').matchAll(/\bid=(\w+)/g))nodes[m[1]]=new Element()
  const ctx=vm.createContext({document:{documentElement:new Element(),getElementById:id=>nodes[id],createElement:()=>new Element()},
    localStorage,performance,location:{reload(){throw Error("Navigation blocked")}},Inbox:inbox,window:{Inbox:inbox,scrollTo(){}},confirm:()=>true,
    Option:class{constructor(label,value){this.value=value}}})
  for(const file of ['ledger','app','controls','profile'])vm.runInContext(fs.readFileSync(assets+file+'.js','utf8'),ctx)
  nodes.navigate=ctx.navigate
  nodes.edit=ctx.edit
  nodes.back=ctx.pocketBack
  nodes.root=ctx.document.documentElement
  return nodes
}
const storage={}
let ui=boot(storage)
assert.ok(ui.setup.open)
assert.equal(ui.recurring.children.length,0)
const next=()=>ui.wizard.onsubmit({preventDefault(){}})
ui.profileName.value='My profile'
ui.banks.children[0].titleField.value='Example Bank'
next()
ui.addCard.onclick()
const card=ui.credit.children[0]
card.titleField.value='Shop'
card.bank.value='Example Bank'
card.issue.value='19'
card.due.value='7'
next()
ui.addRule.onclick()
const bill=ui.recurring.children[0]
bill.titleField.value='Internet'
bill.amount.value='900'
bill.day.value='3'
next();next()
assert.equal(ui.setup.open,false)
assert.equal(ui.cards.children.length,1)
assert.match(ui.status.textContent,/Profile saved/)
assert.equal(ui.settings['aria-label'],'My profile · Settings')
const data=JSON.parse(storage.pocket)
assert.equal(data.profile.primary,'Example Bank')
assert.equal(data.rules.length,1)
assert.equal(data.rules[0].value,90000)
ui=boot(storage)
assert.equal(ui.cards.children.length,1)
ui.settings.onclick();ui.accountsMenu.onclick()
ui.banks.children[0].titleField.value='Renamed'
next()
assert.equal(JSON.parse(storage.pocket).profile.primary,'Renamed')
assert.equal(boot({pocket:JSON.stringify({items:[],rules:[],cards:{},planVersion:1})}).settings['aria-label'],'Personal · Settings')
console.log('Onboarding, settings and legacy profile smoke tests passed')

assert.equal(ui.setup.open,false)
assert.equal(ui.wallet.children[1].value,'Renamed')
ui=boot({get pocket(){return undefined},set pocket(value){throw Error('Storage full')}})
ui.profileName.value='Test'
ui.banks.children[0].titleField.value='Bank'
next();next();next();next()
assert.equal(ui.setup.open,true)
assert.match(ui.feedback.textContent,/Storage full/)
console.log('In-place save and error feedback passed')
{
  const {profile,setupPlan,setupLoan}=require('./fixtures')
  const sample={profile,cards:{},rules:[],items:[]}
  setupPlan(sample,new Date())
  setupLoan(sample)
  const local={pocket:JSON.stringify(sample)}
  ui=boot(local)
  ui.settings.onclick();ui.accountsMenu.onclick()
  next()
  assert.equal(ui.setup.open,false,ui.feedback.textContent)
  assert.equal(ui.cards.children.length,2)
  assert.equal(JSON.parse(local.pocket).rules.length,4)
  console.log('Sample profile saved')
}
const demo=boot(storage)
demo.scan.onclick()
assert.equal(demo.overview.hidden,false)
assert.equal(demo.list.children.length,6)
demo.navigate('activity')
assert.equal(demo.search.hidden,false)
const allRows=demo.list.children.slice()
demo.search.value='swiggy'
demo.search.oninput()
const matches=demo.list.children.filter(row=>!row.hidden)
assert.equal(matches.length,1)
assert.equal(matches[0].className,'entry Expense')
assert.ok(allRows.includes(matches[0]))
demo.navigate('plans')
assert.equal(demo.bill.hidden,false)
demo.tabs.children[1].onclick()
assert.equal(demo.list.children[0].children[1].textContent,'Internet')
demo.navigate('cards')
assert.equal(demo.cardPage.hidden,false)
assert.equal(demo.feed.hidden,true)
demo.settings.onclick()
demo.appearanceMenu.onclick()
assert.equal(demo.root.dataset.glass,'on')
demo.glassToggle.onclick()
assert.equal(demo.root.dataset.glass,'off')
assert.equal(boot(storage).root.dataset.glass,'off')
demo.glassToggle.onclick()
demo.darkMode.onclick()
assert.equal(demo.root.dataset.mode,'dark')
assert.equal(demo.back(),true)
assert.equal(demo.appearance.open,false)
assert.equal(demo.preferences.open,true)
demo.accountsMenu.onclick()
demo.banks.children[0].titleField.onclick()
demo.pickQuery.value='PNB'
demo.pickQuery.oninput()
assert.equal(demo.pickRows.children[0].children[1].textContent,'Punjab National Bank')
demo.back()
assert.equal(demo.setup.open,true)
demo.back()
assert.equal(demo.preferences.open,true)
demo.back()
assert.equal(demo.preferences.open,false)
demo.back()
assert.equal(demo.feedTitle.textContent,'Plans')
demo.back()
assert.equal(demo.search.value,'swiggy')
demo.back()
assert.equal(demo.back(),false)
assert.equal(storage.mode,'dark')
demo.navigate('overview')
assert.equal(demo.search.value,'')
assert.equal(demo.overview.hidden,false)
console.log('Navigation, search, plans, cards and theme tests passed')
const enabled=JSON.parse(storage.pocket)
enabled.profile.sms=true
const device={pocket:JSON.stringify(enabled)}
for(const [result,expected] of [['disabled','SMS access off'],['restricted','Android blocked'],['error','Could not read'],['[0,[]]','No inbox SMS'],['[8,[]]','No INR amounts'],['[2,[["xx",12,"INR 123 credited","VM-UNKNOWN"]]]','1 unmatched senders']]){
  const scan=boot(device,{recent:()=>result})
  assert.ok(scan.status.textContent.includes(expected),scan.status.textContent)
}
console.log('SMS diagnostic messages passed')

const darkPhone=boot({}, {nightMode:()=>true})
assert.equal(darkPhone.root.dataset.mode,'dark')
darkPhone.lightMode.onclick()
assert.equal(darkPhone.root.dataset.mode,'light')
darkPhone.systemMode.onclick()
assert.equal(darkPhone.root.dataset.mode,'dark')
darkPhone.banks.children[0].titleField.value='Test'
darkPhone.wizard.onsubmit({preventDefault(){}})
assert.equal(darkPhone.back(),true)
assert.equal(darkPhone.progress.textContent,'Step 1 of 4')
console.log('System theme and nested back navigation passed')

const formStorage={pocket:JSON.stringify({profile:{name:'Test',primary:'Bank',accounts:[{name:'Bank',fund:'General'}]},items:[],rules:[],cards:{}})}
const sheet=boot(formStorage)
sheet.edit()
assert.equal(sheet.wallet.value,'Bank')
sheet.kindTabs.children[2].onclick()
assert.equal(sheet.toLabel.hidden,false)
sheet.kindTabs.children[1].onclick()
assert.equal(sheet.accountHint.textContent,'Received in')
sheet.tags.children[0].onclick()
sheet.merchant.value='Employer'
sheet.amount.value='1200.20'
const submit=()=>sheet.editor.onsubmit({preventDefault(){}})
submit()
const saved=()=>JSON.parse(formStorage.pocket).items
assert.equal(saved()[0].category,'Salary')
assert.equal(saved()[0].value,120020)
sheet.list.children[0].onclick()
sheet.amount.value='1300'
submit()
assert.equal(saved()[0].value,130000)
sheet.list.children[0].onclick()
sheet.actions.children.find(b=>b.className==='deleteEntry').onclick()
assert.equal(saved().length,0)
sheet.undoDeleteBtn.onclick()
assert.equal(saved()[0].value,130000)
console.log('Transaction sheet add, edit, delete and undo passed')

const book=JSON.parse(formStorage.pocket)
const today=new Date()
book.items=['Expense','Income','Transfer','Investment'].map((type,i)=>({
  id:'test'+i,type,name:'Shop '+i,value:10000+i,time:today.getTime(),wallet:'Bank',category:'Coffee'
}))
book.items.push({...book.items[2],id:'paired',incoming:true,peer:'test2'})
book.items[2].peer='paired'
const calendarUI=boot({pocket:JSON.stringify(book)})
calendarUI.period.onclick()
assert.ok(calendarUI.calendar.open)
const todayButton=calendarUI.dates.children.find(b=>b['aria-current']==='date')
assert.equal(todayButton.className,'hasActivity')
assert.match(todayButton['aria-label'],/4 entries/)
todayButton.onclick()
assert.equal(calendarUI.clearDay.hidden,false)
assert.equal(calendarUI.sections.children.length,4)
for(const [i,kind] of ['Expense','Income','Transfer','Investment'].entries()){
  calendarUI.sections.children[i].onclick()
  const visible=calendarUI.list.children.filter(r=>!r.hidden)
  assert.equal(visible.length,1)
  assert.equal(visible[0].className,'entry '+kind)
  calendarUI.sections.children[i].onclick()
}
calendarUI.clearDay.onclick()
assert.ok(calendarUI.clearDay.hidden)
const swipe=(node,dx)=>{
  const e={isPrimary:true,pointerId:1,button:0,clientX:100,clientY:20}
  node.pointerdown(e)
  node.pointerup({...e,clientX:100+dx})
}
const initial=calendarUI.period.textContent
swipe(calendarUI.activityMonth,-60)
assert.notEqual(calendarUI.period.textContent,initial)
swipe(calendarUI.activityMonth,60)
assert.equal(calendarUI.period.textContent,initial)
calendarUI.activityPeriod.onclick()
calendarUI.later.onclick()
calendarUI.back()
assert.equal(calendarUI.period.textContent,initial)
calendarUI.back()
assert.equal(calendarUI.overview.hidden,false)
calendarUI.edit()
calendarUI.merchant.value='Shop 0'
calendarUI.merchant.oninput()
assert.equal(calendarUI.tags.children[0].textContent,'Coffee')
assert.equal(calendarUI.category.value,'')
calendarUI.quickGlass.onclick()
assert.equal(calendarUI.glassToggle['aria-checked'],'false')
console.log('Calendar, swipe, transaction types, suggestions and glass shortcut passed')

const menu=boot(formStorage)
menu.settings.onclick()
function tapSheet(sheet,y,end=y){
  sheet.getBoundingClientRect=()=>({left:10,right:380,top:230,bottom:820})
  const e={target:sheet,clientX:150,clientY:y,button:0,isPrimary:true,preventDefault(){}}
  sheet.pointerdown(e)
  sheet.click({...e,clientY:end})
}
tapSheet(menu.preferences,350)
tapSheet(menu.preferences,300,120)
tapSheet(menu.preferences,110,190)
assert.ok(menu.preferences.open)
menu.appearanceMenu.onclick()
tapSheet(menu.appearance,100)
assert.ok(!menu.appearance.open&&menu.preferences.open)
tapSheet(menu.preferences,100)
assert.equal(menu.preferences.open,false)
console.log('Backdrop taps dismiss only the active sheet and ignore drags')
