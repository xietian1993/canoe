const crypto = require('crypto')

const CONSENT_VERSION = 'support-group-v3'
const STAGE_IDS = new Set([
  'check-waiting',
  'diagnosis-understanding',
  'treatment-planning',
  'preoperative-treatment',
  'surgery-recovery',
  'adjuvant-treatment',
  'long-term-recovery',
  'follow-up-life'
])
const STATUS_IDS = new Set(['share', 'together', 'encourage'])

function failure(code, message) {
  return { ok: false, error: { code, message } }
}

function normalizeText(value, maxLength) {
  if (value === undefined || value === null || value === '') return ''
  if (typeof value !== 'string') return null
  const normalized = value.trim().replace(/\s+/g, ' ')
  return Array.from(normalized).length <= maxLength ? normalized : null
}

function normalizeMatchKey(value) {
  return typeof value === 'string'
    ? value.trim().toLowerCase().replace(/[\s·•,，.。()（）\-—_/\\]/g, '')
    : ''
}

function validateMembership(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input) || !STAGE_IDS.has(input.stageId)) {
    return failure('INVALID_GROUP_STAGE', '请先确认当前治疗阶段。')
  }
  const alias = normalizeText(input.alias, 12)
  if (!alias || Array.from(alias).length < 2) return failure('INVALID_GROUP_ALIAS', '请填写 2—12 个字的群内识别名。')
  const location = normalizeText(input.location, 40)
  if (location === null) return failure('INVALID_GROUP_LOCATION', '请正确填写就诊地点。')
  const hospital = normalizeText(input.hospital, 40)
  if (hospital === null) return failure('INVALID_GROUP_HOSPITAL', '请正确填写就诊医院。')
  if (!STATUS_IDS.has(input.statusId)) return failure('INVALID_GROUP_STATUS', '请选择希望在小组里怎样出现。')
  if (input.displayConsent !== true) return failure('GROUP_DISPLAY_CONSENT_REQUIRED', '请先确认愿意让同阶段成员看到你。')
  const visibilityCity = input.visibilityCity === true
  const visibilityHospital = input.visibilityHospital === true
  if (visibilityCity && !location) return failure('GROUP_CITY_VISIBILITY_REQUIRES_LOCATION', '选择同城可见前，请先填写就诊城市。')
  if (visibilityHospital && !hospital) return failure('GROUP_HOSPITAL_VISIBILITY_REQUIRES_HOSPITAL', '选择同医院可见前，请先填写就诊医院。')
  return {
    ok: true,
    data: {
      stageId: input.stageId,
      alias,
      location,
      hospital,
      statusId: input.statusId,
      visibilityStage: true,
      visibilityCity,
      visibilityHospital,
      consentVersion: CONSENT_VERSION
    }
  }
}

function createPublicId() {
  return crypto.randomBytes(12).toString('hex')
}

function sanitizeSelf(doc) {
  if (!doc) return null
  return {
    stageId: doc.stageId,
    alias: doc.alias,
    location: doc.location || '',
    hospital: doc.hospital || '',
    statusId: doc.statusId,
    visibility: 'stage-group',
    visibilityCity: doc.visibilityCity === true,
    visibilityHospital: doc.visibilityHospital === true,
    consentVersion: doc.consentVersion,
    joinedAt: doc.joinedAt
  }
}

function sanitizeMatchedMember(doc, tier, includeLocation = tier === 'city') {
  return {
    id: doc.publicId,
    alias: doc.alias,
    statusId: doc.statusId,
    location: includeLocation ? (doc.location || '') : '',
    hospital: tier === 'hospital' ? (doc.hospital || '') : ''
  }
}

function buildMatches(self, candidates, limit = 20) {
  const matches = { sameHospital: [], sameCity: [], sameStage: [] }
  if (!self || !Array.isArray(candidates)) return matches
  const selfHospitalKey = self.visibilityHospital ? self.hospitalKey : ''
  const selfCityKey = self.visibilityCity ? self.cityKey : ''

  for (const candidate of candidates) {
    if (!candidate || candidate.active !== true || candidate.stageId !== self.stageId) continue
    if (candidate.publicId === self.publicId || candidate.consentVersion !== CONSENT_VERSION || candidate.visibilityStage !== true) continue
    if (selfHospitalKey && candidate.visibilityHospital === true && candidate.hospitalKey === selfHospitalKey) {
      const sharesSameCity = Boolean(selfCityKey)
        && candidate.visibilityCity === true
        && candidate.cityKey === selfCityKey
      if (matches.sameHospital.length < limit) {
        matches.sameHospital.push(sanitizeMatchedMember(candidate, 'hospital', sharesSameCity))
      }
      continue
    }
    if (selfCityKey && candidate.visibilityCity === true && candidate.cityKey === selfCityKey) {
      if (matches.sameCity.length < limit) matches.sameCity.push(sanitizeMatchedMember(candidate, 'city'))
      continue
    }
    if (matches.sameStage.length < limit) matches.sameStage.push(sanitizeMatchedMember(candidate, 'stage'))
  }
  return matches
}

module.exports = {
  CONSENT_VERSION,
  buildMatches,
  createPublicId,
  normalizeMatchKey,
  sanitizeSelf,
  validateMembership
}
