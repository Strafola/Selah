'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const vm = require('node:vm')

test('The full Markdown source of What Jesus promises preserves the paper with its revised serpent references', () => {
  const Selah = {}
  vm.runInNewContext(readFileSync(join(__dirname,'../app/paper.js'),'utf8'),{Selah})
  // Digest after adding Revelation 12:9 and 20:2, including the final newline.
  assert.equal(createHash('sha256').update(Selah.paperText).digest('hex'),
    '580381247fa5e259e13a82e3a2c90b670e3633da5ba5374b8ec48dd9684d2cfe')
})
