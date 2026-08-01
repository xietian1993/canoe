const { SUPPORTED_FEELINGS, selectFeeling } = require('../../domain/companion-state')
const { getJourneyRepository } = require('../../repositories/journey-repository')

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
  const getRepository = options && typeof options.getRepository === 'function'
    ? options.getRepository
    : getJourneyRepository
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
      care: initial,
      saveNotice: ''
    },

    onShow() {
      this.loadSavedFeeling()
    },

    async loadSavedFeeling() {
      const revision = this._feelingRevision || 0
      let result
      try {
        const repository = getRepository()
        if (!repository || typeof repository.getCompanionFeeling !== 'function') return
        result = await repository.getCompanionFeeling()
      } catch (error) {
        return
      }
      if (revision !== (this._feelingRevision || 0) || !result || !result.ok || !result.data) return
      const selected = selectFeeling(result.data.feelingId)
      if (!selected.ok) return
      this.setData({ selectedFeelingId: selected.data.id, care: selected.data, saveNotice: '' })
    },

    async onFeelingSelect(event) {
      const feelingId = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.feelingId
      const result = selectFeeling(feelingId)
      if (!result.ok) return
      this._feelingRevision = (this._feelingRevision || 0) + 1
      this.setData({ selectedFeelingId: result.data.id, care: result.data, saveNotice: '' })
      try {
        const repository = getRepository()
        if (!repository || typeof repository.saveCompanionFeeling !== 'function') return
        const saved = await repository.saveCompanionFeeling(result.data.id)
        if (!saved || !saved.ok) {
          this.setData({ saveNotice: '这次感受暂时没有留在本机，但我仍然陪着你。' })
        }
      } catch (error) {
        this.setData({ saveNotice: '这次感受暂时没有留在本机，但我仍然陪着你。' })
      }
    },

    onNavSelect(event) {
      if (event && event.detail && event.detail.id === 'journey') navigateFromBottomNav()
      else if (event && event.detail && event.detail.id === 'groups') callWx('navigateTo', { url: '/pages/support-group/support-group' })
    },

    onFuture() {
      showFutureToast('下一阶段开放')
    }
  }
}

if (typeof Page === 'function') Page(createCompanionPageDefinition())

module.exports = { JOURNEY_ROUTE, createCompanionPageDefinition }
