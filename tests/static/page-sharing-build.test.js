const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '../..')
const sourcePath = path.join(root, 'sources/miniprogram/services/page-sharing.js')
const runtimePath = path.join(root, 'miniprogram/services/page-sharing.js')
const buildPath = path.join(root, 'scripts/build-page-sharing.js')

test('checked-in page-sharing runtime is deterministically generated from readable source', async () => {
  assert.equal(fs.existsSync(sourcePath), true)
  const { buildPageSharing } = require(buildPath)
  const first = await buildPageSharing({ write: false })
  const second = await buildPageSharing({ write: false })
  assert.equal(first, second)
  assert.equal(fs.readFileSync(runtimePath, 'utf8'), first)
})

test('page-sharing generator uses the locked Terser version', () => {
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const packageLock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'))
  assert.equal(packageJson.devDependencies.terser, packageLock.packages['node_modules/terser'].version)
  assert.equal(packageJson.scripts['build:sharing'], 'node scripts/build-page-sharing.js')
})
