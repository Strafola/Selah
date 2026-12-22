'use strict'
const assert = require('node:assert/strict')

// A fresh profile lets us test touch and saved preferences without changing the main test.
module.exports = async source => {
  const browser = source.context().browser()
  const page = await browser.newPage({hasTouch:true,viewport:{width:1366,height:820}})
  page.setDefaultTimeout(4000)
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  page.on('request', req => { if (/^https?:/.test(req.url())) errors.push(req.url()) })
  const dot = key => page.locator('.helpDot[data-help="'+key+'"]:visible').first()
  const tip = page.locator('#helpTip')
  const help = page.locator('#dialog[data-kind="help"][open]')
  const hidden = () => tip.waitFor({state:'hidden'})
  const key = name => page.keyboard.press(name)
  const away = async () => { await page.mouse.move(1,1); await hidden() }
  async function checkRows() {
    const conflicts = await page.evaluate(() => {
      const problems = []
      for (const selector of ['#modeBar','#modes','.utilities','header','nav','.bar','#readingStrip','#legal','.rangeHead','.breakFoot','#commands','footer']) {
        const bar = document.querySelector(selector)
        if (!bar?.offsetWidth) continue
        if (bar.scrollWidth > bar.clientWidth+1) problems.push(selector+' overflow')
        const controls = [...bar.querySelectorAll('button,select,input')].filter(e => e.offsetWidth)
        for (const [i,left] of controls.entries()) {
          const a = left.getBoundingClientRect()
          if (a.left < -1 || a.right > innerWidth+1) problems.push(selector+' clipped '+left.id)
          for (const right of controls.slice(i+1)) {
            const b = right.getBoundingClientRect()
            if (Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 &&
                Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
              problems.push(selector+' '+(left.id||left.textContent)+' overlaps '+(right.id||right.textContent))
          }
        }
      }
      return problems
    })
    assert.deepEqual(conflicts,[],JSON.stringify(page.viewportSize()))
  }
  async function checkTip(name) {
    const target = dot(name)
    await target.scrollIntoViewIfNeeded()
    const before = await target.boundingBox()
    await target.hover()
    await tip.waitFor({state:'visible',timeout:1200})
    assert.equal(await page.locator('#helpTip:visible').count(),1)
    const box = await tip.boundingBox()
    const {width,height} = page.viewportSize()
    assert.ok(box.x >= -1 && box.y >= -1 && box.x+box.width <= width+1 && box.y+box.height <= height+1,name)
    assert.ok(box.width<=330 && box.width>100)
    const after = await target.boundingBox()
    assert.deepEqual(after,before,'Tooltip does not move its button')
    assert.ok(box.x >= after.x+after.width-1 || box.x+box.width <= after.x+1 ||
      box.y >= after.y+after.height-1 || box.y+box.height <= after.y+1,name+' dot covered')
    return box
  }
  try {
    await page.goto(source.url())
    await page.click('#journeyBtn')
    await page.waitForSelector('#scripture sup')
    await page.check('#wholeStudy')
    await page.waitForSelector('#scripture [data-verse="42:2:20"]')
    await page.evaluate(()=>document.fonts.ready)
    const guide = ['guide','translation','save','read','reminders','word','saved']
    const reader = ['goto','books','compare','unit','save','read','study','commentary','refs','note']
    for (const name of guide) assert.ok(await dot(name).isVisible(),name)
    assert.equal(await page.locator('#scripture .rangeHead .helpDot[data-help=save]').count(),1)
    assert.equal(await page.locator('.helpDot[title],#breakVersion[title],[data-break=read][title]').count(),0)
    const colors = el => [getComputedStyle(el).color,getComputedStyle(el).backgroundColor]
    assert.equal(await page.locator('#modeBar #openHelp').count(),1)
    const before = await dot('translation').evaluate(colors)
    const box = await checkTip('translation')
    await page.waitForFunction(()=>Number(getComputedStyle(document.querySelector('#helpTip')).opacity)>.98)
    assert.notDeepEqual(await dot('translation').evaluate(colors),before)
    assert.match(await tip.innerText(),/AKJV/)
    assert.equal(await tip.locator('kbd:visible,button').count(),0)
    assert.ok(await tip.evaluate(el=>{
      const css=getComputedStyle(el)
      const fade=[css.transitionDuration,css.animationDuration].some(v=>v.split(',').some(n=>parseFloat(n)>=.1&&parseFloat(n)<=.25))
      return fade && parseFloat(css.borderRadius)>0 && css.boxShadow!=='none' &&
        css.backgroundColor.match(/\d+/g).slice(0,3).every(n=>Number(n)>180) &&
        parseFloat(getComputedStyle(el.querySelector('strong')).fontWeight)>=600
    }))
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2,{steps:4})
    await page.waitForTimeout(300)
    assert.ok(await tip.isVisible())
    await away()
    await dot('translation').tap()
    await tip.waitFor({state:'visible'})
    await page.touchscreen.tap(1,1)
    await hidden()
    await page.locator('#breakVersion').focus()
    await key('Tab')
    await tip.waitFor({state:'visible'})
    assert.ok(await dot('translation').evaluate(el=>document.activeElement===el && getComputedStyle(el).outlineStyle!=='none'))
    await key('Escape')
    await hidden()
    await key('Shift+Tab')
    await key('Tab')
    await tip.waitFor({state:'visible'})
    await key('Tab')
    await hidden()

    await page.selectOption('#breakVersion','BSB')
    await page.waitForSelector('#scripture [data-edition="BSB"]')
    for (const name of ['read','save']) { await checkTip(name); await away() }
    for (const width of [420,700,1000,1366]) {
      await page.setViewportSize({width,height:820})
      await checkRows()
      await checkTip('translation')
      await away()
    }
    await page.click('#openHelp')
    await help.waitFor()
    const guideHelp=await help.locator('[data-topic=guide]').innerText()
    assert.match(guideHelp,/Importance of Jesus Christ/)
    assert.match(guideHelp,/four.*Luke/i)
    assert.match(guideHelp,/source/i)
    const other = ['reader','size','search','history','bookmark','bookmarks','highlight','listen','share','focus','backup']
    for (const name of new Set([...guide,...reader,...other])) {
      const entry=help.locator('.helpEntry[data-topic="'+name+'"]')
      assert.equal(await entry.count(),1,name)
      assert.ok((await entry.innerText()).length>40,name)
    }
    for (const topic of ['reader','translation','goto','search','history','compare','note','backup']) {
      assert.ok(await help.locator('[data-help-action="'+topic+'"]').isVisible(),topic+' action')
    }
    for (const topic of ['save','saved','bookmark']) {
      assert.match(await help.locator('[data-topic="'+topic+'"]').innerText(),/\bSaved\b/)
    }
    const backup=await help.locator('[data-topic=backup]').innerText()
    assert.match(backup,/passages/i)
    assert.doesNotMatch(backup,/aren’t in it yet/)
    assert.match(await help.innerText(),/Ctrl\s*\+?\s*F/i)
    assert.match(await help.innerText(),/Show the \(\?\) buttons and explain things when I point at them/)
    await page.fill('#helpFilter','living water')
    assert.ok(await help.locator('[data-topic=search]').isVisible())
    assert.ok(await help.locator('[data-topic=backup]').isHidden())
    await page.fill('#helpFilter','')
    await page.uncheck('#showHelp')
    await key('Escape')
    await page.reload()
    await page.waitForSelector('#scripture sup')
    assert.equal(await page.locator('.helpDot:visible').count(),0)
    await page.hover('#studyMode')
    await page.waitForTimeout(660)
    assert.ok(await tip.isHidden())
    await away()
    await key('?')
    await help.waitFor()
    assert.equal(await page.isChecked('#showHelp'),false)
    await page.check('#showHelp')
    await page.click('[data-help-action=compare]')
    await page.waitForSelector('#dialog [data-cmd=pair]')
    await key('Escape')
    await page.waitForSelector('#page .line')
    for (const name of reader) assert.ok(await dot(name).isVisible(),name)
    assert.equal(await page.locator('.helpDot[title],#compare[title],#readingUnit[title],#readProgress[title]').count(),0)
    assert.equal(await page.locator('nav [data-cmd=help]').count(),0)
    assert.doesNotMatch(await page.locator('body').innerText(),/\bMarks\b/)
    for (const width of [420,700,1000,1366]) {
      await page.setViewportSize({width,height:820})
      await checkRows()
      await checkTip('unit')
      await away()
    }
    await checkTip('compare')
    assert.equal(await tip.locator('kbd').innerText(),'x')
    await away()
    await page.hover('#voice')
    await page.waitForTimeout(220)
    assert.ok(await tip.isHidden())
    await tip.waitFor({state:'visible',timeout:950})
    assert.match(await tip.innerText(),/reads out loud/)
    await away()
    await key('?')
    await help.waitFor()
    await key('Escape')
    await page.click('#openHelp')
    await help.waitFor()
    await key('Escape')
    await page.click('#brand')
    await page.locator('#dialog [data-cmd=global],#dialog [data-cmd=search]').first().hover()
    await page.waitForSelector('#dialog #helpTip')
    assert.match(await tip.innerText(),/living water/)
    await key('Escape')
    assert.deepEqual(errors,[])
  } finally { await page.context().close() }
}
