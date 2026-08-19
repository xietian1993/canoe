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

function readPublicReducedMotionReadiness(app) {
  try {
    const readiness = app && app.globalData && app.globalData.uiPreferencesReady
    if (!readiness || typeof readiness.then !== 'function') return null
    return Promise.resolve(readiness).then((value) => value === true, () => false)
  } catch (error) {
    return null
  }
}

function publishPublicReducedMotion(app, value) {
  if (!app || typeof app !== 'object') return false
  try {
    const globalData = app.globalData && typeof app.globalData === 'object'
      ? app.globalData
      : {}
    app._uiPreferencesRevision = (Number.isSafeInteger(app._uiPreferencesRevision)
      ? app._uiPreferencesRevision
      : 0) + 1
    app.globalData = globalData
    app.globalData.uiPreferences = projectPublicUiPreferences({ reducedMotion: value })
    app.globalData.uiPreferencesReady = Promise.resolve(app.globalData.uiPreferences.reducedMotion)
    return true
  } catch (error) {
    return false
  }
}

module.exports = {
  DEFAULT_PUBLIC_UI_PREFERENCES,
  projectPublicUiPreferences,
  publishPublicReducedMotion,
  readPublicReducedMotion,
  readPublicReducedMotionReadiness
}
