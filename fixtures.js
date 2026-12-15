// Synthetic accounts and payments. Never load a live profile in parser tests.
const {month}=require('./app/src/main/assets/ledger')
const profile={name:'Sample',primary:'Birch',pos:'Cedar',accounts:[
  {name:'Birch',fund:'Everyday'},
  {name:'Cedar',fund:'Hobbies'},
  {name:'Elm',fund:'Books'},
  {name:'Maple',fund:'Music'},
  {name:'Cloud Card',fund:'Dining',bank:'Elm',issue:8,due:3},
  {name:'Star Card',fund:'Games',bank:'Birch',issue:18,due:7}
]}
function setupPlan(db,now){
  if(db.planVersion)return
  for(const [to,amount] of [['Elm',375],['Maple',620],['Cedar',180]]){
    db.rules.push({id:to,name:'Sample allocation',wallet:profile.primary,to,value:amount*100,start:month(now),day:1})
  }
  db.planVersion=1
}
function setupLoan(db){
  const rule=db.rules.find(r=>r.id==='sample')
  if(db.loanSetup){if(rule)rule.dueDay=9;return}
  db.loanSetup=true
  const time=new Date(2030,11,2)
  const start=month(time)
  db.rules.push({id:'sample',name:'Demo instalment',start,day:2,dueDay:9,value:72500,firstNumber:1,term:9})
  db.items.push({id:'sample-'+start,name:'Demo instalment #1',value:72500,time:time.getTime(),type:'Expense',category:'Bills'})
}
module.exports={setupLoan,setupPlan,profile}
