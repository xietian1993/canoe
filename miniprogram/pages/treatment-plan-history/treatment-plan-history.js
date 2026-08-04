const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { validateLocalDate } = require('../../domain/treatment-schedule')
const { getTreatmentPlanRepository } = require('../../repositories/treatment-plan-repository')
const { getHealthEventRepository } = require('../../repositories/health-event-repository')
const { getPetRepository } = require('../../repositories/pet-repository')
const { backfillTreatmentOccurrences: runBackfill } = require('../../services/treatment-plan-completion')

const HISTORY_ORIGINS = Object.freeze({ editor: 'editor', list: 'list' })
const REVIEW_DECISIONS = Object.freeze(['undecided', 'complete', 'skipped', 'cancelled', 'needs-review'])
const DECISION_LABELS = Object.freeze({
  undecided: '尚未选择处理方式',
  complete: '确认已完成',
  skipped: '跳过',
  cancelled: '取消',
  'needs-review': '保留待补记'
})

function pad(value) {
  return String(value).padStart(2, '0')
}

function currentLocalDate() {
  const date = new Date()
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function resolveToday(value) {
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

function selectedIdSet(selectedIds) {
  if (selectedIds instanceof Set) return selectedIds
  return new Set(Array.isArray(selectedIds) ? selectedIds : [])
}

function isReviewableOccurrence(occurrence, options) {
  if (!occurrence || typeof occurrence.occurrenceId !== 'string') return false
  const today = validateLocalDate(options.today) ? options.today : null
  if (occurrence.state === 'needs-review') return !today || occurrence.plannedDate <= today
  return Boolean(options.includeTodayPending)
    && occurrence.state === 'pending'
    && occurrence.plannedDate === today
}

function buildHistoryReviewRows(occurrences, selectedIds = [], options = {}) {
  const selected = selectedIdSet(selectedIds)
  return (Array.isArray(occurrences) ? occurrences : [])
    .filter((occurrence) => isReviewableOccurrence(occurrence, options))
    .sort((left, right) => left.plannedDate.localeCompare(right.plannedDate) || left.sequence - right.sequence)
    .map((occurrence) => {
      const isSelected = selected.has(occurrence.occurrenceId)
      return {
        occurrenceId: occurrence.occurrenceId,
        planId: occurrence.planId,
        sequence: occurrence.sequence,
        sequenceLabel: `第 ${occurrence.sequence} 次`,
        plannedDate: occurrence.plannedDate,
        scheduledDate: occurrence.scheduledDate,
        actualDate: occurrence.scheduledDate,
        storedState: occurrence.state,
        state: 'needs-review',
        stateLabel: '待核对',
        selected: isSelected,
        decision: isSelected ? 'complete' : 'undecided',
        decisionLabel: DECISION_LABELS[isSelected ? 'complete' : 'undecided'],
        revision: occurrence.revision,
        dateError: ''
      }
    })
}

function updateHistoryActualDate(rows, occurrenceId, actualDate) {
  return (Array.isArray(rows) ? rows : []).map((row) => (
    row.occurrenceId === occurrenceId ? { ...row, actualDate, dateError: '' } : row
  ))
}

function updateHistoryDecision(rows, occurrenceId, decision) {
  if (!REVIEW_DECISIONS.includes(decision)) return Array.isArray(rows) ? rows.slice() : []
  return (Array.isArray(rows) ? rows : []).map((row) => (
    row.occurrenceId === occurrenceId
      ? {
          ...row,
          decision,
          decisionLabel: DECISION_LABELS[decision],
          selected: decision === 'complete',
          dateError: ''
        }
      : row
  ))
}

function selectAllHistoryRows(rows, select) {
  return (Array.isArray(rows) ? rows : []).map((row) => {
    if (!select && row.decision !== 'complete') return row
    const decision = select ? 'complete' : 'undecided'
    return { ...row, decision, decisionLabel: DECISION_LABELS[decision], selected: select, dateError: '' }
  })
}

function selectedCount(rows) {
  return (Array.isArray(rows) ? rows : []).filter((row) => row.decision === 'complete').length
}

function allSelected(rows) {
  return Array.isArray(rows) && rows.length > 0 && rows.every((row) => row.decision === 'complete')
}

function decisionsToSubmit(rows) {
  return (Array.isArray(rows) ? rows : []).map((row) => {
    const decision = REVIEW_DECISIONS.includes(row.decision)
      ? row.decision
      : row.selected ? 'complete' : 'needs-review'
    return { ...row, decision, selected: decision === 'complete' }
  })
}

function validateCompletionDates(rows, today, occupiedDates = []) {
  const errors = {}
  const occupied = occupiedDates
    .map((item) => typeof item === 'string'
      ? { occurrenceId: null, actualDate: item }
      : item)
    .filter((item) => item && validateLocalDate(item.actualDate))
  const seen = new Map()
  const completed = decisionsToSubmit(rows).filter((row) => row.decision === 'complete')
  for (const row of completed) {
    if (!validateLocalDate(row.actualDate)) {
      errors[row.occurrenceId] = '请选择有效的实际日期。'
    } else if (row.actualDate > today) {
      errors[row.occurrenceId] = '实际日期不能晚于今天。'
    } else if (occupied.some((item) => item.actualDate === row.actualDate && item.occurrenceId !== row.occurrenceId)) {
      errors[row.occurrenceId] = '这个实际日期已有一次完成记录。'
    } else if (seen.has(row.actualDate)) {
      errors[row.occurrenceId] = '两次补记不能使用同一个实际日期。'
      errors[seen.get(row.actualDate)] = '两次补记不能使用同一个实际日期。'
    } else {
      seen.set(row.actualDate, row.occurrenceId)
    }
  }
  return errors
}

function rowsWithErrors(rows, rowErrors) {
  return decisionsToSubmit(rows).map((row) => ({ ...row, dateError: rowErrors[row.occurrenceId] || '' }))
}

function createTreatmentPlanHistoryController(options = {}) {
  const repository = options.repository
  const backfill = typeof options.backfillTreatmentOccurrences === 'function'
    ? options.backfillTreatmentOccurrences
    : runBackfill
  const getToday = () => resolveToday(options.today)
  let loadedPlan = null
  let loadedRows = []
  let occupiedActualDates = []

  function listFullPlanOccurrences(planId, today, fallbackMessage) {
    return invoke(repository, 'listOccurrences', [{ planId, includeInactive: true, today }], fallbackMessage)
  }

  async function refreshPlanCompletion(today) {
    if (!loadedPlan || loadedPlan.planStateAtCreation !== 'completed') return { planCompleted: false, statusError: null }
    const occurrences = await listFullPlanOccurrences(
      loadedPlan.planId,
      today,
      '暂时没能确认方案是否全部核对完成。'
    )
    if (!occurrences.ok) return { planCompleted: false, statusError: occurrences.error }
    const unresolved = occurrences.data.some((item) => (
      ['pending', 'needs-review'].includes(item.state) && item.plannedDate <= today
    ))
    if (unresolved) return { planCompleted: false, statusError: null }
    const latest = await invoke(repository, 'getPlan', [loadedPlan.planId], '暂时没能读取方案最新状态。')
    if (!latest.ok) return { planCompleted: false, statusError: latest.error }
    loadedPlan = latest.data
    if (latest.data.status === 'completed') return { planCompleted: true, statusError: null }
    const changed = await invoke(repository, 'setPlanStatus', [
      latest.data.planId, 'completed', latest.data.revision
    ], '历史已核对，但方案状态还没有更新。')
    if (!changed.ok) return { planCompleted: false, statusError: changed.error }
    loadedPlan = changed.data
    return { planCompleted: true, statusError: null }
  }

  function validate(rows, today = getToday()) {
    const normalized = decisionsToSubmit(rows)
    const rowErrors = validateCompletionDates(normalized, today, occupiedActualDates)
    return Object.keys(rowErrors).length
      ? failure('INVALID_ACTUAL_DATES', '请先修正标出的实际日期。', { rowErrors, rows: rowsWithErrors(normalized, rowErrors) })
      : { ok: true, data: { rows: rowsWithErrors(normalized, {}), recordCount: selectedCount(normalized) } }
  }

  return {
    async load(planId, todayValue) {
      const today = validateLocalDate(todayValue) ? todayValue : getToday()
      if (typeof planId !== 'string' || !planId) return failure('INVALID_PLAN_ID', '没有找到要核对的治疗方案。')
      const planResult = await invoke(repository, 'getPlan', [planId], '暂时没能读取这条治疗方案。')
      if (!planResult.ok) return planResult
      const occurrenceResult = await listFullPlanOccurrences(
        planId,
        today,
        '暂时没能读取需要核对的历史日期。'
      )
      if (!occurrenceResult.ok) return occurrenceResult
      loadedPlan = planResult.data
      occupiedActualDates = occurrenceResult.data
        .filter((item) => item.state === 'completed' && validateLocalDate(item.actualDate))
        .map((item) => ({ occurrenceId: item.occurrenceId, actualDate: item.actualDate }))
      loadedRows = buildHistoryReviewRows(occurrenceResult.data, [], {
        today,
        includeTodayPending: loadedPlan.planStateAtCreation !== 'not-started'
      })
      const completion = loadedRows.length === 0
        ? await refreshPlanCompletion(today)
        : { planCompleted: loadedPlan.status === 'completed', statusError: null }
      return {
        ok: true,
        data: {
          plan: loadedPlan,
          rows: loadedRows,
          selectedCount: 0,
          allSelected: false,
          today,
          planCompleted: completion.planCompleted,
          statusError: completion.statusError
        }
      }
    },

    validate,

    async submit(rows) {
      if (!loadedPlan) return failure('HISTORY_NOT_LOADED', '请先重新加载历史日期。')
      const today = getToday()
      const freshOccurrences = await listFullPlanOccurrences(
        loadedPlan.planId,
        today,
        '暂时没能确认最新的历史日期，请重试。'
      )
      if (!freshOccurrences.ok) return freshOccurrences
      occupiedActualDates = freshOccurrences.data
        .filter((item) => item.state === 'completed' && validateLocalDate(item.actualDate))
        .map((item) => ({ occurrenceId: item.occurrenceId, actualDate: item.actualDate }))
      const validation = validate(rows, today)
      if (!validation.ok) return validation
      const normalized = validation.data.rows
      const knownIds = new Set(loadedRows.map((row) => row.occurrenceId))
      if (normalized.some((row) => !knownIds.has(row.occurrenceId))) {
        return failure('INVALID_REVIEW_ROWS', '核对日期已发生变化，请重新加载。')
      }

      const completedIds = []
      const terminalIds = []
      const failedIds = []
      const failedDates = []
      const entries = normalized
        .filter((row) => row.decision === 'complete')
        .map((row) => ({ occurrenceId: row.occurrenceId, actualDate: row.actualDate }))

      if (entries.length) {
        let result
        try {
          result = await backfill({ entries }, options.completionDependencies || { treatmentPlans: repository })
        } catch (error) {
          result = null
        }
        if (result && result.ok && result.data) {
          completedIds.push(...(Array.isArray(result.data.completedIds) ? result.data.completedIds : []))
          failedIds.push(...(Array.isArray(result.data.failedIds) ? result.data.failedIds : []))
          failedDates.push(...(Array.isArray(result.data.failedDates) ? result.data.failedDates.filter(validateLocalDate) : []))
        } else {
          failedIds.push(...entries.map((entry) => entry.occurrenceId))
          failedDates.push(...entries.map((entry) => entry.actualDate))
        }
      }

      for (const row of normalized.filter((item) => ['skipped', 'cancelled'].includes(item.decision))) {
        const result = await invoke(repository, 'setOccurrenceState', [
          row.occurrenceId, row.decision, row.revision
        ], '这个日期的状态没有保存成功。')
        if (result.ok) terminalIds.push(row.occurrenceId)
        else {
          failedIds.push(row.occurrenceId)
          failedDates.push(row.scheduledDate)
        }
      }

      const successfulIds = new Set([...completedIds, ...terminalIds])
      const failedIdSet = new Set(failedIds)
      loadedRows = normalized
        .filter((row) => !successfulIds.has(row.occurrenceId))
        .map((row) => failedIdSet.has(row.occurrenceId) && row.decision === 'complete'
          ? { ...row, selected: true, decision: 'complete', decisionLabel: DECISION_LABELS.complete }
          : row)
      occupiedActualDates = occupiedActualDates.concat(normalized
        .filter((row) => completedIds.includes(row.occurrenceId))
        .map((row) => ({ occurrenceId: row.occurrenceId, actualDate: row.actualDate })))

      const completion = await refreshPlanCompletion(today)
      const uniqueFailedIds = [...new Set(failedIds)]
      const uniqueFailedDates = [...new Set(failedDates.filter(validateLocalDate))]
      const recordCount = completedIds.length
      const text = `已完成本次整理：成功 ${recordCount} 条，失败 ${uniqueFailedIds.length} 条，仍待核对 ${loadedRows.length} 条。`
      return {
        ok: true,
        data: {
          rows: loadedRows,
          selectedCount: selectedCount(loadedRows),
          allSelected: allSelected(loadedRows),
          completedIds,
          terminalIds,
          failedIds: uniqueFailedIds,
          failedDates: uniqueFailedDates,
          feedback: { kind: 'static-summary', text, recordCount },
          fireworks: false,
          planCompleted: completion.planCompleted,
          statusError: completion.statusError
        }
      }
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

function createTreatmentPlanHistoryPageDefinition(options = {}) {
  const getRepository = typeof options.getTreatmentPlanRepository === 'function'
    ? options.getTreatmentPlanRepository
    : getTreatmentPlanRepository
  const getHealth = typeof options.getHealthEventRepository === 'function'
    ? options.getHealthEventRepository
    : getHealthEventRepository
  const getPet = typeof options.getPetRepository === 'function' ? options.getPetRepository : getPetRepository
  const backfill = typeof options.backfillTreatmentOccurrences === 'function'
    ? options.backfillTreatmentOccurrences
    : runBackfill
  const today = () => resolveToday(options.today)
  const navigateBack = typeof options.navigateBack === 'function'
    ? options.navigateBack
    : (value) => callWx('navigateBack', value)

  function ensureController(page) {
    if (!page._historyController) {
      const repository = getRepository()
      page._historyController = createTreatmentPlanHistoryController({
        repository,
        today,
        backfillTreatmentOccurrences: backfill,
        completionDependencies: {
          treatmentPlans: repository,
          healthEvents: getHealth(),
          pet: getPet()
        }
      })
    }
    return page._historyController
  }

  function applyRows(page, rows, extra = {}) {
    page.setData({
      rows,
      selectedCount: selectedCount(rows),
      allSelected: allSelected(rows),
      ...extra
    })
  }

  return {
    data: {
      viewState: 'loading',
      planId: '',
      planTitle: '',
      completedCountHint: 0,
      today: today(),
      rows: [],
      selectedCount: 0,
      allSelected: false,
      confirmationVisible: false,
      confirmationCount: 0,
      confirmationCopy: '',
      isSubmitting: false,
      inlineError: '',
      feedback: null,
      failedDates: [],
      fireworks: false,
      planCompleted: false,
      returnOrigin: HISTORY_ORIGINS.list
    },

    onLoad(query = {}) {
      const completedCount = Number(query.completedCount)
      const returnOrigin = Object.values(HISTORY_ORIGINS).includes(query.origin)
        ? query.origin
        : HISTORY_ORIGINS.list
      this.setData({
        planId: typeof query.planId === 'string' ? query.planId : '',
        completedCountHint: Number.isInteger(completedCount) && completedCount > 0 ? completedCount : 0,
        today: today(),
        returnOrigin
      })
      this._loadPromise = this.loadHistory()
      return this._loadPromise
    },

    onUnload() {
      this._loadToken = (this._loadToken || 0) + 1
    },

    async loadHistory() {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      this.setData({ viewState: 'loading', inlineError: '', feedback: null, failedDates: [] })
      const result = await ensureController(this).load(this.data.planId, this.data.today)
      if (token !== this._loadToken) return result
      if (!result.ok) {
        this.setData({ viewState: 'error', inlineError: result.error.message })
        return result
      }
      applyRows(this, result.data.rows, {
        viewState: 'ready',
        planTitle: result.data.plan.title,
        inlineError: result.data.statusError ? result.data.statusError.message : '',
        planCompleted: result.data.planCompleted
      })
      return result
    },

    onRetry() {
      this._loadPromise = this.loadHistory()
      return this._loadPromise
    },

    onToggleAll() {
      const rows = selectAllHistoryRows(this.data.rows, !this.data.allSelected)
      applyRows(this, rows, { inlineError: '', feedback: null, failedDates: [] })
    },

    onToggleRow(event) {
      const occurrenceId = event?.currentTarget?.dataset?.occurrenceId || ''
      const row = this.data.rows.find((item) => item.occurrenceId === occurrenceId)
      if (!row) return
      const decision = row.decision === 'complete' ? 'undecided' : 'complete'
      applyRows(this, updateHistoryDecision(this.data.rows, occurrenceId, decision), {
        inlineError: '', feedback: null, failedDates: []
      })
    },

    onActualDateChange(event) {
      const occurrenceId = event?.currentTarget?.dataset?.occurrenceId || ''
      const actualDate = event?.detail?.value || ''
      applyRows(this, updateHistoryActualDate(this.data.rows, occurrenceId, actualDate), {
        inlineError: '', feedback: null, failedDates: []
      })
    },

    onDecisionSelect(event) {
      const occurrenceId = event?.currentTarget?.dataset?.occurrenceId || ''
      const decision = event?.currentTarget?.dataset?.decision || ''
      applyRows(this, updateHistoryDecision(this.data.rows, occurrenceId, decision), {
        inlineError: '', feedback: null, failedDates: []
      })
    },

    onReviewSubmit() {
      if (this.data.isSubmitting) return
      const validation = ensureController(this).validate(this.data.rows, this.data.today)
      if (!validation.ok) {
        applyRows(this, validation.data.rows, { inlineError: validation.error.message })
        return validation
      }
      const hasDecision = validation.data.rows.some((row) => row.decision !== 'undecided')
      if (!hasDecision) {
        this.setData({ inlineError: '请先勾选要补记的日期，或明确选择跳过、取消。' })
        return failure('DECISION_REQUIRED', this.data.inlineError)
      }
      const count = validation.data.recordCount
      applyRows(this, validation.data.rows, {
        confirmationVisible: true,
        confirmationCount: count,
        confirmationCopy: `本次将创建 ${count} 条历史健康记录。`,
        inlineError: ''
      })
      return validation
    },

    onCancelConfirmation() {
      if (!this.data.isSubmitting) this.setData({ confirmationVisible: false })
    },

    async onConfirmSubmit() {
      if (this.data.isSubmitting || !this.data.confirmationVisible) return
      this.setData({ isSubmitting: true, inlineError: '' })
      const result = await ensureController(this).submit(this.data.rows)
      if (!result.ok) {
        const rows = result.data?.rows || this.data.rows
        applyRows(this, rows, { isSubmitting: false, confirmationVisible: false, inlineError: result.error.message })
        return result
      }
      applyRows(this, result.data.rows, {
        isSubmitting: false,
        confirmationVisible: false,
        inlineError: result.data.statusError ? result.data.statusError.message : '',
        feedback: result.data.feedback,
        failedDates: result.data.failedDates,
        fireworks: false,
        planCompleted: result.data.planCompleted
      })
      return result
    },

    onDone() {
      if (!this.data.isSubmitting) {
        navigateBack({ delta: this.data.returnOrigin === HISTORY_ORIGINS.editor ? 2 : 1 })
      }
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createTreatmentPlanHistoryPageDefinition()))

module.exports = {
  DECISION_LABELS,
  HISTORY_ORIGINS,
  REVIEW_DECISIONS,
  buildHistoryReviewRows,
  createTreatmentPlanHistoryController,
  createTreatmentPlanHistoryPageDefinition,
  selectAllHistoryRows,
  updateHistoryActualDate,
  updateHistoryDecision,
  validateCompletionDates
}
