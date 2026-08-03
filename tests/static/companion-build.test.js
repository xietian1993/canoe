const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '../..')
const sourcePath = path.join(root, 'sources/miniprogram/pages/companion/companion.js')
const runtimePath = path.join(root, 'miniprogram/pages/companion/companion.js')
const buildPath = path.join(root, 'scripts/build-companion-page.js')

test('checked-in companion runtime is deterministically generated from the readable authority', async () => {
  assert.equal(fs.existsSync(sourcePath), true, 'missing readable companion authority')
  assert.equal(fs.existsSync(buildPath), true, 'missing deterministic companion build script')
  const source = fs.readFileSync(sourcePath, 'utf8')
  assert.ok(source.split('\n').length > 100, 'companion authority must remain readable')

  const { buildCompanionPage } = require(buildPath)
  const first = await buildCompanionPage({ write: false })
  const second = await buildCompanionPage({ write: false })
  const runtime = fs.readFileSync(runtimePath, 'utf8')

  assert.equal(first, second)
  assert.equal(runtime, first)
})

test('companion generator uses the exact locked Terser development version', () => {
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const packageLock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'))
  const declared = packageJson.devDependencies && packageJson.devDependencies.terser
  const locked = packageLock.packages && packageLock.packages['node_modules/terser']

  assert.match(declared, /^\d+\.\d+\.\d+$/)
  assert.equal(locked.version, declared)
  assert.equal(packageJson.scripts['build:companion'], 'node scripts/build-companion-page.js')
})
