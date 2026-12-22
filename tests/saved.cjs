'use strict'
const assert = require('node:assert/strict')

module.exports = async source => {
  const context = await source.context().browser().newContext({viewport:{width:1366,height:820}})
  const errors = []
  const a = await context.newPage(), b = await context.newPage()
  const storage = id => a.evaluate(key=>JSON.parse(localStorage.getItem(key)),id)
  const passages = () => storage('selah.breaks.kept')
  const marks = () => storage('selah-terminal.marks')
  const tab = name => a.locator('[data-tab="'+name+'"]')
  const items = a.locator('.savedItem')
  const openSaved = async () => {
    await a.click('#revisit')
    await a.waitForSelector('#dialog[open][data-kind=saved]')
    await items.first().waitFor()
    assert.equal(await a.locator('#dialog #filter').count(),1)
    assert.equal(await tab('all').getAttribute('aria-pressed'),'true')
  }
  const enter = async button => {
    await button.focus()
    await a.keyboard.press('Enter')
  }
  try {
    for (const page of [a,b]) {
      page.setDefaultTimeout(5000)
      page.on('pageerror',err=>errors.push(err.message))
      page.on('request',req=>{if (/^https?:/.test(req.url())) errors.push(req.url())})
      await page.goto(source.url().split('#')[0])
      await page.click('#journeyBtn')
      await page.waitForSelector('#scripture sup')
      assert.equal(await page.locator('#modeBar #revisit').count(),1)
    }
    // Both tabs start with no passages. Each must retain the other's edits.
    await a.click('#outline button:nth-child(2)')
    await a.click('[data-saved-range="42,2,8,20"]')
    await b.click('#studyMode')
    await b.waitForSelector('#page .line')
    await b.evaluate(()=>Selah.reader.open('41:5:2'))
    await b.click('#saveRange')
    await a.waitForFunction(()=>JSON.parse(localStorage.getItem('selah.breaks.kept'))?.length===2)
    assert.deepEqual((await passages()).sort(),[[41,5,1,43],[42,2,8,20]])
    await openSaved()
    assert.deepEqual(await a.locator('#dialog [data-tab]').evaluateAll(nodes=>nodes.map(el=>el.dataset.tab)),
      ['all','passages','bookmarks','highlights','notes'])
    await a.fill('#filter','luke 2')
    assert.equal(await items.count(),1)
    await enter(items.locator('[data-saved-open]'))
    await a.waitForSelector('#page .line')
    assert.equal(await a.textContent('#where'),'Luke 2:8')
    await a.click('#mark')
    await b.fill('#note','A note in Mark')
    await a.fill('#note','Shepherds in the fields')
    await b.click('#mark')
    await a.click('#colorBtn')
    await a.click('[data-cmd=paint][data-id=Coral]')
    await a.waitForFunction(()=>document.getElementById('colorBtn').textContent==='Coral')
    const before=await marks(), kept=await passages()
    assert.deepEqual(before,{
      '42:2:8':{bookmark:true,note:'Shepherds in the fields',highlight:'Coral'},
      '41:5:2':{bookmark:true,note:'A note in Mark'}
    })
    await openSaved()
    assert.equal(await items.count(),7)
    assert.equal(await items.locator('[data-saved-remove]').count(),7)
    assert.equal(await items.locator('[data-saved-open]').count(),7)
    // Removing one kind from a verse with several entries leaves the others intact.
    for (const [name,field,count] of [
      ['bookmarks','bookmark',2],['highlights','highlight',1],['notes','note',2],['passages',null,2]
    ]) {
      await enter(tab(name))
      assert.equal(await tab(name).getAttribute('aria-pressed'),'true')
      assert.equal(await items.count(),count)
      if(name==='notes'){
        await a.fill('#filter','SHEPHERDS')
        assert.equal(await items.count(),1)
        assert.match(await items.innerText(),/Shepherds in the fields/)
        await a.fill('#filter','')
      }
      const luke=items.filter({hasText:'Luke 2:8'})
      await enter(luke.locator('[data-saved-remove]'))
      await a.waitForSelector('#undoSaved')
      assert.equal(await items.count(),count-1)
      const expected=structuredClone(before)
      if(field)delete expected['42:2:8'][field]
      assert.deepEqual(await marks(),expected)
      assert.deepEqual(await passages(),field?kept:[[41,5,1,43]])
      await enter(a.locator('#undoSaved'))
      await a.waitForSelector('#undoSaved',{state:'hidden'})
      assert.deepEqual(await marks(),before)
      assert.deepEqual((await passages()).sort(),[...kept].sort())
      assert.equal(await items.count(),count)
    }
    await tab('notes').click()
    await items.filter({hasText:'A note in Mark'}).locator('[data-saved-open]').click()
    assert.equal(await a.textContent('#where'),'Mark 5:2')
    // Importing a progress-only older format leaves the new Saved list intact.
    const legacy={selah:2,marks:{'1:1:1':{bookmark:true}},progress:{scene:0,chapters:{'1:1':[1,2]}}}
    await a.click('#study [data-cmd=backup]')
    await a.setInputFiles('#file',{name:'previous.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(legacy))})
    await a.waitForSelector('#dialog',{state:'hidden'})
    assert.deepEqual((await passages()).sort(),[...kept].sort())
    assert.deepEqual(await marks(),{...before,...legacy.marks})
    assert.deepEqual((await storage('selah.progress.v2')).chapters['1:1'],[1,2])
    assert.deepEqual(errors,[])
  } finally {await context.close()}
}
