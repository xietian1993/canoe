const { createWxStorage } = require('../services/storage')
const { createLocalHealthEventRepository } = require('./local-health-event-repository')

let singleton

const PUBLIC_METHODS = Object.freeze([
  'createHealthEvent',
  'getHealthEvent',
  'restoreHealthEvent',
  'listHealthEvents',
  'updateHealthEvent',
  'softDeleteHealthEvent',
  'migrateLegacyJourneyRecords',
  'listRecentCatalogItems',
  'markCatalogItemUsed',
  'clearLocalHealthEventData'
])

function unavailableRepository() {
  const unavailable = () => Promise.resolve({
    ok: false,
    error: {
      code: 'RUNTIME_UNAVAILABLE',
      message: '当前环境暂时不能读取本机治疗记录。'
    }
  })
  return Object.fromEntries(PUBLIC_METHODS.map((method) => [method, unavailable]))
}

function getHealthEventRepository() {
  if (singleton) return singleton
  const wxApi = typeof wx === 'undefined' ? null : wx
  const storage = createWxStorage(wxApi)
  singleton = storage ? createLocalHealthEventRepository({ storage }) : unavailableRepository()
  return singleton
}

module.exports = {
  PUBLIC_METHODS,
  getHealthEventRepository,
  unavailableRepository
}
