'use strict'
const assert = require('node:assert/strict')

module.exports = async source => {
  const page=await source.context().browser().newPage({viewport:{width:1000,height:700}})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())})
  const tab=page.locator('#modes #studyMode + #shelf')
  const shelf=page.locator('#bookshelf')
  const search=shelf.locator('#shelfSearch')
  const filter=shelf.locator('#shelfFilter')
  const spine=b=>shelf.locator('button.spine[data-book="'+b+'"]')
  const visibleBooks=()=>shelf.locator('button.spine:visible').evaluateAll(nodes=>nodes.map(el=>Number(el.dataset.book)))
  const fill=b=>spine(b).evaluate(el=>parseFloat(getComputedStyle(el).getPropertyValue('--fill')))
  const checkShelf=async total=>{
    await shelf.waitFor()
    assert.equal(await tab.getAttribute('aria-pressed'),'true')
    assert.equal(await page.locator('#modes [aria-pressed=true]').count(),1)
    assert.equal(await page.locator('dialog[open]').count(),0)
    assert.equal((await shelf.locator('#shelfTotal').innerText()).trim(),total+' of 1,189 chapters read')
  }
  const markTip=async()=>{
    await page.waitForSelector('#helpTip.visible')
    assert.match((await page.innerText('#helpTip')).replace(/\s+/g,' '),/Mark.*7 of 16 chapters read/i)
  }
  try{
    await page.goto(source.url().split('#')[0])
    await page.click('#studyMode')
    await page.waitForSelector('#page .line')
    const headings=await page.locator('#bookList h3').allTextContents()
    assert.equal(headings.length,10)
    assert.equal((await tab.innerText()).trim(),'Bookshelf')
    await tab.click()
    await checkShelf(0)
    await page.reload()
    await checkShelf(0)
    assert.deepEqual(await shelf.locator('.shelfGroup h3').allTextContents(),headings)
    assert.deepEqual(await shelf.locator('.shelfGroup').evaluateAll(groups=>groups.map(g=>g.querySelectorAll('.spine').length)),
      [5,12,5,5,12,4,1,13,8,1])
    const books=Array.from({length:66},(_,i)=>i+1)
    assert.deepEqual(await visibleBooks(),books)
    assert.doesNotMatch(await shelf.innerText(),/streak|missed days/i)
    assert.ok(await shelf.evaluate(el=>{
      const r=el.getBoundingClientRect()
      return r.x>=0 && r.y>=0 && r.right<=innerWidth && r.bottom<=innerHeight &&
        el.scrollWidth<=el.clientWidth+1 && el.scrollHeight>el.clientHeight
    }),'The shelf should scroll vertically inside the window')
    for(const width of [360,420,700,1000,1366]){
      await page.setViewportSize({width,height:700})
      const reader=await page.locator('#studyMode').boundingBox(),shelfTab=await tab.boundingBox()
      assert.ok(shelfTab.x>=reader.x+reader.width-1 && Math.abs(reader.y-shelfTab.y)<1 &&
        shelfTab.x+shelfTab.width<=width,'Bookshelf stays right of Bible reader at '+width+'px')
      assert.ok(await shelf.evaluate(el=>{
        return el.scrollWidth<=el.clientWidth+1 &&
          [...el.querySelectorAll('.spine,.spine span')].every(label=>
            getComputedStyle(label).writingMode==='horizontal-tb' &&
            label.scrollWidth<=label.clientWidth+1 && label.scrollHeight<=label.clientHeight+1)
      }),'Book titles and counts fit at '+width+'px')
    }
    await page.setViewportSize({width:1000,height:700})
    await spine(65).focus()
    await page.keyboard.press('Tab')
    await page.waitForSelector('#helpTip.visible')
    assert.match(await page.innerText('#helpTip'),/Revelation.*0 of 22 chapters read/i)
    const last=await spine(66).boundingBox()
    assert.ok(last.y>=0 && last.y+last.height<=700)
    await filter.selectOption('old')
    assert.deepEqual(await visibleBooks(),books.slice(0,39))
    await filter.selectOption('new')
    assert.deepEqual(await visibleBooks(),books.slice(39))
    await search.fill('JoHn')
    assert.deepEqual(await visibleBooks(),[43,62,63,64])
    await search.fill('no match')
    assert.deepEqual(await visibleBooks(),[])
    await shelf.locator('#showBooks').click()
    assert.equal(await search.inputValue(),'')
    assert.equal(await filter.inputValue(),'all')
    assert.deepEqual(await visibleBooks(),books)
    await page.click('#studyMode')
    await shelf.waitFor({state:'hidden'})

    // Seven complete chapters out of order, one partial chapter, and all of Jude.
    await page.evaluate(()=>{
      const {plan,save}=Selah.progress
      const complete=(b,c)=>[b,c,1,Selah.length(b,c)]
      SelahPlan.mark(plan,[[2,1,1,2],[41,1,1,5],[41,1,7,10],complete(65,1),
        ...Array.from({length:7},(_,i)=>complete(41,i+2))])
      save()
    })
    await tab.click()
    await checkShelf(8)
    await filter.selectOption('started')
    assert.deepEqual(await visibleBooks(),[2,41])
    await filter.selectOption('finished')
    assert.deepEqual(await visibleBooks(),[65])
    await filter.selectOption('unread')
    assert.deepEqual(await visibleBooks(),books.filter(b=>![2,41,65].includes(b)))
    await filter.selectOption('all')
    assert.equal(await fill(1),0)
    assert.ok(Math.abs(await fill(41)-43.75)<0.5)
    assert.equal(await spine(41).locator('.bookPlace').innerText(),'Continue at 1:6')
    assert.equal(await spine(41).locator('.bookCount').innerText(),'7 / 16')
    assert.equal(await fill(65),100)
    assert.match(await spine(65).textContent(),/✓/)
    const badge=await spine(65).locator('.doneMark').evaluate(el=>getComputedStyle(el).backgroundColor)
    const track=b=>spine(b).locator('.bookTrack').evaluate(el=>getComputedStyle(el,'::before').backgroundColor)
    assert.equal(await track(65),badge)
    assert.notEqual(await track(41),badge)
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
    assert.equal(await page.getAttribute('#studyMode','aria-pressed'),'true')
    assert.equal(await page.textContent('#where'),'Mark 1:6')
    await page.click('#markRead')
    await page.keyboard.press('b')
    await checkShelf(9)
    await search.fill('Genesis')
    await search.press('Enter')
    await shelf.waitFor({state:'hidden'})
    assert.equal(await page.textContent('#where'),'Genesis 1:1')
    assert.deepEqual(errors,[])
  }finally{await page.context().close()}
}
