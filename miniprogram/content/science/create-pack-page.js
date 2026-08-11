const { STAGES } = require('../../domain/stages')
const { getScienceArticle } = require('./index')
const { getScienceIllustration } = require('./science-illustrations')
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
    sharePublicScience: true,
    onBack() { navigateBack() }
  }
}

module.exports = { decodeArticleId, resolvePackArticle, createPackPageDefinition }
