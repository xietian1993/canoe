const test = require('node:test')
const assert = require('node:assert/strict')

const {
  changeOccurrenceState,
  changePlanStatus,
  createOccurrence,
  createTreatmentPlan,
  eventIdForOccurrence,
  isHistoryReviewableOccurrence,
  isStoredTreatmentOccurrence,
  isStoredTreatmentPlan,
  previewPlanUpdate,
  rescheduleOccurrence
} = require('../../miniprogram/domain/treatment-plan')

const planInput = Object.freeze({
  stageId: 'radio-chemo-adjuvant',
  treatmentType: 'chemotherapy',
  title: '辅助化疗',
  planStateAtCreation: 'not-started',
  startDate: '2026-08-01',
  scheduleRule: { kind: 'interval', everyDays: 21 },
  scheduleEnd: { kind: 'count', count: 3 }
})

function plan() {
  return createTreatmentPlan(planInput, { now: 1000, planId: 'tpl_20260804_plan000001' }).data
}

function occurrence(overrides = {}) {
  const created = createOccurrence(plan(), overrides.sequence || 1, overrides.scheduledDate || '2026-08-22', { now: 1000 }).data
  return { ...created, ...overrides }
}

test('creates a private active plan and stable occurrence ids', () => {
  const createdPlan = plan()
  const first = createOccurrence(createdPlan, 1, '2026-08-10', { now: 1000 }).data
  const moved = rescheduleOccurrence(first, '2026-08-11', 2000).data

  assert.equal(createdPlan.status, 'active')
  assert.equal(createdPlan.visibility, 'private')
  assert.equal(createdPlan.revision, 1)
  assert.equal(first.occurrenceId, 'toc_tpl_20260804_plan000001_0001')
  assert.equal(moved.occurrenceId, first.occurrenceId)
  assert.equal(moved.plannedDate, '2026-08-10')
  assert.equal(moved.scheduledDate, '2026-08-11')
  assert.match(eventIdForOccurrence(first.occurrenceId), /^evt_plan_[a-f0-9]{32}$/)
  assert.equal(isStoredTreatmentPlan(createdPlan), true)
  assert.equal(isStoredTreatmentOccurrence(first), true)
})

test('keeps a pending occurrence on today out of historical review', () => {
  const yesterday = occurrence({ sequence: 1, scheduledDate: '2026-08-03' })
  const today = occurrence({ sequence: 2, scheduledDate: '2026-08-04' })

  assert.equal(isHistoryReviewableOccurrence(yesterday, { today: '2026-08-04' }), true)
  assert.equal(isHistoryReviewableOccurrence(today, { today: '2026-08-04' }), false)
})

test('creates a plan when the mini program runtime has no structuredClone global', () => {
  const originalStructuredClone = global.structuredClone
  try {
    global.structuredClone = undefined
    const created = createTreatmentPlan(planInput, {
      now: 1000,
      planId: 'tpl_20260804_legacyruntime'
    })

    assert.equal(created.ok, true)
    assert.deepEqual(created.data.scheduleRule, planInput.scheduleRule)
    assert.deepEqual(created.data.scheduleEnd, planInput.scheduleEnd)
  } finally {
    global.structuredClone = originalStructuredClone
  }
})

test('creates distinct plan ids for simultaneous plans with injected and random suffixes', () => {
  const injectedFirst = createTreatmentPlan(planInput, { now: 1000, randomText: 'first' }).data
  const injectedSecond = createTreatmentPlan(planInput, { now: 1000, randomText: 'second' }).data
  const originalRandom = Math.random
  const randomValues = [0.111111, 0.222222]
  Math.random = () => randomValues.shift()
  try {
    const randomFirst = createTreatmentPlan(planInput, { now: 1000 }).data
    const randomSecond = createTreatmentPlan(planInput, { now: 1000 }).data
    assert.notEqual(randomFirst.planId, randomSecond.planId)
    assert.match(randomFirst.planId, /^tpl_[A-Za-z0-9_-]{8,80}$/)
  } finally {
    Math.random = originalRandom
  }
  assert.notEqual(injectedFirst.planId, injectedSecond.planId)
})

test('keeps same-millisecond default plan ids unique when Math.random returns zero', () => {
  const originalRandom = Math.random
  Math.random = () => 0
  try {
    const first = createTreatmentPlan(planInput, { now: 1000 }).data.planId
    const second = createTreatmentPlan(planInput, { now: 1000 }).data.planId
    assert.notEqual(first, second)
    assert.match(first, /^tpl_[A-Za-z0-9_-]{8,80}$/)
    assert.match(second, /^tpl_[A-Za-z0-9_-]{8,80}$/)
  } finally {
    Math.random = originalRandom
  }
})

test('rejects unknown plan fields and malformed stored plan or occurrence documents', () => {
  assert.equal(createTreatmentPlan({ ...planInput, unexpected: true }, { now: 1000 }).error.code, 'UNKNOWN_FIELD')
  assert.equal(isStoredTreatmentPlan({ ...plan(), revision: 0 }), false)
  assert.equal(isStoredTreatmentPlan({ ...plan(), extra: true }), false)
  assert.equal(isStoredTreatmentOccurrence({ ...occurrence(), scheduledDate: '2026-02-30' }), false)
  assert.equal(isStoredTreatmentOccurrence({ ...occurrence(), completionSource: 'today' }), false)
})

test('stores canonical schedules and rejects nested unknown or noncanonical stored schedule shapes', () => {
  const weekdays = createTreatmentPlan({
    ...planInput,
    scheduleRule: { kind: 'weekdays', weekdays: [3, 1, 3] }
  }, { now: 1000, planId: 'tpl_20260804_weekdays0001' }).data
  const explicit = createTreatmentPlan({
    ...planInput,
    scheduleRule: { kind: 'explicit-dates', dates: ['2026-08-22', '2026-08-01', '2026-08-22'] },
    scheduleEnd: undefined
  }, { now: 1000, planId: 'tpl_20260804_explicit0001' }).data

  assert.deepEqual(weekdays.scheduleRule.weekdays, [1, 3])
  assert.deepEqual(explicit.scheduleRule.dates, ['2026-08-01', '2026-08-22'])
  assert.deepEqual(explicit.scheduleEnd, { kind: 'count', count: 2 })
  assert.equal(isStoredTreatmentPlan({ ...weekdays, scheduleRule: { ...weekdays.scheduleRule, extra: true } }), false)
  assert.equal(isStoredTreatmentPlan({ ...weekdays, scheduleRule: { kind: 'weekdays', weekdays: [3, 1] } }), false)
  assert.equal(isStoredTreatmentPlan({ ...explicit, scheduleEnd: { kind: 'count', count: 2, extra: true } }), false)
  assert.equal(isStoredTreatmentPlan({ ...explicit, scheduleRule: { kind: 'explicit-dates', dates: ['2026-08-22', '2026-08-01'] } }), false)
})

test('plan update preserves terminal history and cancels only removed future occurrences', () => {
  const diff = previewPlanUpdate(plan(), [
    occurrence({ sequence: 1, state: 'completed', scheduledDate: '2026-08-01', actualDate: '2026-08-01', completedEventId: eventIdForOccurrence('toc_tpl_20260804_plan000001_0001'), completionSource: 'history-backfill' }),
    occurrence({ sequence: 2, state: 'pending', scheduledDate: '2026-08-22' }),
    occurrence({ sequence: 3, state: 'pending', scheduledDate: '2026-09-12' })
  ], { ...planInput, scheduleEnd: { kind: 'count', count: 2 } }, '2026-08-04')

  assert.equal(diff.ok, true)
  assert.deepEqual(diff.data.preserved.map((item) => item.sequence), [1, 2])
  assert.deepEqual(diff.data.cancelled.map((item) => item.sequence), [3])
  assert.deepEqual(diff.data.cancelled[0], { ...occurrence({ sequence: 3, state: 'pending', scheduledDate: '2026-09-12' }), state: 'cancelled', updatedAt: 1000, revision: 2 })
})

test('does not rewrite past or terminal instances during a plan update', () => {
  const past = occurrence({ sequence: 2, state: 'pending', scheduledDate: '2026-08-03' })
  const skipped = occurrence({ sequence: 3, state: 'skipped', scheduledDate: '2026-08-22' })
  const diff = previewPlanUpdate(plan(), [past, skipped], { ...planInput, scheduleEnd: { kind: 'count', count: 1 } }, '2026-08-04')

  assert.deepEqual(diff.data.preserved, [past, skipped])
  assert.deepEqual(diff.data.cancelled, [])
})

test('preserves a future reschedule when an update changes only plan metadata', () => {
  const oneDateInput = {
    ...planInput,
    startDate: '2026-08-04',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'count', count: 1 }
  }
  const oneDatePlan = createTreatmentPlan(oneDateInput, {
    now: 1000, planId: 'tpl_20260804_metadata0001'
  }).data
  const original = createOccurrence(oneDatePlan, 1, '2026-08-04', { now: 1000 }).data
  const moved = rescheduleOccurrence(original, '2026-08-05', 2000).data

  const diff = previewPlanUpdate(oneDatePlan, [moved], {
    ...oneDateInput, title: '更新后的标题'
  }, '2026-08-03')

  assert.deepEqual(diff.data.preserved, [moved])
  assert.deepEqual(diff.data.cancelled, [])
  assert.deepEqual(diff.data.added, [])
})

test('classifies a newly introduced occurrence on today as added', () => {
  const originalInput = {
    ...planInput,
    startDate: '2026-08-05',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'count', count: 1 }
  }
  const originalPlan = createTreatmentPlan(originalInput, {
    now: 1000, planId: 'tpl_20260804_todayboundary'
  }).data
  const diff = previewPlanUpdate(originalPlan, [], {
    ...originalInput,
    startDate: '2026-08-04'
  }, '2026-08-04')

  assert.deepEqual(diff.data.added, [{
    sequence: 1, plannedDate: '2026-08-04', scheduledDate: '2026-08-04'
  }])
})

test('keeps the rescheduled occurrence and cancels the duplicate when a changed rule adopts its date', () => {
  const fourDateInput = {
    ...planInput,
    startDate: '2026-08-04',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'count', count: 4 }
  }
  const fourDatePlan = createTreatmentPlan(fourDateInput, {
    now: 1000, planId: 'tpl_20260804_rulechange001'
  }).data
  const original = createOccurrence(fourDatePlan, 1, '2026-08-04', { now: 1000 }).data
  const moved = rescheduleOccurrence(original, '2026-08-05', 2000).data
  const existing = createOccurrence(fourDatePlan, 2, '2026-08-05', { now: 1000 }).data

  const diff = previewPlanUpdate(fourDatePlan, [moved, existing], {
    ...fourDateInput,
    startDate: '2026-08-05',
    scheduleEnd: { kind: 'count', count: 1 }
  }, '2026-08-03')

  assert.deepEqual(diff.data.preserved.map((item) => item.occurrenceId), [moved.occurrenceId])
  assert.deepEqual(diff.data.cancelled.map((item) => item.occurrenceId), [existing.occurrenceId])
  assert.deepEqual(diff.data.added, [])
})

test('selects the same rescheduled duplicate regardless of occurrence storage order', () => {
  const fourDateInput = {
    ...planInput,
    startDate: '2026-08-04',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'count', count: 4 }
  }
  const fourDatePlan = createTreatmentPlan(fourDateInput, {
    now: 1000, planId: 'tpl_20260804_permutation01'
  }).data
  const occurrences = ['2026-08-04', '2026-08-05', '2026-08-06', '2026-08-07']
    .map((date, index) => createOccurrence(fourDatePlan, index + 1, date, { now: 1000 }).data)
  occurrences[3] = rescheduleOccurrence(occurrences[3], '2026-08-05', 2000).data
  const nextInput = {
    ...fourDateInput,
    startDate: '2026-08-05',
    scheduleEnd: { kind: 'count', count: 1 }
  }

  for (const permutation of [
    occurrences,
    [occurrences[3], occurrences[0], occurrences[1], occurrences[2]]
  ]) {
    const diff = previewPlanUpdate(fourDatePlan, permutation, nextInput, '2026-08-03')

    assert.deepEqual(diff.data.preserved.map((item) => item.sequence), [4])
    assert.deepEqual(diff.data.cancelled.map((item) => item.sequence).sort((left, right) => left - right), [1, 2, 3])
    assert.deepEqual(diff.data.added, [])
  }
})

test('allows only documented plan status transitions and never reopens an archive', () => {
  const paused = changePlanStatus(plan(), 'paused', 2000).data
  const active = changePlanStatus(paused, 'active', 3000).data
  const archived = changePlanStatus(active, 'archived', 4000).data

  assert.equal(paused.status, 'paused')
  assert.equal(active.status, 'active')
  assert.equal(archived.status, 'archived')
  assert.equal(changePlanStatus(archived, 'active', 5000).error.code, 'INVALID_STATUS_TRANSITION')
  assert.equal(changePlanStatus(plan(), 'completed', 2000).data.status, 'completed')
})

test('protects completed occurrences and only allows valid state changes', () => {
  const pending = occurrence()
  const completed = changeOccurrenceState(pending, 'completed', 2000, {
    actualDate: '2026-08-22',
    completedEventId: eventIdForOccurrence(pending.occurrenceId),
    completionSource: 'today'
  }).data

  assert.equal(completed.state, 'completed')
  assert.equal(completed.actualDate, '2026-08-22')
  assert.equal(rescheduleOccurrence(completed, '2026-08-23', 3000).error.code, 'OCCURRENCE_TERMINAL')
  assert.equal(changeOccurrenceState(completed, 'pending', 3000).error.code, 'INVALID_OCCURRENCE_TRANSITION')
  assert.equal(changeOccurrenceState(pending, 'completed', 2000).error.code, 'COMPLETION_DETAILS_REQUIRED')
})

test('requires a completed occurrence to reference its own deterministic event id', () => {
  const pending = occurrence()
  const wrongEventId = eventIdForOccurrence(occurrence({ sequence: 2 }).occurrenceId)
  const completed = changeOccurrenceState(pending, 'completed', 2000, {
    actualDate: '2026-08-22',
    completedEventId: eventIdForOccurrence(pending.occurrenceId),
    completionSource: 'today'
  }).data

  assert.equal(changeOccurrenceState(pending, 'completed', 2000, {
    actualDate: '2026-08-22', completedEventId: wrongEventId, completionSource: 'today'
  }).error.code, 'COMPLETION_DETAILS_REQUIRED')
  assert.equal(isStoredTreatmentOccurrence({ ...completed, completedEventId: wrongEventId }), false)
})
