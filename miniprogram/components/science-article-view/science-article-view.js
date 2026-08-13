function createScienceArticleViewDefinition(dependencies = {}) {
  const setClipboardData = dependencies.setClipboardData || ((options) => wx.setClipboardData(options))
  const showToast = dependencies.showToast || ((options) => wx.showToast(options))
  const createSelectorQuery = dependencies.createSelectorQuery || ((component) => component.createSelectorQuery())
  const pageScrollTo = dependencies.pageScrollTo || ((options) => wx.pageScrollTo(options))
  const schedule = dependencies.setTimeout || ((callback, delay) => setTimeout(callback, delay))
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
    methods: {
      onIllustrationError() { this.setData({ illustrationFailed: true }) },
      scrollToSection(sectionId) {
        if (!SAFE_SECTION_ID.test(sectionId)) return false
        const query = createSelectorQuery(this)
        query.select(`#science-section-${sectionId}`).boundingClientRect()
        query.selectViewport().scrollOffset()
        query.exec(([rect, viewport]) => {
          if (!rect || !viewport) return
          pageScrollTo({ scrollTop: viewport.scrollTop + rect.top - 16, duration: this.data.reducedMotion ? 0 : 280 })
          this.setData({ highlightedSectionId: sectionId })
          schedule(() => {
            if (this.data.highlightedSectionId === sectionId) this.setData({ highlightedSectionId: '' })
          }, this.data.reducedMotion ? 0 : 720)
        })
        return true
      },
      clearHighlightedSection() { this.setData({ highlightedSectionId: '' }) },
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

const SAFE_SECTION_ID = /^[a-z][a-z0-9-]{2,63}$/

if (typeof Component === 'function') Component(createScienceArticleViewDefinition())

module.exports = { createScienceArticleViewDefinition }
