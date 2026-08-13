const test = require('node:test')
const assert = require('node:assert/strict')

const {
  createSleepSession,
  normalizeWeightRecord,
  isStoredSleepSession,
  isStoredWeightRecord,
  summarizeSleepByWakeDate,
  sleepGrowthEventId,
  weightGrowthEventId
} = require('../../miniprogram/subpackages/wellness/domain/wellness-record')

const NIGHT_SLEEP_AT = new Date('2026-08-11T23:30:00').getTime()
const NIGHT_WAKE_AT = new Date('2026-08-12T06:30:00').getTime()
const NOON = new Date('2026-08-12T12:00:00').getTime()

test('cross-midnight sleep belongs to its local wake date and aggregates segments', () => {
  const first = createSleepSession(
    { sleepAt: NIGHT_SLEEP_AT, wakeAt: NIGHT_WAKE_AT },
    { sessionId: 'slp_20260812_night0001', now: () => NOON }
  )
  const nap = createSleepSession(
    { sleepAt: new Date('2026-08-12T13:00:00').getTime(), wakeAt: new Date('2026-08-12T13:30:00').getTime() },
    { sessionId: 'slp_20260812_nap00001', now: () => new Date('2026-08-12T14:00:00').getTime() }
  )

  assert.equal(first.ok, true)
  assert.equal(first.data.wakeDate, '2026-08-12')
  assert.equal(nap.ok, true)
  assert.deepEqual(summarizeSleepByWakeDate([first.data, nap.data]), [{
    localDate: '2026-08-12',
    totalMinutes: 450,
    segments: [
      { sessionId: 'slp_20260812_night0001', sleepAt: NIGHT_SLEEP_AT, wakeAt: NIGHT_WAKE_AT },
      { sessionId: 'slp_20260812_nap00001', sleepAt: new Date('2026-08-12T13:00:00').getTime(), wakeAt: new Date('2026-08-12T13:30:00').getTime() }
    ]
  }])
})

test('sleep rejects overlapping intervals but permits adjacent half-open intervals', () => {
  const adjacent = createSleepSession(
    { sleepAt: NIGHT_WAKE_AT, wakeAt: new Date('2026-08-12T07:00:00').getTime() },
    { sessionId: 'slp_20260812_adjacent1', now: () => NOON, existingSessions: [{
      schemaVersion: 1, sessionId: 'slp_20260812_existing01', sleepAt: NIGHT_SLEEP_AT, wakeAt: NIGHT_WAKE_AT,
      wakeDate: '2026-08-12', createdAt: NOON, updatedAt: NOON
    }] }
  )
  const overlap = createSleepSession(
    { sleepAt: new Date('2026-08-12T06:00:00').getTime(), wakeAt: new Date('2026-08-12T07:00:00').getTime() },
    { sessionId: 'slp_20260812_overlap001', now: () => NOON, existingSessions: [{
      schemaVersion: 1, sessionId: 'slp_20260812_existing01', sleepAt: NIGHT_SLEEP_AT, wakeAt: NIGHT_WAKE_AT,
      wakeDate: '2026-08-12', createdAt: NOON, updatedAt: NOON
    }] }
  )

  assert.equal(adjacent.ok, true)
  assert.deepEqual(overlap, { ok: false, error: { code: 'SLEEP_OVERLAPS' } })
})

test('sleep rejects equal or reversed times, durations over one day, future wakes, and unsafe timestamps', () => {
  const options = { sessionId: 'slp_20260812_invalid001', now: () => NOON }

  assert.equal(createSleepSession({ sleepAt: NIGHT_WAKE_AT, wakeAt: NIGHT_WAKE_AT }, options).error.code, 'INVALID_SLEEP_INTERVAL')
  assert.equal(createSleepSession({ sleepAt: NIGHT_WAKE_AT, wakeAt: NIGHT_SLEEP_AT }, options).error.code, 'INVALID_SLEEP_INTERVAL')
  assert.equal(createSleepSession({ sleepAt: NIGHT_SLEEP_AT, wakeAt: NIGHT_SLEEP_AT + 86400001 }, options).error.code, 'SLEEP_DURATION_TOO_LONG')
  assert.equal(createSleepSession({ sleepAt: NIGHT_SLEEP_AT, wakeAt: NOON + 1 }, options).error.code, 'SLEEP_WAKE_IN_FUTURE')
  assert.equal(createSleepSession({ sleepAt: Number.MAX_SAFE_INTEGER + 1, wakeAt: NOON }, options).error.code, 'INVALID_TIMESTAMP')
})

test('sleep rejects safe integers that cannot represent a local calendar date', () => {
  const wakeAt = 8640000000000001
  const result = createSleepSession(
    { sleepAt: wakeAt - 1, wakeAt },
    { sessionId: 'slp_invalidcalendar01', now: () => wakeAt }
  )

  assert.equal(result.error.code, 'INVALID_TIMESTAMP')
})

test('weight normalizes jin to one-decimal kg and derives one stable date identity', () => {
  const result = normalizeWeightRecord(
    { localDate: '2026-08-12', measuredAt: 1786492800000, value: '120.0', unit: 'jin' },
    { recordId: 'wgt_20260812', now: () => 1786492801000, today: '2026-08-12' }
  )

  assert.equal(result.ok, true)
  assert.equal(result.data.valueKg, 60)
  assert.equal(result.data.inputUnit, 'jin')
  assert.equal(weightGrowthEventId('2026-08-12'), 'evt_wellness_weight_20260812')
})

test('weight normalization remains available when the device runtime has no BigInt global', () => {
  const originalBigInt = global.BigInt
  try {
    global.BigInt = undefined
    const kg = normalizeWeightRecord(
      { localDate: '2026-08-13', measuredAt: 1786579200000, value: '30', unit: 'kg' },
      { recordId: 'wgt_20260813', now: () => 1786579201000, today: '2026-08-13' }
    )
    const jin = normalizeWeightRecord(
      { localDate: '2026-08-13', measuredAt: 1786579200000, value: '61.1', unit: 'jin' },
      { recordId: 'wgt_20260813', now: () => 1786579201000, today: '2026-08-13' }
    )

    assert.equal(kg.ok, true)
    assert.equal(kg.data.valueKg, 30)
    assert.equal(jin.ok, true)
    assert.equal(jin.data.valueKg, 30.6)
  } finally {
    global.BigInt = originalBigInt
  }
})

test('weight uses decimal parsing and rejects invalid dates, unsafe timestamps, and values outside 1–500 kg', () => {
  const options = { recordId: 'wgt_20260812', now: () => 1786492801000, today: '2026-08-12' }

  assert.equal(normalizeWeightRecord({ localDate: '2026-02-30', measuredAt: 1786492800000, value: '60', unit: 'kg' }, options).error.code, 'INVALID_LOCAL_DATE')
  assert.equal(normalizeWeightRecord({ localDate: '2026-08-12', measuredAt: Number.MAX_SAFE_INTEGER + 1, value: '60', unit: 'kg' }, options).error.code, 'INVALID_TIMESTAMP')
  assert.equal(normalizeWeightRecord({ localDate: '2026-08-12', measuredAt: 1786492800000, value: '0.9', unit: 'kg' }, options).error.code, 'WEIGHT_OUT_OF_RANGE')
  assert.equal(normalizeWeightRecord({ localDate: '2026-08-12', measuredAt: 1786492800000, value: '1000.1', unit: 'kg' }, options).error.code, 'WEIGHT_OUT_OF_RANGE')
  assert.equal(normalizeWeightRecord({ localDate: '2026-08-12', measuredAt: 1786492800000, value: '2.05', unit: 'kg' }, options).data.valueKg, 2.1)
})

test('stored validators reject malformed wellness records and invalid date growth IDs', () => {
  assert.equal(isStoredSleepSession({ schemaVersion: 1, sessionId: 'slp_20260812_night0001', sleepAt: NIGHT_SLEEP_AT, wakeAt: NIGHT_WAKE_AT, wakeDate: '2026-02-30', createdAt: NOON, updatedAt: NOON }), false)
  assert.equal(isStoredSleepSession({ schemaVersion: 1, sessionId: 'slp_20260812_night0001', sleepAt: NIGHT_SLEEP_AT, wakeAt: NIGHT_WAKE_AT, wakeDate: '2026-08-12', createdAt: NOON, updatedAt: NOON, extra: true }), false)
  assert.equal(isStoredWeightRecord({ schemaVersion: 1, recordId: 'wgt_20260812', localDate: '2026-08-12', measuredAt: 1786492800000, valueKg: 60, inputUnit: 'jin', createdAt: 1786492801000, updatedAt: 1786492801000, extra: true }), false)
  assert.equal(isStoredWeightRecord({ schemaVersion: 1, recordId: 'wgt_20260812', localDate: '2026-08-12', measuredAt: 1786492800000, valueKg: 0.9, inputUnit: 'kg', createdAt: 1786492801000, updatedAt: 1786492801000 }), false)
  assert.equal(sleepGrowthEventId('2026-02-30'), '')
  assert.equal(weightGrowthEventId('12-08-2026'), '')
})

test('stored validators reject impossible timestamp relationships and unrepresentable timestamps', () => {
  assert.equal(isStoredSleepSession({
    schemaVersion: 1, sessionId: 'slp_20260812_night0001', sleepAt: NIGHT_SLEEP_AT, wakeAt: NOON + 1,
    wakeDate: '2026-08-12', createdAt: NOON, updatedAt: NOON
  }), false)
  assert.equal(isStoredSleepSession({
    schemaVersion: 1, sessionId: 'slp_invalidcalendar01', sleepAt: 8640000000000000, wakeAt: 8640000000000001,
    wakeDate: '2026-08-12', createdAt: NOON, updatedAt: 8640000000000001
  }), false)
  assert.equal(isStoredWeightRecord({
    schemaVersion: 1, recordId: 'wgt_20260812', localDate: '2026-08-12', measuredAt: 8640000000000001,
    valueKg: 60, inputUnit: 'kg', createdAt: NOON, updatedAt: 8640000000000001
  }), false)
  assert.equal(isStoredSleepSession({
    schemaVersion: 1, sessionId: 'slp_impossibledate1', sleepAt: NIGHT_SLEEP_AT, wakeAt: NIGHT_WAKE_AT,
    wakeDate: '2099-12-31', createdAt: NOON, updatedAt: NOON
  }), false)
  assert.equal(isStoredWeightRecord({
    schemaVersion: 1, recordId: 'wgt_20991231', localDate: '2099-12-31', measuredAt: NIGHT_WAKE_AT,
    valueKg: 60, inputUnit: 'kg', createdAt: NOON, updatedAt: NOON
  }), false)
  assert.equal(isStoredWeightRecord({
    schemaVersion: 1, recordId: 'wgt_20260812', localDate: '2026-08-12', measuredAt: NOON + 1,
    valueKg: 60, inputUnit: 'kg', createdAt: NOON, updatedAt: NOON
  }), false)
})

test('result APIs reject invalid options and thrown clocks without throwing', () => {
  assert.deepEqual(createSleepSession({ sleepAt: NIGHT_SLEEP_AT, wakeAt: NIGHT_WAKE_AT }, null), {
    ok: false, error: { code: 'INVALID_OPTIONS' }
  })
  assert.deepEqual(normalizeWeightRecord({ localDate: '2026-08-12', measuredAt: 1786492800000, value: '60', unit: 'kg' }, null), {
    ok: false, error: { code: 'INVALID_OPTIONS' }
  })
  assert.deepEqual(createSleepSession(
    { sleepAt: NIGHT_SLEEP_AT, wakeAt: NIGHT_WAKE_AT },
    { sessionId: 'slp_20260812_night0001', now: () => { throw new Error('clock failed') } }
  ), { ok: false, error: { code: 'INVALID_TIMESTAMP' } })
  assert.deepEqual(normalizeWeightRecord(
    { localDate: '2026-08-12', measuredAt: 1786492800000, value: '60', unit: 'kg' },
    { recordId: 'wgt_20260812', now: () => { throw new Error('clock failed') } }
  ), { ok: false, error: { code: 'INVALID_TIMESTAMP' } })
})
