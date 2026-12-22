// Keep the original verse, its word marker and the scroll position untouched.
;(() => {
  'use strict'
  const box = document.createElement('div')
  box.id = 'modernVerse'
  box.hidden = true
  box.setAttribute('role','status')
  let held, timer, ignoreClick

  function release() {
    clearTimeout(timer)
    held = null
    box.hidden = true
  }
  async function show(press) {
    const {number} = press
    const id = number.dataset.modern
    const [b,c,v] = Selah.parse(id)
    let verse
    try {
      const bible = await Selah.module('BSB')
      verse = bible[b-1]?.[c-1]?.[v-1] || 'The BSB has no separate verse here.'
    } catch {
      verse = 'Could not open the BSB.'
    }
    if (held !== press || !number.isConnected) return
    const heading = document.createElement('strong')
    heading.textContent = 'BSB · '+Selah.label(id)
    box.replaceChildren(heading,verse)
    ;(number.closest('dialog') || document.body).append(box)
    box.hidden = false
    const rect = number.getBoundingClientRect()
    const above = rect.top - box.offsetHeight - 12
    const below = rect.bottom + 12
    const y = below+box.offsetHeight <= innerHeight-8 || above<8 ? below : above
    box.style.left = Math.max(8,Math.min(rect.left,innerWidth-box.offsetWidth-8))+'px'
    box.style.top = Math.max(8,Math.min(y,innerHeight-box.offsetHeight-8))+'px'
  }
  document.addEventListener('pointerdown',e => {
    ignoreClick = null
    const number = e.target.closest('[data-modern]')
    if (!number || !e.isPrimary || e.button!==0) return
    release()
    const press = held = {number, pointer:e.pointerId}
    number.setPointerCapture(e.pointerId)
    // A quick click still selects a verse. A hold never selects or scrolls it.
    timer = setTimeout(() => {
      ignoreClick = number
      show(press)
    },160)
  })
  for (const event of ['pointerup','pointercancel','lostpointercapture']) {
    document.addEventListener(event,e => { if (held?.pointer===e.pointerId) release() })
  }
  document.addEventListener('click',e => {
    if (ignoreClick===e.target) {
      e.stopImmediatePropagation()
      e.preventDefault()
      ignoreClick = null
    }
  },true)
  document.addEventListener('contextmenu',e => {
    if (e.target.closest('[data-modern]')) e.preventDefault()
  })
  document.addEventListener('keydown',e => {
    if (!e.repeat && !['Control','Shift','Alt','Meta'].includes(e.key)) release()
    if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.target.isContentEditable || e.target.matches('input:not([name=readingUnit],#voiceVolume),textarea,select')) return
    let number
    if (Selah.reader.singleKeys && e.key.toLowerCase()==='e' && !document.body.classList.contains('on-break') && !document.querySelector('dialog[open]'))
      number = Selah.reader.targetLine()?.querySelector('[data-modern]')
    if (e.key===' ' || e.key==='Enter') number = e.target.closest('sup[data-modern]')
    if (!number) return
    e.preventDefault()
    if (e.repeat) return
    held = {number,key:e.key.toLowerCase()}
    show(held)
  })
  document.addEventListener('keyup',e => { if (held?.key===e.key.toLowerCase()) release() })
  window.addEventListener('blur',release)
  window.addEventListener('resize',release)
  document.addEventListener('visibilitychange',release)
})()
