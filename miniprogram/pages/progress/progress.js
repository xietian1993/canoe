const { withFontSizePreference } = require('../../services/with-font-size-preference')
const EMOTION_RECORD_ROUTE = '/pages/treatment-record/treatment-record?eventType=emotion'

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

function createProgressCompatibilityPageDefinition(options = {}) {
  const redirectTo = typeof options.redirectTo === 'function'
    ? options.redirectTo
    : (navigationOptions) => callWx('redirectTo', navigationOptions)

  return {
    data: { navigationNotice: '' },

    onLoad() {
      const opened = redirectTo({ url: EMOTION_RECORD_ROUTE })
      if (opened === false && typeof this.setData === 'function') {
        this.setData({ navigationNotice: '新的记录页暂时没有打开，请返回阶段页后再试一次。' })
      }
    }
  }
}

if (typeof Page === 'function') Page(withFontSizePreference(createProgressCompatibilityPageDefinition()))

module.exports = {
  EMOTION_RECORD_ROUTE,
  createProgressCompatibilityPageDefinition
}
