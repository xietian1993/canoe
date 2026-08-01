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
    getProfile: unavailable,
    saveConsent: unavailable,
    saveStage: unavailable,
    listCustomMoods: unavailable,
    saveCustomMood: unavailable,
    getCompanionFeeling: unavailable,
    saveCompanionFeeling: unavailable,
    getSupportGroupMembership: unavailable,
    saveSupportGroupMembership: unavailable,
    leaveSupportGroupMembership: unavailable,
    listJourneyRecords: unavailable,
    addJourneyRecord: unavailable,
    clearLocalDemoData: unavailable
  }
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
  singleton = storage ? createLocalJourneyRepository({ storage }) : unavailableRepository()
  return singleton
}

module.exports = { getJourneyRepository }
