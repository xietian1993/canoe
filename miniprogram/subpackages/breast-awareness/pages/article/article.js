const { withFontSizePreference } = require('../../../../services/with-font-size-preference')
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
  return {
    data: { viewState: 'loading', errorMessage: '', article: null },
    onLoad(query = {}) {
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
      this.setData({ viewState: 'ready', errorMessage: '', article }, () => {
        if (sectionId === null || !wxApi || typeof wxApi.pageScrollTo !== 'function') return
        try { wxApi.pageScrollTo({ selector: `#awareness-section-${sectionId}`, duration: 320 }) } catch {}
      })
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
