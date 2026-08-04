function normalizeBubbleSide(value) {
  return value === 'left' ? 'left' : 'right'
}

function createPetSpeechBubbleDefinition() {
  return {
    properties: {
      text: { type: String, value: '' },
      visible: { type: Boolean, value: false },
      side: { type: String, value: 'right' },
      reducedMotion: { type: Boolean, value: false },
      closable: { type: Boolean, value: true }
    },
    data: { normalizedSide: 'right' },
    observers: {
      side(value) {
        this.setData({ normalizedSide: normalizeBubbleSide(value) })
      }
    },
    methods: {
      onDismiss() {
        if (!this.properties.visible || !this.properties.closable) return
        this.triggerEvent('dismiss')
      }
    }
  }
}

if (typeof Component === 'function') Component(createPetSpeechBubbleDefinition())

module.exports = { createPetSpeechBubbleDefinition, normalizeBubbleSide }
