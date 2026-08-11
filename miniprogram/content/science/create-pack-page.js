const { STAGES } = require('../../domain/stages')
const { buildArticleFriendShare, buildArticleTimelineShare } = require('../../services/page-sharing')
const { getScienceArticle } = require('./index')
const { getScienceArticleRoute, getScienceIllustration } = require('./science-illustrations')
const { EXTENDED_READING, FULL_DISCLAIMER } = require('./science-sources')

function decodeArticleId(value) {
  if (typeof value !== 'string' || value.length === 0) return null
  try {
    const decoded = decodeURIComponent(value)
    return /^[a-z0-9][a-z0-9-]{2,79}$/.test(decoded) ? decoded : null
  } catch (error) {
    return null
  }
}

function resolvePackArticle(stageId, options = {}) {
  const articleId = decodeArticleId(options.articleId)
  const article = articleId ? getScienceArticle(articleId) : null
  if (!article || article.stageId !== stageId) {
    return { viewState: 'not-found', article: null, stage: null, illustration: null, disclaimer: FULL_DISCLAIMER, extendedReading: EXTENDED_READING }
  }
  return {
    viewState: 'ready',
    article,
    stage: STAGES.find((item) => item.id === stageId) || null,
    illustration: getScienceIllustration(articleId),
    disclaimer: FULL_DISCLAIMER,
    extendedReading: EXTENDED_READING
  }
}

function createPackPageDefinition(stageId, dependencies = {}) {
  const navigateBack = dependencies.navigateBack || (() => wx.navigateBack())
  return {
    data: { viewState: 'loading', article: null, stage: null, illustration: null, disclaimer: FULL_DISCLAIMER, extendedReading: EXTENDED_READING },
    onLoad(options) { this.setData(resolvePackArticle(stageId, options)) },
    onShareAppMessage() {
      const article = this && this.data && this.data.viewState === 'ready' && this.data.article && this.data.article.stageId === stageId
        ? this.data.article
        : null
      return buildArticleFriendShare(article, article ? getScienceArticleRoute(article.articleId) : '')
    },
    onShareTimeline() {
      const article = this && this.data && this.data.viewState === 'ready' && this.data.article && this.data.article.stageId === stageId
        ? this.data.article
        : null
      return buildArticleTimelineShare(article)
    },
    onBack() { navigateBack() }
  }
}

module.exports = { decodeArticleId, resolvePackArticle, createPackPageDefinition }
