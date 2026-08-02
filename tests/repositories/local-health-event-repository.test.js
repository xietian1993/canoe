const test = require('node:test')
const assert = require('node:assert/strict')

const {
  HEALTH_EVENT_STORAGE_KEYS,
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
    catalogItemId: null,
    labelSnapshot: '来曲唑',
    details: { doseValue: '1', doseUnit: '片', route: '口服' },
    note: '',
    inputMethod: 'manual',
    attachments: []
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

test('mutations require accepted consent and reads return defensive copies', async () => {
  const repo = createLocalHealthEventRepository({
    storage: createMemoryStorage(), now: () => NOW, randomText: () => 'abc123xyz789'
  })
  assert.equal((await repo.createHealthEvent(validMedicationInput())).error.code, 'CONSENT_REQUIRED')

  const ready = readyRepository()
  const created = (await ready.createHealthEvent(validMedicationInput())).data
  const listed = await ready.listHealthEvents()
  listed.data[0].labelSnapshot = '被外部修改'
  assert.equal((await ready.getHealthEvent(created.eventId)).data.labelSnapshot, '来曲唑')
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
    [HEALTH_EVENT_STORAGE_KEYS.events]: [{ schemaVersion: 2, unexpected: true }]
  })
  assert.equal((await repo.listHealthEvents()).error.code, 'STORAGE_READ_FAILED')
})
