const $=id=>document.getElementById(id)
let db=JSON.parse(localStorage.pocket||'{"items":[],"rules":[]}')
if(!db.profile&&localStorage.pocket){
  // Recover legacy account labels from local records only.
  const names=[...new Set([...db.rules,...db.items].flatMap(x=>[x.wallet,x.to]).filter(Boolean))]
  if(!names.length)names.push('Main')
  db.profile={name:'Personal',primary:names[0],pos:'',accounts:names.map(name=>({name,fund:'General'}))}
}
function loadAccounts(){
  configure(db.profile,db.rules)
  for(const id of ['wallet','to','fund']){
    $(id).replaceChildren()
    for(const v of new Set(['',...(id==='fund'?Object.values(funds):wallets)]))
      $(id).add(new Option(v||'Unassigned',v))
  }
}
function fields(){
  $('toLabel').hidden=$('kind').value!=='Transfer'
  $('fundLabel').hidden=$('kind').value!=='Expense'
}
$('kind').onchange=fields
$('wallet').onchange=()=>{$('fund').value=funds[$('wallet').value]||''}
const money=n=>(n/100).toLocaleString('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0})
const date=t=>new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short'})
const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
let cursor=new Date(),tab='All'
cursor.setDate(1)
function move(n){cursor.setMonth(cursor.getMonth()+n);render()}
function button(parent,label,fn){
  const b=document.createElement('button')
  b.type='button';b.textContent=label;b.onclick=fn;$(parent).append(b);return b
}
function render(){
  reconcile(db)
  schedule(db,new Date())
  matchInstalments(db)
  const snapshot=JSON.stringify(db)
  localStorage.pocket=snapshot
  if(window.Cloud)Cloud.snapshot(snapshot)
  const items=db.items.filter(x=>month(new Date(x.time))===month(cursor))
  const out=total(items,'Expense'),inc=total(items,'Income')
  $('period').textContent=cursor.toLocaleDateString('en-IN',{month:'long',year:'numeric'})
  $('spent').textContent=money(out)
  $('income').textContent='In '+money(inc)
  $('net').textContent='Net '+money(inc-out)
  $('funds').replaceChildren()
  for(const f of new Set([...Object.values(funds),...items.map(x=>x.fund||'')])){
    const sum=total(items.filter(x=>(x.fund||'')===f),'Expense')
    if(sum){
      const tag=document.createElement('span')
      tag.textContent=(f||'Unassigned')+' '+money(sum)
      $('funds').append(tag)
    }
  }
  renderCards()
  $('tabs').replaceChildren()
  const groups={All:items.filter(x=>x.type!=='Ignored'&&!(x.incoming&&x.peer)),Review:items.filter(x=>(!x.category&&['Income','Expense'].includes(x.type))||(x.pos&&!x.fund&&x.type==='Expense')||(x.type==='Transfer'&&(!x.wallet||!x.to))),Due:db.items.filter(x=>x.type==='Pending'),Monthly:db.rules,Ignored:items.filter(x=>x.type==='Ignored')}
  for(const k in groups)button('tabs',k+(['Review','Due'].includes(k)?' '+groups[k].length:''),()=>{tab=k;render()}).className=k===tab?'active':''
  $('list').replaceChildren()
  if(foreclosureReview(db,new Date())){
    button('list','Loan · Review foreclosure after planned instalments',()=>{
      if(confirm('Has the lender confirmed closure? This stops future instalment reminders. Existing entries stay in Pocket.')){
        db.rules=db.rules.filter(r=>!r.firstNumber)
        render()
      }
    })
  }
  if(!groups[tab].length)$('list').textContent=tab==='All'?'No entries this month.':'Nothing here yet.'
  for(const x of groups[tab].slice().sort((a,b)=>b.time-a.time)){
    const row=document.createElement('article'),left=document.createElement('div'),sub=document.createElement('small'),right=document.createElement('strong')
    left.textContent=x.name
    sub.textContent=x.day?'Day '+x.day+' · '+(x.to?x.wallet+' → '+x.to:'Bill'):[x.monthOnly?new Date(x.time).toLocaleDateString('en-IN',{month:'short',year:'numeric'})+' · Paid':date(x.time),x.type,route(x),x.repaid&&"Reimbursement suggested",x.account&&'••'+x.account,x.category||'Uncategorised',x.sender].filter(Boolean).join(' · ')
    if(isInstalment(db,x)&&x.type!=='Ignored'){
      sub.textContent+=x.type==='Expense'?' · Payment sent':' · Payment pending'
      if(instalmentMatches(db,x).length)sub.textContent+=' · Check possible match'
    }
    if(x.filtered)sub.textContent+=' · Filtered SMS'
    if(x.matchReason)sub.textContent+=' · '+x.matchReason
    if(x.autoLoan)sub.textContent+=' · Auto-linked'
    if(x.firstNumber)sub.textContent+=' · Due day '+x.dueDay+' · Review after #'+(x.term||24)
    if(x.type==='Pending'&&x.dueTime){
      const late=iso(new Date())>iso(new Date(x.dueTime))
      sub.textContent+=(late?' · Overdue since ':' · Due ')+date(x.dueTime)
    }
    left.append(sub)
    right.textContent=(x.type==='Expense'?'−':x.type==='Income'?'+':'')+money(x.value)
    row.append(left,right);row.onclick=()=>edit(x,!!x.day);$('list').append(row)
  }
}
function edit(x,rule=false){
  const pending=x?.type==='Pending'
  const instalment=isInstalment(db,x)
  $('title').textContent=instalment?'Instalment payment':rule?'Monthly bill':pending?'Confirm payment':'Transaction'
  $('merchant').value=x?.name||''
  $('amount').value=x?x.value/100:''
  $('dayLabel').hidden=!rule
  $('day').value=x?.day||1
  $('day').required=rule
  $('dateLabel').hidden=rule
  $('when').value=iso(new Date(pending||!x?Date.now():x.time))
  $('when').required=!rule
  $('kindLabel').hidden=pending
  for(const option of $('kind').options)option.hidden=rule&&!['Expense','Transfer'].includes(option.value)
  $('kind').value=rule||pending?(x?.to?'Transfer':'Expense'):x?.type||'Expense'
  $('wallet').value=x?.wallet||''
  $('to').value=x?.to||''
  $('fund').value=x?.fund||''
  fields()
  $('catLabel').hidden=rule
  $('category').value=x?.category||''
  $('actions').replaceChildren()
  function done(){ $('modal').close();render() }
  $('editor').onsubmit=e=>{
    e.preventDefault()
    if(rule&&$('kind').value==='Transfer'&&(!$('wallet').value||!$('to').value||$('wallet').value===$('to').value)){
      alert('Choose two different accounts for this monthly transfer.')
      return
    }
    const item=x||{id:'manual'+Date.now()}
    item.wallet=$('wallet').value
    item.to=$('kind').value==='Transfer'?$('to').value:''
    item.fund=$('kind').value==='Expense'?$('fund').value:''
    delete item.repaid
    item.name=$('merchant').value
    item.value=Math.round(100*Number($('amount').value))
    if(rule){
      item.day=Number($('day').value)
      if(!x){item.start=month(new Date());db.rules.push(item)}
      tab='Monthly'
    }else{
      if(item.peer && $('kind').value!=='Transfer'){
        const peer=db.items.find(y=>y.id===item.peer)
        if(peer){peer.type=item.original==='Expense'?'Income':'Expense';delete peer.peer;delete peer.incoming;peer.wallet=peer.to;delete peer.to;peer.edited=true}
        delete item.matchReason
        delete item.peer
      }
      if(item.peer){
        const other=db.items.find(y=>y.id===item.peer)
        if(other)Object.assign(other,{wallet:item.wallet,to:item.to,value:item.value})
      }
      delete item.filtered
      item.type=$('kind').value
      item.category=$('category').value
      if(item.monthOnly&&iso(new Date(item.time))!==$("when").value)delete item.monthOnly
      item.time=new Date($('when').value+'T00:00').getTime()
      if(!x&&item.type==='Transfer'&&item.wallet===primary()&&cardsForProfile().includes(item.to))item.paymentConfirmed=true
      item.edited=true
      if(!x){db.items.push(item);cursor=new Date(item.time);cursor.setDate(1);tab='All'}
    }
    done()
  }
  for(const y of transferSuggestions(db,x)){
    const [from,to]=x.type==='Expense'?[x,y]:[y,x]
    button('actions','Pair transfer · '+from.wallet+' → '+to.wallet+' · '+date(y.time)+' '+new Date(y.time).toLocaleTimeString(),()=>{
      if(confirm('Count these two '+money(x.value)+' alerts as one transfer?')){
        joinTransfer(from,to,'Confirmed')
        from.edited=to.edited=true
        done()
      }
    })
  }
  if(x?.autoLoan)button('actions','Undo match and forget recipient',()=>{undoInstalment(db,x);done()})
  if(x?.firstNumber&&db.loanPayee)button('actions','Forget '+db.loanPayee,()=>{delete db.loanPayee;done()})
  if(instalment){
    for(const y of instalmentMatches(db,x)){
      button('actions','Link instalment payment · '+y.name+' · '+money(y.value)+' · '+date(y.time)+' '+(y.wallet||''),()=>{
        if(confirm('Was this the instalment payment? Pocket will count it once.')){
          const remember=y.payee&&confirm('Remember '+y.payee+' on this device and automatically link unique '+money(x.value)+' payments through the due day? Cancel links only this payment.')
          linkInstalment(db,x,y,remember)
          done()
        }
      })
    }
  }
  button('actions',pending?(instalment?'Payment sent · add manually':x.to?'Confirm transfer':'Paid · add expense'):'Save',null).type='submit'
  button('actions','Cancel',()=>$('modal').close())
  if(rule&&x)button('actions','Stop future bills',()=>{db.rules=db.rules.filter(r=>r!==x);done()})
  if(pending){
    button('actions','Skip',()=>{x.type='Ignored';done()})
    if(!instalment)for(const y of db.items.filter(y=>y.type===(x.to?'Transfer':'Expense')&&(!x.to||(!y.incoming&&y.value===x.value&&y.wallet===x.wallet&&y.to===x.to))&&Math.abs(y.time-x.time)<31*86400000&&!db.items.some(z=>z.link===y.id)).sort((a,b)=>Math.abs(a.value-x.value)-Math.abs(b.value-x.value))){
      button('actions','Link · '+(x.to?route(y):y.name)+' '+money(y.value)+' · '+date(y.time),()=>{x.link=y.id;x.type='Ignored';done()})
    }
  }
  $('modal').showModal()
}
function syncInbox(){
  if(!db.profile)return
  let msg=window.Inbox?'SMS scanning off in settings':'Browser demo · sample alerts only'
  if(window.Inbox&&db.profile.sms!==false){
    const raw=Inbox.recent()
    msg='SMS access off · scan reads the last 30 days on this device.'
    if(raw==='error')msg='Inbox unavailable'
    else if(raw!=='disabled'){
      const removed=ingest(db,JSON.parse(raw))
      db.lastScan=Date.now()
      const count=db.items.filter(x=>x.peer&&!x.incoming).length
      msg='Scanned 30 days · '+count+' paired transfers in ledger'+(removed?' · '+removed+' earlier alerts moved to Ignored':'')
    }
  }
  $('status').textContent=msg
  render()
}
$('scan').textContent=window.Inbox?'Scan SMS':'Try sample alerts'
$('scan').onclick=()=>{
  if(window.Inbox){
    if(db.profile.sms===false)return alert('Enable SMS in profile settings first.')
    if(Inbox.recent()==='disabled'){
      if(confirm('Allow Pocket to read your SMS inbox? It scans the last 30 days on opening and stores detected transactions locally.'))Inbox.enable()
    }else syncInbox()
    return
  }
  ingest(db,[
    'INR 450 spent at Swiggy card XX1234',
    'INR 899 spent at Bookshop credit card XX7777',
    'INR 375 debited A/c XX1234 Ref 123456789099',
    'INR 375 credited A/c XX5555 Ref 123456789099',
    'INR 810 spent at Market POS card XX3210',
    'INR 240 spent at Cafe card XX5555',
    'Rs 48,000 credited salary A/c XX1234',
    'INR 250 debited to Bakery A/c XX1234',
    'Rs 990 spent at Cinema card XX1234',
    'Rs 350 spent at Stationery card XX1234'
  ].map((s,i)=>['demo'+i,Date.now()-(12-i)*60000,s,'Demo']))
  render()
}

function renderCards(){
  $('cards').replaceChildren()
  for(const card of cardsForProfile()){
    const s=db.cards[card]
    const row=document.createElement('article'),label=document.createElement('div'),sub=document.createElement('small'),amount=document.createElement('strong')
    label.textContent=card
    amount.textContent='Set up'
    const current=cycle(card,new Date())
    sub.textContent='Statement '+date(current.statement)+' · Due '+date(current.due)
    if(s){
      const b=cardBalance(db.items,card,s,Date.now())
      amount.textContent=money(b.outstanding)
      const late=iso(new Date())>s.due
      sub.textContent='Statement '+date(s.date+'T00:00')+' · '+(b.due?money(b.due)+(late?' overdue since ':' due ')+date(s.due+'T00:00'):'Paid')
      if(s.date<iso(current.statement))sub.textContent+=' · Add '+date(current.statement)+' statement'
      const count=b.payments.filter(x=>!x.paymentConfirmed).length
      if(count)sub.textContent+=' · Review '+count+' payment alert(s)'
    }
    label.append(sub)
    row.append(label,amount)
    row.onclick=()=>editCard(card)
    $('cards').append(row)
  }
}
function editCard(card){
  const s=db.cards[card]
  $('cardName').textContent=card
  $('statementDate').max=iso(new Date())
  const current=cycle(card,new Date())
  $('latestCycle').textContent='Use '+date(current.statement)+' statement · due '+date(current.due)
  $('latestCycle').onclick=()=>{
    $('statementDate').value=iso(current.statement)
    $('dueDate').value=iso(current.due)
    $('statementValue').value=''
    $('statementValue').focus()
  }
  $('statementDate').onchange=()=>{
    const d=$('statementDate').value
    if(d)$('dueDate').value=iso(cycle(card,new Date(d+'T00:00'),true).due)
  }
  $('statementDate').value=s?.date||iso(current.statement)
  $('dueDate').value=s?.due||iso(current.due)
  $('statementValue').value=s?s.value/100:''
  $('payments').replaceChildren()
  if(s){
    const b=cardBalance(db.items,card,s,Date.now())
    if(b.payments.length)$('payments').textContent='Confirm only one entry per payment. Both banks may send alerts.'
    for(const x of b.payments){
      button('payments',(x.paymentConfirmed?'Undo':'Confirm')+' · '+money(x.value)+' · '+date(x.time)+' · '+(x.sender||x.name),()=>{
        x.paymentConfirmed=!x.paymentConfirmed
        render()
        editCard(card)
      })
    }
  }
  $('cardForm').onsubmit=e=>{
    e.preventDefault()
    const d=$('statementDate').value,due=$('dueDate').value
    if(due<d){alert('Choose a due date on or after the statement.');return}
    db.cards[card]={date:d,due,value:Math.round(Number($('statementValue').value)*100),after:new Date(d+'T00:00').setHours(24)}
    $('cardModal').close()
    render()
    editCard(card)
  }
  if(!$('cardModal').open)$('cardModal').showModal()
}
