const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const Module = require('node:module')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '../..')
const SOURCE_PATH = path.join(ROOT, 'sources/miniprogram/pages/journey/journey.js')
const RUNTIME_PATH = path.join(ROOT, 'miniprogram/pages/journey/journey.js')

function loadReadableAuthority() {
  const loaded = new Module(RUNTIME_PATH, module)
  loaded.filename = RUNTIME_PATH
  loaded.paths = Module._nodeModulePaths(path.dirname(RUNTIME_PATH))
  loaded._compile(fs.readFileSync(SOURCE_PATH, 'utf8'), RUNTIME_PATH)
  return loaded.exports
}

test('journey readable authority and generated runtime expose the same private search handoff', () => {
  for (const [label, journey] of [
    ['readable authority', loadReadableAuthority()],
    ['generated runtime', require(RUNTIME_PATH)]
  ]) {
    const routes = []
    const emitted = []
    const definition = journey.createJourneyPageDefinition({
      navigateTo(options) {
        routes.push(options.url)
        options.success({ eventChannel: { emit(name, payload) { emitted.push([name, payload]) } } })
      }
    })
    const page = {
      data: structuredClone(definition.data),
      setData(patch) { Object.assign(this.data, patch) }
    }

    definition.onScienceSearchInput.call(page, { detail: { value: '  手麻   脚麻  ' } })
    definition.onOpenScienceLibrary.call(page)

    assert.equal(journey.SCIENCE_LIBRARY_ROUTE, '/subpackages/science-library/pages/search/search', label)
    assert.deepEqual(routes, [journey.SCIENCE_LIBRARY_ROUTE], label)
    assert.deepEqual(emitted, [['scienceQuery', { query: '手麻 脚麻' }]], label)
  }
})

test('journey generated runtime remains byte-identical to the readable authority build', async () => {
  const { buildJourneyPage } = require('../../scripts/build-journey-page')
  const generated = await buildJourneyPage({ write: false })
  assert.equal(fs.readFileSync(RUNTIME_PATH, 'utf8'), generated)
})
