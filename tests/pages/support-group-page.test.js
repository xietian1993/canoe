const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  CARE_LOCATIONS,
  buildHospitalOptions,
  buildMemberList,
  canEnterSupportGroup,
  createSupportGroupController,
  createSupportGroupPageDefinition
} = require('../../miniprogram/pages/support-group/support-group')

function validProfile(stageId = 'surgery-recovery') {
  return { stageId, consent: { accepted: true, version: 'v1', updatedAt: 1 } }
}

function repositoryWith(overrides = {}) {
  return Object.assign({
    getProfile: async () => ({ ok: true, data: validProfile() }),
    getSupportGroupMembership: async () => ({ ok: true, data: null }),
    saveSupportGroupMembership: async (input) => ({ ok: true, data: Object.assign({ joinedAt: 10 }, input) }),
    leaveSupportGroupMembership: async () => ({ ok: true, data: null })
  }, overrides)
}

test('support group only opens for a consented canonical treatment stage', () => {
  assert.equal(canEnterSupportGroup(validProfile()), true)
  assert.equal(canEnterSupportGroup({ stageId: 'unknown', consent: validProfile().consent }), false)
  assert.equal(canEnterSupportGroup({ stageId: 'surgery-recovery', consent: null }), false)
})

test('group controller scopes membership and every example to the current stage', async () => {
  const membership = {
    stageId: 'surgery-recovery',
    alias: '群里的小满',
    location: '上海',
    hospital: '复旦大学附属肿瘤医院',
    statusId: 'share',
    visibility: 'stage-group',
    consentVersion: 'support-group-v2',
    joinedAt: 10
  }
  const result = await createSupportGroupController({
    repository: repositoryWith({ getSupportGroupMembership: async () => ({ ok: true, data: membership }) })
  }).load()

  assert.equal(result.ok, true)
  assert.equal(result.data.membership.alias, membership.alias)
  assert.equal(result.data.members[0].self, true)
  assert.equal(result.data.members[0].carePlaceLabel, '上海 · 复旦大学附属肿瘤医院')
  assert.equal(result.data.members.slice(1).every((member) => member.example), true)
  assert.equal(result.data.members.every((member) => member.stageLabel === '手术与恢复'), true)
})

test('a membership from an old stage is not shown in the current stage list', async () => {
  const controller = createSupportGroupController({
    repository: repositoryWith({
      getSupportGroupMembership: async () => ({ ok: true, data: {
        stageId: 'check-waiting', alias: '旧阶段名字', statusId: 'share', joinedAt: 1
      } })
    })
  })
  const result = await controller.load()

  assert.equal(result.data.membership, null)
  assert.equal(result.data.members.some((member) => member.self), false)
  assert.deepEqual(result.data.members, buildMemberList(result.data.stage, null))
})

test('support group page discloses capability, local-only and synthetic-member boundaries', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/support-group/support-group.wxml'), 'utf8')

  for (const copy of [
    '普通微信小程序不能自动读取完整群成员名单',
    '本页只展示主动加入并愿意被看见的人',
    '当前为本机验证版',
    '平台示例 · 非真实病友',
    '加入当前阶段小组',
    '没有站内聊天入口',
    '就诊地点（可选）',
    '就诊医院（可选）',
    '不代表平台排名或推荐'
  ]) assert.match(source, new RegExp(copy))
  assert.match(source, /bindchange="onConsentChange"/)
  assert.match(source, /<picker[^>]*bindchange="onLocationPick"/)
  assert.match(source, /<picker[^>]*bindchange="onHospitalPick"/)
  assert.match(source, /bindinput="onLocationInput"/)
  assert.match(source, /bindinput="onHospitalInput"/)
  assert.doesNotMatch(source, /<textarea\b|添加微信/)
})

test('location and hospital suggestions fill editable group fields', () => {
  const definition = createSupportGroupPageDefinition()
  const page = {
    data: Object.assign({}, definition.data, {
      form: Object.assign({}, definition.data.form),
      locationOptions: CARE_LOCATIONS,
      hospitalOptions: []
    }),
    setData(patch) { Object.assign(this.data, patch) }
  }

  definition.onLocationPick.call(page, { detail: { value: '0' } })
  assert.equal(page.data.form.location, '北京')
  assert.deepEqual(page.data.hospitalOptions, buildHospitalOptions('北京'))

  definition.onHospitalPick.call(page, { detail: { value: '1' } })
  assert.equal(page.data.form.hospital, '北京大学肿瘤医院')

  definition.onLocationInput.call(page, { detail: { value: '广州' } })
  assert.deepEqual(page.data.hospitalOptions, buildHospitalOptions('广州'))
  definition.onHospitalInput.call(page, { detail: { value: '我实际就诊的医院' } })
  assert.equal(page.data.form.hospital, '我实际就诊的医院')
})

test('legacy group membership must renew consent before saving care-place details', async () => {
  const legacyMembership = {
    stageId: 'surgery-recovery',
    alias: '群里的小满',
    statusId: 'share',
    visibility: 'stage-group',
    consentVersion: 'support-group-v1',
    joinedAt: 10
  }
  const definition = createSupportGroupPageDefinition({
    getRepository: () => repositoryWith({
      getSupportGroupMembership: async () => ({ ok: true, data: legacyMembership })
    })
  })
  const page = {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }

  await definition.loadGroup.call(page)

  assert.equal(page.data.membership.alias, '群里的小满')
  assert.equal(page.data.form.displayConsent, false)
  assert.equal(page.data.form.location, '')
  assert.equal(page.data.form.hospital, '')
})
