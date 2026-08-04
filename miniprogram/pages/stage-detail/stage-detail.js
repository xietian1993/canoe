const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { getCanonicalStage } = require('../../domain/journey-view-model')
const { getStageDetailContent } = require('../../content/stage-detail-content')
const { getStageScienceCards } = require('../../content/science/index')
const { SHORT_DISCLAIMER } = require('../../content/science/science-sources')
const { getScienceArticleRoute } = require('../../content/science/science-illustrations')
const { TREATMENT_TYPE_OPTIONS, SAFETY_COPY } = require('../../data/treatment-plan-templates')
const { getTreatmentPlanRepository } = require('../../repositories/treatment-plan-repository')
const { createWxStorage } = require('../../services/storage')

const JOURNEY_ROUTE = '/pages/journey/journey'
const PLAN_EDITOR_ROUTE = '/pages/treatment-plan-editor/treatment-plan-editor'
const PLAN_LIST_ROUTE = '/pages/treatment-plan-list/treatment-plan-list'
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
  const selected = new Set(selectedTypes)
  return TREATMENT_TYPE_OPTIONS.map((item) => ({ ...clone(item), selected: selected.has(item.id) }))
}

function isTreatmentPlanEntryQueue(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const keys = Object.keys(value).sort()
  const expected = [...TREATMENT_PLAN_ENTRY_QUEUE_FIELDS].sort()
  if (keys.length !== expected.length || keys.some((key, index) => key !== expected[index])) return false
  const validTypes = new Set(TREATMENT_TYPE_OPTIONS.map((item) => item.id))
  const validRemaining = Array.isArray(value.remainingTypes)
    && value.remainingTypes.length > 0
    && value.remainingTypes.every((item) => validTypes.has(item))
    && new Set(value.remainingTypes).size === value.remainingTypes.length
  const validBaseline = Array.isArray(value.baselinePlanIds)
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

function clearTreatmentPlanEntryQueue(storage) {
  try {
    if (!storage || typeof storage.remove !== 'function' || typeof storage.get !== 'function') throw new Error('Storage unavailable')
    storage.remove(TREATMENT_PLAN_ENTRY_QUEUE_KEY)
    const remaining = storage.get(TREATMENT_PLAN_ENTRY_QUEUE_KEY)
    return remaining === undefined || remaining === null || remaining === ''
      ? { ok: true, data: null }
      : { ok: false, error: { code: 'QUEUE_CLEAR_FAILED', message: '方案引导状态暂时没有清除成功。' } }
  } catch (error) {
    return { ok: false, error: { code: 'QUEUE_CLEAR_FAILED', message: '方案引导状态暂时没有清除成功。' } }
  }
}

function readTreatmentPlanEntryQueue(storage) {
  try {
    if (!storage || typeof storage.get !== 'function') throw new Error('Storage unavailable')
    const value = storage.get(TREATMENT_PLAN_ENTRY_QUEUE_KEY)
    if (value === undefined || value === null || value === '') return { ok: true, data: null }
    if (!isTreatmentPlanEntryQueue(value)) {
      clearTreatmentPlanEntryQueue(storage)
      return { ok: true, data: null }
    }
    return { ok: true, data: clone(value) }
  } catch (error) {
    return { ok: false, error: { code: 'QUEUE_READ_FAILED', message: '方案引导状态暂时没有读取成功。' } }
  }
}

function writeTreatmentPlanEntryQueue(storage, value) {
  if (!isTreatmentPlanEntryQueue(value)) {
    return { ok: false, error: { code: 'INVALID_QUEUE', message: '方案引导状态无效。' } }
  }
  try {
    if (!storage || typeof storage.set !== 'function') throw new Error('Storage unavailable')
    storage.set(TREATMENT_PLAN_ENTRY_QUEUE_KEY, clone(value))
    return { ok: true, data: clone(value) }
  } catch (error) {
    return { ok: false, error: { code: 'QUEUE_WRITE_FAILED', message: '暂时没有保存好连续建立顺序，请再试一次。' } }
  }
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

  function clearQueue(page) {
    clearTreatmentPlanEntryQueue(queueStorage)
    page.setData({
      pendingTreatmentTypes: [],
      awaitingEditorType: '',
      nextTreatmentType: '',
      nextTreatmentTypeLabel: ''
    })
  }

  function showNextType(page, remainingTypes) {
    const nextTreatmentType = remainingTypes[0] || ''
    const nextOption = TREATMENT_TYPE_OPTIONS.find((item) => item.id === nextTreatmentType)
    page.setData({
      awaitingEditorType: '',
      pendingTreatmentTypes: remainingTypes,
      nextTreatmentType,
      nextTreatmentTypeLabel: nextOption ? nextOption.label : ''
    })
  }

  function restoreQueue(page, plans) {
    const read = readTreatmentPlanEntryQueue(queueStorage)
    if (!read.ok) {
      page.setData({ inlinePlanError: read.error.message })
      return
    }
    const queue = read.data
    if (!queue) return
    const current = now()
    if (!Number.isSafeInteger(current) || current < queue.updatedAt || current - queue.updatedAt > TREATMENT_PLAN_ENTRY_QUEUE_MAX_AGE_MS) {
      clearQueue(page)
      return
    }
    if (queue.phase === 'offer-next') {
      showNextType(page, queue.remainingTypes)
      return
    }
    const baseline = new Set(queue.baselinePlanIds)
    const saved = plans.find((plan) => !baseline.has(plan.planId) && plan.treatmentType === queue.awaitingType)
    if (!saved) {
      clearQueue(page)
      return
    }
    const remainingTypes = queue.remainingTypes.slice(1)
    if (!remainingTypes.length) {
      clearQueue(page)
      return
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
      return
    }
    showNextType(page, remainingTypes)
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
      clearTreatmentPlanEntryQueue(queueStorage)
      page.setData({
        inlinePlanError: '方案引导页暂时没有打开，当前阶段内容已保留，可以稍后再试。',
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
      this.setData({
        viewState: 'ready',
        ...detail,
        showTreatmentPlanEntry,
        planLoadWarning: '',
        inlinePlanError: ''
      })
      if (showTreatmentPlanEntry) {
        const plans = await readPlans(this)
        if (plans) restoreQueue(this, plans)
      } else {
        clearQueue(this)
      }
      return { ok: true, data: detail }
    },

    async refreshTreatmentPlanQueue() {
      const plans = await readPlans(this)
      if (!plans) return
      restoreQueue(this, plans)
    },

    onOpenTreatmentTypeSheet() {
      this.setData({ treatmentTypeSheetVisible: true, inlinePlanError: '' })
    },

    onTreatmentTypeToggle(event) {
      const treatmentType = event?.currentTarget?.dataset?.treatmentType || ''
      if (!TREATMENT_TYPE_OPTIONS.some((item) => item.id === treatmentType)) return
      const selected = this.data.selectedTreatmentTypes.includes(treatmentType)
        ? this.data.selectedTreatmentTypes.filter((item) => item !== treatmentType)
        : this.data.selectedTreatmentTypes.concat(treatmentType)
      const ordered = TREATMENT_TYPE_OPTIONS.map((item) => item.id).filter((item) => selected.includes(item))
      this.setData({
        selectedTreatmentTypes: ordered,
        treatmentTypeOptions: presentTreatmentTypeOptions(ordered),
        inlinePlanError: ''
      })
    },

    onSkipTreatmentPlanSetup() {
      clearQueue(this)
      this.setData({ treatmentTypeSheetVisible: false, inlinePlanError: '', viewState: 'ready' })
    },

    onStartSelectedTreatmentPlans() {
      const queue = this.data.selectedTreatmentTypes.slice()
      if (!queue.length) {
        this.setData({ inlinePlanError: '可以选择一种或多种治疗类型，也可以暂时跳过。' })
        return false
      }
      this.setData({ treatmentTypeSheetVisible: false, pendingTreatmentTypes: queue })
      return openEditor(this, queue[0], queue)
    },

    onContinueTreatmentPlanQueue() {
      return openEditor(this, this.data.nextTreatmentType)
    },

    onSkipRemainingTreatmentPlans() {
      clearQueue(this)
      this.setData({ viewState: 'ready' })
    },

    onOpenPlanList() {
      navigateTo({ url: PLAN_LIST_ROUTE })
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
  TREATMENT_PLAN_ENTRY_QUEUE_KEY,
  TREATMENT_PLAN_ENTRY_QUEUE_MAX_AGE_MS,
  buildScienceArticleRoute,
  clearTreatmentPlanEntryQueue,
  createStageDetailPageDefinition,
  decodeStageId,
  presentTreatmentTypeOptions,
  readTreatmentPlanEntryQueue,
  resolveStageDetail
}
