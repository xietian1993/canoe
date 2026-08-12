const test = require('node:test')
const assert = require('node:assert/strict')

const {
  PET_STORAGE_KEYS,
  createLocalPetRepository,
  isValidDialogueHistory
} = require('../../miniprogram/repositories/local-pet-repository')
const {
  getPetRepository,
  registerPetRecord,
  syncPetProgress
} = require('../../miniprogram/repositories/pet-repository')
const {
  STORAGE_KEYS: JOURNEY_STORAGE_KEYS,
  createLocalJourneyRepository
} = require('../../miniprogram/repositories/local-journey-repository')
const { selectPetReply } = require('../../miniprogram/domain/pet-companion')
const { selectPetInteractionReply } = require('../../miniprogram/domain/pet-interaction')

const NOW = new Date(2026, 7, 3, 10, 0).getTime()
const WELLNESS_SLEEP_KEY = 'canoe:v1:wellness-sleep-sessions'
const WELLNESS_WEIGHT_KEY = 'canoe:v1:wellness-weight-records'
const AWARENESS_OBSERVATION_KEY = 'canoe:v1:breast-awareness-observations'

function createMemoryStorage(initial = {}, behavior = {}) {
  const values = new Map(Object.entries(initial))
  return {
    get(key) {
      if (behavior.failGet === key) throw new Error('read failed')
      return values.get(key)
    },
    set(key, value) {
      if (behavior.failSet === key) throw new Error('write failed')
      values.set(key, value)
      if (typeof behavior.onSet === 'function') behavior.onSet(key, value)
    },
    remove(key) {
      if (behavior.failRemove === key) throw new Error('remove failed')
      values.delete(key)
      if (typeof behavior.onRemove === 'function') behavior.onRemove(key)
    }
  }
}

function createRepository(storage = createMemoryStorage(), now = NOW) {
  return createLocalPetRepository({ storage, now: () => now })
}

test('new pet data uses local-only defaults and saves a valid renamed profile', async () => {
  const storage = createMemoryStorage()
  const repo = createRepository(storage)

  assert.deepEqual((await repo.getProfile()).data, {
    schemaVersion: 1,
    nickname: '小舟',
    reducedMotion: false,
    createdAt: NOW,
    updatedAt: NOW
  })
  assert.deepEqual((await repo.getProgress()).data.processedEventIds, [])
  assert.equal((await repo.getProgress()).data.level, 1)
  assert.deepEqual((await repo.getDialogueHistory()).data.entries, [])
  assert.deepEqual((await repo.getPetReplySequence('home-direct')).data, {
    cursor: 0,
    lastFragmentId: null
  })

  const saved = await repo.saveProfile({ nickname: '  阿福  ', reducedMotion: true })
  assert.equal(saved.ok, true)
  assert.equal(saved.data.nickname, '阿福')
  assert.equal(saved.data.reducedMotion, true)
  assert.deepEqual(storage.get(PET_STORAGE_KEYS.profile), saved.data)
  assert.equal(Object.hasOwn(saved.data, 'openid'), false)
})

test('reply sequence advances one scene in stable order without exposing mutable storage', async () => {
  const storage = createMemoryStorage({
    [PET_STORAGE_KEYS.replySequence]: {
      schemaVersion: 1,
      scenes: {
        'another-scene': { cursor: 7, lastFragmentId: 'another-fragment', updatedAt: NOW }
      },
      createdAt: NOW,
      updatedAt: NOW
    }
  })
  const repo = createRepository(storage)

  const first = await repo.advancePetReplySequence('home-direct', 'ordinary-1')
  const second = await repo.advancePetReplySequence('home-direct', 'encourage-1')
  const sequence = await repo.getPetReplySequence('home-direct')

  assert.deepEqual(first.data, { cursor: 1, lastFragmentId: 'ordinary-1' })
  assert.deepEqual(second.data, { cursor: 2, lastFragmentId: 'encourage-1' })
  assert.deepEqual(sequence.data, { cursor: 2, lastFragmentId: 'encourage-1' })
  sequence.data.cursor = 99
  assert.deepEqual((await repo.getPetReplySequence('home-direct')).data, {
    cursor: 2,
    lastFragmentId: 'encourage-1'
  })
  assert.deepEqual(storage.get(PET_STORAGE_KEYS.replySequence).scenes['another-scene'], {
    cursor: 7,
    lastFragmentId: 'another-fragment',
    updatedAt: NOW
  })
})

test('reply sequence treats prototype-named scenes as empty instead of corrupting the cursor', async () => {
  const storage = createMemoryStorage()
  const repo = createRepository(storage)

  assert.deepEqual((await repo.getPetReplySequence('constructor')).data, {
    cursor: 0,
    lastFragmentId: null
  })
  assert.deepEqual(await repo.advancePetReplySequence('constructor', 'ordinary-1'), {
    ok: true,
    data: { cursor: 1, lastFragmentId: 'ordinary-1' }
  })
  assert.deepEqual(storage.get(PET_STORAGE_KEYS.replySequence).scenes.constructor, {
    cursor: 1,
    lastFragmentId: 'ordinary-1',
    updatedAt: NOW
  })
})

test('reply sequence safely falls back from malformed cache and leaves stored state unchanged on write failure', async () => {
  const malformedStorage = createMemoryStorage({
    [PET_STORAGE_KEYS.replySequence]: { schemaVersion: 1, scenes: { 'home-direct': { cursor: -1 } } }
  })
  const malformedRepo = createRepository(malformedStorage)
  assert.deepEqual((await malformedRepo.getPetReplySequence('home-direct')).data, {
    cursor: 0,
    lastFragmentId: null
  })

  const storage = createMemoryStorage({}, { failSet: PET_STORAGE_KEYS.replySequence })
  const repo = createRepository(storage)
  const result = await repo.advancePetReplySequence('home-direct', 'encourage-1')
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'STORAGE_WRITE_FAILED')
  assert.equal(storage.get(PET_STORAGE_KEYS.replySequence), undefined)
  assert.deepEqual((await repo.getPetReplySequence('home-direct')).data, {
    cursor: 0,
    lastFragmentId: null
  })
})

test('profile rejects invalid nicknames and malformed cache fails closed', async () => {
  const repo = createRepository()
  assert.equal((await repo.saveProfile({ nickname: '', reducedMotion: false })).error.code, 'INVALID_PET_PROFILE')
  assert.equal((await repo.saveProfile({ nickname: '小舟', reducedMotion: 'yes' })).error.code, 'INVALID_PET_PROFILE')

  const malformed = createRepository(createMemoryStorage({
    [PET_STORAGE_KEYS.profile]: { schemaVersion: 1, nickname: '', reducedMotion: false, createdAt: NOW, updatedAt: NOW }
  }))
  assert.equal((await malformed.getProfile()).error.code, 'STORAGE_READ_FAILED')
})

test('record registration is idempotent and editing or retrying does not grow twice', async () => {
  const repo = createRepository()
  const eventId = 'evt_20260803_petgrowth123'

  const first = await repo.registerPetRecord(eventId)
  const retried = await repo.registerPetRecord(eventId)

  assert.equal(first.ok, true)
  assert.equal(first.data.recordCount, 1)
  assert.equal(first.data.level, 2)
  assert.equal(first.data.added, true)
  assert.equal(retried.data.recordCount, 1)
  assert.equal(retried.data.level, 2)
  assert.equal(retried.data.added, false)
  assert.deepEqual(retried.data.rewards.filter((item) => item.unlocked).map((item) => item.id), ['gentle-nod'])
  assert.equal((await repo.registerPetRecord('bad-id')).error.code, 'INVALID_EVENT_ID')
})

test('legacy progress cache migrates its level without clearing retained records', async () => {
  const eventIds = [
    'evt_20260801_legacy12345',
    'evt_20260802_legacy12345',
    'evt_20260803_legacy12345'
  ]
  const storage = createMemoryStorage({
    [PET_STORAGE_KEYS.progress]: {
      schemaVersion: 1,
      processedEventIds: eventIds,
      createdAt: NOW,
      updatedAt: NOW
    }
  })
  const progress = await createRepository(storage).getProgress()

  assert.equal(progress.ok, true)
  assert.deepEqual(progress.data.processedEventIds, eventIds)
  assert.equal(progress.data.recordCount, 3)
  assert.equal(progress.data.level, 3)
  assert.equal(storage.get(PET_STORAGE_KEYS.progress).level, 3)
})

test('cached level is monotonic and survives a release with the same record count', async () => {
  const storage = createMemoryStorage({
    [PET_STORAGE_KEYS.progress]: {
      schemaVersion: 1,
      processedEventIds: ['evt_20260801_cachedlevel123'],
      level: 8,
      createdAt: NOW,
      updatedAt: NOW
    }
  })
  const progress = await createRepository(storage).getProgress()

  assert.equal(progress.data.recordCount, 1)
  assert.equal(progress.data.level, 8)
})

test('sync adds missing active or deleted health events but never removes prior growth', async () => {
  const repo = createRepository()
  await repo.registerPetRecord('evt_20260801_existing123')

  const synced = await repo.syncPetProgress([
    { eventId: 'evt_20260801_existing123', eventType: 'medication', deletedAt: null },
    { eventId: 'evt_20260802_deleted1234', eventType: 'emotion', deletedAt: NOW },
    { eventId: 'evt_20260803_newrecord123', eventType: 'surgery', deletedAt: null },
    { eventId: 'bad-id', eventType: 'treatment', deletedAt: null },
    { eventId: 'evt_20260803_unknown1234', eventType: 'unknown', deletedAt: null }
  ])

  assert.equal(synced.ok, true)
  assert.equal(synced.data.recordCount, 3)
  assert.equal(synced.data.addedCount, 2)
  assert.deepEqual(synced.data.processedEventIds, [
    'evt_20260801_existing123',
    'evt_20260802_deleted1234',
    'evt_20260803_newrecord123'
  ])

  const afterDeletion = await repo.syncPetProgress([])
  assert.equal(afterDeletion.data.recordCount, 3)
  assert.equal(afterDeletion.data.addedCount, 0)
})

test('stored sleep wake dates count once across segments and deletion does not reduce growth', async () => {
  const firstSleepAt = new Date(2026, 7, 11, 22, 0).getTime()
  const firstWakeAt = new Date(2026, 7, 12, 6, 0).getTime()
  const secondSleepAt = new Date(2026, 7, 12, 7, 0).getTime()
  const secondWakeAt = new Date(2026, 7, 12, 8, 0).getTime()
  const updatedAt = new Date(2026, 7, 12, 9, 0).getTime()
  const storage = createMemoryStorage({
    [WELLNESS_SLEEP_KEY]: {
      schemaVersion: 1,
      entries: [
        {
          schemaVersion: 1,
          sessionId: 'slp_20260812_night0001',
          sleepAt: firstSleepAt,
          wakeAt: firstWakeAt,
          wakeDate: '2026-08-12',
          createdAt: updatedAt,
          updatedAt
        },
        {
          schemaVersion: 1,
          sessionId: 'slp_20260812_nap00002',
          sleepAt: secondSleepAt,
          wakeAt: secondWakeAt,
          wakeDate: '2026-08-12',
          createdAt: updatedAt,
          updatedAt
        }
      ],
      updatedAt
    }
  })
  const repo = createRepository(storage, updatedAt)

  const first = await repo.syncPetProgress([])
  const retried = await repo.syncPetProgress([])
  storage.remove(WELLNESS_SLEEP_KEY)
  const afterDeletion = await repo.syncPetProgress([])

  assert.equal(first.ok, true)
  assert.equal(first.data.addedCount, 1)
  assert.deepEqual(first.data.processedEventIds, ['evt_wellness_sleep_20260812'])
  assert.equal(retried.data.addedCount, 0)
  assert.equal(afterDeletion.data.recordCount, 1)
  assert.equal(afterDeletion.data.addedCount, 0)
})

test('stored weight date edits and retries count once without retaining private values', async () => {
  const measuredAt = new Date(2026, 7, 12, 8, 30).getTime()
  const updatedAt = new Date(2026, 7, 12, 9, 0).getTime()
  const storage = createMemoryStorage({
    [WELLNESS_WEIGHT_KEY]: {
      schemaVersion: 1,
      entries: [{
        schemaVersion: 1,
        recordId: 'wgt_20260812',
        localDate: '2026-08-12',
        measuredAt,
        valueKg: 60.5,
        inputUnit: 'kg',
        createdAt: updatedAt,
        updatedAt
      }],
      updatedAt
    }
  })
  const repo = createRepository(storage, updatedAt)

  const first = await repo.syncPetProgress([])
  storage.set(WELLNESS_WEIGHT_KEY, {
    schemaVersion: 1,
    entries: [{
      schemaVersion: 1,
      recordId: 'wgt_20260812',
      localDate: '2026-08-12',
      measuredAt,
      valueKg: 61.2,
      inputUnit: 'jin',
      createdAt: updatedAt,
      updatedAt: updatedAt + 1
    }],
    updatedAt: updatedAt + 1
  })
  const afterEdit = await repo.syncPetProgress([])
  const storedProgress = storage.get(PET_STORAGE_KEYS.progress)
  const serializedProgress = JSON.stringify(storedProgress)

  assert.equal(first.ok, true)
  assert.equal(first.data.addedCount, 1)
  assert.equal(afterEdit.data.addedCount, 0)
  assert.deepEqual(storedProgress.processedEventIds, ['evt_wellness_weight_20260812'])
  for (const privateField of ['valueKg', 'measuredAt', 'sleepAt', 'wakeAt', 'duration', 'note', '60.5', '61.2']) {
    assert.equal(serializedProgress.includes(privateField), false)
  }
})

test('wellness dates merge with medical events and a later pet-home sync repairs a failed growth write', async () => {
  const updatedAt = new Date(2026, 7, 12, 9, 0).getTime()
  const values = {
    [WELLNESS_WEIGHT_KEY]: {
      schemaVersion: 1,
      entries: [{
        schemaVersion: 1,
        recordId: 'wgt_20260812',
        localDate: '2026-08-12',
        measuredAt: updatedAt,
        valueKg: 60.5,
        inputUnit: 'kg',
        createdAt: updatedAt,
        updatedAt
      }],
      updatedAt
    }
  }
  const failedStorage = createMemoryStorage(values, { failSet: PET_STORAGE_KEYS.progress })
  const medicalEvents = [{ eventId: 'evt_20260812_medical1234', eventType: 'treatment', deletedAt: null }]

  const failed = await createRepository(failedStorage, updatedAt).syncPetProgress(medicalEvents)
  assert.equal(failed.ok, false)
  assert.equal(failed.error.code, 'STORAGE_WRITE_FAILED')
  assert.equal(failedStorage.get(WELLNESS_WEIGHT_KEY).entries[0].valueKg, 60.5)

  const repairedStorage = createMemoryStorage(values)
  const repaired = await createRepository(repairedStorage, updatedAt).syncPetProgress(medicalEvents)
  assert.equal(repaired.ok, true)
  assert.equal(repaired.data.addedCount, 2)
  assert.deepEqual(repaired.data.processedEventIds, [
    'evt_20260812_medical1234',
    'evt_wellness_weight_20260812'
  ])
})

test('malformed wellness envelopes fail calmly without changing retained pet progress', async () => {
  const retainedProgress = {
    schemaVersion: 1,
    processedEventIds: ['evt_20260801_existing123'],
    level: 2,
    createdAt: NOW,
    updatedAt: NOW
  }
  const malformedStores = [
    { schemaVersion: 2, entries: [], updatedAt: NOW },
    { schemaVersion: 1, entries: 'not-an-array', updatedAt: NOW },
    { schemaVersion: 1, entries: [{ wakeDate: '2026-02-30' }], updatedAt: NOW },
    { schemaVersion: 1, entries: [], updatedAt: NOW, unexpected: true }
  ]

  for (const malformed of malformedStores) {
    const storage = createMemoryStorage({
      [PET_STORAGE_KEYS.progress]: retainedProgress,
      [WELLNESS_SLEEP_KEY]: malformed
    })
    const result = await createRepository(storage).syncPetProgress([
      { eventId: 'evt_20260812_medical1234', eventType: 'treatment', deletedAt: null }
    ])

    assert.equal(result.ok, false)
    assert.equal(result.error.code, 'STORAGE_READ_FAILED')
    assert.deepEqual(storage.get(PET_STORAGE_KEYS.progress), retainedProgress)
  }
})

test('malformed wellness is rejected before legacy progress migration can write', async () => {
  const eventIds = [
    'evt_20260801_legacy12345',
    'evt_20260802_legacy12345',
    'evt_20260803_legacy12345'
  ]
  const legacyProgressStores = [
    {
      schemaVersion: 1,
      processedEventIds: eventIds,
      createdAt: NOW,
      updatedAt: NOW
    },
    {
      schemaVersion: 1,
      processedEventIds: eventIds,
      level: 1,
      createdAt: NOW,
      updatedAt: NOW
    }
  ]

  for (const legacyProgress of legacyProgressStores) {
    let progressSetCount = 0
    const originalBytes = JSON.stringify(legacyProgress)
    const storage = createMemoryStorage({
      [PET_STORAGE_KEYS.progress]: legacyProgress,
      [WELLNESS_SLEEP_KEY]: { schemaVersion: 1, entries: 'malformed', updatedAt: NOW }
    }, {
      onSet(key) {
        if (key === PET_STORAGE_KEYS.progress) progressSetCount += 1
      }
    })

    const result = await createRepository(storage).syncPetProgress([
      { eventId: 'evt_20260812_medical1234', eventType: 'treatment', deletedAt: null }
    ])

    assert.equal(result.ok, false)
    assert.equal(result.error.code, 'STORAGE_READ_FAILED')
    assert.equal(progressSetCount, 0)
    assert.equal(JSON.stringify(storage.get(PET_STORAGE_KEYS.progress)), originalBytes)
  }
})

test('strict wellness entry schemas reject incomplete, extra, invalid-interval, and invalid-weight data', async () => {
  const sleepAt = new Date(2026, 7, 11, 22, 0).getTime()
  const wakeAt = new Date(2026, 7, 12, 6, 0).getTime()
  const updatedAt = new Date(2026, 7, 12, 9, 0).getTime()
  const sleep = {
    schemaVersion: 1,
    sessionId: 'slp_20260812_night0001',
    sleepAt,
    wakeAt,
    wakeDate: '2026-08-12',
    createdAt: updatedAt,
    updatedAt
  }
  const weight = {
    schemaVersion: 1,
    recordId: 'wgt_20260812',
    localDate: '2026-08-12',
    measuredAt: updatedAt,
    valueKg: 60.5,
    inputUnit: 'kg',
    createdAt: updatedAt,
    updatedAt
  }
  const malformedStores = [
    {
      key: WELLNESS_SLEEP_KEY,
      envelope: { schemaVersion: 1, entries: [{ schemaVersion: 1, wakeDate: '2026-08-12', createdAt: updatedAt, updatedAt }], updatedAt }
    },
    {
      key: WELLNESS_SLEEP_KEY,
      envelope: { schemaVersion: 1, entries: [{ ...sleep, note: 'must not be accepted' }], updatedAt }
    },
    {
      key: WELLNESS_SLEEP_KEY,
      envelope: { schemaVersion: 1, entries: [{ ...sleep, sleepAt: wakeAt, wakeAt: sleepAt }], updatedAt }
    },
    {
      key: WELLNESS_WEIGHT_KEY,
      envelope: { schemaVersion: 1, entries: [{ ...weight, valueKg: -1, inputUnit: 'stone' }], updatedAt }
    }
  ]

  for (const { key, envelope } of malformedStores) {
    const storage = createMemoryStorage({ [key]: envelope })
    const result = await createRepository(storage, updatedAt).syncPetProgress([])

    assert.equal(result.ok, false)
    assert.equal(result.error.code, 'STORAGE_READ_FAILED')
    assert.equal(storage.get(PET_STORAGE_KEYS.progress), undefined)
  }
})

test('awareness summary exposes exactly five aggregate fields without private observation or wellness values', async () => {
  const sleepAt = new Date(2026, 7, 2, 22, 0).getTime()
  const wakeAt = new Date(2026, 7, 3, 6, 0).getTime()
  const privateMarker = 'private-note-family-imaging-marker'
  const storage = createMemoryStorage({
    [AWARENESS_OBSERVATION_KEY]: {
      schemaVersion: 1,
      entries: [{
        id: 'obs_20260802_private',
        observedAt: '2026-08-02',
        concernType: 'imaging-follow-up',
        note: privateMarker,
        nextStep: 'prepare-appointment',
        createdAt: NOW,
        updatedAt: NOW
      }],
      updatedAt: NOW
    },
    [WELLNESS_SLEEP_KEY]: {
      schemaVersion: 1,
      entries: [{
        schemaVersion: 1,
        sessionId: 'slp_20260803_private1',
        sleepAt,
        wakeAt,
        wakeDate: '2026-08-03',
        createdAt: NOW,
        updatedAt: NOW
      }],
      updatedAt: NOW
    },
    [WELLNESS_WEIGHT_KEY]: {
      schemaVersion: 1,
      entries: [{
        schemaVersion: 1,
        recordId: 'wgt_20260803',
        localDate: '2026-08-03',
        measuredAt: NOW,
        valueKg: 63.7,
        inputUnit: 'kg',
        createdAt: NOW,
        updatedAt: NOW
      }],
      updatedAt: NOW
    }
  })

  const result = await createRepository(storage).getAwarenessSummary()

  assert.equal(result.ok, true)
  assert.deepEqual(Object.keys(result.data).sort(), [
    'hasPrepareConsultation', 'hasRecentSleep', 'hasRecentWeight',
    'latestObservationDate', 'observationCount'
  ].sort())
  assert.deepEqual(result.data, {
    observationCount: 1,
    latestObservationDate: '2026-08-02',
    hasPrepareConsultation: true,
    hasRecentSleep: true,
    hasRecentWeight: true
  })
  assert.doesNotMatch(JSON.stringify(result.data), /private|imaging|63\.7|sleepAt|wakeAt|valueKg/)
})

test('awareness summary fails closed on any malformed related cache without writing or removing storage', async () => {
  const malformedStores = [
    [AWARENESS_OBSERVATION_KEY, { schemaVersion: 2, entries: [], updatedAt: NOW }],
    [AWARENESS_OBSERVATION_KEY, {
      schemaVersion: 1,
      entries: [{
        id: 'obs_20260231_invalid',
        observedAt: '2026-02-31',
        concernType: 'general-worry',
        note: '',
        nextStep: 'not-decided',
        createdAt: NOW,
        updatedAt: NOW
      }],
      updatedAt: NOW
    }],
    [WELLNESS_SLEEP_KEY, { schemaVersion: 1, entries: 'malformed', updatedAt: NOW }],
    [WELLNESS_WEIGHT_KEY, { schemaVersion: 1, entries: [{ localDate: '2026-08-03' }], updatedAt: NOW }]
  ]

  for (const [key, value] of malformedStores) {
    let setCount = 0
    let removeCount = 0
    const storage = createMemoryStorage({ [key]: value }, {
      onSet: () => { setCount += 1 },
      onRemove: () => { removeCount += 1 }
    })

    const result = await createRepository(storage).getAwarenessSummary()

    assert.equal(result.ok, false, key)
    assert.equal(result.error.code, 'STORAGE_READ_FAILED', key)
    assert.equal(setCount, 0, key)
    assert.equal(removeCount, 0, key)
    assert.deepEqual(storage.get(key), value, key)
  }
})

test('observation create update and delete never change retained pet growth', async () => {
  const storage = createMemoryStorage({
    [JOURNEY_STORAGE_KEYS.consent]: { accepted: true, version: 'v1', updatedAt: NOW }
  })
  const journeyRepository = createLocalJourneyRepository({ storage, now: () => NOW })
  const petRepository = createRepository(storage)
  const before = await petRepository.getProgress()

  const created = await journeyRepository.createAwarenessObservation({
    observedAt: '2026-08-03',
    concernType: 'general-worry',
    note: 'private-observation-marker',
    nextStep: 'not-decided'
  })
  assert.equal(created.ok, true)
  const updated = await journeyRepository.updateAwarenessObservation(created.data.id, {
    observedAt: '2026-08-02',
    concernType: 'pain',
    note: 'private-observation-marker-updated',
    nextStep: 'prepare-appointment'
  })
  assert.equal(updated.ok, true)
  assert.equal((await journeyRepository.deleteAwarenessObservation(created.data.id)).ok, true)

  const after = await petRepository.getProgress()
  assert.deepEqual(after.data.processedEventIds, before.data.processedEventIds)
  assert.equal(after.data.level, before.data.level)
  assert.deepEqual(after.data.rewards, before.data.rewards)
  assert.equal(storage.get(PET_STORAGE_KEYS.progress), undefined)
})

test('dialogue history compactly retains recent replies in at most twenty entries and snoozes a reminder', async () => {
  const repo = createRepository()
  for (let index = 0; index < 22; index += 1) {
    assert.equal((await repo.recordReply(`reply-${index}`)).ok, true)
  }
  const snoozed = await repo.snoozeReminder('rmd_20260803_snooze123', '2026-08-04')

  assert.equal(snoozed.ok, true)
  assert.equal(snoozed.data.entries.length <= 20, true)
  assert.match(snoozed.data.entries[0].replyId, /^seen_/)
  assert.equal(snoozed.data.entries.some((entry) => entry.replyId.includes('reply-0')), true)
  assert.deepEqual(snoozed.data.snoozedReminders, [{
    reminderId: 'rmd_20260803_snooze123',
    untilDate: '2026-08-04'
  }])
  assert.equal((await repo.snoozeReminder('bad', '04/08/2026')).error.code, 'INVALID_SNOOZE')
})

test('snooze history accepts treatment occurrence task ids without changing its stored schema', async () => {
  const repo = createRepository()
  const result = await repo.snoozeReminder('toc_tpl_plan00001_0001', '2026-08-04')

  assert.equal(result.ok, true)
  assert.deepEqual(result.data.snoozedReminders, [{
    reminderId: 'toc_tpl_plan00001_0001',
    untilDate: '2026-08-04'
  }])
  assert.equal(isValidDialogueHistory(result.data), true)
})

test('twenty-two replies in one seven-day window remain unique after storage compaction', async () => {
  const repo = createRepository()
  const shown = new Set()
  const context = {
    nickname: '小舟',
    intent: 'record-event',
    stageId: 'radio-chemo-adjuvant',
    eventType: 'treatment',
    taskState: null,
    feelingId: null,
    timeBand: 'morning',
    recordCount: 5
  }

  for (let index = 0; index < 22; index += 1) {
    const history = await repo.getDialogueHistory()
    const reply = selectPetReply(context, { entries: history.data.entries, now: NOW })
    assert.equal(reply.ok, true)
    assert.equal(shown.has(reply.data.replyId), false)
    shown.add(reply.data.replyId)
    assert.equal((await repo.recordReply(reply.data.replyId)).ok, true)
  }

  assert.equal((await repo.getDialogueHistory()).data.entries.length <= 20, true)
})

test('packed dialogue history preserves each reply exact seven-day boundary after roundtrip', async () => {
  let currentTime = NOW
  const storage = createMemoryStorage()
  const repo = createLocalPetRepository({ storage, now: () => currentTime })
  const context = {
    nickname: '小舟',
    interactionType: 'tap',
    hitZone: 'head',
    itemId: null,
    stageId: 'check-waiting',
    taskState: 'today',
    feelingId: 'calm',
    timeBand: 'morning',
    recordCount: 5
  }

  const first = selectPetInteractionReply(context, { entries: [], now: currentTime })
  assert.equal(first.ok, true)
  assert.equal((await repo.recordReply(first.data.replyId)).ok, true)

  currentTime += 12 * 60 * 60 * 1000
  const beforeSecond = await repo.getDialogueHistory()
  const second = selectPetInteractionReply(context, {
    entries: beforeSecond.data.entries,
    now: currentTime
  })
  assert.equal(second.ok, true)
  assert.notEqual(second.data.replyId, first.data.replyId)
  assert.equal((await repo.recordReply(second.data.replyId)).ok, true)

  currentTime = NOW + 7 * 24 * 60 * 60 * 1000
  const roundtripped = await repo.getDialogueHistory()
  assert.match(roundtripped.data.entries[0].replyId, /^seen_/)
  const eligible = selectPetInteractionReply(context, {
    entries: roundtripped.data.entries,
    now: currentTime
  })

  assert.equal(eligible.ok, true)
  assert.equal(eligible.data.replyId, first.data.replyId)
  assert.notEqual(eligible.data.replyId, second.data.replyId)
})

test('pet writes fail independently and retain prior valid data', async () => {
  const storage = createMemoryStorage({}, { failSet: PET_STORAGE_KEYS.progress })
  const repo = createRepository(storage)

  assert.equal((await repo.registerPetRecord('evt_20260803_writefail123')).error.code, 'STORAGE_WRITE_FAILED')
  assert.equal(storage.get(PET_STORAGE_KEYS.progress), undefined)
  assert.equal((await repo.getProfile()).ok, true)
})

test('clear attempts and verifies all four pet keys', async () => {
  const seeded = {
    [PET_STORAGE_KEYS.profile]: { schemaVersion: 1, nickname: '小舟', reducedMotion: false, createdAt: NOW, updatedAt: NOW },
    [PET_STORAGE_KEYS.progress]: { schemaVersion: 1, processedEventIds: ['evt_20260803_clear12345'], createdAt: NOW, updatedAt: NOW },
    [PET_STORAGE_KEYS.dialogueHistory]: { schemaVersion: 1, entries: [], snoozedReminders: [], updatedAt: NOW },
    [PET_STORAGE_KEYS.replySequence]: { schemaVersion: 1, scenes: {}, createdAt: NOW, updatedAt: NOW }
  }
  const storage = createMemoryStorage(seeded)
  const repo = createRepository(storage)

  assert.equal((await repo.clearLocalPetData()).ok, true)
  for (const key of Object.values(PET_STORAGE_KEYS)) assert.equal(storage.get(key), undefined)

  const partialStorage = createMemoryStorage(seeded, { failRemove: PET_STORAGE_KEYS.progress })
  assert.equal((await createRepository(partialStorage).clearLocalPetData()).error.code, 'STORAGE_WRITE_FAILED')
  assert.deepEqual(partialStorage.get(PET_STORAGE_KEYS.progress), seeded[PET_STORAGE_KEYS.progress])
})

test('clear accepts the empty-string value returned by WeChat for an absent key', async () => {
  const values = new Map(Object.entries({
    [PET_STORAGE_KEYS.profile]: { schemaVersion: 1, nickname: '小舟', reducedMotion: false, createdAt: NOW, updatedAt: NOW },
    [PET_STORAGE_KEYS.progress]: { schemaVersion: 1, processedEventIds: [], createdAt: NOW, updatedAt: NOW },
    [PET_STORAGE_KEYS.dialogueHistory]: { schemaVersion: 1, entries: [], snoozedReminders: [], updatedAt: NOW }
  }))
  const storage = {
    get: (key) => values.has(key) ? values.get(key) : '',
    set: (key, value) => values.set(key, value),
    remove: (key) => values.delete(key)
  }

  assert.equal((await createRepository(storage).clearLocalPetData()).ok, true)
})

test('runtime pet repository is import-safe and public growth helpers fail calmly outside WeChat', async () => {
  assert.equal((await getPetRepository().getProfile()).error.code, 'RUNTIME_UNAVAILABLE')
  assert.equal((await registerPetRecord('evt_20260803_runtime1234')).error.code, 'RUNTIME_UNAVAILABLE')
  assert.equal((await syncPetProgress([])).error.code, 'RUNTIME_UNAVAILABLE')
})
