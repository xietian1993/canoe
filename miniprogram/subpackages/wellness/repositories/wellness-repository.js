const { createWxStorage } = require('../../../services/storage')
const { createLocalWellnessRepository } = require('./local-wellness-repository')

let singleton

const PUBLIC_METHODS = Object.freeze([
  'listSleepSessions', 'getSleepSession', 'createSleepSession', 'updateSleepSession', 'deleteSleepSession',
  'listWeightRecords', 'getWeightRecord', 'upsertWeightRecord',
  'getPreferences', 'savePreferences', 'updatePreferredWeightUnit', 'clearLocalWellnessData'
])

function unavailableRepository() {
  const unavailable = () => Promise.resolve({
    ok: false,
    error: {
      code: 'RUNTIME_UNAVAILABLE',
      message: '当前环境暂时不能读取本机健康记录。'
    }
  })
  return Object.fromEntries(PUBLIC_METHODS.map((method) => [method, unavailable]))
}

function getWellnessRepository() {
  if (singleton) return singleton
  const wxApi = typeof wx === 'undefined' ? null : wx
  const storage = createWxStorage(wxApi)
  singleton = storage ? createLocalWellnessRepository({ storage }) : unavailableRepository()
  return singleton
}

module.exports = {
  PUBLIC_METHODS,
  getWellnessRepository,
  unavailableRepository
}
