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
function categoryChoices(){
  const kind=$('kind').value
  const name=$('merchant').value.trim().toLowerCase()
  const previous=name.length<2?[]:db.items.filter(x=>x.type===kind&&x.category&&x.category.length<=24&&
    x.name.toLowerCase().startsWith(name)).sort((a,b)=>b.time-a.time).map(x=>x.category)
  $('tags').replaceChildren()
  const tags={Expense:['Food','Travel','Bills','Shopping','Home'],Income:['Salary','Refund','Interest'],Transfer:['Savings','Card payment'],Investment:['SIP','Stocks','Deposit']}
  const choices=[...new Set([...previous,...(tags[kind]||[])])].slice(0,5)
  for(const tag of choices)button('tags',tag,()=>{$('category').value=tag})
  $('noteTitle').textContent=previous.length?'Category or note · Try '+previous[0]:'Category or note'
}
$('merchant').oninput=categoryChoices
function fields(){
  const kind=$('kind').value
  $('editor').dataset.kind=kind
  for(const tab of $('kindTabs').children)tab.setAttribute('aria-pressed',String(tab.value===kind))
  $('accountHint').textContent=kind==='Income'?'Received in':kind==='Transfer'?'Transfer from':'Paid from'
  $('nameHint').textContent=kind==='Income'?'Received from':kind==='Transfer'?'Transfer name':'Name'
  $('merchant').placeholder=kind==='Income'?'Salary or payer':kind==='Transfer'?'e.g. Monthly savings':'Merchant or description'
  categoryChoices()
  $('toLabel').hidden=$('kind').value!=='Transfer'
  $('fundLabel').hidden=$('kind').value!=='Expense'
}
$('kind').onchange=fields
$('wallet').onchange=()=>{$('fund').value=funds[$('wallet').value]||''}
const currency=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:0})
const money=n=>currency.format(n/100)
const shortDate=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short'})
const date=t=>shortDate.format(t)
const iso=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
let cursor=new Date(),tab='All'
cursor.setDate(1)
let selectedDay='',section=''
function move(n){
  selectedDay=''
  cursor.setMonth(cursor.getMonth()+n)
  paint()
  slideMonth($(page==='activity'?'activityPeriod':'period'),n)
}
function button(parent,label,fn){
  const b=document.createElement('button')
  b.type='button';b.textContent=label;b.onclick=fn;$(parent).append(b);return b
}
let page='overview'
const root=document.documentElement
function icon(name){
  const node=document.createElement('i')
  node.innerHTML='<svg aria-hidden="true"><use href="#'+name+'"/></svg>'
  return node
}
function entryIcon(x){
  if(x.day)return 'plans'
  if(x.type!=='Expense')return ({Transfer:'activity',Pending:'clock',Investment:'grow',Income:'in'})[x.type]||'clock'
  if(/food|zomato|swiggy/i.test(x.category+' '+x.name))return 'food'
  if(/shopping|amazon|flipkart/i.test(x.fund+' '+x.name))return 'bag'
  return 'out'
}
function navigate(where){
  rememberPage(where)
  const pageBefore=page
  page=where
  selectedDay=section=''
  $('search').value=''
  tab=where==='plans'?'Due':where==='activity'&&pageBefore==='overview'&&tab==='Review'?'Review':'All'
  paint()
  window.scrollTo(0,0)
}
let searchRows=[],emptySearch
function filterActivity(){
  const query=$('search').value.trim().toLowerCase()
  let count=0
  for(const {node,text} of searchRows){
    const show=!query||text.includes(query)
    if(!!node.hidden===show)node.hidden=!show
    if(show)count++
  }
  if(emptySearch){
    emptySearch.hidden=count>0
    emptySearch.textContent=query||selectedDay||section?'No matching entries.':'No entries this month. Tap + to add one.'
  }
}
$('search').oninput=filterActivity
function layout(){
  $('dock').style.setProperty('--position',String(100*['overview','activity','plans','cards'].indexOf(page))+'%')
  const home=page==='overview',activity=page==='activity',plans=page==='plans'
  $('overview').hidden=!home
  $('feed').hidden=page==='cards'
  $('cardPage').hidden=page!=='cards'
  $('noCards').hidden=!!cardsForProfile().length
  $('cardHint').hidden=!cardsForProfile().length
  $('tools').hidden=page==='cards'
  $('scan').hidden=plans
  $('bill').hidden=activity
  $('status').hidden=plans||page==='cards'
  $('seeAll').hidden=!home
  $('feedTitle').textContent=home?'Recent activity':plans?'Plans':'Activity'
  $('activityMonth').hidden=$('search').hidden=!activity
  $('sections').hidden=!activity||tab==='Ignored'
  $('clearDay').hidden=!activity||!selectedDay
  if(selectedDay)$('clearDay').textContent=date(new Date(selectedDay+'T12:00'))+' · Clear date ×'
  $('activityPeriod').textContent=$('period').textContent
  for(const key of ['Overview','Activity','Plans','Cards']){
    const el=$('nav'+key)
    el.className=page===key.toLowerCase()?'active':''
    el.setAttribute('aria-current',el.className?'page':'false')
  }
}
function breakdown(items){
  const totals=new Map()
  for(const x of items)if(x.type==='Expense'){
    const f=x.fund||'Unassigned'
    totals.set(f,(totals.get(f)||0)+x.value)
  }
  $('breakdown').hidden=!totals.size
  $('funds').replaceChildren()
  $('segments').replaceChildren()
  const shades=['#30aa89','#9981dd','#f59b71','#589dd0','#d7ae34','#d57da5']
  let n=0
  for(const [f,sum] of [...totals].sort((a,b)=>b[1]-a[1])){
    const tint=shades[n++]||'hsl('+n*137+' 55% 52%)'
    const bar=document.createElement('i'),tag=document.createElement('span'),amount=document.createElement('b')
    bar.style.flexGrow=sum
    for(const el of [tag,bar])el.style.setProperty('--tint',tint)
    tag.textContent=f
    amount.textContent=money(sum)
    tag.append(amount)
    $('segments').append(bar)
    $('funds').append(tag)
  }
}
function render(){
  reconcile(db)
  schedule(db,new Date())
  matchInstalments(db)
  const snapshot=JSON.stringify(db)
  localStorage.pocket=snapshot
  if(window.Cloud)Cloud.snapshot(snapshot)
  paint()
}
function paint(){
  const period=month(cursor)
  const items=db.items.filter(x=>month(new Date(x.time))===period)
  const out=total(items,'Expense'),inc=total(items,'Income')
  $('period').textContent=cursor.toLocaleDateString('en-IN',{month:'long',year:'numeric'})
  $('spent').textContent=money(out)
  $('income').textContent=money(inc)
  $('net').textContent=money(inc-out)
  layout()
  if(page==='overview')breakdown(items)
  if(page!=='activity')renderCards()
  $('tabs').replaceChildren()
  const groups={All:items.filter(x=>x.type!=='Ignored'&&!(x.incoming&&x.peer)),Review:items.filter(x=>(!x.category&&['Income','Expense'].includes(x.type))||(x.pos&&!x.fund&&x.type==='Expense')||(x.type==='Transfer'&&(!x.wallet||!x.to))),Due:db.items.filter(x=>x.type==='Pending'),Monthly:db.rules,Ignored:items.filter(x=>x.type==='Ignored')}
  $('navPlans').dataset.count=groups.Due.length?String(groups.Due.length):''
  $('navPlans').setAttribute('aria-label','Plans, '+groups.Due.length+' due')
  const filters=page==='plans'?['Due','Monthly']:page==='overview'?['All','Review']:['All','Review','Ignored']
  if(!filters.includes(tab))tab=filters[0]
  for(const k of filters){
    const label=k==='Monthly'?'Recurring':k==='Review'?'To review':k
    const chip=button('tabs',label+(['Review','Due'].includes(k)?' '+groups[k].length:''),()=>{tab=k;section='';paint()})
    chip.className=k===tab?'active':''
    chip.setAttribute('aria-pressed',String(tab===k))
  }
  searchRows=[]
  emptySearch=null
  if(page==='cards')return
  let filtered=groups[tab].slice()
  if(page==='activity'){
    if(selectedDay)filtered=filtered.filter(x=>!x.monthOnly&&iso(new Date(x.time))===selectedDay)
    $('sections').replaceChildren()
    for(const [kind,label] of Object.entries({Expense:'Expenses',Income:'Income',Transfer:'Transfers',Investment:'Investments'})){
      const amount=filtered.reduce((sum,x)=>sum+(x.type===kind&&!x.incoming?x.value:0),0)
      const chip=button('sections',label,()=>{
        section=section===kind?'':kind
        paint()
      })
      chip.dataset.kind=kind
      chip.setAttribute('aria-pressed',String(section===kind))
      const value=document.createElement('strong')
      value.textContent=money(amount)
      chip.append(value)
    }
    if(section&&tab!=='Ignored')filtered=filtered.filter(x=>x.type===section&&!x.incoming)
  }
  const sorted=filtered.sort((a,b)=>tab==='Monthly'?a.day-b.day:tab==='Due'?a.time-b.time:b.time-a.time)
  const visible=page==='overview'?sorted.slice(0,6):sorted
  $('list').replaceChildren()
  if(foreclosureReview(db,new Date())){
    button('list','Loan · Review foreclosure after planned instalments',()=>{
      if(confirm('Has the lender confirmed closure? This stops future instalment reminders. Existing entries stay in Pocket.')){
        db.rules=db.rules.filter(r=>!r.firstNumber)
        render()
      }
    })
  }
  if(!visible.length&&page!=='activity'){
    const empty=document.createElement('p')
    empty.textContent=({All:'No entries this month. Tap + to add one.',Review:'All caught up. Nothing to review.',Due:'No payments awaiting confirmation.',Monthly:'Tap Monthly bill to add a recurring payment.',Ignored:'No ignored entries this month.'})[tab]
    $('list').append(empty)
  }
  const fragment=document.createDocumentFragment?.()||$('list')
  for(const x of visible){
    const row=document.createElement('button'),left=document.createElement('div'),sub=document.createElement('small'),right=document.createElement('strong')
    row.className='entry '+(x.type||'Pending')
    left.textContent=x.type==='Transfer'&&x.wallet&&x.to?route(x):x.name
    sub.textContent=x.day?'Day '+x.day+' · '+(x.to?x.wallet+' → '+x.to:'Bill'):[x.monthOnly?new Date(x.time).toLocaleDateString('en-IN',{month:'short',year:'numeric'})+' · Paid':date(x.time),x.type==='Transfer'?'Transfer':x.wallet,x.type==='Pending'&&'Pending',x.repaid&&"Reimbursement suggested",x.category||(['Transfer','Pending'].includes(x.type)?'':x.fund||'Uncategorised')].filter(Boolean).join(' · ')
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
    if(page==='activity'){
      const text=[x.name,x.category,x.fund,x.wallet,x.to,x.type,x.value/100,x.sender].join(' ').toLowerCase()
      searchRows.push({node:row,text})
    }
    row.append(icon(entryIcon(x)),left,right);row.onclick=()=>edit(x,!!x.day);fragment.append(row)
  }
  if(page==='activity'){
    emptySearch=document.createElement('p')
    emptySearch.hidden=true
    fragment.append(emptySearch)
    filterActivity()
  }
  if(fragment!==$('list'))$('list').append(fragment)
}
let undoTimer
function clearUndo(){
  window.clearTimeout?.(undoTimer)
  $('undoBar').hidden=true
  $('undoDeleteBtn').onclick=null
}
function removeEntry(x,done){
  const details=[x.peer&&'Both sides of this transfer will be deleted.',
    db.items.some(t=>t.link===x.id)&&'The linked bill will return to pending.',
    'Future recurring payments will stay scheduled.'].filter(Boolean)
  if(!confirm(['Delete '+x.name+' · '+money(x.value)+'?',...details].join('\n')))return
  const change=deleteTransaction(db,x.id)
  if(!change)return
  clearUndo()
  done()
  $('undoText').textContent=(x.peer?'Transfer':'Transaction')+' deleted · '+money(x.value)
  $('undoBar').hidden=false
  $('undoDeleteBtn').onclick=()=>{
    clearUndo()
    undoDelete(db,change)
    render()
  }
  undoTimer=window.setTimeout?.(clearUndo,10000)
}
function edit(x,rule=false){
  const pending=x?.type==='Pending'
  const instalment=isInstalment(db,x)
  $('title').textContent=instalment?'Instalment payment':rule?'Monthly bill':pending?'Confirm payment':x?'Edit transaction':'Add transaction'
  $('merchant').value=x?.name||''
  $('amount').value=x?x.value/100:''
  $('dayLabel').hidden=!rule
  $('day').value=x?.day||1
  $('day').required=rule
  $('dateLabel').hidden=rule
  $('when').value=iso(new Date(pending||!x?Date.now():x.time))
  $('when').required=!rule
  $('kindTabs').replaceChildren()
  $('kindTabs').hidden=pending
  const types=rule?['Expense','Transfer']:['Expense','Income','Transfer','Investment']
  if(x&&!rule)types.push('Ignored')
  for(const kind of types){
    const tab=button('kindTabs',kind==='Investment'?'Invest':kind==='Ignored'?'Ignore':kind,()=>{
      $('kind').value=kind
      fields()
    })
    tab.value=kind
  }
  for(const option of $('kind').options)option.hidden=rule&&!['Expense','Transfer'].includes(option.value)
  $('kind').value=rule||pending?(x?.to?'Transfer':'Expense'):x?.type||'Expense'
  $('wallet').value=x?x.wallet||'':primary()
  $('to').value=x?.to||''
  $('fund').value=x?x.fund||'':funds[primary()]||''
  fields()
  $('catLabel').hidden=rule
  $('category').value=x?.category||''
  $('catLabel').open=!!x?.category
  $('actions').replaceChildren()
  function done(){ clearUndo();$('modal').close();render() }
  $('editor').onsubmit=e=>{
    e.preventDefault()
    if($('kind').value==='Transfer'&&((rule||!x)&&(!$('wallet').value||!$('to').value)||$('wallet').value&&$('wallet').value===$('to').value)){
      alert('Choose two different accounts for this transfer.')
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
      rememberPage('plans');page='plans';tab='Monthly'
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
      if(!x){rememberPage('overview');db.items.push(item);selectedDay=section='';cursor=new Date(item.time);cursor.setDate(1);page='overview';tab='All'}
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
  button('actions',pending?(instalment?'Payment sent · add manually':x.to?'Confirm transfer':'Paid · add expense'):x?'Save changes':rule?'Add bill':'Add transaction',null).type='submit'
  if(x&&!rule)button('actions','Delete transaction',()=>removeEntry(x,done)).className='deleteEntry'
  if(rule&&x)button('actions','Stop future bills',()=>{db.rules=db.rules.filter(r=>r!==x);done()})
  if(pending){
    button('actions','Skip',()=>{x.type='Ignored';done()})
    if(!instalment)for(const y of db.items.filter(y=>y.type===(x.to?'Transfer':'Expense')&&(!x.to||(!y.incoming&&y.value===x.value&&y.wallet===x.wallet&&y.to===x.to))&&Math.abs(y.time-x.time)<31*86400000&&!db.items.some(z=>z.link===y.id)).sort((a,b)=>Math.abs(a.value-x.value)-Math.abs(b.value-x.value))){
      button('actions','Link · '+(x.to?route(y):y.name)+' '+money(y.value)+' · '+date(y.time),()=>{x.link=y.id;x.type='Ignored';done()})
    }
  }
  $('entryInfo').textContent=x&&!rule?[x.name,x.sender,x.account&&'••'+x.account,x.matchReason].filter(Boolean).join(' · '):''
  refreshPickers($('editor'))
  $('modal').showModal()
  $('modal').scrollTop=0
}
function syncInbox(){
  if(!db.profile)return
  let msg=window.Inbox?'SMS scanning off in settings':'Browser demo · sample alerts only'
  if(window.Inbox&&db.profile.sms!==false){
    try{
      const raw=Inbox.recent()
      if(raw==='disabled')msg='SMS access off. Tap Scan SMS. If no prompt appears, check Settings → Apps → Pocket → Permissions → SMS.'
      else if(raw==='restricted')msg='Android blocked inbox access. Check Pocket’s SMS permission.'
      else if(raw==='error')msg='Could not read the SMS inbox. Try again after unlocking your phone.'
      else{
        const [count,rows]=JSON.parse(raw)
        const stats={}
        const removed=ingest(db,rows,stats)
        db.lastScan=Date.now()
        msg='Last 30 days · '+count+' SMS · '+rows.length+' with amounts · '+stats.added+' new'
        if(!count)msg+=' · No inbox SMS visible to Pocket.'
        else if(!rows.length)msg+=' · No INR amounts found outside verification messages.'
        if(stats.skipped)msg+=' · '+stats.skipped+' previously processed'
        if(stats.unknown)msg+=' · '+stats.unknown+' unmatched senders'
        if(stats.unparsed)msg+=' · '+stats.unparsed+' filtered or unsupported'
        if(removed)msg+=' · '+removed+' moved to Ignored'
        if(!stats.added&&stats.unknown&&!stats.skipped)msg+='. Check bank names in profile settings.'
      }
    }catch(e){msg='Scan interrupted. Try again or check SMS permissions.'}
  }
  $('status').textContent=msg
  render()
}
$('scan').textContent=window.Inbox?'Scan SMS':'Try sample alerts'
$('scan').prepend(icon('scanIcon'))
$('scan').onclick=()=>{
  if(window.Inbox){
    if(db.profile.sms===false)return alert('Enable SMS in profile settings first.')
    if(!Inbox.permitted()){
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
    const row=document.createElement('button'),label=document.createElement('div'),sub=document.createElement('small'),amount=document.createElement('strong')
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
    row.className='entry credit'
    row.append(icon('card'),label,amount)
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
