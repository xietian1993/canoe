const { STAGES } = require('./stages')
const { TREATMENT_TYPES, buildSchedule, validateLocalDate } = require('./treatment-schedule')

const SCHEMA_VERSION = 1
const PLAN_STATES_AT_CREATION = Object.freeze(['not-started', 'in-progress', 'completed'])
const PLAN_STATUSES = Object.freeze(['active', 'paused', 'completed', 'archived'])
const OCCURRENCE_STATES = Object.freeze(['pending', 'needs-review', 'completed', 'skipped', 'cancelled'])
const COMPLETION_SOURCES = Object.freeze(['today', 'history-backfill'])
const STAGE_IDS = new Set(STAGES.map((stage) => stage.id))

const PLAN_INPUT_FIELDS = Object.freeze(['stageId', 'treatmentType', 'title', 'planStateAtCreation', 'scheduleRule', 'startDate', 'scheduleEnd'])
const PLAN_STORED_FIELDS = Object.freeze(['schemaVersion', 'planId', ...PLAN_INPUT_FIELDS, 'status', 'visibility', 'createdAt', 'updatedAt', 'revision'])
const OCCURRENCE_STORED_FIELDS = Object.freeze([
  'schemaVersion', 'occurrenceId', 'planId', 'sequence', 'plannedDate', 'scheduledDate',
  'actualDate', 'state', 'completedEventId', 'completionSource', 'createdAt', 'updatedAt', 'revision'
])
const PLAN_ID_PATTERN = /^tpl_[A-Za-z0-9_-]{8,80}$/
const OCCURRENCE_ID_PATTERN = /^toc_tpl_[A-Za-z0-9_-]{8,80}_[0-9]*[1-9][0-9]*$/
const EVENT_ID_PATTERN = /^evt_plan_[a-f0-9]{32}$/
const MAX_TITLE_LENGTH = 60
let nextPlanIdSequence = 0

function failure(code) {
  return { ok: false, error: { code } }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function hasOnlyKeys(value, fields, allowMissing = false) {
  if (!isPlainObject(value)) return false
  const actual = Object.keys(value).sort()
  const expected = [...fields].sort()
  return allowMissing
    ? actual.every((key) => expected.includes(key))
    : actual.length === expected.length && actual.every((key, index) => key === expected[index])
}

function hasExactKeys(value, fields) {
  return hasOnlyKeys(value, fields, false)
}

function isSafeTimestamp(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function createPlanId(now, randomText) {
  const safeNow = isSafeTimestamp(now) ? now : Date.now()
  if (randomText !== undefined) {
    const suffix = String(randomText).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48) || 'local'
    return `tpl_${safeNow.toString(36)}_${suffix}`.padEnd(12, '0')
  }
  const randomFragment = Math.random().toString(36).slice(2).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48) || '0'
  nextPlanIdSequence += 1
  const suffix = `${randomFragment}_${nextPlanIdSequence.toString(36)}`
  return `tpl_${safeNow.toString(36)}_${suffix}`.padEnd(12, '0')
}

function occurrenceIdFor(planId, sequence) {
  if (typeof planId !== 'string' || !PLAN_ID_PATTERN.test(planId) || !Number.isSafeInteger(sequence) || sequence < 1) return null
  return `toc_${planId}_${String(sequence).padStart(4, '0')}`
}

function isTreatmentOccurrenceId(value) {
  return typeof value === 'string' && OCCURRENCE_ID_PATTERN.test(value)
}

function fnv1a(value) {
  let hash = 2166136261
  for (const character of value) {
    hash ^= character.codePointAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function eventIdForOccurrence(occurrenceId) {
  if (!isTreatmentOccurrenceId(occurrenceId)) return null
  return `evt_plan_${[0, 1, 2, 3].map((salt) => fnv1a(`${salt}|${occurrenceId}`)).join('')}`
}

function normalizeScheduleFields(input, schedule) {
  const rule = input.scheduleRule
  if (!isPlainObject(rule)) return failure('INVALID_SCHEDULE_RULE')
  if (rule.kind === 'interval') {
    if (!hasExactKeys(rule, ['kind', 'everyDays'])) return failure('INVALID_SCHEDULE_RULE')
  } else if (rule.kind === 'weekdays') {
    if (!hasExactKeys(rule, ['kind', 'weekdays'])) return failure('INVALID_SCHEDULE_RULE')
  } else if (rule.kind === 'daily') {
    if (!hasExactKeys(rule, ['kind'])) return failure('INVALID_SCHEDULE_RULE')
  } else if (rule.kind === 'explicit-dates') {
    if (!hasExactKeys(rule, ['kind', 'dates'])) return failure('INVALID_SCHEDULE_RULE')
  } else {
    return failure('INVALID_SCHEDULE_RULE')
  }

  if (rule.kind === 'explicit-dates') {
    if (input.scheduleEnd !== undefined && (!hasExactKeys(input.scheduleEnd, ['kind', 'count']) || input.scheduleEnd.kind !== 'count' || input.scheduleEnd.count !== schedule.data.totalCount)) return failure('INVALID_SCHEDULE_END')
    return {
      ok: true,
      data: {
        scheduleRule: { kind: 'explicit-dates', dates: [...schedule.data.dates] },
        scheduleEnd: { kind: 'count', count: schedule.data.totalCount }
      }
    }
  }

  const end = input.scheduleEnd
  if (!isPlainObject(end)) return failure('INVALID_SCHEDULE_END')
  if (end.kind === 'count') {
    if (!hasExactKeys(end, ['kind', 'count'])) return failure('INVALID_SCHEDULE_END')
  } else if (end.kind === 'end-date') {
    if (!hasExactKeys(end, ['kind', 'endDate'])) return failure('INVALID_SCHEDULE_END')
  } else if (end.kind === 'start-only') {
    if (!hasExactKeys(end, ['kind'])) return failure('INVALID_SCHEDULE_END')
  } else {
    return failure('INVALID_SCHEDULE_END')
  }

  const scheduleRule = rule.kind === 'weekdays'
    ? { kind: 'weekdays', weekdays: [...new Set(rule.weekdays)].sort((left, right) => left - right) }
    : rule.kind === 'interval'
      ? { kind: 'interval', everyDays: rule.everyDays }
      : { kind: 'daily' }
  const scheduleEnd = end.kind === 'count'
    ? { kind: 'count', count: end.count }
    : end.kind === 'end-date'
      ? { kind: 'end-date', endDate: end.endDate }
      : { kind: 'start-only' }
  return { ok: true, data: { scheduleRule, scheduleEnd } }
}

function normalizePlanInput(input) {
  if (!isPlainObject(input)) return failure('INVALID_PLAN_INPUT')
  const unknown = Object.keys(input).find((key) => !PLAN_INPUT_FIELDS.includes(key))
  if (unknown) return failure('UNKNOWN_FIELD')
  if (!STAGE_IDS.has(input.stageId)) return failure('INVALID_STAGE')
  if (!TREATMENT_TYPES.includes(input.treatmentType)) return failure('INVALID_TREATMENT_TYPE')
  if (!PLAN_STATES_AT_CREATION.includes(input.planStateAtCreation)) return failure('INVALID_PLAN_STATE_AT_CREATION')
  if (typeof input.startDate !== 'string' || !validateLocalDate(input.startDate)) return failure('INVALID_LOCAL_DATE')
  if (input.title !== undefined && (typeof input.title !== 'string' || Array.from(input.title.trim()).length > MAX_TITLE_LENGTH)) return failure('INVALID_TITLE')

  const schedule = buildSchedule({
    startDate: input.startDate,
    scheduleRule: input.scheduleRule,
    scheduleEnd: input.scheduleEnd
  })
  if (!schedule.ok) return schedule

  const scheduleFields = normalizeScheduleFields(input, schedule)
  if (!scheduleFields.ok) return scheduleFields

  const title = typeof input.title === 'string' && input.title.trim() ? input.title.trim() : '治疗安排'
  return {
    ok: true,
    data: {
      stageId: input.stageId,
      treatmentType: input.treatmentType,
      title,
      planStateAtCreation: input.planStateAtCreation,
      scheduleRule: scheduleFields.data.scheduleRule,
      startDate: input.startDate,
      scheduleEnd: scheduleFields.data.scheduleEnd
    }
  }
}

function createTreatmentPlan(input, context = {}) {
  const now = context.now === undefined ? Date.now() : context.now
  if (!isSafeTimestamp(now)) return failure('INVALID_TIMESTAMP')
  const normalized = normalizePlanInput(input)
  if (!normalized.ok) return normalized
  const planId = context.planId || createPlanId(now, context.randomText)
  if (typeof planId !== 'string' || !PLAN_ID_PATTERN.test(planId)) return failure('INVALID_PLAN_ID')
  return {
    ok: true,
    data: {
      schemaVersion: SCHEMA_VERSION,
      planId,
      ...normalized.data,
      status: 'active',
      visibility: 'private',
      createdAt: now,
      updatedAt: now,
      revision: 1
    }
  }
}

function isStoredTreatmentPlan(value) {
  if (!hasOnlyKeys(value, PLAN_STORED_FIELDS)) return false
  if (value.schemaVersion !== SCHEMA_VERSION || typeof value.planId !== 'string' || !PLAN_ID_PATTERN.test(value.planId)) return false
  if (!PLAN_STATUSES.includes(value.status) || value.visibility !== 'private') return false
  if (!isSafeTimestamp(value.createdAt) || !isSafeTimestamp(value.updatedAt) || value.updatedAt < value.createdAt) return false
  if (!Number.isSafeInteger(value.revision) || value.revision < 1) return false
  const normalized = normalizePlanInput(Object.fromEntries(PLAN_INPUT_FIELDS.map((field) => [field, value[field]])))
  return normalized.ok && JSON.stringify(normalized.data.scheduleRule) === JSON.stringify(value.scheduleRule) && JSON.stringify(normalized.data.scheduleEnd) === JSON.stringify(value.scheduleEnd)
}

function createOccurrence(plan, sequence, date, context = {}) {
  if (!isStoredTreatmentPlan(plan)) return failure('INVALID_STORED_PLAN')
  if (!Number.isSafeInteger(sequence) || sequence < 1) return failure('INVALID_SEQUENCE')
  if (!validateLocalDate(date)) return failure('INVALID_LOCAL_DATE')
  const now = context.now === undefined ? Date.now() : context.now
  if (!isSafeTimestamp(now)) return failure('INVALID_TIMESTAMP')
  const state = context.state || 'pending'
  if (!['pending', 'needs-review'].includes(state)) return failure('INVALID_OCCURRENCE_STATE')
  return {
    ok: true,
    data: {
      schemaVersion: SCHEMA_VERSION,
      occurrenceId: occurrenceIdFor(plan.planId, sequence),
      planId: plan.planId,
      sequence,
      plannedDate: date,
      scheduledDate: date,
      actualDate: null,
      state,
      completedEventId: null,
      completionSource: null,
      createdAt: now,
      updatedAt: now,
      revision: 1
    }
  }
}

function isStoredTreatmentOccurrence(value) {
  if (!hasOnlyKeys(value, OCCURRENCE_STORED_FIELDS)) return false
  if (value.schemaVersion !== SCHEMA_VERSION || typeof value.planId !== 'string' || !PLAN_ID_PATTERN.test(value.planId)) return false
  if (!Number.isSafeInteger(value.sequence) || value.sequence < 1 || value.occurrenceId !== occurrenceIdFor(value.planId, value.sequence)) return false
  if (!validateLocalDate(value.plannedDate) || !validateLocalDate(value.scheduledDate) || !OCCURRENCE_STATES.includes(value.state)) return false
  if (!isSafeTimestamp(value.createdAt) || !isSafeTimestamp(value.updatedAt) || value.updatedAt < value.createdAt || !Number.isSafeInteger(value.revision) || value.revision < 1) return false
  if (value.state === 'completed') {
    return validateLocalDate(value.actualDate) && value.completedEventId === eventIdForOccurrence(value.occurrenceId) && COMPLETION_SOURCES.includes(value.completionSource)
  }
  return value.actualDate === null && value.completedEventId === null && value.completionSource === null
}

function rescheduleOccurrence(occurrence, nextDate, now = Date.now()) {
  if (!isStoredTreatmentOccurrence(occurrence)) return failure('INVALID_STORED_OCCURRENCE')
  if (!['pending', 'needs-review'].includes(occurrence.state)) return failure('OCCURRENCE_TERMINAL')
  if (!validateLocalDate(nextDate)) return failure('INVALID_LOCAL_DATE')
  if (!isSafeTimestamp(now) || now < occurrence.createdAt) return failure('INVALID_TIMESTAMP')
  return { ok: true, data: { ...occurrence, scheduledDate: nextDate, updatedAt: now, revision: occurrence.revision + 1 } }
}

function changeOccurrenceState(occurrence, state, now = Date.now(), details = {}) {
  if (!isStoredTreatmentOccurrence(occurrence)) return failure('INVALID_STORED_OCCURRENCE')
  if (!OCCURRENCE_STATES.includes(state)) return failure('INVALID_OCCURRENCE_STATE')
  if (!['pending', 'needs-review'].includes(occurrence.state)) return failure('INVALID_OCCURRENCE_TRANSITION')
  if (!isSafeTimestamp(now) || now < occurrence.createdAt) return failure('INVALID_TIMESTAMP')
  if (state === 'completed') {
    if (!validateLocalDate(details.actualDate) || details.completedEventId !== eventIdForOccurrence(occurrence.occurrenceId) || !COMPLETION_SOURCES.includes(details.completionSource)) return failure('COMPLETION_DETAILS_REQUIRED')
    return { ok: true, data: { ...occurrence, state, actualDate: details.actualDate, completedEventId: details.completedEventId, completionSource: details.completionSource, updatedAt: now, revision: occurrence.revision + 1 } }
  }
  return { ok: true, data: { ...occurrence, state, actualDate: null, completedEventId: null, completionSource: null, updatedAt: now, revision: occurrence.revision + 1 } }
}

function changePlanStatus(plan, status, now = Date.now()) {
  if (!isStoredTreatmentPlan(plan)) return failure('INVALID_STORED_PLAN')
  if (!PLAN_STATUSES.includes(status) || !isSafeTimestamp(now) || now < plan.createdAt) return failure('INVALID_STATUS_TRANSITION')
  const allowed = (plan.status === 'active' && ['paused', 'completed', 'archived'].includes(status)) ||
    (plan.status === 'paused' && ['active', 'completed', 'archived'].includes(status))
  if (!allowed) return failure('INVALID_STATUS_TRANSITION')
  return { ok: true, data: { ...plan, status, updatedAt: now, revision: plan.revision + 1 } }
}

function isHistoryReviewableOccurrence(occurrence, options = {}) {
  if (!occurrence || !validateLocalDate(occurrence.plannedDate)) return false
  const today = validateLocalDate(options.today) ? options.today : null
  if (occurrence.state === 'needs-review') return !today || occurrence.plannedDate <= today
  return occurrence.state === 'pending'
    && Boolean(today)
    && occurrence.plannedDate <= today
}

function isDeterministicTreatmentEventForOccurrence(occurrence, event) {
  if (!occurrence || occurrence.state !== 'completed' || !validateLocalDate(occurrence.actualDate)) return false
  const deterministicId = eventIdForOccurrence(occurrence.occurrenceId)
  return typeof deterministicId === 'string'
    && occurrence.completedEventId === deterministicId
    && Boolean(event)
    && event.deletedAt === null
    && event.eventType === 'treatment'
    && event.eventId === deterministicId
    && event.localDate === occurrence.actualDate
}

function compareDuplicateOccurrencePriority(left, right) {
  const leftPriority = [
    left.scheduledDate !== left.plannedDate ? 1 : 0,
    left.state === 'needs-review' ? 1 : 0,
    -left.sequence
  ]
  const rightPriority = [
    right.scheduledDate !== right.plannedDate ? 1 : 0,
    right.state === 'needs-review' ? 1 : 0,
    -right.sequence
  ]
  for (let index = 0; index < leftPriority.length; index += 1) {
    if (leftPriority[index] === rightPriority[index]) continue
    return leftPriority[index] > rightPriority[index] ? 1 : -1
  }
  return 0
}

function previewPlanUpdate(plan, occurrences, input, today) {
  if (!isStoredTreatmentPlan(plan)) return failure('INVALID_STORED_PLAN')
  if (!Array.isArray(occurrences) || occurrences.some((item) => !isStoredTreatmentOccurrence(item) || item.planId !== plan.planId)) return failure('INVALID_OCCURRENCES')
  if (!validateLocalDate(today)) return failure('INVALID_LOCAL_DATE')
  const normalized = normalizePlanInput(input)
  if (!normalized.ok) return normalized
  const schedule = buildSchedule(normalized.data)
  if (!schedule.ok) return schedule

  const targetDates = new Set(schedule.data.dates)
  const preservesSchedule = plan.startDate === normalized.data.startDate
    && JSON.stringify(plan.scheduleRule) === JSON.stringify(normalized.data.scheduleRule)
    && JSON.stringify(plan.scheduleEnd) === JSON.stringify(normalized.data.scheduleEnd)
  const occupiedDates = new Set(occurrences.map((item) => item.scheduledDate))
  const preferredFutureOccurrence = new Map()
  if (!preservesSchedule) {
    for (const item of occurrences) {
      const mutableFuture = item.scheduledDate >= today && ['pending', 'needs-review'].includes(item.state)
      if (!mutableFuture || !targetDates.has(item.scheduledDate)) continue
      const existing = preferredFutureOccurrence.get(item.scheduledDate)
      if (!existing || compareDuplicateOccurrencePriority(item, existing) > 0) {
        preferredFutureOccurrence.set(item.scheduledDate, item)
      }
    }
  }
  const preserved = []
  const cancelled = []
  for (const item of occurrences) {
    const mutableFuture = item.scheduledDate >= today && ['pending', 'needs-review'].includes(item.state)
    const selectedForDate = preferredFutureOccurrence.get(item.scheduledDate)
    if (!mutableFuture || preservesSchedule || (targetDates.has(item.scheduledDate) && selectedForDate === item)) {
      preserved.push(item)
    } else {
      cancelled.push({ ...item, state: 'cancelled', actualDate: null, completedEventId: null, completionSource: null, updatedAt: item.updatedAt, revision: item.revision + 1 })
    }
  }
  const largestSequence = occurrences.reduce((maximum, item) => Math.max(maximum, item.sequence), 0)
  let nextSequence = largestSequence + 1
  const added = (preservesSchedule ? [] : schedule.data.dates)
    .filter((date) => date >= today && !occupiedDates.has(date))
    .map((date) => ({ sequence: nextSequence++, plannedDate: date, scheduledDate: date }))
  return { ok: true, data: { preserved, added, cancelled, schedule: schedule.data, input: normalized.data } }
}

module.exports = {
  COMPLETION_SOURCES,
  OCCURRENCE_STATES,
  PLAN_STATUSES,
  PLAN_STATES_AT_CREATION,
  SCHEMA_VERSION,
  changeOccurrenceState,
  changePlanStatus,
  createOccurrence,
  createTreatmentPlan,
  eventIdForOccurrence,
  isHistoryReviewableOccurrence,
  isDeterministicTreatmentEventForOccurrence,
  isStoredTreatmentOccurrence,
  isStoredTreatmentPlan,
  isTreatmentOccurrenceId,
  occurrenceIdFor,
  previewPlanUpdate,
  rescheduleOccurrence
}
