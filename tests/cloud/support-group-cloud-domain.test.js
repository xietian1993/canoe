const test = require('node:test')
const assert = require('node:assert/strict')

const {
  CONSENT_VERSION,
  buildMatches,
  normalizeMatchKey,
  validateMembership
} = require('../../cloudfunctions/support-group/domain')

function member(overrides = {}) {
  return Object.assign({
    publicId: 'member-default',
    active: true,
    stageId: 'surgery-recovery',
    alias: '默认成员',
    statusId: 'share',
    visibilityStage: true,
    visibilityCity: true,
    visibilityHospital: true,
    cityKey: normalizeMatchKey('上海市'),
    hospitalKey: normalizeMatchKey('复旦大学附属肿瘤医院'),
    location: '上海市',
    hospital: '复旦大学附属肿瘤医院',
    consentVersion: CONSENT_VERSION
  }, overrides)
}

test('cloud membership validation requires separate city and hospital visibility choices', () => {
  const valid = validateMembership({
    stageId: 'surgery-recovery',
    alias: '群里的小满',
    location: '上海市',
    hospital: '复旦大学附属肿瘤医院',
    statusId: 'share',
    displayConsent: true,
    visibilityCity: true,
    visibilityHospital: true
  })
  assert.equal(valid.ok, true)
  assert.equal(valid.data.consentVersion, CONSENT_VERSION)
  assert.equal(validateMembership(Object.assign({}, valid.data, { location: '', visibilityCity: true, displayConsent: true })).error.code, 'GROUP_CITY_VISIBILITY_REQUIRES_LOCATION')
  assert.equal(validateMembership(Object.assign({}, valid.data, { hospital: '', visibilityHospital: true, displayConsent: true })).error.code, 'GROUP_HOSPITAL_VISIBILITY_REQUIRES_HOSPITAL')
})

test('cloud matcher deduplicates tiers and reveals location only within its consented scope', () => {
  const self = member({ publicId: 'self' })
  const matches = buildMatches(self, [
    self,
    member({ publicId: 'hospital', alias: '同院成员' }),
    member({ publicId: 'city', alias: '同城成员', hospitalKey: normalizeMatchKey('上海市第一人民医院'), hospital: '上海市第一人民医院' }),
    member({ publicId: 'stage', alias: '同阶段成员', cityKey: normalizeMatchKey('北京市'), location: '北京市', hospitalKey: normalizeMatchKey('北京肿瘤医院'), hospital: '北京肿瘤医院' }),
    member({ publicId: 'old-consent', consentVersion: 'support-group-v2' }),
    member({ publicId: 'other-stage', stageId: 'long-term-recovery' })
  ])

  assert.deepEqual(matches.sameHospital.map((item) => item.alias), ['同院成员'])
  assert.equal(matches.sameHospital[0].hospital, '复旦大学附属肿瘤医院')
  assert.deepEqual(matches.sameCity.map((item) => item.alias), ['同城成员'])
  assert.equal(matches.sameCity[0].hospital, '')
  assert.deepEqual(matches.sameStage.map((item) => item.alias), ['同阶段成员'])
  assert.equal(matches.sameStage[0].location, '')
  assert.equal(matches.sameStage[0].hospital, '')
})

test('same-hospital matching does not reveal city unless both members consent to the same-city scope', () => {
  const self = member({ publicId: 'self', visibilityCity: false, cityKey: '' })
  const candidate = member({ publicId: 'hospital', alias: '同院成员' })
  const withoutCityConsent = buildMatches(self, [candidate])

  assert.equal(withoutCityConsent.sameHospital[0].hospital, '复旦大学附属肿瘤医院')
  assert.equal(withoutCityConsent.sameHospital[0].location, '')

  const withCityConsent = buildMatches(member({ publicId: 'self' }), [candidate])
  assert.equal(withCityConsent.sameHospital[0].location, '上海市')
})
