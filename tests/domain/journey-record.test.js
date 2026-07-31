const test = require('node:test')
const assert = require('node:assert/strict')

const { validateJourneyRecord } = require('../../miniprogram/domain/journey-record')

test('journey records are private by default and retain valid input', () => {
  const result = validateJourneyRecord({
    stageId: 'surgery-recovery',
    moodId: 'tired',
    note: '今天慢一点'
  })

  assert.deepEqual(result, {
    ok: true,
    data: {
      stageId: 'surgery-recovery',
      moodId: 'tired',
      note: '今天慢一点',
      visibility: 'private'
    }
  })
})

test('journey records count Unicode code points rather than UTF-16 code units', () => {
  const accepted = validateJourneyRecord({
    stageId: 'surgery-recovery',
    moodId: 'calm',
    note: '🙂'.repeat(200)
  })
  const rejected = validateJourneyRecord({
    stageId: 'surgery-recovery',
    moodId: 'calm',
    note: '心'.repeat(201)
  })

  assert.equal(accepted.ok, true)
  assert.equal(rejected.ok, false)
  assert.equal(rejected.error.code, 'NOTE_TOO_LONG')
})

test('journey records reject invalid stage, mood and non-string notes', () => {
  assert.equal(validateJourneyRecord({ stageId: 'unknown', moodId: 'calm', note: '' }).error.code, 'INVALID_STAGE')
  assert.equal(validateJourneyRecord({ stageId: 'surgery-recovery', moodId: 'joyful', note: '' }).error.code, 'INVALID_MOOD')
  assert.equal(validateJourneyRecord({ stageId: 'surgery-recovery', moodId: 'calm', note: null }).error.code, 'INVALID_NOTE')
})
