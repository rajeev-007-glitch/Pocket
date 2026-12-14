function parseAlert([id,time,body,sender]){
  body=transactionText(body)
  if(!body)return
  const event=body.split(/(?:avl|available|bal(?:ance)?\b)/i)[0]
  let debit=/\b(debited|spent|paid|sent|withdrawn|transferred to)\b/i.test(event)
  let credit=/\b(credited|received|refunded)\b/i.test(event)
  // Some banks describe both sides of the same UPI payment.
  if(debit&&credit&&/\b(?:upi|imps|neft|beneficiary|vpa)\b/i.test(event)){
    if(/\b(?:debited|sent|paid)\b.*\bcredited\b/is.test(event))credit=false
    else if(/\b(?:credited|received)\b.*\bdebited\b/is.test(event))debit=false
  }
  const amount=event.match(/(?:₹|INR|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)/i)
  if(!amount || debit===credit)return
  const value=Math.round(Number(amount[1].replaceAll(',',''))*100)
  if(!Number.isSafeInteger(value)||value<=0)return
  const account=event.match(/(?:a\/c|acct|account|card)\s*(?:no\.?)?\s*[:*-]?\s*[x*]*(\d{4,})/i)?.[1]?.slice(-4)
  const ref=reference(body)
  const channel=/\b(?:upi|imps|neft|rtgs|utr|rrn|fund transfer|transferred)\b/i.test(body)
  const nonTransfer=/\b(?:salary|cashback|refund(?:ed)?|interest|atm|pos|spent|withdrawn|purchase|dividend|pension|charges)\b/i.test(event)
  const name=event.match(/\b(?:to|paid to)\s+([a-z][\w@.-]*)/i)?.[1]||event.match(/\b(?:at|to|from)\s+([a-z][\w@.-]*(?: [a-z]+){0,2})/i)?.[1]||sender||'Bank alert'
  const category=/swiggy|zomato/i.test(event)?'Food':/uber|ola\b/i.test(event)?'Travel':/salary/i.test(event)?'Salary':''
  const info=identify(body,sender,debit)
  const label=info.settled?'Card payment':credit&&/cashback/i.test(body)?'Cashback':category
  const payee=debit&&value===solarAmount ? event.match(/\bto\s+(?:vpa\s+)?([a-z0-9][a-z0-9._-]*@[a-z][a-z0-9]*)(?=\s|$|[,.](?:\s|$))/i)?.[1]?.toLowerCase():undefined
  return {id,time,value,channel,nonTransfer,name:payee||name,payee,account,ref,category:label,sender,...info,type:info.settled?'Transfer':debit?'Expense':'Income'}
}
// Sender headers are parsing hints, not proof of authenticity.
function bankHeader(sender,profile){
  const raw=String(sender||'').trim().toUpperCase()
  if(/-P$/.test(raw))return
  const code=raw.replace(/^[A-Z]{2}-/,'').replace(/-[STG]$/,'')
  const known={AXISBK:'Axis',AXISIN:'Axis',AXISMR:'Axis',AXISBN:'Axis',AXISCC:'Axis',
    HDFCBK:'HDFC',HDFCBN:'HDFC',HDFCCC:'HDFC',KOTAKB:'Kotak',KOTAKM:'Kotak',KOTAK:'Kotak',
    SBIINB:'SBI',SBIUPI:'SBI',SBIATM:'SBI',SBIPSG:'SBI',SBICRD:'SBI',SBICCP:'SBI',SBIUPA:'SBI',SBIBNK:'SBI'}
  const bank=Object.prototype.hasOwnProperty.call(known,code)?known[code]:code
  if(!/^[A-Z]{3,12}$/.test(code))return
  const configured=profile.accounts.flatMap(a=>[a.name,a.bank]).filter(Boolean)
  return configured.find(n=>n.toUpperCase().replace(/\s+BANK$/,'')===bank.toUpperCase())
}
function transactionText(body){
  // Keep completed transactions that end with a bank's reporting instructions.
  const event=body.split(/\b(?:not (?:you|u|done by you)|if (?:this |you )?(?:was not|did not|haven't|not|unauthori[sz]ed)|to (?:report|block)|report (?:fraud|unauthori[sz]ed))\b/i)[0]
  if(/\b(?:fraud(?:ulent)?|scam|suspicious|unauthori[sz]ed|blocked|loan offer|prequalified|lucky draw|redeem|expired|suspended|alert for|kyc|verify|verification|reward points?|pre[- ]?approved|congratulations|win(?:ner)?|won|lottery|prize|eligible|claim|click|apply now|cash prize|attempt(?:ed)?|unsuccessful|cancelled|canceled|declined|failed|reversal|reversed|not (?:been )?(?:debited|credited|paid|sent)|will (?:be|get)|to be (?:credited|debited)|may be|could be|would be|due|request(?:ed)?|scheduled|pending|offer|reminder|otp)\b/i.test(event))return ''
  return event
}
function reference(text){
  const path=text.match(/\b(?:UPI|IMPS)\/(?:P2A|P2P|P2M|CR|DR)\/(\d{10,18})\b/i)
  if(path)return path[1]
  return text.match(/\b(?:UTR|RRN|REF(?:ERENCE)?|TXN|TRANSACTION|UPI|IMPS|NEFT)(?:[\s.:#/-]*(?:REF(?:ERENCE)?|TXN|NO|ID|NUMBER)){0,3}[\s.:#/-]+((?=[A-Z0-9]*\d)[A-Z0-9]{9,24})\b/i)?.[1]?.toUpperCase()
}
function pairTransfers(db,protectedIds){
  const possible=db.items.filter(x=>x.sms&&!x.edited&&!protectedIds.has(x.id)&&
    ['Income','Expense'].includes(x.type)&&!x.pos&&!x.nonTransfer&&!cardsForProfile().includes(x.wallet))
  const groups=new Map()
  for(const x of possible){
    if(!groups.has(x.value))groups.set(x.value,[])
    groups.get(x.value).push(x)
  }
  for(const group of groups.values()){
    for(const exact of [true,false]){
      const pairs=new Map()
      for(const x of group){
        if(x.peer)continue
        pairs.set(x,group.filter(y=>{
          if(y.peer||x.type===y.type||x.wallet&&x.wallet===y.wallet)return false
          const delta=Math.abs(x.time-y.time)
          const banks=x.wallet&&y.wallet&&wallets.includes(x.wallet)&&wallets.includes(y.wallet)
          if(exact)return x.ref&&x.ref===y.ref&&delta<=86400000&&
            (banks||x.account&&y.account&&x.account!==y.account)
          return banks&&delta<=120000&&!(x.ref&&y.ref)&&
            (x.channel||y.channel||db.rules.some(r=>r.to&&r.value===x.value&&
              r.wallet===(x.type==='Expense'?x:y).wallet&&r.to===(x.type==='Income'?x:y).wallet))
        }))
      }
      for(const [from,choices] of pairs){
        if(from.type!=='Expense'||choices.length!==1)continue
        const dest=choices[0]
        if(pairs.get(dest)?.length!==1)continue
        joinTransfer(from,dest,exact?'Same reference':'Amount and time')
      }
    }
  }
}
function ingest(db,rows){
  const protectedIds=new Set(db.items.map(x=>x.link).filter(Boolean))
  const byId=new Map(db.items.map(x=>[x.id,x]))
  let filtered=0
  for(const row of rows){
    if(db.restoredThrough && row[1]<=db.restoredThrough)continue
    const id=db.restoredThrough?'sms-'+row[1]+'-'+row[0]:row[0]
    const old=byId.get(id)
    if(old&&(old.edited||old.peer||old.type==='Ignored'||old.link||old.paymentConfirmed||
      protectedIds.has(id)||old.time!==row[1]||old.parser===3))continue
    const strict=!!db.profile&&!(row[3]==='Demo'&&/^demo[0-9]+$/.test(id))
    const bank=strict?bankHeader(row[3],db.profile):null
    const x=(!strict||bank)?parseAlert(row):null
    if(!x){
      if(old){
        old.type='Ignored'
        old.filtered=true
        filtered++
      }
      continue
    }
    x.id=id;x.sms=true;x.parser=3
    if(bank&&!x.settled&&!cardsForProfile().includes(x.wallet)&&wallets.includes(bank)){
      x.wallet=bank
      x.fund=x.pos?'':funds[bank]
    }
    if(old){Object.assign(old,x);continue}
    if(x.ref&&x.account&&db.items.some(y=>y.ref===x.ref&&y.account===x.account&&
        y.wallet===x.wallet&&y.value===x.value&&(y.original||y.type)===x.type&&Math.abs(y.time-x.time)<86400000))continue
    byId.set(id,x)
    db.items.push(x)
  }
  pairTransfers(db,protectedIds)
  reconcile(db)
  return filtered
}
function month(d){return d.getFullYear()*12+d.getMonth()}
function schedule(db,now){
  for(const r of db.rules){
    for(let m=r.start;m<=month(now);m++){
      const day=Math.min(r.day,new Date(2000,m-24000+1,0).getDate())
      const time=new Date(2000,m-24000,day).getTime()
      const id=r.id+'-'+m
      const existing=db.items.find(x=>x.id===id)
      const dueTime=r.dueDay?new Date(2000,m-24000,r.dueDay).getTime():undefined
      if(existing && dueTime)existing.dueTime=dueTime
      if(time<=now.getTime()&&!existing)
        db.items.push({id,time,dueTime,name:r.firstNumber?r.name+' #'+(r.firstNumber+m-r.start):r.name,value:r.value,type:'Pending',wallet:r.wallet,to:r.to,category:r.to?'Allocation':'Bills'})
    }
  }
}
function total(items,type){return items.filter(x=>x.type===type).reduce((s,x)=>s+x.value,0)}
if(typeof module!=='undefined')module.exports={ingest,schedule,total,month}

let wallets=['Axis','HDFC','Kotak','SBI','Axis Privilege Amex','Flipkart SBI']
let funds={Axis:'General',HDFC:'Vacation',SBI:'Household',Kotak:'Savings & investments','Axis Privilege Amex':'General','Flipkart SBI':'Online shopping'}
let solarAmount=206500
let activeProfile
function configure(profile,rules=[]){
  solarAmount=rules.find(r=>r.id==="solar")?.value
  activeProfile=profile
  wallets=profile.accounts.map(a=>a.name)
  funds=Object.fromEntries(profile.accounts.map(a=>[a.name,a.fund]))
}
function cardsForProfile(){
  return activeProfile?activeProfile.accounts.filter(a=>a.issue).map(a=>a.name):wallets.slice(4)
}
function primary(){return activeProfile?.primary||'Axis'}
function identify(body,sender='',debit){
  const source=String(sender)+' '+body
  let bank=/axis/i.test(sender)?'Axis':/hdfc/i.test(sender)?'HDFC':/kotak|kotakb|kotakm/i.test(sender)?'Kotak':/sbi/i.test(sender)?'SBI':
    ['Axis','SBI','HDFC','Kotak'].find(w=>body.toLowerCase().includes(w.toLowerCase()))
  const card=/sbicrd|credit card|\bcc\b|amex|privilege|flipkart sbi/i.test(source)
  const settlement=/bill payment|payment (?:of .*? )?received|payment towards|card payment|credit card bill/i.test(body)&&card
  if(activeProfile){
    const banks=activeProfile.accounts.filter(a=>!a.issue)
    const has=n=>n&&source.toLowerCase().includes(n.toLowerCase())
    const account=banks.find(a=>a.name===bank)||banks.find(a=>has(a.name))
    const options=activeProfile.accounts.filter(a=>a.issue&&(has(a.name)||has(a.bank)))
    const inBody=options.filter(a=>body.toLowerCase().includes(a.bank.toLowerCase()))
    const exact=options.filter(a=>has(a.name))
    const chosen=exact.length===1?exact[0]:inBody.length===1?inBody[0]:options.length===1?options[0]:null
    if(settlement&&chosen&&(!debit||account?.name===primary()))
      return {wallet:primary(),to:chosen.name,settled:true}
    const wallet=card?chosen?.name:account?.name
    const pos=!!wallet&&wallet===activeProfile.pos&&debit&&/\bpos\b|debit card|card.*spent|spent.*card/i.test(body)
    return {wallet,pos,fund:pos?'':funds[wallet]}
  }
  const target=/sbi/i.test(body)?wallets[5]:/axis (?:bank )?credit card|amex|privilege/i.test(body)?wallets[4]:''
  let wallet=bank
  if(card && !(settlement&&debit) && ['Axis','SBI'].includes(bank))wallet=bank==='Axis'?wallets[4]:wallets[5]
  if(settlement && (debit?bank==='Axis':wallets.slice(4).includes(wallet)))
    return {wallet:'Axis',to:debit?target:wallet,settled:true}
  const pos=bank==='Kotak'&&debit&&/\bpos\b|debit card|card.*spent|spent.*card/i.test(body)
  return {wallet,pos,fund:pos?'':funds[wallet]}
}
function route(x){
  return x.type==='Transfer'?[x.wallet,x.to].filter(Boolean).join(' → '):
    [x.wallet,x.fund].filter(Boolean).join(' · ')
}
function reconcile(db){
  for(const p of db.items.filter(x=>x.pos&&!x.edited&&x.type==='Expense')){
    const choices=db.items.filter(t=>t.type==='Transfer'&&t.to===(activeProfile?.pos??'Kotak')&&wallets.includes(t.wallet)&&t.wallet!==t.to&&
      !t.incoming&&t.value===p.value&&t.time>=p.time&&t.time-p.time<=3*86400000)
    const t=choices[0]
    if(choices.length===1&&db.items.filter(y=>y.pos&&y.type==='Expense'&&y.value===p.value&&y.time<=t.time&&t.time-y.time<=3*86400000).length===1){
      p.fund=funds[t.wallet];p.repaid=t.id
    }else{p.fund='';delete p.repaid}
  }
}

function cardBalance(items,card,statement,now){
  let outstanding=statement.value, due=statement.value
  const payments=[]
  for(const x of items){
    if(x.time<statement.after || x.time>now || x.incoming)continue
    if(x.wallet===card && x.type==='Expense')outstanding+=x.value
    if(x.type==='Transfer'&&x.wallet===primary()&&x.to===card){
      payments.push(x)
      if(x.paymentConfirmed){
        outstanding-=x.value
        due-=x.value
      }
    }
  }
  return {outstanding,due:Math.max(0,due),payments}
}
if(typeof module!=='undefined')Object.assign(module.exports,{cardBalance})

function cycle(card,now,selected=false){
  const custom=activeProfile?.accounts.find(a=>a.name===card)
  const [issue,due]=custom?[custom.issue,custom.due]:card===wallets[4]?[20,10]:[24,14]
  const at=(m,d)=>new Date(now.getFullYear(),m,Math.min(d,new Date(now.getFullYear(),m+1,0).getDate()))
  const m=now.getMonth()-(!selected&&now<at(now.getMonth(),issue)?1:0)
  return {statement:at(m,issue),due:at(m+(due<=issue?1:0),due)}
}
if(typeof module!=='undefined')Object.assign(module.exports,{cycle})

function foreclosureReview(db,now){
  const rule=db.rules.find(r=>r.id==='solar')
  if(!rule)return false
  const m=rule.start+(rule.term||24)-rule.firstNumber
  const last=db.items.find(x=>x.id==='solar-'+m)
  return month(now)>m || (month(now)===m && !!last &&
    (last.type==='Expense'||!!last.link))
}
if(typeof module!=='undefined')module.exports.foreclosureReview=foreclosureReview

function solarMatches(db,x){
  if(!x.id.startsWith('solar-')||!['Expense','Pending'].includes(x.type)||x.link)return []
  return db.items.filter(y=>y.type==='Expense'&&y.value===x.value&&
    !y.id.startsWith('solar-')&&!cardsForProfile().includes(y.wallet)&&
    month(new Date(y.time))===Number(x.id.slice(6))&&!db.items.some(z=>z.link===y.id))
}
function linkSolar(db,x,y,remember=false){
  if(!solarMatches(db,x).includes(y))return
  if(remember&&y.payee)db.solarPayee=y.payee
  x.beforeLink={type:x.type,category:y.category,edited:y.edited}
  x.link=y.id
  x.type='Ignored'
  y.category=x.name+' · Sent to Dad'
  y.edited=true
}
if(typeof module!=='undefined')Object.assign(module.exports,{solarMatches,linkSolar})

function autoSolar(db){
  if(!db.solarPayee)return
  for(const x of db.items){
    if(x.type!=='Pending'||!x.id.startsWith('solar-'))continue
    const matches=solarMatches(db,x)
    if(matches.length!==1)continue
    const y=matches[0]
    if(y.edited||y.payee!==db.solarPayee||new Date(y.time).getDate()>(x.dueTime?new Date(x.dueTime).getDate():5))continue
    linkSolar(db,x,y)
    y.autoSolar=true
  }
}
function undoSolar(db,y){
  const x=db.items.find(i=>i.link===y.id&&i.beforeLink)
  if(!x)return
  x.type=x.beforeLink.type
  y.category=x.beforeLink.category
  y.edited=x.beforeLink.edited
  delete y.autoSolar
  delete x.link
  delete x.beforeLink
  delete db.solarPayee
}
if(typeof module!=='undefined')Object.assign(module.exports,{autoSolar,undoSolar})

if(typeof module!=="undefined")Object.assign(module.exports,{configure,cardsForProfile})

function joinTransfer(from,dest,reason){
  from.original=from.type;dest.original=dest.type
  from.to=dest.wallet
  dest.incoming=true
  dest.to=dest.wallet
  dest.wallet=from.wallet
  from.type=dest.type='Transfer'
  from.peer=dest.id;dest.peer=from.id
  from.matchReason=reason
}
function transferSuggestions(db,x){
  if(!x?.sms||!['Expense','Income'].includes(x.type)||!x.wallet||x.nonTransfer||x.pos||
    db.items.some(t=>t.link===x.id))return []
  return db.items.filter(y=>y.sms&&y.wallet&&y.wallet!==x.wallet&&y.value===x.value&&
    y.type===(x.type==='Expense'?'Income':'Expense')&&!y.pos&&!y.nonTransfer&&
    Math.abs(y.time-x.time)<86400000&&!db.items.some(t=>t.link===y.id))
}
