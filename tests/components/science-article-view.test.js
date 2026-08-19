const test = require('node:test')
const assert = require('node:assert/strict')
const { createScienceArticleViewDefinition } = require('../../miniprogram/components/science-article-view/science-article-view')

function createSelectorQuery(rect, viewport) {
  return {
    select() { return { boundingClientRect() {} } },
    selectViewport() { return { scrollOffset() {} } },
    exec(callback) { callback([rect, viewport]) }
  }
}

test('scrolls once to a safe section and clears the non-looping highlight', () => {
  const scrolls = []
  const timers = []
  const definition = createScienceArticleViewDefinition({
    createSelectorQuery: () => createSelectorQuery({ top: 120 }, { scrollTop: 40 }),
    pageScrollTo: (options) => scrolls.push(options),
    setTimeout(callback, delay) { timers.push(delay); callback() }
  })
  const component = {
    data: { reducedMotion: false, highlightedSectionId: '' },
    setData(patch) { Object.assign(this.data, patch) }
  }

  assert.equal(definition.methods.scrollToSection.call(component, 'overview'), true)
  assert.deepEqual(scrolls, [{ scrollTop: 144, duration: 280 }])
  assert.deepEqual(timers, [720])
  assert.equal(component.data.highlightedSectionId, '')
})

test('does not query or scroll for an unsafe section id', () => {
  let queries = 0
  const definition = createScienceArticleViewDefinition({
    createSelectorQuery: () => { queries += 1; return createSelectorQuery(null, null) },
    pageScrollTo: () => assert.fail('unsafe section must not scroll')
  })
  const component = { data: { reducedMotion: false }, setData() {} }

  assert.equal(definition.methods.scrollToSection.call(component, '../private'), false)
  assert.equal(queries, 0)
})

test('reduced motion keeps the static non-color cue for a finite readable interval', () => {
  const scrolls = []
  const timers = []
  const definition = createScienceArticleViewDefinition({
    createSelectorQuery: () => createSelectorQuery({ top: 120 }, { scrollTop: 40 }),
    pageScrollTo(options) { scrolls.push(options) },
    setTimeout(callback, delay) { timers.push({ callback, delay }); return 'reduced-highlight' }
  })
  const component = {
    data: { reducedMotion: true, highlightedSectionId: '' },
    setData(patch) { Object.assign(this.data, patch) }
  }

  assert.equal(definition.methods.scrollToSection.call(component, 'overview'), true)
  assert.deepEqual(scrolls, [{ scrollTop: 144, duration: 0 }])
  assert.deepEqual(timers.map((timer) => timer.delay), [720])
  assert.equal(component.data.highlightedSectionId, 'overview')
  timers[0].callback()
  assert.equal(component.data.highlightedSectionId, '')
})

test('clears its finite highlight timer when the shared reader detaches', () => {
  const cleared = []
  const definition = createScienceArticleViewDefinition({
    createSelectorQuery: () => createSelectorQuery({ top: 120 }, { scrollTop: 40 }),
    pageScrollTo() {},
    setTimeout() { return 'science-highlight' },
    clearTimeout(timerId) { cleared.push(timerId) }
  })
  const component = {
    data: { reducedMotion: false, highlightedSectionId: '' },
    setData(patch) { Object.assign(this.data, patch) }
  }

  definition.methods.scrollToSection.call(component, 'overview')
  definition.lifetimes.detached.call(component)

  assert.deepEqual(cleared, ['science-highlight'])
  assert.equal(component._scienceHighlightTimer, null)
})
