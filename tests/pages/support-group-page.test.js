const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  NATIONAL_CITY_GROUPS,
  buildCityPickerRange,
  buildMemberList,
  canEnterSupportGroup,
  createSupportGroupController,
  createSupportGroupPageDefinition,
  formatCareLocation
} = require('../../miniprogram/pages/support-group/support-group')

function validProfile(stageId = 'surgery-recovery') {
  return { stageId, consent: { accepted: true, version: 'v1', updatedAt: 1 } }
}

function repositoryWith(overrides = {}) {
  return Object.assign({
    supportGroupMode: 'local',
    getProfile: async () => ({ ok: true, data: validProfile() }),
    getSupportGroupMembership: async () => ({ ok: true, data: null }),
    listSupportGroupMembers: async () => ({ ok: true, data: { sameHospital: [], sameCity: [], sameStage: [] } }),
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

test('cloud group prefers same-hospital matches and exposes three scoped filters', async () => {
  const membership = {
    stageId: 'surgery-recovery',
    alias: '群里的小满',
    location: '上海市',
    hospital: '复旦大学附属肿瘤医院',
    statusId: 'share',
    visibility: 'stage-group',
    visibilityCity: true,
    visibilityHospital: true,
    consentVersion: 'support-group-v3',
    joinedAt: 10
  }
  const repository = repositoryWith({
    supportGroupMode: 'cloud',
    getSupportGroupMembership: async () => ({ ok: true, data: membership }),
    listSupportGroupMembers: async () => ({ ok: true, data: {
      sameHospital: [{ id: 'hospital-peer', alias: '同院伙伴', statusId: 'together', location: '上海市', hospital: '复旦大学附属肿瘤医院' }],
      sameCity: [{ id: 'city-peer', alias: '同城伙伴', statusId: 'encourage', location: '上海市', hospital: '' }],
      sameStage: [{ id: 'stage-peer', alias: '同阶段伙伴', statusId: 'share', location: '', hospital: '' }]
    } })
  })
  const result = await createSupportGroupController({ repository }).load()

  assert.equal(result.ok, true)
  assert.equal(result.data.syncMode, 'cloud')
  assert.equal(result.data.selectedMatchType, 'hospital')
  assert.deepEqual(result.data.matchCounts, { hospital: 1, city: 1, stage: 1 })
  assert.deepEqual(result.data.members.map((member) => member.alias), ['群里的小满', '同院伙伴'])
  assert.equal(result.data.members.some((member) => member.example), false)

  const definition = createSupportGroupPageDefinition()
  const page = {
    data: Object.assign({}, definition.data, {
      stage: result.data.stage,
      membership,
      matchGroups: result.data.matchGroups,
      members: result.data.members,
      selectedMatchType: 'hospital'
    }),
    setData(patch) { Object.assign(this.data, patch) }
  }
  definition.onMatchSelect.call(page, { currentTarget: { dataset: { matchType: 'city' } } })
  assert.deepEqual(page.data.members.map((member) => member.alias), ['群里的小满', '同城伙伴'])
})

test('future support group page remains isolated from the quick-release package', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/support-group/support-group.wxml'), 'utf8')
  const appConfig = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../miniprogram/app.json'), 'utf8'))

  for (const copy of [
    '普通微信小程序不能自动读取完整群成员名单',
    '本页只展示主动加入并愿意被看见的人',
    '当前为本机验证版',
    '平台示例 · 非真实病友',
    '加入当前阶段小组',
    '没有站内聊天入口',
    '就诊地点（可选）',
    '就诊医院（可选）',
    '不代表平台排名、推荐'
  ]) assert.match(source, new RegExp(copy))
  assert.match(source, /bindchange="onVisibilityChange"/)
  assert.match(source, /同医院可见（可选）/)
  assert.match(source, /同城可见（可选）/)
  assert.match(source, /同阶段可见（必选）/)
  assert.match(source, /bindtap="onMatchSelect"/)
  assert.match(source, /<picker[^>]*mode="multiSelector"[^>]*bindchange="onLocationPick"/)
  assert.match(source, /bindcolumnchange="onLocationColumnChange"/)
  assert.match(source, /bindtap="onChooseHospital"/)
  assert.match(source, /bindinput="onLocationInput"/)
  assert.match(source, /bindinput="onHospitalInput"/)
  assert.doesNotMatch(source, /<textarea\b|添加微信/)
  assert.equal(appConfig.pages.includes('pages/support-group/support-group'), false)
  assert.equal(Object.hasOwn(appConfig, 'requiredPrivateInfos'), false)
  assert.equal(Object.hasOwn(appConfig, 'permission'), false)
})

test('nationwide province and city picker fills an editable care location', () => {
  assert.equal(NATIONAL_CITY_GROUPS.length, 34)
  assert.ok(NATIONAL_CITY_GROUPS.reduce((sum, group) => sum + group.cities.length, 0) >= 370)
  const guangdongIndex = NATIONAL_CITY_GROUPS.findIndex((item) => item.province === '广东省')
  const guangzhouIndex = NATIONAL_CITY_GROUPS[guangdongIndex].cities.indexOf('广州市')
  const definition = createSupportGroupPageDefinition()
  const page = {
    data: Object.assign({}, definition.data, {
      form: Object.assign({}, definition.data.form),
      locationPickerRange: buildCityPickerRange(0),
      locationPickerValue: [0, 0]
    }),
    setData(patch) { Object.assign(this.data, patch) }
  }

  definition.onLocationColumnChange.call(page, { detail: { column: 0, value: guangdongIndex } })
  assert.deepEqual(page.data.locationPickerRange, buildCityPickerRange(guangdongIndex))
  definition.onLocationPick.call(page, { detail: { value: [guangdongIndex, guangzhouIndex] } })
  assert.equal(page.data.form.location, formatCareLocation('广东省', '广州市'))

  definition.onLocationInput.call(page, { detail: { value: '广东佛山' } })
  assert.equal(page.data.form.location, '广东佛山')
  definition.onHospitalInput.call(page, { detail: { value: '我实际就诊的医院' } })
  assert.equal(page.data.form.hospital, '我实际就诊的医院')
  definition.onVisibilityChange.call(page, { detail: { value: ['stage', 'city', 'hospital'] } })
  assert.equal(page.data.form.displayConsent, true)
  assert.equal(page.data.form.visibilityCity, true)
  assert.equal(page.data.form.visibilityHospital, true)
})

test('hospital map search stores only the selected name and not coordinates', async () => {
  const definition = createSupportGroupPageDefinition({
    chooseHospital: async () => ({
      name: '测试市人民医院',
      address: '测试地址',
      latitude: 30.1,
      longitude: 120.2
    })
  })
  const page = {
    data: Object.assign({}, definition.data, { form: Object.assign({}, definition.data.form) }),
    setData(patch) { Object.assign(this.data, patch) }
  }

  await definition.onChooseHospital.call(page)

  assert.equal(page.data.form.hospital, '测试市人民医院')
  assert.equal(Object.hasOwn(page.data.form, 'latitude'), false)
  assert.equal(Object.hasOwn(page.data.form, 'longitude'), false)
  assert.match(page.data.notice, /地图坐标不会保存/)
})

test('returning from the hospital map keeps the selected hospital draft', async () => {
  let resolveHospital
  let reloadCount = 0
  const definition = createSupportGroupPageDefinition({
    chooseHospital: () => new Promise((resolve) => { resolveHospital = resolve })
  })
  const page = {
    data: Object.assign({}, definition.data, { form: Object.assign({}, definition.data.form) }),
    setData(patch) { Object.assign(this.data, patch) },
    loadGroup() { reloadCount += 1 }
  }

  const choosing = definition.onChooseHospital.call(page)
  definition.onHide.call(page)
  resolveHospital({ name: '复旦大学附属肿瘤医院', address: '上海市徐汇区东安路270号' })
  await choosing
  definition.onShow.call(page)

  assert.equal(reloadCount, 0)
  assert.equal(page.data.form.hospital, '复旦大学附属肿瘤医院')
  assert.equal(page.data.isChoosingHospital, false)

  definition.onShow.call(page)
  assert.equal(reloadCount, 1)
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
  assert.equal(page.data.form.visibilityCity, false)
  assert.equal(page.data.form.visibilityHospital, false)
})
