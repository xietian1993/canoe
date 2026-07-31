const CONSENT_VERSION = 'v1'

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function isSupportedConsentInput(value) {
  return isPlainObject(value)
    && typeof value.accepted === 'boolean'
    && value.version === CONSENT_VERSION
}

function isValidConsent(value) {
  return isSupportedConsentInput(value)
    && Number.isSafeInteger(value.updatedAt)
    && value.updatedAt >= 0
}

function isAcceptedConsent(value) {
  return isValidConsent(value) && value.accepted === true
}

module.exports = {
  CONSENT_VERSION,
  isAcceptedConsent,
  isSupportedConsentInput,
  isValidConsent
}
