const { createWxStorage } = require('../services/storage')
const { createLocalPetRepository } = require('./local-pet-repository')

let singleton

const PUBLIC_METHODS = Object.freeze([
  'getProfile',
  'saveProfile',
  'getAwarenessSummary',
  'getProgress',
  'registerPetRecord',
  'syncPetProgress',
  'getDialogueHistory',
  'getPetReplySequence',
  'advancePetReplySequence',
  'recordReply',
  'snoozeReminder',
  'clearLocalPetData'
])

function unavailableRepository() {
  const unavailable = () => Promise.resolve({
    ok: false,
    error: {
      code: 'RUNTIME_UNAVAILABLE',
      message: '当前环境暂时不能读取本机宠物资料。'
    }
  })
  return Object.fromEntries(PUBLIC_METHODS.map((method) => [method, unavailable]))
}

function getPetRepository() {
  if (singleton) return singleton
  const wxApi = typeof wx === 'undefined' ? null : wx
  const storage = createWxStorage(wxApi)
  singleton = storage ? createLocalPetRepository({ storage }) : unavailableRepository()
  return singleton
}

function registerPetRecord(eventId) {
  return getPetRepository().registerPetRecord(eventId)
}

function syncPetProgress(healthEvents) {
  return getPetRepository().syncPetProgress(healthEvents)
}

module.exports = {
  PUBLIC_METHODS,
  getPetRepository,
  registerPetRecord,
  syncPetProgress,
  unavailableRepository
}
