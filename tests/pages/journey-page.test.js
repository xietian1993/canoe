const test = require('node:test')
const assert = require('node:assert/strict')

const {
  EDIT_STAGE_ROUTE,
  createJourneyController,
  createJourneyPageDefinition,
  latestPrivateRecord,
  profileCanEnterJourney
} = require('../../miniprogram/pages/journey/journey')
const { resolveHeaderTopPx } = require('../../miniprogram/utils/safe-area')

function validRecord(overrides = {}) {
  return Object.assign({
    id: '100-1',
    createdAt: 100,
    stageId: 'surgery-recovery',
    moodId: 'worried',
    note: '今天慢慢来。',
    visibility: 'private'
  }, overrides)
}

test('journey preview ignores a newer malformed private record and keeps the newest valid private record', () => {
  const valid = validRecord()
  const malformedNewer = validRecord({
    id: '200-1',
    createdAt: 200,
    stageId: 'not-a-stage'
  })

  assert.equal(latestPrivateRecord([valid, malformedNewer]), valid)
})

test('journey preview rejects malformed private timestamps before selecting the latest valid record', () => {
  const valid = validRecord()
  const invalidNegativeTime = validRecord({ id: '300-1', createdAt: -1 })
  const invalidFractionalTime = validRecord({ id: '301-1', createdAt: 301.5 })
  const invalidUnsafeTime = validRecord({ id: '302-1', createdAt: Number.MAX_SAFE_INTEGER + 1 })

  assert.equal(latestPrivateRecord([invalidNegativeTime, valid, invalidFractionalTime, invalidUnsafeTime]), valid)
})

test('journey entry gate requires canonical current consent rather than an accepted flag alone', () => {
  const profile = (consent) => ({ stageId: 'surgery-recovery', consent })

  assert.equal(profileCanEnterJourney(profile({ accepted: true, version: 'v1', updatedAt: 1 })), true)
  assert.equal(profileCanEnterJourney(profile({ accepted: true, version: '2026-08-01', updatedAt: 1 })), false)
  assert.equal(profileCanEnterJourney(profile({ accepted: true, version: 'v1', updatedAt: Number.NaN })), false)
  assert.equal(profileCanEnterJourney(profile({ accepted: false, version: 'v1', updatedAt: 1 })), false)
})

test('journey opens onboarding in isolated stage edit mode', () => {
  const routes = []
  const definition = createJourneyPageDefinition({
    navigateTo: (options) => routes.push(options.url)
  })

  definition.onEditStage.call({})

  assert.equal(EDIT_STAGE_ROUTE, '/pages/onboarding/onboarding?mode=edit-stage')
  assert.deepEqual(routes, [EDIT_STAGE_ROUTE])
})

test('journey custom header starts below the iPhone menu capsule and notch', () => {
  const wxApi = {
    getWindowInfo: () => ({ statusBarHeight: 47 }),
    getMenuButtonBoundingClientRect: () => ({ bottom: 91 })
  }
  const definition = createJourneyPageDefinition({ getWxApi: () => wxApi })
  const page = {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch) },
    applySafeLayout: definition.applySafeLayout
  }

  definition.onLoad.call(page)

  assert.equal(resolveHeaderTopPx(wxApi), 101)
  assert.equal(page.data.headerStyle, 'padding-top: 101px;')
})

test('journey garden stage buttons open the canonical stage detail page', () => {
  const routes = []
  const definition = createJourneyPageDefinition({
    navigateTo: (options) => routes.push(options.url)
  })
  const page = { openStage: definition.openStage }

  definition.onStageSelect.call(page, {
    currentTarget: { dataset: { stageId: 'follow-up-life' } }
  })
  definition.onStageSelect.call(page, {
    currentTarget: { dataset: { stageId: 'not-a-stage' } }
  })

  assert.deepEqual(routes, ['/pages/stage-detail/stage-detail?stageId=follow-up-life'])
})

test('journey carries the latest companion feeling into its mascot expression and response', async () => {
  const repository = {
    getProfile: async () => ({
      ok: true,
      data: { stageId: 'surgery-recovery', consent: { accepted: true, version: 'v1', updatedAt: 1 } }
    }),
    listJourneyRecords: async () => ({ ok: true, data: [] }),
    getCompanionFeeling: async () => ({ ok: true, data: { feelingId: 'sad', updatedAt: 2 } })
  }

  const result = await createJourneyController({ repository }).load()

  assert.equal(result.ok, true)
  assert.deepEqual(result.data.companion, {
    feelingId: 'sad',
    pose: 'sad',
    assetPath: '/assets/companion/companion-sad.png',
    copy: '难过也有人陪'
  })
})

test('journey uses a neutral companion when no saved feeling is available', async () => {
  const repository = {
    getProfile: async () => ({
      ok: true,
      data: { stageId: 'surgery-recovery', consent: { accepted: true, version: 'v1', updatedAt: 1 } }
    }),
    listJourneyRecords: async () => ({ ok: true, data: [] })
  }

  const result = await createJourneyController({ repository }).load()

  assert.deepEqual(result.data.companion, {
    feelingId: null,
    pose: 'neutral',
    assetPath: '/assets/companion/companion-neutral.png',
    copy: '我想被陪一会儿'
  })
})
