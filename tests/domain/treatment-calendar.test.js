const test = require('node:test')
const assert = require('node:assert/strict')

const {
  buildDayTimeline,
  buildMonthGrid,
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
    schemaVersion: 2,
    eventId,
    eventType,
    occurredAt,
    localDate,
    localTime,
    timezoneOffset: new Date(occurredAt).getTimezoneOffset(),
    stageId: 'radio-chemo-adjuvant',
    catalogItemId: null,
    labelSnapshot: eventType,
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
    eventTypes: []
  })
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

test('summary echoes literal stored values without interpreting them', () => {
  const medication = event('evt_20260802_a123456789', 'medication', '2026-08-02', '08:00')
  medication.labelSnapshot = '来曲唑'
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

test('month shifting handles year boundaries without mutating inputs', () => {
  assert.deepEqual(shiftMonth(2026, 0, -1), { year: 2025, monthIndex: 11 })
  assert.deepEqual(shiftMonth(2026, 11, 1), { year: 2027, monthIndex: 0 })
})
