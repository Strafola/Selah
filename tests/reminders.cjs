'use strict'
const assert = require('node:assert/strict')

module.exports = async source => {
  const page = await source.context().browser().newPage({offline:true,viewport:{width:1050,height:740}})
  const errors = []
  page.setDefaultTimeout(5500)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',r=>{ if (/^https?:/.test(r.url())) errors.push(r.url()) })
  await page.addInitScript(()=>{
    window.now = Number(sessionStorage.now) || Date.now()
    Date.now = () => window.now
    // Observe real oscillators, including their audio context and onset times.
    window.notes = []
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function(when) {
      window.notes.push([this.frequency.value,when,this.context.state])
      return start.call(this,when)
    }
    window.messages = []
    window.chrome ??= {}
    window.chrome.webview = {postMessage:cmd=>{if (!cmd.startsWith('voice-prepare')) window.messages.push(cmd)}}
  })
  const click = selector => page.click(selector)
  const action = name => click('#timerControls [data-break="'+name+'"]')
  const advance = seconds => page.evaluate(seconds=>{
    sessionStorage.now = window.now += seconds*1000
    window.dispatchEvent(new Event('focus'))
  },seconds)
  const mode = () => page.getAttribute('#reminders','data-mode')
  const tones = () => page.evaluate(()=>window.notes.length)
  const remaining = () => page.evaluate(()=>JSON.parse(localStorage['selah.timer.v1']).due-Date.now())
  try {
    await page.goto(source.url().split('#')[0])
    await click('#readerReminders')
    assert.equal(await mode(),'off')
    assert.equal(await page.isChecked('#alert'),false)
    assert.equal(await page.isChecked('#chime'),true)
    await page.focus('#chime')
    await page.keyboard.press('Tab')
    assert.ok(await page.locator('#previewChime:focus-visible').isVisible())
    await page.keyboard.press('Enter')
    await page.waitForFunction(()=>window.notes.length===2)
    const notes = await page.evaluate(()=>window.notes)
    assert.ok(notes.every(([hz,,state])=>hz>250 && hz<800 && state==='running'))
    assert.ok(notes[1][1]-notes[0][1]>.1 && notes[1][1]-notes[0][1]<.4)
    assert.equal(await mode(),'off')
    await page.fill('#minutes','0')
    await action('start')
    assert.equal(await mode(),'off')
    await page.fill('#minutes','1')
    await page.press('#minutes','Enter')
    await advance(20)
    await action('pause')
    await advance(300)
    assert.equal(await mode(),'paused')
    assert.equal(await tones(),2)
    await action('resume')
    assert.equal(await remaining(),40000)
    await click('#learnClose')
    await advance(40)
    assert.match(await page.title(),/Break ready/)
    await advance(5)
    assert.equal(await tones(),4)
    assert.deepEqual(await page.evaluate(()=>window.messages),[])
    await click('#readerReminders')
    await action('snooze')
    assert.equal(await remaining(),300000)
    await click('#learnClose')
    await click('#shelf')
    await page.waitForSelector('#shelfBooks .spine')
    await advance(300)
    assert.equal(await mode(),'due')
    assert.equal(await tones(),6)
    assert.match(await page.textContent('#readerReminders'),/Reading ready/)
    await click('#studyMode')
    await page.waitForSelector('#page .chosen')
    await click('#markRead')
    assert.equal(await remaining(),60000)
    await click('#readerReminders')
    await page.uncheck('#chime')
    await click('#learnClose')
    await advance(60)
    assert.match(await page.title(),/Reading ready/)
    assert.equal(await tones(),6)
    await click('#readerReminders')
    await action('stop')
    await page.reload()
    await click('#readerReminders')
    assert.equal(await page.isChecked('#chime'),false)
    await page.check('#chime')
    await page.check('#alert')
    await action('start')
    await click('#learnClose')
    // Pretend the reader lost focus and missed multiple ticks while minimized.
    await page.evaluate(()=>{ document.hasFocus = () => false })
    await advance(90)
    await advance(4)
    assert.deepEqual(await page.evaluate(()=>window.messages),['remind'])
    assert.equal(await tones(),2)
    await page.reload()
    await click('#readerReminders')
    assert.equal(await mode(),'due')
    assert.equal(await tones(),0)
    await action('stop')
    await advance(120)
    assert.equal(await mode(),'off')
    assert.equal(await tones(),0)

    // Upgrades keep an already-running timer quiet. An audio device failure
    // still leaves the visual deadline and the timer controls working.
    await page.evaluate(()=>{
      localStorage.removeItem('selah.breaks.chime')
      localStorage['selah.timer.v1'] = JSON.stringify({due:Date.now()+60000})
    })
    await page.reload()
    await click('#readerReminders')
    assert.equal(await page.isChecked('#chime'),false)
    await page.evaluate(()=>{ window.AudioContext = class { constructor(){ throw Error('No audio device') } } })
    await page.check('#chime')
    await advance(60)
    assert.equal(await mode(),'due')
    assert.equal(await tones(),0)
    await action('snooze')
    assert.equal(await remaining(),300000)
    assert.deepEqual(errors,[])
  } finally { await page.context().close() }
  await checkSharedAlerts(source)
}

async function checkSharedAlerts(source) {
  const context = await source.context().browser().newContext({offline:true})
  context.setDefaultTimeout(5500)
  try {
    await context.addInitScript(()=>{
      window.now = 1700000000000
      Date.now = () => window.now
      document.hasFocus = () => false
      window.alerts = 0
      window.Notification = class {
        static permission = 'granted'
        constructor() { window.alerts++ }
      }
    })
    const first = await context.newPage(), second = await context.newPage()
    for (const tab of [first,second]) {
      await tab.goto(source.url().split('#')[0])
      await tab.click('#readerReminders')
    }
    await second.uncheck('#chime')
    for (const enabled of [true,false]) {
      await second.fill('#minutes','1')
      await second.setChecked('#alert',enabled)
      await second.click('[data-break=start]')
      await first.waitForSelector('#reminders[data-mode=running]')
      assert.equal(await first.isChecked('#alert'),enabled)
      assert.match(await first.textContent('#timerHelp'),enabled ? /Desktop alerts on/ : /Desktop alerts off/)
      // The tab that didn't start the timer gets to the deadline first.
      for (const tab of [first,second]) await tab.evaluate(()=>{
        window.alerts = 0
        window.now += 60000
        window.dispatchEvent(new Event('focus'))
      })
      assert.equal(await first.evaluate(()=>window.alerts),Number(enabled))
      assert.equal(await second.evaluate(()=>window.alerts),0)
      await second.click('[data-break=stop]')
      await first.waitForSelector('#reminders[data-mode=off]')
    }
  } finally { await context.close() }
}
