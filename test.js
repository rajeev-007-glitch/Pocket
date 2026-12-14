const {ingest,schedule,total,month}=require('./app/src/main/assets/ledger')
const assert=require('node:assert/strict')
const db={items:[],rules:[]}
const rows=['Rs. 1,250.50 debited from A/c XX1234 Avl bal Rs 5000','INR 50,000 credited salary','Rs 100 spent OTP','Rs 250 paid failed','Rs 100 debited A/c XX1234 Ref 123456789012','INR 100 credited A/c XX5678 Ref 123456789012'].map((s,i)=>[String(i),i,s])
ingest(db,rows)
ingest(db,rows)
assert.equal(db.items.length,4)
assert.equal(total(db.items,'Expense'),125050)
assert.equal(total(db.items,'Income'),5000000)
assert.equal(db.items.filter(x=>x.type==='Transfer').length,2)
db.rules.push({id:'rent',day:31,start:month(new Date(2026,0,1)),value:200})
schedule(db,new Date(2026,1,27))
assert.equal(total(db.items,'Pending'),200)
schedule(db,new Date(2026,1,28))
schedule(db,new Date(2026,1,28))
assert.equal(total(db.items,'Pending'),400)
assert.equal(total(db.items,'Expense'),125050)
console.log('Passed')
const personal={items:[],rules:[]}
const alerts=[
 ['AX-AXISBK','INR 90000 credited salary A/c XX1000'],
 ['AX-KOTAKB','INR 850 spent at Market POS debit card XX2000'],
 ['AX-SBIINB','Rs.850 debited A/c XX3000 UTR 123456789012'],
 ['AX-KOTAKB','Rs.850 credited A/c XX4000 UTR 123456789012'],
 ['AX-AXISBK','Rs 3000 debited towards SBI credit card bill payment'],
 ['AX-SBICRD','Payment received Rs 3000 for SBI credit card'],
 ['AX-SBICRD','Rs 3000 spent at Amazon SBI credit card XX8888'],
 ['AX-HDFCBK','INR 1000 debited A/c XX5000'],
 ['AX-AXISBK','INR 1500 spent at Shop Axis Amex card XX7000']
].map(([sender,s],i)=>[String(i),i,s,sender])
ingest(personal,alerts)
assert.equal(total(personal.items,'Income'),9000000)
assert.equal(total(personal.items,'Expense'),635000)
assert.equal(personal.items[1].fund,'Household')
assert.equal(personal.items[4].to,'Flipkart SBI')
assert.equal(personal.items[6].wallet,'Flipkart SBI')
assert.equal(personal.items[7].fund,'Vacation')
assert.equal(personal.items[8].wallet,'Axis Privilege Amex')
ingest(personal,[['other',1,alerts[1][2],alerts[1][3]]])
assert.equal(personal.items[1].fund,'')
console.log('Personal account tests passed')
const {setupPlan,setupSolar}=require('./fixtures')
const {cardBalance}=require('./app/src/main/assets/ledger')
const plan={items:[],rules:[]},now=new Date(2026,11,15)
setupPlan(plan,now)
setupPlan(plan,now)
schedule(plan,now)
assert.equal(total(plan.items,'Pending'),5500000)
assert.equal(total(plan.items,'Expense'),0)
assert.deepEqual(plan.rules.map(r=>r.to),['SBI','HDFC','Kotak'])
const card='Flipkart SBI'
const payment={time:5,type:'Transfer',wallet:'Axis',to:card,value:250000,paymentConfirmed:true}
const items=[payment,{...payment,paymentConfirmed:false},{...payment,to:'Axis Privilege Amex'},
  {time:1,type:'Expense',wallet:card,value:10000},{time:4,type:'Expense',wallet:card,value:40000}]
const statement={after:3,value:300000}
const bal=cardBalance(items,card,statement,6)
assert.equal(bal.due,50000)
assert.equal(bal.outstanding,90000)
assert.equal(bal.payments.length,2)
payment.value=300000
assert.equal(cardBalance(items,card,statement,6).due,0)
assert.equal(cardBalance(items,card,statement,6).outstanding,40000)
console.log('Plan and card tests passed')
const {cycle}=require('./app/src/main/assets/ledger')
const solar={items:[],rules:[]}
setupSolar(solar)
setupSolar(solar)
schedule(solar,new Date(2027,0,1))
assert.equal(solar.items.length,2)
assert.equal(total(solar.items,'Expense'),206500)
assert.equal(total(solar.items,'Pending'),206500)
assert.equal(solar.items[1].name,'Solar instalment #4')
for(const [name,issue,due] of [['Flipkart SBI',24,14],['Axis Privilege Amex',20,10]]){
  assert.deepEqual(cycle(name,new Date(2026,11,issue)),{statement:new Date(2026,11,issue),due:new Date(2027,0,due)})
  assert.deepEqual(cycle(name,new Date(2026,11,issue-1)).due,new Date(2026,11,due))
}
console.log('Solar and card cycle tests passed')
const {foreclosureReview}=require('./app/src/main/assets/ledger')
delete solar.rules[0].dueDay
setupSolar(solar)
schedule(solar,new Date(2028,8,1))
const last=solar.items.at(-1)
assert.equal(last.name,'Solar instalment #24')
assert.equal(last.dueTime,new Date(2028,8,5).getTime())
assert.equal(foreclosureReview(solar,new Date(2028,8,1)),false)
last.type='Expense'
assert.equal(foreclosureReview(solar,new Date(2028,8,1)),true)
schedule(solar,new Date(2028,9,1))
assert.equal(solar.items.at(-1).name,'Solar instalment #25')
solar.rules=[]
setupSolar(solar)
assert.equal(foreclosureReview(solar,new Date(2028,9,1)),false)
console.log('Solar due date and foreclosure tests passed')
const {solarMatches,linkSolar}=require('./app/src/main/assets/ledger')
const dad={rules:[],items:[]}
setupSolar(dad)
const jan=new Date(2027,0,1)
schedule(dad,jan)
const emi=dad.items[1]
ingest(dad,[['sms',jan.getTime(),'INR 2,065 debited from Axis A/c XX2345 to Dad via UPI','AX-AXISBK']])
assert.equal(solarMatches(dad,dad.items[0]).length,0)
const matches=solarMatches(dad,emi)
assert.equal(matches.length,1)
assert.equal(matches[0].name,'Dad')
linkSolar(dad,emi,matches[0])
assert.equal(total(dad.items,'Expense'),413000)
assert.equal(total(dad.items,'Pending'),0)
assert.equal(solarMatches(dad,emi).length,0)
console.log('Solar SMS linking passed')
const {autoSolar,undoSolar}=require('./app/src/main/assets/ledger')
const family={rules:[],items:[]}
setupSolar(family)
const alertRow=(id,m,d,to='1234@upi')=>[id,new Date(2027,m,d).getTime(),'Rs 2065 sent to '+to,'AX-AXISBK']
schedule(family,new Date(2027,4,6))
ingest(family,[alertRow('a',0,1),alertRow('b',1,1),alertRow('c',2,6),alertRow('d',3,1,'other@upi'),alertRow('e',4,1),alertRow('f',4,2)])
const entry=id=>family.items.find(x=>x.id===id)
autoSolar(family)
assert.equal(entry('b').autoSolar,undefined)
linkSolar(family,family.items[1],entry('a'),true)
autoSolar(family)
assert.equal(entry('b').autoSolar,true)
for(const id of 'cdef')assert.equal(entry(id).autoSolar,undefined)
undoSolar(family,entry('b'))
autoSolar(family)
assert.equal(family.items[2].type,'Pending')
console.log('Recipient matching and undo passed')
const {validateBackup,renameAccounts}=require('./app/src/main/assets/profile')
const {configure,cardsForProfile}=require('./app/src/main/assets/ledger')
const sample={profile:{name:'Test',primary:'Local',accounts:[{name:'Local',fund:'Groceries'},{name:'Rewards',bank:'Local',issue:31,due:12,fund:'Shopping'}]},cards:{},items:[],rules:[]}
configure(validateBackup(sample).profile)
assert.deepEqual(cardsForProfile(),['Rewards'])
assert.equal(cycle('Rewards',new Date(2027,1,28)).statement.getDate(),28)
ingest(sample,[['1',1,'INR 15 spent at shop','Local']])
assert.equal(sample.items[0].fund,'Groceries')
sample.restoredThrough=10
ingest(sample,[['7',1,'INR 15 spent at shop','Local'],['1',20,'INR 25 spent at shop','Local']])
assert.equal(sample.items.length,2)
renameAccounts(sample,new Map([['Local','New']]))
assert.equal(sample.items[0].wallet,'New')
assert.throws(()=>validateBackup({}))
assert.throws(()=>validateBackup({...sample,items:[{}]}))
assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(sample))).profile,sample.profile)
console.log('Custom profile and restore tests passed')
