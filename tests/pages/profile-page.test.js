const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  createProfileController,
  createProfilePageDefinition,
  resolveVersion
} = require('../../miniprogram/pages/profile/profile')

function completeProfile() {
  return {
    stageId: 'surgery-recovery',
    consent: { accepted: true, version: 'v1', updatedAt: 1 }
  }
}

test('profile controller loads the current stage while legacy membership remains optional', async () => {
  const result = await createProfileController({
    repository: {
      getProfile: async () => ({ ok: true, data: completeProfile() }),
      getSupportGroupMembership: async () => ({ ok: false, error: { message: '旧名单不可用' } })
    }
  }).load()

  assert.equal(result.ok, true)
  assert.equal(result.data.stage.label, '手术与恢复')
  assert.equal(result.data.legacyMembership, null)
  assert.equal(result.data.serviceNotice, '旧名单不可用')
})

test('profile stays available in daily awareness mode without requiring a treatment stage', async () => {
  const result = await createProfileController({
    repository: {
      getProfile: async () => ({ ok: true, data: { stageId: null, consent: { accepted: true, version: 'v1', updatedAt: 1 } } }),
      getExperienceMode: async () => ({ ok: true, data: 'awareness' })
    }
  }).load()

  assert.equal(result.ok, true)
  assert.equal(result.data.redirectToOnboarding, false)
  assert.equal(result.data.mode, 'awareness')
  assert.equal(result.data.stage, null)
})

test('profile page exposes the complete minimum account and data-rights surface', () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../miniprogram/pages/profile/profile.wxml'),
    'utf8'
  )

  for (const copy of [
    '我的阶段与数据',
    '当前阶段',
    '隐私与数据说明',
    '清除本机数据',
    '退出名单',
    '联系我们',
    '版本信息'
  ]) assert.match(source, new RegExp(copy))

  assert.match(source, /open-type="feedback"/)
  assert.match(source, /bindtap="onClearLocalData"/)
  assert.match(source, /本机缓存不是医疗档案备份/)
  assert.match(source, /当前记录不会上传/)
  assert.doesNotMatch(source, /旅程/)
  assert.doesNotMatch(source, /广场|加入小组|查看名单/)
})

test('profile version uses release metadata and primary navigation stays in scope', () => {
  const calls = []
  const wxApi = {
    getAccountInfoSync: () => ({ miniProgram: { version: '1.0.0', envVersion: 'release' } }),
    reLaunch: ({ url }) => calls.push(url)
  }
  const definition = createProfilePageDefinition({ getWxApi: () => wxApi })
  definition.onNavSelect({ detail: { id: 'journey' } })
  definition.onNavSelect({ detail: { id: 'record' } })
  definition.onNavSelect({ detail: { id: 'square' } })

  assert.equal(resolveVersion(wxApi), '1.0.0')
  assert.equal(resolveVersion(), '1.4.0 开发体验版')
  assert.equal(resolveVersion({ getAccountInfoSync: () => ({ miniProgram: { version: '', envVersion: 'trial' } }) }), '1.4.0 体验版')
  assert.equal(resolveVersion({ getAccountInfoSync: () => ({ miniProgram: { version: '', envVersion: 'release' } }) }), '1.4.0 正式版')
  assert.equal(resolveVersion({ getAccountInfoSync: () => ({ miniProgram: { version: '', envVersion: 'develop' } }) }), '1.4.0 开发版')
  assert.equal(resolveVersion({ getAccountInfoSync: () => { throw new Error('unavailable') } }), '1.4.0 开发体验版')
  assert.deepEqual(calls, ['/pages/journey/journey', '/pages/treatment-calendar/treatment-calendar'])
})
