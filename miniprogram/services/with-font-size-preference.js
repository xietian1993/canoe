const {
  fontSizeClassFor,
  isFontSizeLevel,
  readFontSizePreference,
  writeFontSizePreference
} = require('./font-size-preference')
const { withSafePageSharing } = require('./page-sharing')

function fontSizePatch(level) {
  return { fontSizeLevel: level, fontSizeClass: fontSizeClassFor(level) }
}

function syncFontSizeToPageStack(level, pages) {
  if (!isFontSizeLevel(level) || !Array.isArray(pages)) return 0
  let updated = 0
  for (const page of pages) {
    if (!page || typeof page.setData !== 'function') continue
    page.setData(fontSizePatch(level))
    updated += 1
  }
  return updated
}

function withFontSizePreference(input = {}, dependencies = {}) {
  const definition = withSafePageSharing(input, { getWxApi: dependencies.getWxApi })
  const getWxApi = typeof dependencies.getWxApi === 'function'
    ? dependencies.getWxApi
    : () => (typeof wx !== 'undefined' ? wx : null)
  const getPages = typeof dependencies.getCurrentPages === 'function'
    ? dependencies.getCurrentPages
    : () => (typeof getCurrentPages === 'function' ? getCurrentPages() : [])
  const showToast = typeof dependencies.showToast === 'function'
    ? dependencies.showToast
    : (options) => {
        const wxApi = getWxApi()
        if (wxApi && typeof wxApi.showToast === 'function') wxApi.showToast(options)
      }
  const originalOnLoad = definition.onLoad
  const originalOnShow = definition.onShow

  function refresh() {
    const level = readFontSizePreference(getWxApi())
    if (this && typeof this.setData === 'function') this.setData(fontSizePatch(level))
    return level
  }

  return {
    ...definition,
    data: { fontSizeLevel: 'standard', fontSizeClass: 'font-size--standard', ...(definition.data || {}) },
    onLoad(...args) {
      refresh.call(this)
      if (typeof originalOnLoad === 'function') return originalOnLoad.apply(this, args)
    },
    onShow(...args) {
      refresh.call(this)
      if (typeof originalOnShow === 'function') return originalOnShow.apply(this, args)
    },
    onGlobalFontSizeChange(event) {
      const level = event && event.detail && event.detail.level
      if (!isFontSizeLevel(level)) return { ok: false, error: { message: '无效的文字大小。' } }
      const result = writeFontSizePreference(getWxApi(), level)
      if (!result.ok) {
        showToast({ title: result.error.message, icon: 'none', duration: 3000 })
        return result
      }
      if (this && typeof this.setData === 'function') this.setData(fontSizePatch(level))
      syncFontSizeToPageStack(level, getPages())
      return result
    }
  }
}

module.exports = { fontSizePatch, syncFontSizeToPageStack, withFontSizePreference }
