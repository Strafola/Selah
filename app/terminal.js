'use strict'
;(()=>{
const $=id=>document.getElementById(id),dialog=$('dialog'),page=$('page'),body=document.body
const {label,valid,reference,parse,colors,adjacent,fold}=Selah
const P=SelahPlan, progress=Selah.progress, plan=progress.plan
// An explicit verse link wins. A hash written by this reader is just its last location.
const directLink = valid(location.hash.slice(1).replaceAll('-',':')) &&
  (!Selah.place.saved || history.state?.selahVerse !== location.hash)
const esc=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const button=(cmd,content,id='',cls='',attributes='')=>`<button class="${cls}" data-cmd="${cmd}" data-id="${esc(id)}" ${attributes}>${content}</button>`
const row=(cmd,content,hint='',id='')=>button(cmd,`<span>${content}</span><small>${esc(hint)}</small>`,id,'row')
const anchor=(url,title)=>`<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(title)}</a>`
const small=matchMedia('(max-width:1120px)'),phone=matchMedia('(max-width:750px)')
let stored=true
function read(k,def){
  try{return JSON.parse(localStorage.getItem('selah-terminal.'+k))??def}catch{stored=false;return def}
}
function write(k,value){
  try{localStorage.setItem('selah-terminal.'+k,JSON.stringify(value));stored=true}
  catch{stored=false;say('Browser storage full or unavailable. Export your notes.')}
}
// Save this once before the first new reader visit creates a location.
const keyboardPreference=read('keyboard',null)
function setKeyboardMode(value){
  body.classList.toggle('keyboardMode',value)
  write('keyboard',value)
}
if(keyboardPreference===null)setKeyboardMode(valid(progress.previousLocation))
else body.classList.toggle('keyboardMode',keyboardPreference===true)
const historyRows=read('recent',[])
const collection=Selah.collection
let marks=collection.marks,recent=Array.isArray(historyRows)?historyRows.filter(valid).slice(0,50):[]
let size=Math.min(26,Math.max(14,Number(read('size',21))||21)),alpha=!!read('alpha',false)
const hash=()=>location.hash.slice(1).replaceAll('-',':')
let [book,ch,v=1]=parse([hash(),read('location',''),'43:1:1'].find(valid))
let pane='text',pickBook=book,pickCh=ch,order=[],popup='',popupIndex=-1
const lookup=(items,id)=>items.find(m=>m.id===id)
let version=lookup(VERSIONS,read('version','AKJV'))?.id||'AKJV'
let author=lookup(AUTHORS,read('author',''))?.id||AUTHORS[0].id
let second='',bible=null,parallel=null,commentary=null,commentError='',rows=[],requestNumber=0,commentRequest=0
let query='',lastFind='',matches=[],busy=false,notice='',playing=false
const key=()=>[book,ch,v].join(':'), chapter=()=>book+':'+ch, active=()=>marks[key()]||{}
const numbers=()=>rows.length?rows.map(r=>r.n):Array.from({length:Selah.length(book,ch)},(_,i)=>i+1)
function citation(n,edition=version){
  const text=edition===version?rows[n-1]?.text:rows[n-1]?.parallel
  return text?label(chapter()+':'+n)+' ('+edition+')\n'+text:''
}
const peak=()=>rows.length||Selah.length(book,ch)

// A citation can cross a section boundary. Keep it separate from the saved reading unit.
const unitChoices=$('readingUnit').querySelectorAll('input')
let paperPassage=null
const readingRange=()=>paperPassage?.range||P.range(plan,book,ch,v)
let lastRead=null
function readingControls(){
  const [,,start,end]=readingRange()
  const section=plan.unit==='section'
  const reference=paperPassage||section?label(chapter()+':'+start)+(start===end?'':'–'+end):label(chapter())
  // Keep the exact paper or saved passage until the reader chooses a unit.
  for(const choice of unitChoices)choice.checked=!paperPassage&&choice.value===plan.unit
  Selah.promises.context(paperPassage?.saved?null:paperPassage,key())
  $('heading').textContent=reference+' · '+version+(second?' / '+second:'')
  for(const [cmd,name] of [['prev','Previous'],['next','Next']]){
    const control=document.querySelector('#text [data-cmd="'+cmd+'"]')
    control.title=name+(section?' section':' chapter')
    control.setAttribute('aria-label',control.title)
  }
  const read=plan.chapters[chapter()]||[]
  const count=Selah.length(book,ch)
  const complete=read.filter(n=>n>=start&&n<=end).length===end-start+1
  $('readProgress').textContent=progress.temporary?'Temporary progress':(read.length===count?'✓ ':'')+read.length+'/'+count+' read'
  $('readProgress').classList.toggle('complete',!progress.temporary&&read.length===count)
  $('markRead').hidden=complete
  $('markRead').disabled=busy||!bible
  $('undoRead').hidden=!lastRead
  $('nextUnread').hidden=!complete
  if(complete){
    const next=P.nextUnread(plan,book,ch,end)
    $('nextUnread').disabled=!next
    $('nextUnread').textContent=next?'Next: '+label(next)+' →':'All read'
    $('nextUnread').title=next?'Next unread verse · '+label(next):'Every chapter is read'
  }
  $('saveRange').textContent=collection.has(readingRange())?'✓ Saved':'+ Save'
}
function stepReading(delta){
  const [,,start,end]=readingRange()
  if(delta>0&&end<Selah.length(book,ch))return go(chapter()+':'+(end+1))
  if(delta<0&&start>1)return go(chapter()+':'+P.range(plan,book,ch,start-1)[2])
  const target=adjacent(book,ch,delta)
  if(!target)return say(delta>0?'End of Revelation':'Start of Genesis')
  const [b,c]=parse(target)
  const verse=delta<0?P.range(plan,b,c,Selah.length(b,c))[2]:1
  go(target+':'+verse)
}
$('readingUnit').onchange=e=>{
  stopAudio()
  lastRead=null
  paperPassage=null
  plan.unit=e.target.value
  progress.save()
  renderPage()
}
$('saveRange').onclick=()=>{
  collection.toggle(readingRange())
}

$('markRead').onclick=()=>{
  if(busy||!bible||$('markRead').hidden)return
  lastRead=P.mark(plan,[readingRange()])
  if(!lastRead)return
  progress.complete(lastRead,page)
  books()
  readingControls()
  $('readProgress').focus({preventScroll:true})
}
$('undoRead').onclick=e=>{
  if(!lastRead||e.detail>1)return
  progress.undo(lastRead)
  lastRead=null
  books()
  readingControls()
  $('markRead').focus({preventScroll:true})
}
$('nextUnread').onclick=e=>{if(e.detail<2)go(P.nextUnread(plan,book,ch,readingRange()[3]))}
document.addEventListener('selah-progress',()=>{
  lastRead=null
  if(!body.classList.contains('on-break')){books();renderPage(false)}
})

let messageTimer
function say(text){
  if(dialog.open){$('feedback').textContent=text;return}
  clearTimeout(messageTimer);$('message').textContent=text
  $('message').classList.add('feedback')
  messageTimer=setTimeout(status,3500)
}
function status(){
  $('message').classList.remove('feedback')
  $('message').textContent=stored?'':'Storage unavailable'
  $('where').textContent=label(key())
  $('verseNo').textContent=`v.${v}/${peak()}`
  $('mark').textContent=active().bookmark?'Bookmarked':'Bookmark'
  $('highlightBtn').setAttribute('aria-pressed',String(!!active().highlight))
  $('mark').style.color=active().bookmark?'var(--number)':''
  $('version').textContent=version+' ▾'
  $('edition').textContent=lookup(VERSIONS,version).name
  $('voice').textContent=playing?'Stop':'Listen'
  $('compare').textContent=second?'Single':'Compare'
  $('compare').dataset.cmd=second?'single':'compare'
  updateTitle()
}
function updateTitle(){
  if(body.classList.contains('on-break'))return
  const due=$('reminders').dataset.mode==='due'
  document.title=(due?'Reading ready':label(key())+' · '+version)+' · Selah'
}

function focus(name){
  if(phone.matches&&['books','chapters'].includes(name))name='text'
  pane=name
  for(const el of document.querySelectorAll('main>.pane'))el.classList.toggle('active',el.id===pane)
  status()
}
function savePosition(replace=true){
  write('location',key())
  const value='#'+key().replaceAll(':','-')
  if(location.hash!==value)try{history[replace?'replaceState':'pushState']({selahVerse:value},'',value)}catch{/* Local file viewers can disable history writes. */}
}
function remember(){
  recent=[key(),...recent.filter(k=>k.split(':').slice(0,2).join(':')!==chapter())].slice(0,50)
  write('recent',recent)
}
const groupTitle=b=>b===44?'History':b===66?'Prophecy':P.groupOf(b).name
function books(){
  order=BOOKS.map((_,i)=>i+1)
  if(alpha)order.sort((a,b)=>BOOKS[a-1].localeCompare(BOOKS[b-1]))
  $('bookList').innerHTML=order.map(b=>{
    const group=P.groupOf(b)
    const name=groupTitle(b)
    const heading=!alpha&&group.books[0]===b?'<h3>'+name+'</h3>':''
    const count=COUNTS[b-1].length
    const done=!P.firstUnread(plan,b)
    const status=done?'<span class="doneMark" aria-label="Complete">✓</span>':'<span>'+count+'</span>'
    return heading+button('book',esc(BOOKS[b-1])+status,b,b===pickBook?'current':'',
      'title="'+group.name+' · '+(done?'Complete':count+' chapters')+'"')
  }).join('')
  const list=$('bookList'),chosen=list.querySelector('.current')
  if(chosen){
    const y=chosen.getBoundingClientRect().top-list.getBoundingClientRect().top
    if(y<0||y>list.clientHeight-chosen.offsetHeight)chosen.scrollIntoView({block:pane==='books'?'nearest':'center'})
  }
  chapters()
}
function paintShelf(){
  const query=$('shelfSearch').value.trim().toLowerCase(), filter=$('shelfFilter').value
  let total=0, read=0
  function bookRow(b){
    const name=BOOKS[b-1], chapters=COUNTS[b-1]
    let done=0, started=false
    chapters.forEach((count,i)=>{
      const verses=plan.chapters[b+':'+(i+1)]?.length || 0
      if(verses)started=true
      if(verses===count)done++
    })
    const count=chapters.length, complete=done===count
    total+=count
    read+=done
    if(!name.toLowerCase().includes(query))return ''
    const status=complete?'finished':started?'started':'unread'
    if(filter!=='all' && filter!==(b<40?'old':'new') && filter!==status)return ''
    const target=P.firstUnread(plan,b)||b+':1:1'
    const progress=done+' of '+count+(count===1?' chapter':' chapters')+' read'
    const info=esc(name+': '+progress)
    const resume=started&&!complete?'Continue at '+target.split(':').slice(1).join(':'):''
    const content='<span class="bookName">'+esc(name)+'</span>'+
      '<span class="bookPlace'+(complete?' doneMark':'')+'">'+(complete?'✓':resume)+'</span>'+
      '<span class="bookTrack"></span><span class="bookCount">'+done+' / '+count+'</span>'
    return button('openBook',content,target,'spine',
      'data-book="'+b+'" data-tip="'+info+'" aria-label="'+info+(resume?', '+resume:'')+'" style="--fill:'+done/count*100+'%"')
  }
  function testament(title,groups){
    const sections=groups.map(({books})=>{
      const rows=books.map(bookRow).join('')
      return rows?'<section class="shelfGroup"><h3>'+groupTitle(books[0])+'</h3>'+rows+'</section>':''
    }).join('')
    return sections?'<div class="testament"><h2>'+title+'</h2>'+sections+'</div>':''
  }
  const rows=testament('Old Testament',P.groups.filter(g=>g.books[0]<40))+
    testament('New Testament',P.groups.filter(g=>g.books[0]>=40))
  $('shelfTotal').textContent=read.toLocaleString('en-US')+' of '+total.toLocaleString('en-US')+' chapters read'
  $('shelfBooks').innerHTML=rows
  $('shelfEmpty').hidden=!!rows
}
function filterShelf(){
  paintShelf()
  $('bookshelf').scrollTop=0
}
$('shelfSearch').oninput=filterShelf
$('shelfFilter').onchange=filterShelf
$('shelfSearch').onkeydown=e=>{
  if(e.key==='Enter')$('shelfBooks').querySelector('.spine')?.click()
}
$('showBooks').onclick=()=>{
  $('shelfSearch').value=''
  $('shelfFilter').value='all'
  filterShelf()
  $('shelfSearch').focus()
}
function chapterButton(b,c,grid=false){
  const ref=b+':'+c, n=plan.chapters[ref]?.length||0
  const done=n===Selah.length(b,c)
  const info=BOOKS[b-1]+' chapter '+c+(done?' · Read':n?' · '+n+' verses read':'')
  const selected=b===pickBook&&c===pickCh
  return button(grid?'go':'chapter',c,grid?ref:c,selected?(grid?'chosen':'current'):'',
    'aria-label="'+esc(info)+'" title="'+esc(info)+'" data-progress="'+(done?'done':n?'partial':'')+'"')
}
function chapters(){
  $('chapList').innerHTML=COUNTS[pickBook-1].map((_,i)=>chapterButton(pickBook,i+1)).join('')
  $('chapList').querySelector('.current')?.scrollIntoView({block:'nearest'})
}
// Resizing the window or opening the shortcut row can hide the selected chapter.
const keepSelectionVisible=new ResizeObserver(entries=>{
  for(const {target:list} of entries){
    if(!list.clientHeight)continue
    const current=list.querySelector('.current')
    if(!current)continue
    const row=current.getBoundingClientRect(),bounds=list.getBoundingClientRect()
    if(row.top<bounds.top)list.scrollTop+=row.top-bounds.top
    else if(row.bottom>bounds.bottom)list.scrollTop+=row.bottom-bounds.bottom
  }
})
for(const id of ['bookList','chapList'])keepSelectionVisible.observe($(id))
function authorBox(){
  modal('authors','Choose commentary',AUTHORS.map(m=>button('setAuthor',
    `<span>${esc(m.name)}<small>${esc(m.description)}</small></span><b>${m.id===author?'✓':''}</b>`,m.id,'row option')).join(''))
}
const entries=()=>commentary?.[chapter()]||[]
const currentComment=()=>Selah.commentFor(entries(),v)
const coverage=([lo,hi])=>!lo?'Chapter overview':lo===hi?'Verse '+lo:'Verses '+lo+'–'+hi
function paintComment(){
  const name=lookup(AUTHORS,author).name
  $('author').textContent=name.split(' ').at(-1)+' ▾'
  const item=currentComment()
  const excerpt=$('excerpt'),links=$('commentLinks')
  excerpt.disabled=!item
  excerpt.textContent=commentError||(!commentary?'Loading '+name+'…':item?item[2]:
    author==='burkitt'&&book<40?'Burkitt covers the New Testament.':'No entry for this verse.')
  links.innerHTML=commentError?button('setAuthor','Retry',author):
    !commentary?'':(item?'<span>'+coverage(item)+'</span>'+button('comment','Read more'):
      (entries().length?button('comment','Chapter entries'):'')+button('authors','Choose another'))
}
async function loadAuthor(id){
  const seq=++commentRequest
  author=id;commentary=null;commentError='';paintComment()
  try{
    const data=await Selah.module(id)
    if(seq!==commentRequest)return
    commentary=data;write('author',author)
  }catch(err){if(seq===commentRequest)commentError=err.message}
  paintComment()
  if(popup==='comment')fullComment()
}
function fullComment(){
  const group=entries(),item=currentComment()
  let content='<div class="pair authorTabs">'+AUTHORS.map(m=>button('readAuthor',esc(m.name.split(' ').at(-1)),m.id,author===m.id?'selected':'')).join('')+'</div>'
  content+='<h3>'+esc(lookup(AUTHORS,author).name)+' · '+esc(lookup(AUTHORS,author).description)+'</h3>'
  if(!commentary)content+='<p>'+esc(commentError||'Loading commentary…')+'</p>'
  else if(!group.length)content+='<p>No entry for this chapter. Choose a different author above.</p>'
  else {
    if(!item)content+='<p>No entry covers this verse. Other entries for the chapter follow.</p>'
    const ordered=item?[item,...group.filter(e=>e!==item)]:group
    content+=ordered.map(entry=>{
      const [lo,,value]=entry,dest=chapter()+':'+lo
      return '<article><h2>'+coverage(entry)+(lo&&valid(dest)?button('go',label(dest),dest):'')+'</h2><div>'+esc(value)+'</div></article>'
    }).join('')
  }
  modal('comment','Commentary · '+label(key()),content)
}
function readAuthor(id){
  loadAuthor(id);fullComment()
}

function study(){
  if(document.activeElement!==$('note'))$('studyScroll').scrollTop=0
  paintComment()
  $('studyTitle').textContent=label(key())
  $('note').value=active().note||''
  $('saved').textContent=active().note&&stored?'Saved':''
  $('nearby').innerHTML='<h3>Recent passages</h3>'+recent.filter(id=>!id.startsWith(chapter()+':')).slice(0,5).map(id=>button('go',label(id),id)).join('')+(!recent.slice(1).length?'<div class="blurb">Your next chapter will appear here.</div>':'')
}
function toggleStudy(show){
  const on=$('study').offsetWidth>0
  show??=!on
  body.classList.remove('zen')
  body.classList.toggle('noStudy',!show)
  body.classList.toggle('showStudy',show&&small.matches)
  if(!show)focus('text')
  if(show)study()
}
function change(prop,value){
  return collection.setMark(key(),prop,value)
}
// Keep the editor on the same verse while the reader writes.
$('note').onfocus=stopAudio
$('note').oninput=e=>{
  const s=e.target.value
  change('note',s.trim()?s:'')
}
document.addEventListener('selah-saved',e=>{
  marks=collection.marks
  if(body.classList.contains('on-break'))return
  if(e.detail==='note'){
    const symbol=page.querySelector('.chosen em')
    if(symbol)symbol.textContent=verseSymbols(active())
    $('saved').textContent=collection.temporary?'Unsaved':active().note?'Saved':''
  }else if(e.detail==='highlight'||e.detail==='bookmark'){
    // Keep the verse under the pointer, even if the selection is offscreen.
    for(const el of page.querySelectorAll('.line')){
      const mark=marks[chapter()+':'+el.dataset.id]||{}
      const color=mark.highlight||''
      const symbol=el.querySelector('em'),text=verseSymbols(mark)
      if(symbol.textContent!==text)symbol.textContent=text
      if(el.dataset.color!==color){
        el.dataset.color=color
        el.nextElementSibling.setAttribute('aria-pressed',String(!!color))
      }
    }
    status()
  }else if(e.detail==='passages')readingControls()
  else {
    if(document.activeElement!==$('note'))study()
    renderPage(false);status()
  }
  if(collection.temporary)say('Storage unavailable. Saved items are temporary.')
})
function close(){
  hidePicker()
  matches=[]
  if(dialog.open)dialog.close()
  popup='';$('content').replaceChildren();$('feedback').textContent=''
}
function modal(type,title,html,autofocus){
  hidePicker()
  popup=type;popupIndex=-1;dialog.dataset.kind=type
  $('title').textContent=title
  $('content').innerHTML=html;$('feedback').textContent=''
  if(!dialog.open)dialog.showModal()
  $('content').scrollTop=0
  ;(autofocus?$(autofocus):$('content').querySelector('button')||dialog.querySelector('button'))?.focus({preventScroll:true})
}
dialog.oncancel=e=>{e.preventDefault();close()}
dialog.onclick=e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}}
function versions(compare=false){
  const key=compare?second:version
  const choices=VERSIONS.filter(m=>!compare||m.id!==version)
  const content=(compare&&second?row('single','Read '+version+' only','Close comparison'):'')+
    choices.map(m=>button(compare?'pair':'setVersion',
      `<b>${esc(m.id)}</b><span>${esc(m.name)}<small>${esc(m.description)}</small></span><i>${key===m.id?'✓':''}</i>`,
      m.id,'row option'+(key===m.id?' selected':''))).join('')
  modal('versions',compare?'Compare '+version+' with…':'Bible versions · '+VERSIONS.length,content)
}
async function loadVersions(id,other=''){
  const serial=++requestNumber
  stopAudio()
  Selah.listen.prepare(null)
  busy=true;notice='';status();readingControls()
  if(!bible)renderPage()
  else say('Opening '+[id,other].filter(Boolean).join(' / ')+'…')
  try{
    const [data,compare]=await Promise.all([Selah.module(id),other?Selah.module(other):null])
    if(serial!==requestNumber)return
    version=id;second=other;bible=data;parallel=compare
    write('version',id);lastFind='';matches=[]
  }catch(err){
    if(serial!==requestNumber)return
    if(bible){
      busy=false;status();readingControls();say(err.message);return
    }
    notice=err.message
  }
  busy=false;reloadRows();focus('text');study();renderPage()
}
function reloadRows(){
  rows=bible?Selah.chapterRows(book,ch,bible,parallel,v):[]
}
function go(id,push=true,passage=null){
  if(!valid(id))return
  paperPassage=passage
  close();stopAudio()
  lastRead=null
  const [b,c,verse]=parse(id)
  const dest=verse?id:P.firstUnread(plan,b,c)||id
  ;[book,ch,v=1]=parse(dest)
  if(phone.matches)toggleStudy(false)
  pickBook=book;pickCh=ch
  reloadRows();remember();books();study();focus('text')
  savePosition(!push);renderPage()
}
function choose(n,fromVoice=false){
  if(!numbers().includes(n))return
  if(!fromVoice)stopAudio()
  const [,,start,end]=readingRange()
  const moved=n<start||n>end
  if(moved){lastRead=null;paperPassage=null}
  v=n;savePosition();remember();status();study();renderPage(moved)
}
function phrase(str,id,n){
  return str?Selah.place.verse(str,id,chapter()+':'+n):'<span class="missing">No separate verse in '+esc(id)+'</span>'
}
function verseSymbols(mark){
  return (mark.bookmark?'*':'')+(mark.note?'⁺':'')
}
function renderPage(reposition=true){
  hidePicker()
  lastHighlight=''
  if(reposition)pointerVerse=false
  readingControls()
  const [,,start,end]=readingRange()
  if(!playing && !busy && !body.classList.contains('on-break')){
    Selah.listen.prepare(rows.find(r=>r.n>=v && r.n<=end && r.text?.trim()))
  }
  const scroll=page.scrollTop
  $('columns').hidden=!second
  page.classList.toggle('parallel',!!second)
  $('columns').innerHTML=second?button('versions',version+' ▾')+button('swap','Swap')+button('compare',second+' ▾'):''
  if(notice)page.innerHTML='<div class="blurb">'+esc(notice)+'</div><div class="pair">'+button('reload','Retry')+button('versions','Choose version')+'</div>'
  else if(!bible)page.innerHTML='<div class="blurb">Opening '+esc(version)+'…</div>'
  // Keep the full chapter indexed for search, comparison, notes and direct verse links.
  // Some legacy references (3 John 1:15) address a slot beyond the KJV count.
  else page.innerHTML=rows.slice(start-1,Math.max(end,v)).map(r=>{
    const mark=marks[chapter()+':'+r.n]||{}
    const col=(str,id)=>`<span class="phrase"><small>${esc(id)}</small>${phrase(str,id,r.n)}</span>`
    const lineButton=button('select',`<span class="n"${version==='BSB'?'':' data-modern="'+chapter()+':'+r.n+'"'}>${r.n}</span>${col(r.text,version)}${second?col(r.parallel,second):''}<em>${verseSymbols(mark)}</em>`,
      r.n,'line'+(r.n===v?' chosen':''),`data-color="${mark.highlight||''}" aria-pressed="${r.n===v}"`)
    const name='Highlight '+label(chapter()+':'+r.n)
    const tool=button('color',penIcon,r.n,'versePen',`aria-label="${name}" aria-pressed="${!!mark.highlight}" title="${name}"`)
    return '<div class="verseRow">'+lineButton+tool+'</div>'
  }).join('')
  const chosen=page.querySelector('.chosen')
  page.scrollTop=reposition?0:scroll
  if(chosen){
    const rect=chosen.getBoundingClientRect(),bounds=page.getBoundingClientRect()
    if(reposition&&rect.bottom>bounds.bottom)page.scrollTop+=rect.top-bounds.top-page.clientHeight*.22
    else if(rect.top<bounds.top||rect.height>bounds.height&&rect.bottom>bounds.bottom)page.scrollTop+=rect.top-bounds.top
    else if(rect.bottom>bounds.bottom)page.scrollTop+=rect.bottom-bounds.bottom+6
    if(reposition && Selah.place.marked(chosen)){
      document.fonts.ready.then(()=>{if(chosen.isConnected)Selah.place.reveal(page,chosen)})
    }
  }
}

function gotoBox(){
  modal('goto','Go to reference',`<input id="jumpBox" placeholder="John 3:16, Ps 23, :find hope" aria-label="Reference or command" autocomplete="off"><div id="choices"></div>`,'jumpBox')
  const update=()=>{
    const q=$('jumpBox').value.trim().replace(/^:/,'').trim()
    const dest=reference(q,book)
    const cmd=commands().find(([name])=>q===name)
    let html=dest?row('go',label(dest),'Open',dest):''
    if(cmd)html+=row(cmd[0],cmd[1],cmd[2])
    if(q.startsWith('find '))html+=row('find',esc(q.slice(5)),'Search '+version,q.slice(5))
    if(!html&&q){
      const match=Selah.findBook(q)
      for(const [i,name] of BOOKS.entries())if(i+1===match||fold(name).includes(fold(q)))html+=row('pick',name,COUNTS[i].length+' ch',i+1)
    }
    if(!q)html='<h3>Browse</h3>'+row('pick',BOOKS[book-1],'Chapters',book)+row('allbooks','All books','66')+'<h3>Recent</h3>'+recent.slice(0,5).map(id=>row('go',label(id),version,id)).join('')
    $('choices').innerHTML=html||'<p>Check the book, chapter and verse.</p>'
    popupIndex=-1
  }
  $('jumpBox').oninput=update;update()
}
function pick(bookId){
  const isBook=bookId>0
  modal('pick',isBook?BOOKS[bookId-1]:'Books',isBook?'<div class="numbers">'+COUNTS[bookId-1].map((_,i)=>chapterButton(bookId,i+1,true)).join('')+'</div>'+row('allbooks','All books',''):BOOKS.map((title,i)=>row('pick',title,COUNTS[i].length,i+1)).join(''))
}
function verseBox(){
  modal('verse',label(chapter()),'<div class="numbers">'+numbers().map(n=>button('select',n,n,n===v?'chosen':'')).join('')+'</div>')
  dialog.querySelector('.chosen')?.scrollIntoView({block:'nearest'})
}
function stepVerse(delta,from=v){
  const ns=numbers(),i=ns.indexOf(from)
  if(ns[i+delta])choose(ns[i+delta])
  else {
    if(from!==v)choose(from)
    say(delta===1?'End of chapter · Page Down for next':'Start of chapter · Page Up for previous')
  }
}
function chapterFind(delta=1,include=false){
  if(!lastFind||!rows.length)return searchBox(true)
  const idx=rows.findIndex(r=>r.n===v), match=Selah.matcher(lastFind)
  const found=rows.filter(r=>match.test(r.text))
  const hit=Array.from({length:rows.length},(_,i)=>rows[(idx+delta*(i+(include?0:1))+rows.length)%rows.length]).find(r=>found.includes(r))
  if(!hit)return say('No matches in this chapter')
  choose(hit.n);say('Match '+(found.indexOf(hit)+1)+' of '+found.length+(singleKeys?' · n for next, Shift+N for previous':''))
}
function searchBox(local=false,prefill=''){
  if(!bible)return say('Open a Bible version to search')
  const bookOptions=(from,to)=>BOOKS.slice(from,to).map((name,i)=>`<option value="${from+i+1}">${esc(name)}</option>`).join('')
  modal('search','Search '+version,
    `<form id="findForm">
      <input id="q" maxlength="200" required autocomplete="off" aria-label="Search ${version}" value="${esc(prefill||query)}" placeholder="Reference, words or &quot;exact phrase&quot;">
      <label>Search in
        <select id="scope">
          <option value="all">All books</option>
          <option value="ot">Old Testament</option>
          <option value="nt">New Testament</option>
          <option value="here">This chapter · ${esc(label(chapter()))}</option>
          <optgroup label="Old Testament books">${bookOptions(0,39)}</optgroup>
          <optgroup label="New Testament books">${bookOptions(39)}</optgroup>
        </select>
      </label>
      <label hidden>Chapter<select id="searchChapter"></select></label>
      <button type="submit" class="primary">Search ${version}</button>
    </form><div id="results" role="region" aria-label="Search results"></div>`,'q')
  const form=$('findForm'), input=$('q'), scope=$('scope'), chapterChoice=$('searchChapter'), results=$('results')
  scope.value=local?'here':'all'
  input.select()
  const clearResults=()=>{
    matches=[]
    results.replaceChildren()
  }
  scope.onchange=()=>{
    clearResults()
    const chapters=COUNTS[Number(scope.value)-1]
    chapterChoice.parentElement.hidden=!chapters
    chapterChoice.innerHTML=chapters?'<option value="0">All chapters</option>'+
      chapters.map((_,i)=>`<option value="${i+1}">${i+1}</option>`).join(''):''
  }
  input.oninput=chapterChoice.onchange=clearResults
  const plainArrow=e=>!e.defaultPrevented&&!e.isComposing&&!e.shiftKey&&!e.altKey&&!e.ctrlKey&&!e.metaKey
  input.onkeydown=e=>{
    const first=results.querySelector('.result')
    if(e.key==='ArrowDown'&&first&&plainArrow(e)){e.preventDefault();first.focus()}
  }
  results.onkeydown=e=>{
    if(!e.target.matches('.result') || !['ArrowDown','ArrowUp'].includes(e.key) || !plainArrow(e))return
    e.preventDefault()
    const next=e.key==='ArrowDown'?e.target.nextElementSibling:e.target.previousElementSibling
    if(next?.matches('.result'))next.focus()
    else if(e.key==='ArrowUp')input.focus()
  }
  form.onsubmit=e=>{
    e.preventDefault();query=input.value.trim()
    if(!query)return
    const direct=reference(query,Number(scope.value)||book)
    if(direct)return go(direct)
    if(scope.value==='here'){
      lastFind=query
      if(local){close();chapterFind(1,true);return}
      matches=Selah.search(bible,query,book,ch)
    }else matches=Selah.search(bible,query,scope.value,Number(chapterChoice.value))
    searchPage(1)
  }
  if(prefill)form.requestSubmit()
}
function searchPage(n){
  const paging=$('results').contains(document.activeElement)
  const size=30,total=Math.max(1,Math.ceil(matches.length/size)),pattern=Selah.matcher(query)
  const pager='<div class="pair">'+(n>1?button('results','Previous',n-1):'')+
    '<span>'+matches.length.toLocaleString('en')+(matches.length===1?' verse · ':' verses · ')+n+' / '+total+'</span>'+(n<total?button('results','Next',n+1):'')+'</div>'
  const hits=matches.slice((n-1)*size,n*size).map(({id,text})=>{
    let start=0,body=''
    for(const [pos,len] of pattern.spans(text)){
      body+=esc(text.slice(start,pos))+'<mark>'+esc(text.slice(pos,pos+len))+'</mark>';start=pos+len
    }
    return button('go','<b>'+label(id)+' · '+version+'</b>'+body+esc(text.slice(start)),id,'result')
  }).join('')
  $('results').innerHTML=matches.length?pager+hits+(total>1?pager:''):'<p role="status">No matching verses in this selection.</p>'
  $('content').scrollTop=0
  if(paging)$('results').querySelector('.result')?.focus()
}

function historyList(){
  const entries=recent
  modal('history','History · '+entries.length,`<div class="pair">${button('saved','Bookmarks') }${button('colors','Highlights')}${button('notes','Notes')}${button('history','History')}</div><input id="filter" aria-label="Filter entries" placeholder="Filter references and notes"><div id="items"></div>`,'filter')
  const paint=()=>{
    popupIndex=-1
    const term=fold($('filter').value.trim())
    $('items').innerHTML=entries.filter(id=>fold(label(id)+' '+(marks[id]?.note||'')+' '+(marks[id]?.highlight||'')).includes(term)).map(id=>{
      const m=marks[id]||{}
      return button('go',`<b>${label(id)}</b>${esc(m.note||m.highlight||'')}`,id,'result',`data-color="${m.highlight||''}"`)
    }).join('')||'<p>No matching entries.</p>'
  }
  $('filter').oninput=paint;paint()
}
// A stationary pointer must not override Tab or verse navigation.
const picker=$('highlightPicker'),colorBtn=$('colorBtn')
const penIcon=`<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
  <path d="m8 14 10-11 4 4-10 10H9l-2 2-3-3 2-2zM9 12l5 4M2 22h17"/>
</svg>`
let pointerVerse=false,lastHighlight='',pen=read('highlightColor',colors[0])
if(!colors.includes(pen))pen=colors[0]
function showPen(){
  colorBtn.dataset.color=pen
  colorBtn.setAttribute('aria-description','Choose a highlight color. Current color is '+pen+'.')
}
showPen()
page.addEventListener('pointermove',()=>{pointerVerse=true})
page.addEventListener('wheel',()=>{pointerVerse=true},{passive:true})
page.addEventListener('pointerleave',()=>{pointerVerse=false})
page.addEventListener('focusin',()=>{pointerVerse=false})
// Quick actions follow the point of reading. Moving with the keyboard
// takes priority until the mouse moves or scrolls again.
function targetLine(){
  return (pointerVerse&&page.querySelector('.verseRow:hover .line'))||
    page.querySelector('.verseRow:focus-within .line')||page.querySelector('.chosen')
}
function targetNumber(){
  return Number(targetLine()?.dataset.id)||v
}
function highlightTarget(){
  const line=targetLine()
  if(pointerVerse&&line?.closest('.verseRow:hover'))return chapter()+':'+line.dataset.id
  if(!picker.hidden)return picker.dataset.ref
  if(document.activeElement===colorBtn&&lastHighlight)return lastHighlight
  return line?chapter()+':'+line.dataset.id:key()
}
function highlight(ref,color,toggle=false){
  if(!ref||!bible||busy||notice)return
  if(color&&color!==pen){
    pen=color
    write('highlightColor',pen)
    showPen()
  }
  lastHighlight=color?ref:''
  const toggleColor=current=>current?'':color
  collection.setMark(ref,'highlight',toggle?toggleColor:color)
}
function toggleHighlight(id){
  const ref=id?chapter()+':'+id:highlightTarget()
  highlight(ref,pen,true)
}
$('highlightColors').innerHTML=colors.map(name=>button('paint','',name,'swatch',
  `data-color="${name}" aria-label="${name}"`)).join('')
function hidePicker(){
  if(picker.hidden)return
  const restore=picker.contains(document.activeElement)
  picker.hidden=true
  colorBtn.setAttribute('aria-expanded','false')
  if(restore)colorBtn.focus({preventScroll:true})
}
// After a quick highlight the color menu edits that same verse. A new
// selection resets it, and the reference stays visible while choosing.
function palette(){
  if(!bible||busy||notice)return
  const ref=marks[lastHighlight]?.highlight?lastHighlight:key()
  const color=marks[ref]?.highlight
  picker.dataset.ref=ref
  $('highlightRef').textContent=label(ref)
  for(const swatch of $('highlightColors').children)
    swatch.setAttribute('aria-pressed',String(swatch.dataset.id===color))
  $('eraseHighlight').disabled=!color
  picker.hidden=false
  colorBtn.setAttribute('aria-expanded','true')
  picker.querySelector('[data-color="'+(color||pen)+'"]').focus({preventScroll:true})
}
function paint(color){
  if(picker.hidden)return
  hidePicker()
  highlight(picker.dataset.ref,color)
}
document.addEventListener('pointerdown',e=>{if(!picker.contains(e.target))hidePicker()},true)
document.addEventListener('focusin',e=>{if(!picker.contains(e.target))hidePicker()})
page.addEventListener('scroll',hidePicker)
$('closePicker').onclick=hidePicker
async function copyText(value,feedback='Copied'){
  try{await navigator.clipboard.writeText(value);say(feedback)}
  catch{modal('copy','Copy selection',`<textarea readonly rows="6" id="toCopy">${esc(value)}</textarea>`,'toCopy');$('toCopy').select()}
}
function share(id){
  const n=Number(id)||v
  const note=marks[chapter()+':'+n]?.note
  const base=[citation(n),second&&citation(n,second)].filter(Boolean).join('\n\n')
  if(!base)return say('No separate verse in '+version)
  modal('share','Share passage',`<textarea id="shareText" rows="7" readonly>${esc(base)}</textarea>
    ${note?'<label><input id="include" type="checkbox">Include my note</label>':''}
    <p>${singleKeys?'For a quick copy, point at a verse in Bible reader and tap y twice.':'Copy this passage with its reference.'}</p>${button('copyShare','Copy passage','','primary')}`)
  if($('include'))$('include').onchange=e=>$('shareText').value=base+(e.target.checked?'\n\n'+note:'')
}
function copyVerse(n=v,edition=version){
  if(busy||!bible)return
  const text=citation(n,edition)
  if(!text)return say('No separate verse in '+edition)
  copyText(text,'Copied '+label(chapter()+':'+n)+' · '+edition)
}
let firstY=null
function quickCopy(time){
  const line=targetLine()
  if(!line||busy||!bible)return
  const n=Number(line.dataset.id)
  const edition=pointerVerse&&second&&line.querySelector('.phrase+.phrase:hover')?second:version
  const ref=chapter()+':'+n
  if(firstY&&time-firstY.time<750&&firstY.ref===ref&&firstY.edition===edition){
    firstY=null
    copyVerse(n,edition)
  }else firstY={time,ref,edition}
}
const voiceVolume=$('voiceVolume')
function updateVolume(){
  const percent=voiceVolume.valueAsNumber
  $('voicePercent').textContent=percent+'%'
  voiceVolume.setAttribute('aria-valuetext',percent+'%')
  Selah.listen.setVolume(percent/100)
}
const savedVolume=read('voiceVolume',100)
if(Number.isFinite(savedVolume))voiceVolume.valueAsNumber=savedVolume
updateVolume()
voiceVolume.oninput=()=>{
  updateVolume()
  write('voiceVolume',voiceVolume.valueAsNumber)
}

let cancelVoice
function stopAudio(){
  if(!playing)return
  playing=false
  cancelVoice?.()
  cancelVoice=null
  status()
}
function audio(id){
  if(playing)return stopAudio()
  if(!bible||busy)return
  const end=readingRange()[3]
  const start=Number(id)||v
  const verses=rows.filter(r=>r.n>=start&&r.n<=end&&r.text)
  if(!verses.length)return say('No words to read in this passage.')
  playing=true
  status()
  const finish=message=>{stopAudio();say(message)}
  cancelVoice=Selah.listen.start(verses,n=>choose(n,true),
    ()=>finish(paperPassage?'End of passage':plan.unit==='section'?'End of section':'End of chapter'),finish)
}

function backup(){
  modal('backup','Study backup','<p>Save your passages, notes, bookmarks, highlights and verses read. Import combines reading progress and keeps your existing notes and colors. Older study files work too.</p>'+row('export','Save study file','JSON')+row('import','Merge a study file','JSON'))
}
$('file').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  try{
    if(file.size>9000000)throw Error()
    const raw=JSON.parse(await file.text())
    const merged=await collection.merge(raw,plan)
    Object.assign(plan,merged)
    lastRead=null
    const saved=progress.save()&&!collection.temporary
    close();books();study();status();renderPage(false)
    say(saved?'Study file merged':'Storage unavailable. Keep your backup file.')
  }catch{say('Choose a valid Selah study backup.')}
}
function credits(){
  modal('credits','Sources and editions',`<h3>Bible texts</h3>
    <p>${VERSIONS.length} English editions. AKJV, ASV and ERV come from ${anchor("https://openbible.com/textfiles/","OpenBible.com")}. The other nine come from ${anchor("https://github.com/otseng/UniqueBible_Bibles","UniqueBible")}. Blank verse numbers are kept in place. Translations can divide a passage differently.</p>
    ${VERSIONS.map(m=>row('setVersion',esc(m.name),m.id,m.id)).join('')}
    <h3>Commentaries</h3><p>${anchor('https://github.com/darrelwright/UniqueBible_Commentaries','darrelwright / UniqueBible_Commentaries')}. Historical commentary is shown separately from Scripture. The modules contain occasional gaps.</p>
    ${AUTHORS.map(m=>row('readAuthor',esc(m.name),m.id==='burkitt'?'New Testament':'Both Testaments',m.id)).join('')}
    <h3>Reader</h3><p>Bible reader is inspired by ${anchor('https://github.com/codysechelski/bible-tui','bible-tui')} by Cody Sechelski. ${anchor('https://github.com/codysechelski/bible-tui/blob/main/LICENSE','MIT license © 2026 Cody Sechelski')}. The full notice is also in About Selah. JetBrains Mono · ${anchor('https://openfontlicense.org/','SIL OFL 1.1')}. The Windows app reads aloud offline with Kokoro’s Heart voice. The browser edition uses an installed English voice.</p>`)
}
// Show one hint per action. Alt shortcuts still work with single keys off.
const bindings={
  goto:['g','Alt+G'],search:['/','Alt+S'],local:['Control+F'],
  prev:['PageUp'],next:['PageDown'],backToPage:['b'],
  mark:['m','Alt+B'],color:['c','Alt+H'],note:['i','Alt+N'],
  colors:['Shift+C'],saved:['Shift+M'],notes:['Shift+I'],history:['Shift+H'],
  share:['s'],audio:['p']
}
const actions=new Map()
for(const [action,keys] of Object.entries(bindings)){
  for(const shortcut of keys){
    if(actions.has(shortcut))throw new Error('Duplicate shortcut '+shortcut)
    actions.set(shortcut,action)
  }
}
const quickKeys=Object.fromEntries(Object.entries(bindings).map(([cmd,keys])=>[cmd,keys[0]]))
let singleKeys=read('singleKeys',true)!==false
const enabledKey=k=>singleKeys||/^(Control\+|Alt\+|PageUp|PageDown)/.test(k)
function keyHint(cmd){
  if(cmd==='copyVerse')return singleKeys?'yy':''
  return (bindings[cmd]?.find(enabledKey)||'').replace('Control+','Ctrl+')
}
function showShortcuts(){
  for(const el of document.querySelectorAll('#commands button, header button[data-cmd],#mark,#highlightBtn,#legal [data-cmd=focus]')){
    const cmd=el.dataset.cmd
    if(!bindings[cmd]&&cmd!=='copyVerse')continue
    const shortcuts=(bindings[cmd]||[]).filter(enabledKey)
    if(cmd==='copyVerse')el.setAttribute('aria-description',singleKeys?'Point at a verse and press y twice to copy it.':'Copy the selected verse and its reference.')
    if(shortcuts.length)el.setAttribute('aria-keyshortcuts',shortcuts.join(' '))
    else el.removeAttribute('aria-keyshortcuts')
    const cap=el.querySelector('kbd')||(el.closest('#commands')&&document.createElement('kbd'))
    if(!cap)continue
    cap.setAttribute('aria-hidden','true')
    const key=keyHint(cmd)
    cap.hidden=!key
    cap.toggleAttribute('data-alt',key.startsWith('Alt+'))
    cap.textContent=key==='PageUp'?'PgUp':key==='PageDown'?'PgDn':key
    if(!cap.parentNode)el.prepend(cap)
  }
  for(const el of picker.querySelectorAll('[data-cmd=paint]')){
    const n=colors.indexOf(el.dataset.id)+1,name=el.dataset.id||'Remove highlight'
    el.title=singleKeys?name+' ('+n+')':name
    if(singleKeys)el.setAttribute('aria-keyshortcuts',n)
    else el.removeAttribute('aria-keyshortcuts')
    if(n)el.textContent=singleKeys?n:''
  }
}
function setSingleKeys(value){
  singleKeys=value
  write('singleKeys',value)
  showShortcuts()
}
showShortcuts()
function commands(){
  return [
    ['promises','What Jesus promises'],['shelf','Bookshelf'],['read','Mark as read'],['undo','Undo last reading'],
    ['goto','Go to passage'],['global','Search Bible'],['local','Find in chapter'],
    ['prev','Previous reading'],['next','Next reading'],
    ['versions','Bible versions'],['compare','Compare versions'],['single','Close comparison'],
    ['study','Toggle study pane'],['authors','Choose commentary'],['comment','Read commentary'],
    ['verse','Select verse'],['mark','Toggle bookmark'],['saved','View bookmarks'],['color','Toggle highlight'],['colors','View highlights'],
    ['note','Edit verse note'],['notes','View notes'],['history','Reading history'],['copyVerse','Copy verse'],['share','Share passage'],['audio','Start or stop reading aloud'],
    ['focus','Toggle focus'],['sort','Sort books'],['smaller','Smaller text'],['larger','Larger text'],['backup','Study backup'],['credits','Sources and editions'],['help','Help']
  ].map(([cmd,name])=>[cmd,name,cmd==='help'&&singleKeys?'?':keyHint(cmd==='global'?'search':cmd)])
}
function menu(){modal('menu','Menu',commands().filter(([cmd])=>cmd==='read'?!$('markRead').hidden:cmd!=='undo'||lastRead).map(([cmd,name,hint])=>row(cmd,name,hint)).join(''))}
function help(){Selah.help.open()}
function resize(delta){
  size=Math.max(14,Math.min(26,size+delta))
  body.style.setProperty('--size',size+'px');write('size',size)
  if(delta)renderPage(false)
  if(delta)say('Reader font '+size+' px')
}
function openNote(id){
  close()
  if(id&&Number(id)!==v)choose(Number(id))
  toggleStudy(true)
  $('note').focus()
}
async function bookmark(id){
  const ref=chapter()+':'+(Number(id)||v)
  await collection.setMark(ref,'bookmark',current=>!current)
  say((collection.marks[ref]?.bookmark?'Bookmarked ':'Removed bookmark from ')+label(ref))
}
const handlers={
  promises:()=>$('homeBtn').click(),backToPage:()=>Selah.returnToPage(),
  read:()=>$('markRead').click(),undo:()=>$('undoRead').click(),
  close,menu,help,credits,share,audio,backup,shelf:()=>$('shelf').click(),openBook:id=>Selah.openBook(id),goto:gotoBox,verse:verseBox,allbooks:()=>pick(0),pick:id=>pick(+id),
  go,book:id=>{go(P.firstUnread(plan,+id)||id+':1:1');focus('chapters')},
  chapter:id=>go(pickBook+':'+id),select:id=>{close();choose(+id);focus('text')},
  prev:()=>stepReading(-1),next:()=>stepReading(1),
  versions:()=>versions(false),compare:()=>versions(true),single:()=>loadVersions(version),
  setVersion:id=>loadVersions(id,id===second?version:second),pair:id=>loadVersions(version,id),
  swap:()=>{if(second)loadVersions(second,version)},reload:()=>loadVersions(version,second),
  authors:authorBox,setAuthor:id=>{toggleStudy(true);loadAuthor(id)},comment:fullComment,readAuthor,
  sort:()=>{alpha=!alpha;write('alpha',alpha);books();say(alpha?'Alphabetical order':'Bible order')},
  focus:()=>{body.classList.toggle('zen');body.classList.remove('showStudy');focus('text')},
  study:()=>toggleStudy(),note:openNote,openNote:id=>{go(id);openNote()},
  saved:()=>collection.open('bookmarks'),history:historyList,colors:()=>collection.open('highlights'),notes:()=>collection.open('notes'),
  mark:bookmark,copyVerse:()=>copyVerse(),
  color:toggleHighlight,palette,paint,
  search:()=>searchBox(),local:()=>searchBox(true),global:()=>searchBox(),find:q=>searchBox(false,q),results:id=>searchPage(+id),
  copyShare:()=>copyText($('shareText').value),smaller:()=>resize(-1),larger:()=>resize(1),
  import:()=>$('file').click(),export:()=>{
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([JSON.stringify(P.backup(marks,plan,collection.passages),null,2)],{type:'application/json'}))
    link.download='Selah-study.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000)
  }
}
function run(cmd,id){
  if(!Object.hasOwn(handlers,cmd))return
  if(dialog.open&&!['copyShare','export','import','results'].includes(cmd))close()
  handlers[cmd](id)
}
document.addEventListener('click',event=>{
  const el=event.target.closest('[data-cmd]')
  if(el&&!el.disabled)run(el.dataset.cmd,el.dataset.id)
})
function movePane(dir){
  if(phone.matches||body.classList.contains('zen'))return
  if(body.classList.contains('showStudy'))toggleStudy(false)
  const names=['books','chapters','text']
  const next=names[(names.indexOf(pane)+dir+3)%3]
  if(next==='text'&&pane==='chapters'&&(pickBook!==book||pickCh!==ch))go(pickBook+':'+pickCh)
  focus(next)
}
function move(d,fromVerse){
  if(fromVerse)focus('text')
  if(pane==='books'){
    pickBook=order[Math.max(0,Math.min(65,order.indexOf(pickBook)+d))]
    pickCh=1;books()
  }else if(pane==='chapters'){
    pickCh=Math.max(1,Math.min(COUNTS[pickBook-1].length,pickCh+d));chapters()
  }else if(Math.abs(d)>1)choose(d>0?numbers().at(-1):numbers()[0])
  else stepVerse(d,fromVerse)
}
function shortcut(e){
  const k=e.key
  if(e.ctrlKey||e.metaKey||e.altKey){
    if(e.shiftKey||Number(e.ctrlKey)+Number(e.metaKey)+Number(e.altKey)!==1)return ''
    return (e.altKey?'Alt+':'Control+')+k.toUpperCase()
  }
  if(/^[a-z]$/i.test(k))return e.shiftKey?'Shift+'+k.toUpperCase():k.toLowerCase()
  if(e.shiftKey)return ''
  return k
}
function keyboard(e){
  if(e.isComposing||e.defaultPrevented||body.classList.contains('on-break')||$('learn').open||$('breakInfo').open)return
  const k=e.key
  if(dialog.open){
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey&&k!=='Tab')return
    if(['goto','menu','notes','history','colors','versions','authors'].includes(popup)){
      const options=[...$('content').querySelectorAll('.row,.result')]
      if(k==='Tab'){
        popupIndex=-1
        options.forEach(el=>el.classList.remove('current'))
        return
      }
      if((k==='ArrowDown'||k==='ArrowUp')&&options.length){
        e.preventDefault()
        const from=e.target.matches('input')?popupIndex:options.indexOf(e.target)
        popupIndex=from<0?(k==='ArrowDown'?0:options.length-1):(from+(k==='ArrowDown'?1:-1)+options.length)%options.length
        options.forEach((el,i)=>el.classList.toggle('current',i===popupIndex))
        options[popupIndex].scrollIntoView({block:'nearest'})
        if(!e.target.matches('input'))options[popupIndex].focus({preventScroll:true})
      }else if(k==='Enter'&&options.length&&e.target.matches('input')){
        e.preventDefault()
        const selected=options[popupIndex]||options[0]
        selected.click()
      }
    }
    return
  }
  if(e.target.matches('select')||e.target.isContentEditable)return
  if(e.target.matches('textarea,input:not([name=readingUnit],#voiceVolume)')){if(k==='Escape'){e.target.blur();if(small.matches)toggleStudy(false)}return}
  const binding=shortcut(e)
  if(binding!=='y')firstY=null
  if(!binding||k.length===1&&!enabledKey(binding))return
  const digit=/^[0-6]$/.test(binding)&&!e.shiftKey
  const action=actions.get(binding)
  if(!picker.hidden){
    if(binding==='Escape'){e.preventDefault();hidePicker();return}
    if(digit||action==='color'){
      e.preventDefault()
      if(e.repeat)return
      if(digit)paint(colors[+k-1]||'')
      else {toggleHighlight();hidePicker()}
      return
    }
    if(picker.contains(e.target)&&['ArrowLeft','ArrowRight'].includes(binding)){
      e.preventDefault()
      const choices=[...picker.querySelectorAll('button:enabled')]
      choices[(choices.indexOf(e.target)+(k==='ArrowRight'?1:-1)+choices.length)%choices.length].focus()
      return
    }
    if(!action&&binding!=='y')return
    hidePicker()
  }
  if(e.target.name==='readingUnit'){
    if(binding==='Enter'){e.preventDefault();e.target.click();return}
    if(binding==='Escape'){e.target.blur();return}
    if(k.startsWith('Arrow') || k===' ' || k==='Tab')return
  }
  const verseAction=['mark','share','note','audio'].includes(action)
  if(e.target===voiceVolume&&['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown','Escape','Enter'].includes(binding)){
    if(binding==='Escape')e.target.blur()
    return
  }
  if(digit||action){
    e.preventDefault()
    if(e.repeat)return
    if(digit)highlight(highlightTarget(),colors[+k-1]||'')
    else run(action,verseAction?targetNumber():undefined)
    return
  }
  if(e.ctrlKey||e.metaKey||e.altKey)return
  if(binding==='y'){
    e.preventDefault()
    if(!e.repeat)quickCopy(e.timeStamp)
    return
  }
  if(k==='Enter'&&e.target.matches('a,button')&&e.target.matches(':focus-visible'))return
  if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter','Escape','n','Shift+N','Home','End'].includes(binding)){
    e.preventDefault()
    if(e.repeat&&['Enter','Escape'].includes(binding))return
    const fromVerse=e.target.closest('.verseRow')?Number(e.target.dataset.id):undefined
    if(e.target.matches('button'))e.target.blur()
    if(binding!=='Escape')pointerVerse=false
    if(binding==='Escape'){body.classList.remove('zen');if(small.matches)toggleStudy(false);pickBook=book;pickCh=ch;books();focus('text')}
    if(binding==='ArrowLeft')movePane(-1)
    if(binding==='ArrowRight')movePane(1)
    if(binding==='ArrowDown')move(1,fromVerse)
    if(binding==='ArrowUp')move(-1,fromVerse)
    if(binding==='Home'||binding==='End')move(binding==='Home'?-1000:1000,fromVerse)
    if(binding==='n'||binding==='Shift+N')chapterFind(binding==='n'?1:-1)
    if(k==='Enter'){if(pane==='books')focus('chapters');else if(pane==='chapters')go(pickBook+':'+pickCh);else toggleStudy(true)}
  }
}
document.addEventListener('keydown',keyboard)
window.addEventListener('hashchange',()=>{if(valid(hash()))go(hash(),false)})
window.addEventListener('pagehide',stopAudio)
phone.addEventListener('change',()=>{body.classList.remove('showStudy');focus('text')})
small.addEventListener('change',()=>{body.classList.remove('showStudy');focus('text')})
let initialized=false, opening=Promise.resolve()
Selah.reader={
  open(id,edition,passage){
    body.classList.remove('on-break')
    resize(0)
    go(id||key(),false,passage)
    if(!initialized||edition&&edition!==version)opening=loadVersions(edition||version)
    if(!initialized)loadAuthor(author)
    initialized=true
  },
  get version(){return version},
  get ready(){return opening},
  run, modal, close, get commands(){return commands()}, quickKeys, keyHint, targetLine, paintShelf, toggleStudy, setKeyboardMode,
  get singleKeys(){return singleKeys},setSingleKeys,
  refresh:readingControls, updateTitle,
  hide(){close();stopAudio();Selah.listen.prepare(null);body.classList.add('on-break')},
  directLink
}
if(directLink)Selah.reader.open()
})()
