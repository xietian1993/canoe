const { isFontSizeLevel } = require('../../services/font-size-preference')

const LEVELS = Object.freeze([
  Object.freeze({ level: 'standard', label: '标准', sample: 'A' }),
  Object.freeze({ level: 'large', label: '大字', sample: 'A+' }),
  Object.freeze({ level: 'extra-large', label: '特大字', sample: 'A++' })
])

function createFontSizeControlDefinition() {
  return {
    properties: {
      value: { type: String, value: 'standard' },
      compact: { type: Boolean, value: false }
    },
    data: { levels: LEVELS },
    methods: {
      onSelect(event) {
        const level = event && event.currentTarget && event.currentTarget.dataset && event.currentTarget.dataset.level
        if (isFontSizeLevel(level)) this.triggerEvent('change', { level })
      }
    }
  }
}

if (typeof Component === 'function') Component(createFontSizeControlDefinition())

module.exports = { LEVELS, createFontSizeControlDefinition }
