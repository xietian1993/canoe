const test = require('node:test')
const assert = require('node:assert/strict')

const {
  TREATMENT_PLAN_STORAGE_KEYS,
  createLocalTreatmentPlanRepository
} = require('../../miniprogram/repositories/local-treatment-plan-repository')
const { createTreatmentPlan } = require('../../miniprogram/domain/treatment-plan')

const NOW = Date.UTC(2026, 7, 4, 8, 0)

function createMemoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial))
  return {
    get: (key) => values.get(key),
    set: (key, value) => values.set(key, value),
    remove: (key) => values.delete(key)
  }
}

function createFlakyOccurrenceStorage(initial = {}) {
  const values = new Map(Object.entries(initial))
  let failNextOccurrenceWrite = false
  return {
    storage: {
      get: (key) => values.get(key),
      set(key, value) {
        if (key === TREATMENT_PLAN_STORAGE_KEYS.occurrences && failNextOccurrenceWrite) {
          failNextOccurrenceWrite = false
          throw new Error('write failed once')
        }
        values.set(key, value)
      },
      remove: (key) => values.delete(key)
    },
    failNextOccurrenceWrite: () => { failNextOccurrenceWrite = true },
    get: (key) => values.get(key)
  }
}

function validPlanInput(overrides = {}) {
  return {
    stageId: 'radio-chemo-adjuvant',
    treatmentType: 'chemotherapy',
    title: '医院治疗安排',
    planStateAtCreation: 'not-started',
    startDate: '2026-08-04',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'count', count: 4 },
    ...overrides
  }
}

function longDailyPlan() {
  return validPlanInput({ scheduleEnd: { kind: 'end-date', endDate: '2027-08-04' } })
}

function inProgressPlan(overrides = {}) {
  return validPlanInput({
    planStateAtCreation: 'in-progress',
    startDate: '2026-08-01',
    scheduleEnd: { kind: 'count', count: 6 },
    ...overrides
  })
}

function repositoryWith(storage, now = NOW) {
  return createLocalTreatmentPlanRepository({
    storage,
    now: () => now,
    randomText: () => 'plan000001'
  })
}

function readyRepository(extra = {}) {
  const storage = createMemoryStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 },
    ...extra
  })
  return { storage, repo: repositoryWith(storage) }
}

test('stores plans, occurrences and celebration ids in separate local keys', async () => {
  const { storage, repo } = readyRepository()
  const created = await repo.createPlan(validPlanInput(), { today: '2026-08-04' })

  assert.equal(created.ok, true)
  assert.equal(storage.get('canoe:v1:treatment-plans').length, 1)
  assert.ok(storage.get('canoe:v1:treatment-occurrences').length > 0)
  assert.deepEqual(storage.get('canoe:v1:treatment-celebrations'), {})
  assert.equal(storage.get(TREATMENT_PLAN_STORAGE_KEYS.plans)[0].planId, created.data.plan.planId)
})

test('refuses mutations without current consent and returns cloned values', async () => {
  const blocked = repositoryWith(createMemoryStorage())
  assert.equal((await blocked.createPlan(validPlanInput())).error.code, 'CONSENT_REQUIRED')

  const { repo } = readyRepository()
  const created = (await repo.createPlan(validPlanInput(), { today: '2026-08-04' })).data.plan
  const listed = await repo.listPlans()
  listed.data[0].title = '外部修改'
  assert.equal((await repo.getPlan(created.planId)).data.title, '医院治疗安排')
})

test('materializes only stateful history and the next 90 days', async () => {
  const { storage, repo } = readyRepository()
  const plan = (await repo.createPlan(longDailyPlan(), { today: '2026-08-04' })).data.plan
  const stored = storage.get(TREATMENT_PLAN_STORAGE_KEYS.occurrences)
  assert.ok(stored.length <= 91)

  await repo.listOccurrences({ planId: plan.planId, fromDate: '2026-10-01', toDate: '2026-12-29' })
  const rolled = storage.get(TREATMENT_PLAN_STORAGE_KEYS.occurrences)
  assert.ok(rolled.some((item) => item.scheduledDate === '2026-12-29'))
  assert.ok(rolled.length <= 90)
})

test('in-progress and completed-at-creation plans require review for every inferred past date', async () => {
  const { repo } = readyRepository()
  for (const planStateAtCreation of ['in-progress', 'completed']) {
    const created = await repo.createPlan(inProgressPlan({ planStateAtCreation }), { today: '2026-08-04' })
    const past = (await repo.listOccurrences({ planId: created.data.plan.planId, toDate: '2026-08-03' })).data
    const throughToday = (await repo.listOccurrences({
      planId: created.data.plan.planId,
      toDate: '2026-08-04',
      today: '2026-08-04'
    })).data
    assert.ok(past.length > 0)
    assert.ok(past.every((item) => item.state === 'needs-review'))
    assert.equal(throughToday.find((item) => item.scheduledDate === '2026-08-04').state, 'pending')
    assert.equal(created.data.plan.status, 'active')
  }
})

test('never drops past dates when a not-started plan bypasses the editor guard', async () => {
  const { repo } = readyRepository()
  const created = await repo.createPlan(validPlanInput({
    planStateAtCreation: 'not-started',
    startDate: '2026-07-01',
    scheduleRule: { kind: 'interval', everyDays: 21 },
    scheduleEnd: { kind: 'count', count: 3 }
  }), { today: '2026-08-05' })

  assert.equal(created.ok, true)
  const occurrences = (await repo.listOccurrences({
    planId: created.data.plan.planId,
    fromDate: '2026-07-01',
    toDate: '2026-08-12',
    today: '2026-08-05'
  })).data
  assert.deepEqual(occurrences.map((item) => [item.scheduledDate, item.state]), [
    ['2026-07-01', 'needs-review'],
    ['2026-07-22', 'needs-review'],
    ['2026-08-12', 'pending']
  ])
})

test('enforces revisions and does not overwrite completed occurrences during plan updates', async () => {
  const { repo } = readyRepository()
  const created = (await repo.createPlan(validPlanInput({ planStateAtCreation: 'in-progress', startDate: '2026-08-01' }), { today: '2026-08-04' })).data.plan
  const history = (await repo.listOccurrences({ planId: created.planId, toDate: '2026-08-03' })).data
  const completed = await repo.completeOccurrence(history[0].occurrenceId, '2026-08-01', undefined, 'history-backfill', history[0].revision)
  assert.equal(completed.ok, true)
  assert.equal((await repo.setPlanStatus(created.planId, 'paused', 999)).error.code, 'REVISION_CONFLICT')

  const updated = await repo.updatePlan(created.planId, validPlanInput({
    planStateAtCreation: 'in-progress', startDate: '2026-08-01', scheduleEnd: { kind: 'count', count: 2 }
  }), created.revision, { today: '2026-08-04' })
  assert.equal(updated.ok, true)
  assert.equal((await repo.getOccurrence(history[0].occurrenceId)).data.state, 'completed')
})

test('edit preview rejects a revision that changed before confirmation', async () => {
  const { repo } = readyRepository()
  const plan = (await repo.createPlan(validPlanInput(), { today: '2026-08-04' })).data.plan
  const preview = await repo.previewPlanUpdate(plan.planId, validPlanInput({ title: '修改名称' }), {
    today: '2026-08-04', expectedRevision: plan.revision + 1
  })
  assert.equal(preview.error.code, 'REVISION_CONFLICT')
})

test('repairs cancelled future rows after a plan-first update write fails', async () => {
  const flaky = createFlakyOccurrenceStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  })
  const repo = repositoryWith(flaky.storage)
  const plan = (await repo.createPlan(validPlanInput(), { today: '2026-08-04' })).data.plan
  flaky.failNextOccurrenceWrite()
  const failed = await repo.updatePlan(plan.planId, validPlanInput({
    scheduleEnd: { kind: 'count', count: 2 }
  }), plan.revision, { today: '2026-08-04' })
  assert.equal(failed.error.code, 'PLAN_UPDATE_PARTIAL')
  assert.equal(failed.data.plan.planId, plan.planId)
  assert.equal(failed.data.plan.revision, plan.revision + 1)
  assert.deepEqual(failed.data.recovery, {
    kind: 'edit', planId: plan.planId, expectedRevision: plan.revision + 1
  })
  assert.equal(flaky.get(TREATMENT_PLAN_STORAGE_KEYS.plans)[0].scheduleEnd.count, 2)

  const repaired = await repo.listOccurrences({
    planId: plan.planId, today: '2026-08-04', includeInactive: true
  })
  assert.deepEqual(repaired.data.filter((item) => item.state === 'cancelled').map((item) => item.sequence), [3, 4])
})

test('repairs cancellation history for a paused plan after its occurrence write fails', async () => {
  const flaky = createFlakyOccurrenceStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  })
  const repo = repositoryWith(flaky.storage)
  const plan = (await repo.createPlan(validPlanInput(), { today: '2026-08-04' })).data.plan
  const paused = await repo.setPlanStatus(plan.planId, 'paused', plan.revision)
  flaky.failNextOccurrenceWrite()
  const failed = await repo.updatePlan(plan.planId, validPlanInput({
    scheduleEnd: { kind: 'count', count: 2 }
  }), paused.data.revision, { today: '2026-08-04' })
  assert.equal(failed.error.code, 'PLAN_UPDATE_PARTIAL')

  const repaired = await repo.listOccurrences({
    planId: plan.planId, today: '2026-08-04', includeInactive: true
  })
  assert.deepEqual(repaired.data.filter((item) => item.state === 'cancelled').map((item) => item.sequence), [3, 4])
  assert.equal(repaired.data.some((item) => item.state === 'pending' && item.sequence > 4), false)
})

test('preserves a rescheduled occurrence when a plan edit adopts its new date', async () => {
  const { repo } = readyRepository()
  const plan = (await repo.createPlan(validPlanInput({
    scheduleEnd: { kind: 'count', count: 1 }
  }), { today: '2026-08-04' })).data.plan
  const original = (await repo.listOccurrences({ planId: plan.planId })).data[0]
  const moved = await repo.rescheduleOccurrence(original.occurrenceId, '2026-08-05', original.revision)
  const updated = await repo.updatePlan(plan.planId, validPlanInput({
    startDate: '2026-08-05', scheduleEnd: { kind: 'count', count: 1 }
  }), plan.revision, { today: '2026-08-04' })
  assert.equal(updated.ok, true)
  const scheduled = (await repo.listOccurrences({ planId: plan.planId, today: '2026-08-04' })).data
  assert.deepEqual(scheduled.filter((item) => item.scheduledDate === '2026-08-05').map((item) => item.occurrenceId), [moved.data.occurrenceId])
})

test('cancels a duplicate original row when a changed rule adopts a rescheduled date', async () => {
  const { repo } = readyRepository()
  const plan = (await repo.createPlan(validPlanInput(), { today: '2026-08-04' })).data.plan
  const original = (await repo.listOccurrences({ planId: plan.planId })).data[0]
  const moved = await repo.rescheduleOccurrence(original.occurrenceId, '2026-08-05', original.revision)
  const updated = await repo.updatePlan(plan.planId, validPlanInput({
    startDate: '2026-08-05', scheduleEnd: { kind: 'count', count: 1 }
  }), plan.revision, { today: '2026-08-04' })
  assert.equal(updated.ok, true)

  const all = await repo.listOccurrences({ planId: plan.planId, today: '2026-08-04', includeInactive: true })
  assert.deepEqual(all.data.filter((item) => item.state === 'pending' && item.scheduledDate === '2026-08-05').map((item) => item.occurrenceId), [moved.data.occurrenceId])
  assert.deepEqual(all.data.filter((item) => item.state === 'cancelled').map((item) => item.sequence), [2, 3, 4])
})

test('rule change replaces a moved row with one actionable occurrence on its planned date', async () => {
  const { repo } = readyRepository()
  const plan = (await repo.createPlan(validPlanInput({
    scheduleEnd: { kind: 'count', count: 1 }
  }), { today: '2026-08-03' })).data.plan
  const original = (await repo.listOccurrences({ planId: plan.planId, today: '2026-08-03' })).data[0]
  await repo.rescheduleOccurrence(original.occurrenceId, '2026-08-10', original.revision)
  const nextInput = validPlanInput({
    scheduleRule: { kind: 'explicit-dates', dates: ['2026-08-04'] },
    scheduleEnd: undefined
  })

  const preview = await repo.previewPlanUpdate(plan.planId, nextInput, {
    today: '2026-08-03', expectedRevision: plan.revision
  })
  assert.deepEqual(preview.data.added.map((item) => item.scheduledDate), ['2026-08-04'])
  assert.deepEqual(preview.data.cancelled.map((item) => item.scheduledDate), ['2026-08-10'])
  const updated = await repo.updatePlan(plan.planId, nextInput, plan.revision, { today: '2026-08-03' })
  assert.equal(updated.ok, true)

  const all = (await repo.listOccurrences({
    planId: plan.planId, today: '2026-08-03', includeInactive: true
  })).data
  assert.deepEqual(all.filter((item) => item.state === 'pending').map((item) => item.scheduledDate), ['2026-08-04'])
  assert.deepEqual(all.filter((item) => item.state === 'cancelled').map((item) => item.scheduledDate), ['2026-08-10'])
  assert.deepEqual(all.map((item) => ({ id: item.occurrenceId, sequence: item.sequence, state: item.state })), [
    { id: `toc_${plan.planId}_0002`, sequence: 2, state: 'pending' },
    { id: original.occurrenceId, sequence: 1, state: 'cancelled' }
  ])
  const repeated = (await repo.listOccurrences({
    planId: plan.planId, today: '2026-08-03', includeInactive: true
  })).data
  assert.deepEqual(repeated, all)
})

test('a skipped logical occurrence remains terminal across repeated materialization', async () => {
  const { repo } = readyRepository()
  const plan = (await repo.createPlan(validPlanInput({
    scheduleEnd: { kind: 'count', count: 1 }
  }), { today: '2026-08-04' })).data.plan
  const original = (await repo.listOccurrences({
    planId: plan.planId, today: '2026-08-04', includeInactive: true
  })).data[0]
  const skipped = await repo.setOccurrenceState(original.occurrenceId, 'skipped', original.revision)
  assert.equal(skipped.ok, true)

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const all = (await repo.listOccurrences({
      planId: plan.planId, today: '2026-08-04', includeInactive: true
    })).data
    assert.deepEqual(all.map((item) => ({
      occurrenceId: item.occurrenceId, sequence: item.sequence, state: item.state, scheduledDate: item.scheduledDate
    })), [{
      occurrenceId: original.occurrenceId, sequence: 1, state: 'skipped', scheduledDate: '2026-08-04'
    }])
  }
})

test('a user-cancelled logical occurrence remains terminal across repeated materialization', async () => {
  const { repo } = readyRepository()
  const plan = (await repo.createPlan(validPlanInput({
    scheduleEnd: { kind: 'count', count: 1 }
  }), { today: '2026-08-04' })).data.plan
  const original = (await repo.listOccurrences({
    planId: plan.planId, today: '2026-08-04', includeInactive: true
  })).data[0]
  const cancelled = await repo.setOccurrenceState(original.occurrenceId, 'cancelled', original.revision)
  assert.equal(cancelled.ok, true)

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const all = (await repo.listOccurrences({
      planId: plan.planId, today: '2026-08-04', includeInactive: true
    })).data
    assert.deepEqual(all.map((item) => ({
      occurrenceId: item.occurrenceId, sequence: item.sequence, state: item.state, scheduledDate: item.scheduledDate
    })), [{
      occurrenceId: original.occurrenceId, sequence: 1, state: 'cancelled', scheduledDate: '2026-08-04'
    }])
  }
})

test('partial update repair converges to the same moved-row transition as normal save', async () => {
  const flaky = createFlakyOccurrenceStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  })
  const repo = repositoryWith(flaky.storage, Date.UTC(2026, 7, 3, 8, 0))
  const plan = (await repo.createPlan(validPlanInput({
    scheduleEnd: { kind: 'count', count: 1 }
  }), { today: '2026-08-03' })).data.plan
  const original = (await repo.listOccurrences({ planId: plan.planId, today: '2026-08-03' })).data[0]
  await repo.rescheduleOccurrence(original.occurrenceId, '2026-08-10', original.revision)
  const nextInput = validPlanInput({
    scheduleRule: { kind: 'explicit-dates', dates: ['2026-08-04'] },
    scheduleEnd: undefined
  })
  flaky.failNextOccurrenceWrite()

  const partial = await repo.updatePlan(plan.planId, nextInput, plan.revision, { today: '2026-08-03' })
  assert.equal(partial.error.code, 'PLAN_UPDATE_PARTIAL')
  const recoveryRecord = flaky.get(TREATMENT_PLAN_STORAGE_KEYS.recovery)
  assert.deepEqual(Object.keys(recoveryRecord).sort(), [
    'createdAt', 'expectedRevision', 'kind', 'occurrences', 'plan', 'planId', 'schemaVersion'
  ])
  assert.equal(recoveryRecord.schemaVersion, 1)
  const repaired = typeof repo.repairPlanWrite === 'function'
    ? await repo.repairPlanWrite(partial.data.recovery)
    : { ok: false }
  assert.equal(repaired.ok, true)

  const all = (await repo.listOccurrences({
    planId: plan.planId, today: '2026-08-03', includeInactive: true
  })).data
  assert.deepEqual(all.filter((item) => item.state === 'pending').map((item) => item.scheduledDate), ['2026-08-04'])
  assert.deepEqual(all.filter((item) => item.state === 'cancelled').map((item) => item.scheduledDate), ['2026-08-10'])
  assert.deepEqual(all.map((item) => ({ id: item.occurrenceId, sequence: item.sequence, state: item.state })), [
    { id: `toc_${plan.planId}_0002`, sequence: 2, state: 'pending' },
    { id: original.occurrenceId, sequence: 1, state: 'cancelled' }
  ])
  const repeated = (await repo.listOccurrences({
    planId: plan.planId, today: '2026-08-03', includeInactive: true
  })).data
  assert.deepEqual(repeated, all)
  assert.equal(flaky.get(TREATMENT_PLAN_STORAGE_KEYS.recovery), undefined)
})

test('repair preserves later user cancellations inside and beyond its rolling snapshot', async () => {
  const flaky = createFlakyOccurrenceStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  })
  const repo = repositoryWith(flaky.storage)
  const plan = (await repo.createPlan(longDailyPlan(), { today: '2026-08-04' })).data.plan
  const first = (await repo.getOccurrence(`toc_${plan.planId}_0001`)).data
  flaky.failNextOccurrenceWrite()

  const partial = await repo.updatePlan(plan.planId, {
    ...longDailyPlan(),
    title: '医院治疗安排（已核对）'
  }, plan.revision, { today: '2026-08-04' })
  assert.equal(partial.error.code, 'PLAN_UPDATE_PARTIAL')
  assert.equal(flaky.get(TREATMENT_PLAN_STORAGE_KEYS.recovery).occurrences.length, 90)

  const cancelledFirst = await repo.setOccurrenceState(first.occurrenceId, 'cancelled', first.revision)
  assert.equal(cancelledFirst.ok, true)
  const rolled = await repo.listOccurrences({
    planId: plan.planId,
    today: '2026-08-04',
    fromDate: '2027-01-01',
    toDate: '2027-01-01',
    includeInactive: true
  })
  const sequence151 = rolled.data.find((item) => item.sequence === 151)
  assert.equal(sequence151.occurrenceId, `toc_${plan.planId}_0151`)
  const cancelled151 = await repo.setOccurrenceState(sequence151.occurrenceId, 'cancelled', sequence151.revision)
  assert.equal(cancelled151.ok, true)

  const repaired = await repo.repairPlanWrite(partial.data.recovery)
  assert.equal(repaired.ok, true)
  assert.deepEqual(repaired.data.occurrences
    .filter((item) => item.state === 'cancelled')
    .map((item) => item.sequence), [1, 151])

  const afterRepair = flaky.get(TREATMENT_PLAN_STORAGE_KEYS.occurrences)
  const repeatedRepair = await repo.repairPlanWrite(partial.data.recovery)
  assert.equal(repeatedRepair.error.code, 'NOT_FOUND')
  assert.deepEqual(flaky.get(TREATMENT_PLAN_STORAGE_KEYS.occurrences), afterRepair)

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const listed = await repo.listOccurrences({
      planId: plan.planId,
      today: '2026-08-04',
      fromDate: '2027-01-01',
      toDate: '2027-01-01',
      includeInactive: true
    })
    assert.deepEqual(listed.data.map((item) => ({
      occurrenceId: item.occurrenceId,
      sequence: item.sequence,
      state: item.state
    })), [{
      occurrenceId: `toc_${plan.planId}_0151`,
      sequence: 151,
      state: 'cancelled'
    }])
  }
})

test('durable edit recovery safely converges after a status-only plan mutation', async () => {
  const flaky = createFlakyOccurrenceStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  })
  const repo = repositoryWith(flaky.storage)
  const plan = (await repo.createPlan(validPlanInput(), { today: '2026-08-04' })).data.plan
  flaky.failNextOccurrenceWrite()
  const partial = await repo.updatePlan(plan.planId, validPlanInput({
    scheduleEnd: { kind: 'count', count: 2 }
  }), plan.revision, { today: '2026-08-04' })
  assert.ok(flaky.get(TREATMENT_PLAN_STORAGE_KEYS.recovery))
  const changed = await repo.setPlanStatus(plan.planId, 'paused', partial.data.recovery.expectedRevision)
  assert.equal(changed.ok, true)

  const repaired = typeof repo.repairPlanWrite === 'function'
    ? await repo.repairPlanWrite(partial.data.recovery)
    : { ok: false, error: { code: 'MISSING_REPAIR_API' } }
  assert.equal(repaired.ok, true)
  assert.equal(repaired.data.plan.revision, changed.data.revision)
  assert.equal(repaired.data.plan.status, 'paused')
  assert.deepEqual(repaired.data.occurrences.filter((item) => item.state === 'cancelled').map((item) => item.sequence), [3, 4])
  assert.equal(flaky.get(TREATMENT_PLAN_STORAGE_KEYS.recovery), undefined)
})

test('materializes the relevant future edge of a broad history-to-future query', async () => {
  const { storage, repo } = readyRepository()
  const plan = (await repo.createPlan(validPlanInput({
    startDate: '2025-01-01', scheduleEnd: { kind: 'end-date', endDate: '2026-12-31' }
  }), { today: '2026-08-04' })).data.plan
  await repo.listOccurrences({
    planId: plan.planId, today: '2026-08-04', fromDate: '2025-01-01', toDate: '2026-12-31'
  })
  const stored = storage.get(TREATMENT_PLAN_STORAGE_KEYS.occurrences)
  assert.ok(stored.some((item) => item.scheduledDate === '2026-12-31'))
  assert.ok(stored.filter((item) => item.state === 'pending').length <= 90)
})

test('repairs every inferred historical needs-review row after creation occurrence persistence fails', async () => {
  const flaky = createFlakyOccurrenceStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  })
  const repo = repositoryWith(flaky.storage)
  flaky.failNextOccurrenceWrite()
  const failed = await repo.createPlan(inProgressPlan(), { today: '2026-08-04' })
  assert.equal(failed.error.code, 'PLAN_CREATE_PARTIAL')
  const planId = flaky.get(TREATMENT_PLAN_STORAGE_KEYS.plans)[0].planId
  assert.equal(failed.data.plan.planId, planId)
  assert.equal(failed.data.plan.revision, 1)
  assert.deepEqual(failed.data.recovery, { kind: 'create', planId, expectedRevision: 1 })
  const repaired = await repo.listOccurrences({ planId, today: '2026-08-04', toDate: '2026-08-03' })
  assert.deepEqual(repaired.data.map((item) => item.scheduledDate), ['2026-08-01', '2026-08-02', '2026-08-03'])
  assert.ok(repaired.data.every((item) => item.state === 'needs-review'))
})

test('reschedules and completes occurrences with stable ids and deterministic event ids', async () => {
  const { repo } = readyRepository()
  const plan = (await repo.createPlan(validPlanInput(), { today: '2026-08-04' })).data.plan
  const occurrence = (await repo.listOccurrences({ planId: plan.planId })).data[0]
  const moved = await repo.rescheduleOccurrence(occurrence.occurrenceId, '2026-08-05', occurrence.revision)
  assert.equal(moved.data.occurrenceId, occurrence.occurrenceId)
  assert.equal(moved.data.scheduledDate, '2026-08-05')
  const completed = await repo.completeOccurrence(moved.data.occurrenceId, '2026-08-05', undefined, 'today', moved.data.revision)
  assert.match(completed.data.completedEventId, /^evt_plan_[a-f0-9]{32}$/)
})

test('accepts completion details with a separately supplied expected revision', async () => {
  const { repo } = readyRepository()
  const plan = (await repo.createPlan(validPlanInput(), { today: '2026-08-04' })).data.plan
  const occurrence = (await repo.listOccurrences({ planId: plan.planId })).data[0]
  const completed = await repo.completeOccurrence(occurrence.occurrenceId, {
    actualDate: '2026-08-04', completionSource: 'today'
  }, occurrence.revision)
  assert.equal(completed.data.state, 'completed')
})

test('reconciles a saved deterministic event without rewriting terminal history', async () => {
  const { repo } = readyRepository()
  const plan = (await repo.createPlan(validPlanInput(), { today: '2026-08-04' })).data.plan
  const occurrence = (await repo.listOccurrences({ planId: plan.planId })).data[0]
  const eventId = require('../../miniprogram/domain/treatment-plan').eventIdForOccurrence(occurrence.occurrenceId)
  const reconciled = await repo.reconcileCompletedEvents([{
    eventId,
    localDate: '2026-08-04'
  }])
  assert.deepEqual(reconciled.data.completedIds, [occurrence.occurrenceId])
  assert.equal((await repo.getOccurrence(occurrence.occurrenceId)).data.completedEventId, eventId)
})

test('stores acknowledged celebrations per plan and validates malformed local documents', async () => {
  const { repo } = readyRepository()
  const plan = (await repo.createPlan(validPlanInput(), { today: '2026-08-04' })).data.plan
  const occurrence = (await repo.listOccurrences({ planId: plan.planId })).data[1]
  const occurrenceKey = `occurrence:${occurrence.occurrenceId}`
  assert.deepEqual((await repo.getCelebrationState(plan.planId)).data, [])
  assert.deepEqual((await repo.markCelebrated(plan.planId, 'first')).data, ['first'])
  assert.deepEqual((await repo.markCelebrated(plan.planId, 'first')).data, ['first'])
  assert.deepEqual(
    (await repo.markCelebrated(plan.planId, occurrenceKey)).data,
    ['first', occurrenceKey]
  )
  assert.equal(
    (await repo.markCelebrated(plan.planId, 'occurrence:toc_tpl_otherplan01_0002')).error.code,
    'INVALID_CELEBRATION'
  )

  const malformed = readyRepository({ [TREATMENT_PLAN_STORAGE_KEYS.plans]: [{ schemaVersion: 1, unexpected: true }] })
  assert.equal((await malformed.repo.listPlans()).error.code, 'STORAGE_READ_FAILED')
})

test('roundtrips occurrence acknowledgements for canonical mixed-case and hyphen ids', async () => {
  const plan = createTreatmentPlan(validPlanInput(), {
    now: NOW,
    planId: 'tpl_Upper-Case'
  }).data
  const { repo } = readyRepository({
    [TREATMENT_PLAN_STORAGE_KEYS.plans]: [plan]
  })
  const key = 'occurrence:toc_tpl_Upper-Case_0001'
  const shortSequenceKey = 'occurrence:toc_tpl_Upper-Case_42'

  assert.deepEqual((await repo.markCelebrated(plan.planId, key)).data, [key])
  assert.deepEqual((await repo.markCelebrated(plan.planId, shortSequenceKey)).data, [key, shortSequenceKey])
  assert.deepEqual((await repo.getCelebrationState(plan.planId)).data, [key, shortSequenceKey])
})

test('rejects a durable recovery document with unknown fields', async () => {
  const { repo } = readyRepository({
    'canoe:v1:treatment-plan-recovery': { schemaVersion: 1, unexpected: true }
  })
  const result = typeof repo.getPendingPlanRecovery === 'function'
    ? await repo.getPendingPlanRecovery()
    : { ok: false, error: { code: 'MISSING_RECOVERY_API' } }
  assert.equal(result.error.code, 'STORAGE_READ_FAILED')
})

test('clear removes and verifies every treatment plan key including durable recovery', async () => {
  const { storage, repo } = readyRepository()
  await repo.createPlan(validPlanInput(), { today: '2026-08-04' })
  storage.set(TREATMENT_PLAN_STORAGE_KEYS.recovery, { malformed: true })
  assert.deepEqual(await repo.clearLocalTreatmentPlanData(), { ok: true, data: null })
  for (const key of Object.values(TREATMENT_PLAN_STORAGE_KEYS)) assert.equal(storage.get(key), undefined)
})
