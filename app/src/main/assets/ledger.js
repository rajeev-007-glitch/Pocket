function parseAlert([id,time,body,sender]){
  body=transactionText(body)
  if(!body)return
  const event=body.split(/(?:avl|available|bal(?:ance)?\b)/i)[0]
  let debit=/\b(debited|spent|paid|sent|withdrawn|transferred to)\b/i.test(event)
  let credit=/\b(credited|received|refunded)\b/i.test(event)
  // Only accept abbreviated directions alongside an account and amount.
  if(!credit&&!debit&&/\b(?:a\/?c|acct|account|card)\b/i.test(event)){
    debit=/\bdr\b\.?\s*(?:by|for|INR|Rs|₹)|(?:INR|Rs\.?|₹)\s*[\d,.]+\s+dr\b/i.test(event)
    credit=/\bcr\b\.?\s*(?:by|for|INR|Rs|₹)|(?:INR|Rs\.?|₹)\s*[\d,.]+\s+cr\b/i.test(event)
  }
  // Some banks describe both sides of the same UPI payment.
  if(debit&&credit&&/\b(?:upi|imps|neft|beneficiary|vpa)\b/i.test(event)){
    if(/\b(?:debited|sent|paid)\b.*\bcredited\b/is.test(event))credit=false
    else if(/\b(?:credited|received)\b.*\bdebited\b/is.test(event))debit=false
  }
  const amount=event.match(/(?:₹|INR|Rs\.?)\s*([\d,]+(?:\.\d{1,2})?)/i)
  if(!amount || debit===credit)return
  const value=Math.round(Number(amount[1].replaceAll(',',''))*100)
  if(!Number.isSafeInteger(value)||value<=0)return
  const account=event.match(/(?:\ba\/?c\b|a\/c|acct|account|card)\s*(?:no\.?)?\s*[:*-]?\s*[x*]*(\d{4,})/i)?.[1]?.slice(-4)
  const ref=reference(body)
  const channel=/\b(?:upi|imps|neft|rtgs|utr|rrn|fund transfer|transferred)\b/i.test(body)
  const nonTransfer=/\b(?:salary|cashback|refund(?:ed)?|interest|atm|pos|spent|withdrawn|purchase|dividend|pension|charges)\b/i.test(event)
  const name=event.match(/\b(?:to|paid to)\s+([a-z][\w@.-]*)/i)?.[1]||event.match(/\b(?:at|to|from)\s+([a-z][\w@.-]*(?: [a-z]+){0,2})/i)?.[1]||sender||'Bank alert'
  const category=/swiggy|zomato/i.test(event)?'Food':/uber|ola\b/i.test(event)?'Travel':/salary/i.test(event)?'Salary':''
  const info=identify(body,sender,debit)
  const label=info.settled?'Card payment':credit&&/cashback/i.test(body)?'Cashback':category
  const payee=debit&&value===instalmentAmount ? event.match(/\bto\s+(?:vpa\s+)?([a-z0-9][a-z0-9._-]*@[a-z][a-z0-9]*)(?=\s|$|[,.](?:\s|$))/i)?.[1]?.toLowerCase():undefined
  return {id,time,value,channel,nonTransfer,name:payee||name,payee,account,ref,category:label,sender,...info,type:info.settled?'Transfer':debit?'Expense':'Income'}
}
// Bank names, profile aliases and exact sender headers. See docs/banks.md.
// A sender header is a parsing hint, not proof of authenticity.
const bankCatalog=[
  ['State Bank of India','SBI|SBI Card|SBI Cards','SBI SBIINB SBIUPI SBIATM SBIPSG SBICRD SBICCP SBIUPA SBIBNK'],
  ['Punjab National Bank','PNB','PNB PNBSMS'],
  ['Bank of Baroda','BOB','BOB BOBBNK BOBTXN BARBSM'],
  ['Bank of India','BOI','BOISML'],
  ['Bank of Maharashtra','BOM','MAHABK'],
  ['Canara Bank','Canara','CANBNK CNRBNK CANARA'],
  ['Central Bank of India','CBI','CENTBK'],
  ['Indian Bank','Indian','INDBNK INDBKS INDIAN'],
  ['Indian Overseas Bank','IOB','IOBSMS'],
  ['Punjab & Sind Bank','PSB|Punjab Sind Bank','PSBANK'],
  ['UCO Bank','UCO','UCOBNK'],
  ['Union Bank of India','Union Bank|UBI','UBISMS'],
  ['Axis Bank','Axis','AXIS AXISBK AXISIN AXISMR AXISBN AXISCC'],
  ['HDFC Bank','HDFC','HDFC HDFCBK HDFCBN HDFCCC'],
  ['ICICI Bank','ICICI','ICICI ICICIB'],
  ['Kotak Mahindra Bank','Kotak|Kotak Mahindra|Kotak 811','KOTAKB KOTAKM KOTAK'],
  ['IDFC First Bank','IDFC|IDFC First','IDFCBK IDFCFB IDFCFBANK'],
  ['IndusInd Bank','IndusInd','INDUSB INDUSA'],
  ['Federal Bank','Federal','FEDBK FEDERA FEDERALBNK'],
  ['YES Bank','Yes','YESBK YESBNK'],
  ['IDBI Bank','IDBI','IDBI IDBIBK IDBIBNK'],
  ['RBL Bank','RBL','RBLBNK'],
  ['South Indian Bank','SIB','SIBANK'],
  ['Karnataka Bank','Karnataka|KBL','KTKBNK KARNBK KARNATAKA'],
  ['DBS Bank','DBS|DBS Bank India','DBSBNK'],
  ['AU Small Finance Bank','AU Bank|AU SFB','AUBANK'],
  ['Equitas Small Finance Bank','Equitas|Equitas Bank|Equitas SFB','EQUITAS EQUITB'],
  ['Airtel Payments Bank','Airtel|Airtel Bank','AIRBNK'],
  ['Jio Payments Bank','Jio|Jio Bank','JIOBKS JIOBK JIOPAY'],
  ['India Post Payments Bank','IPPB','IPPBNK']
]
const bankNames=new Map(),bankSenders=new Map()
function normalName(name){
  return String(name||'').trim().toUpperCase().replace(/&/g,'AND').replace(/[^A-Z0-9]/g,'')
}
for(const [name,aliases,headers] of bankCatalog){
  for(const alias of [name,...aliases.split('|')]){
    for(const label of [alias,alias+' Bank',name+alias,alias+name]){
      bankNames.set(normalName(label),name)
    }
  }
  for(const header of headers.split(' ')){
    if(bankSenders.has(header))throw Error('Duplicate bank header '+header)
    bankSenders.set(header,name)
  }
}
function bankHeader(sender,profile){
  const raw=String(sender||'').trim().toUpperCase()
  if(/-P$/.test(raw))return
  const code=raw.replace(/^[A-Z]{2}-/,'').replace(/-[STG]$/,'')
  if(!/^[A-Z]{3,12}$/.test(code))return
  const bank=bankSenders.get(code)
  const configured=profile.accounts.filter(a=>!a.issue).map(a=>a.name)
    .concat(profile.accounts.filter(a=>a.issue).map(a=>a.bank))
  return configured.find(n=>bank?bankNames.get(normalName(n))===bank:
    !bankNames.has(normalName(n))&&n.trim().toUpperCase().replace(/\s+BANK$/,'')===code)
}
if(typeof module!=='undefined')Object.assign(module.exports,{bankCatalog,bankHeader})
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
function ingest(db,rows,stats={}){
  Object.assign(stats,{added:0,unknown:0,unparsed:0,skipped:0})
  const protectedIds=new Set(db.items.map(x=>x.link).filter(Boolean))
  const deleted=new Set(db.deletedIds)
  const byId=new Map(db.items.map(x=>[x.id,x]))
  let filtered=0
  for(const row of rows){
    if(db.restoredThrough && row[1]<=db.restoredThrough){stats.skipped++;continue}
    const id=db.restoredThrough?'sms-'+row[1]+'-'+row[0]:row[0]
    if(deleted.has(String(id))){stats.skipped++;continue}
    const old=byId.get(id)
    if(old&&(old.edited||old.peer||old.type==='Ignored'||old.link||old.paymentConfirmed||
      protectedIds.has(id)||old.time!==row[1]||old.parser===3)){stats.skipped++;continue}
    const strict=!!db.profile&&!(row[3]==='Demo'&&/^demo[0-9]+$/.test(id))
    const bank=strict?bankHeader(row[3],db.profile):null
    const x=(!strict||bank)?parseAlert(row):null
    if(!x){
      if(strict&&!bank)stats.unknown++
      else stats.unparsed++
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
    if(old){Object.assign(old,x);stats.skipped++;continue}
    if(x.ref&&x.account&&db.items.some(y=>y.ref===x.ref&&y.account===x.account&&
        y.wallet===x.wallet&&y.value===x.value&&(y.original||y.type)===x.type&&Math.abs(y.time-x.time)<86400000)){stats.skipped++;continue}
    stats.added++
    byId.set(id,x)
    db.items.push(x)
  }
  pairTransfers(db,protectedIds)
  reconcile(db)
  return filtered
}
function month(d){return d.getFullYear()*12+d.getMonth()}
function schedule(db,now){
  const deleted=new Set(db.deletedIds)
  for(const r of db.rules){
    for(let m=r.start;m<=month(now);m++){
      const day=Math.min(r.day,new Date(2000,m-24000+1,0).getDate())
      const time=new Date(2000,m-24000,day).getTime()
      const id=r.id+'-'+m
      if(deleted.has(id))continue
      const existing=db.items.find(x=>x.id===id)
      const dueTime=r.dueDay?new Date(2000,m-24000,r.dueDay).getTime():undefined
      if(existing && dueTime)existing.dueTime=dueTime
      if(time<=now.getTime()&&!existing)
        db.items.push({id,time,dueTime,name:r.firstNumber?r.name+' #'+(r.firstNumber+m-r.start):r.name,value:r.value,type:'Pending',wallet:r.wallet,to:r.to,category:r.to?'Allocation':'Bills'})
    }
  }
}
function total(items,type){return items.filter(x=>x.type===type).reduce((s,x)=>s+x.value,0)}
if(typeof module!=='undefined')Object.assign(module.exports,{ingest,schedule,total,month})

let wallets=[]
let funds={}
let instalmentAmount
let activeProfile
function configure(profile,rules=[]){
  instalmentAmount=rules.find(r=>r.firstNumber)?.value
  activeProfile=profile
  wallets=profile.accounts.map(a=>a.name)
  funds=Object.fromEntries(profile.accounts.map(a=>[a.name,a.fund]))
}
function cardsForProfile(){
  return activeProfile?activeProfile.accounts.filter(a=>a.issue).map(a=>a.name):[]
}
function primary(){return activeProfile?.primary}
function identify(body,sender='',debit){
  const source=String(sender)+' '+body
  const header=activeProfile&&bankHeader(sender,activeProfile)
  const bank=header
  const card=/sbicrd|credit card|\bcc\b|amex|mastercard credit|visa credit/i.test(source)
  const settlement=/bill payment|payment (?:of .*? )?received|payment towards|card payment|credit card bill/i.test(body)&&card
  if(activeProfile){
    const banks=activeProfile.accounts.filter(a=>!a.issue)
    const has=n=>n&&source.toLowerCase().includes(n.toLowerCase())
    const account=banks.find(a=>a.name===bank)||banks.find(a=>has(a.name))
    const issuer=bankNames.get(normalName(header))
    const options=activeProfile.accounts.filter(a=>a.issue&&(has(a.name)||has(a.bank)||
      (issuer&&bankNames.get(normalName(a.bank))===issuer)))
    const inBody=options.filter(a=>body.toLowerCase().includes(a.bank.toLowerCase()))
    const exact=options.filter(a=>has(a.name))
    const chosen=exact.length===1?exact[0]:inBody.length===1?inBody[0]:options.length===1?options[0]:null
    if(settlement&&chosen&&(!debit||account?.name===primary()))
      return {wallet:primary(),to:chosen.name,settled:true}
    const wallet=card?chosen?.name:account?.name
    const pos=!!wallet&&wallet===activeProfile.pos&&debit&&/\bpos\b|debit card|card.*spent|spent.*card/i.test(body)
    return {wallet,pos,fund:pos?'':funds[wallet]}
  }
  return {}
}
function route(x){
  return x.type==='Transfer'?[x.wallet,x.to].filter(Boolean).join(' → '):
    [x.wallet,x.fund].filter(Boolean).join(' · ')
}
function reconcile(db){
  for(const p of db.items.filter(x=>x.pos&&!x.edited&&x.type==='Expense')){
    const choices=db.items.filter(t=>t.type==='Transfer'&&t.to===activeProfile?.pos&&wallets.includes(t.wallet)&&t.wallet!==t.to&&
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
  const {issue,due}=custom
  const at=(m,d)=>new Date(now.getFullYear(),m,Math.min(d,new Date(now.getFullYear(),m+1,0).getDate()))
  const m=now.getMonth()-(!selected&&now<at(now.getMonth(),issue)?1:0)
  return {statement:at(m,issue),due:at(m+(due<=issue?1:0),due)}
}
if(typeof module!=='undefined')Object.assign(module.exports,{cycle})

function foreclosureReview(db,now){
  const rule=db.rules.find(r=>r.firstNumber)
  if(!rule)return false
  const m=rule.start+(rule.term||24)-rule.firstNumber
  const last=db.items.find(x=>x.id===rule.id+'-'+m)
  return month(now)>m || (month(now)===m && !!last &&
    (last.type==='Expense'||!!last.link))
}
if(typeof module!=='undefined')module.exports.foreclosureReview=foreclosureReview

function isInstalment(db,x){
  return !!x&&db.rules.some(r=>r.firstNumber&&x.id.startsWith(r.id+'-'))
}
function instalmentMatches(db,x){
  if(!isInstalment(db,x)||!['Expense','Pending'].includes(x.type)||x.link)return []
  return db.items.filter(y=>y.type==='Expense'&&y.value===x.value&&
    !isInstalment(db,y)&&!cardsForProfile().includes(y.wallet)&&
    month(new Date(y.time))===Number(x.id.split('-').pop())&&!db.items.some(z=>z.link===y.id))
}
function linkInstalment(db,x,y,remember=false){
  if(!instalmentMatches(db,x).includes(y))return
  if(remember&&y.payee)db.loanPayee=y.payee
  x.beforeLink={type:x.type,category:y.category,edited:y.edited}
  x.link=y.id
  x.type='Ignored'
  y.category=x.name+' · Payment sent'
  y.edited=true
}
if(typeof module!=='undefined')Object.assign(module.exports,{instalmentMatches,linkInstalment})

function matchInstalments(db){
  // Migrate old on-device backup keys without requiring a fresh import.
  if(db.solarPayee){
    db.loanPayee??=db.solarPayee
    delete db.solarPayee
  }
  for(const item of db.items){
    if(item.autoSolar){item.autoLoan=true;delete item.autoSolar}
  }
  if(!db.loanPayee)return
  for(const x of db.items){
    if(x.type!=='Pending'||!isInstalment(db,x))continue
    const matches=instalmentMatches(db,x)
    if(matches.length!==1)continue
    const y=matches[0]
    if(y.edited||y.payee!==db.loanPayee||new Date(y.time).getDate()>(x.dueTime?new Date(x.dueTime).getDate():31))continue
    linkInstalment(db,x,y)
    y.autoLoan=true
  }
}
function undoInstalment(db,y){
  const x=db.items.find(i=>i.link===y.id&&i.beforeLink)
  if(!x)return
  x.type=x.beforeLink.type
  y.category=x.beforeLink.category
  y.edited=x.beforeLink.edited
  delete y.autoLoan
  delete x.link
  delete x.beforeLink
  delete db.loanPayee
}
if(typeof module!=='undefined')Object.assign(module.exports,{matchInstalments,undoInstalment})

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

// Keep only source IDs across scans and monthly schedule generation.
function deleteTransaction(db,id){
  const target=db.items.find(x=>x.id===id)
  if(!target)return
  const ids=new Set([id])
  if(target.peer)ids.add(target.peer)
  const removed=[],links=[]
  db.items=db.items.filter((item,index)=>{
    if(ids.has(item.id)){
      removed.push({item,index})
      return false
    }
    if(ids.has(item.link)){
      links.push({item,previous:{...item}})
      item.type='Pending'
      delete item.link
      delete item.beforeLink
    }
    return true
  })
  const keys=removed.map(({item})=>String(item.id)).filter(key=>!/^manual\d+$/.test(key))
  db.deletedIds=[...new Set([...(db.deletedIds||[]),...keys])]
  return {removed,links,keys}
}
function undoDelete(db,{removed,links,keys}){
  db.deletedIds=db.deletedIds.filter(key=>!keys.includes(key))
  for(const {item,index} of removed)db.items.splice(index,0,item)
  for(const {item,previous} of links){
    if(item.type==='Pending'&&!item.link)Object.assign(item,previous)
  }
}
if(typeof module!=='undefined')Object.assign(module.exports,{deleteTransaction,undoDelete})
