const test = require('node:test')
const assert = require('node:assert/strict')

const {
  EVENT_TYPES,
  SCHEMA_VERSION,
  createEventId,
  createHealthEvent,
  isStoredHealthEvent,
  softDeleteHealthEvent,
  updateHealthEvent,
  validateHealthEventInput
} = require('../../miniprogram/domain/health-event')
const { createCustomMood } = require('../../miniprogram/domain/moods')

const NOW = new Date(2026, 7, 2, 12, 0).getTime()
const OCCURRED_AT = new Date(2026, 7, 2, 8, 30).getTime()
const TIMEZONE_OFFSET = new Date(OCCURRED_AT).getTimezoneOffset()

const common = Object.freeze({
  occurredAt: OCCURRED_AT,
  localDate: '2026-08-02',
  localTime: '08:30',
  timezoneOffset: TIMEZONE_OFFSET,
  stageId: 'radio-chemo-adjuvant',
  note: '',
  inputMethod: 'manual',
  attachments: []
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
    details: { hospital: '示例医院', resultSummary: '已完成' }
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
  },
  emotion: {
    ...common,
    eventType: 'emotion',
    catalogItemId: null,
    labelSnapshot: '平静',
    details: { moodId: 'calm', intensity: 'mild' }
  }
})

test('creates a private schema-v2 medication event without sync fields', () => {
  const result = createHealthEvent(fixtures.medication, {
    now: NOW,
    eventId: 'evt_20260802_abc123xyz'
  })

  assert.equal(result.ok, true)
  assert.equal(result.data.schemaVersion, 2)
  assert.equal(result.data.visibility, 'private')
  assert.equal(result.data.revision, 1)
  assert.equal(result.data.deletedAt, null)
  assert.equal(result.data.legacySourceId, null)
  assert.equal(Object.hasOwn(result.data, 'syncState'), false)
  assert.equal(isStoredHealthEvent(result.data), true)
})

test('accepts all five event types with their exact detail shapes', () => {
  const expectedDetailKeys = {
    medication: ['doseUnit', 'doseValue', 'route'],
    examination: ['hospital', 'resultSummary'],
    treatment: ['hospital', 'sessionLabel'],
    surgery: ['hospital'],
    emotion: ['intensity', 'moodId']
  }

  assert.deepEqual(EVENT_TYPES, Object.keys(fixtures))
  assert.equal(SCHEMA_VERSION, 2)

  for (const eventType of EVENT_TYPES) {
    const result = createHealthEvent(fixtures[eventType], {
      now: NOW,
      eventId: `evt_20260802_${eventType}123456`
    })
    assert.equal(result.ok, true, eventType)
    assert.deepEqual(Object.keys(result.data.details).sort(), expectedDetailKeys[eventType])
  }
})

test('accepts a validated custom emotion label snapshot', () => {
  const customMood = createCustomMood('有一点期待')
  const result = validateHealthEventInput({
    ...fixtures.emotion,
    labelSnapshot: customMood.label,
    details: { moodId: customMood.id, intensity: 'noticeable' }
  }, NOW)

  assert.equal(result.ok, true)
})

test('rejects future, attachment, OCR, and mismatched detail input', () => {
  assert.equal(validateHealthEventInput({
    ...fixtures.medication,
    occurredAt: NOW + 1
  }, NOW).error.code, 'FUTURE_EVENT')
  assert.equal(validateHealthEventInput({
    ...fixtures.medication,
    attachments: ['report.jpg']
  }, NOW).error.code, 'ATTACHMENTS_UNSUPPORTED')
  assert.equal(validateHealthEventInput({
    ...fixtures.medication,
    inputMethod: 'ocr'
  }, NOW).error.code, 'INPUT_METHOD_UNSUPPORTED')
  assert.equal(validateHealthEventInput({
    ...fixtures.medication,
    eventType: 'emotion'
  }, NOW).error.code, 'INVALID_EVENT_DETAILS')
})

test('rejects unknown fields, invalid stage, timestamp mismatch and excessive text', () => {
  assert.equal(validateHealthEventInput({
    ...fixtures.medication,
    unexpected: true
  }, NOW).error.code, 'UNKNOWN_FIELD')
  assert.equal(validateHealthEventInput({
    ...fixtures.medication,
    details: { ...fixtures.medication.details, unexpected: '' }
  }, NOW).error.code, 'INVALID_EVENT_DETAILS')
  assert.equal(validateHealthEventInput({
    ...fixtures.medication,
    stageId: 'unknown-stage'
  }, NOW).error.code, 'INVALID_STAGE')
  assert.equal(validateHealthEventInput({
    ...fixtures.medication,
    localTime: '08:31'
  }, NOW).error.code, 'INVALID_LOCAL_TIME')
  assert.equal(validateHealthEventInput({
    ...fixtures.medication,
    note: '记'.repeat(501)
  }, NOW).error.code, 'TEXT_TOO_LONG')
})

test('update preserves identity and soft delete increments revision', () => {
  const created = createHealthEvent(fixtures.medication, {
    now: NOW,
    eventId: 'evt_20260802_abc123xyz'
  }).data
  const updated = updateHealthEvent(created, {
    ...fixtures.medication,
    note: '晚饭后服用'
  }, NOW + 10).data
  const deleted = softDeleteHealthEvent(updated, NOW + 20).data

  assert.equal(updated.eventId, created.eventId)
  assert.equal(updated.createdAt, created.createdAt)
  assert.equal(updated.revision, 2)
  assert.equal(deleted.revision, 3)
  assert.equal(deleted.deletedAt, NOW + 20)
  assert.equal(isStoredHealthEvent(deleted), true)
  assert.equal(updateHealthEvent(deleted, fixtures.medication, NOW + 30).error.code, 'EVENT_DELETED')
})

test('creates storage-safe event ids and rejects malformed stored documents', () => {
  assert.match(createEventId(NOW, 'abc_DEF-123'), /^evt_[A-Za-z0-9_-]{16,80}$/)

  const stored = createHealthEvent(fixtures.surgery, {
    now: NOW,
    eventId: 'evt_20260802_surgery12345'
  }).data
  assert.equal(isStoredHealthEvent({ ...stored, revision: 0 }), false)
  assert.equal(isStoredHealthEvent({ ...stored, syncState: 'local-only' }), false)
  assert.equal(isStoredHealthEvent({ ...stored, labelSnapshot: '' }), false)
})
