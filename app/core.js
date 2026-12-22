/* References use one-based book:chapter:verse IDs. Chapter URLs may omit the verse. */
(function (root) {
  'use strict'
  const aliases = ('Gen Ex Lev Num Deut Josh Judg Ru 1Sam 2Sam 1Kgs 2Kgs 1Chr 2Chr Ezra Neh Est Job Ps Prov Eccl Song Isa Jer Lam Ezek Dan Hos Joel Amos Obad Jonah Mic Nah Hab Zeph Hag Zech Mal Mt Mk Lk Jn Acts Rom 1Cor 2Cor Gal Eph Phil Col 1Th 2Th 1Tim 2Tim Tit Phlm Heb Jas 1Pet 2Pet 1Jn 2Jn 3Jn Jude Rev').split(' ')
  const norm = s => s.toLowerCase().replace(/[.\s]/g,'')
  const extra = {ge:1,exod:2,lv:3,dt:5,psalm:19,psa:19,pr:20,ec:21,sos:22,songofsongs:22,is:23,ezk:26,da:27,matt:40,mr:41,lu:42,joh:43,jhn:43,ac:44,ro:45,'1co':46,'2co':47,ph:50,php:50,'1thess':52,'2thess':53,phm:57,jam:59,'1pe':60,'2pe':61,re:66}
  const parse = id => id.split(':').map(Number)
  const bookName = b => b===19?'Psalm':BOOKS[b-1]
  function label(id) {
    const [b,c,v]=parse(id)
    return bookName(b)+' '+c+(v?':'+v:'')
  }
  const length = (b,c) => COUNTS[b-1]?.[c-1]||0
  function valid(id) {
    if (typeof id!=='string'||!/^[1-9]\d?:[1-9]\d{0,2}(:[1-9]\d{0,2})?$/.test(id)) return false
    const [b,c,v]=parse(id)
    return !!length(b,c) && (v===undefined||v>=1&&v<=LIMITS[b-1][c-1])
  }
  function findBook(name) {
    const key=norm(name)
    if(!key) return 0
    const i=BOOKS.findIndex((n,i)=>norm(n)===key || norm(aliases[i])===key)
    if(i>=0) return i+1
    if(Object.hasOwn(extra,key)) return extra[key]
    const matches=BOOKS.map(norm).map((n,i)=>n.startsWith(key)?i+1:0).filter(Boolean)
    return matches.length===1 ? matches[0] : 0
  }
  function reference(str,current=43) {
    const match=str.trim().match(/^((?:[1-3]\s*)?[a-z. ]+)?\s*(\d{1,3})(?:\s*[:.]\s*(\d{1,3}))?(?:\s*[-–—]\s*(\d{1,3}))?$/i)
    if(!match) return null
    const b=match[1]?findBook(match[1]):current
    // Keep printed chapter labels like "Jude 1" distinct from "Jude 1:1".
    const short=!match[3] && COUNTS[b-1]?.length===1 && (Number(match[2])!==1 || match[4])
    const chapter=b+':'+(short?1:Number(match[2]))
    const verse=short?match[2]:match[3]
    if(match[4] && (!verse || Number(match[4])<Number(verse) || !valid(chapter+':'+Number(match[4]))))return null
    const id=verse?chapter+':'+Number(verse):chapter
    return valid(id) ? id : null
  }
  function adjacent(b,c,step) {
    c+=step
    if(c<1) { b--; c=COUNTS[b-1]?.length }
    if(c>COUNTS[b-1]?.length) { b++; c=1 }
    return COUNTS[b-1]?.[c-1] ? b+':'+c : null
  }
  const fold = s=>s.toLowerCase().replace(/[’‘]/g,"'").replace(/[“”]/g,'"')
  const colors=['Yellow','Coral','Blue','Purple','Pink','Orange']
  function cleanMarks(m) {
    const result={}
    if(!m||typeof m!=='object'||Array.isArray(m))return result
    for(const [id,row] of Object.entries(m)){
      if(!valid(id)||id.split(':').length!==3||!row)continue
      const mark={}
      if(row.bookmark===true)mark.bookmark=true
      // The second swatch used to be green in saved study data and older backups.
      const highlight=row.highlight==='Green'?'Coral':row.highlight
      if(colors.includes(highlight))mark.highlight=highlight
      if(typeof row.note==='string'&&row.note.trim())mark.note=row.note.slice(0,12000)
      if(Object.keys(mark).length)result[id]=mark
    }
    return result
  }
  // Keep reference numbers stable where a module lacks an individual verse.
  function chapterRows(b,c,primary,parallel,selected=1) {
    const a=primary?.[b-1]?.[c-1]||[], other=parallel?.[b-1]?.[c-1]||[]
    return Array.from({length:Math.max(a.length,other.length,selected)},(_,i)=>({
      n:i+1, text:a[i]||'', parallel:other[i]||''
    }))
  }
  function matcher(query) {
    const escape=x=>x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
    const word='[\\p{L}\\p{M}\\p{N}_]'
    const parts=[]
    for(const [,quoted,plain] of fold(query).matchAll(/"([^"]+)"|([^\s"]+)/g)){
      const term=(quoted||plain).trim()
      if(!term)continue
      // Unquoted words can be prefixes. Quoted phrases must end on a whole word.
      const end=quoted && /[\p{L}\p{M}\p{N}_]$/u.test(term)?'(?!'+word+')':''
      parts.push('(?<!'+word+')'+escape(term).replace(/\s+/g,'\\s+')+end)
    }
    const tests=parts.map(p=>new RegExp(p,'iu'))
    return {
      test:txt=>{
        if(!txt||!tests.length)return false
        const text=fold(txt)
        return tests.every(test=>test.test(text))
      },
      spans:txt=>!parts.length?[]:[...fold(txt).matchAll(new RegExp(parts.join('|'),'giu'))].map(m=>[m.index,m[0].length])
    }
  }
  function search(data,query,scope='all',chapterNumber=0) {
    const matches=[], pattern=matcher(query)
    data.forEach((book,b)=>{
      if(scope==='ot'&&b>=39||scope==='nt'&&b<39||Number(scope)>0&&b+1!==Number(scope))return
      book.forEach((chapter,c)=>{
        if(chapterNumber && c+1!==chapterNumber)return
        chapter.forEach((text,v)=>{
          if(pattern.test(text))matches.push({id:[b+1,c+1,v+1].join(':'),text})
        })
      })
    })
    return matches
  }
  function commentFor(entries,v) {
    // Prefer a precise match over an overlapping range or a chapter summary.
    return entries.filter(([lo,hi])=>lo>0&&lo<=v&&v<=hi)
      .sort((a,b)=>(a[1]-a[0])-(b[1]-b[0]))[0]||entries.find(([lo])=>lo===0)||null
  }
  root.Selah={aliases,parse,label,length,valid,findBook,reference,adjacent,fold,colors,cleanMarks,bookName,chapterRows,matcher,search,commentFor}
})(globalThis)
