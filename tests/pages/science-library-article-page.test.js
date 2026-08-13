const test = require('node:test')
const assert = require('node:assert/strict')
const {
  createScienceLibraryArticlePage,
  createScienceLibraryArticlePageDefinition,
  resolveScienceLibraryArticle
} = require('../../miniprogram/subpackages/science-library/pages/article/article')

function createPage(definition, extras = {}) {
  return {
    data: structuredClone(definition.data),
    setData(patch, done) {
      Object.assign(this.data, patch)
      if (typeof done === 'function') done()
    },
    ...extras
  }
}

test('resolves only a published library article and hydrates public reader fields', () => {
  const view = resolveScienceLibraryArticle({
    articleId: 'her2-ihc-ish-results',
    sectionId: 'testing-path'
  })

  assert.equal(view.viewState, 'ready')
  assert.equal(view.article.articleId, 'her2-ihc-ish-results')
  assert.equal(view.targetSectionId, 'testing-path')
  assert.equal(view.stage.label, '科学资料库')
  assert.ok(view.article.sources.length >= 1)
  assert.ok(view.article.sources.every((source) => /^https:\/\//.test(source.url)))
  assert.equal(view.illustration.src, view.article.illustration.src)
  assert.match(view.disclaimer, /不能替代|不替代/)
})

test('rejects malformed and unknown article ids without calling the accessor', () => {
  let calls = 0
  const getArticle = () => { calls += 1; return null }

  assert.equal(resolveScienceLibraryArticle({ articleId: '../private' }, { getArticle }).viewState, 'not-found')
  assert.equal(calls, 0)
  assert.equal(resolveScienceLibraryArticle({ articleId: 'not-published' }, { getArticle }).viewState, 'not-found')
  assert.equal(calls, 1)
})

test('reads reduced motion before positioning one validated section in the shared reader', async () => {
  const definition = createScienceLibraryArticlePageDefinition({
    getPetRepository: () => ({
      getProfile: async () => ({ ok: true, data: { reducedMotion: true } })
    })
  })
  const scrolls = []
  const page = createPage(definition, {
    selectComponent(selector) {
      assert.equal(selector, '.science-article-view')
      return {
        scrollToSection(value) {
          scrolls.push({ value, reducedMotion: page.data.reducedMotion })
        }
      }
    }
  })

  definition.onLoad.call(page, {
    articleId: 'her2-ihc-ish-results',
    sectionId: 'testing-path'
  })
  await Promise.all([
    definition.onReady.call(page),
    definition.onReady.call(page)
  ])

  assert.equal(page.data.reducedMotion, true)
  assert.deepEqual(scrolls, [{ value: 'testing-path', reducedMotion: true }])
})

test('positions one validated section after ready and leaves invalid sections at article top', async () => {
  for (const [sectionId, expected] of [
    ['testing-path', ['testing-path']],
    ['../private', []],
    ['missing-section', []]
  ]) {
    const definition = createScienceLibraryArticlePageDefinition()
    const scrolls = []
    const page = createPage(definition, {
      selectComponent(selector) {
        assert.equal(selector, '.science-article-view')
        return { scrollToSection(value) { scrolls.push(value) } }
      }
    })

    definition.onLoad.call(page, { articleId: 'her2-ihc-ish-results', sectionId })
    await definition.onReady.call(page)
    await definition.onReady.call(page)

    assert.equal(page.data.viewState, 'ready')
    assert.deepEqual(scrolls, expected)
  }
})

test('profile read failures fail safe to regular motion before positioning', async () => {
  const definition = createScienceLibraryArticlePageDefinition({
    getPetRepository: () => ({ getProfile: async () => { throw new Error('offline') } })
  })
  const observed = []
  const page = createPage(definition, {
    selectComponent() {
      return { scrollToSection() { observed.push(page.data.reducedMotion) } }
    }
  })

  definition.onLoad.call(page, {
    articleId: 'her2-ihc-ish-results',
    sectionId: 'testing-path'
  })
  await definition.onReady.call(page)

  assert.equal(page.data.reducedMotion, false)
  assert.deepEqual(observed, [false])
})

test('article sharing includes only a validated public articleId', () => {
  const definition = createScienceLibraryArticlePage()
  const ready = { data: resolveScienceLibraryArticle({
    articleId: 'her2-ihc-ish-results',
    sectionId: 'testing-path'
  }) }
  const friend = definition.onShareAppMessage.call(ready)
  const timeline = definition.onShareTimeline.call(ready)

  assert.equal(friend.title, ready.data.article.title)
  assert.equal(friend.path, '/subpackages/science-library/pages/article/article?articleId=her2-ihc-ish-results')
  assert.equal(friend.imageUrl, '/assets/botanicals/corner-sage.png')
  assert.deepEqual(timeline, {
    title: ready.data.article.title,
    query: 'articleId=her2-ihc-ish-results',
    imageUrl: '/assets/botanicals/corner-sage.png'
  })
  assert.doesNotMatch(JSON.stringify({ friend, timeline }), /sectionId|testing-path/)

  const invalid = { data: resolveScienceLibraryArticle({ articleId: '../private' }) }
  assert.deepEqual(definition.onShareTimeline.call(invalid), {
    title: '轻舟陪伴｜乳腺健康科普',
    query: '',
    imageUrl: '/assets/botanicals/corner-sage.png'
  })
})
