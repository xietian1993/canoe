const test = require('node:test')
const assert = require('node:assert/strict')
const { SEARCH_INDEX } = require('../../miniprogram/subpackages/science-library/generated/search-index')
const {
  createScienceLibrarySearchPage,
  createScienceLibrarySearchPageDefinition
} = require('../../miniprogram/subpackages/science-library/pages/search/search')

const TOPIC_LABELS = [
  '分型与病理',
  '检查与影像',
  '手术与恢复',
  '放化疗与系统治疗',
  '导管与输液',
  '治疗反应管理',
  '营养、活动与生活',
  '康复与随访'
]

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

test('loads eight ordered topics and public default recommendations', () => {
  const definition = createScienceLibrarySearchPageDefinition()
  const page = createPage(definition)

  definition.onLoad.call(page)

  assert.equal(page.data.viewState, 'browse')
  assert.deepEqual(page.data.topics.map((topic) => topic.label), TOPIC_LABELS)
  assert.equal(page.data.topics.length, 8)
  assert.ok(page.data.results.length >= 4)
  assert.ok(page.data.results.every((result) => result.documentId && result.sectionId && result.sourceLabel))
})

test('receives one volatile EventChannel query and searches without persistence or external calls', () => {
  const forbiddenCalls = []
  const forbidden = (name) => () => forbiddenCalls.push(name)
  const originalFetch = global.fetch
  const originalConsole = {
    log: console.log,
    info: console.info,
    warn: console.warn,
    error: console.error
  }
  const forbiddenWx = {}
  for (const name of [
    'setStorage', 'setStorageSync', 'request', 'uploadFile', 'downloadFile',
    'connectSocket', 'reportAnalytics', 'cloud'
  ]) forbiddenWx[name] = forbidden(name)
  const searchCalls = []
  const definition = createScienceLibrarySearchPageDefinition({
    wxApi: forbiddenWx,
    fetch: forbidden('fetch'),
    repositories: new Proxy({}, { get: () => forbidden('repository') }),
    getPetRepository: forbidden('pet'),
    analytics: new Proxy({}, { get: () => forbidden('analytics') }),
    searchIndex(index, query, options) {
      searchCalls.push({ index, query, options })
      return require('../../miniprogram/subpackages/science-library/domain/science-search')
        .searchScienceIndex(index, query, options)
    }
  })
  const channelCalls = []
  const page = createPage(definition, {
    getOpenerEventChannel() {
      return {
        once(name, listener) {
          channelCalls.push(name)
          listener({ query: 'HER-2 2+' })
        }
      }
    }
  })

  global.fetch = forbidden('fetch')
  console.log = forbidden('console.log')
  console.info = forbidden('console.info')
  console.warn = forbidden('console.warn')
  console.error = forbidden('console.error')
  try {
    definition.onLoad.call(page)
  } finally {
    global.fetch = originalFetch
    Object.assign(console, originalConsole)
  }

  assert.deepEqual(channelCalls, ['scienceQuery'])
  assert.equal(searchCalls.length, 1)
  assert.equal(searchCalls[0].query, 'HER-2 2+')
  assert.equal(page.data.query, 'HER-2 2+')
  assert.equal(page.data.viewState, 'results')
  assert.ok(page.data.results.length > 0)
  assert.deepEqual(forbiddenCalls, [])
})

test('missing, hostile, or malformed opener channels still render browse mode', () => {
  for (const getOpenerEventChannel of [
    undefined,
    () => null,
    () => ({ once: 'not-a-function' }),
    () => ({
      once(name, listener) {
        const payload = {}
        Object.defineProperty(payload, 'query', { get() { throw new Error('hostile payload') } })
        listener(payload)
      }
    }),
    () => { throw new Error('hostile channel') }
  ]) {
    const definition = createScienceLibrarySearchPageDefinition()
    const page = createPage(definition, getOpenerEventChannel ? { getOpenerEventChannel } : {})
    assert.doesNotThrow(() => definition.onLoad.call(page))
    assert.equal(page.data.viewState, 'browse')
    assert.equal(page.data.results.length > 0, true)
  }
})

test('blank queries return to browse mode without calling search', () => {
  let searches = 0
  const definition = createScienceLibrarySearchPageDefinition({
    searchIndex() { searches += 1; return [] }
  })
  const page = createPage(definition)
  definition.onLoad.call(page)

  definition.onQueryInput.call(page, { detail: { value: '   ' } })
  definition.onSearch.call(page)

  assert.equal(searches, 0)
  assert.equal(page.data.viewState, 'browse')
  assert.equal(page.data.query, '')
  assert.equal(page.data.validationMessage, '')
  assert.ok(page.data.results.length >= 4)
})

test('overlong queries show inline validation without calling search', () => {
  let searches = 0
  const definition = createScienceLibrarySearchPageDefinition({
    searchIndex() { searches += 1; return [] }
  })
  const page = createPage(definition)
  definition.onLoad.call(page)

  definition.onQueryInput.call(page, { detail: { value: '医'.repeat(81) } })
  definition.onSearch.call(page)

  assert.equal(searches, 0)
  assert.equal(page.data.viewState, 'browse')
  assert.match(page.data.validationMessage, /80/)
})

test('a reviewed no-match keeps all categories and offers rewrite guidance', () => {
  const definition = createScienceLibrarySearchPageDefinition()
  const page = createPage(definition)
  definition.onLoad.call(page)

  definition.onQueryInput.call(page, { detail: { value: 'zzzznotreviewed' } })
  definition.onSearch.call(page)

  assert.equal(page.data.viewState, 'no-results')
  assert.deepEqual(page.data.results, [])
  assert.deepEqual(page.data.topics.map((topic) => topic.label), TOPIC_LABELS)
  assert.match(page.data.statusMessage, /换个问法|试试/)
})

test('malformed generated index keeps categories and exposes a working retry', () => {
  let attempt = 0
  const definition = createScienceLibrarySearchPageDefinition({
    getSearchIndex() {
      attempt += 1
      return attempt === 1 ? [] : SEARCH_INDEX
    }
  })
  const page = createPage(definition)

  definition.onLoad.call(page)
  assert.equal(page.data.viewState, 'error')
  assert.equal(page.data.canRetry, true)
  assert.deepEqual(page.data.topics.map((topic) => topic.label), TOPIC_LABELS)

  definition.onQueryInput.call(page, { detail: { value: '   ' } })
  definition.onSearch.call(page)
  assert.equal(page.data.viewState, 'error')
  assert.equal(page.data.canRetry, true)

  definition.onRetry.call(page)
  assert.equal(page.data.viewState, 'browse')
  assert.equal(page.data.canRetry, false)
  assert.ok(page.data.results.length > 0)
})

test('result taps resolve the untrusted dataset immediately before allowlisted navigation', () => {
  const navigations = []
  const definition = createScienceLibrarySearchPageDefinition({
    navigateTo(options) { navigations.push(options); return true }
  })
  const page = createPage(definition)
  definition.onLoad.call(page)
  const result = require('../../miniprogram/subpackages/science-library/domain/science-search')
    .searchScienceIndex(SEARCH_INDEX, 'HER-2 2+', { limit: 1 })[0]

  const valid = definition.onResultTap.call(page, {
    currentTarget: { dataset: {
      documentId: result.documentId,
      sectionId: result.sectionId,
      route: '/pages/private/private?query=HER-2+2%2B'
    } }
  })
  const invalid = definition.onResultTap.call(page, {
    currentTarget: { dataset: { documentId: '../private', sectionId: result.sectionId } }
  })
  const forgedSection = definition.onResultTap.call(page, {
    currentTarget: { dataset: { documentId: result.documentId, sectionId: 'stale-section' } }
  })

  assert.equal(valid, true)
  assert.equal(invalid, false)
  assert.equal(forgedSection, false)
  assert.equal(navigations.length, 1)
  assert.match(navigations[0].url, /^\/subpackages\/(?:science-|breast-awareness|science-library)/)
  assert.doesNotMatch(navigations[0].url, /query=|private/)
})

test('search sharing uses a neutral library identity and never includes the query', () => {
  const definition = createScienceLibrarySearchPage()
  const page = { data: { query: 'HER-2 2+', results: [{ summary: 'private interaction' }] } }

  assert.deepEqual(definition.onShareAppMessage.call(page), {
    title: '轻舟陪伴｜科学资料库',
    path: '/subpackages/science-library/pages/search/search',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
  assert.deepEqual(definition.onShareTimeline.call(page), {
    title: '轻舟陪伴｜科学资料库',
    query: '',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
})
