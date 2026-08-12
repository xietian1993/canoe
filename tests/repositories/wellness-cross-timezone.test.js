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

  const result = runInTimezone('America/Los_Angeles', `
    const { createLocalWellnessRepository, WELLNESS_STORAGE_KEYS } = require('./miniprogram/subpackages/wellness/repositories/local-wellness-repository')
    const { createLocalPetRepository } = require('./miniprogram/repositories/local-pet-repository')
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
      return { sleep, weight, reconcile }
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
      process.stdout.write(JSON.stringify({ good, bad }))
    })()
  `, { WELLNESS_FIXTURE: JSON.stringify(fixture) })

  assert.equal(result.good.sleep.ok, true)
  assert.equal(result.good.weight.ok, true)
  assert.equal(result.good.reconcile.ok, true)
  assert.deepEqual(result.good.reconcile.data.processedEventIds.sort(), [
    'evt_wellness_sleep_20260812',
    'evt_wellness_weight_20260812'
  ])
  assert.equal(result.bad.sleep.error.code, 'STORAGE_READ_FAILED')
  assert.equal(result.bad.weight.error.code, 'STORAGE_READ_FAILED')
  assert.equal(result.bad.reconcile.error.code, 'STORAGE_READ_FAILED')
})
