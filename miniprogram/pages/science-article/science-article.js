const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { buildArticleFriendShare, buildArticleTimelineShare } = require('../../services/page-sharing')
const { STAGES } = require('../../domain/stages')
const { getScienceArticle } = require('../../content/science/index')
const { getScienceArticleRoute, getScienceIllustration } = require('../../content/science/science-illustrations')
const { EXTENDED_READING, FULL_DISCLAIMER } = require('../../content/science/science-sources')

function decodeArticleId(value) {
  if (typeof value !== 'string' || value.length === 0) return null
  try {
    const decoded = decodeURIComponent(value)
    return /^[a-z0-9][a-z0-9-]{2,79}$/.test(decoded) ? decoded : null
  } catch (error) {
    return null
  }
}

function resolveScienceArticle(options = {}) {
  const articleId = decodeArticleId(options.articleId)
  const article = articleId ? getScienceArticle(articleId) : null
  if (!article) return { viewState: 'not-found', article: null, stage: null, illustration: null, disclaimer: FULL_DISCLAIMER, extendedReading: EXTENDED_READING }
  return {
    viewState: 'ready',
    article,
    stage: STAGES.find((item) => item.id === article.stageId) || null,
    illustration: getScienceIllustration(article.articleId),
    disclaimer: FULL_DISCLAIMER,
    extendedReading: EXTENDED_READING
  }
}

function createScienceArticlePageDefinition(dependencies = {}) {
  const setClipboardData = dependencies.setClipboardData || ((options) => wx.setClipboardData(options))
  const showToast = dependencies.showToast || ((options) => wx.showToast(options))
  const navigateBack = dependencies.navigateBack || (() => wx.navigateBack())
  return {
    data: { viewState: 'loading', article: null, stage: null, illustration: null, disclaimer: FULL_DISCLAIMER, extendedReading: EXTENDED_READING },
    onLoad(options) { this.setData(resolveScienceArticle(options)) },
    onShareAppMessage() {
      const article = this && this.data && this.data.viewState === 'ready' ? this.data.article : null
      return buildArticleFriendShare(article, article ? getScienceArticleRoute(article.articleId) : '')
    },
    onShareTimeline() {
      const article = this && this.data && this.data.viewState === 'ready' ? this.data.article : null
      return buildArticleTimelineShare(article)
    },
    onBack() { navigateBack() },
    async copySourceUrl(event) {
      const sourceId = event && event.currentTarget && event.currentTarget.dataset.sourceId
      const source = this.data.article && this.data.article.sources.find((item) => item.sourceId === sourceId)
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

if (typeof Page === 'function') Page(withFontSizePreference(createScienceArticlePageDefinition()))

module.exports = { decodeArticleId, resolveScienceArticle, createScienceArticlePageDefinition }
