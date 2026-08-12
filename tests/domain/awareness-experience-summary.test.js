const test = require('node:test')
const assert = require('node:assert/strict')

const {
  buildAwarenessRecordProjection,
  buildAwarenessCompanionSummary
} = require('../../miniprogram/domain/awareness-experience-summary')

function observation({ id, observedAt, nextStep = 'not-decided', note = 'private-change' }) {
  return {
    id,
    observedAt,
    concernType: 'pain',
    note,
    nextStep,
    createdAt: 100,
    updatedAt: 100
  }
}

function sleep({ sessionId, wakeDate, sleepAt, wakeAt }) {
  const [year, month, day] = wakeDate.split('-').map(Number)
  const defaultWakeAt = Date.UTC(year, month - 1, day)
  return {
    schemaVersion: 1,
    sessionId,
    sleepAt: sleepAt === undefined ? defaultWakeAt - 8 * 60 * 60 * 1000 : sleepAt,
    wakeAt: wakeAt === undefined ? defaultWakeAt : wakeAt,
    wakeDate,
    createdAt: wakeAt === undefined ? defaultWakeAt : wakeAt,
    updatedAt: wakeAt === undefined ? defaultWakeAt : wakeAt
  }
}

function weight({ recordId, localDate, valueKg = 62.4 }) {
  const [year, month, day] = localDate.split('-').map(Number)
  const measuredAt = Date.UTC(year, month - 1, day)
  return {
    schemaVersion: 1,
    recordId,
    localDate,
    measuredAt,
    valueKg,
    inputUnit: 'kg',
    createdAt: measuredAt,
    updatedAt: measuredAt
  }
}

test('projects valid daily records in descending local-date order with id tie breaking and category counts', () => {
  const result = buildAwarenessRecordProjection({
    observationsResult: { ok: true, data: [
      observation({ id: 'obs_zzzzzzzz', observedAt: '2026-08-12', nextStep: 'prepare-appointment' }),
      observation({ id: 'obs_aaaaaaaa', observedAt: '2026-08-10' })
    ] },
    sleepResult: { ok: true, data: [
      sleep({ sessionId: 'slp_20260811_summary', wakeDate: '2026-08-11' })
    ] },
    weightResult: { ok: true, data: [
      weight({ recordId: 'wgt_20260812', localDate: '2026-08-12' })
    ] }
  })

  assert.deepEqual(result.items, [
    {
      id: 'obs_zzzzzzzz',
      sourceId: 'obs_zzzzzzzz',
      type: 'observation',
      localDate: '2026-08-12',
      title: '观察卡',
      statusLabel: '准备咨询',
      route: '/pages/breast-awareness/breast-awareness'
    },
    {
      id: 'wgt_20260812',
      sourceId: 'wgt_20260812',
      type: 'weight',
      localDate: '2026-08-12',
      title: '体重记录',
      statusLabel: '已记录',
      route: '/subpackages/wellness/pages/record/record?type=weight'
    },
    {
      id: 'slp_20260811_summary',
      sourceId: 'slp_20260811_summary',
      type: 'sleep',
      localDate: '2026-08-11',
      title: '睡眠记录',
      statusLabel: '已记录',
      route: '/subpackages/wellness/pages/record/record?type=sleep'
    },
    {
      id: 'obs_aaaaaaaa',
      sourceId: 'obs_aaaaaaaa',
      type: 'observation',
      localDate: '2026-08-10',
      title: '观察卡',
      statusLabel: '待整理',
      route: '/pages/breast-awareness/breast-awareness'
    }
  ])
  assert.deepEqual(result.counts, { all: 4, observation: 2, sleep: 1, weight: 1 })
  assert.deepEqual(result.sources, {
    observation: { ok: true },
    sleep: { ok: true },
    weight: { ok: true }
  })
  assert.deepEqual(result.items.map((item) => Object.keys(item).sort()), Array(4).fill([
    'id', 'localDate', 'route', 'sourceId', 'statusLabel', 'title', 'type'
  ]))
})

test('retains the failed source error while projecting entries from other successful sources', () => {
  const sleepError = { code: 'STORAGE_READ_FAILED', message: '暂时没能读取本机健康记录。' }
  const result = buildAwarenessRecordProjection({
    observationsResult: { ok: true, data: [observation({ id: 'obs_12345678', observedAt: '2026-08-12' })] },
    sleepResult: { ok: false, error: sleepError },
    weightResult: { ok: true, data: [weight({ recordId: 'wgt_20260811', localDate: '2026-08-11' })] }
  })

  assert.deepEqual(result.items.map((item) => item.type), ['observation', 'weight'])
  assert.deepEqual(result.sources.sleep, { ok: false, error: sleepError })
  assert.equal(Object.hasOwn(result.sources.sleep, 'data'), false)
})

test('companion summary is an exact privacy whitelist with no detailed record values', () => {
  const input = {
    observations: [observation({ id: 'obs_12345678', observedAt: '2026-08-12', nextStep: 'prepare-appointment' })],
    sleepSessions: [sleep({ sessionId: 'slp_20260811_private', wakeDate: '2026-08-11' })],
    weightRecords: [weight({ recordId: 'wgt_20260812', localDate: '2026-08-12' })],
    today: '2026-08-12',
    familyHistory: { breastCancer: 'first-degree' },
    imaging: 'BI-RADS 3'
  }

  const summary = buildAwarenessCompanionSummary(input)

  assert.deepEqual(Object.keys(summary).sort(), [
    'hasPrepareConsultation', 'hasRecentSleep', 'hasRecentWeight',
    'latestObservationDate', 'observationCount'
  ].sort())
  assert.deepEqual(summary, {
    observationCount: 1,
    latestObservationDate: '2026-08-12',
    hasPrepareConsultation: true,
    hasRecentSleep: true,
    hasRecentWeight: true
  })
  assert.doesNotMatch(JSON.stringify(summary), /private-change|62\.4|sleepAt|familyHistory|BI-RADS/)
})

test('companion summary uses a 30-day inclusive local-date window and excludes future records', () => {
  const today = '2026-08-12'
  const summary = buildAwarenessCompanionSummary({
    observations: [],
    sleepSessions: [
      sleep({ sessionId: 'slp_20260714_recent', wakeDate: '2026-07-14' }),
      sleep({ sessionId: 'slp_20260713_expired', wakeDate: '2026-07-13' }),
      sleep({ sessionId: 'slp_20260813_future', wakeDate: '2026-08-13' })
    ],
    weightRecords: [
      weight({ recordId: 'wgt_20260714', localDate: '2026-07-14' }),
      weight({ recordId: 'wgt_20260713', localDate: '2026-07-13' }),
      weight({ recordId: 'wgt_20260813', localDate: '2026-08-13' })
    ],
    today
  })

  assert.equal(summary.hasRecentSleep, true)
  assert.equal(summary.hasRecentWeight, true)

  const noValidRecentRecords = buildAwarenessCompanionSummary({
    observations: [],
    sleepSessions: [sleep({ sessionId: 'slp_20260713_expired', wakeDate: '2026-07-13' })],
    weightRecords: [weight({ recordId: 'wgt_20260813', localDate: '2026-08-13' })],
    today
  })
  assert.equal(noValidRecentRecords.hasRecentSleep, false)
  assert.equal(noValidRecentRecords.hasRecentWeight, false)
})
