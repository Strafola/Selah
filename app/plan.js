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

  const record = item => !!item && typeof item === 'object' && !Array.isArray(item)
  const inOrder = (a,b) => a-b
  function chaptersFrom(data, strict = false) {
    const result = {}
    for (const [key,verses] of Object.entries(data)) {
      const [b,c] = Selah.parse(key)
      const count = Selah.length(b,c)
      if (!count || key !== b+':'+c || !Array.isArray(verses)) {
        if (strict) throw Error('Invalid chapter progress')
        continue
      }
      const valid = verses.filter(v => Number.isInteger(v) && v > 0 && v <= count)
      if (strict && valid.length !== verses.length) throw Error('Invalid chapter progress')
      if (valid.length) result[key] = [...new Set(valid)].sort(inOrder)
    }
    return result
  }
  function firstUnread(plan,b,c) {
    const counts = COUNTS[b-1]
    if (!counts) return null
    for (let i = c ?? 1; i <= (c ?? counts.length); i++) {
      const key = b+':'+i
      const read = plan.chapters[key] || []
      if (read.length === counts[i-1]) continue
      let n = 1
      while (read[n-1] === n) n++
      if (n <= counts[i-1]) return key+':'+n
    }
    return null
  }
  // After the last chapter, finish the other books in the group before leaving it.
  function resume(plan,b) {
    const group = groupOf(b)
    if (!group) return null
    const books = group.books, start = books.indexOf(b)
    const rest = [...groups.slice(group.id+1), ...groups.slice(0,group.id)]
    for (const id of [...books.slice(start), ...books.slice(0,start), ...rest.flatMap(g => g.books)]) {
      const ref = firstUnread(plan,id)
      if (ref) return ref
    }
    return null
  }
  function nextUnread(plan,b,c,end) {
    const key = b+':'+c
    const read = new Set(plan.chapters[key])
    for (let v=end+1; v<=Selah.length(b,c); v++) {
      if (!read.has(v)) return key+':'+v
    }
    for (let i=c+1; i<=COUNTS[b-1].length; i++) {
      const ref = firstUnread(plan,b,i)
      if (ref) return ref
    }
    return resume(plan,b)
  }
  function validRange(r) {
    return Array.isArray(r) && r.length === 4 && r.every(Number.isInteger) &&
      r[2] >= 1 && r[2] <= r[3] && r[3] <= Selah.length(r[0],r[1])
  }
  function mark(plan,ranges) {
    if (!Array.isArray(ranges) || !ranges.length || !ranges.every(validRange)) return false
    // Undo must keep verses that were read before this passage.
    const added = {}
    for (const [b,c,start,end] of ranges) {
      const key = b+':'+c
      const read = new Set(plan.chapters[key])
      for (let n=start; n<=end; n++) {
        if (read.has(n)) continue
        ;(added[key] ??= []).push(n)
        read.add(n)
      }
      plan.chapters[key] = [...read].sort(inOrder)
    }
    return {added}
  }
  function undo(plan,change) {
    for (const [key,verses] of Object.entries(change.added)) {
      const added = new Set(verses)
      const left = (plan.chapters[key] || []).filter(n => !added.has(n))
      if (left.length) plan.chapters[key] = left
      else delete plan.chapters[key]
    }
  }

  // The old cursor counts verses from the start of a book, including completed chapters.
  function migrate(positions) {
    const chapters = {}
    for (let b=1; b<=COUNTS.length; b++) {
      let left = positions?.[b]
      if (!Number.isInteger(left) || left <= 0 || left > total(b)) continue
      for (let c=1; left>0; c++) {
        const length = Math.min(left,Selah.length(b,c))
        chapters[b+':'+c] = Array.from({length},(_,i) => i+1)
        left -= length
      }
    }
    return chapters
  }
  function restore(data) {
    if (!record(data)) data = {}
    const legacy = !record(data.chapters)
    return {
      chapters: legacy ? migrate(data.positions) : chaptersFrom(data.chapters),
      mode: (legacy ? data.guided === false : data.mode === 'reader') ? 'reader' : 'paper',
      unit: (legacy ? ['quick','passage','long'].includes(data.pace) : data.unit === 'section') ? 'section' : 'chapter',
      interval: minutes(data.interval)
    }
  }

  // Section ends are inclusive. A direct reference always opens the section containing it.
  function range(plan,b,c,v=1) {
    const count = Selah.length(b,c)
    if (plan.unit !== 'section') return [b,c,1,count]
    const ends = SelahSections[b-1][c-1]
    const i = ends.findIndex(n => n >= Math.min(v,count))
    return [b,c,i ? ends[i-1]+1 : 1,ends[i]]
  }

  function backup(marks,plan,passages = []) {
    return {selah:5,marks,progress:{chapters:plan.chapters},passages}
  }
  function backupChapters(saved,version) {
    if (!record(saved) || !record(saved.chapters)) throw Error('Invalid study progress')
    // Older files included a reading position. Validate it, then keep the verses.
    if (version < 5) {
      const last = version === 4 ? 4 : 12
      if (!Number.isInteger(saved.scene) || saved.scene < 0 || saved.scene > last)
        throw Error('Invalid study progress')
      if (version === 4) {
        const validStep = saved.step === 0 || (saved.scene < last && saved.step === 1)
        if (saved.guide !== 'luke-1' || typeof saved.wholeStudy !== 'boolean' || !validStep)
          throw Error('Invalid study position')
      }
    }
    return chaptersFrom(saved.chapters,true)
  }
  function mergeBackup(raw,marks,plan,passages = []) {
    if (!record(raw) || ![1,2,3,4,5].includes(raw.selah) || !record(raw.marks)) throw Error('Invalid study backup')
    const incoming = raw.selah >= 3 ? raw.passages : []
    if (!Array.isArray(incoming) || !incoming.every(validRange)) throw Error('Invalid saved passages')
    const entries = Selah.cleanMarks(raw.marks)
    if (Object.keys(entries).length !== Object.keys(raw.marks).length) throw Error('Invalid study entry')
    const combined = {...marks}
    for (const [ref,item] of Object.entries(entries)) combined[ref] = {...item,...marks[ref]}
    const merged = {...plan,chapters:{...plan.chapters}}
    if (raw.selah >= 2) {
      const chapters = backupChapters(raw.progress,raw.selah)
      for (const [key,verses] of Object.entries(chapters)) {
        const prior = plan.chapters[key] || []
        merged.chapters[key] = [...new Set([...prior,...verses])].sort(inOrder)
      }
    }
    const kept = new Map()
    for (const range of [...passages,...incoming]) kept.set(range.join(':'),range)
    return {marks:combined,plan:merged,passages:[...kept.values()]}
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
  globalThis.SelahPlan = {groups, groupOf, total, restore, firstUnread, nextUnread, resume, range, validRange, mark, undo,
    backup, mergeBackup, clock, minutes}
})()
