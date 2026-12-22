'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')

// Load the same classic scripts, in the same order, as the browser.
for (const name of ['BOOKS','catalog','core']) {
  require('node:vm').runInThisContext(require('node:fs').readFileSync(path.resolve(__dirname,'../app',name+'.js'),'utf8'))
}
const { Selah: api, BOOKS, COUNTS } = globalThis
test('About, Windows and the public download use the project version',()=>{
  const version=require('../package.json').version
  const read=name=>require('node:fs').readFileSync(path.resolve(__dirname,'..',name),'utf8')
  assert.ok(read('app/index.html').includes('About Selah '+version+'</h2>'))
  assert.ok(read('windows/Selah.csproj').includes('<Version>'+version+'</Version>'))
  const tag='v'+version.replace(/^(\d+\.\d+)\.0$/,'$1')
  for(const name of ['README.md','docs/reading.md']){
    assert.ok(read(name).includes('https://github.com/Strafola/Selah/releases/download/'+tag+'/Selah.exe)'),name)
  }
})
const counts = [
  50, 40, 27, 36, 34, 24, 21, 4, 31, 24, 22, 25, 29, 36, 10, 13, 10, 42, 150, 31,
  12, 8, 66, 52, 5, 48, 12, 14, 3, 9, 1, 4, 7, 3, 3, 3, 2, 14, 4, 28, 16, 24,
  21, 28, 16, 16, 13, 6, 6, 4, 4, 5, 3, 6, 4, 3, 1, 13, 5, 5, 3, 5, 1, 1, 1, 22
]
const chapters = counts.flatMap((n, b) => Array.from({length:n}, (_, c) => (b+1) + ':' + (c+1)))

test('KJV chapter and verse ranges, including legacy study addresses',()=>{
  assert.equal(BOOKS.length,66)
  assert.equal(chapters.length,1189)
  assert.deepEqual(COUNTS.map(book=>book.length),counts)
  assert.equal(COUNTS.flat().reduce((a,b)=>a+b,0),31102)
  assert.ok(api.valid('64:1:15'))
  assert.ok(api.valid('44:8:37'))
  for(const id of chapters){
    const n=api.length(...api.parse(id))
    assert.ok(api.valid(id+':'+n))
    if(id!=='64:1')assert.ok(!api.valid(id+':'+(n+1)))
  }
})
test('Every book name and abbreviation resolves to the correct book, chapter and verse', () => {
  assert.equal(api.aliases.length, 66)
  BOOKS.forEach((name,i) => {
    assert.equal(api.findBook(name), i+1, name)
    assert.equal(api.findBook(api.aliases[i]), i+1, name)
    assert.equal(api.reference(api.aliases[i].toUpperCase() + ' 1:1'), (i+1) + ':1:1', name)
  })
  assert.equal(api.label('19:23'), 'Psalm 23')
  assert.equal(api.label('62:4:8'), '1 John 4:8')
  assert.equal(api.reference('  1 Jn. 4:8  '), '62:4:8')
  assert.equal(api.reference('Song of Songs 02:01'), '22:2:1')
  assert.equal(api.reference('Jn3.16'), '43:3:16')
  assert.equal(api.reference('Jhn 3 : 16'), '43:3:16')
  assert.equal(api.reference('119:176',19), '19:119:176')
  assert.equal(api.reference(' 23 ',19), '19:23')
})

test('Verse ranges open at the first verse, including in single-chapter books', () => {
  assert.equal(api.reference('John 3:16-18'), '43:3:16')
  assert.equal(api.reference('Jn 3:16 – 18'), '43:3:16')
  assert.equal(api.reference('3:16–18',43), '43:3:16')
  assert.equal(api.reference('Jude 5'), '65:1:5')
  assert.equal(api.reference('3 John 4'), '64:1:4')
  assert.equal(api.reference('Philemon 1-3'), '57:1:1')
  assert.equal(api.reference('Obadiah 2'), '31:1:2')
  assert.equal(api.reference('2 John 8'), '63:1:8')
  assert.equal(api.reference('Jude 1'), '65:1')
  assert.equal(api.reference('Jude 1:1'), '65:1:1')
  for(const str of ['Jude 26','John 3:16-','John 3:16-10','John 3:16-99','John 3:16-18abc']) {
    assert.equal(api.reference(str), null, str)
  }
})

test('Invalid, ambiguous and out-of-range references are rejected', () => {
  for (const str of ['', 'Jo 1', 'John -1', 'John 3:0', 'Psalm 119:177', 'Genesis 51', 'John 3:16abc']) {
    assert.equal(api.reference(str), null, str)
  }
  for (const id of [null, undefined, 1, {}, '', '0:1','43:0','43:1:0','67:1','43:1:1:1',
    '1:01','01:1:1','43:01:001','1:1:1.5','1:1:1extra']) {
    assert.equal(api.valid(id), false, String(id))
  }
})

test('Forward and backward navigation traverse every chapter and stop at both ends', () => {
  chapters.forEach((id,i) => {
    const [b,c] = api.parse(id)
    assert.equal(api.adjacent(b,c,-1), chapters[i-1] ?? null, id)
    assert.equal(api.adjacent(b,c,1), chapters[i+1] ?? null, id)
    assert.equal(api.reference(api.label(id)), id, id)
  })
})

test('Imported marks keep supported fields only and reject malformed, unaddressable or duplicate keys', () => {
  for (const bad of [null, false, 0, 'text', []]) assert.deepEqual(api.cleanMarks(bad), {})
  const raw = {
    '1:1:1': {bookmark:true, note:'A thought', highlight:'Green', extra:12},
    '43:3:16': {bookmark:'true', highlight:'Red', note:'   '},
    '43:3': {bookmark:true},
    '43:3:99': {note:'bad verse'},
    '01:1:1': {note:'noncanonical'},
    '19:23:1': {note:'x'.repeat(12001)},
    '1:1:2': {note:45, bookmark:1},
    '1:1:3': null,
    '45:14:23': {highlight:'Blue'},
    'constructor': {bookmark:true}
  }
  const cleaned = api.cleanMarks(raw)
  const { '19:23:1': longNote, ...others } = cleaned
  assert.equal(longNote.note.length,12000)
  assert.deepEqual(others, {
    '1:1:1': {bookmark:true, note:'A thought', highlight:'Coral'},
    '45:14:23': {highlight:'Blue'}
  })
  assert.deepEqual(api.cleanMarks(cleaned), cleaned)
  assert.equal(raw['19:23:1'].note.length, 12001)
  for (const highlight of api.colors) {
    const mark = {'43:1:1':{highlight}}
    assert.deepEqual(api.cleanMarks(mark), mark)
  }
})

const fs=require('node:fs')
const vm=require('node:vm')
const zlib=require('node:zlib')
function unpack(id){
  const src=fs.readFileSync(path.join(__dirname,'../app/data',id+'.js'),'utf8')
  const sandbox={SelahChunks:{}}
  vm.runInNewContext(src,sandbox)
  return JSON.parse(zlib.gunzipSync(Buffer.from(sandbox.SelahChunks[id],'base64')))
}
test('Every translation contains all 66 books, with stable verse numbering and clean text',()=>{
  assert.deepEqual(VERSIONS.map(v=>v.id),['AKJV','ASV','ERV','KJV','BSB','YLT','DARBY','BBE','RV','NHEB','GENEVA','COV'])
  let total=0
  for(const {id} of VERSIONS){
    const bible=unpack(id)
    assert.deepEqual(bible.map(b=>b.map(c=>c.length)),COUNTS,id)
    let count=0
    for(const book of bible)for(const ch of book){
      assert.ok(ch.some(Boolean))
      for(const verse of ch){
        assert.equal(typeof verse,'string')
        assert.doesNotMatch(verse,/[<>\ufffd\u0000-\u001f\u007f-\u009f]/)
        if(verse)count++
      }
    }
    assert.ok(count>31000)
    if(id==='KJV')assert.equal(count,31102)
    total+=count
  }
  assert.equal(total,373100)
})
test('Missing verse positions do not shift either translation or lose a study entry',()=>{
  const kjv=unpack('KJV'),asv=unpack('ASV')
  const rows=api.chapterRows(40,17,kjv,asv)
  assert.match(rows[20].text,/prayer and fasting/i)
  assert.equal(rows[20].parallel,'')
  assert.equal(rows[21].n,22)
  assert.match(rows[21].parallel,/Galilee/)
  assert.equal(api.chapterRows(64,1,kjv,null).length,14)
  assert.equal(api.chapterRows(64,1,kjv,null,15)[14].text,'')
  const old={'64:1:15':{note:'Legacy note'}}
  assert.deepEqual(api.cleanMarks(old),old)
})
test('Search and result highlights find word starts, including prefixes, for each term',()=>{
  const love=api.matcher('love')
  assert.ok(love.test('He loved us.'))
  assert.ok(!love.test('cloven-footed beloved élove'))
  assert.deepEqual(love.spans('Beloved, love! Loved.'),[[9,4],[15,4]])
  const both=api.matcher('love "living water"')
  assert.ok(both.test('Love and living water'))
  assert.ok(!both.test('Beloved and living water'))
  assert.ok(!both.test('Love and outliving water'))
  assert.deepEqual(both.spans('Love and living water'),[[0,4],[9,12]])
})

test('Quoted phrases match whole words in results and highlights while ordinary terms allow prefixes',()=>{
  const exact=api.matcher('“living water”')
  assert.equal(exact.test('living waters'),false)
  assert.equal(exact.test('Living water.'),true)
  assert.deepEqual(exact.spans('living waters, living water!'),[[15,12]])
  assert.equal(api.matcher('"love"').test('He loved us'),false)
  assert.equal(api.matcher('love').test('He loved us'),true)
  assert.equal(api.matcher('love "living water"').test('He loved living waters'),false)
  assert.equal(api.matcher('love "living water"').test('He loved living water'),true)
})

test('Scripture search supports phrases, separate terms, special characters, scopes and aliases',()=>{
  const kjv=unpack('KJV')
  const q='"God so loved the world"'
  assert.deepEqual(api.search(kjv,q).map(r=>r.id),['43:3:16'])
  assert.equal(api.search(kjv,q,'ot').length,0)
  assert.equal(api.search(kjv,q,'nt').length,1)
  assert.equal(api.search(kjv,'whosoever "only begotten"','43').some(r=>r.id==='43:3:16'),true)
  assert.equal(api.search(kjv,'whosoever "only begotten"','1').length,0)
  const chars='*+?.(|){}[\\]^$'
  assert.ok(api.matcher(chars).test(chars))
  assert.deepEqual(api.matcher('the').spans('The truth'),[[0,3]])
  assert.ok(api.matcher("saviour's").test("Saviour’s"))
})
test('Commentaries are indexed to real chapters, ranges, and verses',()=>{
  let total=0
  assert.equal(AUTHORS.length,4)
  const covered=new Map()
  for(const {id} of AUTHORS){
    const table=unpack(id)
    assert.ok(api.commentFor(table['43:3'],16))
    for(const [ref,group] of Object.entries(table)){
      assert.ok(api.valid(ref))
      for(const [lo,hi,text] of group){
        assert.ok(lo===0&&hi===0||lo<=hi&&api.valid(ref+':'+lo)&&api.valid(ref+':'+hi),id+' '+ref)
        assert.ok(text.trim().length)
        assert.doesNotMatch(text,/<(?:script|a |div|img)|\ufffd|HYPERLINK |\u0000/i)
        total++
      }
      for(let n=1;n<=api.length(...api.parse(ref));n++){
        const addr=ref+':'+n
        if(api.commentFor(group,n))covered.set(addr,(covered.get(addr)||0)+1)
      }
    }
  }
  assert.equal(total,8691)
  assert.equal(covered.size,31102)
  assert.ok([...covered.values()].every(n=>n>=2))
  const items=[[0,0,'chapter'],[1,31,'large'],[2,5,'small'],[3,3,'single']]
  assert.equal(api.commentFor(items,3)[2],'single')
  assert.equal(api.commentFor(items,4)[2],'small')
  assert.equal(api.commentFor(items,32)[2],'chapter')
})
test('Reader scripts parse and all initial local assets exist',()=>{
  const app=path.join(__dirname,'../app')
  const html=fs.readFileSync(path.join(app,'index.html'),'utf8')
  assert.doesNotMatch(html,/<iframe|src="https?:/i)
  for(const [,name] of html.matchAll(/<script defer src="([^"]+)"/g)){
    new vm.Script(fs.readFileSync(path.join(app,name),'utf8'),{filename:name})
  }
})
