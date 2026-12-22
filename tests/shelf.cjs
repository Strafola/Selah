'use strict'
const assert = require('node:assert/strict')

module.exports = async source => {
  const page=await source.context().browser().newPage({viewport:{width:1000,height:700}})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())})
  const shelf=page.locator('#dialog[open][data-kind=shelf]')
  const spine=b=>shelf.locator('button.spine[data-book="'+b+'"]')
  const fill=b=>spine(b).evaluate(el=>parseFloat(getComputedStyle(el).getPropertyValue('--fill')))
  const open=async total=>{
    await page.click('#shelf')
    await shelf.waitFor()
    assert.equal((await shelf.locator('#shelfTotal').innerText()).trim(),total+' of 1,189 chapters read')
  }
  const markTip=async()=>{
    await page.waitForSelector('#dialog #helpTip.visible')
    assert.match((await page.innerText('#helpTip')).replace(/\s+/g,' '),/Mark.*7 of 16 chapters read/i)
  }
  try{
    await page.goto(source.url().split('#')[0])
    await page.click('#studyMode')
    await page.waitForSelector('#page .line')
    await open(0)
    const headings=await page.locator('#bookList h3').allTextContents()
    assert.equal(headings.length,10)
    assert.deepEqual(await shelf.locator('.shelfGroup h3').allTextContents(),headings)
    assert.deepEqual(await shelf.locator('.shelfGroup').evaluateAll(groups=>groups.map(g=>g.querySelectorAll('.spine').length)),
      [5,12,5,5,12,4,1,13,8,1])
    assert.deepEqual(await shelf.locator('button.spine').evaluateAll(nodes=>nodes.map(el=>Number(el.dataset.book))),
      Array.from({length:66},(_,i)=>i+1))
    assert.doesNotMatch(await shelf.innerText(),/streak|missed days/i)
    assert.ok(await shelf.evaluate(el=>{
      const r=el.getBoundingClientRect()
      const body=el.querySelector('#content')
      return r.x>=0 && r.y>=0 && r.right<=innerWidth && r.bottom<=innerHeight &&
        body.scrollWidth<=body.clientWidth+1 && body.scrollHeight>body.clientHeight
    }),'The shelf should scroll vertically inside the window')
    for(const width of [420,700,1000,1366]){
      await page.setViewportSize({width,height:700})
      assert.ok(await shelf.evaluate(el=>{
        const body=el.querySelector('#content')
        return body.scrollWidth<=body.clientWidth+1 &&
          [...el.querySelectorAll('.spine span,.spine small')].every(label=>
            label.scrollWidth<=label.clientWidth+1 && label.scrollHeight<=label.clientHeight+1)
      }),'Book titles and counts fit at '+width+'px')
    }
    await page.setViewportSize({width:1000,height:700})
    await spine(65).focus()
    await page.keyboard.press('Tab')
    await page.waitForSelector('#dialog #helpTip.visible')
    assert.match(await page.innerText('#helpTip'),/Revelation.*0 of 22 chapters read/i)
    const last=await spine(66).boundingBox()
    assert.ok(last.y>=0 && last.y+last.height<=700)
    await shelf.locator('[data-cmd=close]').click()

    // Seven complete chapters out of order, one partial chapter, and all of Jude.
    await page.evaluate(()=>{
      const {plan,save}=Selah.progress
      const complete=(b,c)=>[b,c,1,Selah.length(b,c)]
      SelahPlan.mark(plan,[[41,1,1,5],[41,1,7,10],complete(65,1),
        ...Array.from({length:7},(_,i)=>complete(41,i+2))])
      save()
    })
    await open(8)
    assert.equal(await fill(1),0)
    assert.ok(Math.abs(await fill(41)-43.75)<0.5)
    assert.equal(await fill(65),100)
    assert.match(await spine(41).evaluate(el=>getComputedStyle(el).backgroundImage),/linear-gradient\((to top|0deg)/)
    assert.match(await spine(65).textContent(),/✓/)
    assert.doesNotMatch(await spine(41).textContent(),/✓/)
    await spine(41).hover()
    await markTip()
    await page.mouse.move(1,1)
    await page.waitForSelector('#helpTip',{state:'hidden'})
    await spine(40).focus()
    await page.keyboard.press('Tab')
    assert.ok(await spine(41).evaluate(el=>el===document.activeElement && getComputedStyle(el).outlineStyle!=='none'))
    await markTip()
    await page.keyboard.press('Enter')
    await shelf.waitFor({state:'hidden'})
    assert.equal(await page.textContent('#where'),'Mark 1:6')
    await page.click('#markRead')
    await open(9)
    await spine(1).click()
    await shelf.waitFor({state:'hidden'})
    assert.equal(await page.textContent('#where'),'Genesis 1:1')
    assert.deepEqual(errors,[])
  }finally{await page.context().close()}
}
