'use strict'
const assert=require('node:assert/strict')

module.exports=async source=>{
  const page=await source.context().browser().newPage({viewport:{width:1000,height:700},offline:true})
  page.setDefaultTimeout(6000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url())})
  const input=page.locator('#q'),scope=page.locator('#scope'),chapter=page.locator('#searchChapter')
  const results=page.locator('#results .result')
  async function search(text){
    await input.fill(text)
    await input.press('Enter')
  }
  async function checkScope(test){
    const ids=await results.evaluateAll(list=>list.map(el=>el.dataset.id))
    assert.ok(ids.length>0 && ids.every(test),ids.join(', '))
  }
  try{
    // Reproduce the reported location and edition, with no existing profile.
    await page.addInitScript(()=>localStorage.setItem('selah-terminal.version','"BSB"'))
    await page.goto(source.url().split('#')[0]+'#44-1-1')
    await page.waitForSelector('#page .chosen [data-edition=BSB]')
    await page.click('header [data-cmd=search]')
    assert.equal(await page.textContent('#title'),'Search BSB')
    assert.equal(await scope.inputValue(),'all')
    assert.ok(await chapter.isHidden())
    assert.deepEqual(await scope.locator('optgroup option').evaluateAll(list=>list.map(el=>+el.value)),
      Array.from({length:66},(_,i)=>i+1))
    assert.match(await scope.locator('[value=here]').innerText(),/Acts 1/)
    await scope.selectOption('44')
    assert.equal(await chapter.locator('option').count(),29)
    for(const width of [1366,1000,700,420,320]){
      await page.setViewportSize({width,height:700})
      assert.ok(await page.locator('#findForm').evaluate(form=>{
        const boxes=[...form.querySelectorAll('input,select,button')].map(el=>el.getBoundingClientRect())
        return form.scrollWidth<=form.clientWidth+1 && boxes.every((r,i)=>
          r.height>0 && r.left>=0 && r.right<=innerWidth && boxes.slice(i+1).every(s=>
            s.top>=r.bottom || s.bottom<=r.top || s.left>=r.right || s.right<=r.left))
      }),'Search controls fit at '+width+'px')
    }
    await page.setViewportSize({width:1000,height:700})
    await search('Lord')
    await checkScope(id=>id.startsWith('44:'))
    await page.locator('#results [data-cmd=results]').first().click()
    assert.ok(await results.first().evaluate(el=>el===document.activeElement))
    await checkScope(id=>id.startsWith('44:'))

    // A new scope, chapter or query must not leave unrelated hits on screen.
    await chapter.selectOption('2')
    assert.equal(await results.count(),0)
    await search('Lord')
    await checkScope(id=>id.startsWith('44:2:'))
    await scope.selectOption('43')
    assert.equal(await results.count(),0)
    assert.equal(await chapter.inputValue(),'0')
    assert.equal(await chapter.locator('option').count(),22)
    await chapter.selectOption('3')
    await search('God')
    await checkScope(id=>id.startsWith('43:3:'))
    await input.fill('nothingmatchesxyz')
    assert.equal(await results.count(),0)
    await input.press('Enter')
    assert.match(await page.textContent('#results'),/No matching verses/)

    await scope.selectOption('ot')
    assert.ok(await chapter.isHidden())
    await search('God')
    await checkScope(id=>Number(id.split(':')[0])<=39)
    await scope.selectOption('nt')
    await search('God')
    await checkScope(id=>Number(id.split(':')[0])>=40)
    await scope.selectOption('here')
    await search('Lord')
    await checkScope(id=>id.startsWith('44:1:'))
    await input.press('ArrowDown')
    await page.keyboard.press('ArrowDown')
    assert.ok(await results.nth(1).evaluate(el=>el===document.activeElement))
    const picked=(await results.nth(1).locator('b').textContent()).split(' · ')[0]
    await page.keyboard.press('Enter')
    assert.equal(await page.textContent('#where'),picked)
    await page.keyboard.press('Control+f')
    assert.equal(await scope.inputValue(),'here')
    await search('Lord')
    assert.ok(await input.isHidden())
    await page.keyboard.press('n')
    assert.notEqual(await page.textContent('#where'),picked)

    // A chapter and verse without a book use the book chosen in the form.
    await page.keyboard.press('/')
    await scope.selectOption('43')
    await search('3:16')
    assert.equal(await page.textContent('#where'),'John 3:16')
    assert.deepEqual(errors,[])
  }finally{await page.context().close()}
}
