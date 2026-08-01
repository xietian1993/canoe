const { createLocalJourneyRepository } = require('./local-journey-repository')
const { createCloudSupportGroupRepository } = require('./cloud-support-group-repository')
const { createWxStorage } = require('../services/storage')
const cloudConfig = require('../config/cloud')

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
  const cloudRepository = cloudConfig.supportGroupCloudEnabled
    ? createCloudSupportGroupRepository({ wxApi, functionName: cloudConfig.functionName })
    : null
  singleton = composeJourneyRepository(localRepository, cloudRepository)
  return singleton
}

module.exports = { composeJourneyRepository, getJourneyRepository }
