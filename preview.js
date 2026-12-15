// Standalone design review using the same HTML, CSS and scripts as the APK.
// Each frame gets its own temporary, fictional ledger.
const fs=require('node:fs')
const read=name=>fs.readFileSync('app/src/main/assets/'+name,'utf8')
const ledger={
  profile:{name:'Mira',primary:'ICICI Bank',pos:'',sms:false,accounts:[
    {name:'ICICI Bank',fund:'Everyday'},{name:'Punjab National Bank',fund:'Travel'},
    {name:'HDFC Bank',fund:'Home'},{name:'Rewards',issue:12,due:3,bank:'ICICI Bank',fund:'Shopping'}
  ]},items:[],rules:[],cards:{}
}
for(const [name,value,type,category,index] of [
  ['Corner Café',320,'Expense','Food',0],['Metro pass',1240,'Expense','Commute',1],
  ['Payroll',48000,'Income','Salary',0],['Lakeview Market',2400,'Expense','Groceries',2],
  ['Bookshop',760,'Expense','Books',3],['Studio rent',4200,'Expense','Rent',2],
  ['Lunch',530,'Expense','Food',0]
]){
  const a=ledger.profile.accounts[index]
  ledger.items.push({id:'preview'+index+name,name,value:value*100,type,category,wallet:a.name,fund:a.fund})
}
function frame(index){
  const start=`const example=${JSON.stringify(ledger)};
  example.profile.accounts.push({name:'Travel Plus',issue:18,due:5,bank:'HDFC Bank',fund:'Travel'})
  const now=new Date(),sampleDate=now.toISOString().slice(0,10)
  for(const [name,value] of [['Rewards',365000],['Travel Plus',172500]]){
    example.cards[name]={date:sampleDate,due:new Date(now.getTime()+12*86400000).toISOString().slice(0,10),value,after:now.getTime()+1}
  }
  example.items.forEach((item,i)=>{const d=new Date();d.setDate(Math.max(1,d.getDate()-i));item.time=d.getTime()})
  const localStorage={pocket:JSON.stringify(example),mode:'${[2,4,5].includes(index)?'dark':'light'}'};`
  const end=['',"$('settings').click()","navigate('cards')","edit()","edit(db.items[0])","navigate('activity')","$('period').click()"][index]
  return read('index.html').replace('<link rel=stylesheet href="ui.css">',()=>'<style>'+read('ui.css')+'</style>')
    .replace('<link rel=stylesheet href="surfaces.css">',()=>'<style>'+read('surfaces.css')+'</style>')
    .replace(/<script src=([\w.]+)><\/script>/g,(_,file)=>'<script>'+(file==='ledger.js'?start:'')+read(file)+'</script>')
    .concat('<script>'+end+';document.addEventListener("keydown",e=>{if(e.key==="Escape"){e.preventDefault();pocketBack()}})</script>')
}
const result=`<!DOCTYPE html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Pocket · Interactive preview</title>
<style>
*{box-sizing:border-box}body{margin:auto;padding:36px 18px 56px;background:linear-gradient(125deg,#e0f1ea,#f2f3f9 60%,#efe7ff);font:16px/1.5 system-ui;color:#173d34;max-width:1350px}
h1{margin:0;font-size:32px;letter-spacing:-1.4px}p{margin:6px 0 24px}main{display:flex;flex-wrap:wrap;gap:24px;justify-content:center}section{flex:1 1 340px;min-width:0;max-width:410px}
iframe{width:100%;height:824px;border:6px solid #192b2a;border-radius:40px;background:#f8faf9;box-shadow:0 18px 34px #172b2a20}h2{font-size:15px;margin:0 0 10px;letter-spacing:.2px}
</style><h1>Pocket · Interactive preview</h1><p>Open the profile initial → Liquid Glass to compare glass and solid surfaces. Each screen uses independent sample data. Refresh to reset.</p><main>${['01  /  Home','02  /  Settings','03  /  Cards','04  /  Add transaction','05  /  Edit transaction','06  /  Activity','07  /  Calendar'].map((title,i)=>'<section><h2>'+title+'</h2><iframe title="'+title+'" sandbox="allow-scripts allow-modals" srcdoc="'+frame(i).replaceAll('&','&amp;').replaceAll('"','&quot;')+'"></iframe></section>').join('')}</main></html>`
fs.mkdirSync('app/build/preview',{recursive:true})
fs.writeFileSync('app/build/preview/Pocket.html',result)
