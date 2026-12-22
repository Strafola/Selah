// One reading position, independent of study bookmarks and verse highlights.
// Save the offset inside the verse so repeated words have distinct positions.
;(() => {
  'use strict'
  const storageKey = 'selah.word.v1'
  const byId = id => document.getElementById(id)
  const jump = byId('resumeWord'), clear = byId('clearWord'), hint = byId('wordHint')
  const tokens = /[\p{L}\p{N}\p{M}]+(?:['’\-][\p{L}\p{N}\p{M}]+)*/gu
  const escapeText = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  const flagged = '[data-word][aria-current="location"]'
  function read() {
    try {
      const p = JSON.parse(localStorage.getItem(storageKey))
      if (p && VERSIONS.some(v => v.id === p.version) && Selah.valid(p.ref) &&
          Selah.parse(p.ref).length === 3 && Number.isSafeInteger(p.at) && p.at >= 0 &&
          typeof p.word === 'string' && p.word.length > 0 && p.word.length <= 128) return p
    } catch { /* Local storage may be disabled. */ }
    return null
  }
  let saved = read(), temporary = false
  function markerOffset(text,version,ref) {
    if (!saved || saved.version !== version || saved.ref !== ref) return
    // OpenBible's ASV has spacing and punctuation changes. Resolve the nearest
    // identical word in this verse without rewriting the user's saved position.
    let nearest, distance = Infinity
    for (const {0:word,index} of text.matchAll(tokens)) {
      if (word !== saved.word) continue
      if (index === saved.at) return index
      const gap = Math.abs(index-saved.at)
      if (version === 'ASV' && gap < distance) {
        nearest = index
        distance = gap
      }
    }
    return nearest
  }
  // The text, punctuation and whitespace copy exactly as they appear in the edition.
  function verse(text,version,ref) {
    let last = 0, html = ''
    const at = markerOffset(text,version,ref)
    for (const {0:word,index} of text.matchAll(tokens)) {
      html += escapeText(text.slice(last,index))
      const selected = index === at ? ' aria-current="location"' : ''
      html += '<span data-word="'+index+'"'+selected+'>'+word+'</span>'
      last = index+word.length
    }
    return '<span data-verse="'+ref+'" data-edition="'+version+'">'+html+escapeText(text.slice(last))+'</span>'
  }
  function controls() {
    hint.hidden = !!saved
    jump.hidden = clear.hidden = !saved
    if (saved) {
      jump.textContent = (temporary ? 'This session · ' : 'Resume ')+Selah.label(saved.ref)+' · '+saved.version
      jump.title = 'Return to “'+saved.word+'” in '+Selah.label(saved.ref)+' ('+saved.version+')'
    }
  }
  function paint() {
    for (const el of document.querySelectorAll(flagged)) el.removeAttribute('aria-current')
    if (saved) {
      const selector = '[data-verse="'+saved.ref+'"][data-edition="'+saved.version+'"]'
      for (const el of document.querySelectorAll(selector)) {
        const at = markerOffset(el.textContent,saved.version,saved.ref)
        if (at !== undefined) el.querySelector('[data-word="'+at+'"]')?.setAttribute('aria-current','location')
      }
    }
    controls()
  }
  function save(place) {
    saved = place
    try {
      if (place) localStorage.setItem(storageKey,JSON.stringify(place))
      else localStorage.removeItem(storageKey)
      temporary = false
    } catch { temporary = true }
    paint()
  }
  // Let users drag to copy Scripture without moving the marker or redrawing a verse.
  document.addEventListener('click',event => {
    const verse = event.target.closest('[data-verse]')
    if (!verse || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    if (window.getSelection()?.isCollapsed === false) {
      event.stopPropagation()
      return
    }
    const target = event.target.closest('[data-word]')
    if (!target) return
    const {edition:version,verse:ref} = verse.dataset
    const at = Number(target.dataset.word), word = target.textContent
    save(target.matches(flagged) ? null : {version,ref,at,word})
  }, true)
  clear.onclick = () => save(null)
  window.addEventListener('storage',event => {
    if (event.key !== storageKey && event.key !== null) return
    saved = read()
    paint()
  })
  function reveal(area,field=area,force=false) {
    const target = field.querySelector(flagged)
    if (!target) return false
    const bounds = area.getBoundingClientRect(), rect = target.getBoundingClientRect()
    if (force || rect.top < bounds.top || rect.bottom > bounds.bottom) {
      area.scrollTop += rect.top - bounds.top - area.clientHeight*0.33
    }
    return true
  }
  controls()
  Selah.place = {verse, save, reveal, get saved(){return saved}, marked: area => !!area.querySelector(flagged)}
})()
