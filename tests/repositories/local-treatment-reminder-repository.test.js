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
    remove: (key) => values.delete(key),
    values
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

test('creates an idempotent batch of independent reminders with one verified persistence operation', async () => {
  const storage = createMemoryStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  })
  const repo = repositoryWith(storage)
  const inputs = [
    validMedicationReminder(),
    { ...validMedicationReminder(), catalogItemId: 'med-endocrine-goserelin', labelSnapshot: '戈舍瑞林' }
  ]

  const first = await repo.createRemindersBatch(inputs, { operationId: 'op_batch_create_123456' })
  const retry = await repo.createRemindersBatch(inputs, { operationId: 'op_batch_create_123456' })

  assert.equal(first.ok, true)
  assert.deepEqual(retry.data.map((item) => item.reminderId), first.data.map((item) => item.reminderId))
  assert.equal(storage.get(REMINDER_STORAGE_KEYS.business).length, 2)
  assert.equal(Object.keys(storage.get(REMINDER_STORAGE_KEYS.syncMeta)).length, 2)
})

test('batch creation validates every input before changing local reminder storage', async () => {
  const storage = createMemoryStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  })
  const repo = repositoryWith(storage)
  const result = await repo.createRemindersBatch([
    validMedicationReminder(),
    { ...validMedicationReminder(), localTime: '12:31' }
  ], { operationId: 'op_batch_invalid_12345' })

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'INVALID_LOCAL_TIME')
  assert.equal(storage.get(REMINDER_STORAGE_KEYS.business), undefined)
})

test('updates one primary reminder and appends same-type reminders without changing other rows', async () => {
  const repo = readyRepository()
  const primary = (await repo.createReminder(validMedicationReminder())).data
  const other = (await repo.createReminder({
    ...validMedicationReminder('2026-08-04', 18),
    labelSnapshot: '另一条安排'
  })).data
  const result = await repo.updateReminderAndAppend(
    primary.reminderId,
    { ...validMedicationReminder(), note: '一起查看' },
    primary.revision,
    [
      { ...validMedicationReminder(), catalogItemId: 'med-endocrine-goserelin', labelSnapshot: '戈舍瑞林' },
      { ...validMedicationReminder(), catalogItemId: null, labelSnapshot: '医院确认的支持针' }
    ],
    { operationId: 'op_edit_append_1234567' }
  )

  assert.equal(result.ok, true)
  assert.equal(result.data[0].reminderId, primary.reminderId)
  assert.equal(result.data[0].revision, 2)
  assert.deepEqual(result.data.map((item) => item.labelSnapshot), ['来曲唑', '戈舍瑞林', '医院确认的支持针'])
  assert.equal((await repo.getReminder(other.reminderId)).data.labelSnapshot, '另一条安排')
})

test('restores the previous reminder snapshot when batch sync metadata persistence fails', async () => {
  const storage = createMemoryStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  })
  const originalSet = storage.set
  let failed = false
  storage.set = (key, value) => {
    if (key === REMINDER_STORAGE_KEYS.syncMeta && !failed) {
      failed = true
      throw new Error('sync write failed')
    }
    return originalSet(key, value)
  }
  const repo = repositoryWith(storage)
  const result = await repo.createRemindersBatch([
    validMedicationReminder(),
    { ...validMedicationReminder(), catalogItemId: 'med-endocrine-goserelin', labelSnapshot: '戈舍瑞林' }
  ], { operationId: 'op_batch_rollback_1234' })

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'STORAGE_WRITE_FAILED')
  assert.equal(storage.get(REMINDER_STORAGE_KEYS.business), undefined)
  assert.equal(storage.get(REMINDER_STORAGE_KEYS.syncMeta), undefined)
})

test('idempotent retry repairs sync metadata after an interrupted rollback leaves business rows', async () => {
  const storage = createMemoryStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  })
  const originalSet = storage.set
  const originalRemove = storage.remove
  let failSync = true
  let failRollback = true
  storage.set = (key, value) => {
    if (key === REMINDER_STORAGE_KEYS.syncMeta && failSync) {
      failSync = false
      throw new Error('sync write failed')
    }
    return originalSet(key, value)
  }
  storage.remove = (key) => {
    if (key === REMINDER_STORAGE_KEYS.business && failRollback) {
      failRollback = false
      throw new Error('rollback interrupted')
    }
    return originalRemove(key)
  }
  const repo = repositoryWith(storage)
  const inputs = [
    validMedicationReminder(),
    { ...validMedicationReminder(), catalogItemId: 'med-endocrine-goserelin', labelSnapshot: '戈舍瑞林' }
  ]

  const first = await repo.createRemindersBatch(inputs, { operationId: 'op_batch_repair_12345' })
  const retry = await repo.createRemindersBatch(inputs, { operationId: 'op_batch_repair_12345' })

  assert.equal(first.ok, false)
  assert.equal(first.error.code, 'STORAGE_RECOVERY_FAILED')
  assert.equal(retry.ok, true)
  assert.equal(storage.get(REMINDER_STORAGE_KEYS.business).length, 2)
  assert.equal(Object.keys(storage.get(REMINDER_STORAGE_KEYS.syncMeta)).length, 2)
})

test('edit retry repairs sync metadata when the updated primary and appended row survived rollback', async () => {
  const storage = createMemoryStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  })
  const repo = repositoryWith(storage)
  const primary = (await repo.createReminder(validMedicationReminder())).data
  const originalSet = storage.set
  let failSync = true
  let failRollback = true
  storage.set = (key, value) => {
    if (key === REMINDER_STORAGE_KEYS.syncMeta && failSync) {
      failSync = false
      throw new Error('sync write failed')
    }
    if (key === REMINDER_STORAGE_KEYS.business && failRollback
      && Array.isArray(value) && value.length === 1) {
      failRollback = false
      throw new Error('rollback interrupted')
    }
    return originalSet(key, value)
  }
  const primaryInput = { ...validMedicationReminder(), note: '修改后' }
  const additions = [{
    ...validMedicationReminder(),
    catalogItemId: 'med-endocrine-goserelin',
    labelSnapshot: '戈舍瑞林'
  }]

  const first = await repo.updateReminderAndAppend(
    primary.reminderId, primaryInput, primary.revision, additions,
    { operationId: 'op_edit_repair_123456' }
  )
  const retry = await repo.updateReminderAndAppend(
    primary.reminderId, primaryInput, primary.revision, additions,
    { operationId: 'op_edit_repair_123456' }
  )

  assert.equal(first.ok, false)
  assert.equal(first.error.code, 'STORAGE_RECOVERY_FAILED')
  assert.equal(retry.ok, true)
  assert.equal(storage.get(REMINDER_STORAGE_KEYS.business).length, 2)
  assert.equal(Object.keys(storage.get(REMINDER_STORAGE_KEYS.syncMeta)).length, 2)
})
