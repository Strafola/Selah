'use strict'
const assert = require('node:assert/strict')

module.exports = async source => {
  const page = await source.context().browser().newPage({offline:true,viewport:{width:1366,height:800}})
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror',error=>errors.push(error.message))
  const key = name=>page.keyboard.press(name)
  const at = async ref=>assert.equal(await page.textContent('#where'),ref)
  const bar = page.locator('#commands')
  const close = async()=>{
    await key('Escape')
    await page.waitForSelector('#dialog[open]',{state:'detached'})
  }

  try {
    await page.goto(source.url().split('#')[0])
    await page.waitForSelector('#promisesPaper')
    await key('Alt+g')
    assert.ok(await page.isHidden('#dialog'))
    await page.click('#studyMode')
    await page.waitForSelector('#page .chosen')
    assert.ok(await bar.isHidden())

    // Shortcuts are active even with the hints turned off.
    await key('Alt+g')
    await page.fill('#jumpBox','Mark 1:1')
    await key('Enter')
    await at('Mark 1:1')
    await key('PageDown')
    await at('Mark 2:1')
    await key('PageUp')
    await at('Mark 1:1')
    await key('Alt+s')
    assert.equal(await page.inputValue('#scope'),'all')
    await page.fill('#q','love')
    await key('Alt+m')
    await key('PageDown')
    assert.equal(await page.inputValue('#q'),'love')
    await at('Mark 1:1')
    await close()

    await key('Alt+b')
    await page.waitForFunction(()=>document.getElementById('mark').textContent==='Bookmarked')
    await key('m')
    await page.waitForFunction(()=>document.getElementById('mark').textContent==='Bookmark')
    await key('Alt+h')
    await page.waitForSelector('#dialog[open][data-kind=color]')
    await key('1')
    await page.waitForSelector('#colorBtn[data-color="Yellow"]')
    await key('Alt+n')
    await page.waitForSelector('#note:focus')
    await page.keyboard.type('b m c i [ ] /')
    await key('Alt+b')
    await key('Alt+g')
    await key('PageDown')
    assert.equal(await page.inputValue('#note'),'b m c i [ ] /')
    assert.equal(await page.textContent('#mark'),'Bookmark')
    assert.ok(await page.isHidden('#dialog'))
    await at('Mark 1:1')
    await key('Escape')

    const units=page.getByRole('radiogroup',{name:'How much to show'})
    assert.deepEqual(await units.locator('label').allTextContents(),['Whole Chapter','One section'])
    const slider=()=>units.evaluate(async el=>{
      await Promise.all(el.getAnimations({subtree:true}).map(a=>a.finished))
      const style=getComputedStyle(el,'::before')
      const shift=new DOMMatrixReadOnly(style.transform==='none'?undefined:style.transform).m41
      return {position:Math.round(shift/parseFloat(style.width)),duration:parseFloat(style.transitionDuration)}
    })
    await page.focus('#readingUnit input:checked')
    assert.equal((await slider()).position,0)
    await key('ArrowRight')
    assert.ok(await page.isChecked('#readingUnit [value=section]'))
    const selected=await slider()
    assert.equal(selected.position,1)
    assert.ok(selected.duration>0)
    await page.emulateMedia({reducedMotion:'reduce'})
    await key('ArrowLeft')
    assert.ok(await page.isChecked('#readingUnit [value=chapter]'))
    assert.deepEqual(await slider(),{position:0,duration:0})
    await page.emulateMedia({reducedMotion:'no-preference'})
    await page.click('#readingUnit [value=section]')
    await key('PageDown')
    await at('Mark 1:9')
    await key('[')
    await at('Mark 1:1')
    for(const shortcut of ['Alt+m','Control+p']){
      await key(shortcut)
      await page.waitForSelector('#dialog[open][data-kind=menu]')
      await close()
    }

    await key('?')
    await page.check('#keyboardMode')
    const helpKeys=await page.locator('#helpKeys kbd').allTextContents()
    for(const hint of ['Alt+G','Alt+S','PageUp','PageDown','Alt+B','Alt+H','Alt+N','Alt+M']){
      assert.ok(helpKeys.includes(hint),'Shortcut in Help: '+hint)
    }
    await close()
    await bar.waitFor()
    await key('Alt+s')
    await page.waitForSelector('#q')
    await close()
    const actions = ['goto','search','prev','next','mark','color','note','menu']
    const shortcuts = ['Alt+G','Alt+S','PageUp','PageDown','Alt+B','Alt+H','Alt+N','Alt+M']
    const caps = bar.locator('button:visible kbd')
    assert.deepEqual(await caps.evaluateAll(nodes=>nodes.map(k=>k.closest('button').getAttribute('aria-keyshortcuts'))),shortcuts)
    assert.deepEqual(await caps.allTextContents(),shortcuts.map(k=>({PageUp:'PgUp',PageDown:'PgDn'})[k]||k))
    for (const width of [1366,1280,1024,768,580,420,320]) {
      await page.setViewportSize({width,height:720})
      const layout = await bar.evaluate((el,actions)=>{
        const buttons = [...el.querySelectorAll('button')].filter(b=>b.offsetWidth)
        const boxes = buttons.map(b=>b.getBoundingClientRect())
        const keys = buttons.filter(b=>actions.includes(b.dataset.cmd)).map(b=>b.querySelector('kbd'))
        return {
          fits:el.scrollWidth<=el.clientWidth+1 && boxes.every((a,i)=>
            a.left>=0 && a.right<=innerWidth && buttons[i].scrollWidth<=buttons[i].clientWidth+1 &&
            boxes.slice(i+1).every(b=>a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top)),
          actions:buttons.map(b=>b.dataset.cmd),
          aligned:boxes.every(r=>Math.abs(r.y-boxes[0].y)<1 && Math.abs(r.height-boxes[0].height)<1),
          keycaps:keys.every(k=>{
            if(!k?.offsetWidth || !k.textContent.trim())return false
            const cap=k.getBoundingClientRect(),button=k.closest('button').getBoundingClientRect()
            return Math.abs(cap.top+cap.height/2-button.top-button.height/2)<=1
              && getComputedStyle(k).backgroundColor!=='rgba(0, 0, 0, 0)'
          })
        }
      },actions)
      assert.ok(layout.fits,'Shortcut buttons fit at '+width+'px')
      if(width>=1280){
        assert.deepEqual(layout.actions,actions)
        assert.ok(layout.aligned && layout.keycaps,'Aligned keycaps at '+width+'px')
      }
    }
    assert.deepEqual(errors,[])
  } finally {await page.context().close()}
}
