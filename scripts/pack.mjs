// Create the distributable modules from two directories of converted JSON.
// Usage: node scripts/pack.mjs path/to/bibles/final path/to/notes/final
import {readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync} from 'node:fs'
import {resolve} from 'node:path'
import {gzipSync} from 'node:zlib'
import {fileURLToPath} from 'node:url'
const app=fileURLToPath(new URL('../app/',import.meta.url))
const dir=resolve(app,'data')
const read=(path,id)=>JSON.parse(readFileSync(resolve(path,id+'.json'),'utf8'))
const [texts,study]=process.argv.slice(2)
if(!texts||!study)throw Error('Specify two converted JSON directories')
const versions=read(texts,'catalog'),authors=read(study,'catalog')
if(versions[0]?.id!=='AKJV'||!versions.some(v=>v.id==='KJV')||!authors.length)throw Error('Check both catalogs and the default edition')
// Keep the historical KJV verse counts as the shared addresses for all editions.
const counts=read(texts,'KJV').map(book=>book.map(verses=>verses.length))
const limits=structuredClone(counts)
limits[63][0]=15 // Keep marks made using the longer numbering of 3 John.
mkdirSync(dir,{recursive:true})
const seen=new Set()
function pack(meta,data){
  const {id}=meta
  if(!/^[A-Za-z0-9_-]+$/.test(id)||seen.has(id))throw Error('Invalid or repeated module ID '+id)
  seen.add(id)
  const base64=gzipSync(JSON.stringify(data),{level:9}).toString('base64')
  writeFileSync(resolve(dir,id+'.js'),`globalThis.SelahChunks["${id}"]="${base64}";\n`)
  console.log(id, Math.round(base64.length/1024)+' KiB')
}
for(const meta of versions){
  const bible=read(texts,meta.id)
  if(bible.length!==66)throw Error(meta.id+' requires 66 books')
  for(const [b,book] of bible.entries()){
    if(book.length!==limits[b].length)throw Error('Check chapter mapping for '+meta.id+' book '+(b+1))
    for(const [c,lines] of book.entries()){
      if(!lines.some(Boolean)||!lines.every(x=>typeof x==='string'))throw Error('Check verses in '+meta.id+' '+(b+1)+':'+(c+1))
      limits[b][c]=Math.max(lines.length,limits[b][c])
    }
  }
  pack(meta,bible)
}
for(const meta of authors){
  const table=read(study,meta.id), index={}
  for(const [key,text] of Object.entries(table)){
    const m=key.match(/^(\d+):(\d+):(\d+)(?:-(\d+))?$/)
    if(!m||!text.trim())throw Error('Check '+key)
    const [,b,c,v,end]=m
    ;(index[b+':'+c]??=[]).push([+v,+(end||v),text])
  }
  for(const group of Object.values(index))group.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
  pack(meta,index)
}
for(const f of readdirSync(dir))if(f.endsWith('.js')&&!seen.has(f.slice(0,-3)))rmSync(resolve(dir,f))
writeFileSync(resolve(app,'catalog.js'),Object.entries({COUNTS:counts,LIMITS:limits,VERSIONS:versions,AUTHORS:authors})
  .map(([k,v])=>'globalThis.'+k+'='+JSON.stringify(v)+';\n').join(''))
