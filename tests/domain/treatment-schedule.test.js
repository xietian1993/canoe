const test = require('node:test')
const assert = require('node:assert/strict')

const {
  MATERIALIZATION_WINDOW_DAYS,
  addLocalDays,
  buildSchedule,
  buildSchedulePreview,
  sliceScheduleWindow,
  validateLocalDate
} = require('../../miniprogram/domain/treatment-schedule')

test('generates 7, 14 and 21 day natural-date schedules across month boundaries', () => {
  for (const [everyDays, expected] of [
    [7, ['2026-08-28', '2026-09-04', '2026-09-11']],
    [14, ['2026-08-28', '2026-09-11', '2026-09-25']],
    [21, ['2026-08-28', '2026-09-18', '2026-10-09']]
  ]) {
    const result = buildSchedule({
      startDate: '2026-08-28',
      scheduleRule: { kind: 'interval', everyDays },
      scheduleEnd: { kind: 'count', count: 3 }
    })
    assert.deepEqual(result.data.dates, expected)
  }
})

test('generates weekday radiation entries until the selected count', () => {
  const result = buildSchedule({
    startDate: '2026-08-03',
    scheduleRule: { kind: 'weekdays', weekdays: [1, 2, 3, 4, 5] },
    scheduleEnd: { kind: 'count', count: 7 }
  })
  assert.deepEqual(result.data.dates, [
    '2026-08-03', '2026-08-04', '2026-08-05', '2026-08-06',
    '2026-08-07', '2026-08-10', '2026-08-11'
  ])
})

test('rejects an end-date weekday schedule that contains no treatment date', () => {
  const result = buildSchedule({
    startDate: '2026-08-03',
    scheduleRule: { kind: 'weekdays', weekdays: [0] },
    scheduleEnd: { kind: 'end-date', endDate: '2026-08-03' }
  })

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'SCHEDULE_HAS_NO_DATES')
})

test('rejects infinite, malformed and over-ten-year schedules', () => {
  assert.equal(buildSchedule({ startDate: '2026-08-01', scheduleRule: { kind: 'daily' } }).error.code, 'SCHEDULE_END_REQUIRED')
  assert.equal(buildSchedule({ startDate: '2026-02-30', scheduleRule: { kind: 'daily' }, scheduleEnd: { kind: 'count', count: 2 } }).error.code, 'INVALID_LOCAL_DATE')
  assert.equal(buildSchedule({ startDate: '2026-08-01', scheduleRule: { kind: 'interval', everyDays: 0 }, scheduleEnd: { kind: 'count', count: 2 } }).error.code, 'INVALID_INTERVAL')
  assert.equal(buildSchedule({
    startDate: '2026-01-01',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'end-date', endDate: '2036-01-02' }
  }).error.code, 'MAX_PLAN_SPAN_EXCEEDED')
})

test('handles leap-year dates with strict local-date helpers', () => {
  assert.equal(validateLocalDate('2024-02-29'), true)
  assert.equal(validateLocalDate('2023-02-29'), false)
  assert.equal(addLocalDays('2024-02-28', 1), '2024-02-29')
  assert.equal(addLocalDays('2024-02-29', 1), '2024-03-01')
})

test('normalizes explicit dates and derives their count', () => {
  const result = buildSchedule({
    startDate: '2026-08-01',
    scheduleRule: { kind: 'explicit-dates', dates: ['2026-08-10', '2026-08-03', '2026-08-10'] }
  })
  assert.equal(result.ok, true)
  assert.deepEqual(result.data, {
    dates: ['2026-08-03', '2026-08-10'],
    totalCount: 2,
    firstDate: '2026-08-03',
    lastDate: '2026-08-10'
  })
})

test('includes a valid end date and caps generated dates at it', () => {
  const result = buildSchedule({
    startDate: '2026-08-28',
    scheduleRule: { kind: 'interval', everyDays: 7 },
    scheduleEnd: { kind: 'end-date', endDate: '2026-09-10' }
  })
  assert.deepEqual(result.data.dates, ['2026-08-28', '2026-09-04'])
})

test('includes an end date exactly ten years after the start date', () => {
  const result = buildSchedule({
    startDate: '2024-01-01',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'end-date', endDate: '2034-01-01' }
  })
  assert.equal(result.ok, true)
  assert.equal(result.data.lastDate, '2034-01-01')
})

test('allows a weekday schedule through its exact ten-year end date', () => {
  const result = buildSchedule({
    startDate: '2024-01-01',
    scheduleRule: { kind: 'weekdays', weekdays: [1] },
    scheduleEnd: { kind: 'end-date', endDate: '2034-01-01' }
  })
  assert.equal(result.ok, true)
  assert.equal(result.data.lastDate, '2033-12-26')
})

test('supports a count-one schedule at the four-digit date limit', () => {
  const result = buildSchedule({
    startDate: '9999-01-01',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'count', count: 1 }
  })
  assert.deepEqual(result, {
    ok: true,
    data: { dates: ['9999-01-01'], totalCount: 1, firstDate: '9999-01-01', lastDate: '9999-01-01' }
  })
})

test('does not emit five-digit dates when a schedule crosses the local-date limit', () => {
  const result = buildSchedule({
    startDate: '9999-12-31',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'count', count: 2 }
  })
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'MAX_PLAN_SPAN_EXCEEDED')
})

test('includes the final daily occurrence at the maximum local date', () => {
  const result = buildSchedule({
    startDate: '9999-12-30',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'end-date', endDate: '9999-12-31' }
  })
  assert.deepEqual(result.data.dates, ['9999-12-30', '9999-12-31'])
})

test('includes selected weekday occurrences through the maximum local date', () => {
  const result = buildSchedule({
    startDate: '9999-12-30',
    scheduleRule: { kind: 'weekdays', weekdays: [4, 5] },
    scheduleEnd: { kind: 'end-date', endDate: '9999-12-31' }
  })
  assert.deepEqual(result.data.dates, ['9999-12-30', '9999-12-31'])
})

test('ends successfully on an unselected weekday end date at the local-date limit', () => {
  const result = buildSchedule({
    startDate: '9999-12-30',
    scheduleRule: { kind: 'weekdays', weekdays: [4] },
    scheduleEnd: { kind: 'end-date', endDate: '9999-12-31' }
  })
  assert.deepEqual(result.data.dates, ['9999-12-30'])
})

test('slices a stable 90-day materialization window without renumbering', () => {
  const schedule = buildSchedule({
    startDate: '2026-01-01',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'end-date', endDate: '2028-12-31' }
  }).data
  const window = sliceScheduleWindow(schedule, '2026-08-01', '2026-10-29')
  assert.equal(window[0].sequence, 213)
  assert.equal(window.at(-1).localDate, '2026-10-29')
  assert.equal(window.length, MATERIALIZATION_WINDOW_DAYS)
})

test('caps materialization at 90 natural days while preserving original sequence numbers', () => {
  const schedule = buildSchedule({
    startDate: '2026-01-01',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'end-date', endDate: '2027-12-31' }
  }).data
  const window = sliceScheduleWindow(schedule, '2026-08-01', '2027-07-31')
  assert.equal(window.length, MATERIALIZATION_WINDOW_DAYS)
  assert.equal(window[0].sequence, 213)
  assert.equal(window.at(-1).localDate, '2026-10-29')
})

test('slices an occurrence on the maximum local date', () => {
  const window = sliceScheduleWindow({ dates: ['9999-12-31'] }, '9999-12-31', '9999-12-31')
  assert.deepEqual(window, [{ sequence: 1, localDate: '9999-12-31' }])
})

test('builds preview pages without changing schedule summary', () => {
  const preview = buildSchedulePreview({
    startDate: '2026-08-01',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'count', count: 4 }
  }, { page: 2, pageSize: 2 })
  assert.deepEqual(preview.data, {
    dates: ['2026-08-03', '2026-08-04'],
    totalCount: 4,
    firstDate: '2026-08-01',
    lastDate: '2026-08-04',
    page: 2,
    pageSize: 2,
    totalPages: 2
  })
})
