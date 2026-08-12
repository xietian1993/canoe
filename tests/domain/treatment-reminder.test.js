const test = require('node:test')
const assert = require('node:assert/strict')

const {
  ALARM_OFFSETS,
  REMINDER_TYPES,
  SCHEMA_VERSION,
  cancelTreatmentReminder,
  completeTreatmentReminder,
  createReminderId,
  createTreatmentReminder,
  expandReminderBatchInputs,
  isStoredTreatmentReminder,
  updateTreatmentReminder,
  validateTreatmentReminderInput
} = require('../../miniprogram/domain/treatment-reminder')

const NOW = Date.UTC(2026, 7, 2, 8, 0)
const SCHEDULED_AT = Date.UTC(2026, 7, 3, 12, 30)

const common = Object.freeze({
  scheduledAt: SCHEDULED_AT,
  localDate: '2026-08-03',
  localTime: '12:30',
  timezoneOffset: 0,
  stageId: 'radio-chemo-adjuvant',
  note: '按自己记录的安排查看。',
  alarmOffsetSeconds: 1800
})

const fixtures = Object.freeze({
  medication: {
    ...common,
    eventType: 'medication',
    catalogItemId: 'med-endocrine-letrozole',
    labelSnapshot: '来曲唑',
    details: { doseValue: '1', doseUnit: '片', route: '口服' }
  },
  examination: {
    ...common,
    eventType: 'examination',
    catalogItemId: 'exam-blood-routine',
    labelSnapshot: '血常规',
    details: { hospital: '示例医院' }
  },
  treatment: {
    ...common,
    eventType: 'treatment',
    catalogItemId: 'treatment-radiotherapy',
    labelSnapshot: '放疗',
    details: { sessionLabel: '第 3 次', hospital: '示例医院' }
  },
  surgery: {
    ...common,
    eventType: 'surgery',
    catalogItemId: 'surgery-breast-conserving',
    labelSnapshot: '保乳手术',
    details: { hospital: '示例医院' }
  }
})

test('creates a private cloud-ready reminder without device or account metadata', () => {
  const result = createTreatmentReminder(fixtures.medication, {
    now: NOW,
    reminderId: 'rmd_20260802_a123456789'
  })

  assert.equal(result.ok, true)
  assert.equal(result.data.schemaVersion, 1)
  assert.equal(result.data.status, 'active')
  assert.equal(result.data.completedEventId, null)
  assert.equal(result.data.visibility, 'private')
  assert.equal(result.data.revision, 1)
  assert.equal(result.data.deletedAt, null)
  assert.equal(Object.hasOwn(result.data, 'calendarEventId'), false)
  assert.equal(Object.hasOwn(result.data, 'openid'), false)
  assert.equal(Object.hasOwn(result.data, 'syncState'), false)
  assert.equal(isStoredTreatmentReminder(result.data), true)
})

test('accepts all four reminder types with their exact detail shapes', () => {
  const expectedDetailKeys = {
    medication: ['doseUnit', 'doseValue', 'route'],
    examination: ['hospital'],
    treatment: ['hospital', 'sessionLabel'],
    surgery: ['hospital']
  }

  assert.deepEqual(REMINDER_TYPES, Object.keys(fixtures))
  assert.deepEqual(ALARM_OFFSETS, [0, 1800, 7200, 86400])
  assert.equal(SCHEMA_VERSION, 1)

  for (const eventType of REMINDER_TYPES) {
    const result = createTreatmentReminder(fixtures[eventType], {
      now: NOW,
      reminderId: `rmd_20260802_${eventType}123456`
    })
    assert.equal(result.ok, true, eventType)
    assert.deepEqual(Object.keys(result.data.details).sort(), expectedDetailKeys[eventType])
  }
})

test('rejects past time, emotion, unknown fields and invalid alarm or stage', () => {
  assert.equal(validateTreatmentReminderInput({
    ...fixtures.medication,
    scheduledAt: NOW,
    localDate: '2026-08-02',
    localTime: '08:00'
  }, NOW).error.code, 'REMINDER_NOT_FUTURE')
  assert.equal(validateTreatmentReminderInput({
    ...fixtures.medication,
    eventType: 'emotion'
  }, NOW).error.code, 'INVALID_REMINDER_TYPE')
  assert.equal(validateTreatmentReminderInput({
    ...fixtures.medication,
    unexpected: true
  }, NOW).error.code, 'UNKNOWN_FIELD')
  assert.equal(validateTreatmentReminderInput({
    ...fixtures.medication,
    alarmOffsetSeconds: 60
  }, NOW).error.code, 'INVALID_ALARM_OFFSET')
  assert.equal(validateTreatmentReminderInput({
    ...fixtures.medication,
    stageId: 'unknown-stage'
  }, NOW).error.code, 'INVALID_STAGE')
})

test('rejects mismatched local time and detail shapes', () => {
  assert.equal(validateTreatmentReminderInput({
    ...fixtures.medication,
    localTime: '12:31'
  }, NOW).error.code, 'INVALID_LOCAL_TIME')
  assert.equal(validateTreatmentReminderInput({
    ...fixtures.medication,
    details: { ...fixtures.medication.details, hospital: '示例医院' }
  }, NOW).error.code, 'INVALID_REMINDER_DETAILS')
})

test('update preserves identity while cancel and complete change lifecycle state', () => {
  const created = createTreatmentReminder(fixtures.medication, {
    now: NOW,
    reminderId: 'rmd_20260802_a123456789'
  }).data
  const updated = updateTreatmentReminder(created, {
    ...fixtures.medication,
    note: '晚饭后查看提醒'
  }, NOW + 10).data
  const cancelled = cancelTreatmentReminder(updated, NOW + 20).data

  assert.equal(updated.reminderId, created.reminderId)
  assert.equal(updated.createdAt, created.createdAt)
  assert.equal(updated.revision, 2)
  assert.equal(cancelled.status, 'cancelled')
  assert.equal(cancelled.revision, 3)
  assert.equal(updateTreatmentReminder(cancelled, fixtures.medication, NOW + 30).error.code, 'REMINDER_INACTIVE')

  const completed = completeTreatmentReminder(created, 'evt_20260803_completed123', NOW + 20).data
  assert.equal(completed.status, 'completed')
  assert.equal(completed.completedEventId, 'evt_20260803_completed123')
  assert.equal(completed.revision, 2)
})

test('keeps overdue active reminders valid and rejects malformed stored documents', () => {
  const stored = createTreatmentReminder(fixtures.surgery, {
    now: NOW,
    reminderId: 'rmd_20260802_surgery12345'
  }).data

  assert.equal(isStoredTreatmentReminder(stored, SCHEDULED_AT + 1), true)
  assert.equal(isStoredTreatmentReminder({ ...stored, calendarEventId: 'device-only' }), false)
  assert.equal(isStoredTreatmentReminder({ ...stored, revision: 0 }), false)
  assert.equal(isStoredTreatmentReminder({ ...stored, status: 'completed', completedEventId: null }), false)
})

test('creates storage-safe reminder ids', () => {
  assert.match(createReminderId(NOW, 'abc_DEF-123'), /^rmd_[A-Za-z0-9_-]{16,80}$/)
})

test('expands same-type catalog and custom selections into independent reminder inputs', () => {
  const { catalogItemId, labelSnapshot, ...shared } = fixtures.medication
  const result = expandReminderBatchInputs(shared, [
    { catalogItemId, labelSnapshot, source: 'catalog' },
    { catalogItemId: 'med-endocrine-goserelin', labelSnapshot: '戈舍瑞林', source: 'catalog' },
    { catalogItemId: null, labelSnapshot: '  医院确认的支持针  ', source: 'custom' }
  ], NOW)

  assert.equal(result.ok, true)
  assert.deepEqual(result.data.map((item) => [item.catalogItemId, item.labelSnapshot]), [
    ['med-endocrine-letrozole', '来曲唑'],
    ['med-endocrine-goserelin', '戈舍瑞林'],
    [null, '医院确认的支持针']
  ])
  assert.equal(result.data.every((item) => item.scheduledAt === SCHEDULED_AT), true)
  assert.notEqual(result.data[0].details, result.data[1].details)
})

test('batch expansion rejects empty, oversized, duplicate and cross-type selections without partial data', () => {
  const { catalogItemId, labelSnapshot, ...shared } = fixtures.medication
  assert.equal(expandReminderBatchInputs(shared, [], NOW).error.code, 'INVALID_BATCH_ITEMS')
  assert.equal(expandReminderBatchInputs(shared, Array.from({ length: 31 }, (_, index) => ({
    catalogItemId: null,
    labelSnapshot: `自定义 ${index + 1}`,
    source: 'custom'
  })), NOW).error.code, 'BATCH_TOO_LARGE')
  assert.equal(expandReminderBatchInputs(shared, [
    { catalogItemId, labelSnapshot, source: 'catalog' },
    { catalogItemId, labelSnapshot, source: 'catalog' }
  ], NOW).error.code, 'DUPLICATE_BATCH_ITEM')
  assert.equal(expandReminderBatchInputs(shared, [
    { catalogItemId: 'exam-blood-routine', labelSnapshot: '血常规', source: 'catalog' }
  ], NOW).error.code, 'BATCH_TYPE_MISMATCH')
})
