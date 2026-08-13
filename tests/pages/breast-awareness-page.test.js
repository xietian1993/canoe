const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  AWARENESS_ROUTE,
  SCIENCE_LIBRARY_ROUTE,
  createBreastAwarenessController,
  createBreastAwarenessPageDefinition
} = require('../../miniprogram/subpackages/breast-awareness/pages/home/home')
const {
  createBreastAwarenessRouteDefinition
} = require('../../miniprogram/pages/breast-awareness/breast-awareness')
const { getAwarenessArticleById } = require('../../miniprogram/subpackages/breast-awareness/content')

function loadPageModule(relativePath) {
  const filename = path.resolve(__dirname, relativePath)
  return fs.existsSync(filename) ? require(filename) : {}
}

const articlePage = loadPageModule('../../miniprogram/subpackages/breast-awareness/pages/article/article.js')
const profilePage = loadPageModule('../../miniprogram/subpackages/breast-awareness/pages/profile/profile.js')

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
  assert.equal(Object.hasOwn(result.data, 'discussionChecklist'), false)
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
  assert.equal(result.data.experienceMode, 'care-journey')
})

test('awareness home mode loading defaults legacy users and rejects malformed values before content reads', async () => {
  let observationReads = 0
  const repository = {
    getProfile: async () => ({ ok: true, data: { stageId: 'check-waiting', consent } }),
    listAwarenessObservations: async () => { observationReads += 1; return { ok: true, data: { entries: [] } } }
  }
  const legacy = await createBreastAwarenessController({
    repository: { ...repository, getExperienceMode: async () => ({ ok: true, data: undefined }) }
  }).load({})
  assert.equal(legacy.ok, true)
  assert.equal(legacy.data.experienceMode, 'care-journey')
  assert.equal(legacy.data.isReadOnly, true)

  const malformed = await createBreastAwarenessController({
    repository: { ...repository, getExperienceMode: async () => ({ ok: true, data: 'unexpected-mode' }) }
  }).load({})
  assert.equal(malformed.ok, false)
  assert.equal(malformed.error.code, 'INVALID_EXPERIENCE_MODE')
  assert.equal(observationReads, 1)
})

test('compatibility awareness route derives preview from authoritative mode and retries failures', async () => {
  const routes = []
  let modeResult = { ok: false, error: { code: 'STORAGE_READ_FAILED', message: 'mode unreadable' } }
  const definition = createBreastAwarenessRouteDefinition({
    getRepository: () => ({ getExperienceMode: async () => modeResult }),
    redirectTo: ({ url }) => routes.push(url)
  })
  const page = {
    data: structuredClone(definition.data),
    setData(patch) { Object.assign(this.data, patch) },
    loadAwarenessRoute: definition.loadAwarenessRoute
  }

  await definition.onLoad.call(page, {})
  assert.equal(page.data.viewState, 'error')
  assert.deepEqual(routes, [])

  modeResult = { ok: true, data: 'unexpected-mode' }
  await definition.onRetry.call(page)
  assert.equal(page.data.viewState, 'error')
  assert.deepEqual(routes, [])

  modeResult = { ok: true, data: 'care-journey' }
  await definition.onRetry.call(page)
  modeResult = { ok: true, data: 'awareness' }
  await definition.loadAwarenessRoute.call(page)
  assert.deepEqual(routes, [
    '/subpackages/breast-awareness/pages/home/home?preview=1',
    '/subpackages/breast-awareness/pages/home/home'
  ])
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
  assert.equal(context.data.activePrimaryId, 'journey')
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

test('article cards and discovery keywords navigate to the independent reading page', () => {
  const routes = []
  const definition = createBreastAwarenessPageDefinition({ navigateTo: ({ url }) => routes.push(url) })
  const context = {
    data: { articles: [{ id: 'one', sections: [{ sectionId: 'detail' }], discoverKeywords: [{ id: 'detail', label: '详情', sectionId: 'detail' }] }] }
  }

  definition.onOpenArticle.call(context, { currentTarget: { dataset: { articleId: 'one' } } })
  definition.onSelectKeyword.call(context, { currentTarget: { dataset: { keywordId: 'detail' } } })

  assert.deepEqual(routes, [
    '/subpackages/breast-awareness/pages/article/article?id=one',
    '/subpackages/breast-awareness/pages/article/article?id=one&sectionId=detail'
  ])
})

test('unknown discovery keywords and malformed article ids never navigate', () => {
  const routes = []
  const definition = createBreastAwarenessPageDefinition({ navigateTo: ({ url }) => routes.push(url) })
  const context = {
    data: { articles: [{ id: 'one', sections: [], discoverKeywords: [] }] }
  }

  definition.onSelectKeyword.call(context, { currentTarget: { dataset: { keywordId: 'unknown' } } })
  definition.onOpenArticle.call(context, { currentTarget: { dataset: { articleId: '../unsafe' } } })

  assert.deepEqual(routes, [])
})

test('awareness home renders only reading summaries, recent records and the profile entrance', () => {
  const wxml = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/breast-awareness/pages/home/home.wxml'), 'utf8')

  assert.match(wxml, /item\.category/)
  assert.match(wxml, /item\.summary/)
  assert.match(wxml, /item\.readMinutes/)
  assert.match(wxml, /查看完整内容/)
  assert.match(wxml, /最近记录/)
  assert.match(wxml, /bindtap="onOpenProfile"/)
  assert.doesNotMatch(wxml, /item\.sections|item\.body|item\.oneMinute|item\.keyPoints|item\.actions|item\.doctorQuestions/)
})

test('the independent article page renders every reading layer in order with a packaged image', () => {
  const filename = path.resolve(__dirname, '../../miniprogram/subpackages/breast-awareness/pages/article/article.wxml')
  assert.equal(fs.existsSync(filename), true)
  const wxml = fs.existsSync(filename) ? fs.readFileSync(filename, 'utf8') : ''
  const oneMinute = wxml.indexOf('一分钟了解')
  const details = wxml.indexOf('详细说明')
  const observation = wxml.indexOf('观察记录')
  const care = wxml.indexOf('预约就诊')
  const questions = wxml.indexOf('可以和医生讨论')
  const image = wxml.indexOf('awareness__article-illustration')
  const source = wxml.indexOf('awareness__article-source')
  const disclaimer = wxml.indexOf('awareness__article-disclaimer')

  assert.equal(oneMinute < details && details < observation && observation < care && care < questions && questions < image && image < source && source < disclaimer, true)
  assert.match(wxml, /article\.oneMinute/)
  assert.match(wxml, /article\.sections/)
  assert.match(wxml, /section\.paragraphs/)
  assert.match(wxml, /section\.bullets/)
  assert.match(wxml, /article\.observeAndRecord/)
  assert.match(wxml, /article\.careGuidance\.appointment/)
  assert.match(wxml, /article\.careGuidance\.urgent/)
  assert.match(wxml, /article\.doctorQuestions/)
  assert.match(wxml, /src="\{\{article\.illustration\.src\}\}"/)
  assert.match(getAwarenessArticleById('daily-changes').illustration.src, /^\/subpackages\/breast-awareness\/assets\/illustrations\/[a-z0-9-]+\.jpg$/)
  assert.match(wxml, /source\.institution/)
  assert.match(wxml, /source\.title/)
  assert.match(wxml, /source\.year/)
})

test('awareness discovery controls render dynamic keywords without in-home section anchors', () => {
  const wxml = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/breast-awareness/pages/home/home.wxml'), 'utf8')

  assert.match(wxml, /bindtap="onNextKeywordBatch"/)
  assert.match(wxml, />换一批</)
  assert.match(wxml, /wx:for="\{\{visibleKeywords\}\}"/)
  assert.match(wxml, /data-keyword-id="\{\{item\.id\}\}"/)
  assert.doesNotMatch(wxml, /awareness-section-/)
})

test('article page validates ids before lookup, rejects unknown ids and scrolls only to an existing section', async () => {
  assert.equal(typeof articlePage.createAwarenessArticleDefinition, 'function')
  const lookedUp = []
  const scrolls = []
  const article = { id: 'one', title: '文章', sections: [{ sectionId: 'first-section', title: '第一节' }] }
  const definition = articlePage.createAwarenessArticleDefinition({
    getArticleById(id) { lookedUp.push(id); return id === 'one' ? article : null },
    getPetRepository: () => ({ getProfile: async () => ({ ok: true, data: { reducedMotion: false } }) }),
    wxApi: { pageScrollTo(options) { scrolls.push(options) } },
    setTimeout() { return 'finite-highlight' }
  })
  const page = { data: structuredClone(definition.data), setData(patch, done) { Object.assign(this.data, patch); if (done) done() } }

  definition.onLoad.call(page, { id: '../unsafe', section: '0' })
  assert.deepEqual(lookedUp, [])
  assert.equal(page.data.viewState, 'error')
  assert.equal(page.data.article, null)

  definition.onLoad.call(page, { id: 'missing' })
  assert.deepEqual(lookedUp, ['missing'])
  assert.equal(page.data.viewState, 'error')
  assert.equal(page.data.article, null)

  definition.onLoad.call(page, { id: 'one', sectionId: 'first-section' })
  await definition.onReady.call(page)
  assert.equal(page.data.viewState, 'ready')
  assert.equal(page.data.article.id, 'one')
  assert.deepEqual(scrolls, [{ selector: '#awareness-section-first-section', duration: 280 }])
})

test('article page ignores malformed, negative and missing section targets without hiding valid content', async () => {
  assert.equal(typeof articlePage.createAwarenessArticleDefinition, 'function')
  const scrolls = []
  const definition = articlePage.createAwarenessArticleDefinition({
    getArticleById: () => ({ id: 'one', sections: [{}] }),
    getPetRepository: () => ({ getProfile: async () => ({ ok: true, data: { reducedMotion: false } }) }),
    wxApi: { pageScrollTo(options) { scrolls.push(options) } }
  })
  for (const section of ['-1', '1.5', '01', '1']) {
    const page = { data: structuredClone(definition.data), setData(patch, done) { Object.assign(this.data, patch); if (done) done() } }
    definition.onLoad.call(page, { id: 'one', section })
    await definition.onReady.call(page)
    assert.equal(page.data.viewState, 'ready')
  }
  assert.deepEqual(scrolls, [])
})

test('article errors offer a safe return to daily awareness', () => {
  assert.equal(typeof articlePage.createAwarenessArticleDefinition, 'function')
  const routes = []
  const definition = articlePage.createAwarenessArticleDefinition({
    getArticleById: () => null,
    wxApi: { redirectTo: ({ url }) => routes.push(url) }
  })
  definition.onReturnHome.call({})
  assert.deepEqual(routes, ['/subpackages/breast-awareness/pages/home/home'])
  const filename = path.resolve(__dirname, '../../miniprogram/subpackages/breast-awareness/pages/article/article.wxml')
  assert.equal(fs.existsSync(filename), true)
  const wxml = fs.existsSync(filename) ? fs.readFileSync(filename, 'utf8') : ''
  assert.match(wxml, /返回日常关注/)
})

test('profile page loads and saves discussion-only details without entering pet context', async () => {
  assert.equal(typeof profilePage.createAwarenessProfileDefinition, 'function')
  const saves = []
  const journeyRepository = {
    getProfile: async () => ({ ok: true, data: { consent } }),
    getExperienceMode: async () => ({ ok: true, data: 'awareness' }),
    getAwarenessProfile: async () => ({ ok: true, data: profile() }),
    saveAwarenessProfile: async (input) => {
      saves.push(structuredClone(input))
      return { ok: true, data: { ...profile(), ...input, updatedAt: 2 } }
    }
  }
  const definition = profilePage.createAwarenessProfileDefinition({ journeyRepository, wxApi: {} })
  const page = { data: structuredClone(definition.data), setData(patch) { Object.assign(this.data, patch) } }

  await definition.onLoad.call(page)
  definition.onAgeChange.call(page, { detail: { value: '2' } })
  await definition.onSaveProfile.call(page)

  assert.equal(page.data.viewState, 'ready')
  assert.deepEqual(saves, [{ ageBand: '40-49', familyHistory: profile().familyHistory }])
  assert.equal(page.data.discussionChecklist.some((item) => /风险等级|低风险|高风险|诊断/.test(item)), false)
  const sourceFile = path.resolve(__dirname, '../../miniprogram/subpackages/breast-awareness/pages/profile/profile.js')
  assert.equal(fs.existsSync(sourceFile), true)
  const source = fs.existsSync(sourceFile) ? fs.readFileSync(sourceFile, 'utf8') : ''
  assert.doesNotMatch(source, /petRepository|getPetRepository|pet-avatar|companion/i)
})

test('direct profile routing sends missing consent to onboarding without reading awareness details', async () => {
  let awarenessReads = 0
  const routes = []
  const definition = profilePage.createAwarenessProfileDefinition({
    journeyRepository: {
      getProfile: async () => ({ ok: true, data: { consent: null } }),
      getExperienceMode: async () => ({ ok: true, data: 'awareness' }),
      getAwarenessProfile: async () => { awarenessReads += 1; return { ok: true, data: profile() } }
    },
    wxApi: { reLaunch: ({ url }) => routes.push(url) }
  })
  const page = { data: structuredClone(definition.data), setData(patch) { Object.assign(this.data, patch) } }

  const result = await definition.onLoad.call(page, {})

  assert.equal(result.ok, false)
  assert.equal(awarenessReads, 0)
  assert.equal(page.data.viewState, 'redirecting')
  assert.deepEqual(routes, ['/pages/onboarding/onboarding'])
})

test('direct profile routing derives care-journey read-only state from the repository without trusting preview', async () => {
  let saves = 0
  const definition = profilePage.createAwarenessProfileDefinition({
    journeyRepository: {
      getProfile: async () => ({ ok: true, data: { consent } }),
      getExperienceMode: async () => ({ ok: true, data: 'care-journey' }),
      getAwarenessProfile: async () => ({ ok: true, data: profile() }),
      saveAwarenessProfile: async () => { saves += 1; return { ok: true, data: profile() } }
    },
    wxApi: {}
  })
  const page = { data: structuredClone(definition.data), setData(patch) { Object.assign(this.data, patch) } }

  await definition.onLoad.call(page, {})
  definition.onAgeChange.call(page, { detail: { value: '2' } })
  const result = await definition.onSaveProfile.call(page)

  assert.equal(page.data.viewState, 'ready')
  assert.equal(page.data.isReadOnly, true)
  assert.equal(page.data.awarenessProfile.ageBand, '30-39')
  assert.equal(result.ok, false)
  assert.equal(saves, 0)
})

test('profile mode read failures and malformed values show a retryable error without reading details', async () => {
  for (const modeResult of [
    { ok: false, error: { code: 'STORAGE_READ_FAILED', message: 'read failed' } },
    { ok: true, data: '' },
    { ok: true, data: 'unexpected-mode' }
  ]) {
    let awarenessReads = 0
    const definition = profilePage.createAwarenessProfileDefinition({
      journeyRepository: {
        getProfile: async () => ({ ok: true, data: { consent } }),
        getExperienceMode: async () => modeResult,
        getAwarenessProfile: async () => { awarenessReads += 1; return { ok: true, data: profile() } }
      },
      wxApi: {}
    })
    const page = { data: structuredClone(definition.data), setData(patch) { Object.assign(this.data, patch) } }

    const result = await definition.onLoad.call(page, {})

    assert.equal(result.ok, false)
    assert.equal(awarenessReads, 0)
    assert.equal(page.data.viewState, 'error')
    assert.match(page.data.errorMessage, /使用方向/)
  }
})

test('preview can force valid awareness mode read-only but can never grant edit access', async () => {
  let saves = 0
  const definition = profilePage.createAwarenessProfileDefinition({
    journeyRepository: {
      getProfile: async () => ({ ok: true, data: { consent } }),
      getExperienceMode: async () => ({ ok: true, data: 'awareness' }),
      getAwarenessProfile: async () => ({ ok: true, data: profile() }),
      saveAwarenessProfile: async () => { saves += 1; return { ok: true, data: profile() } }
    },
    wxApi: {}
  })
  const page = { data: structuredClone(definition.data), setData(patch) { Object.assign(this.data, patch) } }

  await definition.onLoad.call(page, { preview: '1' })
  const result = await definition.onSaveProfile.call(page)

  assert.equal(page.data.isReadOnly, true)
  assert.equal(result.ok, false)
  assert.equal(saves, 0)
})

test('profile save rechecks mode and blocks a change to care-journey without mutating the loaded profile', async () => {
  let mode = 'awareness'
  let saves = 0
  const definition = profilePage.createAwarenessProfileDefinition({
    journeyRepository: {
      getProfile: async () => ({ ok: true, data: { consent } }),
      getExperienceMode: async () => ({ ok: true, data: mode }),
      getAwarenessProfile: async () => ({ ok: true, data: profile() }),
      saveAwarenessProfile: async () => { saves += 1; return { ok: true, data: profile() } }
    },
    wxApi: {}
  })
  const page = { data: structuredClone(definition.data), setData(patch) { Object.assign(this.data, patch) } }

  await definition.onLoad.call(page, {})
  const before = structuredClone(page.data.awarenessProfile)
  mode = 'care-journey'
  const result = await definition.onSaveProfile.call(page)

  assert.equal(result.ok, false)
  assert.equal(saves, 0)
  assert.deepEqual(page.data.awarenessProfile, before)
  assert.equal(page.data.isReadOnly, true)
  assert.match(page.data.actionNotice, /不可修改|只读/)
})

test('profile save rechecks consent and redirects safely when consent changed after load', async () => {
  let accepted = true
  let saves = 0
  const routes = []
  const definition = profilePage.createAwarenessProfileDefinition({
    journeyRepository: {
      getProfile: async () => ({ ok: true, data: { consent: accepted ? consent : null } }),
      getExperienceMode: async () => ({ ok: true, data: 'awareness' }),
      getAwarenessProfile: async () => ({ ok: true, data: profile() }),
      saveAwarenessProfile: async () => { saves += 1; return { ok: true, data: profile() } }
    },
    wxApi: { reLaunch: ({ url }) => routes.push(url) }
  })
  const page = { data: structuredClone(definition.data), setData(patch) { Object.assign(this.data, patch) } }

  await definition.onLoad.call(page, {})
  const before = structuredClone(page.data.awarenessProfile)
  accepted = false
  const result = await definition.onSaveProfile.call(page)

  assert.equal(result.ok, false)
  assert.equal(saves, 0)
  assert.deepEqual(page.data.awarenessProfile, before)
  assert.match(page.data.actionNotice, /隐私确认/)
  assert.deepEqual(routes, ['/pages/onboarding/onboarding'])
})

test('awareness home opens the independent profile page', () => {
  const routes = []
  const definition = createBreastAwarenessPageDefinition({ navigateTo: ({ url }) => routes.push(url) })
  definition.onOpenProfile.call({ data: { isReadOnly: false } })
  assert.deepEqual(routes, ['/subpackages/breast-awareness/pages/profile/profile'])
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

test('awareness home primary navigation is resolver-driven without requiring a treatment stage', () => {
  const routes = []
  const definition = createBreastAwarenessPageDefinition({
    navigateTo: ({ url }) => routes.push(['navigateTo', url]),
    reLaunch: ({ url }) => routes.push(['reLaunch', url])
  })
  const page = { data: { experienceMode: 'awareness' } }
  for (const id of ['journey', 'record', 'companion', 'profile', 'unknown']) {
    definition.onNavSelect.call(page, { detail: { id } })
  }

  assert.deepEqual(routes, [
    ['reLaunch', '/subpackages/wellness/pages/center/center'],
    ['reLaunch', '/pages/companion/companion'],
    ['reLaunch', '/pages/profile/profile']
  ])

  page.data.experienceMode = 'care-journey'
  definition.onNavSelect.call(page, { detail: { id: 'journey' } })
  assert.deepEqual(routes.at(-1), ['reLaunch', '/pages/journey/journey'])

  const wxml = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/breast-awareness/pages/home/home.wxml'), 'utf8')
  const styles = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/breast-awareness/pages/home/home.wxss'), 'utf8')
  assert.match(wxml, /<bottom-nav[^>]*active="\{\{activePrimaryId\}\}"[^>]*mode="\{\{experienceMode\}\}"/)
  assert.match(styles, /\.awareness\s*>\s*bottom-nav\s*\{[^}]*position:\s*fixed/s)
})

test('awareness outer search sends one normalized query without placing it in the route or changing mode', () => {
  const routes = []
  const emitted = []
  let succeed
  const definition = createBreastAwarenessPageDefinition({
    navigateTo(options) {
      routes.push(options.url)
      succeed = options.success
    }
  })
  const page = {
    data: Object.assign({}, definition.data, { experienceMode: 'awareness', isReadOnly: false }),
    setData(patch) { Object.assign(this.data, patch) }
  }

  definition.onScienceSearchInput.call(page, { detail: { value: '  HER2\n  2+  ' } })
  definition.onOpenScienceLibrary.call(page)

  assert.equal(SCIENCE_LIBRARY_ROUTE, '/subpackages/science-library/pages/search/search')
  assert.deepEqual(routes, [SCIENCE_LIBRARY_ROUTE])
  assert.deepEqual(emitted, [])
  const result = { eventChannel: { emit(name, payload) { emitted.push([name, payload]) } } }
  succeed(result)
  succeed(result)
  assert.deepEqual(emitted, [['scienceQuery', { query: 'HER2 2+' }]])
  assert.equal(page.data.experienceMode, 'awareness')
  assert.equal(page.data.isReadOnly, false)
  assert.equal(routes[0].includes('?'), false)
})

test('awareness outer search still opens browse mode without a usable EventChannel', () => {
  const routes = []
  for (const result of [undefined, { eventChannel: { emit: 'not-a-function' } }]) {
    const definition = createBreastAwarenessPageDefinition({
      navigateTo(options) {
        routes.push(options.url)
        assert.doesNotThrow(() => options.success(result))
      }
    })
    const page = {
      data: structuredClone(definition.data),
      setData(patch) { Object.assign(this.data, patch) }
    }
    assert.doesNotThrow(() => definition.onScienceSearchInput.call(page, { detail: { value: { private: true } } }))
    page.data.scienceQuery = '问'.repeat(81)
    assert.doesNotThrow(() => definition.onOpenScienceLibrary.call(page))
  }

  assert.deepEqual(routes, [SCIENCE_LIBRARY_ROUTE, SCIENCE_LIBRARY_ROUTE])
})

test('awareness outer search validates raw Unicode before whitespace normalization', () => {
  const navigations = []
  const emitted = []
  const definition = createBreastAwarenessPageDefinition({ navigateTo(options) { navigations.push(options) } })
  const page = {
    data: structuredClone(definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }
  const channelResult = { eventChannel: { emit(name, payload) { emitted.push([name, payload]) } } }
  const open = (query) => {
    page.data.scienceQuery = query
    definition.onOpenScienceLibrary.call(page)
    navigations.at(-1).success(channelResult)
  }

  open('问'.repeat(79) + '  ')
  open(`HER2${String.fromCharCode(0xD800)}`)
  open(`HER2${String.fromCharCode(0xDC00)}`)
  const astralBoundary = '😀'.repeat(80)
  open(astralBoundary)

  assert.deepEqual(navigations.map(({ url }) => url), Array(4).fill(SCIENCE_LIBRARY_ROUTE))
  assert.deepEqual(emitted, [['scienceQuery', { query: astralBoundary }]])
})

test('awareness outer search owns only one navigation while a tap is in flight', () => {
  const navigations = []
  const emitted = []
  const definition = createBreastAwarenessPageDefinition({ navigateTo(options) { navigations.push(options) } })
  const page = {
    data: Object.assign({}, definition.data, { scienceQuery: 'HER2 2+' }),
    setData(patch) { Object.assign(this.data, patch) }
  }

  definition.onOpenScienceLibrary.call(page)
  definition.onOpenScienceLibrary.call(page)
  assert.equal(navigations.length, 1)

  const result = { eventChannel: { emit(name, payload) { emitted.push([name, payload]) } } }
  navigations[0].success(result)
  navigations[0].success(result)
  assert.deepEqual(emitted, [['scienceQuery', { query: 'HER2 2+' }]])
})

test('awareness outer search releases failed and thrown navigation ownership for retry', () => {
  const navigations = []
  const emitted = []
  let attempts = 0
  let throwNext = false
  const definition = createBreastAwarenessPageDefinition({
    navigateTo(options) {
      attempts += 1
      if (throwNext) {
        throwNext = false
        throw new Error('native navigation threw')
      }
      navigations.push(options)
    }
  })
  const page = {
    data: Object.assign({}, definition.data, { scienceQuery: 'HER2 2+' }),
    setData(patch) { Object.assign(this.data, patch) }
  }
  const result = { eventChannel: { emit(name, payload) { emitted.push([name, payload]) } } }

  definition.onOpenScienceLibrary.call(page)
  assert.equal(typeof navigations[0].fail, 'function')
  navigations[0].fail()
  navigations[0].success(result)
  assert.deepEqual(emitted, [])

  definition.onOpenScienceLibrary.call(page)
  navigations[1].success(result)
  assert.deepEqual(emitted, [['scienceQuery', { query: 'HER2 2+' }]])

  throwNext = true
  definition.onOpenScienceLibrary.call(page)
  definition.onOpenScienceLibrary.call(page)
  navigations[2].success(result)
  assert.equal(attempts, 4)
  assert.equal(emitted.length, 2)
})

test('awareness route-induced hide keeps the outer-search handoff alive through success', () => {
  const navigations = []
  const emitted = []
  const definition = createBreastAwarenessPageDefinition({ navigateTo(options) { navigations.push(options) } })
  const page = {
    data: Object.assign({}, definition.data, { scienceQuery: 'HER2 2+' }),
    setData(patch) { Object.assign(this.data, patch) }
  }
  const result = { eventChannel: { emit(name, payload) { emitted.push([name, payload]) } } }

  definition.onOpenScienceLibrary.call(page)
  definition.onHide.call(page)
  navigations[0].success(result)
  navigations[0].success(result)

  assert.deepEqual(emitted, [['scienceQuery', { query: 'HER2 2+' }]])
})

test('awareness return invalidates an unfinished hidden outer-search handoff and permits retry', () => {
  const navigations = []
  const emitted = []
  const definition = createBreastAwarenessPageDefinition({ navigateTo(options) { navigations.push(options) } })
  const page = {
    data: Object.assign({}, definition.data, { scienceQuery: 'HER2 2+' }),
    setData(patch) { Object.assign(this.data, patch) },
    loadAwareness() {}
  }
  const result = { eventChannel: { emit(name, payload) { emitted.push([name, payload]) } } }

  definition.onOpenScienceLibrary.call(page)
  definition.onHide.call(page)
  page._awarenessHasShown = true
  definition.onShow.call(page)
  definition.onOpenScienceLibrary.call(page)
  navigations[0].success(result)
  assert.deepEqual(emitted, [])
  assert.equal(navigations.length, 2)

  definition.onOpenScienceLibrary.call(page)
  assert.equal(navigations.length, 2)
  navigations[1].success(result)
  assert.equal(emitted.length, 1)
})

test('awareness unload invalidates an unfinished outer-search handoff', () => {
  const navigations = []
  const emitted = []
  const definition = createBreastAwarenessPageDefinition({ navigateTo(options) { navigations.push(options) } })
  const page = {
    data: Object.assign({}, definition.data, { scienceQuery: 'HER2 2+' }),
    setData(patch) { Object.assign(this.data, patch) }
  }

  definition.onOpenScienceLibrary.call(page)
  definition.onUnload.call(page)
  navigations[0].success({ eventChannel: { emit(name, payload) { emitted.push([name, payload]) } } })

  assert.deepEqual(emitted, [])
})

test('awareness search entry sits between the hero and primary content with wrapping accessible controls', () => {
  const root = path.resolve(__dirname, '../../miniprogram/subpackages/breast-awareness/pages/home/home')
  const wxml = fs.readFileSync(`${root}.wxml`, 'utf8')
  const wxss = fs.readFileSync(`${root}.wxss`, 'utf8')
  const hero = wxml.indexOf('awareness__hero')
  const entry = wxml.indexOf('awareness__science-search')
  const primary = wxml.indexOf('awareness__pet-card')

  assert.equal(hero < entry && entry < primary, true)
  assert.match(wxml, /<input[^>]+value="\{\{scienceQuery\}\}"[^>]+aria-label="搜索科学资料库"[^>]+bindinput="onScienceSearchInput"[^>]+bindconfirm="onOpenScienceLibrary"/s)
  assert.match(wxml, /<text class="awareness__science-search-hint">[^<]+<\/text>/)
  assert.match(wxml, /<button[^>]+class="awareness__science-search-submit ui-action-button"[^>]+bindtap="onOpenScienceLibrary"/s)
  assert.match(wxss, /\.awareness__science-search-row\s*\{[^}]*display:\s*flex[^}]*flex-wrap:\s*wrap/s)
  assert.match(wxss, /\.awareness__science-search-input[^\{]*\{[^}]*min-height:\s*88rpx[^}]*min-width:\s*0/s)
  assert.match(wxss, /\.awareness__science-search-submit[^\{]*\{[^}]*min-height:\s*88rpx[^}]*white-space:\s*normal[^}]*overflow-wrap:\s*anywhere/s)
  assert.match(wxss, /\.awareness__science-search-hint[^\{]*\{[^}]*white-space:\s*normal[^}]*overflow-wrap:\s*anywhere/s)
  assert.match(wxss, /@media\s*\(max-width\s*:\s*500px\)[\s\S]*\.awareness__science-search-row[^\{]*\{[^}]*flex-direction:\s*column/s)
})
