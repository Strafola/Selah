// Bible reader and Bookshelf share one live plan. Keep the original book offsets for older releases.
;(() => {
  'use strict'
  const P = SelahPlan, key = 'selah.progress.v2'
  const get = id => { try { return JSON.parse(localStorage.getItem(id)) } catch { return null } }
  const previousLocation = get('selah-terminal.location')
  const current = get(key)
  const legacy = current ? null : get('selah.breaks.v1')
  const plan = P.restore(current || legacy)
  let temporary = false
  function save() {
    try { localStorage.setItem(key,JSON.stringify(plan)); temporary = false }
    catch { temporary = true }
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
    if (Selah.place.marked(area)) {
      change.word = Selah.place.saved
      Selah.place.save(null)
    }
    save()
    document.dispatchEvent(new Event('selah-read'))
  }
  function undo(change) {
    P.undo(plan,change)
    if (change.word && !Selah.place.saved) Selah.place.save(change.word)
    save()
  }
  window.addEventListener('storage',event => {
    if (event.key !== key || !event.newValue) return
    const data = get(key)
    if (!data) return
    // Another window can change progress without switching the current view.
    Object.assign(plan,P.restore(data),{mode:plan.mode})
    document.dispatchEvent(new Event('selah-progress'))
  })
  Selah.progress = {plan, start, previousLocation, save, complete, undo, get temporary(){return temporary}}
})()
