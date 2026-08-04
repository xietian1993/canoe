const { isAcceptedConsent, isValidConsent } = require('../domain/consent')
const { MILESTONES } = require('../domain/treatment-celebration')
const {
  changeOccurrenceState,
  changePlanStatus,
  createOccurrence,
  createTreatmentPlan,
  eventIdForOccurrence,
  isStoredTreatmentOccurrence,
  isStoredTreatmentPlan,
  previewPlanUpdate: previewStoredPlanUpdate,
  rescheduleOccurrence: rescheduleStoredOccurrence
} = require('../domain/treatment-plan')
const { addLocalDays, buildSchedule, sliceScheduleWindow, validateLocalDate } = require('../domain/treatment-schedule')

const TREATMENT_PLAN_STORAGE_KEYS = Object.freeze({
  plans: 'canoe:v1:treatment-plans',
  occurrences: 'canoe:v1:treatment-occurrences',
  celebrations: 'canoe:v1:treatment-celebrations'
})

const CONSENT_KEY = 'canoe:v1:consent'

function success(data) {
  return { ok: true, data }
}

function failure(code, message, data) {
  const result = { ok: false, error: { code, message } }
  if (data !== undefined) result.data = data
  return result
}

function cloneValue(value) {
  const serialized = JSON.stringify(value)
  if (typeof serialized !== 'string') throw new Error('Value is not JSON serializable')
  return JSON.parse(serialized)
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isPlanArray(value) {
  return Array.isArray(value)
    && value.every(isStoredTreatmentPlan)
    && new Set(value.map((plan) => plan.planId)).size === value.length
}

function isOccurrenceArray(value) {
  return Array.isArray(value)
    && value.every(isStoredTreatmentOccurrence)
    && new Set(value.map((occurrence) => occurrence.occurrenceId)).size === value.length
}

function isCelebrationMap(value) {
  return isPlainObject(value) && Object.entries(value).every(([planId, seen]) => (
    typeof planId === 'string'
    && Array.isArray(seen)
    && new Set(seen).size === seen.length
    && seen.every((kind) => MILESTONES.includes(kind))
  ))
}

function localDateFromTimestamp(value) {
  if (!Number.isSafeInteger(value) || value < 0) return null
  const date = new Date(value)
  const pad = (part) => String(part).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function createLocalTreatmentPlanRepository(options = {}) {
  const storage = options.storage
  const now = typeof options.now === 'function' ? options.now : Date.now
  const randomText = typeof options.randomText === 'function'
    ? options.randomText
    : () => Math.random().toString(36).slice(2)

  function read(key, fallback, validator) {
    try {
      if (!storage || typeof storage.get !== 'function') throw new Error('Storage unavailable')
      const value = storage.get(key)
      if (value === undefined || value === null || value === '') return success(cloneValue(fallback))
      if (!validator(value)) throw new Error('Stored value is malformed')
      return success(cloneValue(value))
    } catch (error) {
      return failure('STORAGE_READ_FAILED', '暂时没能读取本机治疗方案，请重新加载。')
    }
  }

  function write(key, value) {
    try {
      if (!storage || typeof storage.set !== 'function') throw new Error('Storage unavailable')
      const cloned = cloneValue(value)
      storage.set(key, cloned)
      return success(cloneValue(cloned))
    } catch (error) {
      return failure('STORAGE_WRITE_FAILED', '治疗方案没有保存成功，请再试一次。')
    }
  }

  function timestamp() {
    const value = now()
    return Number.isSafeInteger(value) && value >= 0 ? value : null
  }

  function todayFrom(options = {}) {
    if (options.today !== undefined) return validateLocalDate(options.today) ? options.today : null
    return localDateFromTimestamp(timestamp())
  }

  function requireConsent() {
    const result = read(CONSENT_KEY, null, isValidConsent)
    if (!result.ok) return result
    return isAcceptedConsent(result.data)
      ? result
      : failure('CONSENT_REQUIRED', '请先单独同意敏感信息处理说明。')
  }

  function readPlans() {
    return read(TREATMENT_PLAN_STORAGE_KEYS.plans, [], isPlanArray)
  }

  function readOccurrences() {
    return read(TREATMENT_PLAN_STORAGE_KEYS.occurrences, [], isOccurrenceArray)
  }

  function readCelebrations() {
    return read(TREATMENT_PLAN_STORAGE_KEYS.celebrations, {}, isCelebrationMap)
  }

  function readState() {
    const plans = readPlans()
    if (!plans.ok) return plans
    const occurrences = readOccurrences()
    if (!occurrences.ok) return occurrences
    const planIds = new Set(plans.data.map((plan) => plan.planId))
    if (occurrences.data.some((occurrence) => !planIds.has(occurrence.planId))) {
      return failure('STORAGE_READ_FAILED', '本机治疗方案数据格式异常，请重新加载。')
    }
    return success({ plans: plans.data, occurrences: occurrences.data })
  }

  function occurrenceEntries(plan, fromDate, toDate) {
    const schedule = buildSchedule(plan)
    if (!schedule.ok) return schedule
    return success(sliceScheduleWindow(schedule.data, fromDate, toDate))
  }

  function materializePlan(plan, occurrences, today, fromDate, toDate, includeInferredHistory = false) {
    const schedule = buildSchedule(plan)
    if (!schedule.ok) return failure('STORAGE_READ_FAILED', '本机治疗方案规则异常，请重新加载。')
    const future = plan.status === 'active'
      ? sliceScheduleWindow(schedule.data, fromDate, toDate)
        .filter((item) => item.localDate >= today)
      : []
    const historical = includeInferredHistory && plan.planStateAtCreation !== 'not-started'
      ? schedule.data.dates
        .map((localDate, index) => ({ localDate, sequence: index + 1 }))
        .filter((item) => item.localDate < today)
      : []
    const current = timestamp()
    if (current === null) return failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。')
    const logicalDates = new Set(schedule.data.dates)
    const repaired = occurrences.map((item) => {
      const removedFutureDate = item.planId === plan.planId
        && ['pending', 'needs-review'].includes(item.state)
        && item.scheduledDate > today
        && !logicalDates.has(item.plannedDate)
        && !logicalDates.has(item.scheduledDate)
      if (!removedFutureDate) return item
      const cancelled = changeOccurrenceState(item, 'cancelled', current)
      return cancelled.ok ? cancelled.data : item
    })
    const existingByPlannedDate = new Map(repaired
      .filter((item) => item.planId === plan.planId)
      .map((item) => [item.plannedDate, item]))
    const existingByScheduledDate = new Map(repaired
      .filter((item) => item.planId === plan.planId)
      .map((item) => [item.scheduledDate, item]))
    const usedSequences = new Set(repaired.filter((item) => item.planId === plan.planId).map((item) => item.sequence))
    let nextSequence = Math.max(0, ...usedSequences) + 1
    const next = repaired.slice()
    for (const item of [...historical, ...future]) {
      if (existingByPlannedDate.has(item.localDate) || existingByScheduledDate.has(item.localDate)) continue
      let sequence = item.sequence
      if (usedSequences.has(sequence)) sequence = nextSequence++
      usedSequences.add(sequence)
      const created = createOccurrence(plan, sequence, item.localDate, {
        now: current,
        state: item.localDate < today ? 'needs-review' : 'pending'
      })
      if (!created.ok) return created
      next.push(created.data)
    }
    const pendingWindowDates = new Set(future
      .filter((item) => item.localDate >= today)
      .map((item) => item.localDate))
    const nextOccurrences = pendingWindowDates.size
      ? next.filter((item) => (
        item.planId !== plan.planId
        || item.state !== 'pending'
        || item.scheduledDate !== item.plannedDate
        || item.scheduledDate < today
        || pendingWindowDates.has(item.scheduledDate)
      ))
      : next
    return success({
      occurrences: nextOccurrences,
      changed: JSON.stringify(nextOccurrences) !== JSON.stringify(occurrences)
    })
  }

  function materializeForQuery(state, options = {}) {
    const today = todayFrom(options)
    if (!today) return failure('INVALID_LOCAL_DATE', '日期格式无效。')
    const fromDate = options.fromDate === undefined
      ? (options.toDate && options.toDate < today ? options.toDate : today)
      : options.fromDate
    const toDate = options.toDate === undefined ? addLocalDays(fromDate, 89) : options.toDate
    if (!validateLocalDate(fromDate) || !validateLocalDate(toDate) || fromDate > toDate) {
      return failure('INVALID_LOCAL_DATE', '日期格式无效。')
    }
    const materializationFrom = fromDate < today && toDate >= today
      ? (() => {
          const edge = addLocalDays(toDate, -89)
          return edge && edge > today ? edge : today
        })()
      : fromDate
    const selectedPlans = options.planId
      ? state.plans.filter((plan) => plan.planId === options.planId)
      : state.plans
    if (options.planId && !selectedPlans.length) return failure('NOT_FOUND', '没有找到这条治疗方案。')
    let occurrences = state.occurrences
    let changed = false
    for (const plan of selectedPlans) {
      const materialized = materializePlan(plan, occurrences, today, materializationFrom, toDate, true)
      if (!materialized.ok) return materialized
      occurrences = materialized.data.occurrences
      changed = changed || materialized.data.changed
    }
    return success({ occurrences, changed })
  }

  function writeOccurrencesIfChanged(occurrences, changed) {
    if (!changed) return success(null)
    return write(TREATMENT_PLAN_STORAGE_KEYS.occurrences, occurrences)
  }

  function mutateOccurrence(occurrenceId, expectedRevision, mutation) {
    const consent = requireConsent()
    if (!consent.ok) return Promise.resolve(consent)
    const state = readState()
    if (!state.ok) return Promise.resolve(state)
    const index = state.data.occurrences.findIndex((item) => item.occurrenceId === occurrenceId)
    if (index < 0) return Promise.resolve(failure('NOT_FOUND', '没有找到这次治疗安排。'))
    const existing = state.data.occurrences[index]
    if (existing.revision !== expectedRevision) return Promise.resolve(failure('REVISION_CONFLICT', '治疗安排已经发生变化，请重新打开后再修改。'))
    const current = timestamp()
    if (current === null) return Promise.resolve(failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。'))
    const changed = mutation(existing, current)
    if (!changed.ok) return Promise.resolve(changed)
    const next = state.data.occurrences.slice()
    next[index] = changed.data
    const persisted = write(TREATMENT_PLAN_STORAGE_KEYS.occurrences, next)
    return Promise.resolve(persisted.ok ? success(cloneValue(changed.data)) : persisted)
  }

  return {
    createPlan(input, options = {}) {
      const consent = requireConsent()
      if (!consent.ok) return Promise.resolve(consent)
      const plans = readPlans()
      if (!plans.ok) return Promise.resolve(plans)
      const occurrences = readOccurrences()
      if (!occurrences.ok) return Promise.resolve(occurrences)
      const current = timestamp()
      const today = todayFrom(options)
      if (current === null) return Promise.resolve(failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。'))
      if (!today) return Promise.resolve(failure('INVALID_LOCAL_DATE', '日期格式无效。'))
      let created = createTreatmentPlan(input, { now: current, randomText: randomText() })
      if (!created.ok) return Promise.resolve(created)
      if (plans.data.some((plan) => plan.planId === created.data.planId)) {
        created = createTreatmentPlan(input, { now: current, randomText: `${randomText()}_${plans.data.length + 1}` })
      }
      if (!created.ok || plans.data.some((plan) => plan.planId === created.data.planId)) {
        return Promise.resolve(failure('PLAN_ID_CONFLICT', '治疗方案标识发生冲突，请再试一次。'))
      }
      const nextPlans = plans.data.concat(created.data)
      const planWrite = write(TREATMENT_PLAN_STORAGE_KEYS.plans, nextPlans)
      if (!planWrite.ok) return Promise.resolve(planWrite)
      const partial = (code, message) => failure(code, message, {
        plan: cloneValue(created.data),
        recovery: { kind: 'create', planId: created.data.planId, expectedRevision: created.data.revision }
      })
      const celebrations = readCelebrations()
      if (!celebrations.ok) return Promise.resolve(partial('PLAN_CREATE_PARTIAL', '方案已保存，但日期安排还没有补齐。'))
      if (!Object.prototype.hasOwnProperty.call(celebrations.data, created.data.planId)) {
        const celebrationWrite = write(TREATMENT_PLAN_STORAGE_KEYS.celebrations, celebrations.data)
        if (!celebrationWrite.ok) return Promise.resolve(partial('PLAN_CREATE_PARTIAL', '方案已保存，但日期安排还没有补齐。'))
      }
      const materialized = materializePlan(created.data, occurrences.data, today, today, addLocalDays(today, 89), true)
      if (!materialized.ok) return Promise.resolve(partial('PLAN_CREATE_PARTIAL', '方案已保存，但日期安排还没有补齐。'))
      const occurrenceWrite = writeOccurrencesIfChanged(materialized.data.occurrences, materialized.data.changed)
      return Promise.resolve(occurrenceWrite.ok
        ? success({ plan: cloneValue(created.data), occurrences: cloneValue(materialized.data.occurrences.filter((item) => item.planId === created.data.planId)) })
        : partial('PLAN_CREATE_PARTIAL', '方案已保存，但日期安排还没有补齐。'))
    },

    getPlan(planId) {
      const plans = readPlans()
      if (!plans.ok) return Promise.resolve(plans)
      const found = plans.data.find((plan) => plan.planId === planId)
      return Promise.resolve(found ? success(cloneValue(found)) : failure('NOT_FOUND', '没有找到这条治疗方案。'))
    },

    listPlans(options = {}) {
      const plans = readPlans()
      if (!plans.ok) return Promise.resolve(plans)
      const listed = plans.data
        .filter((plan) => options.includeInactive === true || ['active', 'paused'].includes(plan.status))
        .sort((left, right) => right.updatedAt - left.updatedAt || left.planId.localeCompare(right.planId))
      return Promise.resolve(success(cloneValue(listed)))
    },

    previewPlanUpdate(planId, input, options = {}) {
      const state = readState()
      if (!state.ok) return Promise.resolve(state)
      const plan = state.data.plans.find((item) => item.planId === planId)
      if (!plan) return Promise.resolve(failure('NOT_FOUND', '没有找到这条治疗方案。'))
      if (options.expectedRevision !== undefined && plan.revision !== options.expectedRevision) {
        return Promise.resolve(failure('REVISION_CONFLICT', '治疗方案已经发生变化，请重新打开后再修改。'))
      }
      const today = todayFrom(options)
      if (!today) return Promise.resolve(failure('INVALID_LOCAL_DATE', '日期格式无效。'))
      return Promise.resolve(previewStoredPlanUpdate(plan, state.data.occurrences.filter((item) => item.planId === planId), input, today))
    },

    updatePlan(planId, input, expectedRevision, options = {}) {
      const consent = requireConsent()
      if (!consent.ok) return Promise.resolve(consent)
      const state = readState()
      if (!state.ok) return Promise.resolve(state)
      const planIndex = state.data.plans.findIndex((item) => item.planId === planId)
      if (planIndex < 0) return Promise.resolve(failure('NOT_FOUND', '没有找到这条治疗方案。'))
      const existing = state.data.plans[planIndex]
      if (existing.revision !== expectedRevision) return Promise.resolve(failure('REVISION_CONFLICT', '治疗方案已经发生变化，请重新打开后再修改。'))
      const current = timestamp()
      const today = todayFrom(options)
      if (current === null) return Promise.resolve(failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。'))
      if (!today) return Promise.resolve(failure('INVALID_LOCAL_DATE', '日期格式无效。'))
      const planOccurrences = state.data.occurrences.filter((item) => item.planId === planId)
      const preview = previewStoredPlanUpdate(existing, planOccurrences, input, today)
      if (!preview.ok) return Promise.resolve(preview)
      const rebuilt = createTreatmentPlan(preview.data.input, { now: current, planId })
      if (!rebuilt.ok) return Promise.resolve(rebuilt)
      const updatedPlan = {
        ...rebuilt.data,
        status: existing.status,
        createdAt: existing.createdAt,
        updatedAt: current,
        revision: existing.revision + 1
      }
      const nextPlans = state.data.plans.slice()
      nextPlans[planIndex] = updatedPlan
      const planWrite = write(TREATMENT_PLAN_STORAGE_KEYS.plans, nextPlans)
      if (!planWrite.ok) return Promise.resolve(planWrite)
      const partial = () => failure('PLAN_UPDATE_PARTIAL', '方案修改已保存，但日期安排还没有补齐。', {
        plan: cloneValue(updatedPlan),
        recovery: { kind: 'edit', planId, expectedRevision: updatedPlan.revision }
      })
      const replacements = new Map([...preview.data.preserved, ...preview.data.cancelled].map((item) => [item.occurrenceId, item]))
      let nextOccurrences = state.data.occurrences.map((item) => replacements.get(item.occurrenceId) || item)
      const materialized = materializePlan(updatedPlan, nextOccurrences, today, today, addLocalDays(today, 89), false)
      if (!materialized.ok) return Promise.resolve(partial())
      nextOccurrences = materialized.data.occurrences
      const occurrenceWrite = write(TREATMENT_PLAN_STORAGE_KEYS.occurrences, nextOccurrences)
      return Promise.resolve(occurrenceWrite.ok ? success(cloneValue(updatedPlan)) : partial())
    },

    setPlanStatus(planId, status, expectedRevision) {
      const consent = requireConsent()
      if (!consent.ok) return Promise.resolve(consent)
      const plans = readPlans()
      if (!plans.ok) return Promise.resolve(plans)
      const index = plans.data.findIndex((plan) => plan.planId === planId)
      if (index < 0) return Promise.resolve(failure('NOT_FOUND', '没有找到这条治疗方案。'))
      if (plans.data[index].revision !== expectedRevision) return Promise.resolve(failure('REVISION_CONFLICT', '治疗方案已经发生变化，请重新打开后再修改。'))
      const current = timestamp()
      if (current === null) return Promise.resolve(failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。'))
      const changed = changePlanStatus(plans.data[index], status, current)
      if (!changed.ok) return Promise.resolve(changed)
      const next = plans.data.slice()
      next[index] = changed.data
      const persisted = write(TREATMENT_PLAN_STORAGE_KEYS.plans, next)
      return Promise.resolve(persisted.ok ? success(cloneValue(changed.data)) : persisted)
    },

    listOccurrences(options = {}) {
      const state = readState()
      if (!state.ok) return Promise.resolve(state)
      const materialized = materializeForQuery(state.data, options)
      if (!materialized.ok) return Promise.resolve(materialized)
      const persisted = writeOccurrencesIfChanged(materialized.data.occurrences, materialized.data.changed)
      if (!persisted.ok) return Promise.resolve(persisted)
      const listed = materialized.data.occurrences
        .filter((item) => !options.planId || item.planId === options.planId)
        .filter((item) => !options.fromDate || item.scheduledDate >= options.fromDate)
        .filter((item) => !options.toDate || item.scheduledDate <= options.toDate)
        .filter((item) => options.includeInactive === true || !['cancelled', 'skipped'].includes(item.state))
        .sort((left, right) => left.scheduledDate.localeCompare(right.scheduledDate) || left.sequence - right.sequence)
      return Promise.resolve(success(cloneValue(listed)))
    },

    getOccurrence(occurrenceId) {
      const occurrences = readOccurrences()
      if (!occurrences.ok) return Promise.resolve(occurrences)
      const found = occurrences.data.find((item) => item.occurrenceId === occurrenceId)
      return Promise.resolve(found ? success(cloneValue(found)) : failure('NOT_FOUND', '没有找到这次治疗安排。'))
    },

    rescheduleOccurrence(occurrenceId, nextDate, expectedRevision) {
      return mutateOccurrence(occurrenceId, expectedRevision, (existing, current) => (
        rescheduleStoredOccurrence(existing, nextDate, current)
      ))
    },

    setOccurrenceState(occurrenceId, state, expectedRevision) {
      return mutateOccurrence(occurrenceId, expectedRevision, (existing, current) => (
        changeOccurrenceState(existing, state, current)
      ))
    },

    completeOccurrence(occurrenceId, actualDate, eventId, completionSource, expectedRevision) {
      const details = isPlainObject(actualDate)
        ? { ...actualDate, expectedRevision: actualDate.expectedRevision === undefined ? eventId : actualDate.expectedRevision }
        : { actualDate, eventId, completionSource, expectedRevision }
      return mutateOccurrence(occurrenceId, details.expectedRevision, (existing, current) => (
        changeOccurrenceState(existing, 'completed', current, {
          actualDate: details.actualDate,
          completedEventId: details.eventId || eventIdForOccurrence(existing.occurrenceId),
          completionSource: details.completionSource
        })
      ))
    },

    reconcileCompletedEvents(events) {
      const consent = requireConsent()
      if (!consent.ok) return Promise.resolve(consent)
      if (!Array.isArray(events) || events.some((event) => !isPlainObject(event) || typeof event.eventId !== 'string' || !validateLocalDate(event.localDate))) {
        return Promise.resolve(failure('INVALID_EVENTS', '治疗记录格式无效。'))
      }
      const state = readState()
      if (!state.ok) return Promise.resolve(state)
      const current = timestamp()
      const today = todayFrom()
      if (current === null || !today) return Promise.resolve(failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。'))
      const byEventId = new Map(events.map((event) => [event.eventId, event]))
      const completedIds = []
      const next = state.data.occurrences.map((occurrence) => {
        const event = byEventId.get(eventIdForOccurrence(occurrence.occurrenceId))
        if (!event || !['pending', 'needs-review'].includes(occurrence.state)) return occurrence
        const changed = changeOccurrenceState(occurrence, 'completed', current, {
          actualDate: event.localDate,
          completedEventId: event.eventId,
          completionSource: event.localDate < today ? 'history-backfill' : 'today'
        })
        if (!changed.ok) return occurrence
        completedIds.push(occurrence.occurrenceId)
        return changed.data
      })
      const persisted = write(TREATMENT_PLAN_STORAGE_KEYS.occurrences, next)
      return Promise.resolve(persisted.ok ? success({ completedIds }) : persisted)
    },

    getCelebrationState(planId) {
      const plans = readPlans()
      if (!plans.ok) return Promise.resolve(plans)
      if (!plans.data.some((plan) => plan.planId === planId)) return Promise.resolve(failure('NOT_FOUND', '没有找到这条治疗方案。'))
      const celebrations = readCelebrations()
      if (!celebrations.ok) return Promise.resolve(celebrations)
      return Promise.resolve(success(cloneValue(celebrations.data[planId] || [])))
    },

    markCelebrated(planId, kind) {
      const consent = requireConsent()
      if (!consent.ok) return Promise.resolve(consent)
      if (!MILESTONES.includes(kind)) return Promise.resolve(failure('INVALID_CELEBRATION', '庆祝状态无效。'))
      const plans = readPlans()
      if (!plans.ok) return Promise.resolve(plans)
      if (!plans.data.some((plan) => plan.planId === planId)) return Promise.resolve(failure('NOT_FOUND', '没有找到这条治疗方案。'))
      const celebrations = readCelebrations()
      if (!celebrations.ok) return Promise.resolve(celebrations)
      const seen = celebrations.data[planId] || []
      const nextSeen = seen.includes(kind) ? seen : seen.concat(kind)
      const persisted = write(TREATMENT_PLAN_STORAGE_KEYS.celebrations, { ...celebrations.data, [planId]: nextSeen })
      return Promise.resolve(persisted.ok ? success(cloneValue(nextSeen)) : persisted)
    },

    clearLocalTreatmentPlanData() {
      if (!storage || typeof storage.remove !== 'function' || typeof storage.get !== 'function') {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', '暂时没有清除成功，请再试一次。'))
      }
      let failed = false
      for (const key of Object.values(TREATMENT_PLAN_STORAGE_KEYS)) {
        try { storage.remove(key) } catch (error) { failed = true }
      }
      for (const key of Object.values(TREATMENT_PLAN_STORAGE_KEYS)) {
        try {
          const remaining = storage.get(key)
          if (remaining !== undefined && remaining !== null && remaining !== '') failed = true
        } catch (error) {
          failed = true
        }
      }
      return Promise.resolve(failed ? failure('STORAGE_WRITE_FAILED', '暂时没有清除成功，请再试一次。') : success(null))
    }
  }
}

module.exports = {
  TREATMENT_PLAN_STORAGE_KEYS,
  createLocalTreatmentPlanRepository
}
