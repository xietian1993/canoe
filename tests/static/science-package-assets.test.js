const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { verifySciencePackages } = require('../../scripts/verify-science-packages')

test('science illustrations are complete, isolated and within subpackage limits', () => {
  const rootDir = path.resolve(__dirname, '../..')
  const result = verifySciencePackages(rootDir)

  assert.equal(result.ok, true, result.errors.join('\n'))
  assert.equal(result.stageCount, 8)
  assert.equal(result.assetCount, 61)
  assert.deepEqual(result.mainPackageScienceAssets, [])
  assert.equal(result.packages.length, 8)
  assert.equal(result.packages.every((item) => item.bytes < 2 * 1024 * 1024), true)
  assert.equal(result.packages.every((item) => item.assetCount > 0), true)
})
