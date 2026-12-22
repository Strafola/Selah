'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const vm = require('node:vm')

test('The full Markdown source of What Jesus promises matches the supplied paper', () => {
  const Selah = {}
  vm.runInNewContext(readFileSync(join(__dirname,'../app/paper.js'),'utf8'),{Selah})
  // Digest of the original UTF-8 attachment, including the final newline.
  assert.equal(createHash('sha256').update(Selah.paperText).digest('hex'),
    '522b228bb6af4112a9b1c3e8d12d2b26b0b502af4ab03f083b96fb985c5418f5')
})
