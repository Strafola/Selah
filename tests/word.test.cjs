'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {runInNewContext} = require('node:vm')

const source = readFileSync(join(__dirname,'../app/place.js'),'utf8')
const ref = '43:1:1'
const text = 'the Word, and the Word was'
function reader(version='ASV',at=17) {
  const original = JSON.stringify({version,ref,word:'Word',at})
  const state = {stored:original}
  const context = {
    VERSIONS:[{id:'ASV'},{id:'KJV'}],
    Selah:{valid:()=>true,parse:id=>id.split(':'),label:id=>id},
    localStorage:{
      getItem:()=>state.stored,
      removeItem:()=>{state.stored=null},
      setItem:(_,value)=>{state.stored=value}
    },
    document:{getElementById:()=>({}),addEventListener:(name,fn)=>{state[name]=fn}},
    window:{getSelection:()=>null,addEventListener:(name,fn)=>{state[name]=fn}}
  }
  runInNewContext(source,context)
  state.render = (line=text,edition=version,id=ref) => {
    const html = context.Selah.place.verse(line,edition,id)
    return [...html.matchAll(/data-word="(\d+)" aria-current="location"/g)].map(m=>+m[1])
  }
  return Object.assign(state,{original,document:context.document})
}

test('A shifted ASV marker resolves to the nearest identical word in the same verse',()=>{
  const page = reader()
  assert.deepEqual(page.render(),[18])
  assert.deepEqual(page.render('the Word and the Word was'),[17])
  assert.deepEqual(page.render('the Word and the Word was','KJV'),[])
  assert.deepEqual(page.render(text,'ASV','43:1:2'),[])
  assert.deepEqual(page.render('Words, word and Word-for-word'),[])
  assert.equal(page.stored,page.original)
  assert.deepEqual(reader('KJV').render(),[])
  assert.deepEqual(reader('KJV',18).render(),[18])
})

test('Repainting a shifted ASV marker preserves the save until the marked word is clicked',()=>{
  const page = reader()
  let marked = false
  const word = {
    dataset:{word:'18'},textContent:'Word',
    setAttribute:()=>{marked=true},removeAttribute:()=>{marked=false},matches:()=>marked,
    closest:selector=>selector==='[data-word]'?word:verse
  }
  const verse = {
    dataset:{edition:'ASV',verse:ref},textContent:text,
    querySelector:selector=>selector==='[data-word="18"]'?word:null
  }
  page.document.querySelectorAll=selector=>selector.includes('aria-current')?(marked?[word]:[]):[verse]
  page.storage({key:'selah.word.v1'})
  assert.ok(marked)
  assert.equal(page.stored,page.original)
  page.click({target:word,button:0})
  assert.equal(page.stored,null)
  assert.equal(marked,false)
})
