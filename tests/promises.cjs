'use strict'
const assert = require('node:assert/strict')

module.exports = async source => {
  const page=await source.context().browser().newPage({
    viewport:{width:1280,height:760},hasTouch:true,colorScheme:'light',offline:true
  })
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',err=>errors.push(err.message))
  page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())})
  const paper=page.locator('#promiseHome #promisesPaper')
  const ref=name=>paper.getByText(name,{exact:true})
  const note=n=>paper.locator('button.paperNote[data-note="'+n+'"]').first()
  const tip=page.locator('#paperTip[role=tooltip]')
  const hide=async()=>{
    await page.mouse.move(1,1)
    await tip.waitFor({state:'hidden'})
  }
  async function checkTip(text){
    await tip.waitFor()
    assert.ok((await tip.textContent()).includes(text),text)
    const box=await tip.boundingBox(), {width,height}=page.viewportSize()
    assert.ok(box.x>=-1 && box.y>=-1 && box.x+box.width<=width+1 && box.y+box.height<=height+1)
  }
  async function checkTheme(light){
    const colors=await paper.locator('p').first().evaluate(p=>{
      const rgb=c=>c.match(/[\d.]+/g).map(Number)
      const luminance=c=>rgb(c).slice(0,3).reduce((sum,v,i)=>{
        const x=v/255
        return sum+[.2126,.7152,.0722][i]*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4)
      },0)
      let bg=p
      while(bg && rgb(getComputedStyle(bg).backgroundColor)[3]===0)bg=bg.parentElement
      return [luminance(getComputedStyle(p).color),luminance(getComputedStyle(bg).backgroundColor)]
    })
    assert.equal(colors[1]>colors[0],light)
    assert.ok((Math.max(...colors)+.05)/(Math.min(...colors)+.05)>=4.5)
    assert.ok(await page.locator('#paperScroll').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    assert.ok(await page.locator('#paperIndex').evaluate(index=>{
      const theme=index.querySelector('#paperTheme').getBoundingClientRect()
      const jump=index.querySelector('#paperJump').getBoundingClientRect()
      if(index.scrollWidth>index.clientWidth+1)return false
      if(jump.width)return jump.top===theme.top && jump.bottom===theme.bottom && jump.right<theme.left
      const textBox=el=>{
        const range=document.createRange()
        range.selectNodeContents(el.firstChild)
        return range.getBoundingClientRect()
      }
      const label=textBox(index.querySelector('label'))
      const link=index.querySelector('#paperLinks button')
      const row=link.getBoundingClientRect()
      return Math.abs(label.left-textBox(link).left)<1 &&
        Math.abs((label.left-row.left)-(row.right-theme.right))<1 &&
        Math.abs(label.top+label.height/2-theme.top-theme.height/2)<=1
    }),'Appearance aligns with the questions and its dropdown')
  }
  async function read(name){
    await paper.waitFor({state:'hidden'})
    await page.waitForSelector('#page .line.chosen')
    assert.equal(await page.textContent('#where'),name)
  }
  async function back(){
    await page.click('#paperContext [data-cmd=promises]')
    await paper.waitFor()
  }
  try{
    await page.goto(source.url().split('#')[0])
    await paper.waitFor()
    assert.equal(await page.inputValue('#paperTheme'),'system')
    assert.ok((await page.locator('#paperTheme').boundingBox()).y+36<=760,'Appearance fits on the opening page')
    await page.click('#aboutBreaks')
    const heading=await page.locator('#infoHeading').boundingBox(),close=await page.locator('#infoClose').boundingBox()
    assert.ok(Math.abs(heading.y+heading.height/2-close.y-close.height/2)<1,'About close button lines up with the title')
    await page.click('#infoClose')
    for(const width of [611,1010]){
      await page.setViewportSize({width,height:760})
      assert.ok(await paper.locator('p').first().evaluate(el=>{
        const range=document.createRange()
        const button=el.querySelector('.paperNote')
        range.selectNodeContents(el)
        range.setEndBefore(button)
        const text=[...range.getClientRects()].filter(r=>r.width>0).at(-1)
        return text.bottom>button.getBoundingClientRect().top
      }),'The opening note stays with its sentence at '+width+'px')
    }
    await page.setViewportSize({width:1280,height:760})
    assert.equal(await paper.locator('h1').textContent(),'What Jesus promises those who believe')
    assert.match(await paper.innerText(),/The wording doesn’t save anyone\. Jesus does\./)
    assert.equal(await paper.locator('table').count(),2)
    assert.equal(await paper.locator('table .paperRef').count(),13)
    assert.deepEqual(await paper.locator('bdi[dir=rtl]').allTextContents(),['תמים','מתן','בית לחם'])
    assert.ok(await paper.locator('bdi').evaluateAll(nodes=>nodes.every(el=>getComputedStyle(el).direction==='rtl')))
    const refs=await paper.locator('.paperRef[data-ref]').allTextContents()
    assert.equal(refs.length,72)
    for(const title of ['Genesis 3','Gospel of John','2 Corinthians 4:4','Matthew 18:22','John 10:28–29']){
      assert.ok(refs.includes(title),title)
    }
    for(let i=1;i<=15;i++)assert.ok(await note(i).isVisible(),'Note '+i)
    assert.equal(await paper.locator('ol li').count(),15)
    assert.equal(await note(16).count(),0)
    await checkTheme(true)
    const questions=page.locator('#paperLinks button')
    assert.equal(await questions.count(),await paper.locator('h1,h2').count())
    const labels=await questions.allTextContents()
    assert.deepEqual(labels.slice(-2),['Will I see God?', 'Notes'])
    assert.deepEqual(await page.locator('#paperJump option').allTextContents(),labels)
    await questions.filter({hasText:'Can I lose it?'}).click()
    assert.ok(await page.locator('#paperScroll').evaluate(el=>el.scrollTop>100))
    const finalSections=['Will I see God?', 'Notes', 'Will I see God?']
    for (const label of finalSections) {
      await questions.filter({hasText:label}).click()
      assert.equal(await page.textContent('#paperLinks [aria-current]'), label)
    }
    await questions.first().click()
    assert.equal(await page.locator('#paperScroll').evaluate(el=>el.scrollTop),0)
    await page.emulateMedia({colorScheme:'dark'})
    await checkTheme(false)
    for(const width of [420,1000]){
      await page.setViewportSize({width,height:700})
      if(width===420){
        for(const label of [...finalSections,'Introduction']){
          await page.selectOption('#paperJump',{label})
          assert.equal(await page.textContent('#paperLinks [aria-current]'),label)
        }
      }
      for(const mode of ['light','dark']){
        await page.selectOption('#paperTheme',mode)
        await checkTheme(mode==='light')
      }
      await note(1).hover()
      await checkTip('Other printings may differ slightly.')
      await hide()
    }
    await note(1).tap()
    await checkTip('Berean Standard Bible')
    await paper.locator('h1').tap()
    await tip.waitFor({state:'hidden'})
    await page.keyboard.press('Tab')
    await note(1).focus()
    await checkTip('Berean Standard Bible')
    await page.keyboard.press('Escape')
    await tip.waitFor({state:'hidden'})
    assert.ok(await paper.isVisible())

    const paragraph=paper.locator('p').filter({hasText:'is Satan. In Genesis 3'})
    assert.equal(await paragraph.locator('.paperNote').count(),0)
    for(const name of ['Revelation 12:9','Revelation 20:2']){
      await paragraph.getByText(name,{exact:true}).click()
      await read(name)
      assert.equal(await page.locator('#paperContext .paperNote').count(),0)
      assert.match(await page.textContent('#page .chosen'),/old serpent.*Devil.*Satan/)
      await back()
    }
    await ref('John 3:16').click()
    await read('John 3:16')
    await page.waitForSelector('#page .chosen [data-edition=AKJV]')
    assert.equal(await page.locator('#readingUnit input:checked').count(),0)
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('selah.progress.v2')).unit),'chapter')
    await back()
    const range=ref('John 10:28–29')
    await range.scrollIntoViewIfNeeded()
    const y=(await range.boundingBox()).y
    await range.click()
    await read('John 10:28')
    assert.deepEqual(await page.locator('#page .line').evaluateAll(rows=>rows.map(row=>+row.dataset.id)),
      [28,29])
    await back()
    assert.ok(Math.abs((await range.boundingBox()).y-y)<4)
    await ref('Hebrews 10:14').click()
    await read('Hebrews 10:14')
    await page.locator('#paperContext .paperNote[data-note="9"]').hover()
    await checkTip('Christ took away sin “fully and everlastingly.”')
    await hide()
    await page.click('#readingUnit [value=section]')
    await page.click('#brand')
    await page.click('#dialog[data-kind=menu] [data-cmd=promises]')
    await paper.waitFor()

    for(const [n,name,destination] of [[3,'Genesis 3:1–5','Genesis 3:1'],[3,'Revelation 12:9','Revelation 12:9'],[4,'John 3:18','John 3:18']]){
      await note(n).hover()
      await tip.waitFor()
      await tip.locator('.paperRef').filter({hasText:name}).click()
      await read(destination)
      assert.equal(await page.locator('#readingUnit input:checked').count(),0)
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('selah.progress.v2')).unit),'section')
      await back()
    }
    assert.deepEqual(errors,[])
  }finally{await page.context().close()}
}
