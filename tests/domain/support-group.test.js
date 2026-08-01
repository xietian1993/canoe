const test = require('node:test')
const assert = require('node:assert/strict')

const {
  SUPPORT_GROUP_CONSENT_VERSION,
  SUPPORT_STATUSES,
  isValidStoredSupportGroupMembership,
  normalizeGroupAlias,
  normalizeGroupHospital,
  normalizeGroupLocation,
  validateSupportGroupMembership
} = require('../../miniprogram/domain/support-group')

test('support group membership requires a canonical stage, recognizable alias and separate display consent', () => {
  const valid = validateSupportGroupMembership({
    stageId: 'surgery-recovery',
    alias: '  群里的小满  ',
    location: '  北京  ',
    hospital: ' 中国医学科学院肿瘤医院 ',
    statusId: SUPPORT_STATUSES[0].id,
    displayConsent: true,
    visibilityCity: true,
    visibilityHospital: true
  })

  assert.deepEqual(valid, {
    ok: true,
    data: {
      stageId: 'surgery-recovery',
      alias: '群里的小满',
      location: '北京',
      hospital: '中国医学科学院肿瘤医院',
      statusId: 'share',
      visibility: 'stage-group',
      visibilityCity: true,
      visibilityHospital: true,
      consentVersion: SUPPORT_GROUP_CONSENT_VERSION
    }
  })
  assert.equal(validateSupportGroupMembership(Object.assign({}, valid.data, { displayConsent: false })).error.code, 'GROUP_DISPLAY_CONSENT_REQUIRED')
  assert.equal(validateSupportGroupMembership(Object.assign({}, valid.data, { location: '', displayConsent: true, visibilityCity: true })).error.code, 'GROUP_CITY_VISIBILITY_REQUIRES_LOCATION')
  assert.equal(validateSupportGroupMembership(Object.assign({}, valid.data, { hospital: '', displayConsent: true, visibilityHospital: true })).error.code, 'GROUP_HOSPITAL_VISIBILITY_REQUIRES_HOSPITAL')
  assert.equal(validateSupportGroupMembership({ stageId: 'unknown', alias: '小满', statusId: 'share', displayConsent: true }).error.code, 'INVALID_GROUP_STAGE')
})

test('group aliases count Unicode characters and reject malformed stored membership', () => {
  assert.deepEqual(normalizeGroupAlias('  小 满  '), { ok: true, data: '小 满' })
  assert.equal(normalizeGroupAlias('我').ok, false)
  assert.equal(normalizeGroupAlias('🙂'.repeat(13)).ok, false)
  assert.deepEqual(normalizeGroupLocation('  上海  '), { ok: true, data: '上海' })
  assert.deepEqual(normalizeGroupHospital(''), { ok: true, data: '' })
  assert.equal(normalizeGroupHospital('医'.repeat(41)).error.code, 'INVALID_GROUP_HOSPITAL')

  assert.equal(isValidStoredSupportGroupMembership({
    stageId: 'surgery-recovery',
    alias: '群里的小满',
    location: '北京',
    hospital: '北京大学肿瘤医院',
    statusId: 'share',
    visibility: 'stage-group',
    visibilityCity: true,
    visibilityHospital: true,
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
  assert.equal(isValidStoredSupportGroupMembership({
    stageId: 'surgery-recovery',
    alias: '群里的小满',
    location: '北京',
    hospital: '北京大学肿瘤医院',
    statusId: 'share',
    visibility: 'stage-group',
    consentVersion: 'support-group-v2',
    joinedAt: 100
  }), true)
  assert.equal(isValidStoredSupportGroupMembership({
    stageId: 'surgery-recovery',
    alias: '群里的小满',
    location: '北京',
    hospital: '北京大学肿瘤医院',
    statusId: 'share',
    visibility: 'stage-group',
    consentVersion: 'support-group-v1',
    joinedAt: 100
  }), false)
  assert.equal(isValidStoredSupportGroupMembership({
    stageId: 'surgery-recovery',
    alias: '群里的小满',
    statusId: 'share',
    visibility: 'stage-group',
    consentVersion: 'support-group-v1',
    joinedAt: 100
  }), true)
})
