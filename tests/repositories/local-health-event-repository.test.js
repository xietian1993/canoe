const test = require('node:test')
const assert = require('node:assert/strict')

const {
  HEALTH_EVENT_STORAGE_KEYS,
  V2_HEALTH_EVENT_STORAGE_KEYS,
  createLocalHealthEventRepository
} = require('../../miniprogram/repositories/local-health-event-repository')

const NOW = new Date(2026, 7, 2, 12, 0).getTime()

function createMemoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial))
  return {
    get: (key) => values.get(key),
    set: (key, value) => values.set(key, value),
    remove: (key) => values.delete(key)
  }
}

function validMedicationInput() {
  const occurredAt = new Date(2026, 7, 2, 8, 30).getTime()
  return {
    eventType: 'medication',
    occurredAt,
    localDate: '2026-08-02',
    localTime: '08:30',
    timezoneOffset: new Date(occurredAt).getTimezoneOffset(),
    stageId: 'radio-chemo-adjuvant',
    items: [{ catalogItemId: null, labelSnapshot: '来曲唑', source: 'custom' }],
    details: { doseValue: '1', doseUnit: '片', route: '口服' },
    note: '',
    inputMethod: 'manual',
    attachments: []
  }
}

function validTreatmentInput() {
  const occurredAt = new Date(2026, 7, 2, 12).getTime()
  return {
    eventType: 'treatment', occurredAt, localDate: '2026-08-02', localTime: '12:00',
    timezoneOffset: new Date(occurredAt).getTimezoneOffset(), stageId: 'radio-chemo-adjuvant',
    items: [{ catalogItemId: null, labelSnapshot: '本机方案', source: 'custom' }],
    details: { sessionLabel: '', hospital: '' }, note: '', inputMethod: 'manual', attachments: []
  }
}

function storedV2Event(overrides = {}) {
  return {
    schemaVersion: 2,
    eventId: 'evt_20260802_legacyv2event',
    eventType: 'medication',
    occurredAt: new Date(2026, 7, 2, 8, 30).getTime(),
    localDate: '2026-08-02',
    localTime: '08:30',
    timezoneOffset: new Date(2026, 7, 2, 8, 30).getTimezoneOffset(),
    stageId: 'radio-chemo-adjuvant',
    catalogItemId: 'med-endocrine-letrozole',
    labelSnapshot: '来曲唑',
    details: { doseValue: '1', doseUnit: '片', route: '口服' },
    note: '',
    inputMethod: 'manual',
    attachments: [],
    visibility: 'private',
    createdAt: NOW - 1000,
    updatedAt: NOW - 1000,
    revision: 1,
    deletedAt: null,
    legacySourceId: null,
    ...overrides
  }
}

function readyRepository(extra = {}) {
  return createLocalHealthEventRepository({
    storage: createMemoryStorage(Object.assign({
      'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
    }, extra)),
    now: () => NOW,
    randomText: () => 'abc123xyz789'
  })
}

test('business event and device sync metadata stay separate', async () => {
  const storage = createMemoryStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  })
  const repo = createLocalHealthEventRepository({
    storage,
    now: () => NOW,
    randomText: () => 'abc123xyz789'
  })
  const created = await repo.createHealthEvent(validMedicationInput())

  assert.equal(created.ok, true)
  assert.equal(storage.get(HEALTH_EVENT_STORAGE_KEYS.events)[0].syncState, undefined)
  assert.deepEqual(storage.get(HEALTH_EVENT_STORAGE_KEYS.syncMeta)[created.data.eventId], {
    eventId: created.data.eventId,
    syncState: 'local-only',
    lastSyncedAt: null
  })
})

test('an explicit operation event id deduplicates the same payload and rejects changed content', async () => {
  const repo = readyRepository()
  const eventId = 'evt_reminder_0123456789abcdef'

  const first = await repo.createHealthEvent(validMedicationInput(), { eventId })
  const second = await repo.createHealthEvent(validMedicationInput(), { eventId })
  const conflict = await repo.createHealthEvent({ ...validMedicationInput(), note: '不会覆盖首次记录' }, { eventId })

  assert.equal(first.ok, true)
  assert.equal(second.ok, true)
  assert.equal(second.data.eventId, eventId)
  assert.equal(conflict.ok, false)
  assert.equal(conflict.error.code, 'OPERATION_CONFLICT')
  assert.equal((await repo.listHealthEvents()).data.length, 1)
  assert.equal((await repo.getHealthEvent(eventId)).data.note, '')
})

test('restores only a deleted deterministic plan event without changing its id or duplicating storage', async () => {
  const repo = readyRepository()
  const eventId = 'evt_plan_0123456789abcdef0123456789abcdef'
  const created = (await repo.createHealthEvent(validTreatmentInput(), { eventId })).data
  const deleted = (await repo.softDeleteHealthEvent(eventId, created.revision)).data
  const restored = await repo.restoreHealthEvent(eventId, validTreatmentInput(), deleted.revision)

  assert.equal(restored.ok, true)
  assert.equal(restored.data.eventId, eventId)
  assert.equal(restored.data.deletedAt, null)
  assert.equal(restored.data.revision, deleted.revision + 1)
  assert.equal((await repo.listHealthEvents({ includeDeleted: true })).data.length, 1)
})

test('mutations require accepted consent and reads return defensive copies', async () => {
  const repo = createLocalHealthEventRepository({
    storage: createMemoryStorage(), now: () => NOW, randomText: () => 'abc123xyz789'
  })
  assert.equal((await repo.createHealthEvent(validMedicationInput())).error.code, 'CONSENT_REQUIRED')

  const ready = readyRepository()
  const created = (await ready.createHealthEvent(validMedicationInput())).data
  const listed = await ready.listHealthEvents()
  listed.data[0].items[0].labelSnapshot = '被外部修改'
  assert.equal((await ready.getHealthEvent(created.eventId)).data.items[0].labelSnapshot, '来曲唑')
})

test('migrates v2 events, sync metadata and recent items into v3 keys without deleting v2 data', async () => {
  const active = storedV2Event()
  const deleted = storedV2Event({
    eventId: 'evt_20260802_deletedv2item',
    eventType: 'emotion',
    catalogItemId: null,
    labelSnapshot: '平静',
    details: { moodId: 'calm', intensity: 'mild' },
    updatedAt: NOW - 500,
    deletedAt: NOW - 500
  })
  const v2Events = [active, deleted]
  const storage = createMemoryStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 },
    [V2_HEALTH_EVENT_STORAGE_KEYS.events]: v2Events,
    [V2_HEALTH_EVENT_STORAGE_KEYS.syncMeta]: {
      [active.eventId]: { eventId: active.eventId, syncState: 'local-only', lastSyncedAt: null },
      [deleted.eventId]: { eventId: deleted.eventId, syncState: 'local-only', lastSyncedAt: null }
    },
    [V2_HEALTH_EVENT_STORAGE_KEYS.catalogRecent]: { medication: ['med-endocrine-letrozole'] }
  })
  const repo = createLocalHealthEventRepository({ storage, now: () => NOW })

  const listed = await repo.listHealthEvents({ includeDeleted: true })
  assert.equal(listed.ok, true)
  assert.equal(listed.data.length, 2)
  const migratedActive = listed.data.find((event) => event.eventId === active.eventId)
  const migratedDeleted = listed.data.find((event) => event.eventId === deleted.eventId)
  assert.equal(migratedActive.schemaVersion, 3)
  assert.deepEqual(migratedActive.items.map((item) => item.labelSnapshot), ['来曲唑'])
  assert.equal(migratedDeleted.deletedAt, deleted.deletedAt)
  assert.deepEqual(storage.get(V2_HEALTH_EVENT_STORAGE_KEYS.events), v2Events)
  assert.equal(storage.get(HEALTH_EVENT_STORAGE_KEYS.schemaMigration).version, 3)
  assert.deepEqual(await repo.listRecentCatalogItems('medication'), { ok: true, data: ['med-endocrine-letrozole'] })
})

test('retries marker-last v2 migration after a partial v3 write without duplicating events', async () => {
  const active = storedV2Event()
  const values = new Map(Object.entries({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 },
    [V2_HEALTH_EVENT_STORAGE_KEYS.events]: [active]
  }))
  let failSyncWrite = true
  const storage = {
    get: (key) => values.get(key),
    set(key, value) {
      if (key === HEALTH_EVENT_STORAGE_KEYS.syncMeta && failSyncWrite) {
        failSyncWrite = false
        throw new Error('write failed once')
      }
      values.set(key, value)
    },
    remove: (key) => values.delete(key)
  }
  const repo = createLocalHealthEventRepository({ storage, now: () => NOW })

  assert.equal((await repo.listHealthEvents()).error.code, 'STORAGE_WRITE_FAILED')
  assert.equal(storage.get(HEALTH_EVENT_STORAGE_KEYS.schemaMigration), undefined)
  const retried = await repo.listHealthEvents()
  assert.equal(retried.ok, true)
  assert.equal(retried.data.length, 1)
  assert.equal(new Set(retried.data.map((event) => event.eventId)).size, 1)
  assert.equal(storage.get(HEALTH_EVENT_STORAGE_KEYS.schemaMigration).version, 3)
})

test('migration deduplicates retries and only then records completion', async () => {
  const storage = createMemoryStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 },
    'canoe:v1:journey-records': [{
      id: '1785637200000-1',
      createdAt: 1785637200000,
      stageId: 'radio-chemo-adjuvant',
      moodId: 'calm',
      note: '今天慢一点',
      visibility: 'private'
    }]
  })
  const repo = createLocalHealthEventRepository({
    storage, now: () => NOW, randomText: () => 'abc123xyz789'
  })

  assert.equal((await repo.migrateLegacyJourneyRecords()).ok, true)
  assert.equal((await repo.migrateLegacyJourneyRecords()).ok, true)
  assert.equal((await repo.listHealthEvents({ includeDeleted: true })).data.length, 1)
  assert.deepEqual(storage.get(HEALTH_EVENT_STORAGE_KEYS.migration), {
    version: 1,
    completedAt: NOW
  })
})

test('migration failure never writes completion marker or removes v1 data', async () => {
  const legacy = [{
    id: '1785637200000-1',
    createdAt: 1785637200000,
    stageId: 'radio-chemo-adjuvant',
    moodId: 'unknown',
    note: '',
    visibility: 'private'
  }]
  const storage = createMemoryStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 },
    'canoe:v1:journey-records': legacy
  })
  const repo = createLocalHealthEventRepository({ storage, now: () => NOW })

  assert.equal((await repo.migrateLegacyJourneyRecords()).ok, false)
  assert.equal(storage.get(HEALTH_EVENT_STORAGE_KEYS.migration), undefined)
  assert.deepEqual(storage.get('canoe:v1:journey-records'), legacy)
})

test('update and delete enforce expected revision and hide deleted events by default', async () => {
  const repo = readyRepository()
  const created = (await repo.createHealthEvent(validMedicationInput())).data

  assert.equal((await repo.updateHealthEvent(created.eventId, validMedicationInput(), 99)).error.code, 'REVISION_CONFLICT')
  const updated = await repo.updateHealthEvent(created.eventId, {
    ...validMedicationInput(), note: '按实际情况记录'
  }, created.revision)
  assert.equal(updated.data.revision, 2)
  assert.equal((await repo.softDeleteHealthEvent(created.eventId, 1)).error.code, 'REVISION_CONFLICT')
  assert.equal((await repo.softDeleteHealthEvent(created.eventId, updated.data.revision)).ok, true)
  assert.deepEqual((await repo.listHealthEvents()).data, [])
  assert.equal((await repo.listHealthEvents({ includeDeleted: true })).data.length, 1)
})

test('recent standard catalog ids are deduplicated and ordered per event type', async () => {
  const repo = readyRepository()
  assert.equal((await repo.markCatalogItemUsed('medication', 'med-endocrine-letrozole')).ok, true)
  assert.equal((await repo.markCatalogItemUsed('medication', 'med-chemo-paclitaxel')).ok, true)
  assert.equal((await repo.markCatalogItemUsed('medication', 'med-endocrine-letrozole')).ok, true)
  assert.deepEqual((await repo.listRecentCatalogItems('medication')).data, [
    'med-endocrine-letrozole',
    'med-chemo-paclitaxel'
  ])
  assert.equal((await repo.markCatalogItemUsed('surgery', 'med-endocrine-letrozole')).error.code, 'INVALID_CATALOG_ITEM')
})

test('malformed v2 storage fails closed instead of appearing empty', async () => {
  const repo = readyRepository({
    [V2_HEALTH_EVENT_STORAGE_KEYS.events]: [{ schemaVersion: 2, unexpected: true }]
  })
  assert.equal((await repo.listHealthEvents()).error.code, 'STORAGE_READ_FAILED')
})
