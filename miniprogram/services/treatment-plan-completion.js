const { eventIdForOccurrence, isDeterministicTreatmentEventForOccurrence } = require('../domain/treatment-plan')
const { validateLocalDate } = require('../domain/treatment-schedule')

const COMPLETION_SOURCES = new Set(['today', 'history-backfill'])

function success(data) {
  return { ok: true, data }
}

function failure(code, message, data) {
  const result = { ok: false, error: { code, message } }
  if (data !== undefined) result.data = data
  return result
}

function localDateFor(timestamp) {
  const date = new Date(timestamp)
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function localDateTimeTimestamp(localDate, hour, minute) {
  const [year, month, day] = localDate.split('-').map(Number)
  return new Date(year, month - 1, day, hour, minute, 0, 0).getTime()
}

function repository(dependencies, names) {
  for (const name of names) {
    if (dependencies && dependencies[name]) return dependencies[name]
  }
  return null
}

function requiredRepository(dependencies, names, methods, errorCode) {
  const value = repository(dependencies, names)
  return value && methods.every((method) => typeof value[method] === 'function')
    ? value
    : null
}

function currentTimestamp(dependencies) {
  const now = dependencies && typeof dependencies.now === 'function' ? dependencies.now() : Date.now()
  return Number.isSafeInteger(now) && now >= 0 ? now : null
}

function eventTimeForDate(actualDate, now) {
  if (!validateLocalDate(actualDate) || !Number.isSafeInteger(now) || now < 0) return null
  const today = localDateFor(now)
  if (actualDate > today) return null
  if (actualDate < today) {
    const occurredAt = localDateTimeTimestamp(actualDate, 12, 0)
    return { occurredAt, localTime: '12:00', timezoneOffset: new Date(occurredAt).getTimezoneOffset() }
  }

  const current = new Date(now)
  const beforeNoon = current.getHours() < 12
  const hour = beforeNoon ? current.getHours() : 12
  const minute = beforeNoon ? current.getMinutes() : 0
  const occurredAt = localDateTimeTimestamp(actualDate, hour, minute)
  return {
    occurredAt,
    localTime: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    timezoneOffset: new Date(occurredAt).getTimezoneOffset()
  }
}

function buildTreatmentHealthEvent(plan, actualDate, now) {
  const timestamp = eventTimeForDate(actualDate, now)
  if (!timestamp) return null
  return {
    eventType: 'treatment',
    occurredAt: timestamp.occurredAt,
    localDate: actualDate,
    localTime: timestamp.localTime,
    timezoneOffset: timestamp.timezoneOffset,
    stageId: plan.stageId,
    items: [{ catalogItemId: null, labelSnapshot: plan.title, source: 'custom' }],
    details: { sessionLabel: '', hospital: '' },
    note: '',
    inputMethod: 'manual',
    attachments: []
  }
}

function isReusableTreatmentEvent(event, actualDate, now) {
  return Boolean(event)
    && event.deletedAt === null
    && event.eventType === 'treatment'
    && validateLocalDate(event.localDate)
    && event.localDate === actualDate
    && event.localDate <= localDateFor(now)
}

async function findOrCreateEvent(healthEvents, eventId, eventInput, now) {
  const existing = await healthEvents.getHealthEvent(eventId)
  if (existing && existing.ok) {
    return isReusableTreatmentEvent(existing.data, eventInput.localDate, now)
      ? success({ event: existing.data, created: false })
      : failure('EVENT_CONFLICT', '对应安排已有无法安全复用的记录，请返回日历查看。')
  }
  if (existing && existing.error && existing.error.code !== 'NOT_FOUND') return existing

  const created = await healthEvents.createHealthEvent(eventInput, { eventId })
  if (created && created.ok) {
    return isReusableTreatmentEvent(created.data, eventInput.localDate, now)
      ? success({ event: created.data, created: true })
      : failure('EVENT_CONFLICT', '对应安排已有无法安全复用的记录，请返回日历查看。')
  }
  return created || failure('HEALTH_EVENT_WRITE_FAILED', '治疗记录没有保存成功，请再试一次。')
}

function completedResult(eventId, petRegistered, occurrenceCompleted) {
  return success({ eventId, eventSaved: true, petRegistered, occurrenceCompleted })
}

async function ensureCompletedEvent(healthEvents, eventId, eventInput, now) {
  const existing = await healthEvents.getHealthEvent(eventId, { includeDeleted: true })
  if (existing?.ok) {
    if (isReusableTreatmentEvent(existing.data, eventInput.localDate, now)) {
      return success({ event: existing.data, created: false })
    }
    if (existing.data?.deletedAt !== null
      && existing.data?.eventType === 'treatment'
      && existing.data?.localDate === eventInput.localDate
      && typeof healthEvents.restoreHealthEvent === 'function') {
      const restored = await healthEvents.restoreHealthEvent(eventId, eventInput, existing.data.revision)
      return restored?.ok && isReusableTreatmentEvent(restored.data, eventInput.localDate, now)
        ? success({ event: restored.data, created: true })
        : restored || failure('HEALTH_EVENT_WRITE_FAILED', '治疗记录没有修复成功，请再试一次。')
    }
    return failure('EVENT_CONFLICT', '对应安排已有无法安全复用的记录，请返回日历查看。')
  }
  if (existing?.error?.code !== 'NOT_FOUND') return existing
  return findOrCreateEvent(healthEvents, eventId, eventInput, now)
}

function completionConflict(eventId, petRegistered = false) {
  return failure(
    'OCCURRENCE_COMPLETION_CONFLICT',
    '这次安排已按另一个实际日期记录，请返回核对后重试。',
    { eventId, eventSaved: true, petRegistered, occurrenceCompleted: false }
  )
}

async function completeTreatmentOccurrence(input, dependencies = {}) {
  const treatmentPlans = requiredRepository(
    dependencies,
    ['treatmentPlans', 'treatmentPlanRepository', 'treatmentPlan'],
    ['getOccurrence', 'getPlan', 'completeOccurrence'],
    'TREATMENT_PLAN_REPOSITORY_UNAVAILABLE'
  )
  const healthEvents = requiredRepository(
    dependencies,
    ['healthEvents', 'healthEventRepository', 'healthEvent'],
    ['getHealthEvent', 'createHealthEvent'],
    'HEALTH_EVENT_REPOSITORY_UNAVAILABLE'
  )
  if (!treatmentPlans || !healthEvents) {
    return failure('REPOSITORY_UNAVAILABLE', '暂时无法保存这次治疗记录，请稍后再试。')
  }
  if (!input || typeof input !== 'object' || typeof input.occurrenceId !== 'string') {
    return failure('INVALID_OCCURRENCE', '没有找到这次治疗安排。')
  }
  if (!validateLocalDate(input.actualDate) || !COMPLETION_SOURCES.has(input.completionSource)) {
    return failure('INVALID_COMPLETION', '完成日期或来源无效。')
  }
  const now = currentTimestamp(dependencies)
  if (now === null) return failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。')
  if (!eventTimeForDate(input.actualDate, now)) {
    return failure('FUTURE_EVENT', '暂时不能记录未来日期。')
  }

  const occurrenceResult = await treatmentPlans.getOccurrence(input.occurrenceId)
  if (!occurrenceResult || !occurrenceResult.ok) return occurrenceResult || failure('NOT_FOUND', '没有找到这次治疗安排。')
  const occurrence = occurrenceResult.data
  const planResult = await treatmentPlans.getPlan(occurrence.planId)
  if (!planResult || !planResult.ok) return planResult || failure('NOT_FOUND', '没有找到这条治疗方案。')
  const eventId = eventIdForOccurrence(occurrence.occurrenceId)
  if (!eventId) return failure('INVALID_OCCURRENCE', '这次治疗安排无法保存。')

  if (occurrence.state === 'completed') {
    if (occurrence.completedEventId !== eventId || occurrence.actualDate !== input.actualDate) {
      return completionConflict(occurrence.completedEventId || eventId)
    }
    const eventInput = buildTreatmentHealthEvent(planResult.data, occurrence.actualDate, now)
    const ensured = await ensureCompletedEvent(healthEvents, eventId, eventInput, now)
    if (!ensured?.ok) return ensured || failure('HEALTH_EVENT_WRITE_FAILED', '治疗记录没有修复成功，请再试一次。')
    if (!isDeterministicTreatmentEventForOccurrence(occurrence, ensured.data.event)) {
      return failure('EVENT_CONFLICT', '对应安排已有无法安全复用的记录，请返回日历查看。')
    }
    const pet = repository(dependencies, ['pet', 'petRepository'])
    const petResult = ensured.data.created && pet && typeof pet.registerPetRecord === 'function'
      ? await pet.registerPetRecord(eventId)
      : null
    return completedResult(eventId, !ensured.data.created || Boolean(petResult?.ok), true)
  }
  if (!['pending', 'needs-review'].includes(occurrence.state)) {
    return failure('OCCURRENCE_INACTIVE', '这次治疗安排不能确认完成。')
  }

  const eventInput = buildTreatmentHealthEvent(planResult.data, input.actualDate, now)
  const eventResult = await findOrCreateEvent(healthEvents, eventId, eventInput, now)
  if (!eventResult || !eventResult.ok) return eventResult || failure('HEALTH_EVENT_WRITE_FAILED', '治疗记录没有保存成功，请再试一次。')
  const event = eventResult.data.event
  const pet = repository(dependencies, ['pet', 'petRepository'])
  const petResult = pet && typeof pet.registerPetRecord === 'function'
    ? await pet.registerPetRecord(eventId)
    : null
  const petRegistered = Boolean(petResult && petResult.ok)
  const actualDate = validateLocalDate(event.localDate) ? event.localDate : input.actualDate
  const completed = await treatmentPlans.completeOccurrence(
    occurrence.occurrenceId,
    actualDate,
    eventId,
    input.completionSource,
    occurrence.revision
  )
  if (!completed || !completed.ok) {
    if (completed?.error?.code === 'REVISION_CONFLICT') {
      const refreshed = await treatmentPlans.getOccurrence(occurrence.occurrenceId)
      if (refreshed?.ok
        && refreshed.data.state === 'completed'
        && refreshed.data.completedEventId === eventId) {
        return refreshed.data.actualDate === input.actualDate
          ? completedResult(eventId, petRegistered, true)
          : completionConflict(eventId, petRegistered)
      }
    }
    return failure(
      completed?.error?.code || 'OCCURRENCE_WRITE_FAILED',
      completed?.error?.message || '治疗安排状态没有更新，下次打开日历会自动修复。',
      { eventId, eventSaved: true, petRegistered, occurrenceCompleted: false }
    )
  }
  return completedResult(eventId, petRegistered, true)
}

async function backfillTreatmentOccurrences(input, dependencies = {}) {
  if (!input || typeof input !== 'object' || !Array.isArray(input.entries)) {
    return failure('INVALID_BACKFILL', '历史补记内容无效。')
  }
  const completedIds = []
  const failedIds = []
  const failedDates = []
  const processedIds = new Set()
  for (const entry of input.entries) {
    if (!entry || typeof entry.occurrenceId !== 'string' || processedIds.has(entry.occurrenceId)) continue
    processedIds.add(entry.occurrenceId)
    const result = await completeTreatmentOccurrence({
      occurrenceId: entry.occurrenceId,
      actualDate: entry.actualDate,
      completionSource: 'history-backfill'
    }, dependencies)
    if (result.ok && result.data.occurrenceCompleted) {
      completedIds.push(entry.occurrenceId)
    } else {
      failedIds.push(entry.occurrenceId)
      failedDates.push(validateLocalDate(entry.actualDate) ? entry.actualDate : null)
    }
  }
  return success({ completedIds, failedIds, failedDates })
}

async function reconcileTreatmentCompletions(dependencies = {}) {
  const treatmentPlans = requiredRepository(
    dependencies,
    ['treatmentPlans', 'treatmentPlanRepository', 'treatmentPlan'],
    ['reconcileCompletedEvents'],
    'TREATMENT_PLAN_REPOSITORY_UNAVAILABLE'
  )
  const healthEvents = requiredRepository(
    dependencies,
    ['healthEvents', 'healthEventRepository', 'healthEvent'],
    ['listHealthEvents'],
    'HEALTH_EVENT_REPOSITORY_UNAVAILABLE'
  )
  if (!treatmentPlans || !healthEvents) {
    return failure('REPOSITORY_UNAVAILABLE', '暂时无法修复治疗安排，请稍后再试。')
  }
  const events = await healthEvents.listHealthEvents()
  if (!events || !events.ok) return events || failure('HEALTH_EVENT_READ_FAILED', '暂时无法读取治疗记录。')
  const deterministicEvents = events.data.filter((event) => (
    event
    && event.deletedAt === null
    && event.eventType === 'treatment'
    && typeof event.eventId === 'string'
    && event.eventId.startsWith('evt_plan_')
    && validateLocalDate(event.localDate)
  ))
  return treatmentPlans.reconcileCompletedEvents(deterministicEvents)
}

module.exports = {
  backfillTreatmentOccurrences,
  buildTreatmentHealthEvent,
  completeTreatmentOccurrence,
  eventTimeForDate,
  reconcileTreatmentCompletions
}
