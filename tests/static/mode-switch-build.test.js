const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  ENTRIES,
  TERSER_OPTIONS,
  buildModeSwitchRuntimes
} = require('../../scripts/build-mode-switch-runtimes')

const ROOT = path.resolve(__dirname, '../..')

test('checked-in mode-switch runtimes are deterministically generated from readable authorities', async () => {
  const built = await buildModeSwitchRuntimes({ write: false })

  assert.deepEqual(TERSER_OPTIONS, { compress: true, mangle: true })
  for (const entry of ENTRIES) {
    assert.equal(
      built[entry.runtime],
      fs.readFileSync(path.join(ROOT, entry.runtime), 'utf8'),
      entry.runtime
    )
  }
})

test('mode-switch runtime generator uses the locked Terser development version', () => {
  const packageJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'))
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'))

  assert.equal(packageJson.devDependencies.terser, '5.49.0')
  assert.equal(lock.packages['node_modules/terser'].version, '5.49.0')
})
