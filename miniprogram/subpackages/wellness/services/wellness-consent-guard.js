const { isAcceptedConsent } = require('../../../domain/consent')
const { getJourneyRepository } = require('../../../repositories/journey-repository')

const ONBOARDING_ROUTE = '/pages/onboarding/onboarding'

function failure() {
  return {
    ok: false,
    error: {
      code: 'WELLNESS_CONSENT_REQUIRED',
      message: '请先完成本机隐私确认，再使用日常健康记录。'
    },
    redirectToOnboarding: true
  }
}

function defaultReLaunch(options) {
  try {
    if (typeof wx !== 'undefined' && typeof wx.reLaunch === 'function') wx.reLaunch(options)
  } catch {}
}

function createWellnessConsentGuard(options = {}) {
  const getJourney = typeof options.getJourneyRepository === 'function'
    ? options.getJourneyRepository
    : getJourneyRepository
  const reLaunch = typeof options.reLaunch === 'function' ? options.reLaunch : defaultReLaunch

  return async function requireWellnessConsent() {
    let result
    try {
      const repository = getJourney()
      if (!repository || typeof repository.getProfile !== 'function') throw new Error('Journey repository unavailable')
      result = await repository.getProfile()
    } catch {
      result = null
    }
    if (result?.ok === true && result.data && isAcceptedConsent(result.data.consent)) {
      return { ok: true, data: result.data }
    }
    try { reLaunch({ url: ONBOARDING_ROUTE }) } catch {}
    return failure()
  }
}

module.exports = { ONBOARDING_ROUTE, createWellnessConsentGuard }
