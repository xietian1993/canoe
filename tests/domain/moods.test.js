const test = require('node:test')
const assert = require('node:assert/strict')

const {
  MAX_CUSTOM_MOOD_LENGTH,
  createCustomMood,
  isValidCustomMood,
  normalizeCustomMoodLabel
} = require('../../miniprogram/domain/moods')

test('custom mood labels trim whitespace, preserve Unicode and receive deterministic local ids', () => {
  const normalized = normalizeCustomMoodLabel('  有点想家\n但也有希望  ')
  const first = createCustomMood(normalized.data)
  const repeated = createCustomMood('有点想家 但也有希望')

  assert.deepEqual(normalized, { ok: true, data: '有点想家 但也有希望' })
  assert.deepEqual(first, repeated)
  assert.equal(first.custom, true)
  assert.match(first.id, /^custom_[a-z0-9_]+$/)
  assert.equal(isValidCustomMood(first), true)
})

test('custom mood labels reject blank, overlong and malformed stored values', () => {
  assert.equal(MAX_CUSTOM_MOOD_LENGTH, 12)
  assert.equal(normalizeCustomMoodLabel('  \n ').error.code, 'EMPTY_CUSTOM_MOOD')
  assert.equal(normalizeCustomMoodLabel('心'.repeat(13)).error.code, 'CUSTOM_MOOD_TOO_LONG')
  assert.equal(isValidCustomMood({ id: 'custom_wrong', label: '安心', custom: true }), false)
  assert.equal(isValidCustomMood({ id: 'calm', label: '安心', custom: true }), false)
})
