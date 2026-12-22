'use strict'
const assert=require('node:assert/strict')

module.exports = async source => {
  const browser=source.context().browser()
  const url=source.url().split('#')[0]
  const viewport={width:1366,height:820}
  const page=await browser.newPage({viewport,deviceScaleFactor:1.25})
  const errors=[]
  const key=k=>page.keyboard.press(k)
  const font=selector=>page.locator(selector).first().evaluate(el=>getComputedStyle(el).fontFamily)
  const checkMode=async on=>{
    assert.equal(await page.locator('body.keyboardMode').count(),Number(on))
    assert.equal(await page.isVisible('#commands'),on)
    assert.deepEqual(await page.locator('header kbd:visible').allTextContents(),on?['g','/']:[])
    assert.equal(await page.locator('#state,#position,footer [data-cmd=help]').count(),0)
    assert.ok(await page.isHidden('#message'))
    assert.ok(await page.isVisible('#placeBar'))
  }
  const checkFit=async(page,hasMarker)=>{
    await page.evaluate(()=>document.fonts.ready)
    for(const width of [320,420,700,1000,1121,1234,1366]){
      await page.setViewportSize({width,height:720})
      const issues=await page.evaluate(()=>{
        const problems=[]
        for(const selector of ['#modeBar','header','#text .caption','.bar','#readingStrip','#legal','#commands','footer']){
          const el=document.querySelector(selector)
          if(!el?.offsetWidth)continue
          const bounds=el.getBoundingClientRect()
          if(el.scrollWidth>el.clientWidth+1 || bounds.left < -1 || bounds.right>innerWidth+1)problems.push(selector)
        }
        const box=selector=>document.querySelector(selector).getBoundingClientRect()
        const center=r=>(r.top+r.bottom)/2
        const off=(a,b)=>Math.abs(a-b)*devicePixelRatio>.5 // Allow half a physical pixel for rounding.
        const tabs=box('#modes')
        if(off((tabs.left+tabs.right)/2,innerWidth/2))problems.push('Tabs off center')
        for(const row of [
          ['#openHelp','#revisit','#readerReminders'],['#brand','.jump','#version'],
          ['#voice','#voiceVolume','#voicePercent','#compare'],['#readProgress','#markRead']
        ]){
          const y=center(box(row[0]))
          if(row.some(id=>off(center(box(id)),y)))problems.push(row.join(' / '))
        }
        if(innerWidth>=1000){
          const version=box('#version')
          for(const cmd of ['search','history','study']){
            const button=document.querySelector('nav [data-cmd='+cmd+']')
            const row=button.getBoundingClientRect(),cap=button.querySelector('kbd')
            if(off(row.top,version.top) || off(row.height,version.height))problems.push(cmd+' button alignment')
            if(cmd==='search' && document.body.classList.contains('keyboardMode') &&
              (!cap?.offsetWidth || off(center(cap.getBoundingClientRect()),center(row)) ||
              parseFloat(getComputedStyle(cap).fontSize)>=parseFloat(getComputedStyle(button).fontSize)))
              problems.push(cmd+' shortcut size or alignment')
          }
        }
        for(const name of ['saved','goto','compare','unit','save','read']){
          const dot=document.querySelector('.helpDot[data-help='+name+']')
          const a=dot.previousElementSibling.getBoundingClientRect(),b=dot.getBoundingClientRect()
          if(b.left<=a.right || b.left-a.right>12 || off(center(a),center(b)))problems.push(name+' help button')
        }
        const chapter=box('#readingUnit label:first-child'),section=box('#readingUnit label:last-child')
        if(off(chapter.width,section.width) || off(chapter.right,section.left) || off(center(chapter),center(section)))
          problems.push('Uneven reading switch')
        if(box('#text [data-cmd=prev]').left<box('#heading').right-1)problems.push('chapter title overlaps Previous')
        return problems
      })
      assert.deepEqual(issues,[],'Controls fit at '+width+'px: '+issues.join(', '))
      if(hasMarker)assert.ok(await page.isVisible('#resumeWord'))
    }
    await page.setViewportSize(viewport)
  }
  const checkKeys=async()=>{
    await key('ArrowLeft')
    assert.ok(await page.isVisible('#chapters.active'))
    await key('ArrowRight')
    assert.ok(await page.isVisible('#text.active'))
    await key('PageDown')
    assert.equal(await page.textContent('#where'),'John 2:1')
    await key('PageUp')
    assert.equal(await page.textContent('#where'),'John 1:1')
    await page.click('#version')
    await page.waitForSelector('#dialog[open][data-kind=versions]')
    await key('Escape')
    await page.click('#legal [data-cmd=focus]')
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
      await checkFit(page,true)
      await checkKeys()
      await key('?')
      await page.waitForSelector('#keyboardMode')
      assert.match(await page.innerText('#dialog'),/Show shortcuts/i)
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
  const legacy=await browser.newPage({viewport,deviceScaleFactor:1.5})
  try{
    await legacy.addInitScript(()=>localStorage.setItem('selah-terminal.location',JSON.stringify('41:5:2')))
    await legacy.goto(url)
    await legacy.click('#studyMode')
    await legacy.waitForSelector('#page .line')
    assert.equal(await legacy.textContent('#where'),'Mark 5:2')
    assert.ok(await legacy.isVisible('body.keyboardMode #commands'))
    await checkFit(legacy,false)
    await legacy.click('#openHelp')
    assert.ok(await legacy.isChecked('#keyboardMode'))
    await legacy.uncheck('#keyboardMode')
    await legacy.waitForFunction(()=>!document.body.classList.contains('keyboardMode') && localStorage.getItem('selah-terminal.keyboard')==='false')
    await legacy.keyboard.press('Escape')
    await legacy.reload()
    await legacy.waitForSelector('#page .line')
    await legacy.waitForSelector('#commands',{state:'hidden'})
    await legacy.click('#where')
    await legacy.fill('#jumpBox','Psalm 119:123')
    await legacy.press('#jumpBox','Enter')
    await legacy.waitForSelector('#chapList .current[data-id="119"]')
    await legacy.setViewportSize({width:800,height:600})
    await legacy.waitForFunction(()=>{
      const list=document.getElementById('chapList')
      const item=list.querySelector('.current').getBoundingClientRect()
      return item.bottom<=list.getBoundingClientRect().bottom+1 && item.top>=list.getBoundingClientRect().top-1
    })
    assert.ok(await legacy.locator('#chapters .caption span').evaluate(el=>el.scrollWidth<=el.clientWidth))
    // All three sets of optional controls must leave enough room to read.
    await legacy.click('#compare')
    await legacy.click('[data-cmd=pair][data-id=BSB]')
    await legacy.waitForSelector('#page.parallel .chosen')
    await legacy.click('#readingUnit [value=section]')
    await legacy.click('#markRead')
    await legacy.click('#openHelp')
    await legacy.check('#keyboardMode')
    await legacy.keyboard.press('Escape')
    await legacy.setViewportSize({width:404,height:461})
    const bounds=async selector=>legacy.locator(selector).boundingBox()
    const verses=await bounds('#page'),tools=await bounds('#legal'),commands=await bounds('#commands')
    assert.ok(verses.height>=100 && tools.y+tools.height<=commands.y,'Short windows keep Scripture and controls separate')
  }finally{await legacy.context().close()}
}
