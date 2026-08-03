function createScienceArticleViewDefinition(dependencies = {}) {
  const setClipboardData = dependencies.setClipboardData || ((options) => wx.setClipboardData(options))
  const showToast = dependencies.showToast || ((options) => wx.showToast(options))
  return {
    properties: {
      article: { type: Object, value: null },
      stage: { type: Object, value: null },
      illustration: { type: Object, value: null },
      disclaimer: { type: String, value: '' },
      extendedReading: { type: Array, value: [] }
    },
    data: { illustrationFailed: false },
    observers: {
      illustration() { this.setData({ illustrationFailed: false }) }
    },
    methods: {
      onIllustrationError() { this.setData({ illustrationFailed: true }) },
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
