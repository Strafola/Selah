// Bible reader and Bookshelf share one live plan. Keep the original book offsets for older releases.
;(() => {
  'use strict'
  const P = SelahPlan, key = 'selah.progress.v2'
  const read = id => { try { return localStorage.getItem(id) } catch { return null } }
  const decode = text => { try { return JSON.parse(text) } catch { return null } }
  const get = id => decode(read(id))
  const previousLocation = get('selah-terminal.location')
  let snapshot = read(key)
  const current = decode(snapshot)
  const legacy = current ? null : get('selah.breaks.v1')
  const plan = P.restore(current || legacy)
  let temporary = false
  function refresh(change) {
    // A second window can save before its storage event arrives. Apply only
    // local edits to the latest progress so another reader's Undo also sticks.
    const text = read(key)
    if (!text || text === snapshot) return false
    const data = decode(text)
    if (!data) return false
    const before = P.restore(decode(snapshot)), latest = P.restore(data)
    for (const id of new Set([...Object.keys(before.chapters), ...Object.keys(plan.chapters)])) {
      const old = before.chapters[id] || [], local = plan.chapters[id] || []
      if (old.join() === local.join()) continue
      const combined = new Set(latest.chapters[id])
      if (change?.added?.[id]) change.added[id] = change.added[id].filter(n => !combined.has(n))
      for (const n of old) if (!local.includes(n)) combined.delete(n)
      for (const n of local) if (!old.includes(n)) combined.add(n)
      if (combined.size) latest.chapters[id] = [...combined].sort((a,b) => a-b)
      else delete latest.chapters[id]
    }
    plan.chapters = latest.chapters
    for (const field of ['unit','interval']) if (plan[field] === before[field]) plan[field] = latest[field]
    snapshot = text
    return true
  }
  function save(change) {
    try {
      refresh(change)
      const text = JSON.stringify(plan)
      localStorage.setItem(key,text)
      snapshot = text
      temporary = false
    } catch { temporary = true }
    return !temporary
  }
  let start
  if (!current) {
    // The previous reader kept its own flag even when a book was selected.
    if (get('selah.fullReader') === true) plan.mode = 'reader'
    else if (legacy?.guided === false) {
      const b = P.groupOf(legacy.book) ? legacy.book : 41
      start = P.resume(plan,b) || b+':1:1'
      // Persist the destination before committing the one-time migration.
      try { localStorage.setItem('selah-terminal.location',JSON.stringify(start)) } catch {}
    }
  }
  // Read verses already include every passage marked in earlier studies.
  if (!current || current.mode === 'guide' || current.scene !== undefined) save()
  function complete(change,area) {
    if (save(change) && Selah.place.marked(area)) {
      change.word = Selah.place.saved
      Selah.place.save(null)
    }
    document.dispatchEvent(new Event('selah-read'))
  }
  function undo(change) {
    P.undo(plan,change)
    if (change.word && !Selah.place.saved) Selah.place.save(change.word)
    save()
  }
  window.addEventListener('storage',event => {
    if (event.key !== key || !event.newValue || !refresh()) return
    document.dispatchEvent(new Event('selah-progress'))
  })
  Selah.progress = {plan, start, previousLocation, save, complete, undo, get temporary(){return temporary}}
})()
