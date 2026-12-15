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
db.rules.push({id:'rent',day:31,start:month(new Date(2030,0,1)),value:200})
schedule(db,new Date(2030,1,27))
assert.equal(total(db.items,'Pending'),200)
schedule(db,new Date(2030,1,28))
schedule(db,new Date(2030,1,28))
assert.equal(total(db.items,'Pending'),400)
assert.equal(total(db.items,'Expense'),125050)
console.log('Passed')
const {setupPlan,setupLoan,profile}=require('./fixtures')
const {configure,cardsForProfile}=require('./app/src/main/assets/ledger')
configure(profile)
const sampleLedger={items:[],rules:[]}
const alerts=[
 ['AX-BIRCH','INR 90000 credited salary A/c XX1000'],
 ['AX-CEDAR','INR 850 spent at Market POS debit card XX2000'],
 ['AX-ELM','Rs.850 debited A/c XX3000 UTR 123456789012'],
 ['AX-CEDAR','Rs.850 credited A/c XX4000 UTR 123456789012'],
 ['AX-BIRCH','Rs 3000 debited towards Elm credit card bill payment'],
 ['AX-ELM','Payment received Rs 3000 for Elm credit card'],
 ['AX-ELM','Rs 3000 spent at Amazon Elm credit card XX8888'],
 ['AX-MAPLE','INR 1000 debited A/c XX5000'],
 ['AX-BIRCH','INR 1500 spent at Shop Birch credit card XX7000']
].map(([sender,s],i)=>[String(i),i,s,sender])
ingest(sampleLedger,alerts)
assert.equal(total(sampleLedger.items,'Income'),9000000)
assert.equal(total(sampleLedger.items,'Expense'),635000)
assert.equal(sampleLedger.items[1].fund,'Books')
assert.equal(sampleLedger.items[4].to,'Cloud Card')
assert.equal(sampleLedger.items[6].wallet,'Cloud Card')
assert.equal(sampleLedger.items[7].fund,'Music')
assert.equal(sampleLedger.items[8].wallet,'Star Card')
ingest(sampleLedger,[['other',1,alerts[1][2],alerts[1][3]]])
assert.equal(sampleLedger.items[1].fund,'')
console.log('Sample account tests passed')
const {cardBalance}=require('./app/src/main/assets/ledger')
const plan={items:[],rules:[]},now=new Date(2030,11,15)
setupPlan(plan,now)
setupPlan(plan,now)
schedule(plan,now)
assert.equal(total(plan.items,'Pending'),117500)
assert.equal(total(plan.items,'Expense'),0)
assert.deepEqual(plan.rules.map(r=>r.to),['Elm','Maple','Cedar'])
const card='Cloud Card'
const payment={time:5,type:'Transfer',wallet:'Birch',to:card,value:250000,paymentConfirmed:true}
const items=[payment,{...payment,paymentConfirmed:false},{...payment,to:'Star Card'},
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
const loan={items:[],rules:[]}
setupLoan(loan)
setupLoan(loan)
schedule(loan,new Date(2031,0,2))
assert.equal(loan.items.length,2)
assert.equal(total(loan.items,'Expense'),72500)
assert.equal(total(loan.items,'Pending'),72500)
assert.equal(loan.items[1].name,'Demo instalment #2')
for(const [name,issue,due] of [['Cloud Card',8,3],['Star Card',18,7]]){
  assert.deepEqual(cycle(name,new Date(2030,11,issue)),{statement:new Date(2030,11,issue),due:new Date(2031,0,due)})
  assert.deepEqual(cycle(name,new Date(2030,11,issue-1)).due,new Date(2030,11,due))
}
console.log('Loan and card cycle tests passed')
const {foreclosureReview}=require('./app/src/main/assets/ledger')
delete loan.rules[0].dueDay
setupLoan(loan)
schedule(loan,new Date(2031,7,2))
const last=loan.items.at(-1)
assert.equal(last.name,'Demo instalment #9')
assert.equal(last.dueTime,new Date(2031,7,9).getTime())
assert.equal(foreclosureReview(loan,new Date(2031,7,2)),false)
last.type='Expense'
assert.equal(foreclosureReview(loan,new Date(2031,7,2)),true)
schedule(loan,new Date(2031,8,2))
assert.equal(loan.items.at(-1).name,'Demo instalment #10')
loan.rules=[]
setupLoan(loan)
assert.equal(foreclosureReview(loan,new Date(2031,8,2)),false)
console.log('Loan due date and foreclosure tests passed')
const {instalmentMatches,linkInstalment}=require('./app/src/main/assets/ledger')
const linked={rules:[],items:[]}
setupLoan(linked)
configure(profile,linked.rules)
const jan=new Date(2031,0,2)
schedule(linked,jan)
const emi=linked.items[1]
ingest(linked,[['sms',jan.getTime(),'INR 725 debited from Birch A/c XX2345 to Vendor via UPI','AX-BIRCH']])
assert.equal(instalmentMatches(linked,linked.items[0]).length,0)
const matches=instalmentMatches(linked,emi)
assert.equal(matches.length,1)
assert.equal(matches[0].name,'Vendor')
linkInstalment(linked,emi,matches[0])
assert.equal(total(linked.items,'Expense'),145000)
assert.equal(total(linked.items,'Pending'),0)
assert.equal(instalmentMatches(linked,emi).length,0)
console.log('Loan SMS linking passed')
const {matchInstalments,undoInstalment}=require('./app/src/main/assets/ledger')
const paymentsDb={rules:[],items:[]}
setupLoan(paymentsDb)
const alertRow=(id,m,d,to='vendor@example')=>[id,new Date(2031,m,d).getTime(),'Rs 725 sent to '+to,'AX-BIRCH']
schedule(paymentsDb,new Date(2031,4,6))
ingest(paymentsDb,[alertRow('a',0,1),alertRow('b',1,1),alertRow('c',2,10),alertRow('d',3,1,'other@example'),alertRow('e',4,1),alertRow('f',4,2)])
const entry=id=>paymentsDb.items.find(x=>x.id===id)
matchInstalments(paymentsDb)
assert.equal(entry('b').autoLoan,undefined)
linkInstalment(paymentsDb,paymentsDb.items[1],entry('a'),true)
matchInstalments(paymentsDb)
assert.equal(entry('b').autoLoan,true)
for(const id of 'cdef')assert.equal(entry(id).autoLoan,undefined)
undoInstalment(paymentsDb,entry('b'))
matchInstalments(paymentsDb)
assert.equal(paymentsDb.items[2].type,'Pending')
console.log('Recipient matching and undo passed')
const {validateBackup,renameAccounts}=require('./app/src/main/assets/profile')
const sample={profile:{name:'Test',primary:'Local',accounts:[{name:'Local',fund:'Groceries'},{name:'Rewards',bank:'Local',issue:31,due:12,fund:'Shopping'}]},cards:{},items:[],rules:[]}
configure(validateBackup(sample).profile)
assert.deepEqual(cardsForProfile(),['Rewards'])
assert.equal(cycle('Rewards',new Date(2031,1,28)).statement.getDate(),28)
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
