const test = require('node:test')
const assert = require('node:assert/strict')

const {
  createTreatmentCalendarController,
  createTreatmentCalendarPageDefinition
} = require('../../miniprogram/pages/treatment-calendar/treatment-calendar')
const { eventIdForOccurrence } = require('../../miniprogram/domain/treatment-plan')
const { createLocalTreatmentPlanRepository } = require('../../miniprogram/repositories/local-treatment-plan-repository')

function completeJourneyRepository() {
  return {
    getProfile: async () => ({
      ok: true,
      data: {
        stageId: 'radio-chemo-adjuvant',
        consent: { accepted: true, version: 'v1', updatedAt: 1 }
      }
    })
  }
}

function emptyReminderRepository() {
  return { listReminders: async () => ({ ok: true, data: [] }) }
}

function pageFor(definition, patch = {}) {
  return {
    data: Object.assign(JSON.parse(JSON.stringify(definition.data)), patch),
    setData(next, callback) {
      Object.assign(this.data, next)
      if (typeof callback === 'function') callback()
    }
  }
}

function realTreatmentPlanRepository() {
  const values = new Map([
    ['canoe:v1:consent', { accepted: true, version: 'v1', updatedAt: 1 }]
  ])
  return createLocalTreatmentPlanRepository({
    storage: {
      get: (key) => values.get(key),
      set: (key, value) => values.set(key, value),
      remove: (key) => values.delete(key)
    },
    now: () => new Date(2026, 7, 4, 9).getTime(),
    randomText: () => 'calendar01'
  })
}

function explicitPlanInput(dates) {
  return {
    stageId: 'radio-chemo-adjuvant',
    treatmentType: 'chemotherapy',
    title: '医院治疗安排',
    planStateAtCreation: 'in-progress',
    startDate: dates[0],
    scheduleRule: { kind: 'explicit-dates', dates },
    scheduleEnd: { kind: 'count', count: dates.length }
  }
}

async function createPlanWithCompletedHistory(repository) {
  const created = await repository.createPlan(
    explicitPlanInput(['2026-07-01', '2026-07-02', '2026-08-04']),
    { today: '2026-08-04' }
  )
  const history = (await repository.listOccurrences({
    planId: created.data.plan.planId,
    toDate: '2026-08-03',
    today: '2026-08-04'
  })).data
  for (const occurrence of history) {
    await repository.completeOccurrence(
      occurrence.occurrenceId,
      occurrence.scheduledDate,
      undefined,
      'history-backfill',
      occurrence.revision
    )
  }
  return created.data.plan
}

async function completeTodayThroughCalendar(repository, plan) {
  const today = '2026-08-04'
  const current = (await repository.listOccurrences({
    planId: plan.planId,
    includeInactive: true,
    today
  })).data.find((item) => item.scheduledDate === today && item.state === 'pending')
  let completedEvent = null
  const definition = createTreatmentCalendarPageDefinition({
    getTreatmentPlanRepository: () => repository,
    completeTreatmentOccurrence: async ({ occurrenceId }) => {
      const occurrence = (await repository.getOccurrence(occurrenceId)).data
      const eventId = eventIdForOccurrence(occurrenceId)
      const completed = await repository.completeOccurrence(
        occurrenceId,
        today,
        eventId,
        'today',
        occurrence.revision
      )
      completedEvent = { eventId, eventType: 'treatment', localDate: today, deletedAt: null }
      return completed.ok
        ? { ok: true, data: { eventId, eventSaved: true, occurrenceCompleted: true } }
        : completed
    },
    now: () => new Date(2026, 7, 4, 9).getTime()
  })
  const page = pageFor(definition, {
    selectedDate: today,
    today,
    plans: [plan],
    occurrences: [current],
    petFollow: { nickname: '小舟', reducedMotion: false }
  })
  page.loadCalendar = async () => {
    const plans = (await repository.listPlans({ includeInactive: true })).data
    const occurrences = (await repository.listOccurrences({
      planId: plan.planId,
      includeInactive: true,
      today
    })).data
    page.setData({ plans, occurrences, events: completedEvent ? [completedEvent] : [] })
    return { ok: true, data: { planDataState: 'ready' } }
  }

  await definition.onConfirmOccurrence.call(page, {
    currentTarget: { dataset: { occurrenceId: current.occurrenceId } }
  })
  return page
}

function unifiedCalendarRepositories(options = {}) {
  const localDate = '2026-08-10'
  const occurredAt = new Date(2026, 7, 10, 8).getTime()
  const events = options.events || [{
    eventId: 'evt_20260810_health1234', eventType: 'examination', localDate, localTime: '08:00',
    occurredAt, deletedAt: null, items: [{ labelSnapshot: '检查' }], details: { hospital: '', resultSummary: '' }, note: ''
  }]
  const reminders = [{
    reminderId: 'rmd_20260810_manual123', eventType: 'medication', localDate, localTime: '09:00',
    scheduledAt: new Date(2026, 7, 10, 9).getTime(), status: 'active', deletedAt: null,
    labelSnapshot: '手工安排', details: { doseValue: '', doseUnit: '', route: '' }, note: ''
  }]
  const plan = { planId: 'tpl_plan00001', title: '本机方案名', status: 'active' }
  const occurrence = {
    occurrenceId: 'toc_tpl_plan00001_0001', planId: plan.planId, sequence: 1,
    scheduledDate: localDate, actualDate: null, state: 'pending', completedEventId: null, revision: 1
  }
  return {
    healthRepository: {
      migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
      listHealthEvents: async () => ({ ok: true, data: events })
    },
    reminderRepository: { listReminders: async () => ({ ok: true, data: reminders }) },
    treatmentPlanRepository: {
      reconcileCompletedEvents: async () => options.reconcileFailure
        ? ({ ok: false, error: { code: 'STORAGE_READ_FAILED', message: '方案同步暂时不可用。' } })
        : ({ ok: true, data: { completedIds: [] } }),
      listPlans: async () => options.planFailure
        ? ({ ok: false, error: { code: 'STORAGE_READ_FAILED', message: '方案暂时不可用。' } })
        : ({ ok: true, data: [plan] }),
      listOccurrences: async () => ({ ok: true, data: [occurrence] })
    }
  }
}

test('calendar merges health events, manual reminders and plan occurrences once', async () => {
  const repositories = unifiedCalendarRepositories()
  const result = await createTreatmentCalendarController({
    journeyRepository: completeJourneyRepository(),
    ...repositories,
    now: () => new Date(2026, 7, 10, 7).getTime()
  }).load('2026-08-10')

  assert.equal(result.ok, true)
  assert.deepEqual(result.data.dayItems.map((item) => item.sourceKind), [
    'health-event', 'manual-reminder', 'treatment-plan'
  ])
  assert.equal(new Set(result.data.dayItems.map((item) => item.itemId)).size, result.data.dayItems.length)
  assert.deepEqual(result.data.days.find((item) => item.localDate === '2026-08-10').eventTypes, [
    'medication', 'examination', 'treatment'
  ])
})

test('calendar validates mode before care data and legacy missing mode remains care', async () => {
  let downstreamReads = 0
  const healthRepository = {
    migrateLegacyJourneyRecords: async () => { downstreamReads += 1; return { ok: true, data: { migrated: 0 } } },
    listHealthEvents: async () => { downstreamReads += 1; return { ok: true, data: [] } }
  }
  for (const modeResult of [
    { ok: false, error: { code: 'STORAGE_READ_FAILED', message: 'mode unreadable' } },
    { ok: true, data: 'unexpected-mode' }
  ]) {
    const result = await createTreatmentCalendarController({
      journeyRepository: {
        ...completeJourneyRepository(),
        getExperienceMode: async () => modeResult
      },
      healthRepository
    }).load('2026-08-10')
    assert.equal(result.ok, false)
  }
  assert.equal(downstreamReads, 0)

  const legacy = await createTreatmentCalendarController({
    journeyRepository: {
      ...completeJourneyRepository(),
      getExperienceMode: async () => ({ ok: true, data: undefined })
    },
    healthRepository,
    now: () => new Date(2026, 7, 10, 9).getTime()
  }).load('2026-08-10')
  assert.equal(legacy.ok, true)
  assert.equal(legacy.data.experienceMode, 'care-journey')
})

test('calendar primary navigation uses resolver routes and keeps record selected', () => {
  const routes = []
  const definition = createTreatmentCalendarPageDefinition({
    navigateTo: ({ url }) => routes.push(['navigateTo', url]),
    reLaunch: ({ url }) => routes.push(['reLaunch', url])
  })
  const page = pageFor(definition, { experienceMode: 'care-journey' })

  for (const id of ['journey', 'record', 'companion', 'profile', 'unknown']) {
    definition.onNavSelect.call(page, { detail: { id } })
  }

  assert.deepEqual(routes, [
    ['reLaunch', '/pages/journey/journey'],
    ['reLaunch', '/pages/companion/companion'],
    ['reLaunch', '/pages/profile/profile']
  ])
  const fs = require('node:fs')
  const path = require('node:path')
  const template = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/treatment-calendar/treatment-calendar.wxml'), 'utf8')
  assert.match(template, /<bottom-nav[^>]*active="record"[^>]*mode="\{\{experienceMode\}\}"/)
  assert.match(template, /<bottom-nav[^>]*wx:if="\{\{experienceMode && viewState === 'ready'\}\}"/)
})

test('calendar keeps existing records and reminders when treatment plans cannot load or reconcile', async () => {
  for (const failureMode of ['planFailure', 'reconcileFailure']) {
    const result = await createTreatmentCalendarController({
      journeyRepository: completeJourneyRepository(),
      ...unifiedCalendarRepositories({ [failureMode]: true }),
      now: () => new Date(2026, 7, 10, 7).getTime()
    }).load('2026-08-10')

    assert.equal(result.ok, true)
    assert.deepEqual(result.data.dayItems.map((item) => item.sourceKind), ['health-event', 'manual-reminder'])
    assert.equal(typeof result.data.planWarning, 'string')
    assert.notEqual(result.data.planWarning.trim(), '')
  }
})

test('calendar contains thrown reconciliation failures and keeps non-plan data visible', async () => {
  const result = await createTreatmentCalendarController({
    journeyRepository: completeJourneyRepository(),
    ...unifiedCalendarRepositories(),
    reconcileTreatmentCompletions: async () => { throw new Error('boom') },
    now: () => new Date(2026, 7, 10, 7).getTime()
  }).load('2026-08-10')

  assert.equal(result.ok, true)
  assert.deepEqual(result.data.dayItems.map((item) => item.sourceKind), ['health-event', 'manual-reminder'])
  assert.match(result.data.planWarning, /同步|查看/)
  assert.equal(result.data.planDataState, 'degraded')
})

test('calendar materializes occurrences for the displayed 42-day grid bounds', async () => {
  const calls = []
  const occurrence = {
    occurrenceId: 'toc_tpl_longplan01_0335', planId: 'tpl_longplan01', sequence: 335,
    scheduledDate: '2026-12-31', actualDate: null, state: 'pending', completedEventId: null, revision: 1
  }
  const result = await createTreatmentCalendarController({
    journeyRepository: completeJourneyRepository(),
    healthRepository: {
      migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
      listHealthEvents: async () => ({ ok: true, data: [] })
    },
    reminderRepository: emptyReminderRepository(),
    treatmentPlanRepository: {
      reconcileCompletedEvents: async () => ({ ok: true, data: { completedIds: [] } }),
      listPlans: async () => ({ ok: true, data: [{ planId: 'tpl_longplan01', title: '长期方案', status: 'active' }] }),
      listOccurrences: async (options) => {
        calls.push(options)
        return { ok: true, data: options.fromDate <= occurrence.scheduledDate && options.toDate >= occurrence.scheduledDate ? [occurrence] : [] }
      }
    },
    now: () => new Date(2026, 7, 4, 9).getTime()
  }).load('2026-12-15')

  assert.deepEqual(calls[0], { fromDate: '2026-11-30', toDate: '2027-01-10', today: '2026-08-04', includeInactive: true })
  assert.ok(result.data.items.some((item) => item.sourceId === occurrence.occurrenceId))
  assert.ok(result.data.days.find((day) => day.localDate === '2026-12-31').eventTypes.includes('treatment'))
})

test('confirming one occurrence disables duplicate taps and requests feedback after explicit convergence', async () => {
  let resolveCompletion
  const completionCalls = []
  const definition = createTreatmentCalendarPageDefinition({
    completeTreatmentOccurrence: async (input) => {
      completionCalls.push(input)
      return new Promise((resolve) => { resolveCompletion = resolve })
    },
    now: () => new Date(2026, 7, 10, 9).getTime()
  })
  const page = pageFor(definition, {
    selectedDate: '2026-08-10',
    today: '2026-08-10',
    occurrences: [{ occurrenceId: 'toc_tpl_plan00001_0001', scheduledDate: '2026-08-10', state: 'pending' }]
  })
  const eventId = eventIdForOccurrence('toc_tpl_plan00001_0001')
  page.loadCalendar = async () => {
    page.setData({
      events: [{ eventId, eventType: 'treatment', localDate: '2026-08-10', deletedAt: null }],
      occurrences: [{ occurrenceId: 'toc_tpl_plan00001_0001', state: 'completed', actualDate: '2026-08-10', completedEventId: eventId }]
    })
    return { ok: true, data: { planDataState: 'ready' } }
  }

  const first = definition.onConfirmOccurrence.call(page, {
    currentTarget: { dataset: { occurrenceId: 'toc_tpl_plan00001_0001' } }
  })
  const second = definition.onConfirmOccurrence.call(page, {
    currentTarget: { dataset: { occurrenceId: 'toc_tpl_plan00001_0001' } }
  })
  assert.equal(completionCalls.length, 1)
  assert.equal(page.data.pendingOccurrenceId, 'toc_tpl_plan00001_0001')
  resolveCompletion({ ok: true, data: { eventId, eventSaved: true, occurrenceCompleted: true } })
  await Promise.all([first, second])

  assert.equal(page.data.pendingOccurrenceId, '')
  assert.equal(page.data.petFollow.occurrenceId, 'toc_tpl_plan00001_0001')
  assert.match(page.data.petFollow.copy, /记录好了/)
})

test('a partially saved completion shows feedback only when successful reload confirms explicit convergence', async () => {
  const occurrenceId = 'toc_tpl_plan00001_0001'
  const eventId = eventIdForOccurrence(occurrenceId)
  const definition = createTreatmentCalendarPageDefinition({
    completeTreatmentOccurrence: async () => ({
      ok: false,
      error: { code: 'STORAGE_WRITE_FAILED', message: '安排状态暂时没有更新。' },
      data: { eventId, eventSaved: true, occurrenceCompleted: false }
    }),
    now: () => new Date(2026, 7, 10, 9).getTime()
  })
  const converged = pageFor(definition, {
    selectedDate: '2026-08-10', today: '2026-08-10',
    occurrences: [{ occurrenceId, scheduledDate: '2026-08-10', state: 'pending' }]
  })
  converged.loadCalendar = async () => {
    converged.setData({
      events: [{ eventId, eventType: 'treatment', localDate: '2026-08-10', deletedAt: null }],
      occurrences: [{ occurrenceId, state: 'completed', actualDate: '2026-08-10', completedEventId: eventId }]
    })
    return { ok: true, data: { planDataState: 'ready' } }
  }
  await definition.onConfirmOccurrence.call(converged, {
    currentTarget: { dataset: { occurrenceId } }
  })
  assert.equal(converged.data.petFollow.occurrenceId, occurrenceId)

  const pending = pageFor(definition, {
    selectedDate: '2026-08-10', today: '2026-08-10',
    occurrences: [{ occurrenceId, scheduledDate: '2026-08-10', state: 'pending' }]
  })
  pending.loadCalendar = async () => ({ ok: true, data: { planDataState: 'degraded' } })
  await definition.onConfirmOccurrence.call(pending, {
    currentTarget: { dataset: { occurrenceId } }
  })
  assert.equal(pending.data.petFollow, null)
  assert.match(pending.data.actionError, /已经保存|继续修复/)
})

test('completion feedback rejects an edited deterministic event with the wrong type or actual date', async () => {
  const occurrenceId = 'toc_tpl_plan00001_0001'
  const eventId = eventIdForOccurrence(occurrenceId)
  for (const eventPatch of [{ eventType: 'medication' }, { localDate: '2026-08-09' }]) {
    const definition = createTreatmentCalendarPageDefinition({
      completeTreatmentOccurrence: async () => ({ ok: true, data: { eventId, eventSaved: true, occurrenceCompleted: true } }),
      now: () => new Date(2026, 7, 10, 9).getTime()
    })
    const page = pageFor(definition, {
      selectedDate: '2026-08-10', today: '2026-08-10',
      occurrences: [{ occurrenceId, scheduledDate: '2026-08-10', state: 'pending' }]
    })
    page.loadCalendar = async () => {
      page.setData({
        events: [{ eventId, eventType: 'treatment', localDate: '2026-08-10', deletedAt: null, ...eventPatch }],
        occurrences: [{ occurrenceId, state: 'completed', actualDate: '2026-08-10', completedEventId: eventId }]
      })
      return { ok: true, data: { planDataState: 'ready' } }
    }

    await definition.onConfirmOccurrence.call(page, { currentTarget: { dataset: { occurrenceId } } })
    assert.equal(page.data.celebration, null)
    assert.equal(page.data.petFollow, null)
    assert.match(page.data.actionError, /保存|修复/)
  }
})

test('current completion renders before acknowledgement and cannot replay after dismiss or acknowledgement failure', async () => {
  const occurrenceId = 'toc_tpl_plan00001_0002'
  const eventId = eventIdForOccurrence(occurrenceId)
  const marks = []
  let page
  let celebrationRendered = false
  const treatmentPlanRepository = {
    listOccurrences: async () => ({ ok: true, data: [
      { occurrenceId: 'toc_tpl_plan00001_0001', planId: 'tpl_plan00001', plannedDate: '2026-08-03', scheduledDate: '2026-08-03', state: 'completed', completionSource: 'today' },
      { occurrenceId, planId: 'tpl_plan00001', plannedDate: '2026-08-10', scheduledDate: '2026-08-10', state: 'completed', completionSource: 'today' },
      { occurrenceId: 'toc_tpl_plan00001_0003', planId: 'tpl_plan00001', plannedDate: '2026-08-17', scheduledDate: '2026-08-17', state: 'pending', completionSource: null },
      { occurrenceId: 'toc_tpl_plan00001_0004', planId: 'tpl_plan00001', plannedDate: '2026-08-24', scheduledDate: '2026-08-24', state: 'pending', completionSource: null },
      { occurrenceId: 'toc_tpl_plan00001_0005', planId: 'tpl_plan00001', plannedDate: '2026-08-31', scheduledDate: '2026-08-31', state: 'pending', completionSource: null }
    ] }),
    getCelebrationState: async () => ({ ok: true, data: ['first'] }),
    markCelebrated: async (planId, key) => {
      marks.push({ planId, key, rendered: celebrationRendered })
      return { ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: '保存失败' } }
    }
  }
  const definition = createTreatmentCalendarPageDefinition({
    getTreatmentPlanRepository: () => treatmentPlanRepository,
    completeTreatmentOccurrence: async () => ({ ok: true, data: { eventId, eventSaved: true, occurrenceCompleted: true } }),
    now: () => new Date(2026, 7, 10, 9).getTime()
  })
  page = pageFor(definition, {
    selectedDate: '2026-08-10', today: '2026-08-10',
    plans: [{
      planId: 'tpl_plan00001', status: 'active', startDate: '2026-08-03',
      scheduleRule: { kind: 'interval', everyDays: 7 }, scheduleEnd: { kind: 'count', count: 5 }
    }],
    occurrences: [{ occurrenceId, planId: 'tpl_plan00001', scheduledDate: '2026-08-10', state: 'pending' }],
    petFollow: { nickname: '小舟', reducedMotion: false }
  })
  page.setData = function setData(next, callback) {
    Object.assign(this.data, next)
    if (typeof callback === 'function') {
      setImmediate(() => {
        if (next.celebration) celebrationRendered = true
        callback()
      })
    }
  }
  page.loadCalendar = async () => {
    page.setData({
      plans: page.data.plans,
      events: [{ eventId, eventType: 'treatment', localDate: '2026-08-10', deletedAt: null }],
      occurrences: [{ occurrenceId, planId: 'tpl_plan00001', state: 'completed', actualDate: '2026-08-10', completedEventId: eventId, completionSource: 'today' }]
    })
    return { ok: true, data: { planDataState: 'ready' } }
  }

  await definition.onConfirmOccurrence.call(page, { currentTarget: { dataset: { occurrenceId } } })
  assert.equal(page.data.celebration.kind, 'ordinary')
  assert.equal(page.data.petFollow.motion, 'treatment-celebrate')
  assert.deepEqual(marks, [{
    planId: 'tpl_plan00001', key: `occurrence:${occurrenceId}`, rendered: true
  }])
  assert.match(page.data.actionNotice, /本次打开不会重复/)

  const feedback = { ...page.data.celebration }
  definition.onDismissPetFollow.call(page)
  assert.equal(page.data.celebration, null)
  await definition.showCelebration.call(page, feedback)
  assert.equal(page.data.celebration, null)
  assert.equal(marks.length, 1)
})

test('changed-rule pending instances prevent a false final celebration after the nominal count is completed', async () => {
  const occurrenceId = 'toc_tpl_plan00001_0003'
  const eventId = eventIdForOccurrence(occurrenceId)
  const marks = []
  let listOptions
  const treatmentPlanRepository = {
    listOccurrences: async (options) => {
      listOptions = options
      return { ok: true, data: [
        { occurrenceId: 'toc_tpl_plan00001_0001', planId: 'tpl_plan00001', plannedDate: '2026-07-01', scheduledDate: '2026-07-01', state: 'completed', completionSource: 'today' },
        { occurrenceId: 'toc_tpl_plan00001_0002', planId: 'tpl_plan00001', plannedDate: '2026-08-08', scheduledDate: '2026-08-08', state: 'completed', completionSource: 'today' },
        { occurrenceId, planId: 'tpl_plan00001', plannedDate: '2026-08-10', scheduledDate: '2026-08-10', state: 'completed', completionSource: 'today' },
        { occurrenceId: 'toc_tpl_plan00001_0004', planId: 'tpl_plan00001', plannedDate: '2026-08-09', scheduledDate: '2026-08-09', state: 'pending', completionSource: null }
      ] }
    },
    getCelebrationState: async () => ({ ok: true, data: ['first'] }),
    markCelebrated: async (planId, key) => {
      marks.push({ planId, key })
      return { ok: true, data: ['first', key] }
    }
  }
  const definition = createTreatmentCalendarPageDefinition({
    getTreatmentPlanRepository: () => treatmentPlanRepository,
    completeTreatmentOccurrence: async () => ({ ok: true, data: { eventId, eventSaved: true, occurrenceCompleted: true } }),
    now: () => new Date(2026, 7, 10, 9).getTime()
  })
  const page = pageFor(definition, {
    selectedDate: '2026-08-10', today: '2026-08-10',
    plans: [{
      planId: 'tpl_plan00001', status: 'active', startDate: '2026-08-08',
      scheduleRule: { kind: 'daily' }, scheduleEnd: { kind: 'count', count: 3 }
    }],
    occurrences: [{ occurrenceId, planId: 'tpl_plan00001', scheduledDate: '2026-08-10', state: 'pending' }],
    petFollow: { nickname: '小舟', reducedMotion: false }
  })
  page.loadCalendar = async () => {
    page.setData({
      plans: page.data.plans,
      events: [{ eventId, eventType: 'treatment', localDate: '2026-08-10', deletedAt: null }],
      occurrences: [{ occurrenceId, planId: 'tpl_plan00001', state: 'completed', actualDate: '2026-08-10', completedEventId: eventId, completionSource: 'today' }]
    })
    return { ok: true, data: { planDataState: 'ready' } }
  }

  await definition.onConfirmOccurrence.call(page, { currentTarget: { dataset: { occurrenceId } } })

  assert.deepEqual(listOptions, { planId: 'tpl_plan00001', includeInactive: true, today: '2026-08-10' })
  assert.equal(page.data.celebration.kind, 'half')
  assert.equal(page.data.celebration.key, 'half')
  assert.deepEqual(marks, [{ planId: 'tpl_plan00001', key: 'half' }])
})

test('real repository does not select final when edited logical dates lie beyond its rolling window', async () => {
  const repository = realTreatmentPlanRepository()
  const original = await createPlanWithCompletedHistory(repository)
  const updated = await repository.updatePlan(
    original.planId,
    explicitPlanInput(['2026-08-04', '2026-11-14', '2026-12-14']),
    original.revision,
    { today: '2026-08-04' }
  )
  const beforeCompletion = (await repository.listOccurrences({
    planId: original.planId,
    includeInactive: true,
    today: '2026-08-04'
  })).data
  assert.equal(beforeCompletion.some((item) => ['2026-11-14', '2026-12-14'].includes(item.plannedDate)), false)

  const page = await completeTodayThroughCalendar(repository, updated.data)

  assert.equal(page.data.celebration.kind, 'first')
  assert.notEqual(page.data.celebration.kind, 'final')
  assert.deepEqual((await repository.getCelebrationState(original.planId)).data, ['first'])
})

test('real repository selects final when every bounded logical date is completed', async () => {
  const repository = realTreatmentPlanRepository()
  const plan = await createPlanWithCompletedHistory(repository)

  const page = await completeTodayThroughCalendar(repository, plan)

  assert.equal(page.data.celebration.kind, 'final')
  assert.deepEqual((await repository.getCelebrationState(plan.planId)).data, ['final'])
})

test('an edited rule adopts a terminal reschedule by scheduled date without losing true finality', async () => {
  const repository = realTreatmentPlanRepository()
  const created = await repository.createPlan(
    explicitPlanInput(['2026-08-04', '2026-08-05']),
    { today: '2026-08-04' }
  )
  const originalFuture = (await repository.listOccurrences({
    planId: created.data.plan.planId,
    includeInactive: true,
    today: '2026-08-04'
  })).data.find((item) => item.plannedDate === '2026-08-05')
  const moved = await repository.rescheduleOccurrence(
    originalFuture.occurrenceId,
    '2026-11-14',
    originalFuture.revision
  )
  await repository.completeOccurrence(
    moved.data.occurrenceId,
    '2026-08-04',
    undefined,
    'history-backfill',
    moved.data.revision
  )
  const updated = await repository.updatePlan(
    created.data.plan.planId,
    explicitPlanInput(['2026-08-04', '2026-11-14']),
    created.data.plan.revision,
    { today: '2026-08-04' }
  )

  const page = await completeTodayThroughCalendar(repository, updated.data)

  assert.equal(page.data.celebration.kind, 'final')
  assert.deepEqual((await repository.getCelebrationState(created.data.plan.planId)).data, ['final'])
})

test('dismissal while celebration state is loading cannot revive feedback or its animation', async () => {
  const occurrenceId = 'toc_tpl_plan00001_0001'
  const eventId = eventIdForOccurrence(occurrenceId)
  let releaseSeen
  let markCalls = 0
  const seenStarted = new Promise((resolve) => {
    releaseSeen = () => resolve({ ok: true, data: [] })
  })
  const treatmentPlanRepository = {
    listOccurrences: async () => ({ ok: true, data: [
      { occurrenceId, planId: 'tpl_plan00001', plannedDate: '2026-08-10', scheduledDate: '2026-08-10', state: 'completed', completionSource: 'today' },
      { occurrenceId: 'toc_tpl_plan00001_0002', planId: 'tpl_plan00001', plannedDate: '2026-08-17', scheduledDate: '2026-08-17', state: 'pending', completionSource: null }
    ] }),
    getCelebrationState: async () => seenStarted,
    markCelebrated: async () => { markCalls += 1; return { ok: true, data: [] } }
  }
  const definition = createTreatmentCalendarPageDefinition({
    getTreatmentPlanRepository: () => treatmentPlanRepository,
    completeTreatmentOccurrence: async () => ({ ok: true, data: { eventId, eventSaved: true, occurrenceCompleted: true } }),
    now: () => new Date(2026, 7, 10, 9).getTime()
  })
  const page = pageFor(definition, {
    selectedDate: '2026-08-10', today: '2026-08-10',
    plans: [{
      planId: 'tpl_plan00001', status: 'active', startDate: '2026-08-10',
      scheduleRule: { kind: 'interval', everyDays: 7 }, scheduleEnd: { kind: 'count', count: 2 }
    }],
    occurrences: [{ occurrenceId, planId: 'tpl_plan00001', scheduledDate: '2026-08-10', state: 'pending' }],
    petFollow: { nickname: '小舟', reducedMotion: false }
  })
  page.loadCalendar = async () => {
    page.setData({
      plans: page.data.plans,
      events: [{ eventId, eventType: 'treatment', localDate: '2026-08-10', deletedAt: null }],
      occurrences: [{ occurrenceId, planId: 'tpl_plan00001', state: 'completed', actualDate: '2026-08-10', completedEventId: eventId, completionSource: 'today' }]
    })
    return { ok: true, data: { planDataState: 'ready' } }
  }

  const completion = definition.onConfirmOccurrence.call(page, { currentTarget: { dataset: { occurrenceId } } })
  await new Promise((resolve) => setImmediate(resolve))
  definition.onDismissPetFollow.call(page)
  releaseSeen()
  await completion

  assert.equal(page.data.petFollow, null)
  assert.equal(page.data.celebration, null)
  assert.equal(markCalls, 0)
})

test('reduced motion keeps a static warm celebration and completion motion end clears only finite layers', async () => {
  const definition = createTreatmentCalendarPageDefinition({
    getTreatmentPlanRepository: () => ({ markCelebrated: async () => ({ ok: true, data: [] }) })
  })
  const reduced = pageFor(definition, { petFollow: { nickname: '小舟', reducedMotion: true } })
  await definition.showCelebration.call(reduced, {
    planId: 'tpl_plan00001', occurrenceId: 'toc_tpl_plan00001_0001', kind: 'first', key: 'first'
  })
  assert.equal(reduced.data.celebration.reducedMotion, true)
  assert.equal(reduced.data.petFollow.motion, 'breathe')

  const animated = pageFor(definition, { petFollow: { nickname: '小舟', reducedMotion: false } })
  await definition.showCelebration.call(animated, {
    planId: 'tpl_plan00001', occurrenceId: 'toc_tpl_plan00001_0001', kind: 'final', key: 'final'
  })
  const run = animated.data.petFollow.motionRun
  definition.onPetCelebrationMotionEnd.call(animated, { detail: { motion: 'treatment-milestone', motionRun: run - 1 } })
  assert.equal(animated.data.celebration.kind, 'final')
  definition.onPetCelebrationMotionEnd.call(animated, { detail: { motion: 'treatment-milestone', motionRun: run } })
  assert.equal(animated.data.celebration, null)
  assert.equal(animated.data.petFollow.motion, 'breathe')
})

test('past and needs-review occurrences route to history instead of being completed with today', async () => {
  const routes = []
  const completions = []
  const definition = createTreatmentCalendarPageDefinition({
    navigateTo: ({ url }) => routes.push(url),
    completeTreatmentOccurrence: async (input) => { completions.push(input); return { ok: true, data: {} } },
    now: () => new Date(2026, 7, 10, 18).getTime()
  })
  for (const state of ['pending', 'needs-review']) {
    const occurrenceId = `toc_tpl_plan00001_${state === 'pending' ? '0001' : '0002'}`
    const page = pageFor(definition, {
      today: '2026-08-10', selectedDate: '2026-08-09',
      occurrences: [{ occurrenceId, planId: 'tpl_plan00001', scheduledDate: '2026-08-09', state }]
    })
    await definition.onConfirmOccurrence.call(page, { currentTarget: { dataset: { occurrenceId } } })
  }
  assert.deepEqual(completions, [])
  assert.deepEqual(routes, [
    '/pages/treatment-plan-history/treatment-plan-history?planId=tpl_plan00001&origin=calendar',
    '/pages/treatment-plan-history/treatment-plan-history?planId=tpl_plan00001&origin=calendar'
  ])
})

test('repair action recreates a missing deterministic record through the completion coordinator', async () => {
  const occurrenceId = 'toc_tpl_plan00001_0001'
  const calls = []
  const definition = createTreatmentCalendarPageDefinition({
    completeTreatmentOccurrence: async (input) => { calls.push(input); return { ok: true, data: { eventId: eventIdForOccurrence(occurrenceId), occurrenceCompleted: true } } },
    now: () => new Date(2026, 7, 10, 18).getTime()
  })
  const page = pageFor(definition, {
    today: '2026-08-10', selectedDate: '2026-08-08',
    occurrences: [{ occurrenceId, planId: 'tpl_plan00001', actualDate: '2026-08-08', state: 'completed', completionSource: 'history-backfill' }]
  })
  page.loadCalendar = async () => ({ ok: true, data: { planDataState: 'ready' } })
  await definition.onRepairOccurrence.call(page, { currentTarget: { dataset: { occurrenceId } } })
  assert.deepEqual(calls[0], { occurrenceId, actualDate: '2026-08-08', completionSource: 'history-backfill' })
  assert.equal(page.data.celebration, null)
})

test('skipping or cancelling an occurrence never acknowledges or renders a celebration', async () => {
  for (const choice of ['skipped', 'cancelled']) {
    let markCalls = 0
    const occurrenceId = 'toc_tpl_plan00001_0001'
    const repository = {
      setOccurrenceState: async () => ({ ok: true, data: {} }),
      markCelebrated: async () => { markCalls += 1; return { ok: true, data: [] } }
    }
    const definition = createTreatmentCalendarPageDefinition({
      getTreatmentPlanRepository: () => repository
    })
    const page = pageFor(definition, {
      selectedDate: '2026-08-10',
      occurrences: [{ occurrenceId, planId: 'tpl_plan00001', scheduledDate: '2026-08-10', state: 'pending', revision: 1 }],
      occurrenceAction: { occurrenceId, choice, nextDate: '2026-08-10' }
    })
    page.loadCalendar = async () => ({ ok: true, data: { planDataState: 'ready' } })

    await definition.onConfirmOccurrenceAction.call(page)

    assert.equal(markCalls, 0)
    assert.equal(page.data.celebration, null)
  }
})

test('calendar exposes neutral occurrence actions with explicit confirmation', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/treatment-calendar/treatment-calendar.wxml'), 'utf8')
  for (const copy of ['确认已完成', '调整日期', '今天未进行', '跳过这一次', '取消这一次', '确认这个选择']) {
    assert.match(source, new RegExp(copy))
  }
  assert.doesNotMatch(source, /失败|不坚持|惩罚|掉血/)
})

test('calendar migrates before list and returns a selected 42-cell month', async () => {
  const calls = []
  const result = await createTreatmentCalendarController({
    journeyRepository: completeJourneyRepository(),
    healthRepository: {
      migrateLegacyJourneyRecords: async () => { calls.push('migrate'); return { ok: true, data: { migrated: 1 } } },
      listHealthEvents: async () => { calls.push('list'); return { ok: true, data: [] } }
    },
    reminderRepository: emptyReminderRepository(),
    now: () => new Date(2026, 7, 2, 9, 0).getTime()
  }).load('2026-08-02')

  assert.deepEqual(calls, ['migrate', 'list'])
  assert.equal(result.data.days.length, 42)
  assert.equal(result.data.selectedDate, '2026-08-02')
  assert.equal(result.data.monthLabel, '2026年8月')
})

test('migration and read failures stay visible instead of becoming an empty calendar', async () => {
  const controller = createTreatmentCalendarController({
    journeyRepository: completeJourneyRepository(),
    healthRepository: {
      migrateLegacyJourneyRecords: async () => ({ ok: false, error: { message: '旧记录迁移未完成。' } }),
      listHealthEvents: async () => ({ ok: true, data: [] })
    },
    now: () => new Date(2026, 7, 2, 9, 0).getTime()
  })

  assert.equal((await controller.load('2026-08-02')).error.message, '旧记录迁移未完成。')
})

test('past, future and detail routes preserve selected date and stable id', () => {
  const routes = []
  const definition = createTreatmentCalendarPageDefinition({
    navigateTo: ({ url }) => routes.push(url),
    now: () => new Date(2026, 7, 2, 9, 0).getTime()
  })
  const page = pageFor(definition, { selectedDate: '2026-08-01', today: '2026-08-02' })

  definition.onAdd.call(page)
  page.data.selectedDate = '2026-08-03'
  definition.onAdd.call(page)
  definition.onEventSelect.call(page, {
    currentTarget: { dataset: { eventId: 'evt_20260802_a123456789' } }
  })
  definition.onReminderSelect.call(page, {
    currentTarget: { dataset: { reminderId: 'rmd_20260803_a123456789' } }
  })

  assert.deepEqual(routes, [
    '/pages/treatment-record/treatment-record?date=2026-08-01',
    '/pages/treatment-reminder/treatment-reminder?date=2026-08-03',
    '/pages/treatment-record-detail/treatment-record-detail?eventId=evt_20260802_a123456789',
    '/pages/treatment-reminder-detail/treatment-reminder-detail?reminderId=rmd_20260803_a123456789'
  ])
})

test('today add opens a choice instead of guessing record or reminder', () => {
  const definition = createTreatmentCalendarPageDefinition({
    now: () => new Date(2026, 7, 2, 9, 0).getTime()
  })
  const page = pageFor(definition, { selectedDate: '2026-08-02', today: '2026-08-02' })
  definition.onAdd.call(page)
  assert.equal(page.data.addChoiceVisible, true)
})

test('month shift clamps the selected day, reloads the target month and allows future months', async () => {
  const definition = createTreatmentCalendarPageDefinition({
    now: () => new Date(2026, 7, 31, 9, 0).getTime()
  })
  const page = pageFor(definition, {
    year: 2026,
    monthIndex: 2,
    selectedDate: '2026-03-31',
    today: '2026-08-31',
    events: []
  })
  const loaded = []
  page.loadCalendar = async (date) => { loaded.push(date); const value = date.split('-').map(Number); page.setData({ year: value[0], monthIndex: value[1] - 1, selectedDate: date }) }

  await definition.onPreviousMonth.call(page)
  assert.equal(page.data.selectedDate, '2026-02-28')
  page.data.year = 2026
  page.data.monthIndex = 7
  page.data.selectedDate = '2026-08-31'
  await definition.onNextMonth.call(page)
  assert.equal(page.data.monthIndex, 8)
  assert.equal(page.data.selectedDate, '2026-09-30')
  assert.deepEqual(loaded, ['2026-02-28', '2026-09-30'])
})

test('revision conflicts reload a fresh occurrence and let the modal retry with its new revision', async () => {
  const revisions = []
  let attempts = 0
  const repository = {
    rescheduleOccurrence: async (_id, _date, revision) => {
      revisions.push(revision)
      attempts += 1
      return attempts === 1
        ? { ok: false, error: { code: 'REVISION_CONFLICT', message: '安排已经变化。' } }
        : { ok: true, data: {} }
    }
  }
  const definition = createTreatmentCalendarPageDefinition({ getTreatmentPlanRepository: () => repository })
  const page = pageFor(definition, {
    selectedDate: '2026-08-10',
    occurrences: [{ occurrenceId: 'toc_tpl_plan00001_0001', scheduledDate: '2026-08-10', state: 'pending', revision: 1 }],
    occurrenceAction: { occurrenceId: 'toc_tpl_plan00001_0001', choice: 'reschedule', nextDate: '2026-08-11' }
  })
  page.loadCalendar = async () => {
    page.setData({ occurrences: [{ occurrenceId: 'toc_tpl_plan00001_0001', scheduledDate: '2026-08-10', state: 'pending', revision: 2 }] })
    return { ok: true, data: { planDataState: 'ready' } }
  }

  await definition.onConfirmOccurrenceAction.call(page)
  assert.ok(page.data.occurrenceAction)
  assert.match(page.data.actionError, /更新|再次/)
  await definition.onConfirmOccurrenceAction.call(page)
  assert.deepEqual(revisions, [1, 2])
  assert.equal(page.data.occurrenceAction, null)
})

test('new calendar controls have accessible names, 88rpx targets and wrapping text', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const root = path.resolve(__dirname, '../../miniprogram/pages/treatment-calendar/treatment-calendar')
  const markup = fs.readFileSync(`${root}.wxml`, 'utf8')
  const style = fs.readFileSync(`${root}.wxss`, 'utf8')
  for (const label of ['确认今天已完成', '核对实际日期', '修复缺失记录', '调整治疗日期', '选择新的治疗日期']) {
    assert.match(markup, new RegExp(`aria-label="${label}`))
  }
  for (const selector of ['card-link', 'plan-actions button', 'occurrence-choice', 'date-picker', 'choice-cancel']) {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    assert.match(style, new RegExp(`calendar-page__${escaped}[^}]*min-height:\\s*(?:8[8-9]|9\\d|1\\d{2,})rpx`))
  }
  assert.match(style, /calendar-page__plan-actions button[^}]*white-space:\s*normal/)
})

test('future days can be selected and expose future day mode', () => {
  const definition = createTreatmentCalendarPageDefinition({
    now: () => new Date(2026, 7, 2, 9, 0).getTime()
  })
  const page = pageFor(definition, {
    year: 2026,
    monthIndex: 7,
    selectedDate: '2026-08-02',
    today: '2026-08-02',
    events: [],
    reminders: []
  })

  definition.onDaySelect.call(page, { currentTarget: { dataset: { date: '2026-08-03' } } })
  assert.equal(page.data.selectedDate, '2026-08-03')
  assert.equal(page.data.dayMode, 'future')
})

test('adjacent-month day selection reloads bounded data for that month while same-month selection stays local', async () => {
  const definition = createTreatmentCalendarPageDefinition({ now: () => new Date(2026, 11, 15, 9).getTime() })
  const page = pageFor(definition, {
    year: 2026, monthIndex: 11, selectedDate: '2026-12-15', today: '2026-12-15', events: [], reminders: [], items: []
  })
  const loaded = []
  page.loadCalendar = async (date) => { loaded.push(date); page.setData({ selectedDate: date, year: Number(date.slice(0, 4)), monthIndex: Number(date.slice(5, 7)) - 1 }) }

  definition.onDaySelect.call(page, { currentTarget: { dataset: { date: '2026-12-20' } } })
  await definition.onDaySelect.call(page, { currentTarget: { dataset: { date: '2027-01-01' } } })

  assert.deepEqual(loaded, ['2027-01-01'])
  assert.equal(page.data.selectedDate, '2027-01-01')
})

test('adjacent-month bounded load displays a long-plan occurrence in the target month', async () => {
  const occurrenceQueries = []
  const plan = { planId: 'tpl_longplan01', title: '长期方案', status: 'active' }
  const occurrence = {
    occurrenceId: 'toc_tpl_longplan01_0400', planId: plan.planId, sequence: 400,
    plannedDate: '2027-01-31', scheduledDate: '2027-01-31', actualDate: null,
    state: 'pending', completedEventId: null, completionSource: null, revision: 1
  }
  const definition = createTreatmentCalendarPageDefinition({
    getJourneyRepository: completeJourneyRepository,
    getHealthEventRepository: () => ({
      migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
      listHealthEvents: async () => ({ ok: true, data: [] })
    }),
    getTreatmentReminderRepository: emptyReminderRepository,
    getTreatmentPlanRepository: () => ({
      reconcileCompletedEvents: async () => ({ ok: true, data: { completedIds: [] } }),
      listPlans: async () => ({ ok: true, data: [plan] }),
      listOccurrences: async (options) => {
        occurrenceQueries.push(options)
        return { ok: true, data: [occurrence] }
      }
    }),
    getPetRepository: () => null,
    now: () => new Date(2026, 11, 15, 9).getTime()
  })
  const page = pageFor(definition, { year: 2026, monthIndex: 11, selectedDate: '2026-12-15', today: '2026-12-15' })
  page.loadCalendar = definition.loadCalendar

  await definition.onDaySelect.call(page, { currentTarget: { dataset: { date: '2027-01-01' } } })

  assert.equal(occurrenceQueries.length, 1)
  assert.equal(occurrenceQueries[0].fromDate, '2026-12-28')
  assert.equal(occurrenceQueries[0].toDate, '2027-02-07')
  assert.ok(page.data.items.some((item) => item.sourceId === occurrence.occurrenceId))
  assert.ok(page.data.days.find((day) => day.localDate === '2027-01-31').eventTypes.includes('treatment'))
})

test('stale adjacent-month response cannot replace the latest anchor', async () => {
  const occurrenceResolvers = []
  const occurrenceQueries = []
  const plan = { planId: 'tpl_longplan01', title: '长期方案', status: 'active' }
  const repository = {
    reconcileCompletedEvents: async () => ({ ok: true, data: { completedIds: [] } }),
    listPlans: async () => ({ ok: true, data: [plan] }),
    listOccurrences: (options) => {
      occurrenceQueries.push(options)
      return new Promise((resolve) => occurrenceResolvers.push({ options, resolve }))
    }
  }
  const definition = createTreatmentCalendarPageDefinition({
    getJourneyRepository: completeJourneyRepository,
    getHealthEventRepository: () => ({
      migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
      listHealthEvents: async () => ({ ok: true, data: [] })
    }),
    getTreatmentReminderRepository: emptyReminderRepository,
    getTreatmentPlanRepository: () => repository,
    getPetRepository: () => null,
    now: () => new Date(2026, 11, 15, 9).getTime()
  })
  const page = pageFor(definition, { year: 2026, monthIndex: 11, selectedDate: '2026-12-15', today: '2026-12-15' })
  page.loadCalendar = definition.loadCalendar

  const january = definition.onDaySelect.call(page, { currentTarget: { dataset: { date: '2027-01-01' } } })
  const november = definition.onDaySelect.call(page, { currentTarget: { dataset: { date: '2026-11-30' } } })
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(occurrenceResolvers.length, 2)
  occurrenceResolvers[1].resolve({ ok: true, data: [] })
  await november
  occurrenceResolvers[0].resolve({ ok: true, data: [] })
  await january

  assert.equal(occurrenceQueries[0].fromDate, '2026-12-28')
  assert.equal(occurrenceQueries[0].toDate, '2027-02-07')
  assert.equal(page.data.selectedDate, '2026-11-30')
})

test('stale page loads cannot replace the latest response', async () => {
  const resolvers = []
  const healthRepository = {
    migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
    listHealthEvents: () => new Promise((resolve) => resolvers.push(resolve))
  }
  const definition = createTreatmentCalendarPageDefinition({
    getJourneyRepository: completeJourneyRepository,
    getHealthEventRepository: () => healthRepository,
    getTreatmentReminderRepository: emptyReminderRepository,
    now: () => new Date(2026, 7, 2, 9, 0).getTime()
  })
  const page = pageFor(definition)
  page.loadCalendar = definition.loadCalendar

  const first = definition.loadCalendar.call(page, '2026-08-01')
  const second = definition.loadCalendar.call(page, '2026-08-02')
  while (resolvers.length < 2) await new Promise((resolve) => setImmediate(resolve))
  resolvers[1]({ ok: true, data: [] })
  await second
  resolvers[0]({ ok: true, data: [] })
  await first

  assert.equal(page.data.selectedDate, '2026-08-02')
})

test('an interrupted load does not consume the one-time record-saved pet response', async () => {
  let resolveFirstEvents
  let listCalls = 0
  const definition = createTreatmentCalendarPageDefinition({
    getJourneyRepository: completeJourneyRepository,
    getHealthEventRepository: () => ({
      migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
      listHealthEvents: async () => {
        listCalls += 1
        if (listCalls === 1) return new Promise((resolve) => { resolveFirstEvents = resolve })
        return { ok: true, data: [] }
      }
    }),
    getTreatmentReminderRepository: emptyReminderRepository,
    getPetRepository: () => ({
      getProfile: async () => ({ ok: true, data: { nickname: '小舟', reducedMotion: false } }),
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } })
    }),
    now: () => new Date(2026, 7, 3, 10).getTime()
  })
  const page = pageFor(definition)
  definition.onLoad.call(page, { petReply: 'record-saved', eventType: 'examination' })

  const interrupted = definition.loadCalendar.call(page, '2026-08-03')
  while (!resolveFirstEvents) await new Promise((resolve) => setImmediate(resolve))
  definition.onHide.call(page)
  resolveFirstEvents({ ok: true, data: [] })
  await interrupted

  assert.equal(page._petContext.recordSaved, true)
  await definition.loadCalendar.call(page, '2026-08-03')
  assert.equal(page.data.petFollow.recordSaved, true)
  assert.equal(page._petContext, null)
})

test('calendar shows the pet nickname with a next task or a quiet local state', async () => {
  const now = new Date(2026, 7, 3, 10).getTime()
  const petRepository = {
    getProfile: async () => ({ ok: true, data: { nickname: '阿福', reducedMotion: true } }),
    getProgress: async () => ({ ok: true, data: { processedEventIds: [] } }),
    getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } })
  }
  const withTask = await createTreatmentCalendarController({
    journeyRepository: completeJourneyRepository(),
    healthRepository: {
      migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
      listHealthEvents: async () => ({ ok: true, data: [] })
    },
    reminderRepository: {
      listReminders: async () => ({ ok: true, data: [{
        reminderId: 'rmd_20260803_calendar123',
        eventType: 'treatment',
        scheduledAt: new Date(2026, 7, 3, 18).getTime(),
        localDate: '2026-08-03',
        localTime: '18:00',
        status: 'active'
      }] })
    },
    petRepository,
    now: () => now
  }).load('2026-08-03')

  assert.equal(withTask.data.petFollow.nickname, '阿福')
  assert.equal(withTask.data.petFollow.reducedMotion, true)
  assert.match(withTask.data.petFollow.copy, /今天.*治疗安排/)

  const quiet = await createTreatmentCalendarController({
    journeyRepository: completeJourneyRepository(),
    healthRepository: {
      migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
      listHealthEvents: async () => ({ ok: true, data: [] })
    },
    reminderRepository: emptyReminderRepository(),
    petRepository,
    now: () => now
  }).load('2026-08-03')
  assert.match(quiet.data.petFollow.copy, /没有要提醒的安排/)
})

test('calendar pet follow respects reminders snoozed from the pet home', async () => {
  const now = new Date(2026, 7, 3, 10).getTime()
  const result = await createTreatmentCalendarController({
    journeyRepository: completeJourneyRepository(),
    healthRepository: {
      migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
      listHealthEvents: async () => ({ ok: true, data: [] })
    },
    reminderRepository: {
      listReminders: async () => ({ ok: true, data: [{
        reminderId: 'rmd_20260803_snoozed123',
        eventType: 'examination',
        scheduledAt: new Date(2026, 7, 3, 18).getTime(),
        localDate: '2026-08-03',
        localTime: '18:00',
        status: 'active'
      }] })
    },
    petRepository: {
      getProfile: async () => ({ ok: true, data: { nickname: '小舟', reducedMotion: false } }),
      getDialogueHistory: async () => ({ ok: true, data: {
        entries: [],
        snoozedReminders: [{ reminderId: 'rmd_20260803_snoozed123', untilDate: '2026-08-04' }]
      } })
    },
    now: () => now
  }).load('2026-08-03')

  assert.match(result.data.petFollow.copy, /没有要提醒的安排/)
})

test('record-saved pet responses use preset selection and are recorded for seven-day deduplication', async () => {
  const now = new Date(2026, 7, 3, 10).getTime()
  const entries = []
  const petRepository = {
    getProfile: async () => ({ ok: true, data: { nickname: '阿福', reducedMotion: false } }),
    getProgress: async () => ({ ok: true, data: { processedEventIds: ['evt_20260802_saved123'] } }),
    getDialogueHistory: async () => ({ ok: true, data: { entries: entries.slice(), snoozedReminders: [] } }),
    recordReply: async (replyId) => {
      entries.push({ replyId, shownAt: now })
      return { ok: true, data: null }
    }
  }
  const definition = createTreatmentCalendarPageDefinition({
    getJourneyRepository: completeJourneyRepository,
    getHealthEventRepository: () => ({
      migrateLegacyJourneyRecords: async () => ({ ok: true, data: { migrated: 0 } }),
      listHealthEvents: async () => ({ ok: true, data: [] })
    }),
    getTreatmentReminderRepository: emptyReminderRepository,
    getPetRepository: () => petRepository,
    now: () => now
  })

  const firstPage = pageFor(definition)
  definition.onLoad.call(firstPage, { petReply: 'record-saved', eventType: 'examination' })
  await definition.loadCalendar.call(firstPage, '2026-08-03')
  const firstCopy = firstPage.data.petFollow.copy

  const secondPage = pageFor(definition)
  definition.onLoad.call(secondPage, { petReply: 'record-saved', eventType: 'examination' })
  await definition.loadCalendar.call(secondPage, '2026-08-03')

  assert.equal(entries.length, 2)
  assert.notEqual(secondPage.data.petFollow.copy, firstCopy)
  assert.match(firstCopy, /^阿福，/)
})

test('record-saved calendar response renders its selected copy in the single speech bubble', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/treatment-calendar/treatment-calendar.wxml'), 'utf8')
  assert.match(source, /<pet-speech-bubble[^>]*text="\{\{petFollow\.copy\}\}"/)
  assert.doesNotMatch(source, /class="calendar-page__pet-name"/)
})

test('calendar renders one mouth-anchored pet bubble with a behind-pet celebration layer', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const root = path.resolve(__dirname, '../../miniprogram/pages/treatment-calendar/treatment-calendar')
  const markup = fs.readFileSync(`${root}.wxml`, 'utf8')
  const style = fs.readFileSync(`${root}.wxss`, 'utf8')
  const bubbleStyle = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxss'), 'utf8')
  const avatar = markup.match(/<pet-avatar\s+[^>]*nickname="\{\{petFollow\.nickname\}\}"[^>]*\/>/)

  assert.ok(avatar, 'calendar feedback must render its pet avatar')
  assert.match(avatar[0], /size="large"/)
  assert.match(avatar[0], /expression="\{\{petFollow\.recordSaved \? 'happy' : 'soft'\}\}"/)
  assert.match(avatar[0], /motion="\{\{petFollow\.motion\}\}"/)
  assert.match(avatar[0], /motion-run="\{\{petFollow\.motionRun\}\}"/)
  assert.match(avatar[0], /bind:motionend="onPetCelebrationMotionEnd"/)
  assert.match(avatar[0], /reduced-motion="\{\{petFollow\.reducedMotion\}\}"/)
  assert.match(avatar[0], /interactive="\{\{false\}\}"/)
  assert.match(avatar[0], /interaction-mode="status"/)
  assert.doesNotMatch(avatar[0], /bind(?:tap|touch(?:start|move|end))/)
  assert.equal((markup.match(/<pet-avatar\b/g) || []).length, 1)
  assert.equal((markup.match(/<pet-speech-bubble\b/g) || []).length, 1)
  assert.match(markup, /calendar-page__speech-anchor/)
  assert.match(markup, /calendar-page__celebration--\{\{celebration\.kind\}\}/)
  assert.match(markup, /calendar-page__celebration--reduced/)
  assert.match(style, /\.calendar-page__celebration[^}]*pointer-events:\s*none/s)
  assert.match(style, /\.calendar-page__celebration--reduced[^}]*animation:\s*none/s)
  assert.match(style, /\.font-size--large \.calendar-page__pet-follow[^}]*min-height:/s)
  assert.match(style, /\.font-size--extra-large \.calendar-page__pet-follow[^}]*min-height:/s)
  assert.match(style, /@media \(max-width: 340px\)[\s\S]*\.calendar-page__pet-follow[^}]*min-height:[^}]*[\s\S]*\.calendar-page__speech-anchor/s)
  const largeHeight = Number(style.match(/\.font-size--large \.calendar-page__pet-follow[^}]*min-height:\s*(\d+)rpx/s)[1])
  const scrollHeight = Number(bubbleStyle.match(/\.pet-speech-bubble__scroll[^}]*max-height:\s*(\d+)rpx/s)[1])
  assert.ok(largeHeight >= 18 + scrollHeight + 24 + 18 + 12 + 88)
  assert.doesNotMatch(style, /scale\(\.4\)/)
})
