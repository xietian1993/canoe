function readSystemMetrics(wxApi) {
  if (!wxApi) return null

  for (const method of ['getWindowInfo', 'getSystemInfoSync']) {
    try {
      if (typeof wxApi[method] !== 'function') continue
      const metrics = wxApi[method]()
      if (metrics && typeof metrics === 'object') return metrics
    } catch (error) {
      // Fall through to the next supported API or the CSS safe-area fallback.
    }
  }

  return null
}

function finiteNumber(value) {
  return Number.isFinite(value) ? value : null
}

function resolveHeaderTopPx(wxApi) {
  const metrics = readSystemMetrics(wxApi)
  const statusBarHeight = finiteNumber(metrics && metrics.statusBarHeight)
  let menuBottom = null

  try {
    if (wxApi && typeof wxApi.getMenuButtonBoundingClientRect === 'function') {
      const menuRect = wxApi.getMenuButtonBoundingClientRect()
      menuBottom = finiteNumber(menuRect && menuRect.bottom)
    }
  } catch (error) {
    menuBottom = null
  }

  const candidates = []
  if (statusBarHeight !== null && statusBarHeight >= 0) candidates.push(statusBarHeight + 44)
  if (menuBottom !== null && menuBottom >= 0) candidates.push(menuBottom)
  if (!candidates.length) return null

  return Math.min(160, Math.max(54, Math.ceil(Math.max(...candidates) + 10)))
}

function resolveBottomInsetPx(wxApi) {
  const metrics = readSystemMetrics(wxApi)
  const safeBottom = finiteNumber(metrics && metrics.safeArea && metrics.safeArea.bottom)
  const screenHeight = finiteNumber(metrics && metrics.screenHeight)
  const windowHeight = finiteNumber(metrics && metrics.windowHeight)
  const viewportHeight = screenHeight !== null ? screenHeight : windowHeight

  if (safeBottom === null || viewportHeight === null || safeBottom < 0 || safeBottom > viewportHeight) return null
  const inset = Math.ceil(viewportHeight - safeBottom)
  return inset >= 0 && inset <= 120 ? inset : null
}

module.exports = { readSystemMetrics, resolveBottomInsetPx, resolveHeaderTopPx }
