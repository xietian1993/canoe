const { withFontSizePreference } = require('../../../../services/with-font-size-preference')
const { getJourneyRepository } = require('../../../../repositories/journey-repository')
const { getPetRepository } = require('../../../../repositories/pet-repository')
const { getAwarenessArticles } = require('../../content')
const {
  AWARENESS_AGE_BANDS,
  AWARENESS_CONCERN_TYPES,
  AWARENESS_NEXT_STEPS,
  buildAwarenessDiscussionChecklist,
  createDefaultAwarenessProfile
} = require('../../../../domain/breast-awareness')
const { isAcceptedConsent } = require('../../../../domain/consent')
const {
  buildAwarenessKeywordBatches,
  nextAwarenessKeywordBatchIndex,
  resolveAwarenessKeywordTarget
} = require('../../../../domain/awareness-topic-navigation')

const AWARENESS_ROUTE = '/pages/breast-awareness/breast-awareness'
const ONBOARDING_ROUTE = '/pages/onboarding/onboarding?mode=choose-care'
const DEFAULT_PET = Object.freeze({ nickname: '小舟', reducedMotion: false })
const AGE_OPTIONS = Object.freeze([
  { value: 'under-30', label: '30 岁以下' }, { value: '30-39', label: '30–39 岁' },
  { value: '40-49', label: '40–49 岁' }, { value: '50-59', label: '50–59 岁' },
  { value: '60-plus', label: '60 岁及以上' }, { value: 'prefer-not-to-say', label: '暂不说明' }
])
const FAMILY_OPTIONS = Object.freeze({
  breastCancer: [{ value: 'none', label: '没有或不清楚' }, { value: 'first-degree', label: '一级亲属有' }, { value: 'other-relative', label: '其他亲属有' }, { value: 'unknown', label: '暂不清楚' }],
  ovarianCancer: [{ value: 'none', label: '没有或不清楚' }, { value: 'yes', label: '有' }, { value: 'unknown', label: '暂不清楚' }],
  knownPathogenicVariant: [{ value: 'no', label: '没有或不清楚' }, { value: 'yes', label: '有已知变异' }, { value: 'unknown', label: '暂不清楚' }]
})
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

function success(data) { return { ok: true, data } }
function failure(message) { return { ok: false, error: { message } } }
function localDate() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}
function optionLabel(options, value) { return (options.find((item) => item.value === value) || {}).label || '暂不说明' }
function safeProfile(profile) { return profile && typeof profile === 'object' ? profile : createDefaultAwarenessProfile(0) }
function profileLabels(profile) {
  return {
    ageBand: optionLabel(AGE_OPTIONS, profile.ageBand),
    breastCancer: optionLabel(FAMILY_OPTIONS.breastCancer, profile.familyHistory.breastCancer),
    ovarianCancer: optionLabel(FAMILY_OPTIONS.ovarianCancer, profile.familyHistory.ovarianCancer),
    knownPathogenicVariant: optionLabel(FAMILY_OPTIONS.knownPathogenicVariant, profile.familyHistory.knownPathogenicVariant)
  }
}
async function invoke(repository, method, args, message) {
  try {
    if (!repository || typeof repository[method] !== 'function') return failure(message)
    const result = await repository[method](...(args || []))
    return result && (result.ok === true || result.ok === false) ? result : failure(message)
  } catch (error) { return failure(message) }
}
async function petSettings(repository) {
  const result = await invoke(repository, 'getProfile', [], '')
  return result.ok && result.data ? { nickname: result.data.nickname || DEFAULT_PET.nickname, reducedMotion: Boolean(result.data.reducedMotion) } : DEFAULT_PET
}

function createBreastAwarenessController(options = {}) {
  const repository = options.repository
  const petRepository = options.petRepository
  return {
    async load(pageOptions = {}) {
      const profileResult = await invoke(repository, 'getProfile', [], '暂时没能读取本机资料，请重新加载。')
      if (!profileResult.ok) return profileResult
      if (!isAcceptedConsent(profileResult.data && profileResult.data.consent)) return success({ redirectToOnboarding: true })
      const modeResult = await invoke(repository, 'getExperienceMode', [], '暂时没能读取使用方向，请重新加载。')
      if (!modeResult.ok) return modeResult
      const isReadOnly = modeResult.data === 'care-journey' && pageOptions.preview === '1'
      const [awarenessProfile, observations, pet] = await Promise.all([
        invoke(repository, 'getAwarenessProfile', [], '暂时没能读取日常关注资料，请重新加载。'),
        invoke(repository, 'listAwarenessObservations', [], '暂时没能读取观察卡，请重新加载。'),
        petSettings(petRepository)
      ])
      if (!awarenessProfile.ok) return awarenessProfile
      if (!observations.ok) return observations
      const savedProfile = safeProfile(awarenessProfile.data)
      return success({
        redirectToOnboarding: false,
        isReadOnly,
        mode: modeResult.data,
        profile: savedProfile,
        observations: Array.isArray(observations.data.entries) ? observations.data.entries.slice().sort((a, b) => b.observedAt.localeCompare(a.observedAt)) : [],
        articles: getAwarenessArticles(),
        discussionChecklist: buildAwarenessDiscussionChecklist(savedProfile),
        pet
      })
    },
    async saveProfile(input) {
      return invoke(repository, 'saveAwarenessProfile', [input], '日常关注资料没有保存成功，请再试一次。')
    },
    async createObservation(input) {
      const result = await invoke(repository, 'createAwarenessObservation', [input], '观察卡没有保存成功，请再试一次。')
      return result.ok ? success({ observation: result.data, petMessage: '已帮你记下。之后如果去咨询，可以把这张观察卡带着一起看看。' }) : result
    },
    async updateObservation(id, input) {
      const result = await invoke(repository, 'updateAwarenessObservation', [id, input], '观察卡没有保存成功，请再试一次。')
      return result.ok ? success({ observation: result.data, petMessage: '这张观察卡已经更新好了。之后需要时，可以带着它和医生讨论。' }) : result
    },
    async deleteObservation(id) {
      return invoke(repository, 'deleteAwarenessObservation', [id], '观察卡没有删除成功，请再试一次。')
    }
  }
}

function displayObservation(observation) {
  return Object.assign({}, observation, {
    concernLabel: optionLabel(CONCERN_OPTIONS, observation.concernType),
    nextStepLabel: optionLabel(NEXT_STEP_OPTIONS, observation.nextStep)
  })
}

function createBreastAwarenessPageDefinition(options = {}) {
  const getRepository = typeof options.getRepository === 'function' ? options.getRepository : getJourneyRepository
  const getPet = typeof options.getPetRepository === 'function' ? options.getPetRepository : getPetRepository
  const getLocalDate = typeof options.getLocalDate === 'function' ? options.getLocalDate : localDate
  const navigateTo = typeof options.navigateTo === 'function' ? options.navigateTo : (options) => wx.navigateTo(options)
  const reLaunch = typeof options.reLaunch === 'function' ? options.reLaunch : (options) => wx.reLaunch(options)
  const pageScrollTo = typeof options.pageScrollTo === 'function'
    ? options.pageScrollTo
    : (scrollOptions) => wx.pageScrollTo(scrollOptions)
  return {
    data: {
      viewState: 'loading', errorMessage: '', isReadOnly: false, articles: [], expandedArticleId: '',
      keywordBatches: [], visibleKeywords: [], keywordBatchIndex: 0, highlightedTargetId: '', navigationRun: 0,
      awarenessProfile: createDefaultAwarenessProfile(0), observations: [], discussionChecklist: [],
      profileLabels: profileLabels(createDefaultAwarenessProfile(0)),
      pet: DEFAULT_PET, petMessage: '先别急着给自己下结论，我们可以把想了解的事一件件理清。',
      ageOptions: AGE_OPTIONS, familyOptions: FAMILY_OPTIONS, concernOptions: CONCERN_OPTIONS, nextStepOptions: NEXT_STEP_OPTIONS,
      observationDraft: { observedAt: getLocalDate(), concernType: 'general-worry', note: '', nextStep: 'not-decided' },
      draftLabels: { concernType: optionLabel(CONCERN_OPTIONS, 'general-worry'), nextStep: optionLabel(NEXT_STEP_OPTIONS, 'not-decided') },
      isSavingProfile: false, isSavingObservation: false, editingObservationId: '', actionNotice: ''
    },
    onLoad(options) {
      this.setData({ observationDraft: Object.assign({}, this.data.observationDraft, { observedAt: getLocalDate() }) })
      this.loadAwareness(options || {})
    },
    async loadAwareness(options) {
      this.setData({ viewState: 'loading', errorMessage: '', actionNotice: '' })
      const result = await createBreastAwarenessController({ repository: getRepository(), petRepository: getPet() }).load(options || {})
      if (!result.ok) { this.setData({ viewState: 'error', errorMessage: result.error.message }); return }
      if (result.data.redirectToOnboarding) { reLaunch({ url: '/pages/onboarding/onboarding' }); return }
      const keywordBatches = buildAwarenessKeywordBatches(result.data.articles, 7)
      this.setData({
        viewState: 'ready', isReadOnly: result.data.isReadOnly, articles: result.data.articles,
        keywordBatches, visibleKeywords: keywordBatches[0] || [], keywordBatchIndex: 0, highlightedTargetId: '', navigationRun: 0,
        awarenessProfile: result.data.profile, profileLabels: profileLabels(result.data.profile), observations: result.data.observations.map(displayObservation),
        discussionChecklist: result.data.discussionChecklist, pet: result.data.pet
      })
    },
    onRetry() { this.loadAwareness(this.options || {}) },
    onToggleArticle(event) {
      const articleId = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.articleId
      this.setData({ expandedArticleId: this.data.expandedArticleId === articleId ? '' : articleId })
    },
    onNextKeywordBatch() {
      const keywordBatches = Array.isArray(this.data.keywordBatches) ? this.data.keywordBatches : []
      const keywordBatchIndex = nextAwarenessKeywordBatchIndex(this.data.keywordBatchIndex, keywordBatches.length)
      this.setData({ keywordBatchIndex, visibleKeywords: keywordBatches[keywordBatchIndex] || [] })
    },
    onSelectKeyword(event) {
      const keywordId = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.keywordId
      const target = resolveAwarenessKeywordTarget(this.data.articles, keywordId)
      if (!target) return
      const navigationRun = Number.isInteger(this.data.navigationRun) ? this.data.navigationRun + 1 : 1
      this.setData({
        expandedArticleId: target.articleId,
        highlightedTargetId: target.selector.slice(1),
        navigationRun
      }, () => {
        try {
          pageScrollTo({ selector: target.selector, duration: 320 })
        } catch (error) {}
      })
    },
    onAgeChange(event) {
      const option = AGE_OPTIONS[Number(event && event.detail && event.detail.value)]
      if (!option) return
      const awarenessProfile = Object.assign({}, this.data.awarenessProfile, { ageBand: option.value })
      this.setData({ awarenessProfile, profileLabels: profileLabels(awarenessProfile) })
    },
    onFamilyChange(event) {
      const field = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.field
      const optionsForField = FAMILY_OPTIONS[field]
      const option = optionsForField && optionsForField[Number(event && event.detail && event.detail.value)]
      if (!option) return
      const awarenessProfile = Object.assign({}, this.data.awarenessProfile, {
        familyHistory: Object.assign({}, this.data.awarenessProfile.familyHistory, { [field]: option.value })
      })
      this.setData({ awarenessProfile, profileLabels: profileLabels(awarenessProfile) })
    },
    async onSaveProfile() {
      if (this.data.isReadOnly || this.data.isSavingProfile) return
      this.setData({ isSavingProfile: true, actionNotice: '' })
      const profile = this.data.awarenessProfile
      const result = await createBreastAwarenessController({ repository: getRepository() }).saveProfile({ ageBand: profile.ageBand, familyHistory: profile.familyHistory })
      if (!result.ok) { this.setData({ isSavingProfile: false, actionNotice: result.error.message }); return }
      this.setData({ isSavingProfile: false, awarenessProfile: result.data, profileLabels: profileLabels(result.data), discussionChecklist: buildAwarenessDiscussionChecklist(result.data), actionNotice: '已保存到当前设备。' })
    },
    onDraftField(event) {
      const field = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.field
      const value = event && event.detail && event.detail.value
      if (field !== 'note' || typeof value !== 'string') return
      this.setData({ observationDraft: Object.assign({}, this.data.observationDraft, { [field]: value }) })
    },
    onObservationDateChange(event) {
      const value = event && event.detail && event.detail.value
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return
      this.setData({
        observationDraft: Object.assign({}, this.data.observationDraft, { observedAt: value })
      })
    },
    onConcernChange(event) {
      const option = CONCERN_OPTIONS[Number(event && event.detail && event.detail.value)]
      if (option) this.setData({ observationDraft: Object.assign({}, this.data.observationDraft, { concernType: option.value }), draftLabels: Object.assign({}, this.data.draftLabels, { concernType: option.label }) })
    },
    onNextStepChange(event) {
      const option = NEXT_STEP_OPTIONS[Number(event && event.detail && event.detail.value)]
      if (option) this.setData({ observationDraft: Object.assign({}, this.data.observationDraft, { nextStep: option.value }), draftLabels: Object.assign({}, this.data.draftLabels, { nextStep: option.label }) })
    },
    async onSaveObservation() {
      if (this.data.isReadOnly || this.data.isSavingObservation) return
      this.setData({ isSavingObservation: true, actionNotice: '' })
      const controller = createBreastAwarenessController({ repository: getRepository() })
      const editingId = this.data.editingObservationId
      const result = editingId
        ? await controller.updateObservation(editingId, this.data.observationDraft)
        : await controller.createObservation(this.data.observationDraft)
      if (!result.ok) { this.setData({ isSavingObservation: false, actionNotice: result.error.message }); return }
      this.setData({
        isSavingObservation: false,
        observations: editingId
          ? this.data.observations.map((item) => item.id === editingId ? displayObservation(result.data.observation) : item)
          : [displayObservation(result.data.observation)].concat(this.data.observations),
        observationDraft: { observedAt: getLocalDate(), concernType: 'general-worry', note: '', nextStep: 'not-decided' },
        draftLabels: { concernType: optionLabel(CONCERN_OPTIONS, 'general-worry'), nextStep: optionLabel(NEXT_STEP_OPTIONS, 'not-decided') },
        editingObservationId: '',
        petMessage: result.data.petMessage,
        actionNotice: ''
      })
    },
    onEditObservation(event) {
      if (this.data.isReadOnly) return
      const id = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.id
      const observation = this.data.observations.find((item) => item.id === id)
      if (!observation) return
      this.setData({
        editingObservationId: observation.id,
        observationDraft: { observedAt: observation.observedAt, concernType: observation.concernType, note: observation.note, nextStep: observation.nextStep },
        draftLabels: { concernType: optionLabel(CONCERN_OPTIONS, observation.concernType), nextStep: optionLabel(NEXT_STEP_OPTIONS, observation.nextStep) },
        actionNotice: '正在编辑这张观察卡。'
      })
    },
    async onDeleteObservation(event) {
      if (this.data.isReadOnly) return
      const id = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.id
      const result = await createBreastAwarenessController({ repository: getRepository() }).deleteObservation(id)
      if (!result.ok) { this.setData({ actionNotice: result.error.message }); return }
      this.setData({ observations: this.data.observations.filter((item) => item.id !== id), actionNotice: '观察卡已从当前设备删除。' })
    },
    onEnterCareJourney() { navigateTo({ url: ONBOARDING_ROUTE }) }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createBreastAwarenessPageDefinition()))

module.exports = { AWARENESS_ROUTE, ONBOARDING_ROUTE, createBreastAwarenessController, createBreastAwarenessPageDefinition }
