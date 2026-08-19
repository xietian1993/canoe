const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  EDIT_STAGE_ROUTE,
  AWARENESS_ROUTE,
  SCIENCE_LIBRARY_ROUTE,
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

test('journey redirects an opted-in awareness user to daily breast awareness instead of treatment stages', async () => {
  const result = await createJourneyController({
    repository: {
      getProfile: async () => ({ ok: true, data: { stageId: null, consent: { accepted: true, version: 'v1', updatedAt: 1 } } }),
      getExperienceMode: async () => ({ ok: true, data: 'awareness' })
    },
    healthRepository: {}
  }).load()

  assert.deepEqual(result, { ok: true, data: { redirectToAwareness: true, redirectToOnboarding: false } })
  assert.equal(AWARENESS_ROUTE, '/pages/breast-awareness/breast-awareness')
})

test('journey mode reads fail closed while a missing legacy value resolves to care', async () => {
  const profile = {
    stageId: 'surgery-recovery',
    consent: { accepted: true, version: 'v1', updatedAt: 1 }
  }
  const healthRepository = {
    migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
    listHealthEvents: async () => ({ ok: true, data: [] })
  }
  for (const modeResult of [
    { ok: false, error: { code: 'STORAGE_READ_FAILED', message: 'mode unreadable' } },
    { ok: true, data: 'unexpected-mode' }
  ]) {
    const result = await createJourneyController({
      repository: {
        getProfile: async () => ({ ok: true, data: profile }),
        getExperienceMode: async () => modeResult
      },
      healthRepository
    }).load()
    assert.equal(result.ok, false)
  }

  const legacy = await createJourneyController({
    repository: {
      getProfile: async () => ({ ok: true, data: profile }),
      getExperienceMode: async () => ({ ok: true, data: undefined })
    },
    healthRepository
  }).load()
  assert.equal(legacy.ok, true)
  assert.equal(legacy.data.experienceMode, 'care-journey')
})

test('treatment journey has a read-only entry to daily breast awareness without changing mode', () => {
  const routes = []
  const definition = createJourneyPageDefinition({ navigateTo: (options) => routes.push(options.url) })
  definition.onOpenAwareness.call({})

  assert.deepEqual(routes, ['/pages/breast-awareness/breast-awareness?preview=1'])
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
    expression: 'concerned',
    motion: 'lower-head',
    copy: '难过也有人陪',
    nickname: '小舟',
    reducedMotion: false,
    petPrompt: false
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
    expression: 'neutral',
    motion: 'breathe',
    copy: '我想被陪一会儿',
    nickname: '小舟',
    reducedMotion: false,
    petPrompt: false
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

test('journey primary navigation uses its validated care mode and keeps the current item a no-op', () => {
  const routes = []
  const definition = createJourneyPageDefinition({
    navigateTo: ({ url }) => routes.push(['navigateTo', url]),
    reLaunch: ({ url }) => routes.push(['reLaunch', url])
  })
  const page = { data: { experienceMode: 'care-journey' } }

  definition.onRecordProgress.call(page)
  for (const id of ['journey', 'record', 'companion', 'profile', 'unknown']) {
    definition.onNavSelect.call(page, { detail: { id } })
  }

  assert.deepEqual(routes, [
    ['navigateTo', '/pages/treatment-record/treatment-record?eventType=emotion'],
    ['reLaunch', '/pages/treatment-calendar/treatment-calendar'],
    ['reLaunch', '/pages/companion/companion'],
    ['reLaunch', '/pages/profile/profile']
  ])
  const template = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/journey/journey.wxml'), 'utf8')
  assert.match(template, /<bottom-nav[^>]*active="journey"[^>]*mode="\{\{experienceMode\}\}"/)
  assert.match(template, /<bottom-nav[^>]*wx:if="\{\{experienceMode && \(viewState === 'success' \|\| viewState === 'empty'\)\}\}"/)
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

test('journey always loads the local pet nickname and reduced-motion preference', async () => {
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
    getProfile: async () => ({ ok: true, data: { nickname: '阿福', reducedMotion: true } })
  }

  const result = await createJourneyController({ repository, healthRepository, petRepository }).load()

  assert.equal(result.data.companion.nickname, '阿福')
  assert.equal(result.data.companion.reducedMotion, true)
  assert.equal(result.data.companion.petPrompt, false)
})

test('journey controller returns one safe 24-hour task candidate without writing display history', async () => {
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
    getProfile: async () => ({ ok: true, data: { nickname: '阿福', reducedMotion: true } }),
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
      labelSnapshot: '不应出现的项目名',
      note: '不应出现的私密备注'
    }] })
  }

  const prompted = await createJourneyController({
    repository, healthRepository, reminderRepository, petRepository, now: () => now
  }).load({ includePetPrompt: true })
  const quiet = await createJourneyController({
    repository, healthRepository, reminderRepository, petRepository, now: () => now
  }).load({ includePetPrompt: false })

  assert.equal(prompted.data.companion.nickname, '阿福')
  assert.equal(prompted.data.companion.reducedMotion, true)
  assert.equal(prompted.data.companion.petPrompt, false)
  assert.equal(prompted.data.petPrompt.text.includes('不应出现'), false)
  assert.equal(typeof prompted.data.petPrompt.replyId, 'string')
  assert.equal(shown.length, 0)
  assert.equal(quiet.data.companion.copy, '我想被陪一会儿')
  assert.equal(quiet.data.companion.petPrompt, false)
  assert.equal(quiet.data.petPrompt, null)
})

function journeyLoadPage(options = {}) {
  const definition = createJourneyPageDefinition(options)
  const page = {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch) },
    loadJourney: definition.loadJourney,
    onJourneyPetInteract: definition.onJourneyPetInteract
  }
  return { definition, page }
}

function journeyLoadRepositories(overrides = {}) {
  const now = new Date(2026, 7, 3, 10).getTime()
  const writes = []
  const repository = {
    getProfile: async () => ({ ok: true, data: {
      stageId: 'surgery-recovery',
      consent: { accepted: true, version: 'v1', updatedAt: 1 }
    } }),
    getCompanionFeeling: async () => ({ ok: true, data: null })
  }
  const petRepository = {
    getProfile: async () => ({ ok: true, data: { nickname: '阿福', reducedMotion: false } }),
    getProgress: async () => ({ ok: true, data: { processedEventIds: [] } }),
    getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
    recordReply: async (replyId) => { writes.push(replyId); return { ok: true, data: {} } }
  }
  const reminderRepository = {
    listReminders: async () => ({ ok: true, data: [{
      reminderId: 'rmd_20260803_journey123',
      eventType: 'examination',
      scheduledAt: new Date(2026, 7, 4, 8).getTime(),
      localDate: '2026-08-04',
      localTime: '08:00',
      status: 'active',
      labelSnapshot: '安全边界外的名称'
    }] })
  }
  return { now, writes, repository, petRepository, reminderRepository, ...overrides }
}

test('overlapping onShow loads display and record only the winning 24-hour task candidate', async () => {
  let releaseFirst
  let firstStarted
  const started = new Promise((resolve) => { firstStarted = resolve })
  let reads = 0
  const fixtures = journeyLoadRepositories()
  const healthRepository = {
    migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
    listHealthEvents: async () => {
      reads += 1
      if (reads === 1) {
        firstStarted()
        await new Promise((resolve) => { releaseFirst = resolve })
      }
      return { ok: true, data: [] }
    }
  }
  const { definition, page } = journeyLoadPage({
    now: () => fixtures.now,
    getRepository: () => fixtures.repository,
    getHealthEventRepository: () => healthRepository,
    getPetRepository: () => fixtures.petRepository,
    getTreatmentReminderRepository: () => fixtures.reminderRepository
  })

  const first = page.loadJourney()
  await started
  definition.onHide.call(page)
  const second = page.loadJourney()
  await second
  releaseFirst()
  await first

  assert.equal(page.data.companion.petPrompt, true)
  assert.equal(page.data.companion.copy.includes('安全边界外的名称'), false)
  assert.equal(fixtures.writes.length, 1)
  assert.equal(page._petPrompted, true)
})

test('a first-tap reply that wins during task loading prevents hidden task history writes', async () => {
  let releaseReminders
  let remindersStarted
  const started = new Promise((resolve) => { remindersStarted = resolve })
  const fixtures = journeyLoadRepositories({
    reminderRepository: {
      listReminders: async () => {
        remindersStarted()
        await new Promise((resolve) => { releaseReminders = resolve })
        return journeyLoadRepositories().reminderRepository.listReminders()
      }
    }
  })
  const healthRepository = {
    migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
    listHealthEvents: async () => ({ ok: true, data: [] })
  }
  const { page } = journeyLoadPage({
    now: () => fixtures.now,
    getRepository: () => fixtures.repository,
    getHealthEventRepository: () => healthRepository,
    getPetRepository: () => fixtures.petRepository,
    getTreatmentReminderRepository: () => fixtures.reminderRepository,
    selectInteractionReply: () => ({
      ok: true,
      data: { replyId: 'first-tap-id', fragmentIds: ['fixture'], text: '阿福，我先回应这次轻点。' }
    })
  })
  page.data.currentStage = { id: 'surgery-recovery' }
  page.data.companion = Object.assign({}, page.data.companion, { nickname: '阿福' })

  const loading = page.loadJourney()
  await started
  await page.onJourneyPetInteract({
    detail: { interactionType: 'journey-tap', hitZone: null, itemId: null, direction: null }
  })
  releaseReminders()
  await loading

  assert.equal(page.data.companion.copy, '阿福，我先回应这次轻点。')
  assert.equal(page.data.companion.petPrompt, true)
  assert.deepEqual(fixtures.writes, ['first-tap-id'])
  assert.equal(page._petPrompted, undefined)
})

function journeyInteractionPage(options = {}) {
  const routes = []
  const writes = []
  const contexts = []
  const repository = options.petRepository || {
    getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
    recordReply: async (replyId) => { writes.push(replyId); return { ok: true, data: {} } }
  }
  const definition = createJourneyPageDefinition({
    getPetRepository: () => repository,
    navigateTo: ({ url }) => routes.push(url),
    selectInteractionReply: options.selectInteractionReply || ((context) => {
      contexts.push(context)
      return {
        ok: true,
        data: {
          replyId: 'pi-journey-first',
          fragmentIds: ['stage-surgery-recovery-1'],
          text: '阿福，我在旁边安静坐着。'
        }
      }
    })
  })
  const page = {
    data: Object.assign({}, definition.data, {
      currentStage: { id: 'surgery-recovery' },
      companion: Object.assign({}, definition.data.companion, {
        feelingId: 'sad', nickname: '阿福', reducedMotion: false
      })
    }),
    setData(patch) { Object.assign(this.data, patch) },
    onJourneyPetInteract: definition.onJourneyPetInteract,
    onJourneyPetMotionEnd: definition.onJourneyPetMotionEnd,
    onOpenCompanion: definition.onOpenCompanion
  }
  return { definition, page, routes, writes, contexts }
}

test('first journey pet tap responds in place with one sanitized stage-compatible reply', async () => {
  const { page, routes, writes, contexts } = journeyInteractionPage()

  await page.onJourneyPetInteract({
    detail: { interactionType: 'journey-tap', hitZone: null, itemId: null, direction: null },
    currentTarget: { dataset: { note: '私密备注', label: '私密标签' } }
  })

  assert.deepEqual(routes, [])
  assert.equal(page.data.companion.motion, 'gentle-nod')
  assert.equal(page.data.companion.expression, 'soft')
  assert.equal(page.data.companion.copy, '阿福，我在旁边安静坐着。')
  assert.equal(page.data.companion.petPrompt, true)
  assert.deepEqual(writes, ['pi-journey-first'])
  assert.deepEqual(contexts, [{
    nickname: '阿福',
    interactionType: 'journey-tap',
    hitZone: null,
    itemId: null,
    stageId: 'surgery-recovery',
    taskState: null,
    feelingId: 'sad',
    timeBand: null,
    recordCount: 0
  }])
  assert.equal(JSON.stringify(contexts).includes('私密'), false)
})

test('journey page ignores non-tap semantic pet events without showing a reply', async () => {
  const { page, routes, writes, contexts } = journeyInteractionPage()
  const before = Object.assign({}, page.data.companion)

  await page.onJourneyPetInteract({
    detail: { interactionType: 'long-press', hitZone: 'body', itemId: null, direction: null }
  })
  await page.onJourneyPetInteract({
    detail: { interactionType: 'stroke', hitZone: 'body', itemId: null, direction: 'right' }
  })

  assert.deepEqual(page.data.companion, before)
  assert.deepEqual(contexts, [])
  assert.deepEqual(writes, [])
  assert.deepEqual(routes, [])
})

test('journey pet gives at most one proactive response per page session and only openhome navigates', async () => {
  const { page, routes, writes, contexts } = journeyInteractionPage()
  const event = { detail: { interactionType: 'journey-tap', hitZone: null, itemId: null, direction: null } }

  await page.onJourneyPetInteract(event)
  await page.onJourneyPetInteract(event)
  page.onJourneyPetMotionEnd()

  assert.equal(contexts.length, 1)
  assert.equal(writes.length, 1)
  assert.deepEqual(routes, [])
  page.onOpenCompanion()
  assert.deepEqual(routes, ['/pages/companion/companion'])
})

test('journey pet keeps the map usable with a neutral acknowledgement when history or selection fails', async () => {
  const { page, routes } = journeyInteractionPage({
    petRepository: {
      getDialogueHistory: async () => { throw new Error('storage unavailable') },
      recordReply: async () => { throw new Error('must not write') }
    },
    selectInteractionReply: () => { throw new Error('selector unavailable') }
  })

  await page.onJourneyPetInteract({
    detail: { interactionType: 'journey-tap', hitZone: null, itemId: null, direction: null }
  })

  assert.equal(page.data.companion.expression, 'soft')
  assert.equal(page.data.companion.motion, 'gentle-nod')
  assert.equal(page.data.companion.copy, '阿福，我在这里陪你。')
  assert.equal(page.data.companion.petPrompt, true)
  assert.deepEqual(routes, [])
})

test('journey pet falls back in place when reply history cannot be written', async () => {
  const { page, routes } = journeyInteractionPage({
    petRepository: {
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: 'write failed' } })
    }
  })

  await page.onJourneyPetInteract({
    detail: { interactionType: 'journey-tap', hitZone: null, itemId: null, direction: null }
  })

  assert.equal(page.data.companion.copy, '阿福，我在这里陪你。')
  assert.equal(page.data.companion.petPrompt, true)
  assert.deepEqual(routes, [])
})

test('journey outer search sends one normalized query without placing it in the route', () => {
  const routes = []
  const emitted = []
  let succeed
  const definition = createJourneyPageDefinition({
    navigateTo(options) {
      routes.push(options.url)
      succeed = options.success
    }
  })
  const page = {
    data: structuredClone(definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }

  definition.onScienceSearchInput.call(page, { detail: { value: '  HER2\t  2+  ' } })
  definition.onOpenScienceLibrary.call(page)

  assert.equal(SCIENCE_LIBRARY_ROUTE, '/subpackages/science-library/pages/search/search')
  assert.deepEqual(routes, [SCIENCE_LIBRARY_ROUTE])
  assert.deepEqual(emitted, [])
  const result = { eventChannel: { emit(name, payload) { emitted.push([name, payload]) } } }
  succeed(result)
  succeed(result)
  assert.deepEqual(emitted, [['scienceQuery', { query: 'HER2 2+' }]])
  assert.equal(routes[0].includes('?'), false)
})

test('journey outer search still opens browse mode without a usable EventChannel', () => {
  const routes = []
  for (const result of [
    { eventChannel: null },
    { get eventChannel() { throw new Error('malformed channel') } }
  ]) {
    const definition = createJourneyPageDefinition({
      navigateTo(options) {
        routes.push(options.url)
        assert.doesNotThrow(() => options.success(result))
      }
    })
    const page = {
      data: structuredClone(definition.data),
      setData(patch) { Object.assign(this.data, patch) }
    }
    assert.doesNotThrow(() => definition.onScienceSearchInput.call(page, { get detail() { throw new Error('malformed input') } }))
    page.data.scienceQuery = '问'.repeat(81)
    assert.doesNotThrow(() => definition.onOpenScienceLibrary.call(page))
  }

  assert.deepEqual(routes, [SCIENCE_LIBRARY_ROUTE, SCIENCE_LIBRARY_ROUTE])
})

test('journey outer search validates raw Unicode before whitespace normalization', () => {
  const navigations = []
  const emitted = []
  const definition = createJourneyPageDefinition({ navigateTo(options) { navigations.push(options) } })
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

test('journey outer search owns only one navigation while a tap is in flight', () => {
  const navigations = []
  const emitted = []
  const definition = createJourneyPageDefinition({ navigateTo(options) { navigations.push(options) } })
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

test('journey outer search releases failed and thrown navigation ownership for retry', () => {
  const navigations = []
  const emitted = []
  let attempts = 0
  let throwNext = false
  const definition = createJourneyPageDefinition({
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

test('journey route-induced hide keeps the outer-search handoff alive through success', () => {
  const navigations = []
  const emitted = []
  const definition = createJourneyPageDefinition({ navigateTo(options) { navigations.push(options) } })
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

test('journey return invalidates an unfinished hidden outer-search handoff and permits retry', () => {
  const navigations = []
  const emitted = []
  const definition = createJourneyPageDefinition({ navigateTo(options) { navigations.push(options) } })
  const page = {
    data: Object.assign({}, definition.data, { scienceQuery: 'HER2 2+' }),
    setData(patch) { Object.assign(this.data, patch) },
    loadJourney() {}
  }
  const result = { eventChannel: { emit(name, payload) { emitted.push([name, payload]) } } }

  definition.onOpenScienceLibrary.call(page)
  definition.onHide.call(page)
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

test('journey unload invalidates an unfinished outer-search handoff', () => {
  const navigations = []
  const emitted = []
  const definition = createJourneyPageDefinition({ navigateTo(options) { navigations.push(options) } })
  const page = {
    data: Object.assign({}, definition.data, { scienceQuery: 'HER2 2+' }),
    setData(patch) { Object.assign(this.data, patch) }
  }

  definition.onOpenScienceLibrary.call(page)
  definition.onUnload.call(page)
  navigations[0].success({ eventChannel: { emit(name, payload) { emitted.push([name, payload]) } } })

  assert.deepEqual(emitted, [])
})

test('journey search entry sits between the hero and map with wrapping accessible controls', () => {
  const root = path.resolve(__dirname, '../../miniprogram/pages/journey/journey')
  const wxml = fs.readFileSync(`${root}.wxml`, 'utf8')
  const wxss = fs.readFileSync(`${root}.wxss`, 'utf8')
  const hero = wxml.indexOf('journey__header')
  const entry = wxml.indexOf('journey__science-search')
  const map = wxml.indexOf('journey__map')

  assert.equal(hero < entry && entry < map, true)
  assert.match(wxml, /<input[^>]+value="\{\{scienceQuery\}\}"[^>]+aria-label="搜索科学资料库"[^>]+bindinput="onScienceSearchInput"[^>]+bindconfirm="onOpenScienceLibrary"/s)
  assert.match(wxml, /<text class="journey__science-search-hint">[^<]+<\/text>/)
  assert.match(wxml, /<button[^>]+class="journey__science-search-submit ui-action-button"[^>]+bindtap="onOpenScienceLibrary"/s)
  assert.match(wxss, /\.journey__science-search-row\s*\{[^}]*display:flex[^}]*flex-wrap:wrap/s)
  assert.match(wxss, /\.journey__science-search-input[^\{]*\{[^}]*min-height:88rpx[^}]*min-width:0/s)
  assert.match(wxss, /\.journey__science-search-submit[^\{]*\{[^}]*min-height:88rpx[^}]*white-space:normal[^}]*overflow-wrap:anywhere/s)
  assert.match(wxss, /\.journey__science-search-hint[^\{]*\{[^}]*white-space:normal[^}]*overflow-wrap:anywhere/s)
  assert.match(wxss, /@media\s*\(max-width\s*:\s*500px\)[\s\S]*\.journey__science-search-row[^\{]*\{[^}]*flex-direction:column/s)
})
