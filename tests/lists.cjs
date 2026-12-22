'use strict'
const assert = require('node:assert/strict')

// Check the foreground against the actual background, including browser placeholders.
async function contrast(node,kind) {
  return node.evaluate((el,kind)=>{
    const style = getComputedStyle(el)
    const luminance = color => {
      const [r,g,b] = color.match(/[\d.]+/g).map(value=>{
        const channel = Number(value)/255
        return channel <= .04045 ? channel/12.92 : ((channel+.055)/1.055)**2.4
      })
      return .2126*r+.7152*g+.0722*b
    }
    let fg = style.color, bg = el
    if (kind==='row') fg=getComputedStyle(el.querySelector('b,small')).color
    if (kind==='placeholder') fg=getComputedStyle(el,'::placeholder').color
    if (kind==='ring') {
      if (style.outlineStyle==='none' || parseFloat(style.outlineWidth)<2 || parseFloat(style.outlineOffset)<1) return 0
      fg = style.outlineColor
      bg = el.parentElement
    }
    while (getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)') bg=bg.parentElement
    const a=luminance(fg), b=luminance(getComputedStyle(bg).backgroundColor)
    return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
  },kind)
}

module.exports = async source => {
  const page=await source.context().browser().newPage({viewport:{width:1366,height:850}})
  page.setDefaultTimeout(4000)
  const key=name=>page.keyboard.press(name)
  const issues=[]
  const check=(ok,name)=>{if(!ok)issues.push(name)}
  page.on('pageerror',err=>issues.push(err.message))
  try{
    await page.goto(source.url())
    await page.click('#homeBtn')
    await page.waitForSelector('#promisesPaper')
    await key('Tab')
    await page.focus('#homeBtn')
    check(await contrast(page.locator('#homeBtn'),'ring')>=3,'home focus')
    await page.evaluate(()=>localStorage.setItem('selah-terminal.recent',JSON.stringify(['19:2:1','19:3:1','19:4:1','1:1:1'])))
    await page.reload()
    await page.click('#studyMode')
    await page.waitForSelector('#page .line')
    await key('Tab')
    await page.focus('#markRead')
    check(await contrast(page.locator('#markRead'),'ring')>=3,'reader focus')
    check(await contrast(page.locator('#note'),'placeholder')>=4.5,'note placeholder')
    await key('Shift+H')
    await page.waitForSelector('#filter')
    check(await contrast(page.locator('#filter'),'placeholder')>=4.5,'filter placeholder')
    await key('ArrowDown')
    await key('ArrowDown')
    check(await contrast(page.locator('#items .current'),'row')>=4.5,'selected reference')
    for(let i=0;i<5 && !await page.locator('#dialog [data-cmd=notes]:focus').count();i++)await key('Shift+Tab')
    assert.ok(await page.locator('#dialog [data-cmd=notes]:focus').count())
    await key('Enter')
    check(await page.locator('#dialog[open][data-kind=saved] [data-tab=notes][aria-pressed=true]').count()===1,'Enter on Notes')
    if(await page.locator('#dialog[open]').count())await key('Escape')
    await key('Shift+H')
    await page.waitForSelector('#filter')
    for(let i=0;i<4;i++)await key('ArrowDown')
    await page.keyboard.type('genesis')
    assert.equal(await page.locator('#items .result').count(),1)
    await key('Enter')
    check(await page.textContent('#where')==='Genesis 1:1','Enter after filtering')

    // Even in the narrow chapter list a check must leave room for three digits.
    await page.setViewportSize({width:800,height:680})
    await page.evaluate(()=>SelahPlan.mark(Selah.progress.plan,[
      [19,117,1,1],[19,118,1,Selah.length(19,118)],[19,119,1,Selah.length(19,119)]
    ]))
    await page.click('#where')
    await page.fill('#jumpBox','Psalm 119:1')
    await page.press('#jumpBox','Enter')
    await page.waitForSelector('#chapList .current[data-id="119"][data-progress=done]')
    const done=page.locator('#chapList [data-progress=done]')
    assert.equal(await done.count(),2)
    const gold=await done.first().evaluate(el=>getComputedStyle(el).color)
    const [red,green,blue]=gold.match(/\d+/g).map(Number)
    check(red>green && green>blue+25,'gold completed chapter number')
    for(const state of ['partial','']){
      const other=page.locator('#chapList [data-progress="'+state+'"]').first()
      check(await other.evaluate(el=>getComputedStyle(el).color)!==gold,'distinct completed chapter')
    }
    for(const chapter of await done.all()){
      check(await contrast(chapter,'chapter')>=4.5,'completed chapter contrast')
      check(await chapter.evaluate(el=>{
        const mark=getComputedStyle(el,'::after'),text=document.createRange()
        text.selectNodeContents(el)
        const space=el.getBoundingClientRect().right-text.getBoundingClientRect().right
        return mark.content.includes('✓') && mark.color!==mark.backgroundColor && parseFloat(mark.width)>0 &&
          space>=parseFloat(mark.right)+parseFloat(mark.width)
      }),'chapter check clears digits')
    }
    await done.first().hover()
    assert.equal(await done.first().evaluate(el=>getComputedStyle(el).color),gold)
    assert.equal(await page.locator('#readProgress').evaluate(el=>getComputedStyle(el).color),gold)
    await page.click('#where')
    await page.click('#choices [data-cmd=pick]')
    const grid=page.locator('.numbers [data-progress=done]')
    assert.equal(await grid.count(),2)
    assert.equal(await grid.first().evaluate(el=>getComputedStyle(el).color),gold)
    assert.equal(await grid.last().evaluate(el=>getComputedStyle(el).backgroundColor),gold)
    assert.deepEqual(issues,[])
  }finally{await page.context().close()}
}
