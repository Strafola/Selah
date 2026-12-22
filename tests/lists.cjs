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
    const fg = kind==='ring' ? style.outlineColor : kind==='placeholder' ?
      getComputedStyle(el,'::placeholder').color : getComputedStyle(el.querySelector('b,small')).color
    let bg = el
    if (kind==='ring') {
      if (style.outlineStyle==='none' || parseFloat(style.outlineWidth)<2 || parseFloat(style.outlineOffset)<1) return 0
      bg = el.parentElement
      while (getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)') bg=bg.parentElement
    }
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
    await page.click('#journeyBtn')
    await page.waitForSelector('#scripture sup')
    await key('Tab')
    await page.focus('#finishLine [data-break=read]')
    check(await contrast(page.locator('#finishLine [data-break=read]'),'ring')>=3,'guide focus')
    await page.evaluate(()=>localStorage.setItem('selah-terminal.recent',JSON.stringify(['19:2:1','19:3:1','19:4:1','1:1:1'])))
    await page.reload()
    await page.click('#studyMode')
    await page.waitForSelector('#page .line')
    await key('Tab')
    await page.focus('#markRead')
    check(await contrast(page.locator('#markRead'),'ring')>=3,'reader focus')
    check(await contrast(page.locator('#note'),'placeholder')>=4.5,'note placeholder')
    await key('H')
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
    await key('H')
    await page.waitForSelector('#filter')
    for(let i=0;i<4;i++)await key('ArrowDown')
    await page.keyboard.type('genesis')
    assert.equal(await page.locator('#items .result').count(),1)
    await key('Enter')
    check(await page.textContent('#where')==='Genesis 1:1','Enter after filtering')
    assert.deepEqual(issues,[])
  }finally{await page.context().close()}
}
