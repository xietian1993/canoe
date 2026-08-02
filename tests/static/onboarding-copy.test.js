const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const { STAGES } = require('../../miniprogram/domain/stages')
const {
  createOnboardingController,
  createOnboardingPageDefinition,
  createStageEditController,
  profileCanEnterJourney
} = require('../../miniprogram/pages/onboarding/onboarding')
const { createProfileController, createProfilePageDefinition } = require('../../miniprogram/pages/profile/profile')
const { createLocalJourneyRepository } = require('../../miniprogram/repositories/local-journey-repository')
const { CLEAR_LOCAL_ERROR, CLEAR_SUCCESS_NOTICE } = require('../../miniprogram/services/local-data-clear')

const pagePath = path.resolve(__dirname, '../../miniprogram/pages/onboarding/onboarding.wxml')
const PENDING_CONFIRMATION = Symbol('pending confirmation')

function settleConfirmationWithoutHanging(promise) {
  return Promise.race([
    promise,
    new Promise((resolve) => setImmediate(() => resolve(PENDING_CONFIRMATION)))
  ])
}

function successfulProfile(stageId, accepted) {
  return Promise.resolve({
    ok: true,
    data: {
      stageId,
      consent: accepted ? { accepted: true, version: 'v1', updatedAt: 1 } : null
    }
  })
}

test('onboarding page explains its non-diagnostic and local-only quick-release purpose', () => {
  const source = fs.readFileSync(pagePath, 'utf8')

  for (const copy of [
    '欢迎来到这里',
    '这里不是诊疗工具',
    '无论你正在筛查、等待结果、接受治疗或进入随访',
    '我现在所处的阶段',
    '这些记录只属于你',
    '首发体验版不开放跨用户交流',
    '如果暂时不同意也没关系'
  ]) {
    assert.match(source, new RegExp(copy))
  }
  assert.match(source, />开始使用<\/button>/)
  assert.match(source, />进入阶段页<\/button>/)
  assert.doesNotMatch(source, /旅程|患者|病友|治疗中/)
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
  assert.match(source, /current-stage-id="\{\{onboarding\.stageId \|\| ''\}\}"/)
  assert.match(source, /<privacy-card[^>]*bind:change="onConsentChange"/)
  assert.doesNotMatch(source, /手机号|位置授权|上传病历/)
})

test('onboarding edit mode isolates stage controls from first-run consent and steps', () => {
  const source = fs.readFileSync(pagePath, 'utf8')

  assert.match(source, /pageMode === 'edit-stage'/)
  assert.match(source, /重新选择当前阶段/)
  assert.match(source, /bindtap="onCancelStageEdit"[^>]*>返回阶段页/)
  assert.match(source, /bindtap="onSaveStageEdit"[^>]*>保存新阶段/)
  assert.match(source, /pageMode === 'onboarding'/)
})

test('onboarding always renders a recoverable local clear action outside profile loading and error gates', () => {
  const source = fs.readFileSync(pagePath, 'utf8')
  const clearCard = source.match(/<view class="onboarding__clear-card"[^>]*>/)

  assert.ok(clearCard)
  assert.doesNotMatch(clearCard[0], /wx:if|wx:elif|wx:else/)
  assert.match(source, /bindtap="onClearLocalData"[^>]*>清除本机数据/)
  assert.match(source, /\{\{clearError\}\}/)
  assert.match(source, /\{\{clearNotice\}\}/)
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

test('stage edit loads a complete profile and saves only the new stage', async () => {
  const calls = []
  const routes = []
  const controller = createStageEditController({
    repository: {
      getProfile: () => successfulProfile('surgery-recovery', true),
      saveConsent: async () => {
        calls.push('consent')
        return { ok: true, data: null }
      },
      saveStage: async (stageId) => {
        calls.push(['stage', stageId])
        return { ok: true, data: { stageId } }
      }
    },
    reLaunch: (options) => routes.push(options.url)
  })

  assert.deepEqual(await controller.load(), {
    ok: true,
    data: { fallbackToOnboarding: false, stageId: 'surgery-recovery' }
  })
  assert.equal((await controller.save('follow-up-life')).ok, true)
  assert.deepEqual(calls, [['stage', 'follow-up-life']])
  assert.deepEqual(routes, ['/pages/journey/journey'])
})

test('stage edit falls back for incomplete profiles and rejects invalid stages', async () => {
  const calls = []
  const controller = createStageEditController({
    repository: {
      getProfile: () => successfulProfile('surgery-recovery', false),
      saveStage: async () => {
        calls.push('stage')
        return { ok: true, data: null }
      }
    }
  })

  assert.deepEqual(await controller.load(), {
    ok: true,
    data: { fallbackToOnboarding: true }
  })
  assert.equal((await controller.save('made-up')).error.code, 'INVALID_STAGE')
  assert.deepEqual(calls, [])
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

test('onboarding default modal boundary settles promise confirm, cancel and rejection', async (t) => {
  const previousWx = global.wx
  t.after(() => { global.wx = previousWx })
  const calls = []
  const repository = {
    clearLocalDemoData: async () => { calls.push('clear'); return { ok: true, data: null } }
  }
  const cases = [
    { label: 'confirm', modalResult: () => Promise.resolve({ confirm: true }), cancelled: false },
    { label: 'cancel', modalResult: () => Promise.resolve({ confirm: false, cancel: true }), cancelled: true },
    {
      label: 'reject',
      modalResult() {
        const rejected = Promise.reject(new Error('modal rejected'))
        rejected.catch(() => {})
        return rejected
      },
      cancelled: true
    }
  ]

  for (const scenario of cases) {
    global.wx = { showModal: scenario.modalResult }
    const definition = createOnboardingPageDefinition({ getRepository: () => repository })
    const page = {
      data: Object.assign({}, definition.data),
      setData(patch) { Object.assign(this.data, patch) }
    }

    const result = await settleConfirmationWithoutHanging(definition.onClearLocalData.call(page))

    assert.notEqual(result, PENDING_CONFIRMATION, `${scenario.label} did not settle`)
    assert.equal(Boolean(result.data && result.data.cancelled), scenario.cancelled, scenario.label)
  }
  assert.deepEqual(calls, ['clear'])
})

test('partial profile clear can recover through ungated onboarding without consent or stage writes', async () => {
  const values = new Map([
    ['canoe:v1:profile', { stageId: 'surgery-recovery' }],
    ['canoe:v1:consent', { accepted: true, version: 'v1', updatedAt: 1 }],
    ['canoe:v1:journey-records', [{
      id: '1-1',
      createdAt: 1,
      stageId: 'surgery-recovery',
      moodId: 'calm',
      note: '留下的记录',
      visibility: 'private'
    }]]
  ])
  let clearAttempt = 0
  const storage = {
    get(key) { return values.get(key) },
    set(key, value) { values.set(key, value) },
    remove(key) {
      if (clearAttempt === 0 && key === 'canoe:v1:profile') return
      values.delete(key)
    }
  }
  const localRepository = createLocalJourneyRepository({ storage })
  const calls = []
  const repository = {
    getProfile: localRepository.getProfile,
    clearLocalDemoData: async () => {
      calls.push('clear')
      const result = await localRepository.clearLocalDemoData()
      clearAttempt += 1
      return result
    },
    saveConsent: async () => { calls.push('consent'); throw new Error('must not write consent') },
    saveStage: async () => { calls.push('stage'); throw new Error('must not write stage') }
  }
  const profileDefinition = createProfilePageDefinition({
    confirmClearLocalData: async () => true,
    getRepository: () => repository,
    reLaunchOnboarding: async () => { calls.push('relaunch'); return true }
  })
  const profilePage = {
    data: Object.assign({}, profileDefinition.data, { viewState: 'ready' }),
    setData(patch) { Object.assign(this.data, patch) }
  }

  const partial = await profileDefinition.onClearLocalData.call(profilePage)
  assert.equal(partial.ok, false)
  assert.equal(profilePage.data.actionError, CLEAR_LOCAL_ERROR)
  assert.deepEqual([...values.keys()], ['canoe:v1:profile'])
  assert.deepEqual(await createProfileController({ repository }).load(), {
    ok: true,
    data: { redirectToOnboarding: true }
  })

  const onboardingDefinition = createOnboardingPageDefinition({
    confirmClearLocalData: async () => true,
    getRepository: () => repository
  })
  const onboardingPage = {
    data: Object.assign({}, onboardingDefinition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }
  const recovered = await onboardingDefinition.onClearLocalData.call(onboardingPage)

  assert.equal(recovered.ok, true)
  assert.equal(values.size, 0)
  assert.equal(onboardingPage.data.onboarding.step, 1)
  assert.equal(onboardingPage.data.clearNotice, CLEAR_SUCCESS_NOTICE)
  assert.equal(onboardingPage.data.clearError, '')
  assert.deepEqual(calls, ['clear', 'clear'])
})
