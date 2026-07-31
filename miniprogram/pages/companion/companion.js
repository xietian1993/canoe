const { SUPPORTED_FEELINGS, selectFeeling } = require('../../domain/companion-state')

function createCompanionPageDefinition() {
  const initial = selectFeeling('quiet').data
  return {
    data: {
      feelings: SUPPORTED_FEELINGS,
      selectedFeelingId: initial.id,
      care: initial
    },

    onFeelingSelect(event) {
      const feelingId = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.feelingId
      const result = selectFeeling(feelingId)
      if (!result.ok) return
      this.setData({ selectedFeelingId: result.data.id, care: result.data })
    }
  }
}

if (typeof Page === 'function') Page(createCompanionPageDefinition())

module.exports = { createCompanionPageDefinition }
