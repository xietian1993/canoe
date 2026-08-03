const test = require('node:test')
const assert = require('node:assert/strict')

const {
  REMINDER_STORAGE_KEYS,
  createLocalTreatmentReminderRepository
} = require('../../miniprogram/repositories/local-treatment-reminder-repository')

const NOW = Date.UTC(2026, 7, 2, 8, 0)

function createMemoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial))
  return {
    get: (key) => values.get(key),
    set: (key, value) => values.set(key, value),
    remove: (key) => values.delete(key)
  }
}

function validMedicationReminder(localDate = '2026-08-03', hour = 12) {
  const scheduledAt = Date.UTC(2026, 7, Number(localDate.slice(-2)), hour, 30)
  return {
    eventType: 'medication',
    scheduledAt,
    localDate,
    localTime: `${String(hour).padStart(2, '0')}:30`,
    timezoneOffset: 0,
    stageId: 'radio-chemo-adjuvant',
    catalogItemId: 'med-endocrine-letrozole',
    labelSnapshot: '来曲唑',
    details: { doseValue: '1', doseUnit: '片', route: '口服' },
    note: '',
    alarmOffsetSeconds: 1800
  }
}

function repositoryWith(storage, now = NOW) {
  return createLocalTreatmentReminderRepository({
    storage,
    now: () => now,
    randomText: () => 'abc123xyz789'
  })
}

function readyRepository(extra = {}) {
  return repositoryWith(createMemoryStorage(Object.assign({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  }, extra)))
}

test('persists business, sync and device metadata under separate keys', async () => {
  const storage = createMemoryStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  })
  const repo = repositoryWith(storage)
  const created = await repo.createReminder(validMedicationReminder())

  assert.equal(created.ok, true)
  assert.equal(storage.get(REMINDER_STORAGE_KEYS.business)[0].reminderId, created.data.reminderId)
  assert.deepEqual(storage.get(REMINDER_STORAGE_KEYS.syncMeta)[created.data.reminderId], {
    reminderId: created.data.reminderId,
    syncState: 'local-only',
    lastSyncedAt: null
  })
  assert.equal(storage.get(REMINDER_STORAGE_KEYS.deviceMeta), undefined)
})

test('device metadata cannot mutate the reminder returned by listReminders', async () => {
  const storage = createMemoryStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  })
  const repo = repositoryWith(storage)
  const created = (await repo.createReminder(validMedicationReminder())).data
  const saved = await repo.saveDeviceMeta(created.reminderId, {
    reminderId: created.reminderId,
    calendarState: 'added',
    addedAt: NOW,
    addedFingerprint: 'fp_123',
    lastErrorCode: null
  })

  assert.equal(saved.ok, true)
  assert.equal('calendarState' in (await repo.listReminders()).data[0], false)
  assert.equal((await repo.getDeviceMeta(created.reminderId)).data.calendarState, 'added')
  assert.equal(storage.get(REMINDER_STORAGE_KEYS.business)[0].calendarState, undefined)
})

test('requires consent for mutations and returns defensive copies', async () => {
  const blocked = repositoryWith(createMemoryStorage())
  assert.equal((await blocked.createReminder(validMedicationReminder())).error.code, 'CONSENT_REQUIRED')

  const ready = readyRepository()
  const created = (await ready.createReminder(validMedicationReminder())).data
  const listed = await ready.listReminders()
  listed.data[0].labelSnapshot = '被外部修改'
  assert.equal((await ready.getReminder(created.reminderId)).data.labelSnapshot, '来曲唑')
})

test('filters by date and active state, ordered by scheduled time', async () => {
  const repo = readyRepository()
  const later = (await repo.createReminder(validMedicationReminder('2026-08-04', 18))).data
  const earlier = (await repo.createReminder(validMedicationReminder('2026-08-03', 9))).data
  await repo.cancelReminder(later.reminderId, later.revision)

  assert.deepEqual((await repo.listReminders()).data.map((item) => item.reminderId), [earlier.reminderId])
  assert.deepEqual((await repo.listReminders({ includeInactive: true })).data.map((item) => item.reminderId), [
    earlier.reminderId,
    later.reminderId
  ])
  assert.deepEqual((await repo.listReminders({ fromDate: '2026-08-04', includeInactive: true })).data.map((item) => item.reminderId), [later.reminderId])
})

test('update, cancel and completion enforce revisions', async () => {
  const repo = readyRepository()
  const created = (await repo.createReminder(validMedicationReminder())).data
  assert.equal((await repo.updateReminder(created.reminderId, validMedicationReminder(), 99)).error.code, 'REVISION_CONFLICT')

  const updated = await repo.updateReminder(created.reminderId, {
    ...validMedicationReminder(),
    note: '晚饭后查看'
  }, created.revision)
  assert.equal(updated.data.revision, 2)
  assert.equal((await repo.cancelReminder(created.reminderId, 1)).error.code, 'REVISION_CONFLICT')
  const completed = await repo.completeReminder(created.reminderId, 'evt_20260803_completed123', updated.data.revision)
  assert.equal(completed.data.status, 'completed')
})

test('fails closed for malformed documents or device metadata', async () => {
  const malformed = readyRepository({
    [REMINDER_STORAGE_KEYS.business]: [{ schemaVersion: 1, unexpected: true }]
  })
  assert.equal((await malformed.listReminders()).error.code, 'STORAGE_READ_FAILED')

  const repo = readyRepository()
  const created = (await repo.createReminder(validMedicationReminder())).data
  assert.equal((await repo.saveDeviceMeta(created.reminderId, {
    reminderId: created.reminderId,
    calendarState: 'added',
    addedAt: NOW,
    addedFingerprint: 'fp_123',
    lastErrorCode: null,
    unexpected: true
  })).error.code, 'INVALID_DEVICE_META')
})

test('clear removes business, sync and device-only metadata', async () => {
  const storage = createMemoryStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  })
  const repo = repositoryWith(storage)
  const created = (await repo.createReminder(validMedicationReminder())).data
  await repo.saveDeviceMeta(created.reminderId, {
    reminderId: created.reminderId,
    calendarState: 'failed',
    addedAt: null,
    addedFingerprint: null,
    lastErrorCode: 'native-failed'
  })

  assert.equal((await repo.clearLocalReminderData()).ok, true)
  for (const key of Object.values(REMINDER_STORAGE_KEYS)) assert.equal(storage.get(key), undefined)
})
