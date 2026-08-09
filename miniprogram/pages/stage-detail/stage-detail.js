const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { getCanonicalStage } = require('../../domain/journey-view-model')
const { getStageDetailContent } = require('../../content/stage-detail-content')
const { getStageScienceCards } = require('../../content/science/index')
const { SHORT_DISCLAIMER } = require('../../content/science/science-sources')
const { getScienceArticleRoute } = require('../../content/science/science-illustrations')
const { getStageRecordEntryOptions, getStageRecordEntryPreset } = require('../../content/stage-record-entry-options')
const { TREATMENT_TYPE_OPTIONS, SAFETY_COPY } = require('../../data/treatment-plan-templates')
const { getTreatmentPlanRepository } = require('../../repositories/treatment-plan-repository')
const { createWxStorage } = require('../../services/storage')

const JOURNEY_ROUTE = '/pages/journey/journey'
const PLAN_EDITOR_ROUTE = '/pages/treatment-plan-editor/treatment-plan-editor'
const PLAN_LIST_ROUTE = '/pages/treatment-plan-list/treatment-plan-list'
const REMINDER_ROUTE = '/pages/treatment-reminder/treatment-reminder'
const TREATMENT_STAGE_ID = 'radio-chemo-adjuvant'
const TREATMENT_PLAN_ENTRY_QUEUE_KEY = 'canoe:v1:treatment-plan-entry-queue'
const TREATMENT_PLAN_ENTRY_QUEUE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
const TREATMENT_PLAN_ENTRY_QUEUE_FIELDS = Object.freeze([
  'schemaVersion', 'stageId', 'phase', 'remainingTypes', 'awaitingType', 'baselinePlanIds', 'updatedAt'
])

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function decodeStageId(value) {
  if (typeof value !== 'string' || value.length === 0) return null
  try {
    return decodeURIComponent(value)
  } catch (error) {
    return null
  }
}

function resolveStageDetail(stageId) {
  const decodedStageId = decodeStageId(stageId)
  const stage = getCanonicalStage(decodedStageId)
  const content = stage ? getStageDetailContent(stage.id) : null
  return stage && content
    ? { stage, content, scienceCards: getStageScienceCards(stage.id), scienceDisclaimer: SHORT_DISCLAIMER }
    : null
}

function buildScienceArticleRoute(articleId) {
  return getScienceArticleRoute(articleId)
}

function stageReminderRoute(stageId, option) {
  return `${REMINDER_ROUTE}?stageId=${encodeURIComponent(stageId)}&eventType=${encodeURIComponent(option.eventType)}&presetId=${encodeURIComponent(option.id)}`
}

function genericStageReminderRoute(stageId) {
  return `${REMINDER_ROUTE}?stageId=${encodeURIComponent(stageId)}`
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

function returnToJourney() {
  try {
    if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
      wx.showToast({ title: '未找到这个阶段', icon: 'none' })
    }
    if (typeof wx !== 'undefined' && typeof wx.reLaunch === 'function') {
      wx.reLaunch({ url: JOURNEY_ROUTE })
    }
  } catch (error) {
    // Returning to a safe route is best-effort in native runtime failures.
  }
}

function presentTreatmentTypeOptions(selectedTypes = []) {
  const selected = new Set(isExactArray(selectedTypes) ? selectedTypes : [])
  return TREATMENT_TYPE_OPTIONS.map((item) => ({ ...clone(item), selected: selected.has(item.id) }))
}

function isExactArray(value) {
  if (!Array.isArray(value)) return false
  const keys = Object.keys(value)
  return keys.length === value.length
    && keys.every((key, index) => key === String(index))
    && value.every((item) => item !== null && item !== undefined)
}

function isTreatmentPlanEntryQueue(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const keys = Object.keys(value).sort()
  const expected = [...TREATMENT_PLAN_ENTRY_QUEUE_FIELDS].sort()
  if (keys.length !== expected.length || keys.some((key, index) => key !== expected[index])) return false
  const validTypes = new Set(TREATMENT_TYPE_OPTIONS.map((item) => item.id))
  const validRemaining = isExactArray(value.remainingTypes)
    && value.remainingTypes.length > 0
    && value.remainingTypes.every((item) => validTypes.has(item))
    && new Set(value.remainingTypes).size === value.remainingTypes.length
  const validBaseline = isExactArray(value.baselinePlanIds)
    && value.baselinePlanIds.every((item) => typeof item === 'string' && item.length > 0 && item.length <= 120)
    && new Set(value.baselinePlanIds).size === value.baselinePlanIds.length
  if (
    value.schemaVersion !== 1
    || value.stageId !== TREATMENT_STAGE_ID
    || !['awaiting-save', 'offer-next'].includes(value.phase)
    || !validRemaining
    || !validBaseline
    || !Number.isSafeInteger(value.updatedAt)
    || value.updatedAt < 0
  ) return false
  if (value.phase === 'awaiting-save') return value.awaitingType === value.remainingTypes[0]
  return value.awaitingType === null
}

function isSameTreatmentPlanEntryQueue(left, right) {
  if (!isTreatmentPlanEntryQueue(left) || !isTreatmentPlanEntryQueue(right)) return false
  return left.schemaVersion === right.schemaVersion
    && left.stageId === right.stageId
    && left.phase === right.phase
    && left.awaitingType === right.awaitingType
    && left.updatedAt === right.updatedAt
    && left.remainingTypes.length === right.remainingTypes.length
    && left.remainingTypes.every((item, index) => item === right.remainingTypes[index])
    && left.baselinePlanIds.length === right.baselinePlanIds.length
    && left.baselinePlanIds.every((item, index) => item === right.baselinePlanIds[index])
}

function clearTreatmentPlanEntryQueue(storage) {
  try {
    if (!storage || typeof storage.remove !== 'function' || typeof storage.get !== 'function') throw new Error('Storage unavailable')
    storage.remove(TREATMENT_PLAN_ENTRY_QUEUE_KEY)
    const remaining = storage.get(TREATMENT_PLAN_ENTRY_QUEUE_KEY)
    if (remaining === undefined || remaining === null || remaining === '') {
      return { ok: true, data: null }
    }
    return { ok: false, error: { code: 'QUEUE_CLEAR_FAILED', message: '方案引导状态暂时没有清除成功。' } }
  } catch (error) {
    return { ok: false, error: { code: 'QUEUE_CLEAR_FAILED', message: '方案引导状态暂时没有清除成功。' } }
  }
}

function readTreatmentPlanEntryQueue(storage, currentStageId = TREATMENT_STAGE_ID) {
  try {
    if (!storage || typeof storage.get !== 'function') throw new Error('Storage unavailable')
    const value = storage.get(TREATMENT_PLAN_ENTRY_QUEUE_KEY)
    if (value === undefined || value === null || value === '') return { ok: true, data: null }
    if (!isTreatmentPlanEntryQueue(value) || value.stageId !== currentStageId) {
      const cleared = clearTreatmentPlanEntryQueue(storage)
      return cleared.ok
        ? { ok: true, data: null }
        : { ok: false, error: { code: 'QUEUE_CLEAR_FAILED', message: '方案引导状态无效或不属于当前阶段，但暂时没有清除成功，请重试。' } }
    }
    return { ok: true, data: clone(value) }
  } catch (error) {
    return { ok: false, error: { code: 'QUEUE_READ_FAILED', message: '方案引导状态暂时没有读取成功。' } }
  }
}

function persistTreatmentPlanEntryQueue(storage, value, errorCode, message) {
  if (!isTreatmentPlanEntryQueue(value)) {
    return { ok: false, error: { code: errorCode, message } }
  }
  try {
    if (!storage || typeof storage.set !== 'function' || typeof storage.get !== 'function') throw new Error('Storage unavailable')
    storage.set(TREATMENT_PLAN_ENTRY_QUEUE_KEY, clone(value))
    const persisted = storage.get(TREATMENT_PLAN_ENTRY_QUEUE_KEY)
    return isSameTreatmentPlanEntryQueue(persisted, value)
      ? { ok: true, data: clone(value) }
      : { ok: false, error: { code: errorCode, message } }
  } catch (error) {
    return { ok: false, error: { code: errorCode, message } }
  }
}

function writeTreatmentPlanEntryQueue(storage, value) {
  return persistTreatmentPlanEntryQueue(
    storage,
    value,
    'QUEUE_WRITE_FAILED',
    '暂时没有保存好连续建立顺序，请再试一次。'
  )
}

function restoreTreatmentPlanEntryQueue(storage, value) {
  return persistTreatmentPlanEntryQueue(
    storage,
    value,
    'QUEUE_RESTORE_FAILED',
    '连续建立状态暂时没有恢复成功，请重试。'
  )
}

function createStageDetailPageDefinition(options = {}) {
  const getRepository = typeof options.getTreatmentPlanRepository === 'function'
    ? options.getTreatmentPlanRepository
    : getTreatmentPlanRepository
  const listPlans = typeof options.listPlans === 'function'
    ? options.listPlans
    : () => getRepository().listPlans()
  const navigateTo = typeof options.navigateTo === 'function'
    ? options.navigateTo
    : (value) => callWx('navigateTo', value)
  const queueStorage = options.queueStorage !== undefined
    ? options.queueStorage
    : createWxStorage(typeof wx === 'undefined' ? null : wx)
  const now = typeof options.now === 'function' ? options.now : Date.now

  async function readPlans(page) {
    try {
      const result = await listPlans()
      if (!result || result.ok !== true || !Array.isArray(result.data)) {
        page.setData({ planLoadWarning: '治疗方案暂时没有读取成功，阶段内容仍可继续查看，也可稍后再试。' })
        return null
      }
      const plans = result.data
      page._knownPlanIds = plans.map((plan) => plan.planId).filter(Boolean)
      page.setData({
        planCount: plans.length,
        planCountLabel: plans.length ? `已建立 ${plans.length} 条治疗方案` : '还没有建立治疗方案',
        planLoadWarning: ''
      })
      return plans
    } catch (error) {
      page.setData({ planLoadWarning: '治疗方案暂时没有读取成功，阶段内容仍可继续查看，也可稍后再试。' })
      return null
    }
  }

  function suppressQueueUi(page, message) {
    page.setData({
      pendingTreatmentTypes: [],
      awaitingEditorType: '',
      nextTreatmentType: '',
      nextTreatmentTypeLabel: '',
      queueCleanupPending: true,
      inlinePlanError: message
    })
  }

  function showNextType(page, remainingTypes) {
    const nextTreatmentType = remainingTypes[0] || ''
    const nextOption = TREATMENT_TYPE_OPTIONS.find((item) => item.id === nextTreatmentType)
    page.setData({
      awaitingEditorType: '',
      pendingTreatmentTypes: remainingTypes,
      nextTreatmentType,
      nextTreatmentTypeLabel: nextOption ? nextOption.label : '',
      queueCleanupPending: false
    })
  }

  function showStoredQueue(page, queue) {
    if (!isTreatmentPlanEntryQueue(queue)) return
    if (queue.phase === 'offer-next') {
      showNextType(page, queue.remainingTypes)
      return
    }
    page.setData({
      pendingTreatmentTypes: queue.remainingTypes.slice(),
      awaitingEditorType: queue.awaitingType,
      nextTreatmentType: '',
      nextTreatmentTypeLabel: ''
    })
  }

  function clearQueue(page, retainedQueue) {
    const currentStageId = page?.data?.stage?.id
    const validRetainedQueue = isTreatmentPlanEntryQueue(retainedQueue)
      && retainedQueue.stageId === currentStageId
      ? clone(retainedQueue)
      : null
    let queueToRetain = validRetainedQueue
    if (retainedQueue === undefined && currentStageId === TREATMENT_STAGE_ID) {
      try {
        const storedQueue = queueStorage.get(TREATMENT_PLAN_ENTRY_QUEUE_KEY)
        if (isTreatmentPlanEntryQueue(storedQueue) && storedQueue.stageId === currentStageId) {
          queueToRetain = clone(storedQueue)
        }
      } catch (error) {
        queueToRetain = null
      }
    }
    const cleared = clearTreatmentPlanEntryQueue(queueStorage)
    if (!cleared.ok) {
      showStoredQueue(page, queueToRetain)
      const restored = queueToRetain
        ? restoreTreatmentPlanEntryQueue(queueStorage, queueToRetain)
        : null
      const failure = restored && !restored.ok ? restored : cleared
      const retryMessage = failure.error.message.includes('重试')
        ? failure.error.message
        : `${failure.error.message}请重试。`
      page.setData({
        queueCleanupPending: true,
        inlinePlanError: retryMessage
      })
      return failure
    }
    page.setData({
      pendingTreatmentTypes: [],
      awaitingEditorType: '',
      nextTreatmentType: '',
      nextTreatmentTypeLabel: '',
      queueCleanupPending: false,
      inlinePlanError: ''
    })
    return cleared
  }

  function discardStoredQueue(page) {
    const cleared = clearTreatmentPlanEntryQueue(queueStorage)
    if (cleared.ok) {
      page.setData({
        pendingTreatmentTypes: [],
        awaitingEditorType: '',
        nextTreatmentType: '',
        nextTreatmentTypeLabel: '',
        queueCleanupPending: false,
        inlinePlanError: ''
      })
      return cleared
    }
    suppressQueueUi(page, '方案引导状态暂时没有清除成功，请重试。')
    return cleared
  }

  function readQueueForStage(page, stageId) {
    const read = readTreatmentPlanEntryQueue(queueStorage, stageId)
    if (!read.ok) suppressQueueUi(page, read.error.message)
    return read
  }

  function restoreQueue(page, plans, stageId = TREATMENT_STAGE_ID) {
    const read = readQueueForStage(page, stageId)
    if (!read.ok) {
      return read
    }
    const queue = read.data
    if (!queue) {
      page.setData({
        pendingTreatmentTypes: [],
        awaitingEditorType: '',
        nextTreatmentType: '',
        nextTreatmentTypeLabel: '',
        queueCleanupPending: false
      })
      return read
    }
    const current = now()
    if (!Number.isSafeInteger(current) || current < queue.updatedAt || current - queue.updatedAt > TREATMENT_PLAN_ENTRY_QUEUE_MAX_AGE_MS) {
      return discardStoredQueue(page)
    }
    if (queue.phase === 'offer-next') {
      showNextType(page, queue.remainingTypes)
      return read
    }
    const baseline = new Set(queue.baselinePlanIds)
    const saved = plans.find((plan) => !baseline.has(plan.planId) && plan.treatmentType === queue.awaitingType)
    if (!saved) {
      return clearQueue(page, queue)
    }
    const remainingTypes = queue.remainingTypes.slice(1)
    if (!remainingTypes.length) {
      return clearQueue(page, queue)
    }
    const nextQueue = {
      schemaVersion: 1,
      stageId: TREATMENT_STAGE_ID,
      phase: 'offer-next',
      remainingTypes,
      awaitingType: null,
      baselinePlanIds: plans.map((plan) => plan.planId).filter(Boolean),
      updatedAt: current
    }
    const written = writeTreatmentPlanEntryQueue(queueStorage, nextQueue)
    if (!written.ok) {
      page.setData({ inlinePlanError: written.error.message })
      return written
    }
    showNextType(page, remainingTypes)
    return written
  }

  function openEditor(page, treatmentType, remainingTypes = page.data.pendingTreatmentTypes) {
    if (!TREATMENT_TYPE_OPTIONS.some((item) => item.id === treatmentType)) return false
    const baselinePlanIds = Array.isArray(page._knownPlanIds) ? page._knownPlanIds.slice() : []
    const queue = {
      schemaVersion: 1,
      stageId: TREATMENT_STAGE_ID,
      phase: 'awaiting-save',
      remainingTypes: remainingTypes.slice(),
      awaitingType: treatmentType,
      baselinePlanIds,
      updatedAt: now()
    }
    const written = writeTreatmentPlanEntryQueue(queueStorage, queue)
    if (!written.ok) {
      page.setData({ inlinePlanError: written.error.message, viewState: 'ready' })
      return false
    }
    const result = navigateTo({ url: `${PLAN_EDITOR_ROUTE}?treatmentType=${encodeURIComponent(treatmentType)}` })
    if (result === false) {
      const cleared = clearQueue(page, queue)
      page.setData({
        inlinePlanError: cleared.ok
          ? '方案引导页暂时没有打开，当前阶段内容已保留，可以稍后再试。'
          : '方案引导页暂时没有打开，连续建立状态也没有清除成功，请重试。',
        viewState: 'ready'
      })
      return false
    }
    page.setData({ awaitingEditorType: treatmentType, nextTreatmentType: '', nextTreatmentTypeLabel: '', inlinePlanError: '' })
    return true
  }

  return {
    data: {
      viewState: 'loading',
      stage: null,
      content: null,
      scienceCards: [],
      scienceDisclaimer: '',
      showTreatmentPlanEntry: false,
      showStageRecordEntry: false,
      stageRecordEntryOptions: [],
      treatmentTypeOptions: presentTreatmentTypeOptions(),
      selectedTreatmentTypes: [],
      pendingTreatmentTypes: [],
      treatmentTypeSheetVisible: false,
      awaitingEditorType: '',
      nextTreatmentType: '',
      nextTreatmentTypeLabel: '',
      planCount: 0,
      planCountLabel: '',
      planLoadWarning: '',
      inlinePlanError: '',
      queueCleanupPending: false,
      safetyCopy: SAFETY_COPY
    },

    onLoad(query = {}) {
      return this.loadStage(query.stageId)
    },

    onShow() {
      if (this.data.viewState !== 'ready' || !this.data.showTreatmentPlanEntry) return undefined
      return this.refreshTreatmentPlanQueue()
    },

    async loadStage(stageId) {
      const detail = resolveStageDetail(stageId)
      if (!detail) {
        this.setData({ viewState: 'invalid' })
        returnToJourney()
        return { ok: false, error: { code: 'INVALID_STAGE' } }
      }
      const showTreatmentPlanEntry = detail.stage.id === TREATMENT_STAGE_ID
      const stageRecordEntryOptions = showTreatmentPlanEntry
        ? []
        : getStageRecordEntryOptions(detail.stage.id)
      this.setData({
        viewState: 'ready',
        ...detail,
        showTreatmentPlanEntry,
        showStageRecordEntry: stageRecordEntryOptions.length > 0,
        stageRecordEntryOptions,
        planLoadWarning: '',
        inlinePlanError: ''
      })
      let queueResult = { ok: true, data: null }
      if (showTreatmentPlanEntry) {
        const plans = await readPlans(this)
        if (plans) queueResult = restoreQueue(this, plans, detail.stage.id)
      } else {
        queueResult = readQueueForStage(this, detail.stage.id)
      }
      if (!queueResult.ok) return queueResult
      return { ok: true, data: detail }
    },

    async refreshTreatmentPlanQueue() {
      const plans = await readPlans(this)
      if (!plans) return
      return restoreQueue(this, plans, TREATMENT_STAGE_ID)
    },

    onOpenTreatmentTypeSheet() {
      this.setData({ treatmentTypeSheetVisible: true, inlinePlanError: '' })
    },

    onTreatmentTypeToggle(event) {
      const treatmentType = event?.currentTarget?.dataset?.treatmentType || ''
      if (!TREATMENT_TYPE_OPTIONS.some((item) => item.id === treatmentType)) return
      const currentSelection = isExactArray(this.data.selectedTreatmentTypes) ? this.data.selectedTreatmentTypes : []
      const selected = currentSelection.includes(treatmentType)
        ? currentSelection.filter((item) => item !== treatmentType)
        : currentSelection.concat(treatmentType)
      const ordered = TREATMENT_TYPE_OPTIONS.map((item) => item.id).filter((item) => selected.includes(item))
      this.setData({
        selectedTreatmentTypes: ordered,
        treatmentTypeOptions: presentTreatmentTypeOptions(ordered),
        inlinePlanError: ''
      })
    },

    onSkipTreatmentPlanSetup() {
      const cleared = clearQueue(this)
      if (!cleared.ok) return cleared
      this.setData({ treatmentTypeSheetVisible: false, inlinePlanError: '', viewState: 'ready' })
      return cleared
    },

    onStartSelectedTreatmentPlans() {
      const selectedTypes = this.data.selectedTreatmentTypes
      const validTypes = new Set(TREATMENT_TYPE_OPTIONS.map((item) => item.id))
      const exactSelection = isExactArray(selectedTypes)
      const validSelection = exactSelection
        && selectedTypes.length > 0
        && selectedTypes.every((item) => validTypes.has(item))
        && new Set(selectedTypes).size === selectedTypes.length
      if (!validSelection) {
        this.setData({
          inlinePlanError: !exactSelection || selectedTypes.length
            ? '所选治疗类型状态有误，请重新选择。'
            : '可以选择一种或多种治疗类型，也可以暂时跳过。',
          treatmentTypeSheetVisible: true
        })
        return false
      }
      const queue = selectedTypes.slice()
      this.setData({ treatmentTypeSheetVisible: false, pendingTreatmentTypes: queue })
      return openEditor(this, queue[0], queue)
    },

    onContinueTreatmentPlanQueue() {
      return openEditor(this, this.data.nextTreatmentType)
    },

    onSkipRemainingTreatmentPlans() {
      const read = readTreatmentPlanEntryQueue(queueStorage, TREATMENT_STAGE_ID)
      const retainedQueue = read.ok ? read.data : null
      const cleared = clearQueue(this, retainedQueue)
      if (cleared.ok) this.setData({ viewState: 'ready', inlinePlanError: '' })
      return cleared
    },

    onRetryTreatmentPlanQueueCleanup() {
      const read = readTreatmentPlanEntryQueue(queueStorage, TREATMENT_STAGE_ID)
      const retainedQueue = read.ok ? read.data : null
      return clearQueue(this, retainedQueue)
    },

    onOpenPlanList() {
      navigateTo({ url: PLAN_LIST_ROUTE })
    },

    onOpenStageRecordEntry(event) {
      if (this.data.showStageRecordEntry !== true) return false
      const stageId = this.data.stage?.id
      const presetId = event?.currentTarget?.dataset?.presetId
      const option = this.data.stageRecordEntryOptions.find((item) => item?.id === presetId)
      const preset = option && getStageRecordEntryPreset(stageId, option.eventType, presetId)
      if (!preset) return false
      return navigateTo({ url: stageReminderRoute(stageId, preset) })
    },

    onOpenGenericStageReminder() {
      if (this.data.showStageRecordEntry !== true || !this.data.stage?.id) return false
      return navigateTo({ url: genericStageReminderRoute(this.data.stage.id) })
    },

    openScienceArticle(event) {
      const route = buildScienceArticleRoute(event?.currentTarget?.dataset?.articleId)
      if (!route) return
      navigateTo({ url: route })
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createStageDetailPageDefinition()))

module.exports = {
  JOURNEY_ROUTE,
  PLAN_EDITOR_ROUTE,
  PLAN_LIST_ROUTE,
  REMINDER_ROUTE,
  TREATMENT_PLAN_ENTRY_QUEUE_KEY,
  TREATMENT_PLAN_ENTRY_QUEUE_MAX_AGE_MS,
  buildScienceArticleRoute,
  clearTreatmentPlanEntryQueue,
  createStageDetailPageDefinition,
  decodeStageId,
  genericStageReminderRoute,
  presentTreatmentTypeOptions,
  readTreatmentPlanEntryQueue,
  resolveStageDetail,
  stageReminderRoute
}
