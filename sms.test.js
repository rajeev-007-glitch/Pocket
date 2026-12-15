const {ingest,configure,total}=require('./app/src/main/assets/ledger')
const assert=require('node:assert/strict')
const {profile}=require('./fixtures')
configure(profile)
const ledger=()=>({profile,items:[],rules:[{wallet:'Birch',to:'Elm',value:375000}]})
const debit=['1',1000,'INR 3750 debited from Birch account via UPI/P2A/123456789012. Not you? Report fraud','AX-BIRCH-S']
const credit=['2',500000,'Rs. 3,750 credited. UPI Ref No. 123456789012','VM-ELM-T']
const db=ledger()
ingest(db,[credit,debit])
assert.equal(db.items.length,2)
assert.equal(db.items.find(x=>!x.incoming).to,'Elm')
assert.equal(total(db.items,'Income')+total(db.items,'Expense'),0)
const rows=[['3',100,'INR 8400 sent via IMPS to account','AD-BIRCH'],['4',60000,'₹8,400 received','VK-MAPLE-S']]
const fast=ledger()
ingest(fast,rows)
assert.equal(fast.items[0].matchReason,'Amount and time')
ingest(fast,rows)
assert.equal(fast.items.length,2)
for(const extra of [
  [...rows,['5',40000,'INR 8400 received','VM-CEDAR']],
  [rows[0],['5',40000,'INR 8400 credited salary','VM-CEDAR']],
  [debit,['2',2000,'INR 3750 credited UTR 123456789000','VK-MAPLE']],
  [rows[0],['5',500000,'INR 8400 credited','VM-CEDAR']]]){
  const ambiguous=ledger()
  ingest(ambiguous,extra)
  assert.ok(!ambiguous.items.some(x=>x.peer))
}
const spam=ledger()
const bad=[
 ['1',5,'INR 45000 credited to your Birch Bank account','+0000000000'],
 ['2',6,'INR 5000 credited','VM-BIRCH-P'],
 ['3',7,'Suspicious transaction INR 5000 debited','VM-BIRCH'],
 ['4',8,'INR 5000 will be credited','VM-BIRCH'],
 ['5',9,'Claim INR 5000 credited','VM-BIRCH'],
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
prior.items=rows.map(([id,time],i)=>({id,time,type:i?'Income':'Expense',value:840000}))
ingest(prior,rows)
assert.equal(prior.items[0].to,'Maple')
console.log('Sender filtering, transfer pairing, ambiguity and migration passed')
const dual=ledger()
ingest(dual,[['7',123,'A/c XX4567 debited by Rs 500 and beneficiary credited. UPI Ref 999999999999','AX-ELM-S']])
assert.equal(total(dual.items,'Expense'),50000)
console.log('Dual-sided SMS passed')
const diagnostic=ledger(),stats={}
const scanRows=[debit,credit,['25',9,'INR 450 paid','ZZ-NOTBANK'],['26',10,'INR 500 pending','AX-BIRCH']]
ingest(diagnostic,scanRows,stats)
assert.deepEqual(stats,{added:2,skipped:0,unknown:1,unparsed:1})
ingest(diagnostic,scanRows,stats)
assert.deepEqual(stats,{added:0,skipped:2,unknown:1,unparsed:1})
console.log('Scan counts passed')

// Fictional messages covering PNB sender headers and profile spellings.
for(const name of ['PNB','Punjab National Bank','PNB ( Punjab National Bank )','punjab national bank (PNB)']){
  const p={primary:name,accounts:[{name,fund:'Daily'},{name:'Elm',fund:'Books'}]}
  configure(p)
  const book={profile:p,items:[],rules:[]}
  const messages=[
    ['101',1000,'A/c XX1234 debited INR 135.75 thru UPI:123456789010. Fwd this SMS to block UPI.','VM-PNBSMS'],
    ['102',2000,'Ac XXXXXXX5678 Credited with Rs. 1,200.00 thru NEFT from Example. Aval Bal 3456.78 CR-PNB','AD-PNBSMS-T'],
    ['103',3000,'INR 400 debited A/c XX1234 UPI Ref 123456789011','AX-PNBSMS-S'],
    ['104',4000,'INR 400 credited A/c XX7777 UPI Ref 123456789011','AX-ELM'],
    ['105',5000,'INR 700 credited','VM-PNBSMS-P'],
    ['106',6000,'INR 800 credited PNB','VM-PNBXYZ'],
    ['107',7000,'Rs 950 will be credited','VM-PNBSMS']
  ]
  ingest(book,messages)
  ingest(book,messages)
  assert.equal(book.items.length,4)
  assert.equal(book.items[0].wallet,name)
  assert.equal(book.items[1].account,'5678')
  assert.equal(total(book.items,'Expense'),13575)
  assert.equal(total(book.items,'Income'),120000)
  assert.equal(book.items[2].to,'Elm')
}
configure(profile)
const unrelated=ledger()
ingest(unrelated,[['abc',1,'Rs 700 credited','VM-PNBSMS']])
assert.equal(unrelated.items.length,0)
console.log('PNB sender aliases, amounts, transfers and rescan passed')

const {bankCatalog,bankHeader}=require('./app/src/main/assets/ledger')
assert.equal(bankCatalog.length,30)
let headersChecked=0
for(const [name,aliases,headers] of bankCatalog){
  const bankProfile={primary:name,accounts:[{name,fund:'Example'}]}
  configure(bankProfile)
  for(const code of headers.split(' ')){
    for(const alias of [name,...aliases.split('|')]){
      const p={accounts:[{name:alias}]}
      assert.equal(bankHeader('VM-'+code+'-S',p),alias)
      assert.equal(bankHeader('AD-'+code+'-P',p),undefined)
    }
    const book={profile:bankProfile,items:[],rules:[]}
    const batch=[
      ['d',100,'A/c XX1234 debited Rs. 225.50 at Cafe. Avl Bal Rs 888','AD-'+code+'-T'],
      ['c',200,'INR 900 credited to A/c XX1234 via NEFT','VM-'+code+'-S'],
      ['p',300,'Rs 900 credited to account','VK-'+code+'-P'],
      ['o',400,'OTP for INR 200 paid','VK-'+code],
      ['r',500,'Rs 400 credited reward. Click to claim','VK-'+code],
      ['b',600,'A/c XX1234 Avl Bal Rs 750 CR','VK-'+code],
      ['1',700,'A/c XX1234 Dr. by INR 10','AD-'+code],
      ['2',800,'Account XX1234 Rs. 20 Cr.','AD-'+code]
    ]
    ingest(book,batch);ingest(book,batch)
    assert.equal(book.items.length,4,code)
    assert.equal(total(book.items,'Expense'),23550)
    assert.equal(total(book.items,'Income'),92000)
    assert.ok(book.items.every(x=>x.wallet===name))
    headersChecked++
  }
}
const both={accounts:[{name:'IndusInd'},{name:'Indian Bank'},{name:'BOI'},{name:'SBI'}]}
assert.equal(bankHeader('AX-INDBNK-S',both),'Indian Bank')
assert.equal(bankHeader('VM-INDUSB',both),'IndusInd')
assert.equal(bankHeader('AD-BOISML',both),'BOI')
assert.equal(bankHeader('AX-SBIINB',both),'SBI')
assert.equal(bankHeader('AX-UNKNOWN',both),undefined)
console.log(bankCatalog.length+' bank profiles and '+headersChecked+' sender codes passed')

{
  const {deleteTransaction,undoDelete,schedule,month}=require('./app/src/main/assets/ledger')
  configure(profile)
  const book=ledger()
  ingest(book,[debit,credit])
  const pair=deleteTransaction(book,'1')
  assert.equal(book.items.length,0)
  const fresh=JSON.parse(JSON.stringify(book))
  ingest(fresh,[credit,debit])
  assert.equal(fresh.items.length,0)
  undoDelete(book,pair)
  assert.equal(book.items.length,2)
  const now=new Date(2026,4,10)
  book.rules=[{id:'rent',start:month(now),day:1,value:20000,name:'Rent'}]
  schedule(book,now)
  const bill=book.items.at(-1)
  Object.assign(bill,{type:'Ignored',link:'manual5'})
  book.items.push({id:'manual5',type:'Expense'})
  const payment=deleteTransaction(book,'manual5')
  assert.equal(bill.type,'Pending')
  undoDelete(book,payment)
  assert.equal(bill.link,'manual5')
  deleteTransaction(book,'manual5')
  deleteTransaction(book,bill.id)
  schedule(book,new Date(2026,5,10))
  assert.equal(book.items.filter(x=>x.type==='Pending').length,1)
  assert.ok(!book.items.includes(bill))
  console.log('Transfer deletion, rescan, linked payment undo and future bills passed')
}
