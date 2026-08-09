const { withFontSizePreference } = require('../../services/with-font-size-preference')

function openAwareness(options) {
  const query = options && options.preview === '1' ? '?preview=1' : ''
  try {
    if (typeof wx !== 'undefined' && typeof wx.redirectTo === 'function') {
      wx.redirectTo({ url: `/subpackages/breast-awareness/pages/home/home${query}` })
    }
  } catch (error) {}
}

function createBreastAwarenessRouteDefinition() {
  return { data: {}, onLoad: openAwareness }
}

if (typeof Page === 'function') Page(withFontSizePreference(createBreastAwarenessRouteDefinition()))

module.exports = { createBreastAwarenessRouteDefinition, openAwareness }
