'use strict'
const assert = require('node:assert/strict')

module.exports = async source => {
  const page = await source.context().browser().newPage({offline:true,viewport:{width:1160,height:780}})
  const errors=[]
  page.setDefaultTimeout(6000)
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',request=>{if (/^https?:/.test(request.url())) errors.push(request.url())})
  try {
    await page.goto(source.url().split('#')[0])
    await page.waitForSelector('#promisesPaper')
    await page.getByText('John 3:16',{exact:true}).click()
    await page.waitForSelector('#page .chosen [data-edition=AKJV]')
    assert.match(await page.textContent('#page .chosen'),/whoever believes in him/)
    await page.keyboard.press('b')
    await page.waitForSelector('#promiseHome')
    await page.click('#studyMode')
    await page.click('.jump')
    await page.fill('#jumpBox','Genesis 1:2')
    await page.press('#jumpBox','Enter')
    await page.waitForSelector('#page .chosen [data-verse="1:1:2"]')
    for (const [id,phrase] of [['ASV','the Spirit of God'],['ERV','the spirit of God']]) {
      await page.click('#version')
      assert.equal(await page.locator('#dialog [data-cmd=setVersion]').count(),12)
      await page.click('#dialog [data-cmd=setVersion][data-id='+id+']')
      const selected=page.locator('#page .chosen [data-edition='+id+']')
      await selected.waitFor()
      assert.ok((await selected.textContent()).includes(phrase))
    }
    await page.reload()
    await page.waitForSelector('#page .chosen [data-edition=ERV]')
    await page.click('#compare')
    await page.click('#dialog [data-cmd=pair][data-id=AKJV]')
    await page.waitForSelector('#page.parallel .chosen [data-edition=AKJV]')
    await page.click('#homeBtn')
    await page.click('#promises')
    await page.waitForSelector('#learnBody details[open] [data-edition=ERV]')
    assert.equal(await page.locator('#learnBody [data-edition=AKJV]').count(),0)
    await page.click('#learnClose')
    await page.click('#pray')
    await page.waitForSelector('#learnBody [data-verse="40:6:9"][data-edition=ERV]')
    assert.deepEqual(errors,[])
  }finally{await page.context().close()}
}
