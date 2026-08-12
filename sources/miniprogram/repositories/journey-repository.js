const { createLocalJourneyRepository } = require('./local-journey-repository')
const { createWxStorage } = require('../services/storage')

let singleton

function unavailableRepository() {
  const unavailable = () => Promise.resolve({
    ok: false,
    error: { code: 'RUNTIME_UNAVAILABLE', message: '当前环境暂时不能读取本机记录。' }
  })
  return {
    supportGroupMode: 'unavailable',
    getProfile: unavailable,
    getExperienceMode: unavailable,
    saveExperienceMode: unavailable,
    switchExperienceMode: unavailable,
    saveConsent: unavailable,
    saveStage: unavailable,
    getAwarenessProfile: unavailable,
    saveAwarenessProfile: unavailable,
    listAwarenessObservations: unavailable,
    createAwarenessObservation: unavailable,
    updateAwarenessObservation: unavailable,
    deleteAwarenessObservation: unavailable,
    listCustomMoods: unavailable,
    saveCustomMood: unavailable,
    getCompanionFeeling: unavailable,
    saveCompanionFeeling: unavailable,
    getOnboardingGuidance: unavailable,
    saveOnboardingGuidance: unavailable,
    getSupportGroupMembership: unavailable,
    listSupportGroupMembers: unavailable,
    saveSupportGroupMembership: unavailable,
    leaveSupportGroupMembership: unavailable,
    listJourneyRecords: unavailable,
    addJourneyRecord: unavailable,
    clearLocalDemoData: unavailable
  }
}

function composeJourneyRepository(localRepository, cloudRepository) {
  return cloudRepository
    ? Object.assign({}, localRepository, {
        supportGroupMode: 'cloud',
        getSupportGroupMembership: cloudRepository.getSupportGroupMembership,
        listSupportGroupMembers: cloudRepository.listSupportGroupMembers,
        saveSupportGroupMembership: cloudRepository.saveSupportGroupMembership,
        leaveSupportGroupMembership: cloudRepository.leaveSupportGroupMembership
      })
    : localRepository
}

function getJourneyRepository() {
  if (singleton) return singleton
  const wxApi = typeof wx === 'undefined' ? null : wx
  const storage = createWxStorage(wxApi)
  singleton = storage
    ? createLocalJourneyRepository({ storage })
    : unavailableRepository()
  return singleton
}

module.exports = { composeJourneyRepository, getJourneyRepository }
