const { createLocalJourneyRepository } = require('./local-journey-repository')
const { createWxStorage } = require('../services/storage')

let singleton

function unavailableRepository() {
  const unavailable = () => Promise.resolve({
    ok: false,
    error: {
      code: 'RUNTIME_UNAVAILABLE',
      message: '当前环境暂时不能读取本机记录。'
    }
  })
  return {
    supportGroupMode: 'unavailable',
    getProfile: unavailable,
    saveConsent: unavailable,
    saveStage: unavailable,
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
  if (!cloudRepository) return localRepository
  return Object.assign({}, localRepository, {
    supportGroupMode: 'cloud',
    getSupportGroupMembership: cloudRepository.getSupportGroupMembership,
    listSupportGroupMembers: cloudRepository.listSupportGroupMembers,
    saveSupportGroupMembership: cloudRepository.saveSupportGroupMembership,
    leaveSupportGroupMembership: cloudRepository.leaveSupportGroupMembership
  })
}

/**
 * Lazily creates the app repository so importing this module remains safe in Node.
 */
function getJourneyRepository() {
  if (singleton) {
    return singleton
  }
  const wxApi = typeof wx === 'undefined' ? null : wx
  const storage = createWxStorage(wxApi)
  const localRepository = storage ? createLocalJourneyRepository({ storage }) : unavailableRepository()
  singleton = localRepository
  return singleton
}

module.exports = { composeJourneyRepository, getJourneyRepository }
