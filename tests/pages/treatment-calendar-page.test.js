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
