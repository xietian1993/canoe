const { withFontSizePreference } = require('../../../../services/with-font-size-preference')
const { getJourneyRepository } = require('../../../../repositories/journey-repository')
const { getPetRepository } = require('../../../../repositories/pet-repository')
const { getAwarenessArticles } = require('../../content')
const {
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
const RECORD_CENTER_ROUTE = '/subpackages/wellness/pages/center/center'

function success(data) { return { ok: true, data } }
function failure(message) { return { ok: false, error: { message } } }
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
        observationCount: Array.isArray(observations.data.entries) ? observations.data.entries.length : 0,
        articles: getAwarenessArticles(),
        discussionChecklist: buildAwarenessDiscussionChecklist(savedProfile),
        pet
      })
    },
    async saveProfile(input) {
      return invoke(repository, 'saveAwarenessProfile', [input], '日常关注资料没有保存成功，请再试一次。')
    }
  }
}

function createBreastAwarenessPageDefinition(options = {}) {
  const getRepository = typeof options.getRepository === 'function' ? options.getRepository : getJourneyRepository
  const getPet = typeof options.getPetRepository === 'function' ? options.getPetRepository : getPetRepository
  const navigateTo = typeof options.navigateTo === 'function' ? options.navigateTo : (options) => wx.navigateTo(options)
  const reLaunch = typeof options.reLaunch === 'function' ? options.reLaunch : (options) => wx.reLaunch(options)
  const pageScrollTo = typeof options.pageScrollTo === 'function'
    ? options.pageScrollTo
    : (scrollOptions) => wx.pageScrollTo(scrollOptions)
  return {
    data: {
      viewState: 'loading', errorMessage: '', isReadOnly: false, articles: [], expandedArticleId: '',
      keywordBatches: [], visibleKeywords: [], keywordBatchIndex: 0, highlightedTargetId: '', navigationRun: 0,
      awarenessProfile: createDefaultAwarenessProfile(0), observationCount: 0, discussionChecklist: [],
      profileLabels: profileLabels(createDefaultAwarenessProfile(0)),
      pet: DEFAULT_PET, petMessage: '先别急着给自己下结论，我们可以把想了解的事一件件理清。',
      ageOptions: AGE_OPTIONS, familyOptions: FAMILY_OPTIONS,
      isSavingProfile: false, actionNotice: ''
    },
    onLoad(options) {
      this._awarenessOptions = options || {}
      this._awarenessHasShown = false
      return this.loadAwareness(this._awarenessOptions)
    },
    onShow() {
      if (!this._awarenessHasShown) {
        this._awarenessHasShown = true
        return undefined
      }
      if (this.data.viewState === 'ready') return this.loadAwareness(this._awarenessOptions || {})
      return undefined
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
        awarenessProfile: result.data.profile, profileLabels: profileLabels(result.data.profile), observationCount: result.data.observationCount,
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
    onOpenRecordCenter() { navigateTo({ url: RECORD_CENTER_ROUTE }) },
    onEnterCareJourney() { navigateTo({ url: ONBOARDING_ROUTE }) }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createBreastAwarenessPageDefinition()))

module.exports = { AWARENESS_ROUTE, ONBOARDING_ROUTE, createBreastAwarenessController, createBreastAwarenessPageDefinition }
