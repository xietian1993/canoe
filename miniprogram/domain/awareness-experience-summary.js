const { validateAwarenessObservation } = require('./breast-awareness')
const { buildLocalDateWindow } = require('../subpackages/wellness/domain/wellness-trend')
const {
  isStoredSleepSession,
  isStoredWeightRecord
} = require('../subpackages/wellness/domain/wellness-record')

const OBSERVATION_STATUS_LABELS = Object.freeze({
  'not-decided': '待整理',
  'prepare-appointment': '准备咨询',
  'appointment-made': '已预约',
  discussed: '已讨论'
})

const RECORD_ROUTES = Object.freeze({
  observation: '/pages/breast-awareness/breast-awareness',
  sleep: '/subpackages/wellness/pages/record/record?type=sleep',
  weight: '/subpackages/wellness/pages/record/record?type=weight'
})

function isLocalDate(value) {
  return buildLocalDateWindow(value, 1).length === 1
}

function sourceState(result) {
  if (result && result.ok === true && Array.isArray(result.data)) return { ok: true }
  if (result && result.ok === false) return {
    ok: false,
    error: result.error && typeof result.error === 'object' ? { ...result.error } : {}
  }
  return { ok: false, error: { code: 'INVALID_SOURCE_DATA' } }
}

function sourceEntries(result) {
  return result && result.ok === true && Array.isArray(result.data) ? result.data : []
}

function observationItem(entry) {
  if (!validateAwarenessObservation(entry).ok || !isLocalDate(entry.observedAt)) return null
  return {
    id: entry.id,
    sourceId: entry.id,
    type: 'observation',
    localDate: entry.observedAt,
    title: '观察卡',
    statusLabel: OBSERVATION_STATUS_LABELS[entry.nextStep],
    route: RECORD_ROUTES.observation
  }
}

function sleepItem(entry) {
  if (!isStoredSleepSession(entry) || !isLocalDate(entry.wakeDate)) return null
  return {
    id: entry.sessionId,
    sourceId: entry.sessionId,
    type: 'sleep',
    localDate: entry.wakeDate,
    title: '睡眠记录',
    statusLabel: '已记录',
    route: RECORD_ROUTES.sleep
  }
}

function weightItem(entry) {
  if (!isStoredWeightRecord(entry) || !isLocalDate(entry.localDate)) return null
  return {
    id: entry.recordId,
    sourceId: entry.recordId,
    type: 'weight',
    localDate: entry.localDate,
    title: '体重记录',
    statusLabel: '已记录',
    route: RECORD_ROUTES.weight
  }
}

function compareItems(left, right) {
  return right.localDate.localeCompare(left.localDate) || left.id.localeCompare(right.id)
}

function buildAwarenessRecordProjection({ observationsResult, sleepResult, weightResult } = {}) {
  const observationItems = sourceEntries(observationsResult).map(observationItem).filter(Boolean)
  const sleepItems = sourceEntries(sleepResult).map(sleepItem).filter(Boolean)
  const weightItems = sourceEntries(weightResult).map(weightItem).filter(Boolean)
  const items = [...observationItems, ...sleepItems, ...weightItems].sort(compareItems)

  return {
    items,
    counts: {
      all: items.length,
      observation: observationItems.length,
      sleep: sleepItems.length,
      weight: weightItems.length
    },
    sources: {
      observation: sourceState(observationsResult),
      sleep: sourceState(sleepResult),
      weight: sourceState(weightResult)
    }
  }
}

function validObservations(entries) {
  return (Array.isArray(entries) ? entries : []).filter((entry) => (
    validateAwarenessObservation(entry).ok && isLocalDate(entry.observedAt)
  ))
}

function recentRecordExists(entries, validator, dateFor, today) {
  const recentDates = new Set(buildLocalDateWindow(today, 30))
  return (Array.isArray(entries) ? entries : []).some((entry) => (
    validator(entry) && recentDates.has(dateFor(entry))
  ))
}

function buildAwarenessCompanionSummary({ observations, sleepSessions, weightRecords, today } = {}) {
  const valid = validObservations(observations)
  const observationDates = valid.map((entry) => entry.observedAt)

  return {
    observationCount: valid.length,
    latestObservationDate: observationDates.length ? observationDates.sort().at(-1) : null,
    hasPrepareConsultation: valid.some((entry) => entry.nextStep === 'prepare-appointment'),
    hasRecentSleep: recentRecordExists(sleepSessions, isStoredSleepSession, (entry) => entry.wakeDate, today),
    hasRecentWeight: recentRecordExists(weightRecords, isStoredWeightRecord, (entry) => entry.localDate, today)
  }
}

module.exports = {
  buildAwarenessRecordProjection,
  buildAwarenessCompanionSummary
}
