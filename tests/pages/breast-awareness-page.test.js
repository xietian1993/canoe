const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  AWARENESS_ROUTE,
  createBreastAwarenessController,
  createBreastAwarenessPageDefinition
} = require('../../miniprogram/subpackages/breast-awareness/pages/home/home')

const consent = { accepted: true, version: 'v1', updatedAt: 1 }

function profile() {
  return {
    schemaVersion: 1,
    ageBand: '30-39',
    familyHistory: { breastCancer: 'none', ovarianCancer: 'unknown', knownPathogenicVariant: 'unknown' },
    createdAt: 1,
    updatedAt: 1
  }
}

test('awareness home loads local-only content and never needs a treatment stage', async () => {
  const result = await createBreastAwarenessController({
    repository: {
      getProfile: async () => ({ ok: true, data: { stageId: null, consent } }),
      getExperienceMode: async () => ({ ok: true, data: 'awareness' }),
      getAwarenessProfile: async () => ({ ok: true, data: profile() }),
      listAwarenessObservations: async () => ({ ok: true, data: { entries: [] } })
    },
    petRepository: { getProfile: async () => ({ ok: true, data: { nickname: '小舟', reducedMotion: false } }) }
  }).load({})

  assert.equal(result.ok, true)
  assert.equal(result.data.isReadOnly, false)
  assert.equal(result.data.articles.length, 16)
  assert.equal(result.data.observationCount, 0)
  assert.equal(result.data.discussionChecklist.some((item) => /风险等级|低风险|高风险/.test(item)), false)
})

test('treatment users may read awareness material without changing their saved direction', async () => {
  const result = await createBreastAwarenessController({
    repository: {
      getProfile: async () => ({ ok: true, data: { stageId: 'check-waiting', consent } }),
      getExperienceMode: async () => ({ ok: true, data: 'care-journey' }),
      getAwarenessProfile: async () => ({ ok: true, data: profile() }),
      listAwarenessObservations: async () => ({ ok: true, data: { entries: [] } })
    }
  }).load({ preview: '1' })

  assert.equal(result.ok, true)
  assert.equal(result.data.isReadOnly, true)
})

test('awareness page routes a voluntary move to the existing treatment-stage selector', () => {
  const routes = []
  const definition = createBreastAwarenessPageDefinition({ navigateTo: (options) => routes.push(options.url) })
  definition.onEnterCareJourney.call({})

  assert.equal(AWARENESS_ROUTE, '/pages/breast-awareness/breast-awareness')
  assert.deepEqual(routes, ['/pages/onboarding/onboarding?mode=choose-care'])
})

test('awareness page shows the first discovery batch and cycles batches in order', () => {
  const definition = createBreastAwarenessPageDefinition()
  const context = {
    data: { keywordBatches: [[{ id: 'a' }], [{ id: 'b' }]], keywordBatchIndex: 0, visibleKeywords: [{ id: 'a' }] },
    setData(patch) { Object.assign(this.data, patch) }
  }

  definition.onNextKeywordBatch.call(context)
  assert.equal(context.data.keywordBatchIndex, 1)
  assert.deepEqual(context.data.visibleKeywords, [{ id: 'b' }])

  definition.onNextKeywordBatch.call(context)
  assert.equal(context.data.keywordBatchIndex, 0)
  assert.deepEqual(context.data.visibleKeywords, [{ id: 'a' }])
})

test('successful awareness loading initializes the first discovery keyword batch', async () => {
  const definition = createBreastAwarenessPageDefinition({
    getRepository: () => ({
      getProfile: async () => ({ ok: true, data: { consent } }),
      getExperienceMode: async () => ({ ok: true, data: 'awareness' }),
      getAwarenessProfile: async () => ({ ok: true, data: profile() }),
      listAwarenessObservations: async () => ({ ok: true, data: { entries: [] } })
    }),
    getPetRepository: () => ({ getProfile: async () => ({ ok: true, data: { nickname: '小舟', reducedMotion: false } }) })
  })
  const context = {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }

  await definition.loadAwareness.call(context, {})

  assert.equal(context.data.keywordBatchIndex, 0)
  const keywordCount = context.data.articles.reduce((count, article) => count + article.discoverKeywords.length, 0)
  assert.equal(context.data.keywordBatches.length, Math.ceil(keywordCount / 7))
  assert.equal(context.data.keywordBatches.length, 3)
  assert.equal(context.data.visibleKeywords.length, 7)
  assert.deepEqual(context.data.visibleKeywords, context.data.keywordBatches[0])
})

test('returning from the record center refreshes the observation count without a first-show double read', async () => {
  let entries = []
  let observationReads = 0
  const routes = []
  const definition = createBreastAwarenessPageDefinition({
    getRepository: () => ({
      getProfile: async () => ({ ok: true, data: { consent } }),
      getExperienceMode: async () => ({ ok: true, data: 'awareness' }),
      getAwarenessProfile: async () => ({ ok: true, data: profile() }),
      listAwarenessObservations: async () => {
        observationReads += 1
        return { ok: true, data: { entries: structuredClone(entries) } }
      }
    }),
    getPetRepository: () => ({ getProfile: async () => ({ ok: true, data: { nickname: '小舟', reducedMotion: false } }) }),
    navigateTo: ({ url }) => routes.push(url)
  })
  const page = {
    data: structuredClone(definition.data),
    setData(patch) { Object.assign(this.data, patch) },
    loadAwareness(options) { return definition.loadAwareness.call(this, options) }
  }

  await definition.onLoad.call(page, {})
  await definition.onShow.call(page)
  assert.equal(observationReads, 1)
  assert.equal(page.data.observationCount, 0)

  definition.onOpenRecordCenter.call(page)
  entries = [{ id: 'obs_return01' }]
  await definition.onShow.call(page)

  assert.deepEqual(routes, ['/subpackages/wellness/pages/center/center'])
  assert.equal(observationReads, 2)
  assert.equal(page.data.observationCount, 1)
})

test('selecting a discovery keyword expands its article before scrolling to its section', () => {
  const calls = []
  let context
  const definition = createBreastAwarenessPageDefinition({
    pageScrollTo(options) {
      assert.equal(context.data.expandedArticleId, 'one')
      assert.equal(context.data.highlightedTargetId, 'awareness-section-one-0')
      calls.push(options)
    }
  })
  context = {
    data: { articles: [{ id: 'one', sections: [{}], discoverKeywords: [{ id: 'detail', label: '详情', sectionIndex: 0 }] }], navigationRun: 0 },
    setData(patch, done) { Object.assign(this.data, patch); if (done) done() }
  }

  definition.onSelectKeyword.call(context, { currentTarget: { dataset: { keywordId: 'detail' } } })

  assert.equal(context.data.expandedArticleId, 'one')
  assert.equal(context.data.highlightedTargetId, 'awareness-section-one-0')
  assert.equal(context.data.navigationRun, 1)
  assert.deepEqual(calls, [{ selector: '#awareness-section-one-0', duration: 320 }])
})

test('selecting an article overview keyword scrolls to the expanded article card', () => {
  const calls = []
  const definition = createBreastAwarenessPageDefinition({ pageScrollTo: (options) => calls.push(options) })
  const context = {
    data: { articles: [{ id: 'one', sections: [{}], discoverKeywords: [{ id: 'overview', label: '概览', sectionIndex: null }] }], navigationRun: 0 },
    setData(patch, done) { Object.assign(this.data, patch); if (done) done() }
  }

  definition.onSelectKeyword.call(context, { currentTarget: { dataset: { keywordId: 'overview' } } })

  assert.equal(context.data.expandedArticleId, 'one')
  assert.equal(context.data.highlightedTargetId, 'awareness-article-one')
  assert.deepEqual(calls, [{ selector: '#awareness-article-one', duration: 320 }])
})

test('selecting an unknown discovery keyword does not scroll or change navigation state', () => {
  const calls = []
  const definition = createBreastAwarenessPageDefinition({ pageScrollTo: (options) => calls.push(options) })
  const context = {
    data: { articles: [{ id: 'one', sections: [], discoverKeywords: [] }], expandedArticleId: '', highlightedTargetId: '', navigationRun: 0 },
    setData(patch, done) { Object.assign(this.data, patch); if (done) done() }
  }

  definition.onSelectKeyword.call(context, { currentTarget: { dataset: { keywordId: 'unknown' } } })

  assert.equal(context.data.expandedArticleId, '')
  assert.equal(context.data.highlightedTargetId, '')
  assert.equal(context.data.navigationRun, 0)
  assert.deepEqual(calls, [])
})

test('a scroll failure keeps the selected discovery article expanded', () => {
  const definition = createBreastAwarenessPageDefinition({ pageScrollTo() { throw new Error('scroll unavailable') } })
  const context = {
    data: { articles: [{ id: 'one', sections: [{}], discoverKeywords: [{ id: 'detail', label: '详情', sectionIndex: 0 }] }], navigationRun: 0 },
    setData(patch, done) { Object.assign(this.data, patch); if (done) done() }
  }

  assert.doesNotThrow(() => definition.onSelectKeyword.call(context, { currentTarget: { dataset: { keywordId: 'detail' } } }))
  assert.equal(context.data.expandedArticleId, 'one')
  assert.equal(context.data.highlightedTargetId, 'awareness-section-one-0')
  assert.equal(context.data.navigationRun, 1)
})

test('expanded awareness articles render a local illustration before sources and disclaimer', () => {
  const wxml = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/breast-awareness/pages/home/home.wxml'), 'utf8')
  const body = wxml.indexOf('awareness__article-body')
  const image = wxml.indexOf('awareness__article-illustration')
  const alt = wxml.indexOf('awareness__article-alt')
  const caption = wxml.indexOf('awareness__article-caption')
  const source = wxml.indexOf('awareness__article-source')
  const disclaimer = wxml.indexOf('awareness__article-disclaimer')

  assert.equal(body < image && image < alt && alt < caption && caption < source && source < disclaimer, true)
  assert.match(wxml, /src="\{\{item\.illustration\.src\}\}"/)
  assert.match(wxml, /alt="\{\{item\.illustration\.alt\}\}"/)
})

test('expanded awareness articles render every reading layer and complete source identity', () => {
  const wxml = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/breast-awareness/pages/home/home.wxml'), 'utf8')

  assert.match(wxml, /一分钟了解/)
  assert.match(wxml, /item\.keyPoints/)
  assert.match(wxml, /详细说明/)
  assert.match(wxml, /item\.sections/)
  assert.match(wxml, /section\.paragraphs/)
  assert.match(wxml, /section\.bullets/)
  assert.match(wxml, /可以这样做/)
  assert.match(wxml, /item\.actions/)
  assert.match(wxml, /可以和医生讨论/)
  assert.match(wxml, /item\.doctorQuestions/)
  assert.match(wxml, /source\.institution/)
  assert.match(wxml, /source\.title/)
  assert.match(wxml, /source\.year/)
})

test('awareness discovery controls render dynamic keywords and stable navigation targets', () => {
  const wxml = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/breast-awareness/pages/home/home.wxml'), 'utf8')
  const wxss = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/breast-awareness/pages/home/home.wxss'), 'utf8')

  assert.match(wxml, /bindtap="onNextKeywordBatch"/)
  assert.match(wxml, />换一批</)
  assert.match(wxml, /wx:for="\{\{visibleKeywords\}\}"/)
  assert.match(wxml, /data-keyword-id="\{\{item\.id\}\}"/)
  assert.match(wxml, /id="awareness-article-\{\{item\.id\}\}"/)
  assert.match(wxml, /id="awareness-section-\{\{item\.id\}\}-\{\{sectionIndex\}\}"/)
  assert.match(wxml, /awareness--reduced-motion/)
  assert.match(wxss, /\.awareness--reduced-motion \.awareness__target--a/)
  assert.match(wxss, /animation:none/)
  assert.match(wxss, /transform:none/)
  assert.match(wxss, /@media \(prefers-reduced-motion: reduce\)/)
})

test('awareness journey switch copy omits the redundant original-stage wording', () => {
  const wxml = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/breast-awareness/pages/home/home.wxml'), 'utf8')
  assert.match(wxml, /才会进入检查与等待等阶段；已有资料不会被删除。/)
  assert.doesNotMatch(wxml, /检查与等待等原有阶段/)
})

test('awareness home delegates observation CRUD to the daily record center', () => {
  const wxml = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/breast-awareness/pages/home/home.wxml'), 'utf8')
  const routes = []
  const definition = createBreastAwarenessPageDefinition({ navigateTo: ({ url }) => routes.push(url) })

  definition.onOpenRecordCenter.call({})

  assert.deepEqual(routes, ['/subpackages/wellness/pages/center/center'])
  assert.match(wxml, /日常记录中心/)
  assert.match(wxml, /\{\{observationCount\}\}/)
  assert.doesNotMatch(wxml, /observationDraft|onSaveObservation|onEditObservation|onDeleteObservation/)
  assert.equal(typeof definition.onSaveObservation, 'undefined')
  assert.equal(typeof createBreastAwarenessController({}).createObservation, 'undefined')
})
