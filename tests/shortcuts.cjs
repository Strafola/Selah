'use strict'
const assert = require('node:assert/strict')

module.exports = async source => {
  const page = await source.context().browser().newPage({offline:true,viewport:{width:1366,height:800}})
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror',error=>errors.push(error.message))
  const key = name=>page.keyboard.press(name)
  const hold = async name=>{
    await page.keyboard.down(name)
    await page.keyboard.down(name)
    await page.keyboard.up(name)
  }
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
    await hold('b')
    await page.waitForSelector('#page .chosen')
    assert.ok(await bar.isHidden())

    // Don't intercept browser commands or the Windows tray shortcut.
    const swallowed=await page.evaluate(()=>{
      const combinations=['g','f','s','p'].map(key=>({key,ctrlKey:true,shiftKey:true}))
      combinations.push({key:'PageUp',shiftKey:true},{key:'PageDown',shiftKey:true},{key:'s',ctrlKey:true,altKey:true},{key:'g',ctrlKey:true,metaKey:true})
      return combinations.filter(init=>!document.body.dispatchEvent(
        new KeyboardEvent('keydown',{...init,bubbles:true,cancelable:true})))
    })
    assert.deepEqual(swallowed,[])
    assert.ok(await page.isHidden('#dialog'))

    // Shortcuts are active even with the hints turned off.
    await key('g')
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
    await hold('m')
    await page.waitForFunction(()=>document.getElementById('mark').textContent==='Bookmark')
    // Two discrete presses queued before storage responds must cancel out.
    await page.evaluate(async()=>{
      for(const key of ['c','c','m','m'])
        document.body.dispatchEvent(new KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}))
      await navigator.locks.request('selah.study',()=>{})
    })
    assert.equal(await page.getAttribute('#page .chosen','data-color'),'')
    assert.equal(await page.textContent('#mark'),'Bookmark')
    // Point at a different verse while the selected one is offscreen.
    const picker=page.locator('#highlightPicker')
    const verse=n=>'#page .line[data-id="'+n+'"]'
    const word=n=>page.locator(verse(n)+' [data-word]').first()
    const color=(n,name)=>page.waitForSelector(verse(n)+'[data-color="'+name+'"]')
    const scroll=()=>page.locator('#page').evaluate(el=>el.scrollTop)
    await word(1).click()
    await page.focus('#voiceVolume')
    await word(10).hover()
    const top=await scroll()
    assert.ok(top>0)
    await color(10,'')
    const pane=page.locator('#page')
    const before=await pane.boundingBox()
    await key('Alt+h')
    await color(10,'Yellow')
    assert.ok(await picker.isHidden())
    assert.deepEqual(await pane.boundingBox(),before)
    assert.ok(await page.isHidden('#dialog'))
    await key('Escape')
    await color(10,'Yellow')
    await word(12).hover()
    await hold('c')
    await color(12,'Yellow')
    assert.ok(await picker.isHidden())
    await key('c')
    await color(12,'')
    await key('3')
    await color(12,'Blue')

    // The mouse and keyboard share the last color without changing the gold word.
    await word(8).hover()
    const pen=page.locator('.versePen[data-id="8"]')
    await pen.click()
    await color(8,'Blue')
    await pen.click()
    await color(8,'')
    await key('c')
    await color(8,'Blue')
    await word(10).hover()
    await key('c')
    await color(10,'')
    await key('c')
    await color(10,'Blue')
    await page.click('#colorBtn')
    assert.equal(await page.textContent('#highlightRef'),'Mark 1:10')
    await picker.locator('[data-id=Coral]').click()
    await color(10,'Coral')
    await color(8,'Blue')
    await color(1,'')
    await at('Mark 1:1')
    assert.equal(await scroll(),top)
    assert.equal(await word(1).getAttribute('aria-current'),'location')

    // With no verse under the mouse the shortcut uses the selected verse.
    await page.mouse.move(1,1)
    await page.reload()
    await page.waitForSelector('#page .chosen [aria-current=location]')
    await color(10,'Coral')
    await key('Alt+h')
    await color(1,'Coral')
    await key('0')
    await color(1,'')

    // Arrow keys and keyboard focus take precedence over a stationary pointer.
    await word(4).hover()
    await key('ArrowDown')
    await at('Mark 1:2')
    await key('c')
    await color(2,'Coral')
    await color(4,'')
    await key('0')
    await color(2,'')
    await page.focus(verse(3))
    await key('c')
    await color(3,'Coral')
    await color(2,'')
    await key('Home')
    await at('Mark 1:1')
    await word(5).hover()
    for(const [i,name] of ['Yellow','Coral','Blue','Purple','Pink','Orange'].entries()){
      await key(String(i+1))
      await color(5,name)
      assert.ok(await picker.isHidden())
    }
    await key('ArrowDown')
    await page.click('#colorBtn')
    assert.equal(await page.textContent('#highlightRef'),'Mark 1:2')
    await key('Escape')
    await key('Home')
    await word(5).hover()
    await key('0')
    await color(5,'')

    // Opening the palette is optional. Moving to its buttons keeps the target.
    await page.click('#colorBtn')
    await picker.waitFor()
    const colors=await page.locator('#highlightColors').boundingBox()
    assert.ok(colors.y+colors.height<=before.y)
    assert.equal(await page.textContent('#highlightRef'),'Mark 1:1')
    await key('Escape')
    await picker.waitFor({state:'hidden'})
    await color(1,'')
    await page.click('#highlightBtn')
    await color(1,'Orange')
    await page.click('#highlightBtn')
    await color(1,'')
    await page.click('#colorBtn')
    await picker.locator('[data-cmd=paint][data-id=Blue]').click()
    await color(1,'Blue')
    await page.click('#colorBtn')
    await key('1')
    await color(1,'Yellow')
    await page.click('#colorBtn')
    await key('ArrowRight')
    await key('Enter')
    await color(1,'Coral')
    await page.click('#colorBtn')
    await picker.locator('#eraseHighlight').click()
    await color(1,'')
    await page.click('#colorBtn')
    await picker.locator('.swatch').first().focus()
    await key('Shift+Tab')
    await picker.waitFor({state:'hidden'})
    assert.ok(await page.isVisible('#text .caption [data-cmd=next]:focus'))
    await page.click('#highlightBtn')
    await color(1,'Coral')
    await page.click('#highlightBtn')
    await color(1,'')
    await page.click('#clearWord')
    await key('Shift+C')
    await page.waitForSelector('#savedTabs [data-tab=highlights][aria-pressed=true]')
    await close()
    await key('Alt+n')
    await page.waitForSelector('#note:focus')
    await key('Escape')
    await key('i')
    await page.waitForSelector('#note:focus')
    await word(2).hover()
    const note='b m c i [ ] / g o 0123456'
    await page.keyboard.type(note)
    await key('Alt+h')
    await color(2,'')
    assert.ok(await picker.isHidden())
    await key('Alt+b')
    await key('Alt+g')
    await key('PageDown')
    assert.equal(await page.inputValue('#note'),note)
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
    for(const shortcut of ['o','Alt+m','Control+p']){
      await key(shortcut)
      await page.waitForSelector('#dialog[open][data-kind=menu]')
      await close()
    }

    await key('?')
    await page.check('#keyboardMode')
    const shortcuts = ['g','/','PageUp','PageDown','m','c','i','o']
    const aliases = ['Alt+G','Alt+S','','','Alt+B','Alt+H','Alt+N','Alt+M']
    const helpKeys=await page.locator('#helpKeys kbd').allTextContents()
    assert.equal(new Set(helpKeys).size,helpKeys.length,'No duplicate shortcuts in Help')
    assert.match(await page.locator('.helpEntry[data-topic=highlight]').innerText(),/point.*verse.*1–6/is)
    for(const hint of [...shortcuts,'Shift+M','Shift+C','Shift+I','Shift+H']){
      assert.ok(helpKeys.includes(hint),'Shortcut in Help: '+hint)
    }
    // One-key actions can be switched off independently of showing keyboard hints.
    await page.uncheck('#singleKeys')
    await close()
    await page.reload()
    await page.waitForSelector('#page .chosen')
    assert.deepEqual(await bar.locator('button:visible kbd').allTextContents(),
      ['Alt+G','Alt+S','PgUp','PgDn','Alt+B','Alt+H','Alt+N','Alt+M'])
    for(const k of ['b','g','/','c','1','m','o','i','Shift+C','?'])await key(k)
    assert.ok(await page.isVisible('#page .chosen'))
    assert.ok(await page.isHidden('#dialog'))
    await color(1,'')
    assert.equal(await page.textContent('#mark'),'Bookmark')
    await key('Alt+g')
    await page.waitForSelector('#jumpBox')
    await close()
    await page.click('#openHelp')
    assert.equal(await page.isChecked('#singleKeys'),false)
    await page.check('#singleKeys')
    await close()
    await bar.waitFor()
    await key('/')
    await page.waitForSelector('#q')
    await close()
    const actions = ['goto','search','prev','next','mark','color','note','menu']
    const caps = bar.locator('button:visible kbd')
    const bindings=await caps.evaluateAll(nodes=>nodes.map(k=>k.closest('button').getAttribute('aria-keyshortcuts').split(' ')))
    assert.deepEqual(bindings.map(keys=>keys[0]),shortcuts)
    assert.equal(new Set(bindings.flat()).size,bindings.flat().length,'No repeated shortcuts')
    aliases.forEach((alias,i)=>{if(alias)assert.ok(bindings[i].includes(alias),alias)})
    assert.deepEqual(await caps.allTextContents(),shortcuts.map(k=>({PageUp:'PgUp',PageDown:'PgDn'})[k]||k))
    for (const width of [1366,1280,1024,768,580,420,320]) {
      await page.setViewportSize({width,height:720})
      const pensFit=await page.locator('#page .verseRow').evaluateAll(rows=>rows.length>0 && rows.every(row=>{
        const pen=row.querySelector('.versePen').getBoundingClientRect()
        const pane=row.closest('#page').getBoundingClientRect()
        return pen.width>0 && pen.right<=pane.right &&
          [...row.querySelectorAll('.phrase')].every(text=>text.getBoundingClientRect().right<=pen.left)
      }))
      assert.ok(pensFit,'Highlight pens fit beside the verses at '+width+'px')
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
