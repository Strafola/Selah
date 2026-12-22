const assert = require('node:assert/strict')
module.exports = async source => {
  const context = await source.context().browser().newContext({offline:true,viewport:{width:1366,height:820}})
  context.setDefaultTimeout(5000)
  let page = await context.newPage()
  try {
    const url = source.url().split('#')[0]
    await page.goto(url)
    await page.click('#studyMode')
    await page.waitForSelector('#page .line')
    await page.evaluate(()=>Selah.reader.open('43:1:1'))
    await page.click('#compare')
    await page.click('#dialog [data-cmd=pair][data-id=KJV]')
    const repeated=()=>page.locator('#page [data-verse="43:1:1"][data-edition=KJV] [data-word]').filter({hasText:/^Word$/})
    await repeated().first().waitFor()
    assert.equal(await repeated().count(),3)
    await repeated().nth(1).click()
    const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('selah.word.v1')))
    const marker=await saved()
    const reopen=async (suffix='')=>{
      await page.close()
      page=await context.newPage()
      await page.goto(url+suffix)
      await page.waitForSelector('#page .chosen')
    }
    const atWord=async()=>{
      await page.waitForSelector('#page .chosen [data-edition=KJV] [aria-current=location]')
      assert.equal(await page.textContent('#where'),'John 1:1')
      assert.equal(await repeated().nth(1).getAttribute('aria-current'),'location')
      assert.equal(await page.locator('#page [aria-current=location]').count(),1)
      assert.deepEqual(await saved(),marker)
    }
    await page.evaluate(()=>Selah.reader.open('41:5:1'))
    await page.click('#shelf')
    await reopen()
    await atWord()
    await page.evaluate(()=>Selah.reader.open('41:5:1'))
    await page.reload()
    await atWord()
    // Following an explicit link never discards the marker.
    await reopen('#41-5-1')
    assert.equal(await page.textContent('#where'),'Mark 5:1')
    await page.click('#resumeWord')
    await atWord()
    await page.click('#clearWord')
    await page.evaluate(()=>Selah.reader.open('41:5:1'))
    await reopen()
    const where=await page.textContent('#where')
    assert.ok(await page.isHidden('#resumeWord'))
    await page.evaluate(()=>Selah.reader.open('43:3:1'))
    await page.click('#readingUnit [value=section]')
    const mark = page.locator('#markRead')
    await mark.dblclick()
    const readerUndo = await page.isVisible('#undoRead')
    if (readerUndo) await page.click('#undoRead')
    await page.evaluate(()=>Selah.reader.open('41:4:1'))
    await mark.focus()
    await page.keyboard.press('Enter')
    await page.keyboard.press('Enter')
    const enterUndo = await page.isVisible('#undoRead')
    if (enterUndo) await page.click('#undoRead')
    await page.evaluate(()=>Selah.reader.open('43:3:1'))
    if (await mark.isVisible()) await mark.click()
    const next = await page.textContent('#nextUnread')
    for (const width of [320,420,1000,1260,1366]) {
      await page.setViewportSize({width,height:810})
      assert.ok(await page.locator('#readingStrip').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    }
    await page.click('#nextUnread')
    assert.deepEqual({where,readerUndo,enterUndo,next,
      opened:await page.textContent('#where')},{where:'Mark 5:1',
      readerUndo:true,enterUndo:true,next:'Next: John 3:12 →',opened:'John 3:12'})
  } finally { await context.close() }
}
