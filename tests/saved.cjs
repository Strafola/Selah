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
      await page.waitForSelector('#promisesPaper')
      assert.equal(await page.locator('#modeBar #revisit').count(),1)
    }
    // Both tabs start with no passages. Each must retain the other's edits.
    await a.click('#promises')
    await a.click('#learnBody [data-saved-range="43,6,35,40"]')
    await a.click('#learnClose')
    await b.click('#studyMode')
    await b.waitForSelector('#page .line')
    await b.evaluate(()=>Selah.reader.open('41:5:2'))
    await b.click('#saveRange')
    await a.waitForFunction(()=>JSON.parse(localStorage.getItem('selah.breaks.kept'))?.length===2)
    assert.deepEqual((await passages()).sort(),[[41,5,1,43],[43,6,35,40]])
    await openSaved()
    assert.deepEqual(await a.locator('#dialog [data-tab]').evaluateAll(nodes=>nodes.map(el=>el.dataset.tab)),
      ['all','passages','bookmarks','highlights','notes'])
    // On What Jesus promises, arrows visit only Open. Tab still reaches Remove.
    await a.waitForFunction(()=>document.querySelector('.savedItem p')?.textContent)
    const key = name => a.keyboard.press(name)
    const focused = selector => a.locator(selector).evaluate(el=>el===document.activeElement)
    await key('Shift+ArrowDown')
    assert.ok(await focused('#filter'))
    await key('ArrowUp')
    assert.ok(await focused('.savedItem:last-child [data-saved-open]'))
    await key('ArrowDown')
    assert.ok(await focused('#filter'))
    await key('ArrowDown')
    assert.ok(await focused('.savedItem:first-child [data-saved-open]'))
    await key('Tab')
    assert.ok(await focused('.savedItem:first-child [data-saved-remove]'))
    await key('ArrowDown')
    assert.ok(await focused('.savedItem:last-child [data-saved-open]'))
    await a.fill('#filter','zzzzzz')
    await key('ArrowDown')
    await key('Enter')
    assert.ok(await focused('#filter'))
    assert.equal(await items.count(),0)
    await a.fill('#filter','john 6')
    assert.equal(await items.count(),1)
    await key('Enter')
    await a.waitForSelector('#page .line')
    assert.equal(await a.textContent('#where'),'John 6:35')
    await a.click('#shelf')
    await openSaved()
    await a.fill('#filter','john 6')
    await key('ArrowDown')
    assert.ok(await focused('[data-saved-open]'))
    await key('Enter')
    await a.waitForSelector('#page .line')
    assert.equal(await a.textContent('#where'),'John 6:35')
    await a.click('#mark')
    await b.fill('#note','A note in Mark')
    await a.fill('#note','The bread of life')
    await b.click('#mark')
    await a.click('#colorBtn')
    await a.click('[data-cmd=paint][data-id=Coral]')
    await a.waitForSelector('#page .chosen[data-color=Coral]')
    const before=await marks(), kept=await passages()
    assert.deepEqual(before,{
      '43:6:35':{bookmark:true,note:'The bread of life',highlight:'Coral'},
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
        await a.fill('#filter','BREAD')
        assert.equal(await items.count(),1)
        assert.match(await items.innerText(),/The bread of life/)
        await a.fill('#filter','')
      }
      const john=items.filter({hasText:'John 6:35'})
      await enter(john.locator('[data-saved-remove]'))
      await a.waitForSelector('#undoSaved')
      assert.equal(await items.count(),count-1)
      const expected=structuredClone(before)
      if(field)delete expected['43:6:35'][field]
      assert.deepEqual(await marks(),expected)
      assert.deepEqual(await passages(),field?kept:[[41,5,1,43]])
      await enter(a.locator('#undoSaved'))
      await a.waitForSelector('#undoSaved',{state:'hidden'})
      assert.deepEqual(await marks(),before)
      assert.deepEqual((await passages()).sort(),[...kept].sort())
      assert.equal(await items.count(),count)
    }
    await key('Escape')
    await key('Shift+I')
    await a.waitForSelector('#filter:focus')
    await key('ArrowDown')
    assert.equal(await a.getAttribute('[data-saved-open]:focus','data-saved-open'),'41:5:2')
    await key('Enter')
    assert.equal(await a.textContent('#where'),'Mark 5:2')
    assert.ok(await focused('#note'))
    await openSaved()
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
