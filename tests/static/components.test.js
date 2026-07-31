const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')

const { verifyComponents, verifyVisualAssets } = require('../../scripts/verify-miniprogram')

test('shared components expose complete four-file sets', () => {
  const result = verifyComponents(path.resolve(__dirname, '../..'), [
    'state-panel',
    'privacy-card',
    'bottom-nav',
    'companion-card',
    'stage-path'
  ])

  assert.equal(result.ok, true, result.errors.join('\n'))
})

test('visual assets ship with alpha, bounded dimensions and a small package budget', () => {
  const result = verifyVisualAssets(path.resolve(__dirname, '../..'))

  assert.equal(result.ok, true, result.errors.join('\n'))
  assert.equal(result.assets.length, 3)
})
