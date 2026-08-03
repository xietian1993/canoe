const test = require('node:test')
const assert = require('node:assert/strict')

const {
  buildDayTimeline,
  buildMonthGrid,
  buildReminderTimeline,
  calendarDayMode,
  shiftMonth,
  summarizeHealthEvent
} = require('../../miniprogram/domain/treatment-calendar')

function event(eventId, eventType, localDate, localTime, deletedAt = null) {
  const occurredAt = new Date(`${localDate}T${localTime}:00`).getTime()
  const detailsByType = {
    medication: { doseValue: '', doseUnit: '', route: '' },
    examination: { hospital: '', resultSummary: '' },
    treatment: { sessionLabel: '', hospital: '' },
    surgery: { hospital: '' },
    emotion: { moodId: 'calm', intensity: null }
  }
  return {
    schemaVersion: 3,
    eventId,
    eventType,
    occurredAt,
    localDate,
    localTime,
    timezoneOffset: new Date(occurredAt).getTimezoneOffset(),
    stageId: 'radio-chemo-adjuvant',
    items: [{ itemId: `itm_${eventId.slice(-8).toLowerCase()}`, catalogItemId: null, labelSnapshot: eventType, source: 'custom' }],
    details: detailsByType[eventType],
    note: '',
    inputMethod: 'manual',
    attachments: [],
    visibility: 'private',
    createdAt: occurredAt,
    updatedAt: deletedAt || occurredAt,
    revision: deletedAt ? 2 : 1,
    deletedAt,
    legacySourceId: null
  }
}

function reminder(reminderId, eventType, localDate, localTime, status = 'active') {
  const scheduledAt = new Date(`${localDate}T${localTime}:00`).getTime()
  const detailsByType = {
    medication: { doseValue: '1', doseUnit: '片', route: '口服' },
    examination: { hospital: '示例医院' },
    treatment: { sessionLabel: '第 3 次', hospital: '示例医院' },
    surgery: { hospital: '示例医院' }
  }
  return {
    schemaVersion: 1,
    reminderId,
    eventType,
    scheduledAt,
    localDate,
    localTime,
    timezoneOffset: new Date(scheduledAt).getTimezoneOffset(),
    stageId: 'radio-chemo-adjuvant',
    catalogItemId: null,
    labelSnapshot: eventType,
    details: detailsByType[eventType],
    note: '',
    alarmOffsetSeconds: 1800,
    status,
    completedEventId: null,
    visibility: 'private',
    createdAt: scheduledAt - 86400000,
    updatedAt: scheduledAt - 86400000,
    revision: 1,
    deletedAt: null
  }
}

test('month grid is Monday-first, has 42 cells and marks calendar state', () => {
  const grid = buildMonthGrid(2026, 7, [], '2026-08-02', '2026-08-02')

  assert.equal(grid.length, 42)
  assert.equal(grid[0].localDate, '2026-07-27')
  assert.equal(grid.at(-1).localDate, '2026-09-06')
  assert.deepEqual(grid.find((item) => item.localDate === '2026-08-02'), {
    localDate: '2026-08-02',
    dayNumber: 2,
    currentMonth: true,
    today: true,
    selected: true,
    dateState: 'today',
    eventTypes: [],
    reminderTypes: [],
    hasReminder: false
  })
})

test('month grid distinguishes past, today and future with reminder markers', () => {
  const reminders = [reminder('rmd_20260803_a123456789', 'medication', '2026-08-03', '12:30')]
  const grid = buildMonthGrid(2026, 7, [], '2026-08-03', '2026-08-02', reminders)

  assert.equal(grid.find((day) => day.localDate === '2026-08-01').dateState, 'past')
  assert.equal(grid.find((day) => day.localDate === '2026-08-02').dateState, 'today')
  assert.equal(grid.find((day) => day.localDate === '2026-08-03').dateState, 'future')
  assert.deepEqual(grid.find((day) => day.localDate === '2026-08-03').reminderTypes, ['medication'])
  assert.equal(grid.find((day) => day.localDate === '2026-08-03').hasReminder, true)
})

test('month grid emits one dot per active event type', () => {
  const events = [
    event('evt_20260802_a123456789', 'medication', '2026-08-02', '08:00'),
    event('evt_20260802_b123456789', 'medication', '2026-08-02', '09:00'),
    event('evt_20260802_c123456789', 'examination', '2026-08-02', '10:00'),
    event('evt_20260802_d123456789', 'surgery', '2026-08-02', '11:00', 1785668400001)
  ]
  const day = buildMonthGrid(2026, 7, events, '2026-08-02', '2026-08-02')
    .find((item) => item.localDate === '2026-08-02')

  assert.deepEqual(day.eventTypes, ['medication', 'examination'])
  assert.equal(day.selected, true)
})

test('ledger sorts by occurredAt then eventId and ignores deleted records', () => {
  const timeline = buildDayTimeline([
    event('evt_20260802_c123456789', 'surgery', '2026-08-02', '12:00', 1785668400001),
    event('evt_20260802_b123456789', 'examination', '2026-08-02', '10:00'),
    event('evt_20260802_a123456789', 'medication', '2026-08-02', '08:00'),
    event('evt_20260802_aa12345678', 'emotion', '2026-08-02', '08:00')
  ], '2026-08-02')

  assert.deepEqual(timeline.map((item) => item.eventId), [
    'evt_20260802_a123456789',
    'evt_20260802_aa12345678',
    'evt_20260802_b123456789'
  ])
})

test('reminder timeline keeps overdue arrangements visible without completing them', () => {
  const items = buildReminderTimeline([
    reminder('rmd_20260803_b123456789', 'treatment', '2026-08-03', '18:00'),
    reminder('rmd_20260803_a123456789', 'medication', '2026-08-03', '08:00'),
    reminder('rmd_20260803_c123456789', 'surgery', '2026-08-03', '09:00', 'cancelled')
  ], '2026-08-03', new Date('2026-08-03T12:00:00').getTime())

  assert.deepEqual(items.map((item) => item.reminderId), [
    'rmd_20260803_a123456789',
    'rmd_20260803_b123456789'
  ])
  assert.equal(items[0].overdue, true)
  assert.equal(items[1].overdue, false)
  assert.equal(items[0].kindLabel, '未来安排')
})

test('calendar day mode distinguishes past, today and future without color', () => {
  assert.equal(calendarDayMode('2026-08-01', '2026-08-02'), 'past')
  assert.equal(calendarDayMode('2026-08-02', '2026-08-02'), 'today')
  assert.equal(calendarDayMode('2026-08-03', '2026-08-02'), 'future')
})

test('summary echoes literal stored values without interpreting them', () => {
  const medication = event('evt_20260802_a123456789', 'medication', '2026-08-02', '08:00')
  medication.items = [{ itemId: 'itm_12345678', catalogItemId: null, labelSnapshot: '来曲唑', source: 'custom' }]
  medication.details = { doseValue: '1', doseUnit: '片', route: '口服' }
  medication.note = '照实际记录'

  assert.deepEqual(summarizeHealthEvent(medication), {
    eventId: medication.eventId,
    eventType: 'medication',
    typeLabel: '用药',
    localDate: '2026-08-02',
    localTime: '08:00',
    label: '来曲唑',
    detailLines: ['1 片', '口服'],
    note: '照实际记录'
  })
})

test('combination summaries show all one or two items and compact three or more', () => {
  const examination = event('evt_20260802_b123456789', 'examination', '2026-08-02', '09:00')
  examination.items = [
    { itemId: 'itm_12345678', catalogItemId: 'exam-blood-routine', labelSnapshot: '血常规', source: 'catalog' },
    { itemId: 'itm_23456789', catalogItemId: 'exam-liver-function', labelSnapshot: '肝功能', source: 'catalog' }
  ]
  assert.equal(summarizeHealthEvent(examination).label, '血常规、肝功能')
  examination.items.push({ itemId: 'itm_34567890', catalogItemId: null, labelSnapshot: '心电图', source: 'custom' })
  assert.equal(summarizeHealthEvent(examination).label, '血常规、肝功能等 3 项')
})

test('month shifting handles year boundaries without mutating inputs', () => {
  assert.deepEqual(shiftMonth(2026, 0, -1), { year: 2025, monthIndex: 11 })
  assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, monthIndex: 0 })
})
