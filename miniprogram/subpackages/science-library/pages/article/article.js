const { withFontSizePreference } = require('../../../../services/with-font-size-preference')
const {
  readPublicReducedMotion,
  readPublicReducedMotionReadiness
} = require('../../../../services/public-ui-preferences')
const { getScienceLibraryArticle } = require('../../content/index')
const { getScienceLibrarySource } = require('../../content/sources')

const ARTICLE_ROUTE = '/subpackages/science-library/pages/article/article'
const SHARE_IMAGE = '/assets/botanicals/corner-sage.png'
const SAFE_ARTICLE_ID = /^[a-z][a-z0-9-]{2,63}$/
const SAFE_SECTION_ID = /^[a-z][a-z0-9-]{2,63}$/
const LIBRARY_STAGE = Object.freeze({ id: 'science-library', label: '科学资料库' })
const FULL_DISCLAIMER = '本页提供一般健康科普信息，不能替代执业医师或医疗团队结合个人检查、病理和治疗情况作出的判断。'
const ILLUSTRATION_DISCLAIMER = '科普示意图，不用于判断个体病情或替代真实医学影像。'

function decodeArticleId(value) {
  if (typeof value !== 'string' || !value) return null
  try {
    const decoded = decodeURIComponent(value)
    return SAFE_ARTICLE_ID.test(decoded) ? decoded : null
  } catch (error) {
    return null
  }
}

function resolveScienceLibraryArticle(options = {}, dependencies = {}) {
  const getArticle = typeof dependencies.getArticle === 'function'
    ? dependencies.getArticle
    : getScienceLibraryArticle
  const getSource = typeof dependencies.getSource === 'function'
    ? dependencies.getSource
    : getScienceLibrarySource
  const articleId = decodeArticleId(options && options.articleId)
  if (!articleId) return {
    viewState: 'not-found', article: null, stage: null, illustration: null,
    disclaimer: FULL_DISCLAIMER, extendedReading: [], targetSectionId: '', reducedMotion: false
  }
  try {
    const article = getArticle(articleId)
    if (!article || article.articleId !== articleId || !Array.isArray(article.sections)) throw new TypeError('unknown article')
    const sources = Array.isArray(article.sourceRefs)
      ? article.sourceRefs.map((sourceId) => getSource(sourceId)).filter(Boolean)
      : []
    if (!sources.length || sources.some((source) => typeof source.url !== 'string' || !/^https:\/\//.test(source.url))) {
      throw new TypeError('missing public source')
    }
    const sectionId = typeof options.sectionId === 'string' && SAFE_SECTION_ID.test(options.sectionId) && article.sections.some((section) => section && section.sectionId === options.sectionId)
      ? options.sectionId
      : ''
    const illustration = article.illustration
      ? { ...article.illustration, disclaimer: ILLUSTRATION_DISCLAIMER }
      : null
    return {
      viewState: 'ready',
      article: { ...article, sources },
      stage: { ...LIBRARY_STAGE },
      illustration,
      disclaimer: FULL_DISCLAIMER,
      extendedReading: [],
      targetSectionId: sectionId,
      reducedMotion: false
    }
  } catch (error) {
    return {
      viewState: 'not-found', article: null, stage: null, illustration: null,
      disclaimer: FULL_DISCLAIMER, extendedReading: [], targetSectionId: '', reducedMotion: false
    }
  }
}

function createScienceLibraryArticlePageDefinition(dependencies = {}) {
  const wxApi = dependencies.wxApi || (typeof wx === 'undefined' ? null : wx)
  const getAppInstance = typeof dependencies.getApp === 'function'
    ? dependencies.getApp
    : () => (typeof getApp === 'function' ? getApp() : null)
  const navigateBack = typeof dependencies.navigateBack === 'function'
    ? dependencies.navigateBack
    : () => {
        if (!wxApi || typeof wxApi.navigateBack !== 'function') return false
        wxApi.navigateBack()
        return true
      }
  return {
    data: {
      viewState: 'loading',
      article: null,
      stage: null,
      illustration: null,
      disclaimer: FULL_DISCLAIMER,
      extendedReading: [],
      targetSectionId: '',
      reducedMotion: false
    },
    onLoad(options = {}) {
      this._loadRevision = (this._loadRevision || 0) + 1
      this._targetScrolled = false
      this._isUnloaded = false
      this._targetPositionPromise = null
      const resolved = resolveScienceLibraryArticle(options, dependencies)
      let reducedMotion = false
      this._publicReducedMotionReady = Promise.resolve(false)
      if (resolved.viewState === 'ready') {
        let app = null
        try { app = getAppInstance() } catch (error) {}
        const readiness = readPublicReducedMotionReadiness(app)
        if (readiness) {
          reducedMotion = readPublicReducedMotion(app)
          this._publicReducedMotionReady = readiness
        }
      }
      this.setData({
        ...resolved,
        reducedMotion
      })
    },
    async onReady() {
      if (this._targetScrolled) return false
      if (this._targetPositionPromise) return this._targetPositionPromise
      const revision = this._loadRevision
      const positionPromise = (async () => {
        let reducedMotion = false
        try { reducedMotion = (await this._publicReducedMotionReady) === true } catch (error) {}
        if (this._isUnloaded || this._loadRevision !== revision) return false
        return new Promise((resolve) => {
          this.setData({ reducedMotion }, () => {
            if (this._isUnloaded || this._loadRevision !== revision || this._targetScrolled) return resolve(false)
            this._targetScrolled = true
            const sectionId = this.data.viewState === 'ready' ? this.data.targetSectionId : ''
            if (!SAFE_SECTION_ID.test(sectionId) || typeof this.selectComponent !== 'function') return resolve(false)
            const reader = this.selectComponent('.science-article-view')
            if (!reader || typeof reader.scrollToSection !== 'function') return resolve(false)
            resolve(reader.scrollToSection(sectionId) !== false)
          })
        })
      })()
      this._targetPositionPromise = positionPromise
      try {
        return await positionPromise
      } finally {
        if (this._targetPositionPromise === positionPromise) this._targetPositionPromise = null
      }
    },
    onUnload() {
      this._isUnloaded = true
      this._loadRevision = (this._loadRevision || 0) + 1
      this._targetPositionPromise = null
      this._publicReducedMotionReady = null
    },
    onBack() {
      try { return navigateBack() !== false } catch (error) { return false }
    }
  }
}

function validatedShareArticle(page, getArticle) {
  try {
    const candidate = page && page.data && page.data.viewState === 'ready' ? page.data.article : null
    if (!candidate || !SAFE_ARTICLE_ID.test(candidate.articleId || '')) return null
    const article = getArticle(candidate.articleId)
    return article && article.articleId === candidate.articleId && typeof article.title === 'string' && article.title.trim()
      ? article
      : null
  } catch (error) {
    return null
  }
}

function createScienceLibraryArticlePage(dependencies = {}) {
  const getArticle = typeof dependencies.getArticle === 'function'
    ? dependencies.getArticle
    : getScienceLibraryArticle
  const wrapped = withFontSizePreference(
    createScienceLibraryArticlePageDefinition(dependencies),
    dependencies.wxApi ? { getWxApi: () => dependencies.wxApi } : {}
  )
  return {
    ...wrapped,
    onShareAppMessage() {
      const article = validatedShareArticle(this, getArticle)
      return article
        ? { title: article.title.trim(), path: `${ARTICLE_ROUTE}?articleId=${article.articleId}`, imageUrl: SHARE_IMAGE }
        : { title: '轻舟陪伴｜乳腺健康记录与温和科普', path: '/pages/onboarding/onboarding', imageUrl: SHARE_IMAGE }
    },
    onShareTimeline() {
      const article = validatedShareArticle(this, getArticle)
      return article
        ? { title: article.title.trim(), query: `articleId=${article.articleId}`, imageUrl: SHARE_IMAGE }
        : { title: '轻舟陪伴｜乳腺健康科普', query: '', imageUrl: SHARE_IMAGE }
    }
  }
}

if (typeof Page === 'function') Page(createScienceLibraryArticlePage())

module.exports = {
  ARTICLE_ROUTE,
  decodeArticleId,
  resolveScienceLibraryArticle,
  createScienceLibraryArticlePage,
  createScienceLibraryArticlePageDefinition
}
