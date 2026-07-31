const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const { STAGES } = require('../../miniprogram/domain/stages')
const {
  createOnboardingController,
  profileCanEnterJourney
} = require('../../miniprogram/pages/onboarding/onboarding')

const pagePath = path.resolve(__dirname, '../../miniprogram/pages/onboarding/onboarding.wxml')

function successfulProfile(stageId, accepted) {
  return Promise.resolve({
    ok: true,
    data: {
      stageId,
      consent: accepted ? { accepted: true, version: 'v1', updatedAt: 1 } : null
    }
  })
}

test('onboarding page explains its non-diagnostic purpose, journey choice and future group', () => {
  const source = fs.readFileSync(pagePath, 'utf8')

  for (const copy of [
    '欢迎来到这里',
    '这里不是诊疗工具',
    '你现在走到哪里了？',
    '安心小组',
    '小组功能将在下一阶段开放'
  ]) {
    assert.match(source, new RegExp(copy))
  }
  assert.match(source, /先进入旅程/)
})

test('onboarding renders the canonical shared treatment stages and excludes unnecessary sensitive-data controls', () => {
  const source = fs.readFileSync(pagePath, 'utf8')

  assert.deepEqual(STAGES.map((stage) => stage.label), [
    '检查与等待',
    '确诊与了解',
    '制定治疗方案',
    '术前治疗',
    '手术与恢复',
    '放化疗与辅助治疗',
    '长期恢复',
    '随访生活'
  ])
  assert.match(source, /<stage-path[^>]*stages="\{\{stages\}\}"/)
  assert.match(source, /<privacy-card[^>]*bind:change="onConsentChange"/)
  assert.doesNotMatch(source, /手机号|位置授权|上传病历/)
})

test('completion saves separate consent before stage and only then signals navigation', async () => {
  const calls = []
  const routes = []
  const controller = createOnboardingController({
    repository: {
      getProfile: () => successfulProfile(null, false),
      saveConsent: async () => {
        calls.push('consent')
        return { ok: true, data: null }
      },
      saveStage: async () => {
        calls.push('stage')
        return { ok: true, data: null }
      }
    },
    reLaunch: (options) => routes.push(options.url)
  })

  const result = await controller.finish({
    step: 3,
    stageId: 'surgery-recovery',
    consentAccepted: true
  })

  assert.equal(result.ok, true)
  assert.deepEqual(calls, ['consent', 'stage'])
  assert.deepEqual(routes, ['/pages/journey/journey'])
})

test('existing profile only navigates when consent and a canonical stage are both present', async () => {
  const routes = []
  const reLaunch = (options) => routes.push(options.url)
  const acceptedController = createOnboardingController({
    repository: {
      getProfile: () => successfulProfile('surgery-recovery', true)
    },
    reLaunch
  })
  const incompleteController = createOnboardingController({
    repository: {
      getProfile: () => successfulProfile('not-a-real-stage', true)
    },
    reLaunch
  })

  assert.equal((await acceptedController.loadExistingProfile()).shouldReLaunch, true)
  assert.equal((await incompleteController.loadExistingProfile()).shouldReLaunch, false)
  assert.deepEqual(routes, ['/pages/journey/journey'])
})

test('onboarding entry gate rejects injected stale or malformed consent records', () => {
  const profile = (consent) => ({ stageId: 'surgery-recovery', consent })

  assert.equal(profileCanEnterJourney(profile({ accepted: true, version: 'v1', updatedAt: 1 })), true)
  assert.equal(profileCanEnterJourney(profile({ accepted: true, version: 'v2', updatedAt: 1 })), false)
  assert.equal(profileCanEnterJourney(profile({ accepted: true, version: 'v1', updatedAt: -1 })), false)
  assert.equal(profileCanEnterJourney(profile({ accepted: 'true', version: 'v1', updatedAt: 1 })), false)
})
