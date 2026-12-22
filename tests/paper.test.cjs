'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const vm = require('node:vm')

test('What Jesus promises preserves the revised text through the final 15 notes', () => {
  const Selah = {}
  vm.runInNewContext(readFileSync(join(__dirname,'../app/paper.js'),'utf8'),{Selah})
  // Only the final discussion and its note were removed. Include the final newline.
  assert.equal(createHash('sha256').update(Selah.paperText).digest('hex'),
    '7cf22e3c8105ba35e29d78ecc5974de620137c5a9dca28fc69f6faaa366bf5e4')
})
