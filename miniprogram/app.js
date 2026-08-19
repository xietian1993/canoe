// The quick-release build is intentionally local-only and does not initialize a cloud environment.
const { getPetRepository } = require('./repositories/pet-repository')
const {
  DEFAULT_PUBLIC_UI_PREFERENCES,
  projectPublicUiPreferences
} = require('./services/public-ui-preferences')

function createAppDefinition(options = {}) {
  const petRepository = options.petRepository

  async function refreshPublicUiPreferences() {
    let profile = null
    try {
      const result = petRepository && typeof petRepository.getProfile === 'function'
        ? await petRepository.getProfile()
        : null
      if (result && result.ok === true) profile = result.data
    } catch (error) {}
    this.globalData.uiPreferences = projectPublicUiPreferences(profile)
    return this.globalData.uiPreferences
  }

  return {
    globalData: {
      uiPreferences: { ...DEFAULT_PUBLIC_UI_PREFERENCES }
    },
    onLaunch: refreshPublicUiPreferences,
    onShow: refreshPublicUiPreferences
  }
}

if (typeof App === 'function') {
  App(createAppDefinition({ petRepository: getPetRepository() }))
}

module.exports = { createAppDefinition }
