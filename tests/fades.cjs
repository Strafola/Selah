'use strict'
const assert = require('node:assert/strict')

module.exports = async source => {
  const page = await source.context().browser().newPage({
    viewport:{width:1280,height:800},reducedMotion:'no-preference',offline:true
  })
  page.setDefaultTimeout(5000)
  try {
    await page.goto(source.url().split('#')[0])
    // Actual transition events catch a first hover that jumps straight from
    // display:none to opaque, even when the declared CSS duration looks right.
    await page.evaluate(()=>{
      window.fades=[]
      document.addEventListener('transitionend',e=>{
        if (e.propertyName==='opacity' && e.target.matches('#paperTip,#helpTip'))
          window.fades.push([e.target.id,e.target.classList.contains('visible')])
      })
    })
    async function check(button,id) {
      await button.hover()
      await page.waitForFunction(id=>window.fades.some(([name,on])=>name===id && on),id)
      const box=page.locator('#'+id)
      assert.equal(await box.evaluate(el=>getComputedStyle(el).opacity),'1')
      await page.mouse.move(1,1)
      await page.waitForFunction(id=>window.fades.some(([name,on])=>name===id && !on),id)
      await box.waitFor({state:'hidden'})
      await page.emulateMedia({reducedMotion:'reduce'})
      await button.hover()
      await box.waitFor()
      assert.equal(await box.evaluate(el=>el.getAnimations().length),0)
      await page.keyboard.press('Escape')
      await box.waitFor({state:'hidden'})
      await page.emulateMedia({reducedMotion:'no-preference'})
    }
    const first=page.locator('#promisesPaper .paperNote').first()
    await check(first,'paperTip')
    await page.click('#studyMode')
    await page.waitForSelector('#page .line')
    const dot=key=>page.locator('.helpDot[data-help="'+key+'"]:visible').first()
    await check(dot('unit'),'helpTip')
    await dot('unit').hover()
    await dot('compare').hover()
    await page.waitForFunction(()=>getComputedStyle(document.getElementById('helpTip')).opacity==='1')
    assert.equal(await page.locator('#helpTip strong').innerText(),'Compare')
    assert.equal(await dot('unit').getAttribute('aria-describedby'),null)
    assert.equal(await dot('compare').getAttribute('aria-describedby'),'helpTip')
  } finally { await page.context().close() }
}
