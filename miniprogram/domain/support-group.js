const { STAGES } = require('./stages')

const SUPPORT_GROUP_CONSENT_VERSION = 'support-group-v3'
const PREVIOUS_SUPPORT_GROUP_CONSENT_VERSION = 'support-group-v2'
const LEGACY_SUPPORT_GROUP_CONSENT_VERSION = 'support-group-v1'
const MAX_GROUP_ALIAS_LENGTH = 12
const MAX_GROUP_LOCATION_LENGTH = 40
const MAX_GROUP_HOSPITAL_LENGTH = 40
const SUPPORT_STATUSES = Object.freeze([
  Object.freeze({ id: 'share', label: '愿意分享一点经验' }),
  Object.freeze({ id: 'together', label: '想找同阶段伙伴' }),
  Object.freeze({ id: 'encourage', label: '愿意互相打气' })
])

function failure(code, message) {
  return { ok: false, error: { code, message } }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function normalizeGroupAlias(value) {
  if (typeof value !== 'string') return failure('INVALID_GROUP_ALIAS', '请填写群内识别名。')
  const alias = value.trim().replace(/\s+/g, ' ')
  const length = Array.from(alias).length
  if (length < 2 || length > MAX_GROUP_ALIAS_LENGTH) {
    return failure('INVALID_GROUP_ALIAS', `群内识别名请填写 2—${MAX_GROUP_ALIAS_LENGTH} 个字。`)
  }
  return { ok: true, data: alias }
}

function normalizeOptionalGroupField(value, fieldName, maxLength, code) {
  if (value === undefined || value === null || value === '') return { ok: true, data: '' }
  if (typeof value !== 'string') return failure(code, `请正确填写${fieldName}。`)
  const normalized = value.trim().replace(/\s+/g, ' ')
  if (Array.from(normalized).length > maxLength) {
    return failure(code, `${fieldName}请控制在 ${maxLength} 个字以内。`)
  }
  return { ok: true, data: normalized }
}

function normalizeGroupLocation(value) {
  return normalizeOptionalGroupField(value, '就诊地点', MAX_GROUP_LOCATION_LENGTH, 'INVALID_GROUP_LOCATION')
}

function normalizeGroupHospital(value) {
  return normalizeOptionalGroupField(value, '就诊医院', MAX_GROUP_HOSPITAL_LENGTH, 'INVALID_GROUP_HOSPITAL')
}

function isSupportedStage(stageId) {
  return STAGES.some((stage) => stage.id === stageId)
}

function isSupportedStatus(statusId) {
  return SUPPORT_STATUSES.some((status) => status.id === statusId)
}

function validateSupportGroupMembership(input) {
  if (!isPlainObject(input) || !isSupportedStage(input.stageId)) {
    return failure('INVALID_GROUP_STAGE', '请先确认当前治疗阶段。')
  }
  const aliasResult = normalizeGroupAlias(input.alias)
  if (!aliasResult.ok) return aliasResult
  const locationResult = normalizeGroupLocation(input.location)
  if (!locationResult.ok) return locationResult
  const hospitalResult = normalizeGroupHospital(input.hospital)
  if (!hospitalResult.ok) return hospitalResult
  if (!isSupportedStatus(input.statusId)) {
    return failure('INVALID_GROUP_STATUS', '请选择希望在小组里怎样出现。')
  }
  if (input.displayConsent !== true) {
    return failure('GROUP_DISPLAY_CONSENT_REQUIRED', '请先确认愿意让同阶段成员看到你。')
  }
  const visibilityCity = input.visibilityCity === true
  const visibilityHospital = input.visibilityHospital === true
  if (visibilityCity && !locationResult.data) {
    return failure('GROUP_CITY_VISIBILITY_REQUIRES_LOCATION', '选择同城可见前，请先填写就诊城市。')
  }
  if (visibilityHospital && !hospitalResult.data) {
    return failure('GROUP_HOSPITAL_VISIBILITY_REQUIRES_HOSPITAL', '选择同医院可见前，请先填写就诊医院。')
  }
  return {
    ok: true,
    data: {
      stageId: input.stageId,
      alias: aliasResult.data,
      location: locationResult.data,
      hospital: hospitalResult.data,
      statusId: input.statusId,
      visibility: 'stage-group',
      visibilityCity,
      visibilityHospital,
      consentVersion: SUPPORT_GROUP_CONSENT_VERSION
    }
  }
}

function isValidStoredSupportGroupMembership(value) {
  if (!isPlainObject(value) || !Number.isSafeInteger(value.joinedAt) || value.joinedAt < 0) return false
  const currentConsent = value.consentVersion === SUPPORT_GROUP_CONSENT_VERSION
  const previousConsent = value.consentVersion === PREVIOUS_SUPPORT_GROUP_CONSENT_VERSION
    && value.visibilityCity === undefined
    && value.visibilityHospital === undefined
  const legacyConsent = value.consentVersion === LEGACY_SUPPORT_GROUP_CONSENT_VERSION
    && (value.location === undefined || value.location === '')
    && (value.hospital === undefined || value.hospital === '')
  const validation = validateSupportGroupMembership({
    stageId: value.stageId,
    alias: value.alias,
    location: value.location,
    hospital: value.hospital,
    statusId: value.statusId,
    displayConsent: currentConsent || previousConsent || legacyConsent,
    visibilityCity: currentConsent && value.visibilityCity === true,
    visibilityHospital: currentConsent && value.visibilityHospital === true
  })
  return validation.ok
    && value.visibility === validation.data.visibility
    && value.alias === validation.data.alias
    && (value.location || '') === validation.data.location
    && (value.hospital || '') === validation.data.hospital
    && (!currentConsent || value.visibilityCity === validation.data.visibilityCity)
    && (!currentConsent || value.visibilityHospital === validation.data.visibilityHospital)
}

function getSupportStatus(statusId) {
  return SUPPORT_STATUSES.find((status) => status.id === statusId) || null
}

module.exports = {
  MAX_GROUP_ALIAS_LENGTH,
  MAX_GROUP_HOSPITAL_LENGTH,
  MAX_GROUP_LOCATION_LENGTH,
  SUPPORT_GROUP_CONSENT_VERSION,
  SUPPORT_STATUSES,
  getSupportStatus,
  isValidStoredSupportGroupMembership,
  normalizeGroupAlias,
  normalizeGroupHospital,
  normalizeGroupLocation,
  validateSupportGroupMembership
}
