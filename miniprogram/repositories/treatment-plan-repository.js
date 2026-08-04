const { createWxStorage } = require('../services/storage')
const { createLocalTreatmentPlanRepository } = require('./local-treatment-plan-repository')

let singleton

const PUBLIC_METHODS = Object.freeze([
  'createPlan', 'getPlan', 'listPlans', 'getPendingPlanRecovery', 'repairPlanWrite',
  'previewPlanUpdate', 'updatePlan', 'setPlanStatus',
  'listOccurrences', 'getOccurrence', 'rescheduleOccurrence', 'setOccurrenceState',
  'completeOccurrence', 'reconcileCompletedEvents', 'getCelebrationState', 'markCelebrated',
  'clearLocalTreatmentPlanData'
])

function unavailableRepository() {
  const unavailable = () => Promise.resolve({
    ok: false,
    error: { code: 'RUNTIME_UNAVAILABLE', message: '当前环境暂时不能读取本机治疗方案。' }
  })
  return Object.fromEntries(PUBLIC_METHODS.map((method) => [method, unavailable]))
}

function getTreatmentPlanRepository() {
  if (singleton) return singleton
  const wxApi = typeof wx === 'undefined' ? null : wx
  const storage = createWxStorage(wxApi)
  singleton = storage ? createLocalTreatmentPlanRepository({ storage }) : unavailableRepository()
  return singleton
}

module.exports = { PUBLIC_METHODS, getTreatmentPlanRepository, unavailableRepository }
