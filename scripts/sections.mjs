// Regenerate the offline passage indexes from bundled KJV text and numerical
// OpenBible.info section evidence. See SOURCES.txt for provenance and license.
// Usage: node scripts/sections.mjs [--check]
import { readFileSync, writeFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const source = new URL('../sources/bible-section-counts.tsv', import.meta.url)
const output = new URL('../app/sections.js', import.meta.url)
const kjv = new URL('../app/data/KJV.js', import.meta.url)
const books = ('Gen Exod Lev Num Deut Josh Judg Ruth 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Esth ' +
  'Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal ' +
  'Matt Mark Luke John Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Thess 2Thess 1Tim 2Tim Titus Phlm ' +
  'Heb Jas 1Pet 2Pet 1John 2John 3John Jude Rev').split(' ')

function readKJV() {
  const match = readFileSync(kjv, 'utf8').match(/^globalThis\.SelahChunks\["KJV"\]="([A-Za-z0-9+/=]+)";\s*$/)
  if (!match) throw Error('Unrecognized KJV module')
  const bible = JSON.parse(gunzipSync(Buffer.from(match[1], 'base64')))
  if (bible.length !== 66 || bible.flat().length !== 1189 || bible.flat(2).length !== 31102) {
    throw Error('Check KJV book, chapter and verse counts')
  }
  return bible
}

function readSections(bible) {
  const data = readFileSync(source, 'utf8').replaceAll('\r\n', '\n')
  const digest = createHash('sha256').update(data).digest('hex')
  if (digest !== '0121f206dabda98a720fcdd853ae3bb28964c3df4794c1ae11b34466c298d672') {
    throw Error('Review changes to the OpenBible.info section counts before rebuilding')
  }
  // Count how often each section starts here. Keep an additional count of
  // exact spans for the passages contained in this chapter. Versification
  // varies in places, so these are hints only. We always walk the KJV itself
  // to preserve verses such as Mark 11:26.
  const counts = bible.map(book => book.map(chapter =>
    chapter.map(verse => ({ words: verse.trim().split(/\s+/).length, headings: 0, ends: new Map() }))))
  for (const line of data.trimEnd().split('\n')) {
    const [start, end, , count] = line.split('\t')
    const [book, chapter, verse] = start.split('.')
    const evidence = counts[books.indexOf(book)]?.[chapter - 1]?.[verse - 1]
    if (!evidence) throw Error('Unknown KJV reference ' + start)
    evidence.headings += Number(count)
    if (!(evidence.headings >= 1 && evidence.headings <= 20)) throw Error('Invalid vote total at ' + start)
    const [endBook, endChapter, last] = end.split('.')
    if (book === endBook && chapter === endChapter) evidence.ends.set(Number(last), Number(count))
  }
  return counts
}

const standard = { target: 190, min: 100, max: 300, limit: 340 }
const quick = { target: 68, min: 35, max: 100, limit: 120 }

function sizeCost(words, pace) {
  // The soft range makes room for a whole episode or a naturally short psalm.
  const outside = Math.max(pace.min - words, words - pace.max, 0)
  return ((words - pace.target) / (pace.target / 2)) ** 2 + (outside / (pace.target / 5)) ** 2
}

function breakCost(verses, votes, end) {
  // "end" is the count of verses read, hence also the zero-based index of
  // the next verse. Prefer a heading there and a complete sentence here.
  const previous = verses[end - 1]
  const count = votes[end].headings
  const heading = count ? 1.25 - 0.115 * count : 1.7
  if (/[.!?]\)?$/.test(previous)) return heading
  if (/[;:]\)?$/.test(previous)) return heading + 2
  return heading + 5
}

// Find the lowest-cost partition of [start, stop) with dynamic programming.
// Optimizing the whole span avoids stranding a few words at its end.
function divide(verses, votes, start, stop, pace) {
  const costs = [], back = []
  costs[start] = 0
  for (let end = start + 1; end <= stop; end++) {
    const boundary = end === stop ? 0 : breakCost(verses, votes, end)
    let words = 0
    costs[end] = Infinity
    for (let from = end - 1; from >= start; from--) {
      words += votes[from].words
      if (words > pace.limit) break
      // Reward preserving a complete section that editors agree on, such
      // as the prologue in John 1:1–18, even if slightly longer than usual.
      const agreement = votes[from].ends.get(end) || 0
      const cost = costs[from] + sizeCost(words, pace) + boundary - 0.06 * agreement
      if (cost < costs[end]) {
        costs[end] = cost
        back[end] = from
      }
    }
    if (back[end] === undefined) throw Error('A verse exceeds the reading limit')
  }
  const ends = []
  for (let end = stop; end > start; end = back[end]) ends.push(end)
  return ends.reverse()
}

export function generate() {
  const bible = readKJV()
  const counts = readSections(bible)
  const regular = bible.map((book, b) => book.map((verses, c) =>
    divide(verses, counts[b][c], 0, verses.length, standard)))
  // Subdivide each passage independently. Every standard endpoint is also
  // a quick endpoint so changing pace can preserve one's place exactly.
  const brief = bible.map((book, b) => book.map((verses, c) =>
    regular[b][c].flatMap((end, i, list) =>
      divide(verses, counts[b][c], list[i - 1] || 0, end, quick))))
  return '// Generated by scripts/sections.mjs. Inclusive KJV verse ends by book and chapter.\n' +
    '// Uses OpenBible.info section counts, CC BY 4.0. See SOURCES.txt.\n' +
    'globalThis.SelahSections=' + JSON.stringify(regular) + ';\n' +
    'globalThis.SelahQuick=' + JSON.stringify(brief) + ';\n'
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const data = generate()
  if (process.argv.includes('--check')) {
    if (readFileSync(output, 'utf8').replaceAll('\r\n', '\n') !== data) {
      throw Error('Passage indexes are out of date. Run node scripts/sections.mjs')
    }
    console.log('Passage indexes match the bundled KJV and section counts.')
  } else {
    writeFileSync(output, data)
    console.log('Generated app/sections.js')
  }
}
