const test = require('node:test')
const assert = require('node:assert/strict')

const { createLocalJourneyRepository } = require('../../miniprogram/repositories/local-journey-repository')
const { getJourneyRepository } = require('../../miniprogram/repositories/journey-repository')
const { createCustomMood } = require('../../miniprogram/domain/moods')

function createMemoryStorage(initialValues) {
  const values = new Map(Object.entries(initialValues || {}))
  return {
    get(key) {
      return values.has(key) ? values.get(key) : undefined
    },
    set(key, value) {
      values.set(key, value)
    },
    remove(key) {
      values.delete(key)
    }
  }
}

test('stage and records cannot be saved before separate consent is accepted', async () => {
  const repo = createLocalJourneyRepository({ storage: createMemoryStorage(), now: () => 1000 })

  const stageResult = await repo.saveStage('surgery-recovery')
  const recordResult = await repo.addJourneyRecord({ stageId: 'surgery-recovery', moodId: 'tired', note: '' })

  assert.equal(stageResult.ok, false)
  assert.equal(stageResult.error.code, 'CONSENT_REQUIRED')
  assert.equal(recordResult.ok, false)
  assert.equal(recordResult.error.code, 'CONSENT_REQUIRED')
})

test('accepted consent persists stage and private records in the profile and record list', async () => {
  const storage = createMemoryStorage()
  const repo = createLocalJourneyRepository({ storage, now: () => 1000 })

  assert.equal((await repo.saveConsent({ accepted: true, version: 'v1' })).ok, true)
  assert.equal((await repo.saveStage('surgery-recovery')).ok, true)
  const record = await repo.addJourneyRecord({ stageId: 'surgery-recovery', moodId: 'tired', note: '今天慢一点' })
  const profile = await repo.getProfile()
  const records = await repo.listJourneyRecords()

  assert.deepEqual(record, {
    ok: true,
    data: {
      id: '1000-1',
      stageId: 'surgery-recovery',
      moodId: 'tired',
      note: '今天慢一点',
      visibility: 'private',
      createdAt: 1000
    }
  })
  assert.equal(profile.ok, true)
  assert.equal(profile.data.stageId, 'surgery-recovery')
  assert.equal(profile.data.consent.accepted, true)
  assert.deepEqual(records.data, [record.data])
})

test('awareness mode keeps legacy users on the care journey and stores local profile only after consent', async () => {
  const storage = createMemoryStorage()
  const repo = createLocalJourneyRepository({ storage, now: () => 1000 })

  assert.deepEqual(await repo.getExperienceMode(), { ok: true, data: 'care-journey' })
  assert.equal((await repo.saveExperienceMode('awareness')).error.code, 'CONSENT_REQUIRED')
  await repo.saveConsent({ accepted: true, version: 'v1' })
  assert.deepEqual(await repo.saveExperienceMode('awareness'), { ok: true, data: 'awareness' })
  assert.deepEqual(await repo.saveAwarenessProfile({
    ageBand: '40-49',
    familyHistory: { breastCancer: 'first-degree', ovarianCancer: 'none', knownPathogenicVariant: 'unknown' }
  }), {
    ok: true,
    data: {
      schemaVersion: 1,
      ageBand: '40-49',
      familyHistory: { breastCancer: 'first-degree', ovarianCancer: 'none', knownPathogenicVariant: 'unknown' },
      createdAt: 1000,
      updatedAt: 1000
    }
  })
})

test('malformed experience mode fails closed without repairing, deleting, or defaulting the stored value', async () => {
  const malformedMode = { schemaVersion: 1, mode: 'unknown', createdAt: 1000, updatedAt: 1000 }
  let setCount = 0
  let removeCount = 0
  const values = new Map([['canoe:v1:experience-mode', malformedMode]])
  const repo = createLocalJourneyRepository({
    storage: {
      get(key) { return values.get(key) },
      set() { setCount += 1 },
      remove() { removeCount += 1 }
    }
  })

  const result = await repo.getExperienceMode()

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'STORAGE_READ_FAILED')
  assert.equal(setCount, 0)
  assert.equal(removeCount, 0)
  assert.equal(values.get('canoe:v1:experience-mode'), malformedMode)
})

test('awareness observations are consent-gated, editable, removable, and stay separate from treatment records', async () => {
  const repo = createLocalJourneyRepository({ storage: createMemoryStorage(), now: () => 2000 })
  const input = {
    observedAt: '2026-08-08',
    concernType: 'pain',
    note: '下次咨询时想问清楚。',
    nextStep: 'prepare-appointment'
  }

  assert.equal((await repo.createAwarenessObservation(input)).error.code, 'CONSENT_REQUIRED')
  await repo.saveConsent({ accepted: true, version: 'v1' })
  const created = await repo.createAwarenessObservation(input)
  assert.equal(created.ok, true)
  assert.match(created.data.id, /^obs_/)
  assert.deepEqual((await repo.listJourneyRecords()).data, [])

  const updated = await repo.updateAwarenessObservation(created.data.id, {
    ...input,
    nextStep: 'appointment-made'
  })
  assert.equal(updated.data.nextStep, 'appointment-made')
  assert.equal((await repo.listAwarenessObservations()).data.entries.length, 1)
  assert.deepEqual(await repo.deleteAwarenessObservation(created.data.id), { ok: true, data: null })
  assert.deepEqual((await repo.listAwarenessObservations()).data.entries, [])
})

test('awareness observation capacity rejects the 101st card without corrupting the readable store', async () => {
  const repo = createLocalJourneyRepository({ storage: createMemoryStorage(), now: () => 2000 })
  const input = {
    observedAt: '2026-08-08',
    concernType: 'general-worry',
    note: '',
    nextStep: 'not-decided'
  }
  await repo.saveConsent({ accepted: true, version: 'v1' })

  for (let index = 0; index < 100; index += 1) {
    assert.equal((await repo.createAwarenessObservation(input)).ok, true)
  }
  const overflow = await repo.createAwarenessObservation(input)
  const listed = await repo.listAwarenessObservations()

  assert.deepEqual(overflow, {
    ok: false,
    error: {
      code: 'AWARENESS_OBSERVATION_LIMIT_REACHED',
      message: '最多保存 100 张观察卡，请先删除不再需要的记录。'
    }
  })
  assert.equal(listed.ok, true)
  assert.equal(listed.data.entries.length, 100)
})

test('custom mood labels are normalized, deduplicated and persisted in local storage', async () => {
  const storage = createMemoryStorage()
  const repo = createLocalJourneyRepository({ storage, now: () => 1000 })
  await repo.saveConsent({ accepted: true, version: 'v1' })

  const saved = await repo.saveCustomMood('  松了一口气  ')
  const repeated = await repo.saveCustomMood('松了一口气')
  const listed = await repo.listCustomMoods()

  assert.deepEqual(saved, { ok: true, data: createCustomMood('松了一口气') })
  assert.deepEqual(repeated, saved)
  assert.deepEqual(listed, { ok: true, data: [saved.data] })
})

test('custom mood labels require consent and custom records remain self describing', async () => {
  const storage = createMemoryStorage()
  const repo = createLocalJourneyRepository({ storage, now: () => 1000 })
  const mood = createCustomMood('今天有希望')

  assert.equal((await repo.saveCustomMood(mood.label)).error.code, 'CONSENT_REQUIRED')
  await repo.saveConsent({ accepted: true, version: 'v1' })
  await repo.saveCustomMood(mood.label)
  const recordResult = await repo.addJourneyRecord({
    stageId: 'surgery-recovery',
    moodId: mood.id,
    moodLabel: mood.label,
    note: ''
  })

  assert.equal(recordResult.ok, true)
  assert.equal(recordResult.data.moodLabel, mood.label)
  assert.deepEqual((await repo.listJourneyRecords()).data, [recordResult.data])
})

test('latest companion feeling is consent-gated, validated and persisted locally', async () => {
  const storage = createMemoryStorage()
  const repo = createLocalJourneyRepository({ storage, now: () => 1200 })

  assert.equal((await repo.saveCompanionFeeling('calm')).error.code, 'CONSENT_REQUIRED')
  await repo.saveConsent({ accepted: true, version: 'v1' })
  assert.equal((await repo.saveCompanionFeeling('unknown')).error.code, 'INVALID_FEELING')

  const saved = await repo.saveCompanionFeeling('stronger')
  const loaded = await repo.getCompanionFeeling()

  assert.deepEqual(saved, { ok: true, data: { feelingId: 'stronger', updatedAt: 1200 } })
  assert.deepEqual(loaded, saved)
})

test('onboarding guidance defaults to pending and persists only completed or skipped device state', async () => {
  const storage = createMemoryStorage()
  const repo = createLocalJourneyRepository({ storage, now: () => 1785657008000 })

  assert.deepEqual(await repo.getOnboardingGuidance(), {
    ok: true,
    data: { schemaVersion: 1, status: 'pending', updatedAt: null }
  })
  assert.equal((await repo.saveOnboardingGuidance('made-up')).error.code, 'INVALID_GUIDANCE_STATUS')
  assert.deepEqual(await repo.saveOnboardingGuidance('skipped'), {
    ok: true,
    data: { schemaVersion: 1, status: 'skipped', updatedAt: 1785657008000 }
  })
  assert.deepEqual(await repo.getOnboardingGuidance(), {
    ok: true,
    data: { schemaVersion: 1, status: 'skipped', updatedAt: 1785657008000 }
  })
})

test('malformed onboarding guidance fails closed instead of replaying or skipping unpredictably', async () => {
  const repo = createLocalJourneyRepository({
    storage: createMemoryStorage({
      'canoe:v2:onboarding-guidance': { schemaVersion: 1, status: 'completed', updatedAt: -1 }
    })
  })

  assert.equal((await repo.getOnboardingGuidance()).error.code, 'STORAGE_READ_FAILED')
})

test('support group membership is separately consented, stage scoped and removable', async () => {
  const storage = createMemoryStorage()
  const repo = createLocalJourneyRepository({ storage, now: () => 1300 })
  const input = {
    stageId: 'surgery-recovery',
    alias: '群里的小满',
    location: '北京',
    hospital: '北京大学肿瘤医院',
    statusId: 'share',
    displayConsent: true
  }

  assert.equal((await repo.saveSupportGroupMembership(input)).error.code, 'CONSENT_REQUIRED')
  await repo.saveConsent({ accepted: true, version: 'v1' })
  assert.equal((await repo.saveSupportGroupMembership(Object.assign({}, input, { displayConsent: false }))).error.code, 'GROUP_DISPLAY_CONSENT_REQUIRED')

  const saved = await repo.saveSupportGroupMembership(input)
  assert.equal(saved.ok, true)
  assert.equal(saved.data.joinedAt, 1300)
  assert.equal(saved.data.visibility, 'stage-group')
  assert.equal(saved.data.visibilityCity, false)
  assert.equal(saved.data.visibilityHospital, false)
  assert.deepEqual(await repo.listSupportGroupMembers(), { ok: true, data: { sameHospital: [], sameCity: [], sameStage: [] } })
  assert.deepEqual(await repo.getSupportGroupMembership(), saved)
  assert.deepEqual(await repo.leaveSupportGroupMembership(), { ok: true, data: null })
  assert.deepEqual(await repo.getSupportGroupMembership(), { ok: true, data: null })
})

test('malformed companion feeling cache is rejected as a controlled read failure', async () => {
  const repo = createLocalJourneyRepository({ storage: createMemoryStorage({
    'canoe:v1:companion-feeling': { feelingId: 'unknown', updatedAt: 1 }
  }) })

  assert.equal((await repo.getCompanionFeeling()).error.code, 'STORAGE_READ_FAILED')
})

test('declining consent keeps sensitive data gated and malformed consent is rejected', async () => {
  const repo = createLocalJourneyRepository({ storage: createMemoryStorage(), now: () => 1000 })

  assert.equal((await repo.saveConsent({ accepted: false, version: 'v1' })).ok, true)
  assert.equal((await repo.saveStage('surgery-recovery')).error.code, 'CONSENT_REQUIRED')
  assert.equal((await repo.saveConsent({ accepted: true, version: '' })).error.code, 'INVALID_CONSENT')
  assert.equal((await repo.saveConsent({ accepted: true, version: 'v2' })).error.code, 'INVALID_CONSENT')
})

test('stored consent rejects unknown versions and every unsafe timestamp as a controlled read failure', async () => {
  const invalidConsents = [
    { accepted: true, version: '', updatedAt: 1 },
    { accepted: true, version: '2026-08-01', updatedAt: 1 },
    { accepted: true, version: 'v2', updatedAt: 1 },
    { accepted: true, version: 'v1', updatedAt: Number.NaN },
    { accepted: true, version: 'v1', updatedAt: Number.POSITIVE_INFINITY },
    { accepted: true, version: 'v1', updatedAt: -1 },
    { accepted: true, version: 'v1', updatedAt: 1.5 }
  ]

  for (const consent of invalidConsents) {
    const repo = createLocalJourneyRepository({
      storage: createMemoryStorage({
        'canoe:v1:profile': { stageId: 'surgery-recovery' },
        'canoe:v1:consent': consent
      }),
      now: () => 1000
    })
    const result = await repo.getProfile()
    assert.equal(result.ok, false)
    assert.equal(result.error.code, 'STORAGE_READ_FAILED')
  }
})

test('repository reports controlled errors for malformed data and storage read or write failures', async () => {
  const invalidDataRepo = createLocalJourneyRepository({
    storage: createMemoryStorage({ 'canoe:v1:journey-records': { unexpected: true } }),
    now: () => 1000
  })
  assert.equal((await invalidDataRepo.listJourneyRecords()).error.code, 'STORAGE_READ_FAILED')

  const readFailureRepo = createLocalJourneyRepository({
    storage: { get() { throw new Error('read failed') }, set() {}, remove() {} },
    now: () => 1000
  })
  assert.equal((await readFailureRepo.getProfile()).error.code, 'STORAGE_READ_FAILED')

  const writeFailureRepo = createLocalJourneyRepository({
    storage: { get() { return undefined }, set() { throw new Error('write failed') }, remove() {} },
    now: () => 1000
  })
  assert.equal((await writeFailureRepo.saveConsent({ accepted: true, version: 'v1' })).error.code, 'STORAGE_WRITE_FAILED')
})

test('repository rejects a persisted record list containing a malformed entry', async () => {
  const repo = createLocalJourneyRepository({
    storage: createMemoryStorage({
      'canoe:v1:journey-records': [{
        id: '1000-1',
        createdAt: 1000,
        stageId: 'surgery-recovery',
        moodId: 'tired',
        note: '今天慢一点',
        visibility: 'public'
      }]
    }),
    now: () => 1000
  })

  const result = await repo.listJourneyRecords()

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'STORAGE_READ_FAILED')
})

test('mutating list and add results cannot change persisted records', async () => {
  const repo = createLocalJourneyRepository({ storage: createMemoryStorage(), now: () => 1000 })
  await repo.saveConsent({ accepted: true, version: 'v1' })

  const added = await repo.addJourneyRecord({ stageId: 'surgery-recovery', moodId: 'calm', note: '保留原句' })
  added.data.note = '外部改写'
  const listed = await repo.listJourneyRecords()
  listed.data[0].note = '列表改写'
  listed.data.push({ id: '9999-2' })

  const reread = await repo.listJourneyRecords()

  assert.deepEqual(reread.data, [{
    id: '1000-1',
    createdAt: 1000,
    stageId: 'surgery-recovery',
    moodId: 'calm',
    note: '保留原句',
    visibility: 'private'
  }])
})

test('clock failures in consent and record writes resolve as controlled write errors', async () => {
  const clockFailure = () => { throw new Error('clock failed') }
  const consentRepo = createLocalJourneyRepository({ storage: createMemoryStorage(), now: clockFailure })
  const recordRepo = createLocalJourneyRepository({
    storage: createMemoryStorage({
      'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1000 }
    }),
    now: clockFailure
  })

  const consentResult = await consentRepo.saveConsent({ accepted: true, version: 'v1' })
  const recordResult = await recordRepo.addJourneyRecord({ stageId: 'surgery-recovery', moodId: 'calm', note: '' })

  assert.equal(consentResult.ok, false)
  assert.equal(consentResult.error.code, 'STORAGE_WRITE_FAILED')
  assert.equal(recordResult.ok, false)
  assert.equal(recordResult.error.code, 'STORAGE_WRITE_FAILED')
})

test('invalid clock values do not persist consent or journey records', async () => {
  const consentRepo = createLocalJourneyRepository({ storage: createMemoryStorage(), now: () => Number.NaN })
  const recordRepo = createLocalJourneyRepository({
    storage: createMemoryStorage({
      'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1000 }
    }),
    now: () => -1
  })

  const consentResult = await consentRepo.saveConsent({ accepted: true, version: 'v1' })
  const recordResult = await recordRepo.addJourneyRecord({ stageId: 'surgery-recovery', moodId: 'calm', note: '' })

  assert.equal(consentResult.ok, false)
  assert.equal(consentResult.error.code, 'STORAGE_WRITE_FAILED')
  assert.deepEqual((await consentRepo.getProfile()).data, { stageId: null, consent: null })
  assert.equal(recordResult.ok, false)
  assert.equal(recordResult.error.code, 'STORAGE_WRITE_FAILED')
  assert.deepEqual((await recordRepo.listJourneyRecords()).data, [])
})

test('clearing local demo data removes profile consent and records', async () => {
  const storage = createMemoryStorage()
  const repo = createLocalJourneyRepository({ storage, now: () => 1000 })
  await repo.saveConsent({ accepted: true, version: 'v1' })
  await repo.saveStage('surgery-recovery')
  await repo.saveCustomMood('松了一口气')
  await repo.saveCompanionFeeling('reassured')
  await repo.addJourneyRecord({ stageId: 'surgery-recovery', moodId: 'calm', note: '' })

  assert.deepEqual(await repo.clearLocalDemoData(), { ok: true, data: null })
  assert.deepEqual((await repo.getProfile()).data, { stageId: null, consent: null })
  assert.deepEqual((await repo.listCustomMoods()).data, [])
  assert.deepEqual((await repo.listJourneyRecords()).data, [])
})

test('all-local clear removes and verifies every treatment-plan durable key', async () => {
  const treatmentPlanKeys = [
    'canoe:v1:treatment-plans',
    'canoe:v1:treatment-occurrences',
    'canoe:v1:treatment-celebrations',
    'canoe:v1:treatment-plan-recovery',
    'canoe:v1:treatment-plan-entry-queue',
    'canoe:v1:experience-mode',
    'canoe:v1:breast-awareness-profile',
    'canoe:v1:breast-awareness-observations'
  ]
  const values = new Map(treatmentPlanKeys.map((key) => [key, { present: true }]))
  const storage = {
    get(key) { return values.get(key) },
    set(key, value) { values.set(key, value) },
    remove(key) { values.delete(key) }
  }
  const repo = createLocalJourneyRepository({ storage })

  assert.deepEqual(await repo.clearLocalDemoData(), { ok: true, data: null })
  for (const key of treatmentPlanKeys) assert.equal(values.has(key), false, key)
})

test('all-local clear removes and verifies every wellness key', async () => {
  const wellnessKeys = [
    'canoe:v1:wellness-sleep-sessions',
    'canoe:v1:wellness-weight-records',
    'canoe:v1:wellness-preferences'
  ]
  const values = new Map(wellnessKeys.map((key) => [key, { present: true }]))
  const storage = {
    get(key) { return values.get(key) },
    set(key, value) { values.set(key, value) },
    remove(key) { values.delete(key) }
  }
  const repo = createLocalJourneyRepository({ storage })

  assert.deepEqual(await repo.clearLocalDemoData(), { ok: true, data: null })
  for (const key of wellnessKeys) assert.equal(values.has(key), false, key)

  values.set(wellnessKeys[2], { present: true })
  storage.remove = () => {}
  assert.equal((await repo.clearLocalDemoData()).ok, false)
})

test('clear attempts every key and fails calmly when one removal is partial', async () => {
  const values = new Map([
    ['canoe:v1:profile', { stageId: 'surgery-recovery' }],
    ['canoe:v1:consent', { accepted: true, version: 'v1', updatedAt: 1 }],
    ['canoe:v1:journey-records', []],
    ['canoe:v1:custom-moods', [createCustomMood('松了一口气')]]
  ])
  const removals = []
  const storage = {
    get(key) { return values.get(key) },
    set(key, value) { values.set(key, value) },
    remove(key) {
      removals.push(key)
      if (key === 'canoe:v1:profile') throw new Error('first removal failed')
      values.delete(key)
    }
  }
  const repo = createLocalJourneyRepository({ storage })

  const result = await repo.clearLocalDemoData()

  assert.deepEqual(removals, [
    'canoe:v1:profile',
    'canoe:v1:consent',
    'canoe:v1:journey-records',
    'canoe:v1:custom-moods',
    'canoe:v1:companion-feeling',
    'canoe:v1:support-group-membership',
    'canoe:v2:health-events',
    'canoe:v2:health-event-sync-meta',
    'canoe:v2:journey-migration',
    'canoe:v2:treatment-catalog-recent',
    'canoe:v3:health-events',
    'canoe:v3:health-event-sync-meta',
    'canoe:v3:journey-migration',
    'canoe:v3:treatment-catalog-recent',
    'canoe:v3:health-event-migration',
    'canoe:v2:onboarding-guidance',
    'canoe:v1:treatment-reminders',
    'canoe:v1:treatment-reminder-sync-meta',
    'canoe:device:treatment-reminder-calendar-meta',
    'canoe:v1:pet-profile',
    'canoe:v1:pet-progress',
    'canoe:v1:pet-dialogue-history',
    'canoe:v1:pet-reply-sequence',
    'canoe:v1:treatment-plans',
    'canoe:v1:treatment-occurrences',
    'canoe:v1:treatment-celebrations',
    'canoe:v1:treatment-plan-recovery',
    'canoe:v1:treatment-plan-entry-queue',
    'canoe:v1:experience-mode',
    'canoe:v1:breast-awareness-profile',
    'canoe:v1:breast-awareness-observations',
    'canoe:v1:wellness-sleep-sessions',
    'canoe:v1:wellness-weight-records',
    'canoe:v1:wellness-preferences'
  ])
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'STORAGE_WRITE_FAILED')
  assert.match(result.error.message, /部分数据可能已经移除/)
  assert.equal(values.has('canoe:v1:consent'), false)
  assert.equal(values.has('canoe:v1:journey-records'), false)
  assert.equal(values.has('canoe:v1:custom-moods'), false)
  assert.equal(values.has('canoe:v1:companion-feeling'), false)
})

test('clear verifies every key absent and reports residual values or read errors', async () => {
  const residualStorage = createMemoryStorage({
    'canoe:v1:profile': { stageId: 'surgery-recovery' }
  })
  residualStorage.remove = () => {}
  const residualRepo = createLocalJourneyRepository({ storage: residualStorage })
  assert.equal((await residualRepo.clearLocalDemoData()).ok, false)

  const reads = []
  const readErrorRepo = createLocalJourneyRepository({
    storage: {
      get(key) {
        reads.push(key)
        if (key === 'canoe:v1:consent') throw new Error('verification read failed')
        return undefined
      },
      set() {},
      remove() {}
    }
  })
  assert.equal((await readErrorRepo.clearLocalDemoData()).ok, false)
  assert.deepEqual(reads, [
    'canoe:v1:profile',
    'canoe:v1:consent',
    'canoe:v1:journey-records',
    'canoe:v1:custom-moods',
    'canoe:v1:companion-feeling',
    'canoe:v1:support-group-membership',
    'canoe:v2:health-events',
    'canoe:v2:health-event-sync-meta',
    'canoe:v2:journey-migration',
    'canoe:v2:treatment-catalog-recent',
    'canoe:v3:health-events',
    'canoe:v3:health-event-sync-meta',
    'canoe:v3:journey-migration',
    'canoe:v3:treatment-catalog-recent',
    'canoe:v3:health-event-migration',
    'canoe:v2:onboarding-guidance',
    'canoe:v1:treatment-reminders',
    'canoe:v1:treatment-reminder-sync-meta',
    'canoe:device:treatment-reminder-calendar-meta',
    'canoe:v1:pet-profile',
    'canoe:v1:pet-progress',
    'canoe:v1:pet-dialogue-history',
    'canoe:v1:pet-reply-sequence',
    'canoe:v1:treatment-plans',
    'canoe:v1:treatment-occurrences',
    'canoe:v1:treatment-celebrations',
    'canoe:v1:treatment-plan-recovery',
    'canoe:v1:treatment-plan-entry-queue',
    'canoe:v1:experience-mode',
    'canoe:v1:breast-awareness-profile',
    'canoe:v1:breast-awareness-observations',
    'canoe:v1:wellness-sleep-sessions',
    'canoe:v1:wellness-weight-records',
    'canoe:v1:wellness-preferences'
  ])
})

test('clear removes v2 and v3 cloud-ready health events, tombstones and migration metadata', async () => {
  const healthEventKeys = [
    'canoe:v2:health-events',
    'canoe:v2:health-event-sync-meta',
    'canoe:v2:journey-migration',
    'canoe:v2:treatment-catalog-recent',
    'canoe:v3:health-events',
    'canoe:v3:health-event-sync-meta',
    'canoe:v3:journey-migration',
    'canoe:v3:treatment-catalog-recent',
    'canoe:v3:health-event-migration',
    'canoe:v2:onboarding-guidance'
  ]
  const storage = createMemoryStorage(Object.fromEntries(healthEventKeys.map((key) => [key, { present: true }])))
  const repo = createLocalJourneyRepository({ storage })

  assert.deepEqual(await repo.clearLocalDemoData(), { ok: true, data: null })
  assert.ok(healthEventKeys.every((key) => storage.get(key) === undefined))
})

test('clear removes onboarding guidance metadata with every v1 and v2 key', async () => {
  const storage = createMemoryStorage({
    'canoe:v2:onboarding-guidance': {
      schemaVersion: 1,
      status: 'completed',
      updatedAt: 1785657008000
    }
  })
  const repo = createLocalJourneyRepository({ storage })

  assert.deepEqual(await repo.clearLocalDemoData(), { ok: true, data: null })
  assert.equal(storage.get('canoe:v2:onboarding-guidance'), undefined)
})

test('clear removes reminder business sync and device metadata', async () => {
  const reminderKeys = [
    'canoe:v1:treatment-reminders',
    'canoe:v1:treatment-reminder-sync-meta',
    'canoe:device:treatment-reminder-calendar-meta'
  ]
  const storage = createMemoryStorage(Object.fromEntries(reminderKeys.map((key) => [key, { present: true }])))
  const repo = createLocalJourneyRepository({ storage })

  assert.deepEqual(await repo.clearLocalDemoData(), { ok: true, data: null })
  assert.deepEqual(reminderKeys.map((key) => storage.get(key)), [undefined, undefined, undefined])
})

test('clear removes pet profile, irreversible growth and dialogue history together', async () => {
  const petKeys = [
    'canoe:v1:pet-profile',
    'canoe:v1:pet-progress',
    'canoe:v1:pet-dialogue-history',
    'canoe:v1:pet-reply-sequence'
  ]
  const storage = createMemoryStorage(Object.fromEntries(petKeys.map((key) => [key, { present: true }])))
  const repo = createLocalJourneyRepository({ storage })

  assert.deepEqual(await repo.clearLocalDemoData(), { ok: true, data: null })
  assert.deepEqual(petKeys.map((key) => storage.get(key)), [undefined, undefined, undefined, undefined])
})

test('a partially failed clear remains retryable and succeeds only after verification', async () => {
  const values = new Map([
    ['canoe:v1:profile', { stageId: 'surgery-recovery' }],
    ['canoe:v1:consent', { accepted: true, version: 'v1', updatedAt: 1 }],
    ['canoe:v1:journey-records', []],
    ['canoe:v1:custom-moods', []]
  ])
  let attempt = 0
  const storage = {
    get(key) { return values.get(key) },
    set(key, value) { values.set(key, value) },
    remove(key) {
      if (attempt === 0 && key === 'canoe:v1:profile') return
      values.delete(key)
    }
  }
  const repo = createLocalJourneyRepository({ storage })

  const first = await repo.clearLocalDemoData()
  attempt += 1
  const retry = await repo.clearLocalDemoData()

  assert.equal(first.ok, false)
  assert.deepEqual(retry, { ok: true, data: null })
  assert.equal(values.size, 0)
})

test('runtime repository is import-safe in Node and reports unavailable wx only on use', async () => {
  const repo = getJourneyRepository()
  const result = await repo.getProfile()
  const guidance = await repo.getOnboardingGuidance()

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'RUNTIME_UNAVAILABLE')
  assert.equal(guidance.error.code, 'RUNTIME_UNAVAILABLE')
})

test('same operation ID deduplicates a canonical private record but rejects a changed payload', async () => {
  const repo = createLocalJourneyRepository({ storage: createMemoryStorage(), now: () => 1000 })
  const first = { stageId: 'surgery-recovery', moodId: 'calm', note: '一小步', operationId: 'op_abcdefghijklmnop' }
  await repo.saveConsent({ accepted: true, version: 'v1' })

  const added = await repo.addJourneyRecord(first)
  const repeated = await repo.addJourneyRecord(first)
  const conflict = await repo.addJourneyRecord(Object.assign({}, first, { note: '不同内容' }))

  assert.equal(added.ok, true)
  assert.deepEqual(repeated, added)
  assert.equal(conflict.ok, false)
  assert.equal(conflict.error.code, 'OPERATION_CONFLICT')
  assert.equal((await repo.listJourneyRecords()).data.length, 1)
})

test('old records remain readable and a post-write failure is safe to retry with its operation ID', async () => {
  const values = new Map([['canoe:v1:consent', { accepted: true, version: 'v1', updatedAt: 1 }]])
  let failAfterWrite = true
  const storage = {
    get(key) { return values.get(key) },
    set(key, value) {
      values.set(key, value)
      if (key === 'canoe:v1:journey-records' && failAfterWrite) {
        failAfterWrite = false
        throw new Error('write acknowledged too late')
      }
    },
    remove(key) { values.delete(key) }
  }
  const repo = createLocalJourneyRepository({ storage, now: () => 1000 })
  const input = { stageId: 'surgery-recovery', moodId: 'calm', note: '', operationId: 'op_qrstuvwxyzABCDEF' }

  const ambiguous = await repo.addJourneyRecord(input)
  const retry = await repo.addJourneyRecord(input)

  assert.equal(ambiguous.ok, false)
  assert.equal(retry.ok, true)
  assert.equal((await repo.listJourneyRecords()).data.length, 1)

  const legacyRepo = createLocalJourneyRepository({ storage: createMemoryStorage({
    'canoe:v1:journey-records': [{ id: '1000-1', createdAt: 1000, stageId: 'surgery-recovery', moodId: 'calm', note: '', visibility: 'private' }]
  }) })
  assert.equal((await legacyRepo.listJourneyRecords()).ok, true)
})
