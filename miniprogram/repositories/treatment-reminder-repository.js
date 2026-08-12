const { createWxStorage } = require('../services/storage')
const { createLocalTreatmentReminderRepository } = require('./local-treatment-reminder-repository')

let singleton

const PUBLIC_METHODS = Object.freeze([
  'createReminder',
  'createRemindersBatch',
  'getReminder',
  'listReminders',
  'updateReminder',
  'updateReminderAndAppend',
  'cancelReminder',
  'completeReminder',
  'getDeviceMeta',
  'saveDeviceMeta',
  'clearLocalReminderData'
])

function unavailableRepository() {
  const unavailable = () => Promise.resolve({
    ok: false,
    error: {
      code: 'RUNTIME_UNAVAILABLE',
      message: '当前环境暂时不能读取本机治疗提醒。'
    }
  })
  return Object.fromEntries(PUBLIC_METHODS.map((method) => [method, unavailable]))
}

function getTreatmentReminderRepository() {
  if (singleton) return singleton
  const wxApi = typeof wx === 'undefined' ? null : wx
  const storage = createWxStorage(wxApi)
  singleton = storage ? createLocalTreatmentReminderRepository({ storage }) : unavailableRepository()
  return singleton
}

module.exports = {
  PUBLIC_METHODS,
  getTreatmentReminderRepository,
  unavailableRepository
}
