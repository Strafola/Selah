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
const through = n => Array.from({length:n}, (_,i) => i+1)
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
  const plan = P.restore({mode:'reader', unit:'section', chapters:{}})
  let psalm = 119, start = 1
  for (const {id} of VERSIONS) {
    const bible = id === 'KJV' ? kjv : unpack(id)
    for (const {ref:[b,c,first,last]} of globalThis.SelahPromises) {
      const verses = bible[b-1][c-1].slice(first-1,last)
      assert.equal(verses.length, last-first+1)
      assert.ok(verses.every(Boolean), id+' '+BOOKS[b-1]+' '+c+':'+first+'–'+last)
    }
    // Changing edition leaves the next verse and section boundaries intact.
    if (start>kjv[18][psalm-1].length) {
      assert.equal(P.firstUnread(plan,19,psalm),null)
      psalm++
      start=1
    }
    assert.equal(P.firstUnread(plan,19,psalm), '19:'+psalm+':'+start)
    const section = P.range(plan,19,psalm,start)
    assert.equal(section[2], start)
    assert.ok(bible[18][psalm-1][section[3]-1], id)
    P.mark(plan,[section])
    start = section[3]+1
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

test('Both reading sizes leave the full guide intact and completion records every passage', () => {
  let plan = P.restore()
  for (const [i, scene] of guide.entries()) {
    for (const unit of ['section','chapter']) {
      plan.unit = unit
      const part = P.reading(plan)
      assert.equal(part.scene, i)
      assert.deepEqual(part.ranges, scene.ranges)
      assert.equal(part.question, scene.question)
      assert.equal(part.title, scene.title)
      assert.equal(part.context, scene.context)
      assert.equal(part.id, scene.ranges[0].slice(0,3).join(':'))
    }
    const part = P.reading(plan)
    assert.ok(P.mark(plan,part.ranges))
    const total = scene.ranges.reduce((sum,[,,start,end]) => sum+end-start+1,0)
    assert.deepEqual(P.studyProgress(plan,i), {read:total,total,complete:true})
    assert.equal(P.firstPassage(plan,i), 0)
    plan.scene = P.nextStudy(plan,i)
    plan = serialize(plan)
    assert.equal(plan.scene, i+1)
    for (const [b,c,start,end] of part.ranges) {
      const read = plan.chapters[b+':'+c]
      for (let v=start; v<=end; v++) assert.ok(read.includes(v))
    }
  }
  assert.equal(P.reading(plan), null)
})

test('Study progress follows the exact verses read in either view, including overlaps and Undo', () => {
  const plan = P.restore()
  assert.deepEqual(P.studyProgress(plan,0), {read:0,total:72,complete:false})
  P.mark(plan,[[43,1,1,10],[43,6,20,52]])
  assert.deepEqual(P.studyProgress(plan,0), {read:40,total:72,complete:false})
  assert.equal(P.firstPassage(plan,0), 0)
  const change = P.mark(plan,[[43,1,9,51]])
  assert.deepEqual(P.studyProgress(plan,0), {read:48,total:72,complete:false})
  assert.equal(P.firstPassage(plan,0), 2)
  P.undo(plan,change)
  assert.equal(P.firstPassage(plan,0), 0)
  assert.equal(P.studyProgress(plan,0).read, 40)
  P.mark(plan,[[43,3,9,21]])
  assert.equal(P.studyProgress(plan,2).read, 13)
  assert.equal(P.studyProgress(plan,10).read, 13)
})

test('Finishing study 12 returns to the first gap until all studies are read', () => {
  const plan = P.restore()
  P.mark(plan,[...guide[0].ranges,...guide[11].ranges])
  assert.equal(P.nextStudy(plan,11), 1)
  assert.equal(P.nextStudy(plan,10), 11)
  P.mark(plan,guide.slice(1,11).flatMap(study => study.ranges))
  assert.equal(P.nextStudy(plan,11), guide.length)
  plan.scene = guide.length
  assert.equal(serialize(plan).scene, guide.length)
})

test('Reopening keeps a chosen passage or reflection and the whole study preference', () => {
  const plan = P.restore()
  assert.equal(plan.wholeStudy, false)
  assert.equal(plan.step, 0)
  P.mark(plan,[guide[0].ranges[0]])
  plan.wholeStudy = true
  for (const step of [0,2,guide[0].ranges.length]) {
    plan.step = step
    const resumed = serialize(plan)
    assert.equal(resumed.step, step)
    assert.equal(resumed.wholeStudy, true)
  }
  for (const step of [undefined,-1,1.5,guide[0].ranges.length+1]) {
    assert.equal(P.restore({...plan,step}).step, 1)
  }
})

test('An old completion flag cannot skip unread studies on upgrade or import', () => {
  const plan = P.restore({scene:guide.length,positions:{43:18}})
  assert.equal(plan.scene, 0)
  assert.equal(plan.step, 1)
  assert.deepEqual(plan.chapters, {'43:1':through(18)})
  P.mark(plan,[...guide[0].ranges,guide[1].ranges[0],...guide[11].ranges])
  const old = {scene:guide.length,chapters:plan.chapters}
  const file = {selah:2,marks:{},progress:old}
  for (const restored of [P.restore(old),P.mergeBackup(file,{},P.restore()).plan]) {
    assert.equal(restored.scene, 1)
    assert.equal(restored.step, 1)
    assert.deepEqual(restored.chapters, old.chapters)
  }
})

test('New readers and empty old saves start with no verses marked', () => {
  for (const saved of [undefined, null, {}, {positions:{}}, {positions:{41:0}}]) {
    const plan = P.restore(saved)
    assert.equal(plan.mode, 'guide')
    assert.equal(plan.unit, 'chapter')
    assert.deepEqual(plan.chapters, {})
    assert.equal(P.firstUnread(plan,41), '41:1:1')
  }
  const plan = P.restore({guided:false,book:41})
  assert.equal(plan.mode, 'reader')
  assert.equal(P.resume(plan,41), '41:1:1')
})

test('Old positions count the first N verses independently across chapter and book boundaries', () => {
  const saved = {guided:false,book:41,scene:4,interval:15,pace:'chapter',positions:{41:53,43:51}}
  const original = structuredClone(saved)
  const plan = P.restore(saved)
  assert.deepEqual(saved, original)
  assert.equal(plan.mode, 'reader')
  assert.equal(plan.scene, 4)
  assert.equal(plan.interval, 15)
  assert.deepEqual(plan.chapters, {'41:1':through(45), '41:2':through(8), '43:1':through(51)})
  assert.equal(P.firstUnread(plan,41,1), null)
  assert.equal(P.resume(plan,41), '41:2:9')
  assert.equal(P.resume(plan,43), '43:2:1')
  assert.deepEqual(P.range(plan,41,2,9), [41,2,1,28])
  assert.deepEqual(serialize(plan).chapters, plan.chapters)
})

test('Upgrade keeps the old save and only sets the reader destination once', () => {
  const old = JSON.stringify({guided:false,book:41,pace:'quick',positions:{41:8}})
  const storage = new Map([['selah.breaks.v1',old],['selah-terminal.location','"43:1:1"']])
  const source = readFileSync(join(__dirname,'../app/progress.js'),'utf8')
  function launch() {
    const Selah = {}
    const localStorage = {
      getItem: key => storage.get(key) ?? null,
      setItem: (key,value) => storage.set(key,value),
      removeItem: key => storage.delete(key)
    }
    runInNewContext(source,{Selah,SelahPlan:P,localStorage,window:{addEventListener(){}}})
    return Selah.progress
  }
  const first = launch()
  assert.equal(first.plan.mode, 'reader')
  assert.equal(first.plan.unit, 'section')
  assert.equal(first.start, '41:1:9')
  assert.equal(JSON.parse(storage.get('selah-terminal.location')), '41:1:9')
  assert.equal(storage.get('selah.breaks.v1'), old)
  P.mark(first.plan,[[41,1,9,13]])
  first.save()
  storage.set('selah-terminal.location','"43:3:16"')
  const reopened = launch()
  assert.equal(P.firstUnread(reopened.plan,41), '41:1:14')
  assert.equal(JSON.parse(storage.get('selah-terminal.location')), '43:3:16')
  assert.equal(storage.get('selah.breaks.v1'), old)
})

test('A finished book stays finished and resumes in the next unfinished book', () => {
  const plan = P.restore({guided:false,book:41,positions:{41:kjv[40].flat().length,42:2}})
  assert.equal(P.firstUnread(plan,41), null)
  for (const [i, verses] of kjv[40].entries()) {
    assert.deepEqual(plan.chapters['41:'+(i+1)], through(verses.length))
  }
  assert.equal(P.resume(serialize(plan),41), '42:1:3')
  const gospels = Object.fromEntries([40,41,42,43].map(b => [b,kjv[b-1].flat().length]))
  assert.equal(P.resume(P.restore({positions:gospels}),43), '44:1:1')
})

test('Former short readings use sections and the new choice survives reopening', () => {
  for (const pace of ['quick','passage','long']) {
    const plan = P.restore({guided:false,book:41,pace,paceVersion:2,positions:{41:10}})
    assert.equal(plan.unit, 'section')
    assert.equal(P.resume(plan,41), '41:1:11')
    assert.deepEqual(P.range(plan,41,1,11), [41,1,9,13])
    assert.equal(serialize(plan).unit, 'section')
    plan.unit = 'chapter'
    assert.deepEqual(P.range(serialize(plan),41,1,11), [41,1,1,45])
  }
})

test('Whole chapters and sections use the same 31,102 verse numbers across all 66 books', () => {
  const whole = P.restore()
  const sections = P.restore({chapters:{}, unit:'section'})
  let total = 0
  for (const [i,book] of kjv.entries()) {
    const b = i+1
    for (const [j,verses] of book.entries()) {
      const c = j+1
      const chapter = P.range(whole,b,c)
      assert.deepEqual(chapter, [b,c,1,verses.length])
      P.mark(whole,[chapter])
      let start = 1
      for (const end of SelahSections[i][j]) {
        const section = [b,c,start,end]
        assert.deepEqual(P.range(sections,b,c,start), section)
        assert.deepEqual(P.range(sections,b,c,end), section)
        P.mark(sections,[section])
        start = end+1
      }
      assert.deepEqual(sections.chapters[b+':'+c], through(verses.length))
      total += verses.length
    }
    assert.equal(P.firstUnread(whole,b), null)
    assert.equal(P.firstUnread(sections,b), null)
  }
  assert.equal(total, 31102)
  assert.equal(Object.keys(whole.chapters).length, 1189)
  assert.deepEqual(serialize(sections).chapters, whole.chapters)
  assert.equal(P.resume(whole,66), null)
})

test('Reading chapters and sections out of order leaves every earlier gap open', () => {
  let plan = P.restore()
  P.mark(plan,[P.range(plan,41,2)])
  assert.equal(P.firstUnread(plan,41), '41:1:1')
  assert.equal(P.firstUnread(plan,41,2), null)
  plan.unit = 'section'
  P.mark(plan,[P.range(plan,41,1,14)])
  P.mark(plan,[P.range(plan,41,1,1)])
  plan = serialize(plan)
  assert.equal(P.firstUnread(plan,41), '41:1:9')
  P.mark(plan,[P.range(plan,41,1,10)])
  assert.equal(P.firstUnread(plan,41), '41:1:21')
  plan.unit = 'chapter'
  P.mark(plan,[P.range(plan,41,1)])
  assert.deepEqual(plan.chapters['41:1'], through(45))
  assert.equal(P.firstUnread(plan,41), '41:3:1')
  assert.equal(plan.scene, 0)
})

test('Next unread looks ahead in the same book before returning to skipped verses', () => {
  const plan = P.restore()
  P.mark(plan,[[43,3,1,11]])
  assert.equal(P.nextUnread(plan,43,3,11), '43:3:12')
  P.mark(plan,[[43,3,13,19]])
  assert.equal(P.nextUnread(plan,43,3,19), '43:3:20')
  P.mark(plan,[[43,3,20,36],[43,4,1,54],[43,5,1,3]])
  assert.equal(P.nextUnread(plan,43,3,36), '43:5:4')
  P.mark(plan,[[43,21,1,25]])
  assert.equal(P.nextUnread(plan,43,21,25), '43:1:1')
})

test('Undo a whole chapter without losing earlier sections or progress in other chapters', () => {
  const plan = P.restore({positions:{41:8}})
  P.mark(plan,[[41,1,14,20],[41,3,1,3]])
  const before = structuredClone(plan.chapters)
  const change = P.mark(plan,[P.range(plan,41,1)])
  assert.ok(change)
  assert.equal(P.firstUnread(plan,41), '41:2:1')
  assert.deepEqual(plan.chapters['41:1'], through(45))
  P.undo(plan,change)
  assert.deepEqual(plan.chapters, before)
  assert.equal(P.firstUnread(plan,41), '41:1:9')
})

test('Guide Undo restores the study and preserves verses already read in Bible reader', () => {
  const plan = P.restore()
  P.mark(plan,[[43,1,1,8],[43,6,25,28]])
  const before = structuredClone(plan.chapters)
  plan.step = 1
  const change = {...P.mark(plan,guide[0].ranges),scene:plan.scene,step:plan.step}
  plan.scene = 1
  plan.step = 0
  assert.equal(P.firstUnread(plan,43,1), '43:1:19')
  assert.equal(P.firstUnread(plan,58,1), null)
  P.undo(plan,change)
  assert.equal(plan.scene, 0)
  assert.equal(plan.step, 1)
  assert.deepEqual(plan.chapters, before)
  assert.equal(P.firstUnread(plan,43,1), '43:1:9')
})

test('Invalid ranges cannot partially update progress', () => {
  const plan = P.restore()
  for (const bad of [[41,1,0,1],[41,1,3,1],[41,1,1,46],[67,1,1,1],[41,1,1.5,2]]) {
    assert.equal(P.mark(plan,[[41,1,1,8],bad]), false)
  }
  assert.equal(plan.scene, 0)
  assert.deepEqual(plan.chapters, {})
})

test('Repeated, unordered verse numbers are normalized and invalid chapters are ignored', () => {
  const plan = P.restore({chapters:{'41:1':[4,3,1,1], '42:99':[1], '01:1':[2], '64:1':[15]}})
  assert.deepEqual(plan.chapters, {'41:1':[1,3,4]})
  assert.equal(P.firstUnread(plan,41), '41:1:2')
})

test('A bad saved verse leaves the other read verses intact but still fails backup validation', () => {
  const chapters = {'43:3':[1,2,37,4], '41:1':[0,5,2.5,4,'6',null]}
  const plan = P.restore({chapters})
  assert.deepEqual(plan.chapters, {'43:3':[1,2,4], '41:1':[4,5]})
  assert.equal(P.firstUnread(plan,43,3), '43:3:3')
  const file = {selah:2,marks:{},progress:{scene:0,chapters}}
  assert.throws(() => P.mergeBackup(file,{},plan), /Invalid chapter progress/)
})

test('Invalid saved settings and impossible offsets are ignored', () => {
  const plan = P.restore({book:67, speed:-1, pace:'unknown', interval:0, scene:999,
    positions:{1:-1,2:1.5,3:1,4:99999,68:1}})
  assert.deepEqual(plan.chapters, {'3:1':[1]})
  assert.equal(plan.scene, 0)
  assert.equal(plan.unit, 'chapter')
  assert.equal(plan.speed, 180)
  assert.equal(plan.interval, 30)
})

test('An old study file adds annotations while preserving local progress and notes', () => {
  const plan = P.restore({scene:3,positions:{41:8}})
  const marks = {'41:1:3':{note:'Keep this',bookmark:true}}
  const old = {selah:1,marks:{'41:1:3':{note:'Earlier',highlight:'Green'},'64:1:15':{note:'Legacy'}}}
  const merged = P.mergeBackup(old,marks,plan)
  assert.deepEqual(merged.marks, {
    '41:1:3':{note:'Keep this',bookmark:true,highlight:'Coral'},'64:1:15':{note:'Legacy'}
  })
  assert.equal(merged.plan.scene, 3)
  assert.deepEqual(merged.plan.chapters, {'41:1':through(8)})
})

test('A new study backup merges verses by chapter and keeps the furthest study', () => {
  const marks = {'43:1:1':{note:'Word',highlight:'Blue',bookmark:true}}
  const source = P.restore({scene:4})
  P.mark(source,[[41,1,3,6],[43,1,1,18]])
  const raw = JSON.parse(JSON.stringify(P.backup(marks,source)))
  assert.equal(raw.selah, 3)
  assert.deepEqual(raw.passages, [])
  assert.deepEqual(raw.marks, marks)
  assert.deepEqual(raw.progress, {chapters:source.chapters,scene:4})
  const local = P.restore({unit:'section',scene:1,chapters:{'41:1':through(4)}})
  P.mark(local,[[41,3,1,1]])
  const merged = P.mergeBackup(raw,{},local)
  assert.deepEqual(merged.marks, marks)
  assert.equal(merged.plan.unit, 'section')
  assert.equal(merged.plan.scene, 4)
  assert.deepEqual(merged.plan.chapters, {'41:1':through(6),'41:3':[1],'43:1':through(18)})
  merged.plan.scene = 5
  const again = P.mergeBackup(raw,merged.marks,merged.plan)
  assert.equal(again.plan.scene, 5)
  assert.deepEqual(again.plan.chapters, merged.plan.chapters)
})

test('A study backup includes saved passages and imports each range once in local order', () => {
  const plan = P.restore()
  const local = [[41,1,1,8],[43,1,1,18]]
  const incoming = [[43,1,1,18],[43,1,1,51],[43,3,16,16]]
  const before = structuredClone(local)
  const file = JSON.parse(JSON.stringify(P.backup({},plan,incoming)))
  assert.deepEqual(file.passages, incoming)
  assert.ok(file.passages.every(P.validRange))
  file.passages.push([43,3,16,16])
  const merged = P.mergeBackup(file,{},plan,local)
  assert.deepEqual(merged.passages, [...before,[43,1,1,51],[43,3,16,16]])
  assert.deepEqual(local, before)
  const again = P.mergeBackup(file,{},plan,merged.passages)
  assert.deepEqual(again.passages, merged.passages)
})

test('Version 1 and 2 backups leave saved passages alone', () => {
  const local = [[19,23,1,6],[43,3,16,16]]
  const marks = {'41:1:1':{bookmark:true}}
  const progress = {scene:0,chapters:{'41:1':[1,2]}}
  for (const file of [{selah:1,marks},{selah:2,marks,progress}]) {
    const merged = P.mergeBackup(file,{},P.restore(),local)
    assert.deepEqual(merged.passages, local)
    assert.deepEqual(merged.marks, marks)
    assert.deepEqual(merged.plan.chapters, file.progress?.chapters || {})
  }
})

test('Malformed saved passages reject the entire import without changing local entries', () => {
  const plan = P.restore()
  const marks = {'41:1:1':{bookmark:true}}
  const local = [[19,23,1,6]]
  const before = structuredClone({plan,marks,local})
  const file = P.backup({'43:1:1':{note:'Incoming'}},P.restore({positions:{43:18}}))
  const invalid = [null,{},[41,1,1],[41,1,1,2,3],['41',1,1,2],[67,1,1,2],
    [41,17,1,2],[41,1,0,2],[41,1,3,2],[41,1,1,46],[41,1,1.5,2]]
  for (const range of invalid) assert.equal(P.validRange(range), false)
  for (const passages of [undefined,null,{},...invalid.map(range => [[43,1,1,18],range])]) {
    assert.throws(() => P.mergeBackup({...file,passages},marks,plan,local))
    assert.deepEqual({plan,marks,local}, before)
  }
})

test('Malformed backups are rejected before local entries change', () => {
  const plan = P.restore({scene:2,positions:{41:2}})
  const marks = {'41:1:1':{bookmark:true}}
  const before = structuredClone({marks,plan})
  for (const raw of [
    {selah:4,marks:{}}, {selah:3,marks:{},passages:[]}, {selah:1,marks:[]}, {selah:1,marks:{'67:1:1':{note:'bad'}}},
    {selah:2,marks:{}}, {selah:2,marks:{},progress:{scene:0,chapters:{'41:1':[1,46]}}}
  ]) {
    assert.throws(() => P.mergeBackup(raw,marks,plan))
    assert.deepEqual({marks,plan}, before)
  }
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
