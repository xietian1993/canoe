const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { createTreatmentPlan, PLAN_STATES_AT_CREATION } = require('../../domain/treatment-plan')
const { addLocalDays, buildSchedulePreview, TREATMENT_TYPES, validateLocalDate } = require('../../domain/treatment-schedule')
const { getTreatmentPlanRepository } = require('../../repositories/treatment-plan-repository')
const { getPetRepository } = require('../../repositories/pet-repository')
const {
  SAFETY_COPY,
  TREATMENT_TYPE_OPTIONS,
  safeExplanationForStep,
  templatesForTreatmentType
} = require('../../data/treatment-plan-templates')

const HISTORY_ROUTE = '/pages/treatment-plan-history/treatment-plan-history'
const STAGE_ID = 'radio-chemo-adjuvant'
const PREVIEW_PLAN_ID = 'tpl_preview_editor0001'
const PREVIEW_PAGE_SIZE = 12

const PLAN_STATE_OPTIONS = Object.freeze([
  Object.freeze({ id: 'not-started', label: '尚未开始', hint: '日期会作为待核对安排' }),
  Object.freeze({ id: 'in-progress', label: '正在进行', hint: '保存后再核对已发生的日期' }),
  Object.freeze({ id: 'completed', label: '已经完成', hint: '保存后逐项确认历史日期' })
])

const CUSTOM_RULE_OPTIONS = Object.freeze([
  Object.freeze({ id: 'interval', label: '每 N 天' }),
  Object.freeze({ id: 'weekdays', label: '每周指定日期' }),
  Object.freeze({ id: 'explicit-dates', label: '指定日期' })
])

const WEEKDAY_OPTIONS = Object.freeze([
  Object.freeze({ id: 1, label: '周一' }),
  Object.freeze({ id: 2, label: '周二' }),
  Object.freeze({ id: 3, label: '周三' }),
  Object.freeze({ id: 4, label: '周四' }),
  Object.freeze({ id: 5, label: '周五' }),
  Object.freeze({ id: 6, label: '周六' }),
  Object.freeze({ id: 0, label: '周日' })
])

const ERROR_MESSAGES = Object.freeze({
  INVALID_TREATMENT_TYPE: '请选择治疗类型。',
  INVALID_PLAN_STATE_AT_CREATION: '请选择建档时的状态。',
  INVALID_SCHEDULE_RULE: '请把日期规则填写完整。',
  INVALID_INTERVAL: '请填写大于 0 的间隔天数。',
  INVALID_WEEKDAYS: '请至少选择一个星期。',
  INVALID_EXPLICIT_DATES: '请填写有效的指定日期。',
  INVALID_LOCAL_DATE: '请填写有效的开始日期。',
  SCHEDULE_END_REQUIRED: '请在次数和结束日期中选择一种。',
  INVALID_SCHEDULE_COUNT: '请填写大于 0 的计划次数。',
  INVALID_END_DATE: '请确认结束日期不早于开始日期。',
  INVALID_TITLE: '方案名称最多填写 60 个字符。',
  MAX_PLAN_SPAN_EXCEEDED: '单条方案的日期范围最长为十年，可以缩短后再试。'
})

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function pad(value) {
  return String(value).padStart(2, '0')
}

function currentLocalDate() {
  const date = new Date()
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function validToday(value) {
  return typeof value === 'function'
    ? validToday(value())
    : validateLocalDate(value) ? value : currentLocalDate()
}

function failure(code, message) {
  return { ok: false, error: { code, message: message || ERROR_MESSAGES[code] || '这一页的信息还不完整，请核对后再试。' } }
}

function safeResult(result, fallbackMessage) {
  if (result && result.ok === true) return result
  if (result && result.error && typeof result.error.code === 'string') {
    return failure(result.error.code, result.error.message)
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

function createInitialPlanDraft(query = {}) {
  const startDate = validateLocalDate(query.startDate)
    ? query.startDate
    : validateLocalDate(query.today) ? query.today : currentLocalDate()
  return {
    treatmentType: TREATMENT_TYPES.includes(query.treatmentType) ? query.treatmentType : '',
    planStateAtCreation: PLAN_STATES_AT_CREATION.includes(query.planStateAtCreation)
      ? query.planStateAtCreation
      : 'not-started',
    templateId: '',
    customRule: false,
    allowedCustomKinds: [],
    scheduleRule: null,
    scheduleEnd: null,
    scheduleEndMode: 'count',
    scheduleCount: '',
    endDate: '',
    durationWeeks: '',
    explicitDatesText: '',
    startDate,
    title: '',
    completedCount: ''
  }
}

function scheduleEndModeFor(scheduleEnd) {
  if (!scheduleEnd || !scheduleEnd.kind) return 'count'
  if (scheduleEnd.kind === 'count') return 'count'
  if (scheduleEnd.kind === 'end-date') return 'end-date'
  return 'start-only'
}

function draftFromPlan(plan) {
  const draft = createInitialPlanDraft(plan)
  return {
    ...draft,
    treatmentType: plan.treatmentType,
    planStateAtCreation: plan.planStateAtCreation,
    scheduleRule: clone(plan.scheduleRule),
    scheduleEnd: clone(plan.scheduleEnd),
    scheduleEndMode: scheduleEndModeFor(plan.scheduleEnd),
    scheduleCount: plan.scheduleEnd.kind === 'count' ? plan.scheduleEnd.count : '',
    endDate: plan.scheduleEnd.kind === 'end-date' ? plan.scheduleEnd.endDate : '',
    explicitDatesText: plan.scheduleRule.kind === 'explicit-dates' ? plan.scheduleRule.dates.join('\n') : '',
    title: plan.title === '治疗安排' ? '' : plan.title
  }
}

function normalizedPlanInput(input) {
  const candidate = {
    stageId: STAGE_ID,
    treatmentType: input && input.treatmentType,
    title: input && input.title,
    planStateAtCreation: input && input.planStateAtCreation,
    scheduleRule: input && input.scheduleRule,
    startDate: input && input.startDate,
    scheduleEnd: input && input.scheduleEnd
  }
  const created = createTreatmentPlan(candidate, { now: 0, planId: PREVIEW_PLAN_ID })
  if (!created.ok) return failure(created.error.code)
  return {
    ok: true,
    data: {
      stageId: created.data.stageId,
      treatmentType: created.data.treatmentType,
      title: created.data.title,
      planStateAtCreation: created.data.planStateAtCreation,
      scheduleRule: clone(created.data.scheduleRule),
      startDate: created.data.startDate,
      scheduleEnd: clone(created.data.scheduleEnd)
    }
  }
}

function createTreatmentPlanEditorController(options = {}) {
  const repository = options.repository
  const today = () => validToday(options.today)

  return {
    async load(query = {}) {
      if (!query.planId) return { ok: true, data: { mode: 'create', draft: createInitialPlanDraft({ ...query, today: today() }) } }
      const result = await invoke(repository, 'getPlan', [query.planId], '暂时没能读取这条治疗方案，请重新打开。')
      if (!result.ok) return result
      return {
        ok: true,
        data: {
          mode: 'edit',
          planId: result.data.planId,
          expectedRevision: result.data.revision,
          draft: draftFromPlan(result.data)
        }
      }
    },

    async preview(input, previewOptions = {}) {
      const normalized = normalizedPlanInput(input)
      if (!normalized.ok) return normalized
      const result = buildSchedulePreview(normalized.data, {
        page: previewOptions.page,
        pageSize: previewOptions.pageSize || PREVIEW_PAGE_SIZE
      })
      if (!result.ok) return failure(result.error.code)
      return { ok: true, data: { ...result.data, input: normalized.data } }
    },

    async save(input, saveOptions = {}) {
      const normalized = normalizedPlanInput(input)
      if (!normalized.ok) return normalized
      if (saveOptions.planId) {
        return invoke(repository, 'updatePlan', [
          saveOptions.planId,
          normalized.data,
          saveOptions.expectedRevision,
          { today: today() }
        ], '治疗方案没有保存成功，请再试一次。')
      }
      return invoke(repository, 'createPlan', [normalized.data, { today: today() }], '治疗方案没有保存成功，请再试一次。')
    }
  }
}

function parsePositiveInteger(value) {
  const number = Number(value)
  return Number.isInteger(number) && number > 0 ? number : null
}

function parseExplicitDates(value) {
  if (typeof value !== 'string') return []
  return [...new Set(value.split(/[\s,，;；]+/).map((item) => item.trim()).filter(Boolean))].sort()
}

function presentWeekdayOptions(selected = []) {
  return WEEKDAY_OPTIONS.map((item) => ({ ...item, selected: selected.includes(item.id) }))
}

function inputFromDraft(draft) {
  const scheduleRule = draft.scheduleRule && draft.scheduleRule.kind === 'explicit-dates'
    ? { kind: 'explicit-dates', dates: parseExplicitDates(draft.explicitDatesText) }
    : clone(draft.scheduleRule)
  let scheduleEnd
  if (scheduleRule && scheduleRule.kind === 'explicit-dates') {
    scheduleEnd = undefined
  } else if (draft.scheduleEnd && draft.scheduleEnd.kind === 'start-only') {
    scheduleEnd = { kind: 'start-only' }
  } else if (draft.scheduleEndMode === 'count') {
    scheduleEnd = { kind: 'count', count: parsePositiveInteger(draft.scheduleCount) || 0 }
  } else if (draft.scheduleEndMode === 'end-date') {
    scheduleEnd = { kind: 'end-date', endDate: draft.endDate }
  } else if (draft.scheduleEndMode === 'weeks') {
    const weeks = parsePositiveInteger(draft.durationWeeks)
    scheduleEnd = { kind: 'end-date', endDate: weeks ? addLocalDays(draft.startDate, weeks * 7 - 1) : '' }
  }
  return {
    treatmentType: draft.treatmentType,
    planStateAtCreation: draft.planStateAtCreation,
    scheduleRule,
    startDate: draft.startDate,
    scheduleEnd,
    title: draft.title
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

function createTreatmentPlanEditorPageDefinition(options = {}) {
  const getRepository = typeof options.getTreatmentPlanRepository === 'function'
    ? options.getTreatmentPlanRepository
    : getTreatmentPlanRepository
  const getPets = typeof options.getPetRepository === 'function' ? options.getPetRepository : getPetRepository
  const navigateTo = typeof options.navigateTo === 'function' ? options.navigateTo : (value) => callWx('navigateTo', value)
  const navigateBack = typeof options.navigateBack === 'function'
    ? options.navigateBack
    : () => callWx('navigateBack', { delta: 1 })
  const today = () => validToday(options.today)

  return {
    data: {
      viewState: 'loading',
      step: 1,
      mode: 'create',
      planId: '',
      expectedRevision: null,
      draft: createInitialPlanDraft({ today: today() }),
      treatmentTypeOptions: TREATMENT_TYPE_OPTIONS,
      planStateOptions: PLAN_STATE_OPTIONS,
      templates: [],
      availableCustomRuleOptions: [],
      weekdayOptions: presentWeekdayOptions(),
      safetyCopy: SAFETY_COPY,
      preview: null,
      inlineError: '',
      isSaving: false,
      stepExplanation: '',
      explanationVisible: false,
      reducedMotion: false
    },

    onLoad(query = {}) {
      this._query = {
        planId: typeof query.planId === 'string' ? query.planId : '',
        treatmentType: TREATMENT_TYPES.includes(query.treatmentType) ? query.treatmentType : '',
        planStateAtCreation: PLAN_STATES_AT_CREATION.includes(query.planStateAtCreation)
          ? query.planStateAtCreation
          : undefined,
        startDate: validateLocalDate(query.startDate) ? query.startDate : today()
      }
      this.loadEditor()
    },

    onUnload() {
      this._loadToken = (this._loadToken || 0) + 1
    },

    async loadEditor() {
      const token = (this._loadToken || 0) + 1
      this._loadToken = token
      this.setData({ viewState: 'loading', inlineError: '' })
      const controller = createTreatmentPlanEditorController({ repository: getRepository(), today })
      const [result, petProfile] = await Promise.all([
        controller.load(this._query || {}),
        invoke(getPets(), 'getProfile', [], '暂时没能读取动态设置。')
      ])
      if (token !== this._loadToken) return
      if (!result.ok) {
        this.setData({ viewState: 'error', inlineError: result.error.message })
        return
      }
      const draft = result.data.draft
      this.setData({
        viewState: 'ready',
        mode: result.data.mode,
        planId: result.data.planId || '',
        expectedRevision: result.data.expectedRevision || null,
        draft,
        templates: templatesForTreatmentType(draft.treatmentType),
        weekdayOptions: presentWeekdayOptions(draft.scheduleRule?.weekdays || []),
        reducedMotion: Boolean(petProfile.ok && petProfile.data && petProfile.data.reducedMotion),
        inlineError: ''
      })
    },

    onRetry() {
      return this.loadEditor()
    },

    onTreatmentTypeSelect(event) {
      const treatmentType = event && event.currentTarget && event.currentTarget.dataset
        ? event.currentTarget.dataset.type
        : ''
      if (!TREATMENT_TYPES.includes(treatmentType)) return
      this.setData({
        'draft.treatmentType': treatmentType,
        'draft.templateId': '',
        'draft.customRule': false,
        'draft.allowedCustomKinds': [],
        'draft.scheduleRule': null,
        'draft.scheduleEnd': null,
        templates: templatesForTreatmentType(treatmentType),
        availableCustomRuleOptions: [],
        weekdayOptions: presentWeekdayOptions(),
        preview: null,
        inlineError: ''
      })
    },

    onPlanStateSelect(event) {
      const state = event && event.currentTarget && event.currentTarget.dataset
        ? event.currentTarget.dataset.state
        : ''
      if (!PLAN_STATES_AT_CREATION.includes(state)) return
      this.setData({ 'draft.planStateAtCreation': state, 'draft.completedCount': '', inlineError: '' })
    },

    onTemplateSelect(event) {
      const templateId = event && event.currentTarget && event.currentTarget.dataset
        ? event.currentTarget.dataset.templateId
        : ''
      const template = this.data.templates.find((item) => item.id === templateId)
      if (!template) return
      let scheduleRule = template.scheduleRule ? clone(template.scheduleRule) : null
      if (template.custom) {
        const kind = template.allowedKinds[0]
        scheduleRule = kind === 'interval'
          ? { kind: 'interval', everyDays: 1 }
          : kind === 'weekdays' ? { kind: 'weekdays', weekdays: [] } : { kind: 'explicit-dates', dates: [] }
      }
      this.setData({
        'draft.templateId': template.id,
        'draft.customRule': Boolean(template.custom),
        'draft.allowedCustomKinds': template.allowedKinds || [],
        'draft.scheduleRule': scheduleRule,
        'draft.scheduleEnd': template.scheduleEnd ? clone(template.scheduleEnd) : null,
        'draft.scheduleEndMode': template.scheduleEnd ? scheduleEndModeFor(template.scheduleEnd) : 'count',
        availableCustomRuleOptions: CUSTOM_RULE_OPTIONS.filter((item) => (template.allowedKinds || []).includes(item.id)),
        weekdayOptions: presentWeekdayOptions(scheduleRule?.weekdays || []),
        inlineError: '',
        preview: null
      })
    },

    onCustomRuleKindSelect(event) {
      const kind = event && event.currentTarget && event.currentTarget.dataset
        ? event.currentTarget.dataset.kind
        : ''
      if (!this.data.draft.allowedCustomKinds.includes(kind)) return
      const scheduleRule = kind === 'interval'
        ? { kind: 'interval', everyDays: 1 }
        : kind === 'weekdays' ? { kind: 'weekdays', weekdays: [] } : { kind: 'explicit-dates', dates: [] }
      this.setData({
        'draft.scheduleRule': scheduleRule,
        'draft.scheduleEnd': null,
        weekdayOptions: presentWeekdayOptions(scheduleRule.weekdays || []),
        inlineError: '',
        preview: null
      })
    },

    onIntervalInput(event) {
      this.setData({ 'draft.scheduleRule.everyDays': Number(event?.detail?.value || 0), inlineError: '', preview: null })
    },

    onWeekdayToggle(event) {
      const weekday = Number(event && event.currentTarget && event.currentTarget.dataset
        ? event.currentTarget.dataset.weekday
        : NaN)
      if (!Number.isInteger(weekday) || weekday < 0 || weekday > 6) return
      const selected = this.data.draft.scheduleRule && Array.isArray(this.data.draft.scheduleRule.weekdays)
        ? this.data.draft.scheduleRule.weekdays.slice()
        : []
      const next = selected.includes(weekday) ? selected.filter((item) => item !== weekday) : selected.concat(weekday)
      const weekdays = next.sort((left, right) => left - right)
      this.setData({
        'draft.scheduleRule.weekdays': weekdays,
        weekdayOptions: presentWeekdayOptions(weekdays),
        inlineError: '',
        preview: null
      })
    },

    onStartDateChange(event) {
      this.setData({ 'draft.startDate': event?.detail?.value || '', inlineError: '', preview: null })
    },

    onScheduleEndModeSelect(event) {
      const mode = event && event.currentTarget && event.currentTarget.dataset
        ? event.currentTarget.dataset.mode
        : ''
      if (!['count', 'end-date', 'weeks'].includes(mode)) return
      this.setData({ 'draft.scheduleEndMode': mode, inlineError: '', preview: null })
    },

    onScheduleCountInput(event) {
      this.setData({ 'draft.scheduleCount': event?.detail?.value || '', inlineError: '', preview: null })
    },

    onEndDateChange(event) {
      this.setData({ 'draft.endDate': event?.detail?.value || '', inlineError: '', preview: null })
    },

    onDurationWeeksInput(event) {
      this.setData({ 'draft.durationWeeks': event?.detail?.value || '', inlineError: '', preview: null })
    },

    onExplicitDatesInput(event) {
      this.setData({ 'draft.explicitDatesText': event?.detail?.value || '', inlineError: '', preview: null })
    },

    onTitleInput(event) {
      this.setData({ 'draft.title': event?.detail?.value || '', inlineError: '', preview: null })
    },

    onCompletedCountInput(event) {
      this.setData({ 'draft.completedCount': event?.detail?.value || '', inlineError: '' })
    },

    onShowExplanation() {
      const text = safeExplanationForStep(this.data.step)
      this.setData({ stepExplanation: text, explanationVisible: Boolean(text) })
    },

    onDismissExplanation() {
      this.setData({ explanationVisible: false })
    },

    onPrevious() {
      if (this.data.isSaving || this.data.step <= 1) return
      this.setData({ step: this.data.step - 1, inlineError: '', explanationVisible: false })
    },

    async onNext() {
      if (this.data.step === 1) {
        if (!TREATMENT_TYPES.includes(this.data.draft.treatmentType)) {
          this.setData({ inlineError: '请选择治疗类型。' })
          return
        }
        this.setData({ step: 2, inlineError: '', explanationVisible: false })
        return
      }
      if (this.data.step === 2) {
        if (!this.data.draft.scheduleRule) {
          this.setData({ inlineError: '请选择一个日期模板或自定义规则。' })
          return
        }
        if (this.data.draft.scheduleRule.kind === 'interval' && !parsePositiveInteger(this.data.draft.scheduleRule.everyDays)) {
          this.setData({ inlineError: ERROR_MESSAGES.INVALID_INTERVAL })
          return
        }
        if (this.data.draft.scheduleRule.kind === 'weekdays' && !this.data.draft.scheduleRule.weekdays.length) {
          this.setData({ inlineError: ERROR_MESSAGES.INVALID_WEEKDAYS })
          return
        }
        this.setData({ step: 3, inlineError: '', explanationVisible: false })
        return
      }
      if (this.data.step !== 3) return
      if (this.data.draft.planStateAtCreation !== 'not-started' && !parsePositiveInteger(this.data.draft.completedCount)) {
        this.setData({ inlineError: '请填写截至今天已完成的次数；保存后还会逐项核对。' })
        return
      }
      const controller = createTreatmentPlanEditorController({ repository: getRepository(), today })
      const result = await controller.preview(inputFromDraft(this.data.draft), { page: 1, pageSize: PREVIEW_PAGE_SIZE })
      if (!result.ok) {
        this.setData({ inlineError: result.error.message })
        return result
      }
      const completedCount = parsePositiveInteger(this.data.draft.completedCount) || 0
      if (completedCount > result.data.totalCount) {
        this.setData({ inlineError: '已完成次数不能超过日期预览的总次数。' })
        return failure('INVALID_COMPLETED_COUNT', '已完成次数超出方案总次数。')
      }
      this.setData({ step: 4, preview: result.data, inlineError: '', explanationVisible: false })
      return result
    },

    async onPreviewPage(event) {
      if (!this.data.preview) return
      const direction = event && event.currentTarget && event.currentTarget.dataset
        ? Number(event.currentTarget.dataset.direction)
        : 0
      const page = this.data.preview.page + direction
      if (!Number.isInteger(page) || page < 1 || page > this.data.preview.totalPages) return
      const result = await createTreatmentPlanEditorController({ repository: getRepository(), today })
        .preview(this.data.preview.input, { page, pageSize: PREVIEW_PAGE_SIZE })
      if (result.ok) this.setData({ preview: result.data, inlineError: '' })
      else this.setData({ inlineError: result.error.message })
    },

    async onSave() {
      if (this.data.isSaving || this.data.step !== 4 || !this.data.preview) return
      this.setData({ isSaving: true, inlineError: '' })
      const result = await createTreatmentPlanEditorController({ repository: getRepository(), today }).save(
        this.data.preview.input,
        this.data.mode === 'edit'
          ? { planId: this.data.planId, expectedRevision: this.data.expectedRevision }
          : {}
      )
      if (!result.ok) {
        this.setData({ isSaving: false, inlineError: result.error.message })
        return result
      }
      const plan = result.data.plan || result.data
      this.setData({ isSaving: false })
      if (this.data.draft.planStateAtCreation !== 'not-started') {
        const completedCount = parsePositiveInteger(this.data.draft.completedCount) || 0
        navigateTo({ url: `${HISTORY_ROUTE}?planId=${encodeURIComponent(plan.planId)}&completedCount=${completedCount}` })
      } else {
        navigateBack()
      }
      return result
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createTreatmentPlanEditorPageDefinition()))

module.exports = {
  CUSTOM_RULE_OPTIONS,
  HISTORY_ROUTE,
  PLAN_STATE_OPTIONS,
  PREVIEW_PAGE_SIZE,
  WEEKDAY_OPTIONS,
  createInitialPlanDraft,
  createTreatmentPlanEditorController,
  createTreatmentPlanEditorPageDefinition,
  inputFromDraft,
  parseExplicitDates
}
