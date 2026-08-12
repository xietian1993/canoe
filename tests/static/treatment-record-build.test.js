const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const root = path.resolve(__dirname, '../..')
const sourcePath = path.join(root, 'sources/miniprogram/pages/treatment-record/treatment-record.js')
const runtimePath = path.join(root, 'miniprogram/pages/treatment-record/treatment-record.js')
const projectConfigPath = path.join(root, 'project.config.json')
const buildPath = path.join(root, 'scripts/build-treatment-record-page.js')

test('checked-in treatment-record runtime is byte-identical across deterministic builds', async () => {
  assert.equal(fs.existsSync(sourcePath), true, 'missing readable treatment-record authority')
  assert.equal(fs.existsSync(buildPath), true, 'missing deterministic treatment-record build script')
  const source = fs.readFileSync(sourcePath, 'utf8')
  assert.ok(source.split('\n').length > 100, 'treatment-record authority must remain readable')

  const { buildTreatmentRecordPage, TERSER_OPTIONS } = require(buildPath)
  assert.deepEqual(TERSER_OPTIONS, { compress: true, mangle: true })
  const first = await buildTreatmentRecordPage({ write: false })
  const second = await buildTreatmentRecordPage({ write: false })

  assert.equal(first, second)
  assert.equal(fs.readFileSync(runtimePath, 'utf8'), first)
})

test('treatment-record generator uses locked Terser and never accesses project.config.json', async () => {
  const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  const packageLock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'))
  const declared = packageJson.devDependencies && packageJson.devDependencies.terser
  const locked = packageLock.packages && packageLock.packages['node_modules/terser']

  assert.equal(declared, '5.49.0')
  assert.equal(locked.version, declared)
  assert.equal(packageJson.scripts['build:record'], 'node scripts/build-treatment-record-page.js')

  const { buildTreatmentRecordPage } = require(buildPath)
  const originalRead = fs.readFileSync
  const originalWrite = fs.writeFileSync
  const reads = []
  const writes = []
  fs.readFileSync = function trackedRead(filename, ...args) {
    reads.push(path.resolve(filename))
    return originalRead.call(this, filename, ...args)
  }
  fs.writeFileSync = function trackedWrite(filename, value, ...args) {
    writes.push(path.resolve(filename))
    if (path.resolve(filename) === runtimePath) return undefined
    return originalWrite.call(this, filename, value, ...args)
  }
  try {
    await buildTreatmentRecordPage()
  } finally {
    fs.readFileSync = originalRead
    fs.writeFileSync = originalWrite
  }

  assert.deepEqual(reads, [sourcePath])
  assert.deepEqual(writes, [runtimePath])
  assert.equal(reads.includes(projectConfigPath), false)
  assert.equal(writes.includes(projectConfigPath), false)
})
