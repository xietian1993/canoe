const test = require('node:test')
const assert = require('node:assert/strict')
const { createAwarenessArticleDefinition } = require('../../miniprogram/subpackages/breast-awareness/pages/article/article')

function createPage(definition) {
  return {
    data: structuredClone(definition.data),
    setData(patch, done) { Object.assign(this.data, patch); if (done) done() }
  }
}

test('opens a valid awareness semantic section and preserves legacy numeric section routes', () => {
  const scrolls = []
  const article = {
    id: 'one',
    sections: [{ sectionId: 'overview' }, { sectionId: 'care-team' }]
  }
  const definition = createAwarenessArticleDefinition({
    getArticleById: () => article,
    wxApi: { pageScrollTo(options) { scrolls.push(options) } }
  })

  const semantic = createPage(definition)
  definition.onLoad.call(semantic, { id: 'one', sectionId: 'care-team' })
  const legacy = createPage(definition)
  definition.onLoad.call(legacy, { id: 'one', section: '0' })

  assert.equal(semantic.data.viewState, 'ready')
  assert.equal(legacy.data.viewState, 'ready')
  assert.deepEqual(scrolls, [
    { selector: '#awareness-section-care-team', duration: 320 },
    { selector: '#awareness-section-overview', duration: 320 }
  ])
})

test('invalid awareness section ids leave the valid article at its top', () => {
  const scrolls = []
  const definition = createAwarenessArticleDefinition({
    getArticleById: () => ({ id: 'one', sections: [{ sectionId: 'overview' }] }),
    wxApi: { pageScrollTo(options) { scrolls.push(options) } }
  })
  const page = createPage(definition)

  definition.onLoad.call(page, { id: 'one', sectionId: '../private' })

  assert.equal(page.data.viewState, 'ready')
  assert.deepEqual(scrolls, [])
})
