'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { gunzipSync } = require('node:zlib')
const { runInNewContext } = require('node:vm')

for (const file of ['BOOKS','catalog','core','introductions','sections','journey','plan']) {
  require('../app/' + file + '.js')
}
const { SelahPlan: P, SelahJourney: guide, SelahIntroductions: cues, BOOKS, VERSIONS } = globalThis
const paces = ['quick', 'passage', 'long', 'chapter']
function unpack(id) {
  const chunks = {}
  const source = readFileSync(join(__dirname, '../app/data', id + '.js'), 'utf8')
  runInNewContext(source, { SelahChunks: chunks })
  return JSON.parse(gunzipSync(Buffer.from(chunks[id], 'base64')))
}
const kjv = unpack('KJV')
const serialize = plan => P.restore(JSON.parse(JSON.stringify(plan)))

test('The ten sections and 66 introductions follow the reader’s book order', () => {
  const expected = [
    ['The Law', 'Genesis', 'Deuteronomy', 5],
    ['History', 'Joshua', 'Esther', 12],
    ['Poetry & Wisdom', 'Job', 'Song of Solomon', 5],
    ['Major Prophets', 'Isaiah', 'Daniel', 5],
    ['Minor Prophets', 'Hosea', 'Malachi', 12],
    ['Gospels', 'Matthew', 'John', 4],
    ['Acts', 'Acts', 'Acts', 1],
    ['Paul’s Letters', 'Romans', 'Philemon', 13],
    ['General Letters', 'Hebrews', 'Jude', 8],
    ['Revelation', 'Revelation', 'Revelation', 1]
  ]
  assert.deepEqual(P.groups.map(({name, books}) =>
    [name, BOOKS[books[0]-1], BOOKS[books.at(-1)-1], books.length]), expected)
  assert.deepEqual(P.groups.flatMap(group => group.books), Array.from({length:66}, (_, i) => i + 1))
  for (const [i, group] of P.groups.entries()) {
    assert.equal(group.id, i)
    for (const b of group.books) assert.equal(P.groupOf(b), group)
  }
  assert.equal(cues.length, 66)
  assert.equal(new Set(cues).size, 66)
  for (const cue of cues) assert.ok(typeof cue === 'string' && cue.trim())
  assert.match(cues[0], /Genesis/)
  assert.match(cues[40], /Mark/)
  assert.match(cues[65], /Patmos/)
})

test('The promise guide keeps each invitation in context and matches the written guide', () => {
  const readings = globalThis.SelahPromises
  const written = readFileSync(join(__dirname, '../docs/guide.md'), 'utf8')
  assert.match(guide[0].question, /never turn away anyone who comes to Him .John 6:37/)
  assert.match(kjv[42][5][36], /in no wise cast out/)
  assert.equal(new Set(readings.map(r => r.group)).size, 6)
  assert.equal(new Set(readings.map(r => String(r.ref))).size, readings.length)
  for (const [b,c,v] of [[43,6,37],[66,3,20],[24,29,13],[24,32,40],[58,13,5],[40,28,20]]) {
    assert.ok(readings.slice(0,6).some(({ref:[book,ch,start,end]}) =>
      book === b && ch === c && start <= v && v <= end))
  }
  for (const {title,note,group,ref:[b,c,start,end]} of readings) {
    assert.ok(group && title && note && end >= start && start >= 1)
    const name = BOOKS[b-1].replace(/^Psalms$/, 'Psalm')
    const label = name+' '+c+':'+start+'–'+end
    assert.ok(written.replaceAll('Psalms ', 'Psalm ').includes('['+label+']'), label)
  }
})

test('Every guided range is in bounds in every edition, including omitted verse slots', () => {
  assert.equal(guide.length, 12)
  assert.equal(new Set(guide.map(scene => scene.title)).size, guide.length)
  const plan = P.restore({guided:false, book:19, pace:'quick', speed:120,
    positions:{19:kjv[18].slice(0,118).flat().length}})
  let start = 1
  for (const {id} of VERSIONS) {
    const bible = id === 'KJV' ? kjv : unpack(id)
    for (const {ref:[b,c,first,last]} of globalThis.SelahPromises) {
      const verses = bible[b-1][c-1].slice(first-1,last)
      assert.equal(verses.length, last-first+1)
      assert.ok(verses.every(Boolean), id+' '+BOOKS[b-1]+' '+c+':'+first+'–'+last)
    }
    // Switch edition between breaks in the same chapter.
    const next = P.reading(plan, bible)
    assert.deepEqual([next.b, next.c, next.start], [19,119,start])
    assert.equal(P.finish(plan, next, bible), true)
    start = next.end + 1
    for (const {title, context, ranges, question} of guide) {
      assert.ok(title.trim() && context.trim() && question.trim() && ranges.length)
      for (const [b,c,first,last] of ranges) {
        const lines = bible[b-1]?.[c-1]
        const ref = id + ' ' + [b,c,first,last].join(':')
        assert.ok([b,c,first,last].every(Number.isInteger), ref)
        assert.ok(lines && first >= 1 && last >= first && last <= lines.length, ref)
        const verses = lines.slice(first-1, last)
        assert.ok(verses.some(Boolean), ref)
        for (const [i, text] of verses.entries()) {
          assert.equal(typeof text, 'string', ref)
          if (!text) {
            assert.notEqual(id, 'KJV')
            assert.deepEqual([b,c,first+i], [44,8,37], ref)
          }
        }
      }
    }
  }
})

test('The self-paced guide always presents the whole scene and saves one scene at a time', () => {
  let plan = P.restore()
  assert.equal(plan.guided, true)
  for (const [i, scene] of guide.entries()) {
    for (const pace of paces) {
      Object.assign(plan, { pace, speed: pace === 'quick' ? 60 : 600 })
      const part = P.reading(plan, kjv)
      assert.equal(part.scene, i)
      assert.deepEqual(part.ranges, scene.ranges)
      assert.equal(part.question, scene.question)
      assert.equal(part.title, scene.title)
      assert.equal(part.context, scene.context)
      assert.equal(part.id, scene.ranges[0].slice(0,3).join(':'))
    }
    const part = P.reading(plan, kjv)
    assert.equal(P.finish(plan, part, kjv), true)
    assert.equal(P.finish(plan, part, kjv), false)
    plan = serialize(plan)
    assert.equal(plan.scene, i + 1)
    assert.deepEqual(plan.positions, {})
  }
  assert.equal(P.reading(plan, kjv), null)
})

test('Guide, book and last selected book in each section resume independently', () => {
  let plan = P.restore()
  P.finish(plan, P.reading(plan, kjv), kjv)
  for (const b of [41,2,43]) {
    P.select(plan, b)
    assert.equal(plan.guided, false)
    assert.equal(P.reading(plan, kjv).start, 1)
    P.finish(plan, P.reading(plan, kjv), kjv)
  }
  plan = serialize(plan)
  assert.equal(plan.selected[0], 2)
  assert.equal(plan.selected[5], 43)
  assert.equal(plan.scene, 1)
  assert.equal(P.passage(plan, 41, kjv).id, '41:2:1')
  assert.equal(P.passage(plan, 43, kjv).id, '43:2:1')
  plan.guided = true
  assert.deepEqual(P.reading(plan, kjv).ranges, guide[1].ranges)
  P.select(plan, 41)
  assert.equal(P.reading(plan, kjv).id, '41:2:1')
})

test('Book readings default to one whole chapter at a time across all 66 books', () => {
  const plan = P.restore()
  assert.equal(plan.pace, 'chapter')
  let chapters = 0
  for (let b = 1; b <= BOOKS.length; b++) {
    P.select(plan, b)
    for (const [i, verses] of kjv[b-1].entries()) {
      const part = P.reading(plan, kjv)
      assert.deepEqual([part.b,part.c,part.start,part.resumeVerse,part.end], [b,i+1,1,1,verses.length])
      assert.equal(P.finish(plan, part, kjv), true)
      chapters++
    }
    assert.equal(plan.positions[b], P.total(b))
  }
  assert.equal(chapters, 1189)
})

test('Upgrade only the old default pace and remember later timed choices', () => {
  const old = {pace:'passage', speed:180, portion:'usual'}
  assert.equal(P.restore(old).pace, 'chapter')
  for (const prefs of [{speed:120}, {portion:'custom'}, {portion:'less'}, {portion:'more'}]) {
    assert.equal(P.restore({...old, ...prefs}).pace,'passage')
  }
  for (const pace of ['quick','long','chapter']) assert.equal(P.restore({...old, pace}).pace,pace)
  const plan = P.restore(old)
  plan.pace = 'passage'
  assert.equal(serialize(plan).pace, 'passage')
})

test('A partially read chapter reopens in full and only counts unread verses', () => {
  const plan = P.restore({guided:false,book:41,pace:'passage',speed:180,portion:'usual',positions:{41:8}})
  const chapter = P.reading(plan,kjv)
  assert.deepEqual([chapter.id,chapter.start,chapter.resumeVerse,chapter.end], ['41:1:1',1,9,45])
  assert.equal(P.finish(plan,{...chapter,resumeVerse:1},kjv),false)
  assert.equal(plan.positions[41],8)
  plan.pace = 'passage'
  const short = P.reading(serialize(plan),kjv)
  assert.deepEqual([short.start,short.end], [9,13])
  assert.equal(P.finish(plan,short,kjv),true)
  plan.pace = 'chapter'
  assert.equal(P.finish(plan,chapter,kjv),false)
  const updated = P.reading(plan,kjv)
  assert.equal(updated.resumeVerse,14)
  assert.equal(P.finish(plan,updated,kjv),true)
  assert.equal(plan.positions[41],45)
  assert.equal(P.reading(serialize(plan),kjv).id,'41:2:1')
})

test('Changing pace mid-chapter counts every KJV verse exactly once', () => {
  const speeds = [60, 180, 375, 600, 100]
  let steps = 0, seen = 0
  for (const group of P.groups) {
    const plan = P.restore({ guided:false, book:group.books[0] })
    for (const b of group.books) {
      assert.equal(plan.book, b)
      let offset = 0
      for (const [c, verses] of kjv[b-1].entries()) {
        let start = 1
        while (start <= verses.length) {
          plan.speed = speeds[steps % speeds.length]
          plan.pace = paces[steps % paces.length]
          const part = P.reading(plan, kjv)
          assert.deepEqual([part.b,part.c,part.resumeVerse,part.offset], [b,c+1,start,offset])
          assert.equal(part.start, plan.pace === 'chapter' ? 1 : start)
          assert.ok(Number.isInteger(part.end) && part.end >= start && part.end <= verses.length)
          if (plan.pace === 'chapter') assert.equal(part.end, verses.length)
          offset += part.end - start + 1
          assert.equal(P.finish(plan, part, kjv), true)
          assert.equal(plan.positions[b], offset)
          start = part.end + 1
          steps++
        }
      }
      assert.equal(offset, P.total(b))
      seen += offset
    }
    assert.equal(P.reading(plan, kjv), null)
  }
  assert.equal(seen, 31102)
})

test('Speed adjusts the word budget and longer settings reach farther in a long chapter', () => {
  const positions = {19: kjv[18].slice(0,118).flat().length} // Psalm 119
  const plan = P.restore({guided:false, book:19, positions})
  const end = (pace, speed) => P.reading({...plan, pace, speed}, kjv).end
  assert.ok(end('quick', 60) < end('quick', 180))
  assert.ok(end('quick', 180) < end('passage', 180))
  assert.ok(end('passage', 180) < end('long', 180))
  assert.ok(end('long', 180) < end('chapter', 180))
  assert.equal(end('chapter', 60), 176)
})

test('Less and more always change the range when another whole verse fits', () => {
  assert.equal(P.restore({speed:120}).portion,'custom')
  assert.equal(P.restore({portion:'invalid'}).portion,'usual')
  for (const pace of ['quick','passage','long']) {
    for (let b=1; b<=66; b++) {
      const plan = P.restore({guided:false, book:b})
      plan.pace = pace
      plan.positions[b] = 0
      for (const verses of kjv[b-1]) {
        const {start,end} = P.passage(plan,b,kjv)
        const less = P.passage({...plan,portion:'less'},b,kjv)
        const more = P.passage({...plan,portion:'more'},b,kjv)
        assert.equal(less.start,start)
        assert.equal(more.start,start)
        assert.ok(less.end >= start && (end === start ? less.end === start : less.end < end))
        assert.ok(more.end <= verses.length && (end === verses.length ? more.end === end : more.end > end))
        plan.positions[b] += verses.length
      }
    }
  }
})

test('A stale or invalid reading never advances the cursor', () => {
  function reject(plan, part) {
    const before = structuredClone(plan)
    assert.equal(P.finish(plan, part, kjv), false)
    assert.deepEqual(plan, before)
  }
  const plan = P.restore({guided:false, book:41})
  const part = P.reading(plan, kjv)
  reject(plan, null)
  reject(plan, {})
  for (const bad of [{id:'1:1:1'}, {end:9}, {scene:0}, {offset:8}, {b:42}, {c:2}, {start:2}]) {
    reject(plan, {...part, ...bad})
  }
  plan.pace = 'quick'
  reject(plan, part)
  plan.guided = true
  const scene = P.reading(plan, kjv)
  reject(plan, {...scene, ranges: scene.ranges.slice(0,1)})
  reject(plan, {...scene, scene:1})
  plan.scene = guide.length
  reject(plan, scene)
  reject(plan, {})
})

test('Invalid saved settings cannot select an unknown reference or corrupt progress', () => {
  const plan = P.restore({book:67, speed:-1, pace:'unknown', interval:0, scene:999,
    selected:{0:43,1:6}, positions:{1:-1,2:1.5,3:1,4:99999,68:1}})
  assert.equal(plan.book, 41)
  assert.deepEqual(plan.positions, {3:1})
  assert.equal(plan.selected[0], undefined)
  assert.equal(plan.selected[1], 6)
  assert.equal(plan.scene, 0)
  assert.equal(plan.pace, 'chapter')
  assert.equal(plan.speed, 180)
  assert.equal(plan.interval, 30)
  const before = structuredClone(plan)
  P.select(plan, 67)
  assert.deepEqual(plan, before)
})

test('A reminder keeps its deadline through pauses, snoozes, missed ticks and completion', () => {
  const now = 123456
  const status = (state, elapsed) => P.clock(state, 'status', now + elapsed)
  assert.equal(status({}, 0), -1)
  assert.deepEqual(P.clock({}, 'done', now, 15), {})
  assert.deepEqual(P.clock({}, 'snooze', now), {})
  const running = P.clock({}, 'start', now, 15)
  assert.equal(status(running, 0), 900)
  assert.equal(status(running, 1001), 899)
  const paused = P.clock(running, 'pause', now+1001)
  assert.equal(status(paused, 3600000), -2)
  assert.deepEqual(P.clock(paused, 'done', now+2000, 15), paused)
  const resumed = P.clock(paused, 'resume', now+3600000)
  assert.equal(status(resumed, 3600000), 899)
  assert.equal(status(resumed, 4498999), 1)
  assert.equal(status(resumed, 4499000), 0)
  assert.equal(status(resumed, 4800000), 0)
  const snoozed = P.clock(resumed, 'snooze', now+4800000)
  assert.equal(status(snoozed, 4800000), 300)
  const restarted = P.clock(snoozed, 'done', now+5100000, 15)
  assert.equal(status(restarted, 5100000), 900)
  assert.equal(status(P.clock(restarted, 'stop', now+5200000), 5200000), -1)
  for (const value of [0, 241, '5', 2.5, NaN]) assert.equal(P.minutes(value), 30)
  for (const value of [1, 45, 240]) assert.equal(P.minutes(value), value)
})
