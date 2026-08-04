const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { getCanonicalStage } = require('../../domain/journey-view-model')
const { getStageDetailContent } = require('../../content/stage-detail-content')
const { getStageScienceCards } = require('../../content/science/index')
const { SHORT_DISCLAIMER } = require('../../content/science/science-sources')
const { getScienceArticleRoute } = require('../../content/science/science-illustrations')
const { TREATMENT_TYPE_OPTIONS, SAFETY_COPY } = require('../../data/treatment-plan-templates')
const { getTreatmentPlanRepository } = require('../../repositories/treatment-plan-repository')

const JOURNEY_ROUTE = '/pages/journey/journey'
const PLAN_EDITOR_ROUTE = '/pages/treatment-plan-editor/treatment-plan-editor'
const PLAN_LIST_ROUTE = '/pages/treatment-plan-list/treatment-plan-list'
const TREATMENT_STAGE_ID = 'radio-chemo-adjuvant'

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

  function openEditor(page, treatmentType) {
    if (!TREATMENT_TYPE_OPTIONS.some((item) => item.id === treatmentType)) return false
    const baselinePlanIds = Array.isArray(page._knownPlanIds) ? page._knownPlanIds.slice() : []
    const result = navigateTo({ url: `${PLAN_EDITOR_ROUTE}?treatmentType=${encodeURIComponent(treatmentType)}` })
    if (result === false) {
      page.setData({
        inlinePlanError: '方案引导页暂时没有打开，当前阶段内容已保留，可以稍后再试。',
        viewState: 'ready'
      })
      return false
    }
    page._editorBaselinePlanIds = baselinePlanIds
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
      if (this.data.viewState !== 'ready' || !this.data.showTreatmentPlanEntry || !this.data.awaitingEditorType) return undefined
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
      if (showTreatmentPlanEntry) await readPlans(this)
      return { ok: true, data: detail }
    },

    async refreshTreatmentPlanQueue() {
      const baseline = new Set(this._editorBaselinePlanIds || [])
      const awaitingType = this.data.awaitingEditorType
      const plans = await readPlans(this)
      if (!plans) return
      const saved = plans.find((plan) => !baseline.has(plan.planId) && plan.treatmentType === awaitingType)
      if (!saved) {
        this.setData({ awaitingEditorType: '', pendingTreatmentTypes: [], nextTreatmentType: '', nextTreatmentTypeLabel: '' })
        return
      }
      const pending = this.data.pendingTreatmentTypes.slice()
      const completedIndex = pending.indexOf(awaitingType)
      if (completedIndex >= 0) pending.splice(completedIndex, 1)
      const nextTreatmentType = pending[0] || ''
      const nextOption = TREATMENT_TYPE_OPTIONS.find((item) => item.id === nextTreatmentType)
      this.setData({
        awaitingEditorType: '',
        pendingTreatmentTypes: pending,
        nextTreatmentType,
        nextTreatmentTypeLabel: nextOption ? nextOption.label : ''
      })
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
      this.setData({ treatmentTypeSheetVisible: false, inlinePlanError: '', viewState: 'ready' })
    },

    onStartSelectedTreatmentPlans() {
      const queue = this.data.selectedTreatmentTypes.slice()
      if (!queue.length) {
        this.setData({ inlinePlanError: '可以选择一种或多种治疗类型，也可以暂时跳过。' })
        return false
      }
      this.setData({ treatmentTypeSheetVisible: false, pendingTreatmentTypes: queue })
      return openEditor(this, queue[0])
    },

    onContinueTreatmentPlanQueue() {
      return openEditor(this, this.data.nextTreatmentType)
    },

    onSkipRemainingTreatmentPlans() {
      this.setData({ pendingTreatmentTypes: [], nextTreatmentType: '', nextTreatmentTypeLabel: '', viewState: 'ready' })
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
  buildScienceArticleRoute,
  createStageDetailPageDefinition,
  decodeStageId,
  presentTreatmentTypeOptions,
  resolveStageDetail
}
