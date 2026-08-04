const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { validateLocalDate, buildSchedule } = require('../../domain/treatment-schedule')
const { changePlanStatus } = require('../../domain/treatment-plan')
const { TREATMENT_TYPE_OPTIONS } = require('../../data/treatment-plan-templates')
const { getTreatmentPlanRepository } = require('../../repositories/treatment-plan-repository')

const PLAN_EDITOR_ROUTE = '/pages/treatment-plan-editor/treatment-plan-editor'
const CALENDAR_ROUTE = '/pages/treatment-calendar/treatment-calendar'
const HISTORY_ROUTE = '/pages/treatment-plan-history/treatment-plan-history'
const STATUS_PREVIEW_DATE_LIMIT = 90

const STATUS_LABELS = Object.freeze({
  active: '进行中',
  paused: '已暂停',
  completed: '已完成',
  archived: '已归档'
})

function pad(value) {
  return String(value).padStart(2, '0')
}

function currentLocalDate() {
  const date = new Date()
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function todayFrom(value) {
  const candidate = typeof value === 'function' ? value() : value
  return validateLocalDate(candidate) ? candidate : currentLocalDate()
}

function failure(code, message, data) {
  const result = { ok: false, error: { code, message } }
  if (data !== undefined) result.data = data
  return result
}

function safeResult(result, fallbackMessage) {
  if (result && result.ok === true) return result
  if (result && result.error && typeof result.error.code === 'string') {
    return failure(result.error.code, result.error.message || fallbackMessage, result.data)
  }
  return failure('REQUEST_FAILED', fallbackMessage)
}

async function invoke(repository, method, args, fallbackMessage) {
  try {
    if (!repository || typeof repository[method] !== 'function') throw new Error('Repository unavailable')
    return safeResult(await repository[method](...args), fallbackMessage)
  } catch (error) {
    return failure('REQUEST_FAILED', fallbackMessage)
  }
}

function presentPlanCard(plan, occurrences = [], today = currentLocalDate()) {
  const type = TREATMENT_TYPE_OPTIONS.find((item) => item.id === plan.treatmentType)
  const relevant = occurrences.filter((item) => item.planId === plan.planId)
  const schedule = buildSchedule(plan)
  const totalCount = schedule.ok ? schedule.data.totalCount : relevant.length
  const completedCount = relevant.filter((item) => item.state === 'completed').length
  const progressOverflow = completedCount > totalCount
  const progressLabel = progressOverflow
    ? `已记录 ${completedCount} 次 · 当前方案共 ${totalCount} 次`
    : `第 ${completedCount} / ${totalCount} 次`
  const progressAriaLabel = `已记录 ${completedCount} 次，当前方案共 ${totalCount} 次`
  const next = relevant
    .filter((item) => ['pending', 'needs-review'].includes(item.state) && item.scheduledDate >= today)
    .sort((left, right) => left.scheduledDate.localeCompare(right.scheduledDate) || left.sequence - right.sequence)[0]
  const historyReviewCount = relevant.filter((item) => (
    (item.state === 'needs-review' || (item.state === 'pending' && plan.planStateAtCreation !== 'not-started'))
    && validateLocalDate(item.plannedDate)
    && item.plannedDate <= today
  )).length
  return {
    planId: plan.planId,
    revision: plan.revision,
    treatmentType: plan.treatmentType,
    typeLabel: type ? type.label : '治疗安排',
    title: plan.title || '治疗安排',
    status: plan.status,
    statusLabel: STATUS_LABELS[plan.status] || '状态待确认',
    nextScheduledDate: next ? next.scheduledDate : '',
    nextDateLabel: next ? `下一次：${next.scheduledDate}` : '暂无未来待核对日期',
    completedCount,
    totalCount,
    progressLabel,
    progressAriaLabel,
    historyReviewCount,
    hasHistoryReview: historyReviewCount > 0,
    historyReviewLabel: `继续核对历史日期（${historyReviewCount} 个待核对）`,
    canPause: plan.status === 'active',
    canResume: plan.status === 'paused',
    canEdit: ['active', 'paused'].includes(plan.status),
    canArchive: ['active', 'paused'].includes(plan.status)
  }
}

function fnv1a(value) {
  let hash = 2166136261
  for (const character of value) {
    hash ^= character.codePointAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

function statusPreviewToken(plan, occurrences, today) {
  const relevant = occurrences
    .filter((item) => item.planId === plan.planId && (item.plannedDate >= today || item.scheduledDate >= today))
    .sort((left, right) => left.occurrenceId.localeCompare(right.occurrenceId))
    .map((item) => [item.occurrenceId, item.revision, item.state, item.plannedDate, item.scheduledDate])
  const serialized = JSON.stringify({
    plan: [
      plan.planId, plan.revision, plan.status, plan.startDate,
      plan.scheduleRule, plan.scheduleEnd
    ],
    occurrences: relevant
  })
  return `${fnv1a(`0|${serialized}`)}${fnv1a(`1|${serialized}`)}`
}

function fullAffectedDates(plan, occurrences, today) {
  const schedule = buildSchedule(plan)
  if (!schedule.ok) return schedule
  const relevant = occurrences.filter((item) => item.planId === plan.planId)
  const byPlannedDate = new Map()
  const byScheduledDate = new Map()
  for (const occurrence of relevant) {
    if (!byPlannedDate.has(occurrence.plannedDate)) byPlannedDate.set(occurrence.plannedDate, [])
    if (!byScheduledDate.has(occurrence.scheduledDate)) byScheduledDate.set(occurrence.scheduledDate, [])
    byPlannedDate.get(occurrence.plannedDate).push(occurrence)
    byScheduledDate.get(occurrence.scheduledDate).push(occurrence)
  }
  const logicalFutureDates = schedule.data.dates.filter((date) => date >= today)
  const logicalFutureSet = new Set(logicalFutureDates)
  const affected = []
  for (const date of logicalFutureDates) {
    const candidates = byPlannedDate.get(date) || byScheduledDate.get(date) || []
    if (!candidates.length) {
      affected.push(date)
      continue
    }
    for (const occurrence of candidates) {
      if (['pending', 'needs-review'].includes(occurrence.state) && occurrence.scheduledDate >= today) {
        affected.push(occurrence.scheduledDate)
      }
    }
  }
  for (const occurrence of relevant) {
    if (
      ['pending', 'needs-review'].includes(occurrence.state)
      && occurrence.scheduledDate >= today
      && !logicalFutureSet.has(occurrence.plannedDate)
    ) affected.push(occurrence.scheduledDate)
  }
  return { ok: true, data: [...new Set(affected)].sort() }
}

function createTreatmentPlanListController(options = {}) {
  const repository = options.repository
  const getToday = () => todayFrom(options.today)

  async function occurrencesFor(planId) {
    return invoke(repository, 'listOccurrences', [{ planId, includeInactive: true, today: getToday() }], '暂时没能读取方案日期，请重新加载。')
  }

  async function statusPreviewFromPlan(plan, nextStatus) {
    const transition = changePlanStatus(plan, nextStatus, plan.updatedAt)
    if (!transition.ok) return failure('INVALID_STATUS_TRANSITION', '这条方案当前不能进行这项更改。')
    const occurrenceResult = await occurrencesFor(plan.planId)
    if (!occurrenceResult.ok) return occurrenceResult
    const today = getToday()
    const affectedResult = fullAffectedDates(plan, occurrenceResult.data, today)
    if (!affectedResult.ok) return failure(affectedResult.error.code, '方案日期规则暂时无法预览。')
    const fullDates = affectedResult.data
    const affectedDates = fullDates.slice(0, STATUS_PREVIEW_DATE_LIMIT)
    return {
      ok: true,
      data: {
        kind: 'status',
        planId: plan.planId,
        title: plan.title,
        fromStatus: plan.status,
        fromStatusLabel: STATUS_LABELS[plan.status],
        nextStatus,
        nextStatusLabel: STATUS_LABELS[nextStatus],
        expectedRevision: plan.revision,
        previewToken: statusPreviewToken(plan, occurrenceResult.data, today),
        affectedDates,
        affectedCount: fullDates.length,
        affectedFirstDate: fullDates[0] || '',
        affectedLastDate: fullDates.at(-1) || '',
        affectedDatesTruncated: fullDates.length > affectedDates.length,
        requiresConfirmation: true
      }
    }
  }

  async function mutateStatus(planId, nextStatus, expectedRevision, expectedPreviewToken) {
    const latest = await invoke(repository, 'getPlan', [planId], '暂时没能读取这条治疗方案，请重新打开。')
    if (!latest.ok) return latest
    const preview = await statusPreviewFromPlan(latest.data, nextStatus)
    if (latest.data.revision !== expectedRevision) {
      return failure('REVISION_CONFLICT', '方案已经发生变化，请重新核对影响日期后再确认。', preview.ok ? preview.data : undefined)
    }
    if (!preview.ok) return preview
    if (typeof expectedPreviewToken !== 'string' || preview.data.previewToken !== expectedPreviewToken) {
      return failure('PREVIEW_STALE', '未来日期已经发生变化，请重新核对后再确认。', preview.data)
    }
    const transition = changePlanStatus(latest.data, nextStatus, latest.data.updatedAt)
    if (!transition.ok) return failure('INVALID_STATUS_TRANSITION', '这条方案当前不能进行这项更改。')
    return invoke(repository, 'setPlanStatus', [planId, nextStatus, latest.data.revision], '方案状态没有保存成功，请再试一次。')
  }

  async function mutateWithCurrentPreview(planId, nextStatus, expectedRevision) {
    const latest = await invoke(repository, 'getPlan', [planId], '暂时没能读取这条治疗方案，请重新打开。')
    if (!latest.ok) return latest
    if (latest.data.revision !== expectedRevision) {
      const preview = await statusPreviewFromPlan(latest.data, nextStatus)
      return failure('REVISION_CONFLICT', '方案已经发生变化，请重新核对影响日期后再确认。', preview.ok ? preview.data : undefined)
    }
    const preview = await statusPreviewFromPlan(latest.data, nextStatus)
    return preview.ok
      ? mutateStatus(planId, nextStatus, expectedRevision, preview.data.previewToken)
      : preview
  }

  return {
    async load() {
      const plans = await invoke(repository, 'listPlans', [], '暂时没能读取治疗方案，请重新加载。')
      if (!plans.ok) return plans
      const occurrenceResults = await Promise.all(plans.data.map((plan) => occurrencesFor(plan.planId)))
      const failed = occurrenceResults.find((result) => !result.ok)
      if (failed) return failed
      return {
        ok: true,
        data: {
          cards: plans.data.map((plan, index) => presentPlanCard(plan, occurrenceResults[index].data, getToday()))
        }
      }
    },

    async previewStatusChange(planId, nextStatus) {
      const latest = await invoke(repository, 'getPlan', [planId], '暂时没能读取这条治疗方案，请重新打开。')
      return latest.ok ? statusPreviewFromPlan(latest.data, nextStatus) : latest
    },

    confirmStatusChange(preview) {
      if (!preview || preview.requiresConfirmation !== true || typeof preview.planId !== 'string') {
        return Promise.resolve(failure('CONFIRMATION_REQUIRED', '请先查看受影响的未来日期。'))
      }
      return mutateStatus(preview.planId, preview.nextStatus, preview.expectedRevision, preview.previewToken)
    },

    archive(planId, expectedRevision) {
      return mutateWithCurrentPreview(planId, 'archived', expectedRevision)
    },

    pause(planId, expectedRevision) {
      return mutateWithCurrentPreview(planId, 'paused', expectedRevision)
    },

    resume(planId, expectedRevision) {
      return mutateWithCurrentPreview(planId, 'active', expectedRevision)
    }
  }
}

function callWx(method, options) {
  try {
    if (typeof wx !== 'undefined' && typeof wx[method] === 'function') {
      wx[method](options)
      return true
    }
  } catch (error) {
    return false
  }
  return false
}

function createTreatmentPlanListPageDefinition(options = {}) {
  const getRepository = typeof options.getTreatmentPlanRepository === 'function'
    ? options.getTreatmentPlanRepository
    : getTreatmentPlanRepository
  const navigateTo = typeof options.navigateTo === 'function'
    ? options.navigateTo
    : (value) => callWx('navigateTo', value)
  const today = () => todayFrom(options.today)

  function controller() {
    return createTreatmentPlanListController({ repository: getRepository(), today })
  }

  return {
    data: {
      viewState: 'loading',
      cards: [],
      inlineError: '',
      confirmationVisible: false,
      pendingMutation: null,
      resumeMode: '',
      isMutating: false
    },

    onShow() {
      return this.loadPlans()
    },

    onUnload() {
      this._loadToken = (this._loadToken || 0) + 1
    },

    async loadPlans() {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      this.setData({ viewState: 'loading', inlineError: '' })
      const result = await controller().load()
      if (token !== this._loadToken) return result
      if (!result.ok) {
        this.setData({ viewState: 'error', inlineError: result.error.message })
        return result
      }
      this.setData({ viewState: 'ready', cards: result.data.cards, inlineError: '' })
      return result
    },

    onRetry() {
      return this.loadPlans()
    },

    onAddPlan() {
      navigateTo({ url: PLAN_EDITOR_ROUTE })
    },

    onEditPlan(event) {
      const planId = event?.currentTarget?.dataset?.planId || ''
      if (planId) navigateTo({ url: `${PLAN_EDITOR_ROUTE}?planId=${encodeURIComponent(planId)}` })
    },

    onViewCalendar(event) {
      const planId = event?.currentTarget?.dataset?.planId || ''
      if (planId) navigateTo({ url: `${CALENDAR_ROUTE}?planId=${encodeURIComponent(planId)}` })
    },

    onContinueHistory(event) {
      const planId = event?.currentTarget?.dataset?.planId || ''
      if (planId) navigateTo({ url: `${HISTORY_ROUTE}?planId=${encodeURIComponent(planId)}&origin=${encodeURIComponent('list')}` })
    },

    async onRequestStatusChange(event) {
      const planId = event?.currentTarget?.dataset?.planId || ''
      const status = event?.currentTarget?.dataset?.status || ''
      if (!planId) return
      const result = await controller().previewStatusChange(planId, status)
      if (!result.ok) {
        this.setData({ inlineError: result.error.message })
        return result
      }
      this.setData({ confirmationVisible: true, pendingMutation: result.data, resumeMode: '', inlineError: '' })
      return result
    },

    onResumeModeSelect(event) {
      const resumeMode = event?.currentTarget?.dataset?.resumeMode || ''
      if (!['keep', 'edit'].includes(resumeMode)) return
      this.setData({ resumeMode, inlineError: '' })
    },

    onCancelMutation() {
      if (this.data.isMutating) return
      this.setData({ confirmationVisible: false, pendingMutation: null, resumeMode: '' })
    },

    async onConfirmMutation() {
      if (this.data.isMutating || !this.data.pendingMutation) return
      if (this.data.pendingMutation.nextStatus === 'active' && !this.data.resumeMode) {
        this.setData({ inlineError: '请选择沿用原日期，或先调整未来安排。' })
        return failure('RESUME_MODE_REQUIRED', '请选择恢复方式。')
      }
      if (this.data.pendingMutation.nextStatus === 'active' && this.data.resumeMode === 'edit') {
        const planId = this.data.pendingMutation.planId
        this.setData({ confirmationVisible: false, pendingMutation: null, resumeMode: '', inlineError: '' })
        navigateTo({ url: `${PLAN_EDITOR_ROUTE}?planId=${encodeURIComponent(planId)}` })
        return { ok: true, data: { routedToEditor: true, planId } }
      }
      this.setData({ isMutating: true, inlineError: '' })
      const result = await controller().confirmStatusChange(this.data.pendingMutation)
      if (!result.ok) {
        this.setData({
          isMutating: false,
          inlineError: result.error.message,
          confirmationVisible: Boolean(result.data?.requiresConfirmation),
          pendingMutation: result.data?.requiresConfirmation ? result.data : this.data.pendingMutation
        })
        return result
      }
      this.setData({ isMutating: false, confirmationVisible: false, pendingMutation: null, resumeMode: '' })
      await this.loadPlans()
      return result
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createTreatmentPlanListPageDefinition()))

module.exports = {
  CALENDAR_ROUTE,
  HISTORY_ROUTE,
  PLAN_EDITOR_ROUTE,
  STATUS_LABELS,
  STATUS_PREVIEW_DATE_LIMIT,
  createTreatmentPlanListController,
  createTreatmentPlanListPageDefinition,
  fullAffectedDates,
  presentPlanCard
}
