// Turn Selah's existing app/ folder into one read-only SQLite file.
// Each book is compressed by itself, so the reader only ever unpacks the one on screen.
// Usage: node tools/pack-data.mjs path/to/Selah data/selah.db
import {readFileSync,rmSync,readdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {gunzipSync,deflateSync,inflateSync} from 'node:zlib'
import {DatabaseSync} from 'node:sqlite'
import vm from 'node:vm'
const args = process.argv.slice(2)
const help = args.length === 1 && ['-h', '--help'].includes(args[0])
if (help || args.length !== 2) {
  const print = help ? console.log : console.error
  print('Usage: node tools/pack-data.mjs <v1 checkout> <output.db>')
  print('Choose the v1 folder containing app/. The output database will be replaced.')
  print('For a normal build, use CMake with the database parts in data/.')
  process.exit(help ? 0 : 2)
}
const [root,out] = args.map(p => resolve(p))
const read = f => readFileSync(resolve(root,'app',f),'utf8')
const ctx = vm.createContext({}); ctx.globalThis = ctx
for (const f of ['BOOKS.js','catalog.js','core.js','sections.js','references.js','plan.js']) vm.runInContext(read(f),ctx)
vm.runInContext(read('paper.js'),ctx)
const get = code => JSON.parse(vm.runInContext('JSON.stringify('+code+')',ctx))
const BOOKS=get('BOOKS'),COUNTS=get('COUNTS'),LIMITS=get('LIMITS'),VERSIONS=get('VERSIONS'),AUTHORS=get('AUTHORS')
const mod = id => JSON.parse(gunzipSync(Buffer.from(read('data/'+id+'.js').match(/="([A-Za-z0-9+/=]+)"/)[1],'base64')))
// Same layout as Qt's qCompress: big-endian length, then a zlib stream.
const pack = s => { const b=Buffer.from(s,'utf8'),n=Buffer.alloc(4); n.writeUInt32BE(b.length); return Buffer.concat([n,deflateSync(b,{level:9})]) }
const unpack = b => inflateSync(Buffer.from(b).subarray(4)).toString('utf8')
rmSync(out,{force:true})
const db = new DatabaseSync(out)
db.exec(`PRAGMA page_size=4096; PRAGMA journal_mode=OFF;
create table meta(key text primary key, value text not null) without rowid;
create table edition(n integer primary key, id text not null unique, name text not null);
create table author(n integer primary key, id text not null unique, name text not null, description text not null);
create table book(id integer primary key, body blob not null); -- id = edition*100 + book. Form feed between chapters, newline between verses.
create table comment(id integer primary key, body blob not null); -- id = author*100 + book. JSON: chapter -> [[first,last,text]]
begin;`)
const meta = db.prepare('insert into meta values(?,?)')
const put = (k,v) => meta.run(k,typeof v==='string'?v:JSON.stringify(v))
put('books',BOOKS); put('aliases',get('Selah.aliases')); put('counts',COUNTS); put('limits',LIMITS)
put('sections',get('SelahSections')); put('promises',get('SelahPromises')); put('paper',get('Selah.paperText'))
put('groups',get('SelahPlan.groups'))
const local = name => readFileSync(new URL('../'+name,import.meta.url),'utf8').replaceAll('\r\n','\n')
put('notices',['windows/licenses/bible-tui MIT.txt','SOURCES.txt','LICENSE'].map(local).join('\n\n————————\n\n'))
const text = db.prepare('insert into book values(?,?)')
VERSIONS.forEach((v,n) => {
  db.prepare('insert into edition values(?,?,?)').run(n,v.id,v.name)
  mod(v.id).forEach((book,b) => {
    if (book.some(c => c.some(t => /[\n\f]/.test(t)))) throw Error('Line break inside a verse: '+v.id)
    text.run(n*100+b+1,pack(book.map(c => c.join('\n')).join('\f')))
  })
})
const com = db.prepare('insert into comment values(?,?)')
AUTHORS.forEach((a,n) => {
  db.prepare('insert into author values(?,?,?,?)').run(n,a.id,a.name,a.description)
  const books = {}
  for (const [key,list] of Object.entries(mod(a.id))) { const [b,c]=key.split(':').map(Number); (books[b]??={})[c]=list }
  for (const [b,chapters] of Object.entries(books)) com.run(n*100+Number(b),pack(JSON.stringify(chapters)))
})
db.exec('commit; vacuum;')
// Read everything back and compare it with the originals, verse by verse.
let verses=0, notes=0
VERSIONS.forEach((v,n) => mod(v.id).forEach((book,b) => {
  const got = unpack(db.prepare('select body from book where id=?').get(n*100+b+1).body).split('\f').map(c => c.split('\n'))
  if (JSON.stringify(got)!==JSON.stringify(book)) throw Error('Mismatch in '+v.id+' book '+(b+1))
  verses += book.flat().filter(Boolean).length
}))
AUTHORS.forEach((a,n) => {
  for (const [key,list] of Object.entries(mod(a.id))) {
    const [b,c]=key.split(':').map(Number)
    const got = JSON.parse(unpack(db.prepare('select body from comment where id=?').get(n*100+b).body))[c]
    if (JSON.stringify(got)!==JSON.stringify(list)) throw Error('Mismatch in '+a.id+' '+key)
    notes += list.length
  }
})
db.close()
console.log(`${VERSIONS.length} translations, ${verses} verses and ${notes} commentary entries match the originals.`)
