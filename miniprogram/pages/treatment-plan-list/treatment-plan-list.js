const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { validateLocalDate, buildSchedule } = require('../../domain/treatment-schedule')
const { changePlanStatus } = require('../../domain/treatment-plan')
const { TREATMENT_TYPE_OPTIONS } = require('../../data/treatment-plan-templates')
const { getTreatmentPlanRepository } = require('../../repositories/treatment-plan-repository')

const PLAN_EDITOR_ROUTE = '/pages/treatment-plan-editor/treatment-plan-editor'
const CALENDAR_ROUTE = '/pages/treatment-calendar/treatment-calendar'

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
  const next = relevant
    .filter((item) => ['pending', 'needs-review'].includes(item.state) && item.scheduledDate >= today)
    .sort((left, right) => left.scheduledDate.localeCompare(right.scheduledDate) || left.sequence - right.sequence)[0]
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
    progressLabel: `第 ${completedCount} / ${totalCount} 次`,
    canPause: plan.status === 'active',
    canResume: plan.status === 'paused',
    canEdit: ['active', 'paused'].includes(plan.status),
    canArchive: ['active', 'paused'].includes(plan.status)
  }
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
    const affectedDates = [...new Set(occurrenceResult.data
      .filter((item) => ['pending', 'needs-review'].includes(item.state) && item.scheduledDate >= today)
      .map((item) => item.scheduledDate))].sort()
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
        affectedDates,
        affectedCount: affectedDates.length,
        requiresConfirmation: true
      }
    }
  }

  async function mutateStatus(planId, nextStatus, expectedRevision) {
    const latest = await invoke(repository, 'getPlan', [planId], '暂时没能读取这条治疗方案，请重新打开。')
    if (!latest.ok) return latest
    if (latest.data.revision !== expectedRevision) {
      const preview = await statusPreviewFromPlan(latest.data, nextStatus)
      return failure('REVISION_CONFLICT', '方案已经发生变化，请重新核对影响日期后再确认。', preview.ok ? preview.data : undefined)
    }
    const transition = changePlanStatus(latest.data, nextStatus, latest.data.updatedAt)
    if (!transition.ok) return failure('INVALID_STATUS_TRANSITION', '这条方案当前不能进行这项更改。')
    return invoke(repository, 'setPlanStatus', [planId, nextStatus, latest.data.revision], '方案状态没有保存成功，请再试一次。')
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
      return mutateStatus(preview.planId, preview.nextStatus, preview.expectedRevision)
    },

    archive(planId, expectedRevision) {
      return mutateStatus(planId, 'archived', expectedRevision)
    },

    pause(planId, expectedRevision) {
      return mutateStatus(planId, 'paused', expectedRevision)
    },

    resume(planId, expectedRevision) {
      return mutateStatus(planId, 'active', expectedRevision)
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
  PLAN_EDITOR_ROUTE,
  STATUS_LABELS,
  createTreatmentPlanListController,
  createTreatmentPlanListPageDefinition,
  presentPlanCard
}
