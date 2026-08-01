const test = require('node:test')
const assert = require('node:assert/strict')

const {
  SUPPORT_GROUP_CONSENT_VERSION,
  SUPPORT_STATUSES,
  isValidStoredSupportGroupMembership,
  normalizeGroupAlias,
  validateSupportGroupMembership
} = require('../../miniprogram/domain/support-group')

test('support group membership requires a canonical stage, recognizable alias and separate display consent', () => {
  const valid = validateSupportGroupMembership({
    stageId: 'surgery-recovery',
    alias: '  群里的小满  ',
    statusId: SUPPORT_STATUSES[0].id,
    displayConsent: true
  })

  assert.deepEqual(valid, {
    ok: true,
    data: {
      stageId: 'surgery-recovery',
      alias: '群里的小满',
      statusId: 'share',
      visibility: 'stage-group',
      consentVersion: SUPPORT_GROUP_CONSENT_VERSION
    }
  })
  assert.equal(validateSupportGroupMembership(Object.assign({}, valid.data, { displayConsent: false })).error.code, 'GROUP_DISPLAY_CONSENT_REQUIRED')
  assert.equal(validateSupportGroupMembership({ stageId: 'unknown', alias: '小满', statusId: 'share', displayConsent: true }).error.code, 'INVALID_GROUP_STAGE')
})

test('group aliases count Unicode characters and reject malformed stored membership', () => {
  assert.deepEqual(normalizeGroupAlias('  小 满  '), { ok: true, data: '小 满' })
  assert.equal(normalizeGroupAlias('我').ok, false)
  assert.equal(normalizeGroupAlias('🙂'.repeat(13)).ok, false)

  assert.equal(isValidStoredSupportGroupMembership({
    stageId: 'surgery-recovery',
    alias: '群里的小满',
    statusId: 'share',
    visibility: 'stage-group',
    consentVersion: SUPPORT_GROUP_CONSENT_VERSION,
    joinedAt: 100
  }), true)
  assert.equal(isValidStoredSupportGroupMembership({
    stageId: 'surgery-recovery',
    alias: '群里的小满',
    statusId: 'share',
    visibility: 'private',
    consentVersion: SUPPORT_GROUP_CONSENT_VERSION,
    joinedAt: 100
  }), false)
})
