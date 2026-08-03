const { withFontSizePreference } = require('../../services/with-font-size-preference')
const { getCanonicalStage } = require('../../domain/journey-view-model')
const { getStageDetailContent } = require('../../content/stage-detail-content')
const { getStageScienceCards } = require('../../content/science/index')
const { SHORT_DISCLAIMER } = require('../../content/science/science-sources')
const { getScienceArticleRoute } = require('../../content/science/science-illustrations')

const JOURNEY_ROUTE = '/pages/journey/journey'

function decodeStageId(value) {
  if (typeof value !== 'string' || value.length === 0) return null
  try {
    return decodeURIComponent(value)
  } catch (error) {
    return null
  }
}

function resolveStageDetail(stageId) {
  const decodedStageId = decodeStageId(stageId)
  const stage = getCanonicalStage(decodedStageId)
  const content = stage ? getStageDetailContent(stage.id) : null
  return stage && content
    ? { stage, content, scienceCards: getStageScienceCards(stage.id), scienceDisclaimer: SHORT_DISCLAIMER }
    : null
}

function buildScienceArticleRoute(articleId) {
  return getScienceArticleRoute(articleId)
}

function returnToJourney() {
  try {
    if (typeof wx !== 'undefined' && typeof wx.showToast === 'function') {
      wx.showToast({ title: '未找到这个阶段', icon: 'none' })
    }
    if (typeof wx !== 'undefined' && typeof wx.reLaunch === 'function') {
      wx.reLaunch({ url: JOURNEY_ROUTE })
    }
  } catch (error) {
    // Returning to a safe route is best-effort in native runtime failures.
  }
}

if (typeof Page === 'function') {
  Page(withFontSizePreference({
    data: {
      viewState: 'loading',
      stage: null,
      content: null,
      scienceCards: [],
      scienceDisclaimer: ''
    },

    onLoad(options) {
      const detail = resolveStageDetail(options && options.stageId)
      if (!detail) {
        this.setData({ viewState: 'invalid' })
        returnToJourney()
        return
      }
      this.setData({ viewState: 'success', ...detail })
    },

    openScienceArticle(event) {
      const route = buildScienceArticleRoute(event && event.currentTarget && event.currentTarget.dataset.articleId)
      if (!route || typeof wx === 'undefined' || typeof wx.navigateTo !== 'function') return
      wx.navigateTo({ url: route })
    }
  }))
}

module.exports = { JOURNEY_ROUTE, decodeStageId, resolveStageDetail, buildScienceArticleRoute }
