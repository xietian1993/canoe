const test = require('node:test')
const assert = require('node:assert/strict')
const { SEARCH_INDEX } = require('../../miniprogram/subpackages/science-library/generated/search-index')
const {
  buildScienceSearchIndex,
  groupScienceDocuments,
  normalizeScienceQuery,
  resolveScienceSearchTarget,
  searchScienceIndex
} = require('../../miniprogram/subpackages/science-library/domain/science-search')
const { createJourneyPageDefinition } = require('../../miniprogram/pages/journey/journey')
const {
  createBreastAwarenessPageDefinition
} = require('../../miniprogram/subpackages/breast-awareness/pages/home/home')

const PRIVATE_KEYS = new Set([
  'note', 'result', 'dose', 'record', 'profile', 'familyhistory',
  'queryhistory', 'pet', 'createdat', 'updatedat', 'reviewedat',
  'accessedat', 'userid', 'openid', 'unionid'
])

function visit(value, path = 'SEARCH_INDEX') {
  if (Array.isArray(value)) {
    value.forEach((item, index) => visit(item, `${path}[${index}]`))
    return
  }
  if (!value || typeof value !== 'object') return
  for (const key of Object.keys(value)) {
    assert.equal(PRIVATE_KEYS.has(key.toLowerCase()), false, `${path}.${key} is private`)
    assert.doesNotMatch(key, /(?:time)?stamp|(?:^|_)user(?:_|$)/i)
    visit(value[key], `${path}.${key}`)
  }
}

test('generated authority contains no user, history, pet, private-record, or timestamp fields', () => {
  visit(SEARCH_INDEX)
})

test('public projection never reads private authority properties', () => {
  const article = {
    schemaVersion: 1,
    articleId: 'public-only',
    stageId: 'check-waiting',
    title: '公开标题',
    description: '公开摘要',
    oneMinuteSummary: ['公开摘要'],
    sections: [{ sectionId: 'overview', heading: '公开小节', paragraphs: ['公开段落'] }],
    questionsForCareTeam: ['公开问题'],
    reviewStatus: 'published'
  }
  for (const key of ['note', 'result', 'dose', 'record', 'profile', 'familyHistory', 'queryHistory', 'pet', 'userId']) {
    Object.defineProperty(article, key, {
      enumerable: true,
      get() { throw new Error(`private property read: ${key}`) }
    })
  }

  const projected = buildScienceSearchIndex([article], [], [], [])
  assert.equal(projected.length, 1)
  visit(projected)
})

test('query operations are pure and do not touch storage, network, cloud, analytics, logs, or pet context', () => {
  const originalWx = global.wx
  const originalFetch = global.fetch
  const originalLog = console.log
  let sideEffects = 0
  const forbidden = () => { sideEffects += 1; throw new Error('forbidden side effect') }
  global.wx = new Proxy({}, { get: () => forbidden })
  global.fetch = forbidden
  console.log = forbidden
  try {
    assert.equal(normalizeScienceQuery('HER-2 2+'), 'her2 2+')
    assert.ok(searchScienceIndex(SEARCH_INDEX, 'HER-2 2+', { limit: 3 }).length > 0)
    assert.equal(groupScienceDocuments(SEARCH_INDEX).length, 8)
    assert.ok(resolveScienceSearchTarget(SEARCH_INDEX, 'science-library-her2-ihc-ish-results', 'testing-path'))
    assert.equal(sideEffects, 0)
  } finally {
    global.wx = originalWx
    global.fetch = originalFetch
    console.log = originalLog
  }
})

test('outer entry queries use only volatile page data and the successful EventChannel', () => {
  const originalWx = global.wx
  const originalFetch = global.fetch
  const originalGetApp = global.getApp
  const originalLog = console.log
  let forbiddenCalls = 0
  const forbidden = () => { forbiddenCalls += 1; throw new Error('forbidden query side effect') }
  const routes = []
  const emitted = []
  const dependencies = {
    navigateTo(options) {
      routes.push(options.url)
      options.success({ eventChannel: { emit(name, payload) { emitted.push([name, payload]) } } })
    },
    getRepository: forbidden,
    getHealthEventRepository: forbidden,
    getPetRepository: forbidden,
    getTreatmentReminderRepository: forbidden
  }
  global.wx = new Proxy({}, { get: () => forbidden })
  global.fetch = forbidden
  global.getApp = forbidden
  console.log = forbidden
  try {
    for (const createDefinition of [createJourneyPageDefinition, createBreastAwarenessPageDefinition]) {
      const definition = createDefinition(dependencies)
      const page = {
        data: structuredClone(definition.data),
        setData(patch) { Object.assign(this.data, patch) }
      }
      definition.onScienceSearchInput.call(page, { detail: { value: 'HER2 2+' } })
      definition.onOpenScienceLibrary.call(page)
      assert.equal(Object.keys(page.data).filter((key) => /science|query/i.test(key)).join(','), 'scienceQuery')
    }
    assert.deepEqual(routes, [
      '/subpackages/science-library/pages/search/search',
      '/subpackages/science-library/pages/search/search'
    ])
    assert.deepEqual(emitted, [
      ['scienceQuery', { query: 'HER2 2+' }],
      ['scienceQuery', { query: 'HER2 2+' }]
    ])
    assert.equal(forbiddenCalls, 0)
  } finally {
    global.wx = originalWx
    global.fetch = originalFetch
    global.getApp = originalGetApp
    console.log = originalLog
  }
})
