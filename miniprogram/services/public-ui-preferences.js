const DEFAULT_PUBLIC_UI_PREFERENCES = Object.freeze({ reducedMotion: false })

function projectPublicUiPreferences(profile) {
  return { reducedMotion: Boolean(profile && profile.reducedMotion === true) }
}

function readPublicReducedMotion(app) {
  try {
    return app && app.globalData && app.globalData.uiPreferences
      ? app.globalData.uiPreferences.reducedMotion === true
      : false
  } catch (error) {
    return false
  }
}

function publishPublicReducedMotion(app, value) {
  if (!app || typeof app !== 'object') return false
  try {
    const globalData = app.globalData && typeof app.globalData === 'object'
      ? app.globalData
      : {}
    app.globalData = globalData
    app.globalData.uiPreferences = projectPublicUiPreferences({ reducedMotion: value })
    return true
  } catch (error) {
    return false
  }
}

module.exports = {
  DEFAULT_PUBLIC_UI_PREFERENCES,
  projectPublicUiPreferences,
  publishPublicReducedMotion,
  readPublicReducedMotion
}
