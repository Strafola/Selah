'use strict'
const assert = require('node:assert/strict')

module.exports = async source => {
  const page = await source.context().browser().newPage({offline:true,viewport:{width:1260,height:780}})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',req=>{if (/^https?:/.test(req.url())) errors.push(req.url())})
  const url=source.url().split('#')[0]
  const start=async()=>{
    await page.goto(url+'#43-3-16')
    await page.waitForSelector('#page .chosen [data-verse="43:3:16"]')
  }
  const request=async index=>{
    await page.waitForFunction(i=>requests.length>i,index)
    const raw=await page.evaluate(i=>requests[i],index)
    const [,id,text]=raw.match(/^voice:([1-9]\d*):(.+)$/s)
    return {id,text}
  }
  const reply=(id,seconds=6)=>page.evaluate(([id,seconds])=>respond(id,seconds),[id,seconds])
  const click=()=>page.click('#voice')
  try {
    // Use real AudioContext playback with a controllable Windows speech bridge.
    await page.addInitScript(()=>{
      window.requests=[]
      window.played=[]
      window.spoken=[]
      window.voices=[]
      const host=new EventTarget()
      window.chrome ??= {}
      window.chrome.webview=host
      host.postMessage=message=>requests.push(message)
      window.respond=(id,seconds)=>{
        const pcm=seconds ? btoa('\x00\x80\xff\x7f'+'\x00\x00'.repeat(24000*seconds-2)) : ''
        host.dispatchEvent(new MessageEvent('message',{data:'voice:'+id+':'+pcm}))
      }
      const begin=AudioBufferSourceNode.prototype.start
      AudioBufferSourceNode.prototype.start=function(...args) {
        played.push(this)
        begin.apply(this,args)
      }
      const speech=new EventTarget()
      speech.getVoices=()=>voices
      speech.speak=line=>{spoken.push(line);line.onstart()}
      speech.cancel=()=>spoken.at(-1)?.onerror()
      Object.defineProperty(window,'speechSynthesis',{value:speech})
      window.SpeechSynthesisUtterance=class {constructor(text){this.text=text}}
    })
    await start()
    await click()
    const first=await request(0)
    assert.match(first.text,/For God so loved the world/)
    assert.equal(await page.textContent('#voice'),'Stop')
    await reply(first.id)
    const second=await request(1)
    assert.notEqual(second.id,first.id)
    assert.match(second.text,/God sent not his Son/)
    await reply(second.id)
    // Prefetch doesn't advance the selected verse or request a third verse yet.
    assert.deepEqual(await page.evaluate(()=>[requests.length,played.length,played[0].buffer.sampleRate,
      ...played[0].buffer.getChannelData(0).slice(0,2)]),[2,1,24000,-1,32767/32768])
    assert.equal(await page.textContent('#where'),'John 3:16')
    await page.evaluate(()=>played[0].stop())
    const third=await request(2)
    assert.equal(await page.textContent('#where'),'John 3:17')
    await click()
    assert.equal(await page.textContent('#voice'),'Listen')
    assert.equal(await page.evaluate(()=>requests.at(-1)),'voice-stop')
    assert.equal(await page.evaluate(()=>played[1].context.state),'closed')
    await click()
    const resumed=await request(4)
    assert.equal(resumed.text,second.text)
    await reply(third.id)
    assert.equal(await page.evaluate(()=>played.length),2)
    await page.click('#page .line[data-id="18"] .n')
    await reply(resumed.id)
    assert.equal(await page.textContent('#voice'),'Listen')
    assert.equal(await page.textContent('#where'),'John 3:18')
    assert.equal(await page.evaluate(()=>played.length),2)
    await page.reload()
    await page.waitForSelector('#page .chosen [data-verse="43:3:18"]')
    assert.equal(await page.textContent('#voice'),'Listen')
    await click()
    await reply((await request(0)).id,0)
    assert.equal(await page.textContent('#voice'),'Listen')
    assert.equal(await page.evaluate(()=>spoken.length),0)

    await page.selectOption('#readingUnit','section')
    const last=page.locator('#page .line').last()
    const end=await last.getAttribute('data-id')
    assert.ok(+end<36)
    await last.locator('.n').click()
    await click()
    await reply((await request(1)).id,0.05)
    await page.waitForFunction(()=>document.querySelector('#voice').textContent==='Listen')
    assert.equal(await page.textContent('#where'),'John 3:'+end)
    assert.equal(await page.evaluate(()=>requests.length),2)
    await click()
    const pending=await request(2)
    await page.click('#homeBtn')
    await reply(pending.id)
    assert.equal(await page.evaluate(()=>requests.at(-1)),'voice-stop')
    assert.equal(await page.evaluate(()=>played.length),1)

    // While a long verse is split for synthesis, move the reader only once.
    const longText = 'In the beginning God created the heaven and the earth, and the earth was without form, and void. '.repeat(4).trim()
    await page.evaluate(text=>{
      window.requests=[]
      window.parts=[]
      Selah.listen.start([{n:1,text}],n=>parts.push(n),()=>parts.push('done'),e=>parts.push(e))
    },longText)
    const fragments=[]
    while(fragments.join(' ').length<longText.length){
      const piece=await request(fragments.length)
      fragments.push(piece.text)
      await reply(piece.id,0.07)
    }
    await page.waitForFunction(()=>parts.at(-1)==='done')
    assert.equal(fragments.join(' '),longText)
    assert.ok(fragments.every(part=>part.length<=150))
    assert.deepEqual(await page.evaluate(()=>parts),[1,'done'])

    // Browser playback must never use a cloud voice or implicitly select the OS default.
    await page.click('#studyMode')
    await page.waitForSelector('#page .chosen')
    await page.evaluate(()=>{
      delete window.chrome.webview
      voices.push({name:'Cloud',lang:'en-US',localService:false,default:true},
        {name:'Samantha',lang:'es-MX',localService:true})
    })
    await click()
    await page.waitForFunction(()=>document.querySelector('#voice').textContent==='Listen')
    assert.equal(await page.evaluate(()=>spoken.length),0)
    await click()
    await page.evaluate(()=>{
      voices.push({name:'David',lang:'en-US',localService:true,default:true},
        {name:'Microsoft Zira',lang:'en-US',localService:true})
      speechSynthesis.dispatchEvent(new Event('voiceschanged'))
    })
    assert.equal(await page.evaluate(()=>spoken[0].voice.name),'Microsoft Zira')
    await click()
    await page.evaluate(()=>spoken[0].onend())
    assert.equal(await page.evaluate(()=>spoken.length),1)
    assert.deepEqual(await page.evaluate(()=>{
      const events=[]
      Selah.listen.start([{n:1,text:'A'},{n:2,text:''},{n:3,text:'B'}],
        n=>events.push(n),()=>events.push('end'),e=>events.push(e))
      events.push('started')
      return Promise.resolve().then(()=>{
        spoken[1].onend()
        spoken[2].onend()
        spoken[2].onend()
        return events
      })
    }),['started',1,3,'end'])
    // A missing native dependency can use an installed offline voice without a prompt.
    await page.evaluate(()=>{
      const host=new EventTarget()
      window.chrome.webview=host
      host.postMessage=message=>{
        const id=message.split(':')[1]
        host.dispatchEvent(new MessageEvent('message',{data:'voice:'+id+':unavailable'}))
      }
    })
    await click()
    await page.waitForFunction(()=>spoken.length===4)
    assert.equal(await page.evaluate(()=>spoken[3].voice.name),'Microsoft Zira')
    await click()
    assert.equal(await page.textContent('#voice'),'Listen')
    assert.deepEqual(errors,[])
  } finally {await page.context().close()}
}
