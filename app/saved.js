// The two existing stores keep their original formats. Read them again inside
// the same lock in every tab so a stale list cannot overwrite a newer edit.
;(() => {
  'use strict'
  const $ = id => document.getElementById(id)
  const marksKey = 'selah-terminal.marks', passagesKey = 'selah.breaks.kept'
  const P = SelahPlan
  let marks = {}, passages = [], temporary = false
  const index = range => passages.findIndex(r => r.join()===range.join())
  function refresh() {
    if (temporary) return
    try {
      marks = Selah.cleanMarks(JSON.parse(localStorage.getItem(marksKey)))
      const incoming = JSON.parse(localStorage.getItem(passagesKey))
      passages = Array.isArray(incoming) ? incoming.filter(P.validRange) : []
    } catch { temporary = true }
  }
  refresh()
  function changed(field) {
    $('keptCount').textContent = (passages.length+Object.values(marks).reduce((n,m)=>n+Object.keys(m).length,0)) || ''
    document.dispatchEvent(new CustomEvent('selah-saved',{detail:field}))
    if ($('savedTabs')) paint()
  }
  function edit(field,fn) {
    const apply = () => {
      refresh()
      const result = fn()
      try {
        if (field!=='passages') localStorage.setItem(marksKey,JSON.stringify(marks))
        if (field==='passages'||field==='import') localStorage.setItem(passagesKey,JSON.stringify(passages))
      } catch { temporary = true }
      changed(field)
      return result
    }
    return navigator.locks ? navigator.locks.request('selah.study',apply) : apply()
  }
  function setMark(ref,prop,value,restore=false) {
    return edit(prop,()=>{
      const entry = marks[ref] || {}
      if (restore && entry[prop]) return
      // A second quick press may arrive before the first save has finished.
      // Toggle the value read under the lock, including edits from another tab.
      const next = typeof value==='function' ? value(entry[prop]) : value
      if (next) entry[prop] = next
      else delete entry[prop]
      if (Object.keys(entry).length) marks[ref] = entry
      else delete marks[ref]
    })
  }
  function setRange(range,keep,at=0) {
    return edit('passages',()=>{
      const i = index(range)
      // A toggle must check the fresh list inside the same lock as the write.
      if (keep === undefined) keep = i<0
      if (keep && i<0) passages.splice(at,0,range)
      if (!keep && i>=0) passages.splice(i,1)
    })
  }
  function merge(raw,plan) {
    return edit('import',()=>{
      const result = P.mergeBackup(raw,marks,plan,passages)
      marks = result.marks
      passages = result.passages
      return result.plan
    })
  }
  window.addEventListener('storage',e=>{
    if (![marksKey,passagesKey].includes(e.key)) return
    refresh()
    changed('external')
  })

  let tab,undo,bible,openReference
  const labels = {all:'All',passages:'Passages',bookmarks:'Bookmarks',highlights:'Highlights',notes:'Notes'}
  const types = {bookmark:'Bookmarks',highlight:'Highlights',note:'Notes'}
  function entries() {
    const list = passages.map(range=>{
      const [b,c,start,end] = range, ref = [b,c,start].join(':')
      return {ref,range,kind:'passages',title:Selah.label(ref)+(end>start?'–'+end:''),at:index(range)}
    })
    for (const ref of Object.keys(marks).sort((a,b)=>a.localeCompare(b,'en',{numeric:true}))) {
      for (const [prop,name] of Object.entries(types)) {
        if (marks[ref][prop]) list.push({ref,prop,value:marks[ref][prop],kind:name.toLowerCase(),title:Selah.label(ref)})
      }
    }
    return list
  }
  function add(parent,tag,text) {
    const el = document.createElement(tag)
    el.textContent = text
    parent.append(el)
    return el
  }
  function paint() {
    const items = $('items')
    const term = Selah.fold($('filter').value.trim())
    for (const b of $('savedTabs').children) b.setAttribute('aria-pressed',String(b.dataset.tab===tab))
    $('undoSaved').hidden = !undo
    $('removedItem').textContent = undo ? 'Removed '+undo.title : ''
    items.replaceChildren()
    for (const item of entries()) {
      if (tab!=='all' && tab!==item.kind) continue
      const [b,c,v] = Selah.parse(item.ref)
      const text = bible?.[b-1]?.[c-1]?.slice(v-1,item.range?.[3]||v).join(' ') || ''
      const preview = item.prop==='note'?item.value:text
      const name = labels[item.kind]+(item.prop==='highlight'?' · '+item.value:'')
      if (!Selah.fold([name,item.title,preview].join(' ')).includes(term)) continue
      const row = add(items,'section','')
      row.className = 'savedItem'
      add(row,'strong',item.title)
      add(row,'small',name)
      add(row,'p',preview)
      const open = add(row,'button','Open')
      open.dataset.savedOpen = item.ref
      open.setAttribute('aria-label','Open '+item.title+' in Bible reader')
      open.onclick = async () => {
        Selah.reader.close()
        openReference(item.ref,item.range)
        await Selah.reader.ready
        if (item.prop==='note') Selah.reader.run('note')
      }
      const remove = add(row,'button','Remove')
      remove.dataset.savedRemove = item.kind
      remove.setAttribute('aria-label','Remove '+item.title+' from '+name)
      remove.onclick = async () => {
        undo = item
        if (item.range) await setRange(item.range,false)
        else await setMark(item.ref,item.prop,null)
        $('undoSaved')?.focus({preventScroll:true})
      }
    }
    if (!items.children.length) add(items,'p',term?'No matches.':'Nothing saved here yet.')
  }
  function open(tabName='all',edition=Selah.reader.version) {
    refresh()
    tab = tabName
    undo = bible = null
    Selah.reader.modal('saved','Saved',
      '<div id="savedTabs" role="group" aria-label="Show saved items"></div>'+
      '<input id="filter" type="search" aria-label="Filter saved items" placeholder="Find a passage or note">'+
      '<div id="savedFeedback"><span id="removedItem" role="status"></span> <button id="undoSaved" hidden>Undo</button></div>'+
      '<div id="items"></div>','filter')
    const tabs = $('savedTabs')
    for (const [key,name] of Object.entries(labels)) {
      const button = add(tabs,'button',name)
      button.dataset.tab = key
      button.onclick = () => { tab=key;paint() }
    }
    const filter = $('filter'), items = $('items')
    filter.oninput = paint
    // Move focus to Open buttons, so a new filter never reuses an old row.
    // Tab still reaches Remove and Undo in their usual order.
    filter.onkeydown = items.onkeydown = e => {
      if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.shiftKey || e.metaKey) return
      if (e.key==='Enter' && e.target===filter) {
        e.preventDefault()
        if (!e.repeat) items.querySelector('[data-saved-open]')?.click()
        return
      }
      if (e.key!=='ArrowDown' && e.key!=='ArrowUp') return
      const row = e.target.closest('.savedItem'), down = e.key==='ArrowDown'
      const next = row ? (down ? row.nextElementSibling : row.previousElementSibling)
                       : (down ? items.firstElementChild : items.lastElementChild)
      const button = next?.querySelector('[data-saved-open]')
      if (!button && !row) return
      e.preventDefault()
      ;(button || filter).focus()
    }
    $('undoSaved').onclick = async () => {
      const item = undo
      undo = null
      if (item.range) await setRange(item.range,true,item.at)
      else await setMark(item.ref,item.prop,item.value,true)
      $('filter')?.focus()
    }
    paint()
    Selah.module(edition).then(data=>{
      if ($('savedTabs')===tabs) { bible=data;paint() }
    }).catch(()=>{ if ($('savedTabs')===tabs) $('feedback').textContent = 'Passage preview unavailable.' })
  }
  Selah.collection = {
    open, setMark, merge, index, bind(fn){openReference=fn;changed('initial')},
    get marks(){return marks}, get passages(){return passages},get temporary(){return temporary},
    has:range=>index(range)>=0, toggle:range=>setRange(range)
  }
})()
