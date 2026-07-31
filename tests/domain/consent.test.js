const test = require('node:test')
const assert = require('node:assert/strict')

const {
  CONSENT_VERSION,
  isAcceptedConsent,
  isValidConsent
} = require('../../miniprogram/domain/consent')

test('canonical v1 consent accepts only complete safe records', () => {
  assert.equal(CONSENT_VERSION, 'v1')
  assert.equal(isValidConsent({ accepted: true, version: 'v1', updatedAt: 0 }), true)
  assert.equal(isValidConsent({ accepted: false, version: 'v1', updatedAt: 1 }), true)
  assert.equal(isAcceptedConsent({ accepted: true, version: 'v1', updatedAt: 1 }), true)
  assert.equal(isAcceptedConsent({ accepted: false, version: 'v1', updatedAt: 1 }), false)
})

test('unknown versions and unsafe timestamps can never become accepted consent', () => {
  for (const consent of [
    { accepted: true, version: '', updatedAt: 1 },
    { accepted: true, version: '2026-08-01', updatedAt: 1 },
    { accepted: true, version: 'v2', updatedAt: 1 },
    { accepted: true, version: 'v1', updatedAt: Number.NaN },
    { accepted: true, version: 'v1', updatedAt: Number.POSITIVE_INFINITY },
    { accepted: true, version: 'v1', updatedAt: -1 },
    { accepted: true, version: 'v1', updatedAt: 1.5 }
  ]) {
    assert.equal(isValidConsent(consent), false)
    assert.equal(isAcceptedConsent(consent), false)
  }
})
