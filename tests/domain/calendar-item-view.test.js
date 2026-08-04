const test = require('node:test')
const assert = require('node:assert/strict')

const {
  buildCalendarItems,
  buildPetScheduleItems
} = require('../../miniprogram/domain/calendar-item-view')

const NOW = new Date(2026, 7, 4, 8, 15).getTime()

function fixture() {
  return {
    now: NOW,
    plans: [{ planId: 'tpl_plan00001', title: '用户输入的方案名称', status: 'active' }],
    occurrences: [{
      occurrenceId: 'toc_tpl_plan00001_0001',
      planId: 'tpl_plan00001',
      scheduledDate: '2026-08-04',
      actualDate: null,
      state: 'pending',
      completedEventId: null
    }],
    events: [{
      eventId: 'evt_plan_0123456789abcdef0123456789abcdef',
      eventType: 'treatment',
      localDate: '2026-08-03',
      localTime: '12:00',
      occurredAt: new Date(2026, 7, 3, 12).getTime(),
      deletedAt: null,
      items: [{ labelSnapshot: '用户输入的方案名称' }],
      details: { sessionLabel: '', hospital: '' },
      note: ''
    }],
    reminders: [{
      reminderId: 'rmd_plan00001',
      eventType: 'examination',
      localDate: '2026-08-05',
      localTime: '09:00',
      scheduledAt: new Date(2026, 7, 5, 9).getTime(),
      status: 'active',
      deletedAt: null,
      labelSnapshot: '复查提醒',
      details: { hospital: '' },
      note: ''
    }]
  }
}

test('pet schedule items contain generic type and state but no plan title', () => {
  const petItems = buildPetScheduleItems(buildCalendarItems(fixture()))

  assert.equal(petItems[0].sourceKind, 'treatment-plan')
  assert.equal(petItems[0].labelSnapshot, '治疗安排')
  assert.equal(petItems[0].state, 'today')
  assert.equal(JSON.stringify(petItems).includes('用户输入的方案名称'), false)
})

test('calendar retains the local plan title but hides a generated record synthetic time', () => {
  const items = buildCalendarItems(fixture())
  const generatedRecord = items.find((item) => item.sourceKind === 'health-event')
  const treatmentPlan = items.find((item) => item.sourceKind === 'treatment-plan')

  assert.equal(generatedRecord.title, '用户输入的方案名称')
  assert.equal(generatedRecord.localTime, '具体时间未记录')
  assert.equal(treatmentPlan.title, '用户输入的方案名称')
  assert.equal(treatmentPlan.actionable, true)
})

test('calendar keeps manual reminder labels and filters plan rows that already have a health record', () => {
  const data = fixture()
  data.occurrences[0].state = 'completed'
  data.occurrences[0].completedEventId = data.events[0].eventId
  const items = buildCalendarItems(data)

  assert.equal(items.find((item) => item.sourceKind === 'reminder').title, '复查提醒')
  assert.equal(items.filter((item) => item.sourceKind === 'treatment-plan').length, 0)
})

test('completed plan occurrence with a deleted or missing deterministic record stays repairable', () => {
  const data = fixture()
  data.occurrences[0] = {
    ...data.occurrences[0],
    state: 'completed',
    actualDate: '2026-08-04',
    completedEventId: 'evt_plan_0123456789abcdef0123456789abcdef'
  }
  data.events = []

  const item = buildCalendarItems(data).find((candidate) => candidate.sourceKind === 'treatment-plan')
  assert.equal(item.state, 'missing-record')
  assert.equal(item.stateLabel, '记录待修复')
  assert.equal(item.actionable, true)
  assert.equal(buildPetScheduleItems([item]).length, 0)
})

test('paused and archived plans never become proactive pet tasks', () => {
  for (const status of ['paused', 'archived']) {
    const data = fixture()
    data.plans[0].status = status
    const item = buildCalendarItems(data).find((candidate) => candidate.sourceKind === 'treatment-plan')
    assert.equal(item.planStatus, status)
    assert.equal(buildPetScheduleItems([item]).length, 0)
  }
})
