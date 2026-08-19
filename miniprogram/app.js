// The quick-release build is intentionally local-only and does not initialize a cloud environment.
const { getPetRepository } = require('./repositories/pet-repository')
const {
  DEFAULT_PUBLIC_UI_PREFERENCES,
  projectPublicUiPreferences
} = require('./services/public-ui-preferences')

function createAppDefinition(options = {}) {
  const petRepository = options.petRepository

  async function refreshPublicUiPreferences() {
    const revision = (this._uiPreferencesRevision || 0) + 1
    this._uiPreferencesRevision = revision
    const request = (async () => {
      let profile = null
      try {
        const result = petRepository && typeof petRepository.getProfile === 'function'
          ? await petRepository.getProfile()
          : null
        if (result && result.ok === true) profile = result.data
      } catch (error) {}
      if (this._uiPreferencesRevision !== revision) {
        const latest = this.globalData.uiPreferencesReady
        if (latest && latest !== request && typeof latest.then === 'function') {
          try { return (await latest) === true } catch (error) { return false }
        }
        return this.globalData.uiPreferences.reducedMotion === true
      }
      const projected = projectPublicUiPreferences(profile)
      this.globalData.uiPreferences = projected
      return projected.reducedMotion
    })()
    this.globalData.uiPreferencesReady = request
    return request
  }

  return {
    globalData: {
      uiPreferences: { ...DEFAULT_PUBLIC_UI_PREFERENCES },
      uiPreferencesReady: Promise.resolve(false)
    },
    onLaunch: refreshPublicUiPreferences,
    onShow: refreshPublicUiPreferences
  }
}

if (typeof App === 'function') {
  App(createAppDefinition({ petRepository: getPetRepository() }))
}

module.exports = { createAppDefinition }
