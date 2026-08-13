const { withFontSizePreference } = require('../../../../services/with-font-size-preference')
const { getJourneyRepository } = require('../../../../repositories/journey-repository')
const { getPetRepository } = require('../../../../repositories/pet-repository')
const { getAwarenessArticles } = require('../../content')
const { isAcceptedConsent } = require('../../../../domain/consent')
const { resolvePrimaryNavigation, resolvePrimaryDestination } = require('../../../../domain/primary-navigation')
const {
  buildAwarenessKeywordBatches,
  nextAwarenessKeywordBatchIndex,
  resolveAwarenessKeywordTarget
} = require('../../../../domain/awareness-topic-navigation')

const AWARENESS_ROUTE = '/pages/breast-awareness/breast-awareness'
const ARTICLE_ROUTE = '/subpackages/breast-awareness/pages/article/article'
const PROFILE_ROUTE = '/subpackages/breast-awareness/pages/profile/profile'
const RECORD_CENTER_ROUTE = '/subpackages/wellness/pages/center/center'
const ONBOARDING_ROUTE = '/pages/onboarding/onboarding?mode=choose-care'
const SCIENCE_LIBRARY_ROUTE = '/subpackages/science-library/pages/search/search'
const SCIENCE_QUERY_MAX_LENGTH = 80
const ARTICLE_ID_PATTERN = /^[a-z0-9-]+$/
const DEFAULT_PET = Object.freeze({ nickname: '小舟', reducedMotion: false })

function success(data) { return { ok: true, data } }
function failure(message) { return { ok: false, error: { message } } }

function normalizeScienceEntryQuery(value) {
  try {
    if (typeof value !== 'string') return ''
    const query = value.trim().replace(/\s+/gu, ' ')
    return query && Array.from(query).length <= SCIENCE_QUERY_MAX_LENGTH ? query : ''
  } catch {
    return ''
  }
}

async function invoke(repository, method, args, message) {
  try {
    if (!repository || typeof repository[method] !== 'function') return failure(message)
    const result = await repository[method](...(args || []))
    return result && (result.ok === true || result.ok === false) ? result : failure(message)
  } catch {
    return failure(message)
  }
}

async function petSettings(repository) {
  const result = await invoke(repository, 'getProfile', [], '')
  return result.ok && result.data
    ? { nickname: result.data.nickname || DEFAULT_PET.nickname, reducedMotion: Boolean(result.data.reducedMotion) }
    : DEFAULT_PET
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
      const navigation = resolvePrimaryNavigation(modeResult.data)
      if (!navigation.ok) return navigation
      const experienceMode = navigation.data.mode
      const isReadOnly = experienceMode === 'care-journey'
      const [observations, pet] = await Promise.all([
        invoke(repository, 'listAwarenessObservations', [], '暂时没能读取观察卡，请重新加载。'),
        petSettings(petRepository)
      ])
      if (!observations.ok) return observations
      return success({
        redirectToOnboarding: false,
        isReadOnly,
        experienceMode,
        observationCount: Array.isArray(observations.data.entries) ? observations.data.entries.length : 0,
        articles: getAwarenessArticles(),
        pet
      })
    }
  }
}

function createBreastAwarenessPageDefinition(options = {}) {
  const getRepository = typeof options.getRepository === 'function' ? options.getRepository : getJourneyRepository
  const getPet = typeof options.getPetRepository === 'function' ? options.getPetRepository : getPetRepository
  const navigateTo = typeof options.navigateTo === 'function' ? options.navigateTo : (navigation) => wx.navigateTo(navigation)
  const reLaunch = typeof options.reLaunch === 'function' ? options.reLaunch : (navigation) => wx.reLaunch(navigation)
  return {
    data: {
      viewState: 'loading', errorMessage: '', isReadOnly: false, articles: [],
      experienceMode: null, activePrimaryId: '',
      keywordBatches: [], visibleKeywords: [], keywordBatchIndex: 0,
      observationCount: 0, pet: DEFAULT_PET,
      scienceQuery: '',
      petMessage: '先别急着给自己下结论，我们可以把想了解的事一件件理清。'
    },
    onLoad(pageOptions) {
      this._awarenessOptions = pageOptions || {}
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
    async loadAwareness(pageOptions) {
      this.setData({ viewState: 'loading', errorMessage: '' })
      const result = await createBreastAwarenessController({ repository: getRepository(), petRepository: getPet() }).load(pageOptions || {})
      if (!result.ok) {
        this.setData({ viewState: 'error', errorMessage: result.error.message })
        return
      }
      if (result.data.redirectToOnboarding) {
        reLaunch({ url: '/pages/onboarding/onboarding' })
        return
      }
      const keywordBatches = buildAwarenessKeywordBatches(result.data.articles, 7)
      this.setData({
        viewState: 'ready', isReadOnly: result.data.isReadOnly,
        experienceMode: result.data.experienceMode,
        activePrimaryId: result.data.experienceMode === 'awareness' ? 'journey' : '',
        articles: result.data.articles,
        keywordBatches, visibleKeywords: keywordBatches[0] || [], keywordBatchIndex: 0,
        observationCount: result.data.observationCount, pet: result.data.pet
      })
    },
    onRetry() { return this.loadAwareness(this._awarenessOptions || {}) },
    onNextKeywordBatch() {
      const keywordBatches = Array.isArray(this.data.keywordBatches) ? this.data.keywordBatches : []
      const keywordBatchIndex = nextAwarenessKeywordBatchIndex(this.data.keywordBatchIndex, keywordBatches.length)
      this.setData({ keywordBatchIndex, visibleKeywords: keywordBatches[keywordBatchIndex] || [] })
    },
    onOpenArticle(event) {
      const articleId = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.articleId
      if (typeof articleId !== 'string' || !ARTICLE_ID_PATTERN.test(articleId)) return
      if (!Array.isArray(this.data.articles) || !this.data.articles.some((article) => article && article.id === articleId)) return
      navigateTo({ url: `${ARTICLE_ROUTE}?id=${encodeURIComponent(articleId)}` })
    },
    onSelectKeyword(event) {
      const keywordId = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.keywordId
      const target = resolveAwarenessKeywordTarget(this.data.articles, keywordId)
      if (target) navigateTo({ url: target.route })
    },
    onOpenProfile() {
      navigateTo({ url: `${PROFILE_ROUTE}${this.data && this.data.isReadOnly ? '?preview=1' : ''}` })
    },
    onOpenRecordCenter() { navigateTo({ url: RECORD_CENTER_ROUTE }) },
    onEnterCareJourney() { navigateTo({ url: ONBOARDING_ROUTE }) },
    onScienceSearchInput(event) {
      let value = ''
      try { value = event && event.detail && event.detail.value } catch {}
      this.setData({ scienceQuery: typeof value === 'string' ? value : '' })
    },
    onOpenScienceLibrary() {
      let value = ''
      try { value = this && this.data && this.data.scienceQuery } catch {}
      const query = normalizeScienceEntryQuery(value)
      let delivered = false
      try {
        navigateTo({
          url: SCIENCE_LIBRARY_ROUTE,
          success(result) {
            if (delivered) return
            delivered = true
            try {
              const channel = result && result.eventChannel
              if (query && channel && typeof channel.emit === 'function') {
                channel.emit('scienceQuery', { query })
              }
            } catch {}
          }
        })
      } catch {}
    },
    onNavSelect(event) {
      const destination = resolvePrimaryDestination(this.data.experienceMode, event?.detail?.id)
      if (!destination.ok || destination.data.route === AWARENESS_ROUTE) return
      const methods = { navigateTo, reLaunch }
      const navigate = methods[destination.data.method]
      if (typeof navigate === 'function') navigate({ url: destination.data.route })
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createBreastAwarenessPageDefinition()))

module.exports = {
  AWARENESS_ROUTE,
  ONBOARDING_ROUTE,
  SCIENCE_LIBRARY_ROUTE,
  createBreastAwarenessController,
  createBreastAwarenessPageDefinition
}
