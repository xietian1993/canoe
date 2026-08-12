const isPossibleStoredLocalDateForTimestamp = require('../../../domain/stored-local-date')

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

function failure(code) {
  return { ok: false, error: { code } }
}

function success(data) {
  return { ok: true, data }
}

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

function pad(value) {
  return String(value).padStart(2, '0')
}

function validateLocalDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function localDateFor(timestamp) {
  const date = new Date(timestamp)
  if (Number.isNaN(date.getTime())) return ''
  const localDate = `${String(date.getFullYear()).padStart(4, '0')}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  return validateLocalDate(localDate) ? localDate : ''
}

function readNow(options) {
  try {
    const now = typeof options.now === 'function' ? options.now() : Date.now()
    return isSafeTimestamp(now) ? now : null
  } catch {
    return null
  }
}

function intervalsOverlap(left, right) {
  return left.sleepAt < right.wakeAt && right.sleepAt < left.wakeAt
}

function existingSessionsFor(options) {
  if (Array.isArray(options.existingSessions)) return options.existingSessions
  return Array.isArray(options.sessions) ? options.sessions : []
}

function createSleepSession(input, options = {}) {
  if (!isPlainObject(options)) return failure('INVALID_OPTIONS')
  if (!isPlainObject(input) || !hasExactKeys(input, ['sleepAt', 'wakeAt'])) return failure('INVALID_SLEEP_SESSION')
  if (!isSafeTimestamp(input.sleepAt) || !isSafeTimestamp(input.wakeAt)) return failure('INVALID_TIMESTAMP')
  if (input.wakeAt <= input.sleepAt) return failure('INVALID_SLEEP_INTERVAL')
  if (input.wakeAt - input.sleepAt > MAX_SLEEP_DURATION_MS) return failure('SLEEP_DURATION_TOO_LONG')

  const now = readNow(options)
  if (now === null) return failure('INVALID_TIMESTAMP')
  if (input.wakeAt > now) return failure('SLEEP_WAKE_IN_FUTURE')
  if (typeof options.sessionId !== 'string' || !SLEEP_SESSION_ID_PATTERN.test(options.sessionId)) return failure('INVALID_SESSION_ID')

  const wakeDate = localDateFor(input.wakeAt)
  if (!wakeDate) return failure('INVALID_TIMESTAMP')
  const session = {
    schemaVersion: 1,
    sessionId: options.sessionId,
    sleepAt: input.sleepAt,
    wakeAt: input.wakeAt,
    wakeDate,
    createdAt: now,
    updatedAt: now
  }
  if (existingSessionsFor(options).filter(isStoredSleepSession).some((stored) => intervalsOverlap(session, stored))) {
    return failure('SLEEP_OVERLAPS')
  }
  return success(session)
}

function decimalTenths(value, unit) {
  const source = typeof value === 'string' ? value : Number.isFinite(value) ? String(value) : ''
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(source)) return null
  const [whole, fraction = ''] = source.split('.')
  if (whole.length + fraction.length > 30) return null
  const numerator = BigInt(`${whole}${fraction}`)
  const denominator = 10n ** BigInt(fraction.length)
  const multiplier = unit === 'jin' ? 1n : 2n
  const scaledNumerator = numerator * multiplier * 10n
  const scaledDenominator = denominator * 2n
  return (scaledNumerator * 2n + scaledDenominator) / (scaledDenominator * 2n)
}

function normalizeWeightRecord(input, options = {}) {
  if (!isPlainObject(options)) return failure('INVALID_OPTIONS')
  if (!isPlainObject(input) || !hasExactKeys(input, ['localDate', 'measuredAt', 'value', 'unit'])) return failure('INVALID_WEIGHT_RECORD')
  if (!validateLocalDate(input.localDate)) return failure('INVALID_LOCAL_DATE')
  if (!isSafeTimestamp(input.measuredAt)) return failure('INVALID_TIMESTAMP')
  if (!WEIGHT_UNITS.has(input.unit)) return failure('INVALID_WEIGHT_UNIT')
  if (typeof options.recordId !== 'string' || !WEIGHT_RECORD_ID_PATTERN.test(options.recordId)) return failure('INVALID_RECORD_ID')

  const now = readNow(options)
  if (now === null) return failure('INVALID_TIMESTAMP')
  const today = options.today === undefined ? localDateFor(now) : options.today
  if (!validateLocalDate(today)) return failure('INVALID_LOCAL_DATE')
  if (input.localDate > today) return failure('WEIGHT_DATE_IN_FUTURE')

  const tenths = decimalTenths(input.value, input.unit)
  if (tenths === null) return failure('INVALID_WEIGHT_VALUE')
  if (tenths < 10n || tenths > 5000n) return failure('WEIGHT_OUT_OF_RANGE')

  return success({
    schemaVersion: 1,
    recordId: options.recordId,
    localDate: input.localDate,
    measuredAt: input.measuredAt,
    valueKg: Number(tenths) / 10,
    inputUnit: input.unit,
    createdAt: now,
    updatedAt: now
  })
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

function summarizeSleepByWakeDate(sessions) {
  const grouped = new Map()
  for (const session of (Array.isArray(sessions) ? sessions : []).filter(isStoredSleepSession)) {
    const entry = grouped.get(session.wakeDate) || { localDate: session.wakeDate, totalMinutes: 0, segments: [] }
    entry.totalMinutes += Math.round((session.wakeAt - session.sleepAt) / 60000)
    entry.segments.push({ sessionId: session.sessionId, sleepAt: session.sleepAt, wakeAt: session.wakeAt })
    grouped.set(session.wakeDate, entry)
  }
  return [...grouped.values()].sort((left, right) => left.localDate.localeCompare(right.localDate))
}

function sleepGrowthEventId(wakeDate) {
  return validateLocalDate(wakeDate) ? `evt_wellness_sleep_${wakeDate.replaceAll('-', '')}` : ''
}

function weightGrowthEventId(localDate) {
  return validateLocalDate(localDate) ? `evt_wellness_weight_${localDate.replaceAll('-', '')}` : ''
}

module.exports = {
  createSleepSession,
  normalizeWeightRecord,
  isStoredSleepSession,
  isStoredWeightRecord,
  summarizeSleepByWakeDate,
  sleepGrowthEventId,
  weightGrowthEventId
}
