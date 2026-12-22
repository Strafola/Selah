'use strict'
const assert = require('node:assert/strict')

module.exports = async source => {
  const page=await source.context().browser().newPage({viewport:{width:1260,height:760}})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',req=>{ if(/^https?:/.test(req.url()))errors.push(req.url()) })
  const panel=page.locator('#modernVerse')
  const guideNumber='#scripture sup[data-number="14"]'
  const readerNumber='#page .line[data-id="14"] .n'
  const ref='[data-verse="43:1:14"]'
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
    await page.click('#journeyBtn')
    await page.waitForSelector(guideNumber)
    await page.evaluate(()=>document.fonts.ready)
    const modern=/The Word became flesh and made His dwelling among us/
    const guideVerse=page.locator('#scripture '+ref)
    const original=await guideVerse.innerText()
    assert.doesNotMatch(original,modern)
    await guideVerse.locator('[data-word]').nth(2).click()
    assert.ok((await snapshot('#reading')).scroll>0)
    assert.ok((await snapshot('#reading')).word)
    await hold('#reading',guideNumber,modern)
    await page.focus(guideNumber)
    for (const key of ['Space','Enter']) {
      await page.keyboard.down(key)
      await panel.waitFor({state:'visible'})
      assert.match(await panel.innerText(),modern)
      await page.keyboard.up(key)
      await panel.waitFor({state:'hidden'})
    }
    assert.equal(await guideVerse.innerText(),original)
    await page.selectOption('#breakVersion','BSB')
    await page.waitForSelector('#scripture [data-edition=BSB]')
    assert.match(await guideVerse.innerText(),modern)
    await hold('#reading',guideNumber,null)
    await page.selectOption('#breakVersion','AKJV')
    await page.waitForSelector('#scripture [aria-current=location]')
    await page.click('#studyMode')
    await page.waitForSelector('#page [aria-current=location]')
    assert.equal(await page.textContent('#where'),'John 1:14')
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
    assert.ok((await page.innerText('#dialog')).includes('Stuck on a verse? Hold down its number to see it in modern English. Let go and the old wording comes back.'))
    assert.deepEqual(errors,[])
  }finally{await page.context().close()}
}
