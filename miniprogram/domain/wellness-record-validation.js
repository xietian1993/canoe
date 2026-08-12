const isPossibleStoredLocalDateForTimestamp = require('./stored-local-date')

const SLEEP_SESSION_FIELDS = Object.freeze([
  'schemaVersion', 'sessionId', 'sleepAt', 'wakeAt', 'wakeDate', 'createdAt', 'updatedAt'
])
const WEIGHT_RECORD_FIELDS = Object.freeze([
  'schemaVersion', 'recordId', 'localDate', 'measuredAt', 'valueKg', 'inputUnit', 'createdAt', 'updatedAt'
])
const SLEEP_SESSION_ID_PATTERN = /^slp_[A-Za-z0-9_-]{8,80}$/
const WEIGHT_RECORD_ID_PATTERN = /^wgt_[A-Za-z0-9_-]{4,80}$/
const WEIGHT_UNITS = new Set(['kg', 'jin'])
const MAX_SLEEP_DURATION_MS = 24 * 60 * 60 * 1000

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function hasExactKeys(value, fields) {
  if (!isPlainObject(value)) return false
  const keys = Object.keys(value).sort()
  const expected = [...fields].sort()
  return keys.length === expected.length && keys.every((key, index) => key === expected[index])
}

function isSafeTimestamp(value) {
  return Number.isSafeInteger(value) && value >= 0 && !Number.isNaN(new Date(value).getTime())
}

function validateLocalDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function isStoredSleepSession(value) {
  return hasExactKeys(value, SLEEP_SESSION_FIELDS)
    && value.schemaVersion === 1
    && typeof value.sessionId === 'string'
    && SLEEP_SESSION_ID_PATTERN.test(value.sessionId)
    && isSafeTimestamp(value.sleepAt)
    && isSafeTimestamp(value.wakeAt)
    && value.wakeAt > value.sleepAt
    && value.wakeAt - value.sleepAt <= MAX_SLEEP_DURATION_MS
    && value.wakeAt <= value.updatedAt
    && validateLocalDate(value.wakeDate)
    && isPossibleStoredLocalDateForTimestamp(value.wakeDate, value.wakeAt)
    && isSafeTimestamp(value.createdAt)
    && isSafeTimestamp(value.updatedAt)
    && value.updatedAt >= value.createdAt
}

function isStoredWeightRecord(value) {
  return hasExactKeys(value, WEIGHT_RECORD_FIELDS)
    && value.schemaVersion === 1
    && typeof value.recordId === 'string'
    && WEIGHT_RECORD_ID_PATTERN.test(value.recordId)
    && validateLocalDate(value.localDate)
    && isSafeTimestamp(value.measuredAt)
    && typeof value.valueKg === 'number'
    && Number.isFinite(value.valueKg)
    && Number.isInteger(value.valueKg * 10)
    && value.valueKg >= 1
    && value.valueKg <= 500
    && WEIGHT_UNITS.has(value.inputUnit)
    && isSafeTimestamp(value.createdAt)
    && isSafeTimestamp(value.updatedAt)
    && value.measuredAt <= value.updatedAt
    && value.updatedAt >= value.createdAt
    && isPossibleStoredLocalDateForTimestamp(value.localDate, value.measuredAt)
}

module.exports = {
  isStoredSleepSession,
  isStoredWeightRecord
}
