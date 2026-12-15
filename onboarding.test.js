// Exercise startup, form transitions and persistence without a device.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const assets='app/src/main/assets/'
class Element{
  constructor(){this.children=[];this.value='';this.parentNode={};this.style={setProperty(){}};this.dataset={}}
  get options(){return this.children}
  setAttribute(k,v){this[k]=v}
  prepend(node){this.children.unshift(node)}
  append(...nodes){this.children.push(...nodes)}
  replaceChildren(){this.children=[];this.value=''}
  add(option){if(!this.children.length)this.value=option.value;this.append(option)}
  showModal(){this.open=true}
  close(){this.open=false}
  removeAttribute(key){delete this[key]}
  querySelectorAll(){return this.pages||=Array.from({length:4},()=>new Element())}
}
function boot(localStorage,inbox){
  const nodes={}
  for(const m of fs.readFileSync(assets+'index.html','utf8').matchAll(/\bid=(\w+)/g))nodes[m[1]]=new Element()
  const ctx=vm.createContext({document:{documentElement:new Element(),getElementById:id=>nodes[id],createElement:()=>new Element()},
    localStorage,location:{reload(){throw Error("Navigation blocked")}},Inbox:inbox,window:{Inbox:inbox,scrollTo(){}},confirm:()=>true,
    Option:class{constructor(label,value){this.value=value}}})
  for(const file of ['ledger','app','profile'])vm.runInContext(fs.readFileSync(assets+file+'.js','utf8'),ctx)
  nodes.navigate=ctx.navigate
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
assert.equal(ui.settings.textContent,'My profile · Settings')
const data=JSON.parse(storage.pocket)
assert.equal(data.profile.primary,'Example Bank')
assert.equal(data.rules.length,1)
assert.equal(data.rules[0].value,90000)
ui=boot(storage)
assert.equal(ui.cards.children.length,1)
ui.settings.onclick()
ui.banks.children[0].titleField.value='Renamed'
next();next();next();next()
assert.equal(JSON.parse(storage.pocket).profile.primary,'Renamed')
assert.equal(boot({pocket:JSON.stringify({items:[],rules:[],cards:{},planVersion:1})}).settings.textContent,'Personal · Settings')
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
  ui.settings.onclick()
  next();next();next();next()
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
demo.search.value='swiggy'
demo.search.oninput()
assert.equal(demo.list.children.length,1)
assert.equal(demo.list.children[0].className,'entry Expense')
demo.navigate('plans')
assert.equal(demo.bill.hidden,false)
demo.tabs.children[1].onclick()
assert.equal(demo.list.children[0].children[1].textContent,'Internet')
demo.navigate('cards')
assert.equal(demo.cardPage.hidden,false)
assert.equal(demo.feed.hidden,true)
demo.theme.onclick()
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
