const {
  isSafeScienceSectionId,
  getScienceSectionMotion
} = require('../../services/science-section-navigation')

function createScienceArticleViewDefinition(dependencies = {}) {
  const setClipboardData = dependencies.setClipboardData || ((options) => wx.setClipboardData(options))
  const showToast = dependencies.showToast || ((options) => wx.showToast(options))
  const createSelectorQuery = dependencies.createSelectorQuery || ((component) => component.createSelectorQuery())
  const pageScrollTo = dependencies.pageScrollTo || ((options) => wx.pageScrollTo(options))
  const schedule = dependencies.setTimeout || ((callback, delay) => setTimeout(callback, delay))
  const cancelSchedule = dependencies.clearTimeout || ((timerId) => clearTimeout(timerId))
  return {
    properties: {
      article: { type: Object, value: null },
      stage: { type: Object, value: null },
      illustration: { type: Object, value: null },
      disclaimer: { type: String, value: '' },
      extendedReading: { type: Array, value: [] },
      reducedMotion: { type: Boolean, value: false }
    },
    data: { illustrationFailed: false, highlightedSectionId: '' },
    observers: {
      illustration() { this.setData({ illustrationFailed: false }) }
    },
    lifetimes: {
      detached() {
        if (this._scienceHighlightTimer !== undefined && this._scienceHighlightTimer !== null) {
          cancelSchedule(this._scienceHighlightTimer)
          this._scienceHighlightTimer = null
        }
      }
    },
    methods: {
      onIllustrationError() { this.setData({ illustrationFailed: true }) },
      scrollToSection(sectionId) {
        if (!isSafeScienceSectionId(sectionId)) return false
        const query = createSelectorQuery(this)
        query.select(`#science-section-${sectionId}`).boundingClientRect()
        query.selectViewport().scrollOffset()
        query.exec(([rect, viewport]) => {
          if (!rect || !viewport) return
          const motion = getScienceSectionMotion(this.data.reducedMotion)
          pageScrollTo({ scrollTop: viewport.scrollTop + rect.top - 16, duration: motion.scrollDuration })
          if (this._scienceHighlightTimer !== undefined && this._scienceHighlightTimer !== null) {
            cancelSchedule(this._scienceHighlightTimer)
          }
          this.setData({ highlightedSectionId: sectionId })
          this._scienceHighlightTimer = schedule(() => {
            this._scienceHighlightTimer = null
            if (this.data.highlightedSectionId === sectionId) this.setData({ highlightedSectionId: '' })
          }, motion.highlightDuration)
        })
        return true
      },
      clearHighlightedSection() {
        if (this._scienceHighlightTimer !== undefined && this._scienceHighlightTimer !== null) {
          cancelSchedule(this._scienceHighlightTimer)
          this._scienceHighlightTimer = null
        }
        this.setData({ highlightedSectionId: '' })
      },
      async copySourceUrl(event) {
        const sourceId = event && event.currentTarget && event.currentTarget.dataset.sourceId
        const article = this.data.article
        const source = article && Array.isArray(article.sources) && article.sources.find((item) => item.sourceId === sourceId)
        if (!source || !/^https:\/\//.test(source.url)) return false
        const ok = await new Promise((resolve) => {
          try {
            setClipboardData({ data: source.url, success: () => resolve(true), fail: () => resolve(false) })
          } catch (error) {
            resolve(false)
          }
        })
        showToast({ title: ok ? '来源链接已复制' : '复制失败，可长按选择链接', icon: 'none' })
        return ok
      }
    }
  }
}

if (typeof Component === 'function') Component(createScienceArticleViewDefinition())

module.exports = { createScienceArticleViewDefinition }
