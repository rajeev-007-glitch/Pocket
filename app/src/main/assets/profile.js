function validateBackup(data){
  const valid=s=>typeof s==='string'&&!!s.trim()&&s.length<=100
  const day=n=>Number.isInteger(n)&&n>=1&&n<=31
  const cash=x=>Number.isSafeInteger(x.value)&&x.value>=0&&valid(x.id)&&typeof x.name==='string'
  const p=data?.profile
  if(!valid(p?.name)||!Array.isArray(p.accounts)||!p.accounts.length||
    !p.accounts.every(a=>valid(a.name)&&!Object.prototype.hasOwnProperty.call(Object.prototype,a.name)&&valid(a.fund)&&(!a.issue||day(a.issue)&&day(a.due)&&valid(a.bank)))||
    !p.accounts.some(a=>!a.issue&&a.name===p.primary)||
    new Set(p.accounts.map(a=>a.name.toLowerCase())).size!==p.accounts.length||
    (data.deletedIds!==undefined&&(!Array.isArray(data.deletedIds)||!data.deletedIds.every(valid)))||
    !Array.isArray(data.items)||!data.items.every(x=>cash(x)&&Number.isFinite(x.time)&&['Income','Expense','Transfer','Pending','Ignored','Investment'].includes(x.type))||
    !Array.isArray(data.rules)||!data.rules.every(r=>cash(r)&&day(r.day)&&Number.isInteger(r.start)&&r.start>=23000&&r.start<30000&&(!r.dueDay||day(r.dueDay)))||
    !data.cards||typeof data.cards!=='object'||Array.isArray(data.cards)||
    !Object.values(data.cards).every(c=>Number.isFinite(c.after)&&Number.isSafeInteger(c.value)&&valid(c.date)&&valid(c.due)))
    throw Error('Invalid Pocket profile. Nothing changed.')
  return data
}
function renameAccounts(data,names){
  const renamed=v=>names.get(v)||v
  for(const x of [...data.items,...data.rules]){
    if(x.wallet)x.wallet=renamed(x.wallet)
    if(x.to)x.to=renamed(x.to)
  }
  data.cards=Object.fromEntries(Object.entries(data.cards||{}).map(([key,v])=>[renamed(key),v]))
}
if(typeof module!=='undefined')module.exports={validateBackup,renameAccounts}
else startProfile()

function startProfile(){
  let p=db.profile
  const form=$('wizard'),modal=$('setup')
  let step=0,section=null
  function field(parent,title,value='',type='text',optional=false){
    const label=document.createElement('label')
    label.textContent=title
    const el=document.createElement(type==='select'?'select':'input')
    if(type!=='select')el.type=type
    el.required=!optional
    if(type==='number'){el.min=1;el.max=31}
    el.maxLength=64
    el.value=value??''
    label.append(el)
    parent.append(label)
    return el
  }
  function group(id,obj){
    const row=document.createElement('div')
    row.className='group'
    row.source=obj
    $(id).append(row)
    return row
  }
  function remove(row){
    const b=document.createElement('button')
    b.type='button';b.textContent='Remove';b.onclick=()=>row.remove()
    row.append(b)
  }
  function account(a={},card=false){
    const row=group(card?'credit':'banks',a)
    row.titleField=field(row,card?'Card name':'Bank name',a.name)
    if(!card)bankField(row.titleField,'Choose a bank')
    row.purpose=field(row,'Default purpose',a.fund||'General')
    if(card){
      row.bank=field(row,'Issuer',a.bank)
      bankField(row.bank,'Card issuer')
      const pair=document.createElement('div')
      pair.className='pair';row.append(pair)
      row.issue=field(pair,'Statement day',a.issue,'number')
      row.due=field(pair,'Due day',a.due,'number')
    }
    remove(row)
  }
  const rows=id=>Array.from($(id).children)
  const accounts=()=>[...rows('banks'),...rows('credit')].map(r=>({
    name:r.titleField.value.trim(),fund:r.purpose.value.trim(),
    ...(r.issue?{bank:r.bank.value.trim(),issue:+r.issue.value,due:+r.due.value}:{})
  }))
  function choices(el,names,selected,blank){
    el.replaceChildren()
    if(blank)el.add(new Option(blank,''))
    for(const n of names)el.add(new Option(n,n))
    const current=names.includes(selected)?selected:renames().get(selected)
    if(names.includes(current))el.value=current
  }
  function rule(r={}){
    const row=group('recurring',r)
    row.titleField=field(row,'Name',r.name)
    row.amount=field(row,'Amount in ₹',r.value?r.value/100:'','number')
    row.amount.removeAttribute('max');row.amount.min=.01;row.amount.step=.01
    row.day=field(row,'Payment day',r.day||1,'number')
    row.from=field(row,'From','','select',true)
    row.to=field(row,'To','','select',true)
    if(r.firstNumber){
      row.deadline=field(row,'Due day',r.dueDay,'number')
      row.term=field(row,'Review foreclosure after instalment',r.term||24,'number')
      row.term.max=600
    }
    remove(row)
    refresh()
  }
  function renames(){
    return new Map([...rows('banks'),...rows('credit')].filter(r=>r.source.name).map(r=>[r.source.name,r.titleField.value.trim()]))
  }
  function refresh(){
    const ac=accounts(),banks=ac.filter(a=>!a.issue).map(a=>a.name)
    choices($('mainBank'),banks,$('mainBank').value||p?.primary)
    choices($('posBank'),banks,$('posBank').options.length?$('posBank').value:p?.pos,'None')
    for(const r of rows('recurring')){
      for(const key of ['from','to']){
        const el=r[key]
        const previous=el.options.length?el.value:r.source[key==='from'?'wallet':'to']
        choices(el,ac.map(a=>a.name),previous,key==='from'?'Unassigned':'Expense')
      }
    }
  }
  function show(n){
    step=n
    Array.from(form.querySelectorAll('fieldset')).forEach((f,i)=>{f.hidden=f.disabled=i!==n})
    $('progress').style.setProperty('--step',((n+1)*25)+'%')
    $('progress').textContent='Step '+(n+1)+' of 4'
    $('nextStep').textContent=section!==null?'Save changes':n===3?'Save profile':'Continue'
    $('progress').hidden=section!==null
    $('backStep').hidden=section!==null
    $('backStep').disabled=!n
    $('feedback').textContent=''
    refresh()
    refreshPickers(form)
    modal.scrollTop=0
  }
  function open(target=null){
    section=target
    for(const id of ['banks','credit','recurring'])$(id).replaceChildren()
    $('mainBank').replaceChildren();$('posBank').replaceChildren()
    $('profileName').value=p?.name||''
    $('smsOpt').checked=!!p&&p.sms!==false
    for(const a of p?.accounts||[{}])account(a,!!a.issue)
    for(const r of db.rules)rule(r)
    $('closeSetup').hidden=!p
    $('exportFile').hidden=!p||!!(window.Cloud&&!Cloud.exportFile)
    $('connect').hidden=!p
    const backup=target===4
    $('greeting').textContent=backup?'Backup & restore':p?'Settings':'Welcome to Pocket'
    $('backupPanel').hidden=p&&!backup
    $('backupPanel').open=backup
    $('wizard').hidden=backup
    $('intro').hidden=!!p
    $('intro').textContent=p?'Edit your accounts, bills and preferences.':'Start fresh or restore a saved profile.'
    show(backup?0:target??0);modal.showModal()
    if(window.Cloud)Cloud.status()
  }
  ;['accountsMenu','cardsMenu','rulesMenu','trackingMenu','backupMenu'].forEach((id,index)=>{
    $(id).onclick=()=>open(index)
  })
  window.backFromSetup=()=>{
    if(p){modal.close();return true}
    if($('backupPanel').open){$('backupPanel').open=false;return true}
    if(step){show(step-1);return true}
    return false
  }
  modal.oncancel=e=>{if(!p){e.preventDefault();window.backFromSetup()}}
  $('closeSetup').onclick=()=>modal.close()
  $('backStep').onclick=()=>show(step-1)
  $('addBank').onclick=()=>account()
  $('addCard').onclick=()=>account({},true)
  $('addRule').onclick=()=>{rule();refreshPickers(form)}
  function report(message){
    $('feedback').textContent=message
    $('feedback').scrollIntoView?.({block:'nearest'})
  }
  form.onsubmit=e=>{
    e.preventDefault()
    try{submitStep()}catch(err){report('Could not save profile. '+err.message)}
  }
  function submitStep(){
    const list=accounts()
    if(list.some(a=>a.issue&&!a.bank))return report('Choose the issuing bank for each card.')
    if(!rows('banks').length||new Set(list.map(a=>a.name.toLowerCase())).size!==list.length||list.some(a=>!a.name||!a.fund))
      return report('Use distinct names and include at least one bank.')
    if(section===0||section===1){
      const removed=p.accounts.filter(a=>![...rows('banks'),...rows('credit')].some(r=>r.source===a))
      if(removed.some(a=>db.rules.some(r=>r.wallet===a.name||r.to===a.name)))return report('Change recurring payments that use this account before removing it.')
      refresh()
    }
    if(step===2&&rows('recurring').some(r=>r.to.value&&(!r.from.value||r.from.value===r.to.value)))
      return report('Select two different accounts for transfers.')
    if(section===null&&step<3)return show(step+1)
    const next=JSON.parse(JSON.stringify(db))
    renameAccounts(next,renames())
    next.profile={name:$('profileName').value.trim(),accounts:list,primary:$('mainBank').value,pos:$('posBank').value,sms:$('smsOpt').checked}
    next.cards||={}
    next.rules=rows('recurring').map((r,i)=>({...r.source,id:r.source.id||'rule'+Date.now()+'-'+i,
      start:r.source.start??month(new Date()),name:r.titleField.value.trim(),value:Math.round(+r.amount.value*100),
      day:+r.day.value,wallet:r.from.value,to:r.to.value,...(r.term?{dueDay:+r.deadline.value,term:+r.term.value}:{})}))
    save(next)
  }
  function save(data){
    try{
      validateBackup(data)
      const record=JSON.stringify(data)
      localStorage.pocket=record
      if(localStorage.pocket!==record)throw Error('Storage did not retain the profile.')
      clearUndo()
      db=data
      p=db.profile
      if(section===null||section===4){
        historyPages.length=0
        page='overview';tab='All';$('search').value=''
      }
      dashboard()
      modal.close()
      if($('preferences').open)$('preferences').close()
      $('status').textContent='Profile saved · '+$('status').textContent
    }catch(e){report('Could not finish saving. '+e.message)}
  }
  window.receiveBackup=(raw,stamp)=>{
    try{
      const data=validateBackup(JSON.parse(raw))
      if(!confirm('Restore '+data.profile.name+' with '+data.items.length+' entries? This replaces local data and turns off daily backups until you reconnect.'))return
      if(window.Cloud)Cloud.stop()
      data.profile.sms=false
      if(stamp)data.restoredThrough=stamp
      save(data)
    }catch(e){$('feedback').textContent='Invalid backup. Nothing restored.'}
  }
  $('importFile').onclick=()=>window.Cloud?Cloud.pickFile():$('file').click()
  $('file').onchange=async()=>{const f=$('file').files[0];if(f)receiveBackup(await f.text())}
  $('exportFile').onclick=()=>{
    if(window.Cloud&&Cloud.exportFile)return Cloud.exportFile()
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([localStorage.pocket],{type:'application/json'}))
    a.download='Pocket.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
  }
  window.cloudMessage=msg=>{$('cloudState').textContent=msg}
  if(window.Cloud){
    $('cloudButtons').hidden=!Cloud.begin
    $('connect').onclick=()=>Cloud.begin(false)
    $('restore').onclick=()=>Cloud.begin(true)
    $('disable').onclick=()=>Cloud.stop()
  }
  if(!p)open()
  else dashboard()
  function dashboard(){
    loadAccounts()
    const initial=Array.from(p.name.trim())[0]?.toUpperCase()||'P'
    $('settings').textContent=$('menuInitial').textContent=initial
    $('settings').setAttribute('aria-label',p.name+' · Settings')
    $('menuName').textContent=p.name
    const banks=p.accounts.filter(a=>!a.issue).length,cards=cardsForProfile().length
    $('accountCount').textContent=banks+' bank account'+(banks===1?'':'s')+' · '+cards+' credit card'+(cards===1?'':'s')
    syncInbox()
  }
}
