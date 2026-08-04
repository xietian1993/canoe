const test = require('node:test')
const assert = require('node:assert/strict')

const {
  createTreatmentCalendarController,
  createTreatmentCalendarPageDefinition
} = require('../../miniprogram/pages/treatment-calendar/treatment-calendar')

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
    setData(next) { Object.assign(this.data, next) }
  }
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
  const plan = { planId: 'tpl_plan00001', title: '本机方案名' }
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

test('confirming one occurrence disables duplicate taps and requests feedback after convergence', async () => {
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
    occurrences: [{ occurrenceId: 'toc_tpl_plan00001_0001', state: 'pending' }]
  })
  page.loadCalendar = async () => {
    page.setData({ dayItems: [{ itemId: 'evt_plan_saved', sourceKind: 'health-event' }] })
  }

  const first = definition.onConfirmOccurrence.call(page, {
    currentTarget: { dataset: { occurrenceId: 'toc_tpl_plan00001_0001' } }
  })
  const second = definition.onConfirmOccurrence.call(page, {
    currentTarget: { dataset: { occurrenceId: 'toc_tpl_plan00001_0001' } }
  })
  assert.equal(completionCalls.length, 1)
  assert.equal(page.data.pendingOccurrenceId, 'toc_tpl_plan00001_0001')
  resolveCompletion({ ok: true, data: { eventSaved: true, occurrenceCompleted: true } })
  await Promise.all([first, second])

  assert.equal(page.data.pendingOccurrenceId, '')
  assert.equal(page.data.petFollow.occurrenceId, 'toc_tpl_plan00001_0001')
  assert.match(page.data.petFollow.copy, /记录好了/)
})

test('a partially saved completion shows feedback only when reload confirms convergence', async () => {
  const occurrenceId = 'toc_tpl_plan00001_0001'
  const definition = createTreatmentCalendarPageDefinition({
    completeTreatmentOccurrence: async () => ({
      ok: false,
      error: { code: 'STORAGE_WRITE_FAILED', message: '安排状态暂时没有更新。' },
      data: { eventSaved: true, occurrenceCompleted: false }
    }),
    now: () => new Date(2026, 7, 10, 9).getTime()
  })
  const converged = pageFor(definition, { selectedDate: '2026-08-10', dayItems: [] })
  converged.loadCalendar = async () => converged.setData({
    dayItems: [{ itemId: 'evt_plan_saved', sourceKind: 'health-event' }]
  })
  await definition.onConfirmOccurrence.call(converged, {
    currentTarget: { dataset: { occurrenceId } }
  })
  assert.equal(converged.data.petFollow.occurrenceId, occurrenceId)

  const pending = pageFor(definition, {
    selectedDate: '2026-08-10',
    dayItems: [{ itemId: occurrenceId, sourceKind: 'treatment-plan', sourceId: occurrenceId }]
  })
  pending.loadCalendar = async () => {}
  await definition.onConfirmOccurrence.call(pending, {
    currentTarget: { dataset: { occurrenceId } }
  })
  assert.equal(pending.data.petFollow, null)
  assert.match(pending.data.actionError, /已经保存|继续修复/)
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

test('month shift clamps the selected day and allows future months', () => {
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

  definition.onPreviousMonth.call(page)
  assert.equal(page.data.selectedDate, '2026-02-28')
  page.data.year = 2026
  page.data.monthIndex = 7
  page.data.selectedDate = '2026-08-31'
  definition.onNextMonth.call(page)
  assert.equal(page.data.monthIndex, 8)
  assert.equal(page.data.selectedDate, '2026-09-30')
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

test('record-saved calendar response renders the nickname only inside the selected reply', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/treatment-calendar/treatment-calendar.wxml'), 'utf8')
  assert.match(source, /<text wx:if="\{\{!petFollow\.recordSaved\}\}" class="calendar-page__pet-name">/)
})

test('calendar renders next-task and record-saved feedback as one small passive pet status', () => {
  const fs = require('node:fs')
  const path = require('node:path')
  const root = path.resolve(__dirname, '../../miniprogram/pages/treatment-calendar/treatment-calendar')
  const markup = fs.readFileSync(`${root}.wxml`, 'utf8')
  const style = fs.readFileSync(`${root}.wxss`, 'utf8')
  const avatar = markup.match(/<pet-avatar\s+[^>]*nickname="\{\{petFollow\.nickname\}\}"[^>]*\/>/)

  assert.ok(avatar, 'calendar feedback must render its pet avatar')
  assert.match(avatar[0], /size="small"/)
  assert.match(avatar[0], /expression="\{\{petFollow\.recordSaved \? 'happy' : 'soft'\}\}"/)
  assert.match(avatar[0], /motion="\{\{petFollow\.recordSaved \? 'gentle-nod' : 'look-task'\}\}"/)
  assert.match(avatar[0], /reduced-motion="\{\{petFollow\.reducedMotion\}\}"/)
  assert.match(avatar[0], /interactive="\{\{false\}\}"/)
  assert.match(avatar[0], /interaction-mode="status"/)
  assert.doesNotMatch(avatar[0], /bind(?:tap|touch(?:start|move|end))/)
  assert.equal((markup.match(/<pet-avatar\b/g) || []).length, 1)
  assert.match(markup, /<view class="calendar-page__pet-avatar-wrap">\s*<pet-avatar[\s\S]*?\/>\s*<\/view>/)
  assert.doesNotMatch(style, /scale\(\.4\)/)
})
