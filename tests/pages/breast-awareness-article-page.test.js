const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createAwarenessArticleDefinition } = require('../../miniprogram/subpackages/breast-awareness/pages/article/article')

function createPage(definition) {
  return {
    data: structuredClone(definition.data),
    setData(patch, done) { Object.assign(this.data, patch); if (done) done() }
  }
}

test('opens a valid awareness semantic section and preserves legacy numeric section routes', async () => {
  const scrolls = []
  const timers = []
  const article = {
    id: 'one',
    sections: [{ sectionId: 'overview' }, { sectionId: 'care-team' }]
  }
  const definition = createAwarenessArticleDefinition({
    getArticleById: () => article,
    getPetRepository: () => ({ getProfile: async () => ({ ok: true, data: { reducedMotion: false } }) }),
    wxApi: { pageScrollTo(options) { scrolls.push(options) } },
    setTimeout(callback, delay) { timers.push({ callback, delay }); return timers.length }
  })

  const semantic = createPage(definition)
  definition.onLoad.call(semantic, { id: 'one', sectionId: 'care-team' })
  await definition.onReady.call(semantic)
  const legacy = createPage(definition)
  definition.onLoad.call(legacy, { id: 'one', section: '0' })
  await definition.onReady.call(legacy)

  assert.equal(semantic.data.viewState, 'ready')
  assert.equal(legacy.data.viewState, 'ready')
  assert.deepEqual(scrolls, [
    { selector: '#awareness-section-care-team', duration: 280 },
    { selector: '#awareness-section-overview', duration: 280 }
  ])
  assert.equal(semantic.data.highlightedSectionId, 'care-team')
  assert.equal(legacy.data.highlightedSectionId, 'overview')
  assert.deepEqual(timers.map((timer) => timer.delay), [720, 720])
  timers[0].callback()
  assert.equal(semantic.data.highlightedSectionId, '')
})

test('reduced motion positions once without animated emphasis', async () => {
  const scrolls = []
  const timers = []
  const definition = createAwarenessArticleDefinition({
    getArticleById: () => ({ id: 'one', sections: [{ sectionId: 'overview' }] }),
    getPetRepository: () => ({ getProfile: async () => ({ ok: true, data: { reducedMotion: true } }) }),
    wxApi: { pageScrollTo(options) { scrolls.push(options) } },
    setTimeout(callback, delay) { timers.push({ callback, delay }); return 'highlight-timer' }
  })
  const page = createPage(definition)

  definition.onLoad.call(page, { id: 'one', sectionId: 'overview' })
  await Promise.all([definition.onReady.call(page), definition.onReady.call(page)])

  assert.equal(page.data.reducedMotion, true)
  assert.deepEqual(scrolls, [{ selector: '#awareness-section-overview', duration: 0 }])
  assert.equal(page.data.highlightedSectionId, 'overview')
  assert.deepEqual(timers.map((timer) => timer.delay), [720])
  timers[0].callback()
  assert.equal(page.data.highlightedSectionId, '')
})

test('invalid awareness section ids leave the valid article at its top', async () => {
  const scrolls = []
  const definition = createAwarenessArticleDefinition({
    getArticleById: () => ({ id: 'one', sections: [{ sectionId: 'overview' }] }),
    wxApi: { pageScrollTo(options) { scrolls.push(options) } }
  })
  const page = createPage(definition)

  definition.onLoad.call(page, { id: 'one', sectionId: '../private' })
  await definition.onReady.call(page)

  assert.equal(page.data.viewState, 'ready')
  assert.equal(page.data.highlightedSectionId, '')
  assert.deepEqual(scrolls, [])
})

test('profile read failure uses regular motion and unload clears the finite highlight timer', async () => {
  const cleared = []
  let timerCallback = null
  const definition = createAwarenessArticleDefinition({
    getArticleById: () => ({ id: 'one', sections: [{ sectionId: 'overview' }] }),
    getPetRepository: () => ({ getProfile: async () => ({ ok: false, error: { code: 'READ_FAILED' } }) }),
    wxApi: { pageScrollTo() {} },
    setTimeout(callback) { timerCallback = callback; return 'finite-highlight' },
    clearTimeout(timerId) { cleared.push(timerId) }
  })
  const page = createPage(definition)

  definition.onLoad.call(page, { id: 'one', sectionId: 'overview' })
  await definition.onReady.call(page)
  assert.equal(page.data.reducedMotion, false)

  definition.onUnload.call(page)
  assert.deepEqual(cleared, ['finite-highlight'])
  timerCallback()
  assert.equal(page.data.highlightedSectionId, 'overview')
})

test('awareness reader exposes a one-use non-color section highlight with reduced-motion suppression', () => {
  const root = path.join(__dirname, '../../miniprogram/subpackages/breast-awareness/pages/article')
  const wxml = fs.readFileSync(path.join(root, 'article.wxml'), 'utf8')
  const wxss = fs.readFileSync(path.join(root, 'article.wxss'), 'utf8')

  assert.match(wxml, /highlightedSectionId === section\.sectionId/)
  assert.match(wxml, /awareness-article__section--highlighted/)
  assert.match(wxss, /awareness-article__section--highlighted\s*\{[^}]*border-width:/)
  assert.match(wxss, /awareness-article--reduced-motion[^}]*awareness-article__section--highlighted\s*\{[^}]*animation:\s*none/)
})
