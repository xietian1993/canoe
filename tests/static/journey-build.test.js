const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '../..')
const sourcePath = path.join(root, 'sources/miniprogram/pages/journey/journey.js')
const runtimePath = path.join(root, 'miniprogram/pages/journey/journey.js')
const buildPath = path.join(root, 'scripts/build-journey-page.js')

test('checked-in journey runtime is deterministically generated from the readable authority', async () => {
  assert.equal(fs.existsSync(sourcePath), true, 'missing readable journey authority')
  assert.equal(fs.existsSync(buildPath), true, 'missing deterministic journey build script')
  const source = fs.readFileSync(sourcePath, 'utf8')
  assert.ok(source.split('\n').length > 100, 'journey authority must remain readable')

  const { buildJourneyPage } = require(buildPath)
  const first = await buildJourneyPage({ write: false })
  const second = await buildJourneyPage({ write: false })
  const runtime = fs.readFileSync(runtimePath, 'utf8')

  assert.equal(first, second)
  assert.equal(runtime, first)
})

test('journey generator reuses the exact locked Terser development version', () => {
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const packageLock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'))
  const declared = packageJson.devDependencies && packageJson.devDependencies.terser
  const locked = packageLock.packages && packageLock.packages['node_modules/terser']

  assert.equal(declared, '5.49.0')
  assert.equal(locked.version, declared)
  assert.equal(packageJson.scripts['build:journey'], 'node scripts/build-journey-page.js')
})
