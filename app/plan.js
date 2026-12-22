// Book numbers match the one-based references used by the study reader.
// Section membership follows Lifeway's Explore the Bible bookshelf. See SOURCES.txt.
;(() => {
  'use strict'
  const groups = [
    ['The Law', 1, 5], ['History', 6, 17], ['Poetry & Wisdom', 18, 22],
    ['Major Prophets', 23, 27], ['Minor Prophets', 28, 39],
    ['Gospels', 40, 43], ['Acts', 44, 44], ['Paul’s Letters', 45, 57],
    ['General Letters', 58, 65], ['Revelation', 66, 66]
  ].map(([name, first, last], id) => ({
    name, id, books: Array.from({length: last - first + 1}, (_, i) => first + i)
  }))
  const groupOf = b => groups.find(g => g.books.includes(b))
  const minutes = n => Number.isInteger(n) && n >= 1 && n <= 240 ? n : 30
  const total = b => COUNTS[b-1].reduce((sum, v) => sum + v, 0)

  // Each book has its own cursor. A change in pace or edition cannot discard verses.
  function restore(data) {
    const plan = {book: 41, positions: {}, selected: {}, pace: 'chapter', paceVersion: 2, interval: 30, speed: 180, portion: 'usual',
      guided: true, scene: 0}
    if (!data || typeof data !== 'object') return plan
    if (groupOf(data.book)) plan.book = data.book
    plan.interval = minutes(data.interval)
    if (Number.isInteger(data.speed) && data.speed >= 60 && data.speed <= 600) plan.speed = data.speed
    plan.portion = ['less','more','custom'].includes(data.portion) ? data.portion :
      plan.speed === 180 ? 'usual' : 'custom'
    // Earlier saves recorded the 1–2 minute default even if the reader
    // never chose a pace. Keep custom settings and every new choice.
    const oldDefault = data.paceVersion == null && data.pace === 'passage' &&
      plan.speed === 180 && plan.portion === 'usual'
    if (!oldDefault && ['quick','passage','long','chapter'].includes(data.pace)) plan.pace = data.pace
    plan.guided = data.guided !== false
    if (Number.isInteger(data.scene) && data.scene >= 0 && data.scene <= SelahJourney.length) plan.scene = data.scene
    for (const group of groups) {
      const book = data.selected?.[group.id]
      if (group.books.includes(book)) plan.selected[group.id] = book
      for (const b of group.books) {
        const n = data.positions?.[b]
        if (Number.isInteger(n) && n >= 0 && n <= total(b)) plan.positions[b] = n
      }
    }
    plan.selected[groupOf(plan.book).id] = plan.book
    return plan
  }

  function select(plan, b) {
    const group = groupOf(b)
    if (!group) return
    plan.guided = false
    plan.book = b
    plan.selected[group.id] = b
  }

  // Use a whole verse boundary near the reader's chosen word budget.
  // At the standard speed, use the precomputed boundaries unchanged.
  function size(plan,b,c,start,stop,text) {
    if (plan.pace === 'chapter') return stop
    const quick = SelahQuick[b-1][c-1], standard = SelahSections[b-1][c-1]
    const list = plan.pace === 'quick' ? quick : standard
    if (!text || plan.speed === 180 && plan.pace !== 'long') {
      return Math.min(stop, list.find(n => n >= start))
    }
    const target = plan.speed*({quick:0.45,passage:1.12,long:5})[plan.pace]
    const ends = plan.pace === 'quick' && plan.speed < 180 ? null : quick
    let words = 0, best = Infinity, choice = stop
    for (let n=start; n<=stop; n++) {
      words += text[n-1]?.trim().split(/\s+/).length || 0
      if (ends && !ends.includes(n) && n !== stop) continue
      const score = Math.abs(words-target) + (standard.includes(n) || n === stop ? 0 : target*0.16)
        + (ends || /[.!?]$/.test(text[n-1]) ? 0 : 10)
      if (score < best) { best = score; choice = n }
    }
    return choice
  }
  function passage(plan, b = plan.book, bible) {
    const offset = plan.positions[b] || 0
    const counts = COUNTS[b-1]
    let c = 1, resumeVerse = offset + 1
    while (c <= counts.length && resumeVerse > counts[c-1]) { resumeVerse -= counts[c-1]; c++ }
    if (c > counts.length) return null
    // Show earlier verses for context without moving the saved cursor back.
    const start = plan.pace === 'chapter' ? 1 : resumeVerse
    const stop = counts[c-1], text = bible?.[b-1][c-1]
    let end = size(plan,b,c,start,stop,text)
    // Relative amounts move beyond the usual endpoint, even when two
    // time estimates would round to the same section. Keep whole verses.
    if (text && plan.pace !== 'chapter' && ['less','more'].includes(plan.portion)) {
      const less = plan.portion === 'less'
      const usual = end
      const target = Math.max(1, Math.round((usual-start+1)*0.4))
      const limit = less ? start : stop
      let best = Infinity
      for (let v = usual + (less ? -1 : 1); less ? v >= limit : v <= limit; v += less ? -1 : 1) {
        const distance = Math.abs(v-usual)
        const penalty = SelahQuick[b-1][c-1].includes(v) ? 0 : /[.!?]$/.test(text[v-1]) ? 1 : 2
        const score = Math.abs(distance-target) + penalty
        if (score < best) { end = v; best = score }
        if (distance > target+2) break
      }
    }
    const id = [b,c,start].join(':')
    const label = Selah.label(id) + (end === start ? '' : '–' + end)
    return {b,c,start,end,id,label,offset,resumeVerse}
  }

  function reading(plan,bible) {
    if (!plan.guided) return passage(plan,plan.book,bible)
    const entry = SelahJourney[plan.scene]
    if (!entry) return null
    const [b,c,start,end] = entry.ranges[0]
    const id = [b,c,start].join(':')
    return {...entry, id, b, c, start, end, scene: plan.scene,
      label: Selah.label(id) + (start === end ? '' : '–' + end)}
  }
  function finish(plan, part, bible) {
    const current = reading(plan,bible)
    if (!part || !current || ["id","b","c","start","end","scene","offset","resumeVerse"].some(key => part[key] !== current[key])) return false
    if (plan.guided && JSON.stringify(part.ranges) !== JSON.stringify(current.ranges)) return false
    if (plan.guided) { plan.scene++; return true }
    const {b,resumeVerse,end,offset} = current
    plan.positions[b] = offset + end - resumeVerse + 1
    if (plan.positions[b] === total(b)) {
      const list = groupOf(b).books, i = list.indexOf(b)
      const next = [...list.slice(i+1), ...list.slice(0,i)].find(n => passage(plan,n))
      if (next) select(plan,next)
    }
    return true
  }

  // Reminders never advance reading progress. Keep an absolute deadline when minimized.
  function clock(state, action, now, interval) {
    const left = state.paused ?? (state.due ? Math.max(0, Math.ceil((state.due - now)/1000)) : -1)
    const start = seconds => ({due: now + seconds*1000})
    switch (action) {
      case 'start': return start(minutes(interval)*60)
      case 'stop': return {}
      case 'pause': return left > 0 ? {paused: left} : state
      case 'resume': return state.paused ? start(state.paused) : state
      case 'snooze': return left >= 0 ? start(300) : state
      case 'done': return left >= 0 && !state.paused ? start(minutes(interval)*60) : state
      default: return state.paused ? -2 : left
    }
  }
  globalThis.SelahPlan = {groups, groupOf, total, restore, select, passage, reading, finish, clock, minutes}
})()
