const {month}=require('./app/src/main/assets/ledger')
function setupPlan(db,now){
  db.cards ||= {}
  if(db.planVersion)return
  const defaults=[
    ['household','Household funding','SBI',15000],
    ['vacation','Travel fund','HDFC',20000],
    ['invest','Investments','Kotak',20000]
  ]
  for(const [id,name,to,amount] of defaults){
    if(id==='household'&&db.householdSetup)continue
    if(!db.rules.some(r=>r.wallet==='Axis'&&r.to===to&&r.value===amount*100))
      db.rules.push({id,name,wallet:'Axis',to,value:amount*100,start:month(now),day:1})
  }
  db.planVersion=1
}
function setupSolar(db){
  if(db.solarSetup){
    const rule=db.rules.find(r=>r.id==='solar')
    if(rule)rule.dueDay=5
    return
  }
  const start=month(new Date(2026,11,1))
  db.rules.push({id:'solar',name:'Solar instalment',start,day:1,dueDay:5,value:206500,firstNumber:3})
  db.items.push({id:'solar-'+start,name:'Solar instalment #3',value:206500,
    time:new Date(2026,11,1).getTime(),monthOnly:false,type:'Expense',category:'Bills'})
  db.solarSetup=true
}
module.exports={setupSolar,setupPlan}
