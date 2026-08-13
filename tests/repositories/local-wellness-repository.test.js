const test = require('node:test')
const assert = require('node:assert/strict')

const {
  WELLNESS_STORAGE_KEYS,
  createLocalWellnessRepository
} = require('../../miniprogram/subpackages/wellness/repositories/local-wellness-repository')

const NOW = new Date(2026, 7, 12, 12, 0).getTime()
const SLEEP_INPUT = {
  sleepAt: new Date(2026, 7, 11, 23, 30).getTime(),
  wakeAt: new Date(2026, 7, 12, 6, 30).getTime()
}

function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
}

function createMemoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial).map(([key, value]) => [key, clone(value)]))
  return {
    get: (key) => clone(values.get(key)),
    set: (key, value) => values.set(key, clone(value)),
    remove: (key) => values.delete(key),
    peek: (key) => clone(values.get(key))
  }
}

function createRepository(storage = createMemoryStorage(), now = () => NOW) {
  return createLocalWellnessRepository({ storage, now })
}

function validPreferences(overrides = {}) {
  return {
    preferredWeightUnit: 'jin',
    sleepReminder: {
      enabled: true,
      time: '22:30',
      phoneCalendarFingerprint: 'fp_sleep12',
      phoneCalendarState: 'added'
    },
    weightReminder: {
      enabled: false,
      time: '09:15',
      phoneCalendarFingerprint: null,
      phoneCalendarState: 'not-added'
    },
    ...overrides
  }
}

test('uses the three exact versioned wellness storage keys', () => {
  assert.deepEqual(WELLNESS_STORAGE_KEYS, {
    sleepSessions: 'canoe:v1:wellness-sleep-sessions',
    weightRecords: 'canoe:v1:wellness-weight-records',
    preferences: 'canoe:v1:wellness-preferences'
  })
})

test('creates, reads, updates and deletes a sleep session through verified envelopes', async () => {
  const storage = createMemoryStorage()
  let now = NOW
  const repo = createRepository(storage, () => now)

  const created = await repo.createSleepSession(SLEEP_INPUT, { sessionId: 'slp_abcdefgh' })
  assert.equal(created.ok, true)
  assert.equal(created.data.sessionId, 'slp_abcdefgh')
  assert.deepEqual(storage.peek(WELLNESS_STORAGE_KEYS.sleepSessions), {
    schemaVersion: 1,
    entries: [created.data],
    updatedAt: NOW
  })
  assert.deepEqual(await repo.getSleepSession('slp_abcdefgh'), created)
  assert.deepEqual((await repo.listSleepSessions()).data, [created.data])

  now += 1000
  const changed = { sleepAt: SLEEP_INPUT.sleepAt + 30 * 60 * 1000, wakeAt: SLEEP_INPUT.wakeAt }
  const updated = await repo.updateSleepSession('slp_abcdefgh', changed)
  assert.equal(updated.ok, true)
  assert.equal(updated.data.createdAt, created.data.createdAt)
  assert.equal(updated.data.updatedAt, now)
  assert.equal(updated.data.sleepAt, changed.sleepAt)

  assert.deepEqual(await repo.deleteSleepSession('slp_abcdefgh'), { ok: true, data: null })
  assert.deepEqual((await repo.listSleepSessions()).data, [])
  assert.equal((await repo.getSleepSession('slp_abcdefgh')).error.code, 'NOT_FOUND')
})

test('same sleep session retry is idempotent while changed content conflicts', async () => {
  const repo = createRepository()
  const first = await repo.createSleepSession(SLEEP_INPUT, { sessionId: 'slp_retry123' })
  const retry = await repo.createSleepSession(SLEEP_INPUT, { sessionId: 'slp_retry123' })
  const conflict = await repo.createSleepSession(
    { ...SLEEP_INPUT, sleepAt: SLEEP_INPUT.sleepAt + 60 * 1000 },
    { sessionId: 'slp_retry123' }
  )

  assert.deepEqual(retry, first)
  assert.equal(conflict.ok, false)
  assert.equal(conflict.error.code, 'OPERATION_CONFLICT')
  assert.equal((await repo.listSleepSessions()).data.length, 1)
})

test('rejects an overlapping sleep create and leaves the original unchanged', async () => {
  const repo = createRepository()
  const first = await repo.createSleepSession(SLEEP_INPUT, { sessionId: 'slp_first123' })
  const overlap = await repo.createSleepSession({
    sleepAt: SLEEP_INPUT.wakeAt - 30 * 60 * 1000,
    wakeAt: SLEEP_INPUT.wakeAt + 30 * 60 * 1000
  }, { sessionId: 'slp_second12' })

  assert.equal(first.ok, true)
  assert.equal(overlap.ok, false)
  assert.equal(overlap.error.code, 'SLEEP_OVERLAPS')
  assert.deepEqual((await repo.listSleepSessions()).data, [first.data])
})

test('same-date weight upsert preserves stable identity and createdAt', async () => {
  const storage = createMemoryStorage()
  let now = NOW
  const repo = createRepository(storage, () => now)
  const firstInput = {
    localDate: '2026-08-12', measuredAt: NOW - 60_000, value: '120.0', unit: 'jin'
  }

  const first = await repo.upsertWeightRecord(firstInput)
  now += 1000
  const updated = await repo.upsertWeightRecord({ ...firstInput, value: '61.2', unit: 'kg' })

  assert.equal(first.ok, true)
  assert.equal(first.data.recordId, 'wgt_20260812')
  assert.equal(first.data.valueKg, 60)
  assert.equal(updated.ok, true)
  assert.equal(updated.data.recordId, first.data.recordId)
  assert.equal(updated.data.createdAt, first.data.createdAt)
  assert.equal(updated.data.updatedAt, now)
  assert.equal(updated.data.valueKg, 61.2)
  assert.deepEqual((await repo.listWeightRecords()).data, [updated.data])
  assert.deepEqual(await repo.getWeightRecord('2026-08-12'), updated)
  assert.deepEqual(storage.peek(WELLNESS_STORAGE_KEYS.weightRecords), {
    schemaVersion: 1, entries: [updated.data], updatedAt: now
  })
})

test('weight upsert saves on a device runtime without BigInt support', async () => {
  const deviceNow = new Date(2026, 7, 13, 12, 0).getTime()
  const repo = createRepository(createMemoryStorage(), () => deviceNow)
  const originalBigInt = global.BigInt
  try {
    global.BigInt = undefined
    const saved = await repo.upsertWeightRecord({
      localDate: '2026-08-13',
      measuredAt: new Date(2026, 7, 13, 8, 0).getTime(),
      value: '30',
      unit: 'kg'
    })

    assert.equal(saved.ok, true)
    assert.equal(saved.data.recordId, 'wgt_20260813')
    assert.equal(saved.data.valueKg, 30)
    assert.deepEqual((await repo.getWeightRecord('2026-08-13')).data, saved.data)
  } finally {
    global.BigInt = originalBigInt
  }
})

test('preferences have strict defaults and verified versioned persistence', async () => {
  const storage = createMemoryStorage()
  const repo = createRepository(storage)
  assert.deepEqual(await repo.getPreferences(), {
    ok: true,
    data: {
      schemaVersion: 1,
      preferredWeightUnit: 'kg',
      sleepReminder: {
        enabled: false, time: '22:00', phoneCalendarFingerprint: null, phoneCalendarState: 'not-added'
      },
      weightReminder: {
        enabled: false, time: '09:00', phoneCalendarFingerprint: null, phoneCalendarState: 'not-added'
      },
      updatedAt: 0
    }
  })

  const saved = await repo.savePreferences(validPreferences())
  assert.equal(saved.ok, true)
  assert.deepEqual(saved.data, { schemaVersion: 1, ...validPreferences(), updatedAt: NOW })
  assert.deepEqual(storage.peek(WELLNESS_STORAGE_KEYS.preferences), saved.data)
  assert.deepEqual(await repo.getPreferences(), saved)
})

test('preferred weight unit updates through a fresh merge without replacing reminder metadata', async () => {
  const storage = createMemoryStorage()
  const repo = createRepository(storage)
  const initial = validPreferences({ preferredWeightUnit: 'kg' })
  await repo.savePreferences(initial)

  assert.equal(typeof repo.updatePreferredWeightUnit, 'function')
  const updated = await repo.updatePreferredWeightUnit('jin')
  assert.equal(updated.ok, true)
  assert.equal(updated.data.preferredWeightUnit, 'jin')
  assert.deepEqual(updated.data.sleepReminder, initial.sleepReminder)
  assert.deepEqual(updated.data.weightReminder, initial.weightReminder)
  assert.deepEqual(storage.peek(WELLNESS_STORAGE_KEYS.preferences), updated.data)

  const invalid = await repo.updatePreferredWeightUnit('lb')
  assert.equal(invalid.error.code, 'INVALID_PREFERENCES')
  assert.deepEqual(storage.peek(WELLNESS_STORAGE_KEYS.preferences), updated.data)
})

test('preferences reject invalid reminder state relationships without writing', async () => {
  const storage = createMemoryStorage()
  const repo = createRepository(storage)
  const cases = [
    validPreferences({ preferredWeightUnit: 'lb' }),
    validPreferences({ sleepReminder: { ...validPreferences().sleepReminder, time: '24:00' } }),
    validPreferences({ sleepReminder: { ...validPreferences().sleepReminder, phoneCalendarFingerprint: null } }),
    validPreferences({ weightReminder: { ...validPreferences().weightReminder, phoneCalendarFingerprint: 'fp_stale12' } }),
    validPreferences({ sleepReminder: { ...validPreferences().sleepReminder, phoneCalendarFingerprint: 'bad' } }),
    { ...validPreferences(), updatedAt: NOW }
  ]
  for (const input of cases) {
    const result = await repo.savePreferences(input)
    assert.equal(result.ok, false)
    if (!result.ok) assert.equal(result.error.code, 'INVALID_PREFERENCES')
  }
  assert.equal(storage.peek(WELLNESS_STORAGE_KEYS.preferences), undefined)
})

test('saving preferences refuses to overwrite an existing malformed cache', async () => {
  const malformed = { schemaVersion: 1, preferredWeightUnit: 'kg' }
  const storage = createMemoryStorage({ [WELLNESS_STORAGE_KEYS.preferences]: malformed })

  const result = await createRepository(storage).savePreferences(validPreferences())

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'STORAGE_READ_FAILED')
  assert.deepEqual(storage.peek(WELLNESS_STORAGE_KEYS.preferences), malformed)
})

test('malformed caches fail reads and are never replaced by empty values', async () => {
  for (const [method, key, malformed] of [
    ['listSleepSessions', WELLNESS_STORAGE_KEYS.sleepSessions, { schemaVersion: 1, entries: [{}], updatedAt: NOW }],
    ['listWeightRecords', WELLNESS_STORAGE_KEYS.weightRecords, { schemaVersion: 2, entries: [], updatedAt: NOW }],
    ['getPreferences', WELLNESS_STORAGE_KEYS.preferences, { schemaVersion: 1, preferredWeightUnit: 'kg' }]
  ]) {
    const storage = createMemoryStorage({ [key]: malformed })
    const result = await createRepository(storage)[method]()
    assert.equal(result.ok, false, method)
    assert.equal(result.error.code, 'STORAGE_READ_FAILED', method)
    assert.deepEqual(storage.peek(key), malformed, method)
  }
})

test('strict envelopes reject overlapping sleep entries and unstable weight identities', async () => {
  const first = {
    schemaVersion: 1,
    sessionId: 'slp_overlap1',
    sleepAt: new Date(2026, 7, 11, 23, 0).getTime(),
    wakeAt: new Date(2026, 7, 12, 6, 0).getTime(),
    wakeDate: '2026-08-12',
    createdAt: NOW,
    updatedAt: NOW
  }
  const second = {
    ...first,
    sessionId: 'slp_overlap2',
    sleepAt: new Date(2026, 7, 12, 5, 30).getTime(),
    wakeAt: new Date(2026, 7, 12, 6, 30).getTime()
  }
  const overlapping = createMemoryStorage({
    [WELLNESS_STORAGE_KEYS.sleepSessions]: { schemaVersion: 1, entries: [first, second], updatedAt: NOW }
  })
  const unstableWeight = createMemoryStorage({
    [WELLNESS_STORAGE_KEYS.weightRecords]: {
      schemaVersion: 1,
      entries: [{
        schemaVersion: 1,
        recordId: 'wgt_wrongid1',
        localDate: '2026-08-12',
        measuredAt: NOW - 1000,
        valueKg: 60,
        inputUnit: 'kg',
        createdAt: NOW,
        updatedAt: NOW
      }],
      updatedAt: NOW
    }
  })

  const sleepResult = await createRepository(overlapping).listSleepSessions()
  const weightResult = await createRepository(unstableWeight).listWeightRecords()
  assert.equal(sleepResult.ok, false)
  assert.equal(weightResult.ok, false)
  if (!sleepResult.ok) assert.equal(sleepResult.error.code, 'STORAGE_READ_FAILED')
  if (!weightResult.ok) assert.equal(weightResult.error.code, 'STORAGE_READ_FAILED')
})

test('a stale or failed read-back reports a controlled write failure', async () => {
  for (const mode of ['stale', 'throw']) {
    const values = new Map()
    let afterSet = false
    const storage = {
      get(key) {
        if (!afterSet) return values.get(key)
        if (mode === 'throw') throw new Error('read-back failed')
        return { schemaVersion: 1, entries: [], updatedAt: NOW }
      },
      set(key, value) { values.set(key, clone(value)); afterSet = true },
      remove(key) { values.delete(key) }
    }
    const result = await createRepository(storage).createSleepSession(
      SLEEP_INPUT, { sessionId: `slp_${mode}read1` }
    )
    assert.equal(result.ok, false, mode)
    assert.equal(result.error.code, 'STORAGE_WRITE_FAILED', mode)
  }
})

test('clear removes and re-reads all wellness keys and fails on any residual key', async () => {
  const initial = Object.fromEntries(Object.values(WELLNESS_STORAGE_KEYS).map((key) => [key, { present: true }]))
  const storage = createMemoryStorage(initial)
  assert.deepEqual(await createRepository(storage).clearLocalWellnessData(), { ok: true, data: null })
  assert.ok(Object.values(WELLNESS_STORAGE_KEYS).every((key) => storage.peek(key) === undefined))

  const residual = createMemoryStorage(initial)
  residual.remove = (key) => {
    if (key !== WELLNESS_STORAGE_KEYS.preferences) residual.set(key, undefined)
  }
  const failed = await createRepository(residual).clearLocalWellnessData()
  assert.equal(failed.ok, false)
  assert.equal(failed.error.code, 'STORAGE_WRITE_FAILED')
})
