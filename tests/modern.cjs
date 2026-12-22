'use strict'
const assert = require('node:assert/strict')

module.exports = async source => {
  const page=await source.context().browser().newPage({viewport:{width:1260,height:760}})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',req=>{ if(/^https?:/.test(req.url()))errors.push(req.url()) })
  const panel=page.locator('#modernVerse')
  const prayerNumber='#learnBody > .passageBody sup[data-modern="40:6:9"]'
  const readerNumber='#page .line[data-id="14"] .n'
  const ref='[data-verse="42:2:14"]'
  const snapshot=area=>page.locator(area).evaluate(el=>{
    const gold=el.querySelector('[aria-current=location]')
    return {
      scroll:el.scrollTop,
      y:gold?.getBoundingClientRect().top,
      word:gold?.textContent,
      marker:localStorage.getItem('selah.word.v1'),
      version:localStorage.getItem('selah-terminal.version')
    }
  })
  async function hold(area,number,expected){
    if(number)await page.locator(number).hover()
    const before=await snapshot(area)
    if(number)await page.mouse.down()
    else await page.keyboard.down('e')
    if(expected){
      await panel.waitFor({state:'visible'})
      const text=await panel.innerText()
      assert.match(text,/\bBSB\b/)
      assert.match(text,expected)
      assert.deepEqual(await snapshot(area),before)
    }else{
      // Give a delayed preview time to appear, even on a slower first hold.
      await page.waitForTimeout(620)
      assert.ok(await panel.isHidden())
    }
    if(number)await page.mouse.up()
    else await page.keyboard.up('e')
    await panel.waitFor({state:'hidden'})
    assert.deepEqual(await snapshot(area),before)
  }
  try{
    await page.goto(source.url().split('#')[0])
    await page.click('#pray')
    await page.waitForSelector(prayerNumber)
    await page.evaluate(()=>document.fonts.ready)
    await hold('#learnBody',prayerNumber,/Our Father/)
    await page.focus(prayerNumber)
    for (const key of ['Space','Enter']) {
      await page.keyboard.down(key)
      await panel.waitFor({state:'visible'})
      assert.match(await panel.innerText(),/Our Father/)
      await page.keyboard.up(key)
      await panel.waitFor({state:'hidden'})
    }
    await page.click('#learnClose')
    await page.click('#studyMode')
    await page.evaluate(()=>Selah.reader.open('42:2:14'))
    const modern=/peace to men on whom His favor rests/
    const verse=page.locator('#page '+ref)
    const original=await verse.innerText()
    assert.doesNotMatch(original,modern)
    await verse.locator('[data-word]').nth(2).click()
    await page.waitForSelector('#page [aria-current=location]')
    assert.equal(await page.textContent('#where'),'Luke 2:14')
    assert.ok((await snapshot('#page')).word)
    assert.ok((await snapshot('#page')).scroll>0)
    await hold('#page',readerNumber,modern)
    await hold('#page',null,modern)
    assert.equal(await page.locator('#page '+ref).innerText(),original)
    await page.click('#version')
    await page.click('[data-cmd=setVersion][data-id=BSB]')
    await page.waitForSelector('#page [data-edition=BSB]')
    await hold('#page',readerNumber,null)
    await hold('#page',null,null)
    await page.click('#version')
    await page.click('[data-cmd=setVersion][data-id=KJV]')
    await page.waitForSelector('#page [data-edition=KJV]')
    await page.click('#where')
    await page.fill('#jumpBox','Acts 8:37')
    await page.keyboard.press('Enter')
    assert.equal(await page.textContent('#where'),'Acts 8:37')
    await hold('#page',null,/no separate verse|doesn.t have|not listed separately|not numbered separately/i)
    await page.click('#openHelp')
    assert.ok((await page.innerText('#dialog')).includes('Hold down a verse number to see it in modern English. You can also point at the verse and hold e. Let go to return.'))
    assert.deepEqual(errors,[])
  }finally{await page.context().close()}
}
