const {ingest,configure,total}=require('./app/src/main/assets/ledger')
const assert=require('node:assert/strict')
const profile={primary:'Axis',pos:'Kotak',accounts:['Axis','HDFC','SBI','Kotak'].map(name=>({name,fund:'General'}))}
configure(profile)
const ledger=()=>({profile,items:[],rules:[{wallet:'Axis',to:'SBI',value:1500000}]})
const debit=['1',1000,'INR 15000 debited from Axis account via UPI/P2A/123456789012. Not you? Report fraud','AX-AXISBK-S']
const credit=['2',500000,'Rs. 15,000 credited. UPI Ref No. 123456789012','VM-SBIINB-T']
const db=ledger()
ingest(db,[credit,debit])
assert.equal(db.items.length,2)
assert.equal(db.items.find(x=>!x.incoming).to,'SBI')
assert.equal(total(db.items,'Income')+total(db.items,'Expense'),0)
const rows=[['3',100,'INR 20000 sent via IMPS to account','AD-AXISBK'],['4',60000,'₹20,000 received','VK-HDFCBK-S']]
const fast=ledger()
ingest(fast,rows)
assert.equal(fast.items[0].matchReason,'Amount and time')
ingest(fast,rows)
assert.equal(fast.items.length,2)
for(const extra of [
  [...rows,['5',40000,'INR 20000 received','VM-KOTAKB']],
  [rows[0],['5',40000,'INR 20000 credited salary','VM-KOTAKB']],
  [debit,['2',2000,'INR 15000 credited UTR 123456789000','VK-HDFCBK']],
  [rows[0],['5',500000,'INR 20000 credited','VM-KOTAKB']]]){
  const ambiguous=ledger()
  ingest(ambiguous,extra)
  assert.ok(!ambiguous.items.some(x=>x.peer))
}
const spam=ledger()
const bad=[
 ['1',5,'INR 45000 credited to your Axis Bank account','+919999999999'],
 ['2',6,'INR 5000 credited','VM-AXISBK-P'],
 ['3',7,'Suspicious transaction INR 5000 debited','VM-AXISBK'],
 ['4',8,'INR 5000 will be credited','VM-AXISBK'],
 ['5',9,'Claim INR 5000 credited','VM-AXISBK'],
 ['6',10,'INR 1000 sent','VM-RANDOM']]
ingest(spam,bad)
assert.equal(spam.items.length,0)
const legacy=ledger()
legacy.items=[{id:'1',time:5,type:'Income',value:4500000},{id:'2',time:6,type:'Income',edited:true},{id:'3',time:7,type:'Expense'},{id:'bill',link:'3',type:'Ignored'}]
assert.equal(ingest(legacy,bad),1)
assert.equal(legacy.items[0].type,'Ignored')
assert.equal(legacy.items[1].type,'Income')
assert.equal(legacy.items[2].type,'Expense')
const prior=ledger()
prior.items=rows.map(([id,time],i)=>({id,time,type:i?'Income':'Expense',value:2000000}))
ingest(prior,rows)
assert.equal(prior.items[0].to,'HDFC')
console.log('Sender filtering, transfer pairing, ambiguity and migration passed')
const dual=ledger()
ingest(dual,[['7',123,'A/c XX4567 debited by Rs 500 and beneficiary credited. UPI Ref 999999999999','AX-SBIUPI-S']])
assert.equal(total(dual.items,'Expense'),50000)
console.log('Dual-sided SMS passed')
