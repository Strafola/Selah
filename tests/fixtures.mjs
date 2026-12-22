// Ask the current Selah for its answers, so the Qt version can be checked against them.
// Usage: node tests/fixtures.mjs path/to/Selah out.json
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {gunzipSync} from 'node:zlib'
import vm from 'node:vm'
const root=resolve(process.argv[2]),read=f=>readFileSync(resolve(root,'app',f),'utf8')
const ctx=vm.createContext({structuredClone});ctx.globalThis=ctx
for(const f of ['BOOKS.js','catalog.js','core.js','sections.js','plan.js'])vm.runInContext(read(f),ctx)
const {Selah,SelahPlan:P}=ctx, plain=x=>JSON.parse(JSON.stringify(x))
const mod=id=>JSON.parse(gunzipSync(Buffer.from(read('data/'+id+'.js').match(/="([A-Za-z0-9+/=]+)"/)[1],'base64')))
const refs=['John 3:16','jn 3.16','1 cor 13','1cor13:4','Ps 23','psalms 119:176','song of songs 2:1','Jude 1','Jude 4','Jude 1:4','phil 2','Phile 6','Jo','J','3 John 15','3 John 16','Gen 51','gen 50:26','Rev 22:21','John 3:16-18','John 3:16–2','John 3:16-99','Matt 5:3—12','3:16','7','Obad 1','obadiah 21','obad 1-3','1 2','','Is 53','isa 53:5','Mk1:9','2  Tim  3:16','Hezekiah 1','judges 5','jud 3','ez 1','Philemon 1','Philemon 25','Est 4:14','es 4','Psalm 151','John 0','John 3:0','ex 20','1 Peter 3:18-22','acts 2:38 ','Mal 4','Zech. 13:8']
const searches=[['AKJV','living water','all'],['KJV','"in the beginning"','all'],['BSB','lord\'s prayer','all'],['BSB','Lord’s','ot'],['AKJV','love','nt'],['ASV','jehovah shepherd','19'],['GENEVA','loue','43'],['BSB','"son of man" clouds','all'],['YLT','god','1'],['COV','the','66'],['BSB','un','all'],['AKJV','a.b','all'],['KJV','selah','all'],['BSB','“I am','43'],['AKJV','"the son"','all'],['BSB','"God is love"','all'],['KJV','"the lord" shepherd','all']]
const cache={},out={refs:refs.map(r=>[r,Selah.reference(r)]),searches:[],sections:[],comments:[],next:[]}
for(const [v,q,scope] of searches){
  // The original also accepts "the son" inside "the song". A quoted phrase must end where a word ends.
  const quoted=[...Selah.fold(q).matchAll(/"([^"]+)"/g)].map(m=>new RegExp('(?<![\\p{L}\\p{M}\\p{N}_])'+m[1].trim().replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,'\\s+')+"(?!['’]?[\\p{L}\\p{M}\\p{N}_])",'iu'))
  const hits=Selah.search(cache[v]??=mod(v),q,scope).filter(h=>quoted.every(r=>r.test(Selah.fold(h.text))));out.searches.push([v,q,scope,hits.length,hits.slice(0,3).map(h=>h.id),hits.at(-1)?.id??null])}
for(let b=1;b<=66;b++)for(let c=1;c<=ctx.COUNTS[b-1].length;c++)for(const v of [1,Math.ceil(ctx.COUNTS[b-1][c-1]/2),ctx.COUNTS[b-1][c-1]])out.sections.push([b,c,v,...P.range({unit:'section'},b,c,v).slice(2)])
for(const a of ctx.AUTHORS){const data=mod(a.id);for(const [b,c,v] of [[1,1,3],[19,23,2],[40,5,9],[43,3,16],[43,1,1],[45,8,28],[66,22,20],[43,11,35],[58,11,1]]){const e=Selah.commentFor(data[b+':'+c]||[],v);out.comments.push([a.id,b,c,v,e?e[0]:null,e?e[1]:null,e?e[2].length:0])}}
let plan=P.restore({}),seed=7;const rnd=n=>(seed=(seed*1103515245+12345)%2147483648)%n
for(let i=0;i<400;i++){const b=1+rnd(66),c=1+rnd(ctx.COUNTS[b-1].length),n=ctx.COUNTS[b-1][c-1],a=1+rnd(n),z=i%3?n:a+rnd(n-a+1),first=i%3?1:a
  P.mark(plan,[[b,c,first,z]]);out.next.push([b,c,first,z,P.nextUnread(plan,b,c,z),P.firstUnread(plan,b)])}
const marks={'43:3:16':{highlight:'Green',note:'God’s love “for me” ❤'},'1:1:1':{bookmark:true},'66:22:21':{bookmark:true,highlight:'Pink',note:'Amen'}}
out.backup=plain(P.backup(marks,plan,[[43,6,35,40],[19,23,1,6]]))
writeFileSync(process.argv[3],JSON.stringify(out))
console.log(`${out.refs.length} references, ${out.searches.length} searches, ${out.sections.length} sections, ${out.comments.length} commentary lookups, ${out.next.length} reading steps`)
