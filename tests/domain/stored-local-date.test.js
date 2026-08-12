const test = require('node:test')
const assert = require('node:assert/strict')

const isPossibleStoredLocalDateForTimestamp = require('../../miniprogram/domain/stored-local-date')

const MINUTE_MS = 60 * 1000
const DAY_MS = 24 * 60 * MINUTE_MS

test('stored local dates accept the complete real-world UTC-12 through UTC+14 boundary', () => {
  const dateStart = Date.UTC(2026, 7, 12)

  assert.equal(isPossibleStoredLocalDateForTimestamp('2026-08-12', dateStart - 14 * 60 * MINUTE_MS), true)
  assert.equal(isPossibleStoredLocalDateForTimestamp('2026-08-12', dateStart - 14 * 60 * MINUTE_MS - 1), false)
  assert.equal(isPossibleStoredLocalDateForTimestamp('2026-08-12', dateStart + DAY_MS + 12 * 60 * MINUTE_MS - 1), true)
  assert.equal(isPossibleStoredLocalDateForTimestamp('2026-08-12', dateStart + DAY_MS + 12 * 60 * MINUTE_MS), false)
})

test('stored local date plausibility is timezone-independent and rejects impossible relationships', () => {
  const timestamp = Date.UTC(2026, 7, 12, 0, 30)

  assert.equal(isPossibleStoredLocalDateForTimestamp('2026-08-12', timestamp), true)
  assert.equal(isPossibleStoredLocalDateForTimestamp('2026-08-11', timestamp), true)
  assert.equal(isPossibleStoredLocalDateForTimestamp('2099-12-31', timestamp), false)
  assert.equal(isPossibleStoredLocalDateForTimestamp('1900-01-01', timestamp), false)
})
