const test = require('node:test')
const assert = require('node:assert/strict')

const {
  completeTreatmentOccurrence,
  backfillTreatmentOccurrences,
  reconcileTreatmentCompletions
} = require('../../miniprogram/services/treatment-plan-completion')
const { eventIdForOccurrence } = require('../../miniprogram/domain/treatment-plan')

const NOW = new Date(2026, 7, 4, 8, 15).getTime()
const OCCURRENCE_ID = 'toc_tpl_plan00001_0001'
const PLAN = {
  planId: 'tpl_plan00001',
  title: '用户输入的方案名称',
  stageId: 'radio-chemo-adjuvant'
}

function occurrence(occurrenceId = OCCURRENCE_ID, overrides = {}) {
  return {
    occurrenceId,
    planId: PLAN.planId,
    scheduledDate: '2026-08-04',
    state: 'pending',
    revision: 1,
    ...overrides
  }
}

function success(data) {
  return { ok: true, data }
}

function failure(code) {
  return { ok: false, error: { code } }
}

function dependencies(options = {}) {
  const healthCalls = []
  const planCalls = { completeOccurrence: [] }
  const savedEvents = new Map()
  const occurrences = new Map([
    [OCCURRENCE_ID, occurrence(OCCURRENCE_ID, options.initialOccurrenceOverrides || {})],
    ['toc_tpl_plan00001_0002', occurrence('toc_tpl_plan00001_0002', { scheduledDate: '2026-07-22' })]
  ])
  if (options.existingEvent || options.existingEventRecord) {
    const eventId = options.existingEvent || options.existingEventRecord.eventId
    savedEvents.set(eventId, options.existingEventRecord || {
      eventId,
      eventType: 'treatment',
      localDate: '2026-08-04',
      deletedAt: null
    })
  }

  const result = {
    treatmentPlans: {
      async getOccurrence(occurrenceId) {
        return occurrences.has(occurrenceId) ? success(occurrences.get(occurrenceId)) : failure('NOT_FOUND')
      },
      async getPlan(planId) {
        return planId === PLAN.planId ? success(PLAN) : failure('NOT_FOUND')
      },
      async completeOccurrence(occurrenceId, actualDate, eventId, completionSource, revision) {
        planCalls.completeOccurrence.push({ occurrenceId, actualDate, eventId, completionSource, revision })
        if (options.failOccurrenceWrite || (options.failIds || []).includes(occurrenceId)) return failure('STORAGE_WRITE_FAILED')
        const current = occurrences.get(occurrenceId)
        if (options.revisionConflictEventId) {
          occurrences.set(occurrenceId, {
            ...current,
            state: 'completed',
            actualDate: options.revisionConflictActualDate || actualDate,
            completedEventId: options.revisionConflictEventId,
            completionSource,
            revision: revision + 1
          })
          return failure('REVISION_CONFLICT')
        }
        occurrences.set(occurrenceId, {
          ...current,
          state: 'completed',
          actualDate,
          completedEventId: eventId,
          completionSource,
          revision: revision + 1
        })
        return success(occurrences.get(occurrenceId))
      }
    },
    healthEvents: {
      async getHealthEvent(eventId, getOptions = {}) {
        const found = savedEvents.get(eventId)
        return found ? success(found) : failure('NOT_FOUND')
      },
      async createHealthEvent(input, createOptions) {
        healthCalls.push({ input, options: createOptions })
        const existing = savedEvents.get(createOptions.eventId)
        if (existing) return success(existing)
        const event = options.createdEventRecord || { ...input, eventId: createOptions.eventId, deletedAt: null }
        savedEvents.set(event.eventId, event)
        return success(event)
      },
      async restoreHealthEvent(eventId, input) {
        const existing = savedEvents.get(eventId)
        if (!existing || existing.deletedAt === null) return failure('NOT_FOUND')
        const restored = { ...existing, ...input, eventId, deletedAt: null, revision: existing.revision + 1 }
        savedEvents.set(eventId, restored)
        healthCalls.push({ input, options: { eventId, restored: true } })
        return success(restored)
      }
    },
    pet: {
      async registerPetRecord() {
        result.petRegistrationCount += 1
        return options.failPetWrite ? failure('STORAGE_WRITE_FAILED') : success({})
      }
    },
    now: () => NOW,
    healthCalls,
    planCalls,
    savedEvents
  }
  result.petRegistrationCount = 0
  return result
}

test('writes one deterministic treatment event before completing the occurrence', async () => {
  const deps = dependencies()
  const result = await completeTreatmentOccurrence({
    occurrenceId: OCCURRENCE_ID,
    actualDate: '2026-08-04',
    completionSource: 'today'
  }, deps)

  assert.equal(result.ok, true)
  assert.equal(deps.healthCalls[0].options.eventId, eventIdForOccurrence(OCCURRENCE_ID))
  assert.equal(deps.healthCalls[0].input.eventType, 'treatment')
  assert.equal(deps.healthCalls[0].input.items[0].labelSnapshot, PLAN.title)
  assert.equal(deps.healthCalls[0].input.localTime, '08:15')
  assert.equal(deps.planCalls.completeOccurrence[0].eventId, deps.healthCalls[0].options.eventId)
})

test('returns eventSaved when occurrence update fails and retry creates no duplicate', async () => {
  const input = { occurrenceId: OCCURRENCE_ID, actualDate: '2026-08-04', completionSource: 'today' }
  const firstDeps = dependencies({ failOccurrenceWrite: true })
  const first = await completeTreatmentOccurrence(input, firstDeps)
  assert.equal(first.ok, false)
  assert.equal(first.data.eventSaved, true)

  const retryDeps = dependencies({ existingEvent: first.data.eventId })
  const second = await completeTreatmentOccurrence(input, retryDeps)
  assert.equal(second.ok, true)
  assert.equal(firstDeps.healthCalls.length + retryDeps.healthCalls.length, 1)
})

test('an already completed occurrence is idempotent only for its deterministic event and exact actual date', async () => {
  const eventId = eventIdForOccurrence(OCCURRENCE_ID)
  const exact = dependencies({
    existingEvent: eventId,
    initialOccurrenceOverrides: {
      state: 'completed',
      actualDate: '2026-08-04',
      completedEventId: eventId,
      completionSource: 'today'
    }
  })
  const exactResult = await completeTreatmentOccurrence({
    occurrenceId: OCCURRENCE_ID,
    actualDate: '2026-08-04',
    completionSource: 'today'
  }, exact)
  assert.equal(exactResult.ok, true)
  assert.equal(exact.healthCalls.length, 0)
  assert.equal(exact.petRegistrationCount, 0)

  const mismatched = dependencies({
    initialOccurrenceOverrides: {
      state: 'completed',
      actualDate: '2026-08-03',
      completedEventId: eventId,
      completionSource: 'history-backfill'
    }
  })
  const mismatchedResult = await completeTreatmentOccurrence({
    occurrenceId: OCCURRENCE_ID,
    actualDate: '2026-08-04',
    completionSource: 'history-backfill'
  }, mismatched)
  assert.equal(mismatchedResult.ok, false)
  assert.equal(mismatchedResult.error.code, 'OCCURRENCE_COMPLETION_CONFLICT')
  assert.equal(mismatched.healthCalls.length, 0)
  assert.equal(mismatched.planCalls.completeOccurrence.length, 0)
  assert.equal(mismatched.petRegistrationCount, 0)
})

test('repairs a completed occurrence whose deterministic health record was deleted without rewriting occurrence history', async () => {
  const eventId = eventIdForOccurrence(OCCURRENCE_ID)
  const deps = dependencies({
    existingEventRecord: {
      eventId, eventType: 'treatment', localDate: '2026-08-04', deletedAt: NOW,
      revision: 2
    },
    initialOccurrenceOverrides: {
      state: 'completed', actualDate: '2026-08-04', completedEventId: eventId, completionSource: 'today'
    }
  })

  const result = await completeTreatmentOccurrence({
    occurrenceId: OCCURRENCE_ID, actualDate: '2026-08-04', completionSource: 'today'
  }, deps)

  assert.equal(result.ok, true)
  assert.equal(result.data.eventId, eventId)
  assert.equal(deps.savedEvents.get(eventId).deletedAt, null)
  assert.equal(deps.planCalls.completeOccurrence.length, 0)
})

test('completed occurrence repair refuses an active deterministic record with the wrong type or actual date', async () => {
  const eventId = eventIdForOccurrence(OCCURRENCE_ID)
  for (const eventPatch of [{ eventType: 'medication' }, { localDate: '2026-08-03' }]) {
    const deps = dependencies({
      existingEventRecord: { eventId, eventType: 'treatment', localDate: '2026-08-04', deletedAt: null, ...eventPatch },
      initialOccurrenceOverrides: {
        state: 'completed', actualDate: '2026-08-04', completedEventId: eventId, completionSource: 'today'
      }
    })
    const result = await completeTreatmentOccurrence({
      occurrenceId: OCCURRENCE_ID, actualDate: '2026-08-04', completionSource: 'today'
    }, deps)
    assert.equal(result.ok, false)
    assert.equal(result.error.code, 'EVENT_CONFLICT')
    assert.equal(deps.planCalls.completeOccurrence.length, 0)
  }
})

test('backfill keeps successful rows and reports failed dates for retry', async () => {
  const result = await backfillTreatmentOccurrences({
    entries: [
      { occurrenceId: OCCURRENCE_ID, actualDate: '2026-07-01' },
      { occurrenceId: 'toc_tpl_plan00001_0002', actualDate: '2026-07-22' }
    ]
  }, dependencies({ failIds: ['toc_tpl_plan00001_0002'] }))

  assert.deepEqual(result.data.completedIds, [OCCURRENCE_ID])
  assert.deepEqual(result.data.failedIds, ['toc_tpl_plan00001_0002'])
  assert.deepEqual(result.data.failedDates, ['2026-07-22'])
})

test('keeps a pet growth persistence failure non-blocking after the health event is saved', async () => {
  const result = await completeTreatmentOccurrence({
    occurrenceId: OCCURRENCE_ID,
    actualDate: '2026-08-04',
    completionSource: 'today'
  }, dependencies({ failPetWrite: true }))

  assert.equal(result.ok, true)
  assert.equal(result.data.eventSaved, true)
  assert.equal(result.data.petRegistered, false)
})

test('uses local noon for a historical treatment record', async () => {
  const deps = dependencies()
  const result = await completeTreatmentOccurrence({
    occurrenceId: OCCURRENCE_ID,
    actualDate: '2026-08-03',
    completionSource: 'history-backfill'
  }, deps)

  assert.equal(result.ok, true)
  assert.equal(deps.healthCalls[0].input.localTime, '12:00')
})

test('rejects a reused deterministic event that is inactive, incompatible, malformed, or future dated', async () => {
  const eventId = eventIdForOccurrence(OCCURRENCE_ID)
  const unsafeEvents = [
    { eventId, eventType: 'treatment', localDate: '2026-08-04', deletedAt: NOW },
    { eventId, eventType: 'medication', localDate: '2026-08-04', deletedAt: null },
    { eventId, eventType: 'treatment', localDate: 'invalid', deletedAt: null },
    { eventId, eventType: 'treatment', localDate: '2026-08-03', deletedAt: null },
    { eventId, eventType: 'treatment', localDate: '2026-08-05', deletedAt: null }
  ]

  for (const existingEventRecord of unsafeEvents) {
    const deps = dependencies({ existingEventRecord })
    const result = await completeTreatmentOccurrence({
      occurrenceId: OCCURRENCE_ID,
      actualDate: '2026-08-04',
      completionSource: 'today'
    }, deps)

    assert.equal(result.ok, false)
    assert.equal(result.error.code, 'EVENT_CONFLICT')
    assert.equal(deps.healthCalls.length, 0)
    assert.equal(deps.planCalls.completeOccurrence.length, 0)
    assert.equal(deps.petRegistrationCount, 0)
  }
})

test('resolves a revision conflict only when the reread occurrence completed with the same event id', async () => {
  const eventId = eventIdForOccurrence(OCCURRENCE_ID)
  const deps = dependencies({ revisionConflictEventId: eventId })
  const result = await completeTreatmentOccurrence({
    occurrenceId: OCCURRENCE_ID,
    actualDate: '2026-08-04',
    completionSource: 'today'
  }, deps)

  assert.equal(result.ok, true)
  assert.equal(result.data.occurrenceCompleted, true)
  assert.equal(deps.planCalls.completeOccurrence.length, 1)
  assert.equal(deps.petRegistrationCount, 1)
})

test('revision-conflict reread rejects the same deterministic event recorded on a different actual date', async () => {
  const eventId = eventIdForOccurrence(OCCURRENCE_ID)
  const deps = dependencies({
    revisionConflictEventId: eventId,
    revisionConflictActualDate: '2026-08-03'
  })
  const result = await completeTreatmentOccurrence({
    occurrenceId: OCCURRENCE_ID,
    actualDate: '2026-08-04',
    completionSource: 'today'
  }, deps)

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'OCCURRENCE_COMPLETION_CONFLICT')
  assert.equal(result.data.eventSaved, true)
  assert.equal(result.data.occurrenceCompleted, false)
})

test('backfill retains an already completed occurrence requested for another date as a failed retry row', async () => {
  const eventId = eventIdForOccurrence(OCCURRENCE_ID)
  const result = await backfillTreatmentOccurrences({
    entries: [{ occurrenceId: OCCURRENCE_ID, actualDate: '2026-08-04' }]
  }, dependencies({
    initialOccurrenceOverrides: {
      state: 'completed',
      actualDate: '2026-08-03',
      completedEventId: eventId,
      completionSource: 'history-backfill'
    }
  }))

  assert.deepEqual(result.data.completedIds, [])
  assert.deepEqual(result.data.failedIds, [OCCURRENCE_ID])
  assert.deepEqual(result.data.failedDates, ['2026-08-04'])
})

test('rejects an unsafe deterministic event returned by a racing create operation', async () => {
  const eventId = eventIdForOccurrence(OCCURRENCE_ID)
  const deps = dependencies({
    createdEventRecord: { eventId, eventType: 'medication', localDate: '2026-08-04', deletedAt: null }
  })
  const result = await completeTreatmentOccurrence({
    occurrenceId: OCCURRENCE_ID,
    actualDate: '2026-08-04',
    completionSource: 'today'
  }, deps)

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'EVENT_CONFLICT')
  assert.equal(deps.planCalls.completeOccurrence.length, 0)
  assert.equal(deps.petRegistrationCount, 0)
})

test('rejects a date-mismatched deterministic event returned by a racing create operation', async () => {
  const eventId = eventIdForOccurrence(OCCURRENCE_ID)
  const deps = dependencies({
    createdEventRecord: { eventId, eventType: 'treatment', localDate: '2026-08-03', deletedAt: null }
  })
  const result = await completeTreatmentOccurrence({
    occurrenceId: OCCURRENCE_ID,
    actualDate: '2026-08-04',
    completionSource: 'today'
  }, deps)

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'EVENT_CONFLICT')
  assert.equal(deps.planCalls.completeOccurrence.length, 0)
  assert.equal(deps.petRegistrationCount, 0)
})

test('preserves a revision conflict when the reread occurrence has a different event id', async () => {
  const deps = dependencies({ revisionConflictEventId: 'evt_plan_00000000000000000000000000000000' })
  const result = await completeTreatmentOccurrence({
    occurrenceId: OCCURRENCE_ID,
    actualDate: '2026-08-04',
    completionSource: 'today'
  }, deps)

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'REVISION_CONFLICT')
  assert.equal(deps.petRegistrationCount, 1)
})

test('reconciliation passes only active deterministic treatment records to the plan repository', async () => {
  const reconciled = []
  const result = await reconcileTreatmentCompletions({
    healthEvents: {
      async listHealthEvents() {
        return success([
          { eventId: eventIdForOccurrence(OCCURRENCE_ID), eventType: 'treatment', localDate: '2026-08-04', deletedAt: null },
          { eventId: 'evt_20260804_a123456789', eventType: 'treatment', localDate: '2026-08-04', deletedAt: null },
          { eventId: eventIdForOccurrence('toc_tpl_plan00001_0002'), eventType: 'treatment', localDate: '2026-08-04', deletedAt: NOW }
        ])
      }
    },
    treatmentPlans: {
      async reconcileCompletedEvents(events) {
        reconciled.push(...events)
        return success({ completedIds: [OCCURRENCE_ID] })
      }
    }
  })

  assert.equal(result.ok, true)
  assert.deepEqual(reconciled.map((event) => event.eventId), [eventIdForOccurrence(OCCURRENCE_ID)])
})
