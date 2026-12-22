'use strict'
const assert=require('node:assert/strict')

module.exports = async source => {
  const browser=source.context().browser()
  const url=source.url().split('#')[0]
  const viewport={width:1366,height:820}
  const page=await browser.newPage({viewport})
  const errors=[]
  const key=k=>page.keyboard.press(k)
  const font=selector=>page.locator(selector).first().evaluate(el=>getComputedStyle(el).fontFamily)
  const checkMode=async on=>{
    assert.equal(await page.locator('body.keyboardMode').count(),Number(on))
    for(const selector of ['#commands','#state','#message','#position','footer [data-cmd=help]','header kbd','header .hint']){
      assert.equal(await page.locator(selector).first().isVisible(),on,selector)
    }
    assert.ok(await page.isVisible('#placeBar'))
  }
  const checkFit=async()=>{
    for(const width of [320,420,700,1000,1121,1366]){
      await page.setViewportSize({width,height:720})
      const issues=await page.evaluate(()=>{
        const problems=[]
        for(const selector of ['#modeBar','header','#text .caption','.bar','#readingStrip','#commands','footer']){
          const el=document.querySelector(selector)
          if(!el?.offsetWidth)continue
          const bounds=el.getBoundingClientRect()
          if(el.scrollWidth>el.clientWidth+1 || bounds.left < -1 || bounds.right>innerWidth+1)problems.push(selector)
        }
        const unit=document.getElementById('readingUnit').getBoundingClientRect()
        const dot=document.querySelector('#readingUnit+.helpDot').getBoundingClientRect()
        if(dot.left<=unit.right || Math.abs(unit.top+unit.height/2-dot.top-dot.height/2)>.5)
          problems.push('Reading switch and help button are misaligned')
        const prev=document.querySelector('#text [data-cmd=prev]').getBoundingClientRect()
        const name=document.getElementById('heading').getBoundingClientRect()
        if(prev.left<name.right-1)problems.push('chapter title overlaps Previous')
        return problems
      })
      assert.deepEqual(issues,[],'Controls fit at '+width+'px: '+issues.join(', '))
      assert.ok(await page.isVisible('#resumeWord'))
    }
    await page.setViewportSize(viewport)
  }
  const checkKeys=async()=>{
    await key('h')
    assert.ok(await page.isVisible('#chapters.active'))
    await key('l')
    assert.ok(await page.isVisible('#text.active'))
    await key(']')
    assert.equal(await page.textContent('#where'),'John 2:1')
    await key('[')
    assert.equal(await page.textContent('#where'),'John 1:1')
    await key('t')
    await page.waitForSelector('#dialog[open][data-kind=versions]')
    await key('Escape')
    await key('f')
    assert.ok(await page.isHidden('#books'))
    assert.ok(await page.isVisible('#resumeWord'))
    await key('Escape')
    assert.ok(await page.isVisible('#books'))
    // Check native Tab order and focus rings across the chapter and verse tools.
    const buttons=await page.locator('#text .caption button:visible,#text .bar button:visible,#voiceVolume:visible').all()
    assert.ok(buttons.length>=8)
    await buttons[0].focus()
    for(const button of buttons.slice(1)){
      await key('Tab')
      assert.ok(await button.evaluate(el=>el===document.activeElement && getComputedStyle(el).outlineStyle!=='none'))
    }
    await key('Shift+Tab')
    assert.ok(await buttons.at(-2).evaluate(el=>el===document.activeElement))
    await page.focus('#readingUnit input:checked')
    await key('Tab')
    assert.ok(await page.isVisible('#readingStrip .helpDot:focus'))
    await key('Tab')
    assert.ok(await page.isVisible('#saveRange:focus'))
  }
  page.on('pageerror',e=>errors.push(e.message))
  try{
    await page.goto(url)
    await page.waitForSelector('#promisesPaper')
    assert.deepEqual(await page.locator('#modes button').evaluateAll(nodes=>nodes.map(el=>el.id)),
      ['homeBtn','studyMode','shelf'])
    assert.equal(await page.getAttribute('#homeBtn','aria-pressed'),'true')
    const family=await font('#promisesPaper p')
    assert.match(family,/Georgia.*serif/)
    await page.click('#studyMode')
    await page.waitForSelector('#page .line')
    assert.ok(await page.isVisible('#page .chosen [data-edition="AKJV"]'))
    await checkMode(false)
    assert.equal(await page.textContent('#text [data-cmd=prev]'),'← Previous')
    assert.equal(await page.textContent('#text [data-cmd=next]'),'Next →')
    await page.locator('#page [data-word]').first().click()
    for(const keyboard of [false,true]){
      await checkMode(keyboard)
      assert.equal(await font('#page [data-word]'),family)
      assert.doesNotMatch(await font('#mark'),/Jet|monospace/i)
      if(keyboard)assert.match(await font('#commands kbd'),/Jet|monospace/i)
      await checkFit()
      await checkKeys()
      await key('?')
      await page.waitForSelector('#keyboardMode')
      assert.match(await page.innerText('#dialog'),/Keyboard mode/)
      assert.match(await page.innerText('#dialog'),/\bTab\b/)
      assert.equal(await page.isChecked('#keyboardMode'),keyboard)
      await page.locator('#keyboardMode').setChecked(!keyboard)
      await key('Escape')
      await checkMode(!keyboard)
      await page.reload()
      await page.waitForSelector('#page .line')
      await checkMode(!keyboard)
      assert.ok(await page.isVisible('#resumeWord'))
    }
    assert.deepEqual(errors,[])
  }finally{await page.context().close()}

  // A saved location from an earlier version turns on the keyboard rows once.
  const legacy=await browser.newPage({viewport})
  try{
    await legacy.addInitScript(()=>localStorage.setItem('selah-terminal.location',JSON.stringify('41:5:2')))
    await legacy.goto(url)
    await legacy.click('#studyMode')
    await legacy.waitForSelector('#page .line')
    assert.equal(await legacy.textContent('#where'),'Mark 5:2')
    assert.ok(await legacy.isVisible('body.keyboardMode #commands'))
    await legacy.click('#openHelp')
    assert.ok(await legacy.isChecked('#keyboardMode'))
    await legacy.uncheck('#keyboardMode')
    await legacy.waitForFunction(()=>!document.body.classList.contains('keyboardMode') && localStorage.getItem('selah-terminal.keyboard')==='false')
    await legacy.keyboard.press('Escape')
    await legacy.reload()
    await legacy.waitForSelector('#page .line')
    await legacy.waitForSelector('#commands',{state:'hidden'})
  }finally{await legacy.context().close()}
}
