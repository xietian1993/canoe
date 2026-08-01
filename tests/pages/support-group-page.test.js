const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  buildMemberList,
  canEnterSupportGroup,
  createSupportGroupController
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
    statusId: 'share',
    visibility: 'stage-group',
    consentVersion: 'support-group-v1',
    joinedAt: 10
  }
  const result = await createSupportGroupController({
    repository: repositoryWith({ getSupportGroupMembership: async () => ({ ok: true, data: membership }) })
  }).load()

  assert.equal(result.ok, true)
  assert.equal(result.data.membership.alias, membership.alias)
  assert.equal(result.data.members[0].self, true)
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
    '没有站内聊天入口'
  ]) assert.match(source, new RegExp(copy))
  assert.match(source, /bindchange="onConsentChange"/)
  assert.doesNotMatch(source, /<textarea\b|添加微信/)
})
