const { SUPPORTED_FEELINGS, selectFeeling } = require('../../domain/companion-state')

const JOURNEY_ROUTE = '/pages/journey/journey'

function callWx(method, options) {
  try {
    if (typeof wx !== 'undefined' && typeof wx[method] === 'function') {
      wx[method](options)
      return true
    }
  } catch (error) {
    return false
  }
  return false
}

function createCompanionPageDefinition(options) {
  const navigateFromBottomNav = options && typeof options.navigateFromBottomNav === 'function'
    ? options.navigateFromBottomNav
    : () => callWx('reLaunch', { url: JOURNEY_ROUTE })
  const showFutureToast = options && typeof options.showFutureToast === 'function'
    ? options.showFutureToast
    : (title) => callWx('showToast', { title, icon: 'none' })
  const initial = selectFeeling('quiet').data
  return {
    data: {
      feelings: SUPPORTED_FEELINGS,
      tenderFeelings: SUPPORTED_FEELINGS.slice(0, 4),
      steadyFeelings: SUPPORTED_FEELINGS.slice(4),
      selectedFeelingId: initial.id,
      care: initial
    },

    onFeelingSelect(event) {
      const feelingId = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.feelingId
      const result = selectFeeling(feelingId)
      if (!result.ok) return
      this.setData({ selectedFeelingId: result.data.id, care: result.data })
    },

    onNavSelect(event) {
      if (event && event.detail && event.detail.id === 'journey') navigateFromBottomNav()
    },

    onFuture() {
      showFutureToast('下一阶段开放')
    }
  }
}

if (typeof Page === 'function') Page(createCompanionPageDefinition())

module.exports = { JOURNEY_ROUTE, createCompanionPageDefinition }
