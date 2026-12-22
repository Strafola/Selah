'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {runInNewContext} = require('node:vm')

test('Old highlights survive on their own in saved data and all three backup formats', () => {
  const context = {COUNTS:[[31]], LIMITS:[[31]], SelahJourney:[{ranges:[]}]}
  for (const file of ['core','plan']) {
    runInNewContext(readFileSync(join(__dirname,'../app',file+'.js'),'utf8'),context)
  }
  const {Selah,SelahPlan} = context
  const marks = {'1:1:1':{highlight:'Green'}}
  const progress = {scene:0,chapters:{}}
  assert.equal(Selah.colors.includes('Green'),false)
  assert.equal(Selah.cleanMarks(marks)['1:1:1'].highlight,'Coral')
  for (const selah of [1,2,3]) {
    const backup = {selah,marks,progress,passages:[]}
    const merged = SelahPlan.mergeBackup(backup,{},progress)
    assert.equal(merged.marks['1:1:1'].highlight,'Coral')
    assert.equal(Selah.cleanMarks(merged.marks)['1:1:1'].highlight,'Coral')
  }
  assert.equal(marks['1:1:1'].highlight,'Green')
})
