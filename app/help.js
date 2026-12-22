;(() => {
  'use strict'
  const reader = Selah.reader
  const quickKeys = reader.quickKeys
  const groups = [
    ['Start here', [
      ["promises", "What Jesus promises", "", "Start here. Choose a question or read from the beginning. Click a Bible reference to read the passage, then press b to return. Learn to pray and God’s promises open more passages."],
      ["reader", "Bible reader", "b", "The whole Bible, all 66 books. Look up verses, compare translations and write notes here. Press b to switch between Bible reader and the page you came from."],
      ["translation", "Translation", "", "Selah starts with the American King James Version (AKJV). It updates words and spelling from the KJV. You can change translations at any time."],
      ["size", "Text size", "", "Makes the Bible text bigger or smaller. Bible reader remembers your text size."],
    ]],
    ['Keep your place', [
      ["word", "The gold word", "", "Click the last word you read and it turns gold. Selah opens to that word in the same translation next time. Choose Resume to jump back now. Click the gold word again or choose × to clear it."],
      ["read", "Mark as read", "", "Click this when you finish reading. Selah counts those verses as read, and a chapter gets a ✓ when you’ve read all of it. Clicked too soon? Undo shows up right away."],
      ["save", "+ Save", "", "Keeps the whole passage in Saved. Choose Passages to see it again. To keep one verse, click Bookmark in Bible reader."],
      ["saved", "Saved", "", "Find passages, bookmarks, highlights and notes in one list. Choose a tab or type in the filter. Open takes you to the verse. If you remove something by mistake, click Undo."],
      ["unit", "Whole chapter or one section", "", "Choose Whole Chapter or One section. The light side shows your choice. A link from What Jesus promises shows just the cited verses until you choose a side. Use Page Up and Page Down to move between readings."],
      ["reminders", "Reading reminders", "", "Choose how often to be reminded. Selah changes the window title when it’s time to read. You can also play a soft chime or show a desktop alert. Choose Preview to hear the chime."],
    ]],
    ['Find something', [
      ["goto", "Go to a verse", quickKeys.goto, "Know where you’re headed? Type it, like “John 3:16” or “Ps 23”, and press Enter. Short names work."],
      ["search", "Search", quickKeys.search, "Remember some words but not where they are? Type them and you’ll get every verse that has them all. Put quotes around “living water” to find those two words side by side."],
      ["shelf", "Bookshelf", "", "Find a book by name or choose In progress to see what you’ve started. Pick a book to open its first unread verse. A check means you’ve finished the book."],
      ["books", "Books and chapters", "", "The number beside a book is how many chapters it has. In the chapter list, a dot means you’ve started and a ✓ means you’ve finished. Use Menu → Sort books to switch between Bible order and alphabetical order."],
      ["history", "History", "Shift+H", "The last 50 chapters you opened, newest first. Handy when you followed a few links and want to get back."],
    ]],
    ['Study a verse', [
      ["study", "Study", "", "Choose a verse to read commentary or write a note. Use Recent passages to return to chapters you’ve opened."],
      ["commentary", "Commentary", "", "A Bible teacher from an earlier time explains the passage. It’s his opinion, not Scripture. Click his name to hear from someone else."],
      ["compare", "Compare", "", "Puts a second translation beside this one, verse by verse. Good for when a line in the King James makes no sense to you."],
      ["note", "Verse note", quickKeys.note, "Point at a verse and press i to write a note. Selah saves it on this computer as you type. A ⁺ beside the verse means it has a note."],
      ["copy", "Copy verse", "yy", "Point at a verse and tap y twice to copy it with its reference. If you’re comparing translations, point at the wording you want. Your notes stay private."],
      ["bookmark", "Bookmark", quickKeys.mark, "Point at a verse and press m to add it to Saved. Press m again to remove the bookmark."],
      ["bookmarks", "Bookmarks list", "Shift+M", "Opens the Bookmarks tab in Saved. Switch tabs to see passages, highlights or notes."],
      ["highlight", "Highlight", quickKeys.color, "Point at a verse and press c. If it’s already highlighted, c removes the highlight. Clicking the pen does the same. Press 1–6 to pick a color, or 0 to clear it. Click the colored dot beside Highlight to change the color. Selah remembers it."],
    ]],
    ['Extras', [
      ["modern", "Modern English", "Hold e", "Hold down a verse number to see it in modern English. You can also point at the verse and hold e. Let go to return."],
      ["listen", "Listen", "p", "Point at a verse and press p. Selah reads out loud from there. The Windows app gets the voice ready while you read. Drag the slider beside Listen to change the volume. Selah remembers it. Click Stop to end playback."],
      ["share", "Share", "s", "Point at a verse and press s to share it. To copy it right away, tap y twice. Notes stay private unless you include them."],
      ["focus", "Focus", "", "Hides the lists and side panels so it’s just you and the text. Press Esc to bring everything back."],
      ["backup", "Backup", "", "Nothing you write leaves this computer, so nobody else has a copy. Save a backup file before you get a new PC. It has your passages, notes, highlights, bookmarks and what you’ve read. Older backup files still work."],
    ]],
  ]
  const $ = id => document.getElementById(id)
  const outsideReader = () => document.body.classList.contains('on-break')
  const topics = Object.fromEntries(groups.flatMap(([,items]) => items.map(([key,...data]) => [key,data])))
  const preference = 'selah.help.enabled'
  let enabled = true
  try { enabled = localStorage.getItem(preference) !== 'false' } catch {}
  const tip = document.createElement('div')
  tip.id = 'helpTip'
  tip.role = 'tooltip'
  document.body.append(tip)
  let owner, delay, leave
  function hide() {
    clearTimeout(delay)
    clearTimeout(leave)
    if (!owner) return
    owner.removeAttribute('aria-describedby')
    owner = null
    tip.classList.remove('visible')
  }
  function place() {
    if (!owner) return
    if (!owner.isConnected || !owner.getClientRects().length) return hide()
    const r = owner.getBoundingClientRect(), gap = 7
    const w = tip.offsetWidth, h = tip.offsetHeight
    const fit = (x,limit) => Math.max(gap,Math.min(x,limit-gap))
    let x = fit(r.left+(r.width-w)/2,innerWidth-w), y = fit(r.top,innerHeight-h)
    if (r.right+w+2*gap <= innerWidth) x = r.right+gap
    else if (r.left >= w+2*gap) x = r.left-w-gap
    else {
      const below = innerHeight-r.bottom >= r.top
      tip.style.maxHeight = Math.max(1,(below?innerHeight-r.bottom:r.top)-2*gap)+'px'
      y = below?r.bottom+gap:r.top-tip.offsetHeight-gap
    }
    tip.style.left = x+'px'
    tip.style.top = y+'px'
  }
  function element(tag,text,parent) {
    const el = document.createElement(tag)
    el.textContent = text
    parent.append(el)
    return el
  }
  function explain(parent,key,showKey) {
    const [title,hint,text] = topics[key]
    element('strong',title,parent)
    const cmd={highlight:'color',bookmark:'mark',note:'note',search:'search',goto:'goto'}[key]
    const shortcut=reader.singleKeys?hint:reader.keyHint(cmd)
    if (shortcut && showKey) element('kbd',shortcut,parent)
    const mouseOnly={
      reader:'Read all 66 books. Look up verses, compare translations and write notes here.',
      promises:'Click a Bible reference to read the passage. Choose What Jesus promises to return.',
      note:'Select a verse and write in the Verse note box in Study. Selah saves it as you type.',
      bookmark:'Click Bookmark to save this verse. Click again to remove the bookmark.',
      copy:'Click Copy verse to copy the selected verse with its reference.',
      share:'Choose Share to copy this verse. Your note stays out unless you check the box.',
      listen:'Click Listen to read from the selected verse. Use the slider to set the volume.',
      modern:'Hold down a verse number to see it in modern English. Let go to return.',
      highlight:'Click the pen beside a verse to highlight it. Click again to remove the highlight. The colored dot beside Highlight lets you change the color.'
    }
    element('p',reader.singleKeys ? text : mouseOnly[key] || text,parent)
  }
  function show(el,key) {
    hide()
    if ((!enabled && !el.dataset.tip) || !el.isConnected) return
    owner = el
    el.setAttribute('aria-describedby',tip.id)
    const dialog = el.closest('dialog')
    ;(dialog || document.body).append(tip)
    tip.replaceChildren()
    if (el.dataset.tip) element('strong',el.dataset.tip,tip)
    else explain(tip,key,!dialog && (!outsideReader() || key==='reader'))
    tip.style.maxHeight = ''
    place()
    if (owner) tip.classList.add('visible')
  }
  function dot(el,key,location='afterend') {
    if (!el) return
    const b = document.createElement('button')
    b.type = 'button'
    b.className = 'helpDot'
    b.dataset.help = key
    b.textContent = '?'
    b.hidden = !enabled
    b.setAttribute('aria-label','Help for '+topics[key][0])
    el.insertAdjacentElement(location,b)
  }
  dot($('revisit'),'saved')
  dot(document.querySelector('.jump'),'goto')
  dot($('compare'),'compare')
  dot($('readingUnit'),'unit')
  dot($('saveRange'),'save')
  dot($('readProgress'),'read')
  dot(document.querySelector('nav [data-cmd=study]'),'study')
  dot($('author'),'commentary','beforebegin')
  dot(document.querySelector('label[for=note]'),'note')
  const actions = {
    promises:['Open What Jesus promises'],reader:['Open Bible reader'],translation:['Choose a translation','versions'],
    saved:['Open Saved'],unit:['Choose how much to read'],reminders:['Set reminders'],
    goto:['Go to a verse','goto'],search:['Search the Bible','search'],books:['Choose a book','allbooks'],shelf:['Open Bookshelf'],
    history:['Open history','history'],study:['Open Study'],commentary:['Read commentary','comment'],
    compare:['Compare translations','compare'],note:['Write a note','note'],
    bookmarks:['View bookmarks','saved'],highlight:['Choose a color','palette'],listen:['Listen','audio'],
    share:['Share a verse','share'],focus:['Open Focus','focus'],backup:['Open Backup','backup']
  }
  const commands = {versions:'translation',larger:'size',smaller:'size',goto:'goto',search:'search',
    global:'search',local:'search',shelf:'shelf',history:'history',sort:'books',study:'study',authors:'commentary',comment:'commentary',
    compare:'compare',note:'note',mark:'bookmark',saved:'bookmarks',color:'highlight',palette:'highlight',audio:'listen',
    share:'share',copyVerse:'copy',focus:'focus',backup:'backup',read:'read'}
  const ids = {homeBtn:'promises',studyMode:'reader',shelf:'shelf',resumeWord:'word',
    markRead:'read',readerReminders:'reminders'}
  function feature(el) {
    if (!el || el.classList.contains('versePen')) return
    return el.dataset.help || ids[el.id] || commands[el.dataset.cmd] ||
      (el.hasAttribute('data-saved-range')?'save':undefined)
  }
  document.addEventListener('pointerover',e => {
    if (e.pointerType==='touch') return
    if (tip.contains(e.target)) { clearTimeout(leave);return }
    const el = e.target.closest('button')
    if (!el || el.contains(e.relatedTarget)) return
    if (el.dataset.tip) return show(el)
    if (!enabled) return
    const key = feature(el)
    if (!key) return
    if (el===owner) { clearTimeout(leave);return }
    if (el.classList.contains('helpDot')) show(el,key)
    else {
      clearTimeout(delay)
      delay = setTimeout(() => show(el,key),500)
    }
  })
  document.addEventListener('pointerout',e => {
    if (e.pointerType==='touch') return
    const el = e.target.closest('button,#helpTip')
    if (!el || el.contains(e.relatedTarget)) return
    clearTimeout(delay)
    if (el===owner || el===tip) leave = setTimeout(hide,100)
  })
  document.addEventListener('pointerdown',e => {
    if (!tip.contains(e.target)) hide()
    const dot = e.target.closest('.helpDot')
    if (dot && e.pointerType==='touch') show(dot,dot.dataset.help)
  },true)
  document.addEventListener('focusin',e => {
    if (e.target.matches('.helpDot:focus-visible,[data-tip]:focus-visible')) show(e.target,e.target.dataset.help)
  })
  document.addEventListener('focusout',e => { if (owner===e.target) hide() })
  document.addEventListener('close',hide,true)
  window.addEventListener('resize',place)
  window.addEventListener('scroll',e => {
    if (owner?.matches('.spine:focus-visible,.spine:hover') && e.target.id==='bookshelf') {
      const r = owner.getBoundingClientRect(), bounds = e.target.getBoundingClientRect()
      if (r.bottom>bounds.top && r.top<bounds.bottom) return place()
    }
    if (e.target!==tip) hide()
  },true)
  document.addEventListener('keydown',e => {
    if (e.key==='Escape' && owner) {
      hide()
      e.preventDefault()
      e.stopImmediatePropagation()
    } else if (reader.singleKeys && !e.defaultPrevented && !e.isComposing && e.key==='?' && !document.querySelector('dialog[open]') &&
               !e.target.isContentEditable && !e.target.matches('input:not([name=readingUnit],#voiceVolume),textarea,select') && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault()
      e.stopImmediatePropagation()
      open()
    }
  },true)

  async function activate(key) {
    reader.close()
    if (key==='promises') return $('homeBtn').click()
    if (key==='shelf') return $('shelf').click()
    if (key==='saved') return $('revisit').click()
    if (key==='reminders') return $('readerReminders').click()
    if (outsideReader()) $('studyMode').click()
    await reader.ready
    if (key==='unit') return ($('readingUnit').querySelector(':checked') || $('readingUnit').querySelector('input')).focus()
    if (key==='study') return reader.toggleStudy(true)
    if (key==='focus' && document.body.classList.contains('zen')) return
    const cmd = actions[key][1]
    if (cmd) reader.run(cmd)
  }
  function open() {
    hide()
    reader.modal('help','Help',
      '<div class="helpOptions"><input type="search" id="helpFilter" placeholder="Search help and shortcuts" aria-label="Search help">'+
      '<label><input type="checkbox" id="showHelp"> Show the (?) buttons and explain things when I point at them</label>'+
      '<label><input type="checkbox" id="keyboardMode"> Show shortcuts in Bible reader</label>'+
      '<label><input type="checkbox" id="singleKeys"> Single-key shortcuts</label></div>','helpFilter')
    const content = $('content')
    $('keyboardMode').checked = document.body.classList.contains('keyboardMode')
    $('keyboardMode').onchange = e => reader.setKeyboardMode(e.target.checked)
    $('singleKeys').checked = reader.singleKeys
    $('singleKeys').onchange = e => {
      reader.setSingleKeys(e.target.checked)
      open()
      $('singleKeys').focus()
    }
    const check = $('showHelp')
    check.checked = enabled
    check.onchange = () => {
      enabled = check.checked
      try { localStorage.setItem(preference,String(enabled)) } catch {}
      hide()
      for (const el of document.querySelectorAll('.helpDot')) el.hidden = !enabled
    }
    const sections = []
    for (const [name,topics] of groups) {
      const head = element('h3',name,content)
      const entries = topics.map(([key]) => {
        const entry = element('div','',content)
        entry.className = 'helpEntry'
        entry.dataset.topic = key
        explain(entry,key,true)
        if (actions[key]) {
          const button = element('button',actions[key][0],entry)
          button.dataset.helpAction = key
          button.onclick = () => activate(key)
        }
        return entry
      })
      sections.push([head,entries])
    }
    const keys = element('div','',content)
    keys.id = 'helpKeys'
    const header = element('h3','Bible reader shortcuts',keys)
    const extra = [['Move between buttons','Tab / Shift+Tab'],['Move between lists','← / →'],
      ['Move up or down','↑ / ↓'],['Select','Enter'],['Close','Esc']]
    if(reader.singleKeys)extra.push(['Switch back','b'],['Modern English','Hold e'],
      ['Next or previous match','n / Shift+N'],['Choose highlight color','1–6'],['Remove highlight','0'])
    const rows = extra.concat(reader.commands.filter(c => c[2]).map(([,label,key])=>[label,key])).map(([name,key]) => {
      const row = element('div',name,keys)
      row.className = 'row'
      element('kbd',key,row)
      return row
    })
    sections.push([header,rows])
    const empty = element('p','No matches. Try “notes” or “read”.',content)
    empty.hidden = true
    $('helpFilter').oninput = e => {
      const q = e.target.value.trim().toLowerCase()
      for (const [head,entries] of sections) {
        for (const entry of entries) entry.hidden = !entry.textContent.toLowerCase().includes(q)
        head.hidden = entries.every(entry=>entry.hidden)
      }
      empty.hidden = sections.some(([head])=>!head.hidden)
      content.scrollTop = 0
    }
  }
  Selah.help = {open}
})()
