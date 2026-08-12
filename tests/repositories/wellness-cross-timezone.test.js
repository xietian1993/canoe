const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { execFileSync } = require('node:child_process')

const ROOT = path.resolve(__dirname, '../..')

function runInTimezone(timezone, source, extraEnv = {}) {
  return JSON.parse(execFileSync(process.execPath, ['-e', source], {
    cwd: ROOT,
    env: { ...process.env, ...extraEnv, TZ: timezone },
    encoding: 'utf8'
  }))
}

test('wellness V1 dates remain authoritative when another timezone reads and reconciles them', () => {
  const fixture = runInTimezone('Asia/Shanghai', `
    const {
      createSleepSession,
      normalizeWeightRecord
    } = require('./miniprogram/subpackages/wellness/domain/wellness-record')
    const now = Date.UTC(2026, 7, 12, 1, 0)
    const sleep = createSleepSession({
      sleepAt: Date.UTC(2026, 7, 11, 20, 30),
      wakeAt: Date.UTC(2026, 7, 12, 0, 30)
    }, { sessionId: 'slp_timezone01', now: () => now })
    const weight = normalizeWeightRecord({
      localDate: '2026-08-12', measuredAt: Date.UTC(2026, 7, 12, 0, 45), value: '60', unit: 'kg'
    }, { recordId: 'wgt_20260812', now: () => now, today: '2026-08-12' })
    process.stdout.write(JSON.stringify({
      sleep: { schemaVersion: 1, entries: [sleep.data], updatedAt: now },
      weight: { schemaVersion: 1, entries: [weight.data], updatedAt: now }
    }))
  `)

  assert.equal(fixture.sleep.entries[0].wakeDate, '2026-08-12')
  assert.equal(fixture.weight.entries[0].localDate, '2026-08-12')

  for (const readerTimezone of ['America/Los_Angeles', 'America/New_York']) {
    const result = runInTimezone(readerTimezone, `
    const { createLocalWellnessRepository, WELLNESS_STORAGE_KEYS } = require('./miniprogram/subpackages/wellness/repositories/local-wellness-repository')
    const { createLocalPetRepository, PET_STORAGE_KEYS } = require('./miniprogram/repositories/local-pet-repository')
    const fixture = JSON.parse(process.env.WELLNESS_FIXTURE)
    function storageFor(values) {
      const map = new Map(Object.entries(values))
      return { get: (key) => map.get(key), set: (key, value) => map.set(key, value), remove: (key) => map.delete(key) }
    }
    async function inspect(values) {
      const storage = storageFor(values)
      const wellness = createLocalWellnessRepository({ storage, now: () => Date.UTC(2026, 7, 12, 1, 0) })
      const pet = createLocalPetRepository({ storage, now: () => Date.UTC(2026, 7, 12, 1, 0) })
      const sleep = await wellness.listSleepSessions()
      const weight = await wellness.listWeightRecords()
      const reconcile = await pet.syncPetProgress([])
      return { sleep, weight, reconcile, progressStored: storage.get(PET_STORAGE_KEYS.progress) }
    }
    ;(async () => {
      const good = await inspect({
        [WELLNESS_STORAGE_KEYS.sleepSessions]: fixture.sleep,
        [WELLNESS_STORAGE_KEYS.weightRecords]: fixture.weight
      })
      const malformed = JSON.parse(JSON.stringify(fixture))
      malformed.sleep.entries[0].wakeDate = '2026-02-30'
      malformed.weight.entries[0].localDate = '2026-02-30'
      const bad = await inspect({
        [WELLNESS_STORAGE_KEYS.sleepSessions]: malformed.sleep,
        [WELLNESS_STORAGE_KEYS.weightRecords]: malformed.weight
      })
      const impossible = JSON.parse(JSON.stringify(fixture))
      impossible.sleep.entries[0].wakeDate = '2099-12-31'
      impossible.weight.entries[0].localDate = '1900-01-01'
      impossible.weight.entries[0].recordId = 'wgt_19000101'
      const unrelated = await inspect({
        [WELLNESS_STORAGE_KEYS.sleepSessions]: impossible.sleep,
        [WELLNESS_STORAGE_KEYS.weightRecords]: impossible.weight
      })
      process.stdout.write(JSON.stringify({ good, bad, unrelated }))
    })()
  `, { WELLNESS_FIXTURE: JSON.stringify(fixture) })

    assert.equal(result.good.sleep.ok, true, readerTimezone)
    assert.equal(result.good.weight.ok, true, readerTimezone)
    assert.equal(result.good.reconcile.ok, true, readerTimezone)
    assert.deepEqual(result.good.reconcile.data.processedEventIds.sort(), [
      'evt_wellness_sleep_20260812',
      'evt_wellness_weight_20260812'
    ], readerTimezone)
    assert.equal(result.bad.sleep.error.code, 'STORAGE_READ_FAILED', readerTimezone)
    assert.equal(result.bad.weight.error.code, 'STORAGE_READ_FAILED', readerTimezone)
    assert.equal(result.bad.reconcile.error.code, 'STORAGE_READ_FAILED', readerTimezone)
    assert.equal(result.bad.progressStored, undefined, readerTimezone)
    assert.equal(result.unrelated.sleep.ok, false, readerTimezone)
    assert.equal(result.unrelated.sleep.error?.code, 'STORAGE_READ_FAILED', readerTimezone)
    assert.equal(result.unrelated.weight.ok, false, readerTimezone)
    assert.equal(result.unrelated.weight.error?.code, 'STORAGE_READ_FAILED', readerTimezone)
    assert.equal(result.unrelated.reconcile.ok, false, readerTimezone)
    assert.equal(result.unrelated.reconcile.error?.code, 'STORAGE_READ_FAILED', readerTimezone)
    assert.equal(result.unrelated.progressStored, undefined, readerTimezone)
  }
})

test('a Shanghai sleep session keeps its stored wake date through a no-op Los Angeles edit', () => {
  const fixture = runInTimezone('Asia/Shanghai', `
    const { createSleepSession } = require('./miniprogram/subpackages/wellness/domain/wellness-record')
    const now = Date.UTC(2026, 7, 12, 1, 0)
    const created = createSleepSession({
      sleepAt: Date.UTC(2026, 7, 11, 20, 30),
      wakeAt: Date.UTC(2026, 7, 12, 0, 30)
    }, { sessionId: 'slp_timezoneedit1', now: () => now })
    process.stdout.write(JSON.stringify({
      now,
      session: created.data,
      envelope: { schemaVersion: 1, entries: [created.data], updatedAt: now }
    }))
  `)

  const result = runInTimezone('America/Los_Angeles', `
    const { createWellnessRecordController, localDateTime } = require('./miniprogram/subpackages/wellness/pages/record/record')
    const { createLocalWellnessRepository, WELLNESS_STORAGE_KEYS } = require('./miniprogram/subpackages/wellness/repositories/local-wellness-repository')
    const { createLocalPetRepository } = require('./miniprogram/repositories/local-pet-repository')
    const fixture = JSON.parse(process.env.WELLNESS_FIXTURE)
    const values = new Map([[WELLNESS_STORAGE_KEYS.sleepSessions, fixture.envelope]])
    const storage = { get: (key) => values.get(key), set: (key, value) => values.set(key, value), remove: (key) => values.delete(key) }
    const wellness = createLocalWellnessRepository({ storage, now: () => fixture.now })
    const pet = createLocalPetRepository({ storage, now: () => fixture.now })
    const controller = createWellnessRecordController({ wellnessRepository: wellness, petRepository: pet, now: () => fixture.now })
    const sleep = localDateTime(fixture.session.sleepAt)
    const wake = localDateTime(fixture.session.wakeAt)
    ;(async () => {
      const updated = await controller.updateSleep({
        sleepDate: sleep.localDate,
        sleepTime: sleep.localTime,
        wakeDate: wake.localDate,
        wakeTime: wake.localTime,
        authoritativeWakeDate: fixture.session.wakeDate
      }, fixture.session.sessionId)
      const stored = await wellness.getSleepSession(fixture.session.sessionId)
      const progress = await pet.getProgress()
      process.stdout.write(JSON.stringify({ sleep, wake, updated, stored, progress }))
    })()
  `, { WELLNESS_FIXTURE: JSON.stringify(fixture) })

  assert.equal(result.wake.localDate, '2026-08-11')
  assert.equal(result.updated.ok, true)
  assert.equal(result.updated.data.wakeDate, '2026-08-12')
  assert.equal(result.updated.data.wakeAt, fixture.session.wakeAt)
  assert.equal(result.stored.data.wakeDate, '2026-08-12')
  assert.deepEqual(result.progress.data.processedEventIds, ['evt_wellness_sleep_20260812'])
})
