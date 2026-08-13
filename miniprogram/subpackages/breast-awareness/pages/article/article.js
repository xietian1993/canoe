const { withFontSizePreference } = require('../../../../services/with-font-size-preference')
const {
  getScienceSectionMotion,
  isSafeScienceSectionId,
  readScienceReaderReducedMotion
} = require('../../../../services/science-section-navigation')
const { getPetRepository } = require('../../../../repositories/pet-repository')
const { getAwarenessArticleById } = require('../../content')

const HOME_ROUTE = '/subpackages/breast-awareness/pages/home/home'
const ARTICLE_ID_PATTERN = /^[a-z0-9-]+$/
const SAFE_SECTION_ID = /^[a-z][a-z0-9-]{2,63}$/
const ARTICLE_ERROR = '没有找到这篇日常关注资料，请返回日常关注后重新选择。'

function existingSectionIndex(value, article) {
  if (typeof value !== 'string' || !/^(?:0|[1-9]\d*)$/.test(value)) return null
  const index = Number(value)
  return Number.isSafeInteger(index) && Array.isArray(article.sections) && article.sections[index] ? index : null
}

function existingSectionId(value, article) {
  if (typeof value !== 'string' || !SAFE_SECTION_ID.test(value)) return null
  return Array.isArray(article.sections) && article.sections.some((section) => section && section.sectionId === value) ? value : null
}

function createAwarenessArticleDefinition(options = {}) {
  const getArticleById = typeof options.getArticleById === 'function' ? options.getArticleById : getAwarenessArticleById
  const wxApi = options.wxApi || (typeof wx === 'undefined' ? null : wx)
  const getRepository = typeof options.getPetRepository === 'function' ? options.getPetRepository : getPetRepository
  const schedule = typeof options.setTimeout === 'function' ? options.setTimeout : (callback, delay) => setTimeout(callback, delay)
  const cancelSchedule = typeof options.clearTimeout === 'function' ? options.clearTimeout : (timerId) => clearTimeout(timerId)
  return {
    data: {
      viewState: 'loading',
      errorMessage: '',
      article: null,
      highlightedSectionId: '',
      reducedMotion: false
    },
    onLoad(query = {}) {
      this._isUnloaded = false
      this._targetPositioned = false
      this._targetPositionPromise = null
      this._targetSectionId = null
      this._reducedMotionPromise = readScienceReaderReducedMotion(getRepository)
      const id = query && query.id
      if (typeof id !== 'string' || !ARTICLE_ID_PATTERN.test(id)) {
        this.setData({ viewState: 'error', errorMessage: ARTICLE_ERROR, article: null })
        return
      }
      let article = null
      try { article = getArticleById(id) } catch {}
      if (!article || article.id !== id) {
        this.setData({ viewState: 'error', errorMessage: ARTICLE_ERROR, article: null })
        return
      }
      const sectionId = Object.hasOwn(query, 'sectionId')
        ? existingSectionId(query.sectionId, article)
        : (() => {
            const index = existingSectionIndex(query.section, article)
            return index === null ? null : existingSectionId(article.sections[index].sectionId, article)
          })()
      this._targetSectionId = sectionId
      this.setData({
        viewState: 'ready',
        errorMessage: '',
        article,
        highlightedSectionId: '',
        reducedMotion: false
      })
    },
    async onReady() {
      if (this._targetPositioned) return false
      if (this._targetPositionPromise) return this._targetPositionPromise
      const positionPromise = (async () => {
        const reducedMotion = await (this._reducedMotionPromise || readScienceReaderReducedMotion(getRepository))
        if (this._isUnloaded) return false
        return new Promise((resolve) => {
          this.setData({ reducedMotion }, () => {
            if (this._isUnloaded || this._targetPositioned) return resolve(false)
            this._targetPositioned = true
            const sectionId = this._targetSectionId
            if (!isSafeScienceSectionId(sectionId) || !wxApi || typeof wxApi.pageScrollTo !== 'function') return resolve(false)
            const motion = getScienceSectionMotion(reducedMotion)
            try {
              wxApi.pageScrollTo({
                selector: `#awareness-section-${sectionId}`,
                duration: motion.scrollDuration
              })
            } catch (error) {
              return resolve(false)
            }
            if (this._highlightTimer !== undefined && this._highlightTimer !== null) {
              cancelSchedule(this._highlightTimer)
            }
            this.setData({ highlightedSectionId: sectionId })
            this._highlightTimer = schedule(() => {
              this._highlightTimer = null
              if (this._isUnloaded) return
              if (this.data.highlightedSectionId === sectionId) this.setData({ highlightedSectionId: '' })
            }, motion.highlightDuration)
            resolve(true)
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
    clearHighlightedSection() {
      if (this._highlightTimer !== undefined && this._highlightTimer !== null) {
        cancelSchedule(this._highlightTimer)
        this._highlightTimer = null
      }
      this.setData({ highlightedSectionId: '' })
    },
    onUnload() {
      this._isUnloaded = true
      this._targetPositionPromise = null
      if (this._highlightTimer !== undefined && this._highlightTimer !== null) {
        cancelSchedule(this._highlightTimer)
        this._highlightTimer = null
      }
    },
    onReturnHome() {
      if (!wxApi || typeof wxApi.redirectTo !== 'function') return false
      try {
        wxApi.redirectTo({ url: HOME_ROUTE })
        return true
      } catch {
        return false
      }
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createAwarenessArticleDefinition()))

module.exports = { createAwarenessArticleDefinition }
