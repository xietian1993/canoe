const { getCanonicalStage } = require('../../domain/journey-view-model')
const { getStageDetailContent } = require('../../content/stage-detail-content')

const JOURNEY_ROUTE = '/pages/journey/journey'
const SUPPORT_GROUP_ROUTE = '/pages/support-group/support-group'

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
  return stage && content ? { stage, content } : null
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
  Page({
    data: {
      viewState: 'loading',
      stage: null,
      content: null
    },

    onLoad(options) {
      const detail = resolveStageDetail(options && options.stageId)
      if (!detail) {
        this.setData({ viewState: 'invalid' })
        returnToJourney()
        return
      }
      this.setData({ viewState: 'success', stage: detail.stage, content: detail.content })
    },

    onOpenSupportGroup() {
      try {
        if (typeof wx !== 'undefined' && typeof wx.navigateTo === 'function') {
          wx.navigateTo({ url: SUPPORT_GROUP_ROUTE })
        }
      } catch (error) {
        // Navigation remains best-effort if the native runtime is unavailable.
      }
    }
  })
}

module.exports = { JOURNEY_ROUTE, SUPPORT_GROUP_ROUTE, decodeStageId, resolveStageDetail }
