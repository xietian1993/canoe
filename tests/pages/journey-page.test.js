const test = require('node:test')
const assert = require('node:assert/strict')

const {
  EDIT_STAGE_ROUTE,
  createJourneyController,
  createJourneyPageDefinition,
  latestEmotionEvent,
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

  const healthRepository = {
    migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
    listHealthEvents: async () => ({ ok: true, data: [] })
  }
  const result = await createJourneyController({ repository, healthRepository }).load()

  assert.equal(result.ok, true)
  assert.deepEqual(result.data.companion, {
    feelingId: 'sad',
    pose: 'sad',
    assetPath: '/assets/companion/companion-sad.png',
    copy: '难过也有人陪',
    motionProfile: 'grounding'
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

  const healthRepository = {
    migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
    listHealthEvents: async () => ({ ok: true, data: [] })
  }
  const result = await createJourneyController({ repository, healthRepository }).load()

  assert.deepEqual(result.data.companion, {
    feelingId: null,
    pose: 'neutral',
    assetPath: '/assets/companion/companion-neutral.png',
    copy: '我想被陪一会儿',
    motionProfile: 'steady'
  })
})

test('journey migrates then previews the latest active v2 emotion snapshot', async () => {
  const calls = []
  const repository = {
    getProfile: async () => ({
      ok: true,
      data: { stageId: 'surgery-recovery', consent: { accepted: true, version: 'v1', updatedAt: 1 } }
    }),
    getCompanionFeeling: async () => ({ ok: true, data: null })
  }
  const older = { eventId: 'evt_older', eventType: 'emotion', occurredAt: 100, deletedAt: null, labelSnapshot: '平静', note: '旧记录' }
  const latest = { eventId: 'evt_latest', eventType: 'emotion', occurredAt: 200, deletedAt: null, labelSnapshot: '安心', note: '今天慢慢来' }
  const healthRepository = {
    migrateLegacyJourneyRecords: async () => { calls.push('migrate'); return { ok: true, data: { migrated: 1 } } },
    listHealthEvents: async () => { calls.push('list'); return { ok: true, data: [latest, older] } }
  }

  const result = await createJourneyController({ repository, healthRepository }).load()

  assert.deepEqual(calls, ['migrate', 'list'])
  assert.equal(latestEmotionEvent([older, latest]), latest)
  assert.deepEqual(result.data.latestRecord, {
    id: latest.eventId,
    moodLabel: '安心',
    note: '今天慢慢来',
    createdAt: 200
  })
})

test('journey record shortcut and bottom navigation open the new recording flow', () => {
  const routes = []
  const previousWx = global.wx
  global.wx = { reLaunch: ({ url }) => routes.push(url) }
  const definition = createJourneyPageDefinition({ navigateTo: ({ url }) => routes.push(url) })
  try {
    definition.onRecordProgress.call({})
    definition.onNavSelect.call({}, { detail: { id: 'record' } })
  } finally {
    global.wx = previousWx
  }
  assert.deepEqual(routes, [
    '/pages/treatment-record/treatment-record?eventType=emotion',
    '/pages/treatment-calendar/treatment-calendar'
  ])
})

test('journey treats v2 migration or read failure as a visible load error', async () => {
  const repository = {
    getProfile: async () => ({
      ok: true,
      data: { stageId: 'surgery-recovery', consent: { accepted: true, version: 'v1', updatedAt: 1 } }
    })
  }
  const result = await createJourneyController({
    repository,
    healthRepository: {
      migrateLegacyJourneyRecords: async () => ({ ok: false, error: { message: '迁移暂未完成' } }),
      listHealthEvents: async () => ({ ok: true, data: [] })
    }
  }).load()
  assert.equal(result.ok, false)
  assert.equal(result.error.message, '迁移暂未完成')
})

test('journey reuses its existing mascot for one session-scoped pet prompt within 24 hours', async () => {
  const shown = []
  const repository = {
    getProfile: async () => ({ ok: true, data: {
      stageId: 'surgery-recovery',
      consent: { accepted: true, version: 'v1', updatedAt: 1 }
    } }),
    getCompanionFeeling: async () => ({ ok: true, data: null })
  }
  const healthRepository = {
    migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
    listHealthEvents: async () => ({ ok: true, data: [] })
  }
  const now = new Date(2026, 7, 3, 10).getTime()
  const petRepository = {
    getProfile: async () => ({ ok: true, data: { nickname: '阿福', reducedMotion: false } }),
    getProgress: async () => ({ ok: true, data: { processedEventIds: [] } }),
    getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
    recordReply: async (replyId) => { shown.push(replyId); return { ok: true, data: {} } }
  }
  const reminderRepository = {
    listReminders: async () => ({ ok: true, data: [{
      reminderId: 'rmd_20260803_journey123',
      eventType: 'examination',
      scheduledAt: new Date(2026, 7, 4, 8).getTime(),
      localDate: '2026-08-04',
      localTime: '08:00',
      status: 'active',
      labelSnapshot: '不应出现的项目名'
    }] })
  }

  const prompted = await createJourneyController({
    repository, healthRepository, reminderRepository, petRepository, now: () => now
  }).load({ includePetPrompt: true })
  const quiet = await createJourneyController({
    repository, healthRepository, reminderRepository, petRepository, now: () => now
  }).load({ includePetPrompt: false })

  assert.equal(prompted.data.companion.nickname, '阿福')
  assert.equal(prompted.data.companion.copy.includes('不应出现的项目名'), false)
  assert.equal(shown.length, 1)
  assert.equal(quiet.data.companion.copy, '我想被陪一会儿')
})
