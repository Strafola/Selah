'use strict'
const assert = require('node:assert/strict')

module.exports = async source => {
  const page=await source.context().browser().newPage({offline:true,viewport:{width:1366,height:820}})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())})
  const key=k=>page.keyboard.press(k)
  const verse=(n,id='AKJV')=>page.locator('#page [data-verse="43:1:'+n+'"][data-edition="'+id+'"]')
  const point=(n,id)=>verse(n,id).locator('[data-word]').first().hover()
  const citation=async(n,id='AKJV')=>'John 1:'+n+' ('+id+')\n'+await verse(n,id).textContent()
  const copied=()=>page.evaluate(()=>window.copies)
  const copy=async()=>{await key('y');await key('y')}
  const position=()=>page.locator('#page').evaluate(el=>[
    el.scrollTop,el.querySelector('.chosen').dataset.id,
    el.querySelector('[aria-current=location]')?.textContent,localStorage.getItem('selah.word.v1')
  ])
  try {
    // Keep both copying and reading aloud inside this test window.
    await page.addInitScript(()=>{
      window.copies=[]
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{copies.push(text)}}})
      const host=new EventTarget()
      window.chrome ??= {}
      window.chrome.webview=host
      host.postMessage=message=>{
        if(/^voice:\d+:/.test(message))window.spoken=message.replace(/^voice:\d+:/,'')
      }
    })
    await page.goto(source.url().split('#')[0]+'#43-1-1')
    await verse(1).locator('[data-word]').first().click()
    await page.waitForSelector('#page .chosen [aria-current=location]')
    await point(4)
    const start=await position(),text=await citation(4)
    assert.equal(start[1],'1')
    for(const marked of [true,false]){
      await key('m')
      await page.waitForFunction(expected=>{
        const marks=JSON.parse(localStorage.getItem('selah-terminal.marks'))
        return !!marks?.['43:1:4']?.bookmark===expected && !marks?.['43:1:1']?.bookmark
      },marked)
      assert.deepEqual(await position(),start)
    }
    await copy()
    assert.deepEqual(await copied(),[text])
    assert.equal(await page.textContent('#message'),'Copied John 1:4 · AKJV')
    await key('y')
    assert.deepEqual(await copied(),[text])
    await point(3)
    await key('y')
    assert.deepEqual(await copied(),[text])
    await point(4)
    await page.keyboard.down('e')
    await page.waitForSelector('#modernVerse')
    assert.match(await page.textContent('#modernVerse strong'),/John 1:4/)
    await page.keyboard.up('e')
    assert.deepEqual(await position(),start)

    // Typing shortcuts into a note must never run them or share the note.
    await key('i')
    await page.waitForSelector('#note:focus')
    assert.equal(await page.textContent('#studyTitle'),'John 1:4')
    const note='private yy m c s p e i'
    await page.keyboard.type(note)
    await page.waitForFunction(value=>JSON.parse(localStorage.getItem('selah-terminal.marks'))?.['43:1:4']?.note===value,note)
    assert.deepEqual(await copied(),[text])
    assert.ok(await page.isHidden('#dialog'))
    await key('Escape')
    await key('Home')
    await point(4)
    await key('s')
    await page.waitForSelector('#shareText')
    assert.equal(await page.inputValue('#shareText'),text)
    assert.equal(await page.isChecked('#include'),false)
    await page.check('#include')
    assert.ok((await page.inputValue('#shareText')).includes(note))
    await key('Escape')
    await point(4)
    await key('p')
    await page.waitForFunction(()=>window.spoken)
    assert.equal(await page.evaluate(()=>window.spoken),await verse(4).textContent())
    // Editing the current verse must stop playback before its next callback
    // can switch the text box to another verse.
    await page.focus('#note')
    assert.equal(await page.textContent('#voice'),'Listen')
    await key('Escape')

    // A keyboard move overrides a resting pointer. Tab focus works too.
    await key('Home')
    await point(4)
    await key('ArrowDown')
    await copy()
    assert.equal((await copied()).at(-1),await citation(2))
    await page.focus('#page .line[data-id="3"]')
    await copy()
    assert.equal((await copied()).at(-1),await citation(3))
    await key('ArrowDown')
    assert.equal(await page.textContent('#where'),'John 1:4')
    await page.focus('#page .versePen[data-id="7"]')
    await key('ArrowUp')
    assert.equal(await page.textContent('#where'),'John 1:6')

    await page.click('#compare')
    await page.click('[data-cmd=pair][data-id=BSB]')
    await point(4,'BSB')
    await copy()
    assert.equal((await copied()).at(-1),await citation(4,'BSB'))
    // A gap in one edition must not replace the clipboard with a bare label.
    await page.click('#where')
    await page.fill('#jumpBox','Acts 8:37')
    await page.press('#jumpBox','Enter')
    await page.hover('#page .chosen .phrase+.phrase .missing')
    const beforeGap=await copied()
    await copy()
    assert.deepEqual(await copied(),beforeGap)
    assert.match(await page.textContent('#message'),/No separate verse in BSB/)
    await page.click('[data-cmd=swap]')
    await page.waitForSelector('#page .chosen .n+.phrase .missing')
    await key('s')
    assert.match(await page.inputValue('#shareText'),/^Acts 8:37 \(AKJV\)\n/)
    await key('Escape')
    await page.click('#where')
    await page.fill('#jumpBox','1 Timothy 1:1')
    await page.press('#jumpBox','Enter')
    await page.waitForSelector('#page .chosen [data-verse="54:1:1"]')
    assert.equal(await page.locator('#bookIntro').count(),0)
    assert.doesNotMatch(await page.textContent('#study'),/About 1 Timothy/i)

    // Study ends just below Recent passages when the whole sidebar fits.
    await page.setViewportSize({width:1440,height:1080})
    await page.click('#where')
    await page.fill('#jumpBox','1 John 1:1')
    await page.press('#jumpBox','Enter')
    await page.waitForSelector('#page .chosen [data-verse="62:1:1"]')
    await page.waitForSelector('#nearby button')
    await page.evaluate(()=>document.fonts.ready)
    assert.doesNotMatch(await page.textContent('#study'),/About 1 John/i)
    const gap=await page.locator('#study').evaluate(el=>
      el.getBoundingClientRect().bottom-el.querySelector('#nearby').getBoundingClientRect().bottom)
    assert.ok(gap>=0 && gap<=18,'Space after Recent passages: '+gap+'px')

    // In a short window the last passage can still scroll into view and open.
    await page.setViewportSize({width:1280,height:600})
    const last=page.locator('#nearby button').last()
    await last.scrollIntoViewIfNeeded()
    assert.ok(await last.evaluate(el=>{
      const row=el.getBoundingClientRect(),area=el.closest('#studyScroll').getBoundingClientRect()
      return row.top>=area.top-1 && row.bottom<=Math.min(area.bottom,innerHeight)+1
    }))
    const ref=await last.textContent()
    await last.click()
    assert.equal(await page.textContent('#where'),ref)
    assert.deepEqual(errors,[])
  } finally {await page.context().close()}
}
