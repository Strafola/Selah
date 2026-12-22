// Render only the Markdown constructs in this paper. All prose comes from paper.js.
;(() => {
  'use strict'
  const $ = id => document.getElementById(id)
  const dialog = $('dialog'), theme = $('paperTheme'), bar = $('paperContext')
  const home = $('promiseHome'), scroll = $('paperScroll'), jump = $('paperJump')
  const paper = document.createElement('article')
  paper.id = 'promisesPaper'
  const tip = document.createElement('aside')
  tip.id = 'paperTip'
  tip.setAttribute('role','tooltip')
  const notes = new Map()
  const books = [...BOOKS,'Psalm'].join('|')
  const references = new RegExp('Gospel of John|\\b(?:'+books+') \\d+(?::\\d+(?:–\\d+)?)?','g')
  let origin, dismiss, savedFocus
  try { theme.value = localStorage.getItem('selah.paper.theme') || 'system' } catch {}
  const applyTheme = () => {
    home.dataset.paperTheme = tip.dataset.paperTheme = theme.value
  }
  applyTheme()
  theme.onchange = () => {
    applyTheme()
    try { localStorage.setItem('selah.paper.theme',theme.value) } catch {}
  }

  function add(parent,tag,text) {
    const el = document.createElement(tag)
    if (text !== undefined) el.textContent = text
    parent.append(el)
    return el
  }
  function noteButton(parent,n) {
    const button = add(parent,'button','?')
    button.className = 'paperNote'
    button.dataset.note = n
    button.setAttribute('aria-label','Note '+n)
    button.setAttribute('aria-expanded','false')
    return button
  }

  // Keep a printed source link and a Scripture link separate, including “on John 3:18”.
  function linkedText(parent,text,url) {
    function prose(value) {
      if (!value) return
      if (!url) return parent.append(value)
      const a = add(parent,'a',value)
      a.href = url
      a.target = '_blank'
      a.rel = 'noopener noreferrer'
    }
    let pos = 0
    for (const match of text.matchAll(references)) {
      const name = match[0]
      const ref = Selah.reference(name==='Gospel of John'?'John 1':name)
      if (!ref) continue
      prose(text.slice(pos,match.index))
      const [b,c,v] = Selah.parse(ref)
      const start = v || 1, end = Number(name.split('–')[1]) || v || Selah.length(b,c)
      const link = add(parent,'a',name)
      link.className = 'paperRef'
      link.dataset.ref = [b,c,start].join(':')
      link.dataset.end = end
      link.href = '#'+link.dataset.ref.replaceAll(':','-')
      link.onclick = e => {
        e.preventDefault()
        const marker = tip.contains(link) ? origin : null
        const fromPaper = paper.contains(marker || link)
        if (fromPaper) savedFocus = marker || link
        const note = marker?.dataset.note
        hideNote()
        Selah.openCitation({range:[b,c,start,end],note})
      }
      pos = match.index+name.length
    }
    prose(text.slice(pos))
  }

  function inline(parent,text) {
    const parts = /\[\^(\d+)\]|\[([^\]]+)\]\((https:\/\/[^)]+)\)|\*\*([^*]+)\*\*|([\u0590-\u05ff]+(?: [\u0590-\u05ff]+)*)/g
    let pos = 0
    for (const m of text.matchAll(parts)) {
      linkedText(parent,text.slice(pos,m.index))
      // Keep a note with the last word of the sentence when the line wraps.
      if (m[1]) {
        const prev = parent.lastChild
        if (prev?.nodeType===Node.TEXT_NODE) {
          const last = prev.splitText(prev.data.lastIndexOf(' ')+1)
          const group = add(parent,'span')
          group.className = 'withNote'
          group.append(last)
          noteButton(group,m[1])
        } else noteButton(parent,m[1])
      }
      else if (m[2]) linkedText(parent,m[2],m[3])
      else if (m[4]) add(parent,'strong',m[4])
      else {
        const word = add(parent,'bdi',m[5])
        word.lang = 'he'
        word.dir = 'rtl'
      }
      pos = m.index+m[0].length
    }
    linkedText(parent,text.slice(pos))
  }

  function render() {
    for (const block of Selah.paperText.trimEnd().split('\n\n')) {
      const heading = block.match(/^(#{1,3}) (.+)$/)
      if (heading) add(paper,'h'+heading[1].length,heading[2])
      else if (block.startsWith('> ')) inline(add(paper,'blockquote'),block.slice(2))
      else if (block.startsWith('- ')) {
        const list = add(paper,'ul')
        for (const line of block.split('\n')) inline(add(list,'li'),line.slice(2))
      } else if (block.startsWith('|')) {
        const table = add(paper,'table')
        const [header,,...rows] = block.split('\n')
        function row(parent,source,tag) {
          const tr = add(parent,'tr')
          for (const cell of source.slice(1,-1).split('|')) inline(add(tr,tag),cell.trim())
        }
        row(add(table,'thead'),header,'th')
        const body = add(table,'tbody')
        for (const line of rows) row(body,line,'td')
      } else if (block.startsWith('[^')) {
        const index = add(paper,'ol')
        for (const line of block.split('\n')) {
          const [,n,text] = line.match(/^\[\^(\d+)\]: (.+)$/)
          notes.set(n,text)
          noteButton(add(index,'li'),n)
        }
      } else inline(add(paper,'p'),block)
    }
  }
  render()

  scroll.append(paper)
  const headings = [...paper.querySelectorAll('h1,h2')]
  const links = headings.map((heading,i)=>{
    const name = i ? heading.textContent : 'Introduction'
    const button = add($('paperLinks'),'button',name)
    button.onclick = () => visit(i)
    add(jump,'option',name).value = i
    heading.tabIndex = -1
    return button
  })
  // The final questions and Notes can share the same scroll position.
  let bottomHeading
  function visit(i) {
    savedFocus = null
    scroll.scrollTop = i ? headings[i].offsetTop-24 : 0
    bottomHeading = i
    track()
    headings[i].focus({preventScroll:true})
  }
  function track() {
    if (home.hidden || !scroll.clientHeight) return
    const bottom = scroll.scrollTop+scroll.clientHeight >= scroll.scrollHeight-2
    if (!bottom) bottomHeading = undefined
    const index = bottom ? (bottomHeading ?? headings.length-1) : headings.findLastIndex(el=>el.offsetTop<=scroll.scrollTop+56)
    const active = Math.max(0,index)
    jump.value = active
    links.forEach((link,i)=>{
      if (i===active) link.setAttribute('aria-current','location')
      else link.removeAttribute('aria-current')
    })
  }
  jump.onchange = () => visit(Number(jump.value))
  scroll.onscroll = track
  window.addEventListener('resize',track)
  function open() {
    hideNote()
    scroll.scrollTop = savedTop
    track()
    if (savedFocus) savedFocus.focus({preventScroll:true})
  }
  let savedTop = 0
  function leave() {
    savedTop = scroll.scrollTop
    hideNote()
  }

  // Only show paper notes beside directly related verses. They stay separate
  // from the reader's personal notes and from Scripture itself.
  const verseNotes = new Map([
    ['43:3:18','4'],['40:25:46','4'],
    ['45:5:19','6'],['42:1:35','7'],['42:24:39','8'],['58:10:14','9'],
    ['62:1:9','10'],['40:18:22','12'],['42:22:32','13'],['47:7:10','14'],['66:22:4','15']
  ])
  for (let i=9;i<=11;i++) verseNotes.set('44:1:'+i,'8')

  function context(passage,id) {
    const ids = new Set()
    if (passage?.note) ids.add(passage.note)
    if (verseNotes.has(id)) ids.add(verseNotes.get(id))
    if (bar.contains(origin)) hideNote()
    bar.hidden = !passage && !ids.size
    bar.firstElementChild.textContent = (passage?'← ':'')+'What Jesus promises'
    const area = bar.lastElementChild
    area.replaceChildren()
    for (const n of ids) noteButton(area,n)
  }

  function hideNote() {
    clearTimeout(dismiss)
    if (!origin) return
    origin.removeAttribute('aria-describedby')
    origin.setAttribute('aria-expanded','false')
    origin = null
    tip.inert = true
    tip.classList.remove('visible')
  }
  function showNote(button) {
    clearTimeout(dismiss)
    if (button===origin) return
    hideNote()
    origin = button
    const n = button.dataset.note
    tip.replaceChildren()
    add(tip,'sup',n)
    inline(tip,notes.get(n))
    ;(button.closest('dialog') || document.body).append(tip)
    tip.inert = false
    button.setAttribute('aria-describedby',tip.id)
    button.setAttribute('aria-expanded','true')
    placeNote(button)
    tip.classList.add('visible')
  }
  function placeNote(button) {
    const r = button.getBoundingClientRect(), gap = 8
    // Leave the verse visible when there’s room above its note button.
    tip.style.maxHeight = ''
    const above = r.top>innerHeight-r.bottom || (bar.contains(button) && r.top>tip.offsetHeight+2*gap)
    tip.style.maxHeight = Math.max(1,(above?r.top:innerHeight-r.bottom)-2*gap)+'px'
    tip.style.left = Math.max(gap,Math.min(innerWidth-tip.offsetWidth-gap,r.x+r.width/2-tip.offsetWidth/2))+'px'
    tip.style.top = (above?r.top-gap-tip.offsetHeight:r.bottom+gap)+'px'
  }
  document.addEventListener('pointerover',e=>{
    if (e.pointerType==='touch') return
    if (tip.contains(e.target)) clearTimeout(dismiss)
    if (e.target.matches('.paperNote')) showNote(e.target)
  })
  document.addEventListener('pointerout',e=>{
    if (!origin || e.pointerType==='touch') return
    if (origin===e.target || (tip.contains(e.target) && !tip.contains(e.relatedTarget))) {
      clearTimeout(dismiss)
      dismiss = setTimeout(hideNote,130)
    }
  })
  document.addEventListener('pointerdown',e=>{
    if (e.target!==origin && !tip.contains(e.target)) hideNote()
  },true)
  document.addEventListener('click',e=>{
    if (e.target.matches('.paperNote')) showNote(e.target)
  })
  document.addEventListener('focusin',e=>{
    if (e.target.matches('.paperNote:focus-visible')) showNote(e.target)
    else if (origin && e.target!==origin && !tip.contains(e.target)) hideNote()
  })
  document.addEventListener('keydown',e=>{
    if (!origin) return
    if (e.key==='Escape') {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (tip.contains(e.target)) origin.focus({preventScroll:true})
      hideNote()
    } else if (e.key==='Tab') {
      const links = tip.querySelectorAll('a')
      if (!e.shiftKey && e.target===origin && links.length) {
        e.preventDefault()
        links[0].focus({preventScroll:true})
      } else if ((e.shiftKey && e.target===links[0]) || (!e.shiftKey && e.target===links[links.length-1])) {
        origin.focus({preventScroll:true})
        hideNote()
        if (e.shiftKey) e.preventDefault()
      }
    }
  },true)
  dialog.addEventListener('close',hideNote)
  window.addEventListener('blur',hideNote)
  window.addEventListener('resize',hideNote)
  window.addEventListener('scroll',e=>{
    if (!origin || tip.contains(e.target)) return
    if (origin.matches(':focus-visible,:hover') && e.target.contains(origin)) {
      const rect = origin.getBoundingClientRect()
      if (rect.bottom<0 || rect.top>innerHeight) return hideNote()
      placeNote(origin)
    } else hideNote()
  },true)
  Selah.promises = {open,leave,context}
})()
