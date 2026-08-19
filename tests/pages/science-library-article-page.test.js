const test = require('node:test')
const assert = require('node:assert/strict')
const {
  createScienceLibraryArticlePage,
  createScienceLibraryArticlePageDefinition,
  resolveScienceLibraryArticle
} = require('../../miniprogram/subpackages/science-library/pages/article/article')
const { createAppDefinition } = require('../../miniprogram/app')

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

test('production article factory reads only the App public reduced-motion projection', async () => {
  const previousGetApp = global.getApp
  global.getApp = () => ({
    globalData: {
      uiPreferences: { reducedMotion: true },
      uiPreferencesReady: Promise.resolve(true)
    }
  })
  const definition = createScienceLibraryArticlePage()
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

  try {
    definition.onLoad.call(page, {
      articleId: 'her2-ihc-ish-results',
      sectionId: 'testing-path'
    })
    await Promise.all([
      definition.onReady.call(page),
      definition.onReady.call(page)
    ])
  } finally {
    if (previousGetApp === undefined) delete global.getApp
    else global.getApp = previousGetApp
  }

  assert.equal(page.data.reducedMotion, true)
  assert.deepEqual(scrolls, [{ value: 'testing-path', reducedMotion: true }])
})

test('cold-start article waits for the production App projection before its first anchor scroll', async () => {
  let resolveProfile
  const app = createAppDefinition({
    petRepository: {
      getProfile: () => new Promise((resolve) => { resolveProfile = resolve })
    }
  })
  const launch = app.onLaunch()
  const previousGetApp = global.getApp
  global.getApp = () => app
  const definition = createScienceLibraryArticlePage()
  const scrolls = []
  const page = createPage(definition, {
    selectComponent() {
      return {
        scrollToSection(sectionId) {
          scrolls.push({ sectionId, reducedMotion: page.data.reducedMotion })
        }
      }
    }
  })

  try {
    definition.onLoad.call(page, { articleId: 'her2-ihc-ish-results', sectionId: 'testing-path' })
    const ready = definition.onReady.call(page)
    assert.equal(page.data.reducedMotion, false)
    assert.deepEqual(scrolls, [])
    resolveProfile({ ok: true, data: { nickname: '私有昵称', reducedMotion: true, createdAt: 1, updatedAt: 2 } })
    await Promise.all([launch, ready])
  } finally {
    if (previousGetApp === undefined) delete global.getApp
    else global.getApp = previousGetApp
  }

  assert.equal(page.data.reducedMotion, true)
  assert.deepEqual(scrolls, [{ sectionId: 'testing-path', reducedMotion: true }])
})

test('unloaded article ignores a late public preference projection and never scrolls', async () => {
  let resolveReady
  const definition = createScienceLibraryArticlePageDefinition({
    getApp: () => ({
      globalData: {
        uiPreferences: { reducedMotion: false },
        uiPreferencesReady: new Promise((resolve) => { resolveReady = resolve })
      }
    })
  })
  const page = createPage(definition, {
    selectComponent() { assert.fail('unloaded article must not select or scroll a reader') }
  })

  definition.onLoad.call(page, { articleId: 'her2-ihc-ish-results', sectionId: 'testing-path' })
  const ready = definition.onReady.call(page)
  definition.onUnload.call(page)
  resolveReady(true)

  assert.equal(await ready, false)
  assert.equal(page.data.reducedMotion, false)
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

test('missing public reduced-motion projection fails safe to regular motion before positioning', async () => {
  const definition = createScienceLibraryArticlePageDefinition({ getApp: () => ({ globalData: {} }) })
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

test('invalid article ids never read a private pet profile or position a reader', async () => {
  let repositoryReads = 0
  let profileReads = 0
  let appReads = 0
  const definition = createScienceLibraryArticlePageDefinition({
    getApp() { appReads += 1; return null },
    getPetRepository() {
      repositoryReads += 1
      return {
        async getProfile() {
          profileReads += 1
          return { ok: true, data: { reducedMotion: true } }
        }
      }
    }
  })
  const page = createPage(definition, {
    selectComponent() { assert.fail('invalid article must not position a reader') }
  })

  definition.onLoad.call(page, { articleId: '../private', sectionId: 'overview' })
  await definition.onReady.call(page)

  assert.equal(page.data.viewState, 'not-found')
  assert.equal(repositoryReads, 0)
  assert.equal(profileReads, 0)
  assert.equal(appReads, 0)
  assert.equal(page.data.reducedMotion, false)
})

test('science-library article package has no dependency on private pet data', () => {
  const source = require('node:fs').readFileSync(require.resolve('../../miniprogram/subpackages/science-library/pages/article/article'), 'utf8')
  assert.doesNotMatch(source, /pet-repository|getPetRepository|petProfile|getProfile|storage|Storage/)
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
