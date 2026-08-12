const { withFontSizePreference } = require('../../../../services/with-font-size-preference')
const { getJourneyRepository } = require('../../../../repositories/journey-repository')
const { getWellnessRepository } = require('../../repositories/wellness-repository')
const { buildAwarenessRecordProjection } = require('../../../../domain/awareness-experience-summary')
const { resolvePrimaryNavigation, resolvePrimaryDestination } = require('../../../../domain/primary-navigation')
const { createWellnessConsentGuard } = require('../../services/wellness-consent-guard')

const TREATMENT_CALENDAR_ROUTE = '/pages/treatment-calendar/treatment-calendar'
const RECORD_ROUTES = Object.freeze({
  sleep: '/subpackages/wellness/pages/record/record?type=sleep',
  weight: '/subpackages/wellness/pages/record/record?type=weight'
})
const FILTERS = new Set(['all', 'observation', 'sleep', 'weight'])
const CONCERN_OPTIONS = Object.freeze([
  { value: 'new-lump', label: '新发现的肿块或增厚感' }, { value: 'pain', label: '疼痛或不适' },
  { value: 'skin-change', label: '皮肤变化' }, { value: 'nipple-change', label: '乳头变化' },
  { value: 'discharge', label: '分泌物' }, { value: 'imaging-follow-up', label: '影像报告或复查疑问' },
  { value: 'general-worry', label: '日常担心或想了解' }, { value: 'other', label: '其他' }
])
const NEXT_STEP_OPTIONS = Object.freeze([
  { value: 'not-decided', label: '暂时还没决定' }, { value: 'prepare-appointment', label: '准备咨询' },
  { value: 'appointment-made', label: '已约咨询' }, { value: 'discussed', label: '已经讨论过' }
])
const SOURCE_ERROR_COPY = Object.freeze({
  observation: Object.freeze({ label: '观察卡', message: '观察卡暂时没有读取成功。' }),
  sleep: Object.freeze({ label: '睡眠记录', message: '睡眠记录暂时没有读取成功。' }),
  weight: Object.freeze({ label: '体重记录', message: '体重记录暂时没有读取成功。' })
})

function success(data) { return { ok: true, data } }
function failure(code, message) { return { ok: false, error: { code, message } } }

function safeInvoke(repository, method, args, code, message) {
  try {
    if (!repository || typeof repository[method] !== 'function') throw new Error('Repository unavailable')
    return Promise.resolve(repository[method](...(args || []))).then((result) => (
      result && typeof result.ok === 'boolean' ? result : failure(code, message)
    )).catch(() => failure(code, message))
  } catch {
    return Promise.resolve(failure(code, message))
  }
}

function pad(value) { return String(value).padStart(2, '0') }
function localDate(now) {
  const date = new Date(now())
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
function emptyDraft(today) {
  return { observedAt: today, concernType: 'general-worry', note: '', nextStep: 'not-decided' }
}
function optionLabel(options, value) {
  return options.find((item) => item.value === value)?.label || '暂不说明'
}
function draftLabels(draft) {
  return {
    concernType: optionLabel(CONCERN_OPTIONS, draft.concernType),
    nextStep: optionLabel(NEXT_STEP_OPTIONS, draft.nextStep)
  }
}
function awarenessEntries(result) {
  return result?.ok === true && Array.isArray(result.data?.entries) ? result.data.entries : []
}
function projectionInput(observationsResult, sleepResult, weightResult) {
  return {
    observationsResult: observationsResult.ok ? success(awarenessEntries(observationsResult)) : observationsResult,
    sleepResult,
    weightResult
  }
}
function applyFilter(items, filter) {
  return filter === 'all' ? items.slice() : items.filter((item) => item.type === filter)
}
function buildSourceErrors(sources) {
  return Object.entries(SOURCE_ERROR_COPY).flatMap(([type, copy]) => (
    sources?.[type]?.ok === false ? [{ type, ...copy }] : []
  ))
}
function applySourceErrorFilter(errors, filter) {
  return filter === 'all' ? errors.slice() : errors.filter((item) => item.type === filter)
}
function filteredRecordState(items, errors, filter) {
  const visibleItems = applyFilter(items, filter)
  const visibleSourceErrors = applySourceErrorFilter(errors, filter)
  return {
    visibleItems,
    visibleSourceErrors,
    showEmptyState: visibleItems.length === 0 && visibleSourceErrors.length === 0
  }
}
function callWx(wxApi, method, options) {
  try {
    if (wxApi && typeof wxApi[method] === 'function') {
      wxApi[method](options)
      return true
    }
  } catch {}
  return false
}

function createAwarenessRecordCenterDefinition(options = {}) {
  const journeyRepository = options.journeyRepository || getJourneyRepository()
  const wellnessRepository = options.wellnessRepository || getWellnessRepository()
  const now = typeof options.now === 'function' ? options.now : Date.now
  const wxApi = options.wxApi || (typeof wx === 'undefined' ? null : wx)
  const requireConsent = createWellnessConsentGuard({
    getJourneyRepository: () => journeyRepository,
    reLaunch: (navigation) => callWx(wxApi, 'reLaunch', navigation)
  })
  const today = localDate(now)

  async function readProjection(page) {
    const [observationsResult, sleepResult, weightResult] = await Promise.all([
      safeInvoke(journeyRepository, 'listAwarenessObservations', [], 'OBSERVATION_READ_FAILED', '暂时没能读取观察卡。'),
      safeInvoke(wellnessRepository, 'listSleepSessions', [], 'SLEEP_READ_FAILED', '暂时没能读取睡眠记录。'),
      safeInvoke(wellnessRepository, 'listWeightRecords', [], 'WEIGHT_READ_FAILED', '暂时没能读取体重记录。')
    ])
    const projection = buildAwarenessRecordProjection(projectionInput(observationsResult, sleepResult, weightResult))
    const sourceErrors = buildSourceErrors(projection.sources)
    page._observations = awarenessEntries(observationsResult).map((entry) => ({ ...entry }))
    page.setData({
      items: projection.items,
      counts: projection.counts,
      sources: projection.sources,
      sourceErrors,
      ...filteredRecordState(projection.items, sourceErrors, page.data.activeFilter)
    })
    return projection
  }

  const definition = {
    data: {
      viewState: 'loading', activeFilter: 'all', items: [], visibleItems: [],
      counts: { all: 0, observation: 0, sleep: 0, weight: 0 },
      sources: { observation: { ok: true }, sleep: { ok: true }, weight: { ok: true } },
      sourceErrors: [], visibleSourceErrors: [], showEmptyState: true,
      today, observationDraft: emptyDraft(today), draftLabels: draftLabels(emptyDraft(today)),
      concernOptions: CONCERN_OPTIONS, nextStepOptions: NEXT_STEP_OPTIONS,
      editingObservationId: '', isSavingObservation: false, actionNotice: '', inlineError: '',
      experienceMode: null
    },
    onLoad() { return definition.loadRecords.call(this) },
    async loadRecords() {
      this.setData({ viewState: 'loading', inlineError: '' })
      const consent = await requireConsent()
      if (!consent.ok) {
        this.setData({ viewState: 'redirecting' })
        return consent
      }
      const mode = await safeInvoke(journeyRepository, 'getExperienceMode', [], 'MODE_READ_FAILED', '暂时没能读取使用方向。')
      if (!mode.ok) {
        this.setData({ viewState: 'error', inlineError: mode.error.message })
        return mode
      }
      const navigation = resolvePrimaryNavigation(mode.data)
      if (!navigation.ok) {
        this.setData({ viewState: 'error', inlineError: navigation.error.message })
        return navigation
      }
      if (navigation.data.mode === 'care-journey') {
        const mismatch = failure('MODE_MISMATCH', '乳腺健康记录请使用治疗日历。')
        this.setData({ viewState: 'redirecting' })
        callWx(wxApi, 'reLaunch', { url: TREATMENT_CALENDAR_ROUTE })
        return mismatch
      }
      const projection = await readProjection(this)
      this.setData({ viewState: 'ready', experienceMode: navigation.data.mode })
      return success(projection)
    },
    onRetry() { return definition.loadRecords.call(this) },
    onFilterSelect(event) {
      const filter = event?.currentTarget?.dataset?.filter
      if (FILTERS.has(filter)) this.setData({
        activeFilter: filter,
        ...filteredRecordState(this.data.items, this.data.sourceErrors, filter)
      })
    },
    onObservationDateChange(event) {
      const value = event?.detail?.value
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value > this.data.today) return
      this.setData({ observationDraft: { ...this.data.observationDraft, observedAt: value }, inlineError: '' })
    },
    onConcernChange(event) {
      const option = CONCERN_OPTIONS[Number(event?.detail?.value)]
      if (!option) return
      const observationDraft = { ...this.data.observationDraft, concernType: option.value }
      this.setData({ observationDraft, draftLabels: draftLabels(observationDraft), inlineError: '' })
    },
    onNextStepChange(event) {
      const option = NEXT_STEP_OPTIONS[Number(event?.detail?.value)]
      if (!option) return
      const observationDraft = { ...this.data.observationDraft, nextStep: option.value }
      this.setData({ observationDraft, draftLabels: draftLabels(observationDraft), inlineError: '' })
    },
    onNoteInput(event) {
      const value = event?.detail?.value
      if (typeof value === 'string') this.setData({ observationDraft: { ...this.data.observationDraft, note: value }, inlineError: '' })
    },
    async onSaveObservation() {
      if (this.data.isSavingObservation) return failure('SAVE_IN_PROGRESS', '正在保存观察卡。')
      const consent = await requireConsent()
      if (!consent.ok) return consent
      this.setData({ isSavingObservation: true, inlineError: '', actionNotice: '' })
      const editingId = this.data.editingObservationId
      const input = { ...this.data.observationDraft }
      const result = editingId
        ? await safeInvoke(journeyRepository, 'updateAwarenessObservation', [editingId, input], 'OBSERVATION_WRITE_FAILED', '观察卡没有保存成功，请再试一次。')
        : await safeInvoke(journeyRepository, 'createAwarenessObservation', [input], 'OBSERVATION_WRITE_FAILED', '观察卡没有保存成功，请再试一次。')
      if (!result.ok) {
        this.setData({ isSavingObservation: false, inlineError: result.error.message })
        return result
      }
      await readProjection(this)
      const nextDraft = emptyDraft(localDate(now))
      this.setData({
        isSavingObservation: false, editingObservationId: '', today: nextDraft.observedAt,
        observationDraft: nextDraft, draftLabels: draftLabels(nextDraft),
        actionNotice: '已经帮你记下，可以带给医生看看'
      })
      return result
    },
    onEditObservation(event) {
      const id = event?.currentTarget?.dataset?.id
      const observation = (this._observations || []).find((entry) => entry.id === id)
      if (!observation) return
      const observationDraft = {
        observedAt: observation.observedAt, concernType: observation.concernType,
        note: observation.note, nextStep: observation.nextStep
      }
      this.setData({
        editingObservationId: id, observationDraft, draftLabels: draftLabels(observationDraft),
        actionNotice: '正在编辑这张观察卡。', inlineError: ''
      })
    },
    async onDeleteObservation(event) {
      const id = event?.currentTarget?.dataset?.id
      if (typeof id !== 'string' || !id) return failure('INVALID_OBSERVATION_ID', '请重新选择观察卡。')
      const consent = await requireConsent()
      if (!consent.ok) return consent
      const result = await safeInvoke(journeyRepository, 'deleteAwarenessObservation', [id], 'OBSERVATION_DELETE_FAILED', '观察卡没有删除成功，请再试一次。')
      if (!result.ok) {
        this.setData({ inlineError: result.error.message })
        return result
      }
      await readProjection(this)
      const resetEditing = this.data.editingObservationId === id
      const nextDraft = resetEditing ? emptyDraft(localDate(now)) : this.data.observationDraft
      this.setData({
        editingObservationId: resetEditing ? '' : this.data.editingObservationId,
        observationDraft: nextDraft, draftLabels: draftLabels(nextDraft),
        actionNotice: '已经帮你记下，可以带给医生看看', inlineError: ''
      })
      return result
    },
    onAddRecord(event) {
      const type = event?.currentTarget?.dataset?.type
      if (RECORD_ROUTES[type]) callWx(wxApi, 'navigateTo', { url: RECORD_ROUTES[type] })
    },
    onOpenRecord(event) {
      const type = event?.currentTarget?.dataset?.type
      if (RECORD_ROUTES[type]) return callWx(wxApi, 'navigateTo', { url: RECORD_ROUTES[type] })
      if (type === 'observation') definition.onEditObservation.call(this, event)
      return undefined
    },
    onOpenTrends() { callWx(wxApi, 'navigateTo', { url: '/subpackages/wellness/pages/trends/trends' }) },
    onOpenReminders() { callWx(wxApi, 'navigateTo', { url: '/subpackages/wellness/pages/reminders/reminders' }) },
    onNavSelect(event) {
      const destination = resolvePrimaryDestination(this.data.experienceMode, event?.detail?.id)
      if (destination.ok && destination.data.id !== 'record') {
        callWx(wxApi, destination.data.method, { url: destination.data.route })
      }
    }
  }
  return definition
}

if (typeof Page === 'function') Page(withFontSizePreference(createAwarenessRecordCenterDefinition()))

module.exports = { CONCERN_OPTIONS, NEXT_STEP_OPTIONS, createAwarenessRecordCenterDefinition }
