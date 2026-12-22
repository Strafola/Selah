'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {runInNewContext} = require('node:vm')

test('Old highlights survive on their own in saved data and all backup formats', () => {
  const context = {COUNTS:[[31]], LIMITS:[[31]]}
  for (const file of ['core','plan']) {
    runInNewContext(readFileSync(join(__dirname,'../app',file+'.js'),'utf8'),context)
  }
  const {Selah,SelahPlan} = context
  const marks = {'1:1:1':{highlight:'Green'}}
  const plan = SelahPlan.restore()
  assert.equal(Selah.colors.includes('Green'),false)
  assert.equal(Selah.cleanMarks(marks)['1:1:1'].highlight,'Coral')
  const progress = {scene:0,chapters:{}}
  for (const backup of [
    {selah:1,marks}, {selah:2,marks,progress}, {selah:3,marks,progress,passages:[]},
    {selah:4,marks,progress:{...progress,guide:'luke-1',step:0,wholeStudy:true},passages:[]},
    SelahPlan.backup(marks,plan)
  ]) {
    const merged = SelahPlan.mergeBackup(backup,{},plan)
    assert.equal(merged.marks['1:1:1'].highlight,'Coral')
    assert.equal(Selah.cleanMarks(merged.marks)['1:1:1'].highlight,'Coral')
  }
  assert.equal(marks['1:1:1'].highlight,'Green')
})
