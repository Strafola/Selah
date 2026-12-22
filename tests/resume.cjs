const assert = require('node:assert/strict')
module.exports = async source => {
  const page = await source.context().browser().newPage({viewport:{width:1366,height:820}})
  page.setDefaultTimeout(4000)
  try {
    const url = source.url().split('#')[0]
    await page.goto(url)
    await page.click('#studyMode')
    await page.waitForSelector('#page .line')
    await page.evaluate(()=>Selah.reader.open('43:1:1'))
    await page.locator('#page [data-word]').first().click()
    await page.evaluate(()=>Selah.reader.open('41:5:1'))
    await page.goto(url)
    await page.waitForSelector('#page .line')
    const where = await page.textContent('#where')
    await page.click('#resumeWord')
    assert.equal(await page.textContent('#where'),'John 1:1')
    await page.click('#clearWord')
    await page.evaluate(()=>Selah.reader.open('43:3:1'))
    await page.selectOption('#readingUnit','section')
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
  } finally { await page.context().close() }
}
