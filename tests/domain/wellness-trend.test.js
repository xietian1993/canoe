const test = require('node:test')
const assert = require('node:assert/strict')

const {
  buildLocalDateWindow,
  buildSleepTrend,
  buildWeightTrend,
  buildSleepBarGeometry,
  buildWeightLineGeometry
} = require('../../miniprogram/subpackages/wellness/domain/wellness-trend')

function sleep(localDate, minutes, suffix = 'a') {
  const wakeAt = new Date(`${localDate}T08:00:00`).getTime()
  return {
    schemaVersion: 1,
    sessionId: `slp_${localDate.replaceAll('-', '')}_${suffix}record`,
    sleepAt: wakeAt - minutes * 60 * 1000,
    wakeAt,
    wakeDate: localDate,
    createdAt: wakeAt,
    updatedAt: wakeAt
  }
}

function weight(localDate, valueKg) {
  const measuredAt = new Date(`${localDate}T09:00:00`).getTime()
  return {
    schemaVersion: 1,
    recordId: `wgt_${localDate.replaceAll('-', '')}`,
    localDate,
    measuredAt,
    valueKg,
    inputUnit: 'kg',
    createdAt: measuredAt,
    updatedAt: measuredAt
  }
}

test('local date windows include today across month and year boundaries', () => {
  assert.deepEqual(buildLocalDateWindow('2026-01-01', 7), [
    '2025-12-26', '2025-12-27', '2025-12-28', '2025-12-29', '2025-12-30', '2025-12-31', '2026-01-01'
  ])
  assert.equal(buildLocalDateWindow('2026-08-12', 30).length, 30)
  assert.deepEqual(buildLocalDateWindow('2026-08-12', 7), [
    '2026-08-06', '2026-08-07', '2026-08-08', '2026-08-09', '2026-08-10', '2026-08-11', '2026-08-12'
  ])
})

test('sleep trend aggregates wake-date segments and retains missing days without zero fill', () => {
  const dates = ['2026-08-10', '2026-08-11', '2026-08-12']
  const series = buildSleepTrend([sleep('2026-08-12', 420), sleep('2026-08-12', 30, 'b')], dates)

  assert.deepEqual(series.map((item) => [item.localDate, item.state, item.totalMinutes]), [
    ['2026-08-10', 'missing', null],
    ['2026-08-11', 'missing', null],
    ['2026-08-12', 'recorded', 450]
  ])
  assert.equal(series[2].segments.length, 2)
})

test('weight trend labels canonical values in the preferred unit and keeps no-data rows explicit', () => {
  const dates = ['2026-08-10', '2026-08-11']
  assert.deepEqual(buildWeightTrend([weight('2026-08-10', 60)], dates, 'kg'), [
    { localDate: '2026-08-10', state: 'recorded', value: 60, label: '60.0 kg' },
    { localDate: '2026-08-11', state: 'missing', value: null, label: '未记录' }
  ])
  assert.equal(buildWeightTrend([weight('2026-08-10', 60)], dates, 'jin')[0].label, '120.0 斤')
})

test('weight line breaks across a missing date', () => {
  const series = buildWeightTrend([
    weight('2026-08-10', 60),
    weight('2026-08-12', 61)
  ], ['2026-08-10', '2026-08-11', '2026-08-12'], 'kg')
  const geometry = buildWeightLineGeometry(series, 300, 160)
  assert.equal(series[1].state, 'missing')
  assert.equal(geometry.lineSegments.length, 0)
  assert.equal(geometry.points.length, 2)
})

test('chart geometry keeps one weight point visible, pads equal values, and uses supplied canvas dimensions', () => {
  const single = buildWeightLineGeometry(buildWeightTrend([weight('2026-08-10', 60)], ['2026-08-10'], 'kg'), 300, 160)
  assert.equal(single.width, 300)
  assert.equal(single.height, 160)
  assert.equal(single.points.length, 1)
  assert.equal(single.lineSegments.length, 0)

  const equal = buildWeightLineGeometry(buildWeightTrend([weight('2026-08-10', 60), weight('2026-08-11', 60)], ['2026-08-10', '2026-08-11'], 'kg'), 300, 160)
  assert.ok(equal.scaleMin < 60)
  assert.ok(equal.scaleMax > 60)
  assert.ok(equal.points.every((point) => point.y > 0 && point.y < 160))

  const bars = buildSleepBarGeometry(buildSleepTrend([sleep('2026-08-10', 480)], ['2026-08-10', '2026-08-11']), 300, 160)
  assert.equal(bars.width, 300)
  assert.equal(bars.height, 160)
  assert.equal(bars.bars.length, 1)
  assert.equal(bars.bars[0].totalMinutes, 480)
})
