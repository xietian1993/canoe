const cloud = require('wx-server-sdk')
const {
  buildMatches,
  createPublicId,
  normalizeMatchKey,
  sanitizeSelf,
  validateMembership
} = require('./domain')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const members = db.collection('support_group_memberships')

function success(data) {
  return { ok: true, data }
}

function failure(code, message) {
  return { ok: false, error: { code, message } }
}

async function readSelf(openid) {
  const result = await members.where({ _id: openid }).limit(1).get()
  const rows = result && Array.isArray(result.data) ? result.data : []
  return rows[0] || null
}

async function listStageMembers(stageId) {
  const output = []
  const pageSize = 100
  for (let offset = 0; offset < 500; offset += pageSize) {
    const result = await members.where({ stageId, active: true }).skip(offset).limit(pageSize).get()
    const page = result && Array.isArray(result.data) ? result.data : []
    output.push(...page)
    if (page.length < pageSize) break
  }
  return output.sort((left, right) => (right.updatedAt || 0) - (left.updatedAt || 0))
}

async function saveMembership(openid, input) {
  const validation = validateMembership(input)
  if (!validation.ok) return validation
  const previous = await readSelf(openid)
  const timestamp = Date.now()
  const data = validation.data
  const stored = {
    publicId: previous && previous.stageId === data.stageId && previous.publicId
      ? previous.publicId
      : createPublicId(),
    stageId: data.stageId,
    alias: data.alias,
    statusId: data.statusId,
    visibilityStage: true,
    visibilityCity: data.visibilityCity,
    visibilityHospital: data.visibilityHospital,
    location: data.visibilityCity ? data.location : '',
    cityKey: data.visibilityCity ? normalizeMatchKey(data.location) : '',
    hospital: data.visibilityHospital ? data.hospital : '',
    hospitalKey: data.visibilityHospital ? normalizeMatchKey(data.hospital) : '',
    consentVersion: data.consentVersion,
    consentAt: timestamp,
    joinedAt: previous && previous.stageId === data.stageId && Number.isSafeInteger(previous.joinedAt)
      ? previous.joinedAt
      : timestamp,
    updatedAt: timestamp,
    active: true
  }
  await members.doc(openid).set({ data: stored })
  return success(sanitizeSelf(stored))
}

exports.main = async (event) => {
  const context = cloud.getWXContext()
  const openid = context && context.OPENID
  if (!openid) return failure('IDENTITY_UNAVAILABLE', '暂时无法确认微信身份，请稍后再试。')
  const action = event && event.action
  try {
    if (action === 'getSelf') return success(sanitizeSelf(await readSelf(openid)))
    if (action === 'save') return saveMembership(openid, event.membership)
    if (action === 'leave') {
      await members.doc(openid).remove()
      if (await readSelf(openid)) {
        return failure('GROUP_LEAVE_NOT_CONFIRMED', '暂时没能确认名单资料已删除，请稍后重试。')
      }
      return success(null)
    }
    if (action === 'list') {
      const self = await readSelf(openid)
      if (!self || self.active !== true) return success({ sameHospital: [], sameCity: [], sameStage: [] })
      return success(buildMatches(self, await listStageMembers(self.stageId)))
    }
    return failure('INVALID_ACTION', '暂时无法处理这次小组操作。')
  } catch (error) {
    return failure('CLOUD_OPERATION_FAILED', '云端小组暂时繁忙，请稍后再试。')
  }
}
