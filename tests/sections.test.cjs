'use strict'
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { join } = require('node:path')
const { gunzipSync } = require('node:zlib')
const { runInNewContext } = require('node:vm')

const read = name => readFileSync(join(__dirname, '../app', name), 'utf8')
const context = { SelahChunks: {} }
runInNewContext(read('data/KJV.js'), context)
runInNewContext(read('sections.js'), context)
const bible = JSON.parse(gunzipSync(Buffer.from(context.SelahChunks.KJV, 'base64')))
const { SelahSections: regular, SelahQuick: quick } = context

test('The checked-in passage indexes reproduce exactly from offline sources', async () => {
  const { generate } = await import('../scripts/sections.mjs')
  assert.equal(read('sections.js').replaceAll('\r\n', '\n'), generate())
})

for (const [name, index, min, max, limit] of [
  ['Standard', regular, 100, 300, 340],
  ['Quick', quick, 35, 100, 120]
]) {
  test(name + ' passages cover every KJV verse exactly once, in order, within a chapter', () => {
    let verseCount = 0, chapterCount = 0, passages = 0, inRange = 0
    let cuts = 0, stops = 0
    assert.equal(index.length, 66)
    for (const [b, book] of bible.entries()) {
      assert.equal(index[b].length, book.length)
      for (const [c, verses] of book.entries()) {
        const ref = (b + 1) + ':' + (c + 1)
        const ends = index[b][c]
        let start = 0
        for (const end of ends) {
          assert.ok(Number.isInteger(end) && end > start && end <= verses.length, ref)
          const words = verses.slice(start, end).join(' ').trim().split(/\s+/).length
          assert.ok(words > 0 && words <= limit, ref + ' has ' + words + ' words')
          if (words >= min && words <= max) inRange++
          if (end < verses.length) {
            cuts++
            if (/[.!?]\)?$/.test(verses[end - 1])) stops++
          }
          verseCount += end - start
          start = end
          passages++
        }
        assert.equal(start, verses.length, ref)
        chapterCount++
      }
    }
    assert.equal(chapterCount, 1189)
    assert.equal(verseCount, 31102)
    assert.ok(inRange / passages > 0.90, 'Most passages should fit the intended reading time')
    assert.ok(stops / cuts > 0.95, 'Prefer complete sentences within chapters')
  })
}

test('Quick mode only subdivides existing readings, so standard endpoints remain valid', () => {
  regular.forEach((book, b) => book.forEach((ends, c) => {
    for (const end of ends) assert.ok(quick[b][c].includes(end))
  }))
})

test('Keep short psalms and strongly supported opening passages together', () => {
  assert.deepEqual([...regular[18][22]], [6]) // Psalm 23
  assert.ok(regular[18][118].every(end => end % 8 === 0)) // Psalm 119 stanzas
  assert.deepEqual([...regular[39][0]], [17, 25]) // Matthew, genealogy and birth
  assert.equal(regular[39][4][0], 12) // Beatitudes
  assert.equal(regular[40][0][0], 8) // Mark, John the Baptist
  assert.equal(regular[42][0][0], 18) // John, prologue
  assert.equal(regular[63][0].at(-1), 14) // 3 John in this KJV
})
