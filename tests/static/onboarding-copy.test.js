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
const stylePath = path.resolve(__dirname, '../../miniprogram/pages/onboarding/onboarding.wxss')
const privacyCardPath = path.resolve(__dirname, '../../miniprogram/components/privacy-card/privacy-card.wxml')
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

function pageFor(definition) {
  return Object.assign({}, definition, {
    data: JSON.parse(JSON.stringify(definition.data)),
    setData(patch) { Object.assign(this.data, patch) }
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
    '当前版本不开放跨用户交流',
    '如果暂时不同意也没关系'
  ]) {
    assert.match(source, new RegExp(copy))
  }
  assert.match(source, />开始使用<\/button>/)
  assert.match(source, /进入日常关注页/)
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

test('two-step spotlight keeps stage and consent explicit, accessible and compiler bounded', () => {
  const source = fs.readFileSync(pagePath, 'utf8')
  const styles = fs.readFileSync(stylePath, 'utf8')
  const privacyCard = fs.readFileSync(privacyCardPath, 'utf8')

  for (const copy of [
    '先选择你现在所处的阶段',
    '再阅读并自主勾选',
    '我们不会自动替你同意',
    '跳过引导'
  ]) assert.match(source, new RegExp(copy))

  assert.match(source, /id="onboarding-stage-target"/)
  assert.match(source, /id="onboarding-privacy-target"/)
  assert.match(source, /guideStep === 'stage'/)
  assert.match(source, /guideStep === 'privacy'/)
  assert.match(source, /bindtap="onSkipGuide"/)
  assert.match(source, /role="status"[^>]*aria-live="polite"/)
  assert.match(source, /data-mode="awareness"/)
  assert.match(source, /data-mode="care-journey"/)
  assert.match(source, /disabled="\{\{!canContinue\}\}"/)
  assert.match(styles, /\.onboarding__guide-backdrop[^}]*pointer-events:\s*none/)
  assert.match(styles, /\.onboarding__guide-target--active[^}]*z-index:\s*4/)
  assert.match(styles, /\.onboarding__guide-card[^}]*z-index:\s*5/)
  assert.match(styles, /animation-iteration-count:\s*2/)
  assert.match(privacyCard, /用于恢复你的乳腺健康记录/)
  assert.doesNotMatch(privacyCard, /旅程/)
})

test('onboarding edit mode isolates stage controls from first-run consent and steps', () => {
  const source = fs.readFileSync(pagePath, 'utf8')

  assert.match(source, /pageMode === 'edit-stage'/)
  assert.match(source, /重新选择当前阶段/)
  assert.match(source, /bindtap="onCancelStageEdit"[^>]*>返回阶段页/)
  assert.match(source, /bindtap="onSaveStageEdit"[^>]*>保存新阶段/)
  assert.match(source, /pageMode === 'onboarding'/)
})

test('first-run guidance moves from stage to privacy without choosing or consenting for the user', async () => {
  const saved = []
  const scrolls = []
  const definition = createOnboardingPageDefinition({
    getRepository: () => ({
      getProfile: async () => ({ ok: true, data: { stageId: null, consent: null } }),
      getOnboardingGuidance: async () => ({
        ok: true,
        data: { schemaVersion: 1, status: 'pending', updatedAt: null }
      }),
      saveOnboardingGuidance: async (status) => {
        saved.push(status)
        return { ok: true, data: { schemaVersion: 1, status, updatedAt: 1785657008000 } }
      }
    }),
    scrollToPrivacy: (options) => { scrolls.push(options); return true }
  })
  const page = pageFor(definition)

  await page.onLoad({})
  await page.onContinue()
  assert.equal(page.data.guideStep, 'stage')
  assert.equal(page.data.onboarding.stageId, null)
  assert.equal(page.data.onboarding.consentAccepted, false)

  await page.onStageSelect({ detail: { stageId: 'check-waiting' } })
  assert.equal(page.data.guideStep, 'privacy')
  assert.deepEqual(scrolls, [{ selector: '#onboarding-privacy-target', duration: 350 }])
  assert.equal(page.data.onboarding.consentAccepted, false)

  await page.onConsentChange({ detail: { checked: true } })
  assert.equal(page.data.guideStep, '')
  assert.equal(page.data.isGuideVisible, false)
  assert.deepEqual(saved, ['completed'])
})

test('skipping guidance never changes stage or consent and edit mode never opens guidance', async () => {
  const saved = []
  const pendingGuidance = async () => ({
    ok: true,
    data: { schemaVersion: 1, status: 'pending', updatedAt: null }
  })
  const firstRun = createOnboardingPageDefinition({
    getRepository: () => ({
      getProfile: async () => ({ ok: true, data: { stageId: null, consent: null } }),
      getOnboardingGuidance: pendingGuidance,
      saveOnboardingGuidance: async (status) => {
        saved.push(status)
        return { ok: true, data: { schemaVersion: 1, status, updatedAt: 1785657008000 } }
      }
    })
  })
  const firstRunPage = pageFor(firstRun)

  await firstRunPage.onLoad({})
  await firstRunPage.onContinue()
  await firstRunPage.onSkipGuide()

  assert.equal(firstRunPage.data.isGuideVisible, false)
  assert.equal(firstRunPage.data.guideStep, '')
  assert.equal(firstRunPage.data.onboarding.stageId, null)
  assert.equal(firstRunPage.data.onboarding.consentAccepted, false)
  assert.deepEqual(saved, ['skipped'])

  let guidanceReads = 0
  const edit = createOnboardingPageDefinition({
    getRepository: () => ({
      getProfile: () => successfulProfile('check-waiting', true),
      getOnboardingGuidance: async () => {
        guidanceReads += 1
        return pendingGuidance()
      }
    })
  })
  const editPage = pageFor(edit)
  await editPage.onLoad({ mode: 'edit-stage' })

  assert.equal(editPage.data.guideStep, '')
  assert.equal(editPage.data.isGuideVisible, false)
  assert.equal(guidanceReads, 0)
})

test('step two cannot advance until direction and consent are explicit, and care mode also needs a stage', async () => {
  const definition = createOnboardingPageDefinition({ getRepository: () => ({}) })
  const page = pageFor(definition)
  page.data.onboarding = { step: 2, experienceMode: null, stageId: null, consentAccepted: false }

  await page.onContinue()
  assert.equal(page.data.onboarding.step, 2)
  assert.match(page.data.inlineError, /先选择使用方向/)

  page.data.onboarding = { step: 2, experienceMode: 'care-journey', stageId: 'check-waiting', consentAccepted: false }
  await page.onContinue()
  assert.equal(page.data.onboarding.step, 2)

  page.data.onboarding = { step: 2, experienceMode: 'care-journey', stageId: 'check-waiting', consentAccepted: true }
  await page.onContinue()
  assert.equal(page.data.onboarding.step, 3)

  page.data.onboarding = { step: 2, experienceMode: 'awareness', stageId: null, consentAccepted: true }
  await page.onContinue()
  assert.equal(page.data.onboarding.step, 3)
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
      saveExperienceMode: async () => {
        calls.push('mode')
        return { ok: true, data: null }
      },
      saveStage: async () => {
        calls.push('stage')
        return { ok: true, data: null }
      }
    },
    reLaunch: (options) => {
      routes.push(options.url)
      options.success()
    }
  })

  const result = await controller.finish({
    step: 3,
    experienceMode: 'care-journey',
    stageId: 'surgery-recovery',
    consentAccepted: true
  })

  assert.equal(result.ok, true)
  assert.deepEqual(calls, ['consent', 'mode', 'stage'])
  assert.deepEqual(routes, ['/pages/journey/journey'])
})

test('completion reports an asynchronous native relaunch failure instead of leaving the page submitted', async () => {
  const controller = createOnboardingController({
    repository: {
      saveConsent: async () => ({ ok: true, data: null }),
      saveExperienceMode: async () => ({ ok: true, data: null }),
      saveStage: async () => ({ ok: true, data: null })
    },
    reLaunch: (options) => {
      queueMicrotask(() => options.fail({ errMsg: 'reLaunch:fail native navigation rejected' }))
    }
  })

  const result = await controller.finish({
    step: 3,
    experienceMode: 'care-journey',
    stageId: 'surgery-recovery',
    consentAccepted: true
  })

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'NAVIGATION_FAILED')
})

test('awareness completion saves consent and direction without creating a treatment stage', async () => {
  const calls = []
  const routes = []
  const result = await createOnboardingController({
    repository: {
      saveConsent: async () => { calls.push('consent'); return { ok: true, data: null } },
      saveExperienceMode: async (mode) => { calls.push(mode); return { ok: true, data: null } },
      saveStage: async () => { calls.push('stage'); return { ok: true, data: null } }
    },
    reLaunch: (options) => { routes.push(options.url); options.success() }
  }).finish({ step: 3, experienceMode: 'awareness', stageId: null, consentAccepted: true })

  assert.equal(result.ok, true)
  assert.deepEqual(calls, ['consent', 'awareness'])
  assert.deepEqual(routes, ['/pages/breast-awareness/breast-awareness'])
})

test('awareness-to-care edit uses the shared atomic mode transaction and navigates inside its finalize boundary', async () => {
  const calls = []
  const result = await createOnboardingController({
    modeSwitch: true,
    repository: {
      saveConsent: async () => { calls.push('unexpected-consent-write'); return { ok: true, data: null } },
      saveExperienceMode: async () => { calls.push('unexpected-mode-write'); return { ok: true, data: null } },
      saveStage: async () => { calls.push('unexpected-stage-write'); return { ok: true, data: null } },
      switchExperienceMode: async (input, finalize) => {
        calls.push(['switch', input])
        const finalized = await finalize()
        calls.push(['finalized', finalized.ok])
        return finalized.ok
          ? { ok: true, data: { mode: input.mode, stageId: input.stageId } }
          : finalized
      }
    },
    reLaunch: (options) => {
      calls.push(['reLaunch', options.url])
      options.success()
    }
  }).finish({ step: 3, experienceMode: 'care-journey', stageId: 'follow-up-life', consentAccepted: true })

  assert.equal(result.ok, true)
  assert.deepEqual(calls, [
    ['switch', { expectedMode: 'awareness', mode: 'care-journey', stageId: 'follow-up-life' }],
    ['reLaunch', '/pages/journey/journey'],
    ['finalized', true]
  ])
})

test('awareness-to-care edit rolls persistent mode and stage back when native relaunch fails', async () => {
  let persistent = { mode: 'awareness', stageId: 'check-waiting' }
  const result = await createOnboardingController({
    modeSwitch: true,
    repository: {
      switchExperienceMode: async (input, finalize) => {
        const previous = { ...persistent }
        persistent = { mode: input.mode, stageId: input.stageId }
        const finalized = await finalize()
        if (!finalized.ok) persistent = previous
        return finalized.ok ? { ok: true, data: persistent } : finalized
      }
    },
    reLaunch: (options) => queueMicrotask(() => options.fail({ errMsg: 'reLaunch:fail' }))
  }).finish({ step: 3, experienceMode: 'care-journey', stageId: 'follow-up-life', consentAccepted: true })

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'NAVIGATION_FAILED')
  assert.deepEqual(persistent, { mode: 'awareness', stageId: 'check-waiting' })
})

test('choose-care page marks only the explicit edit entry as a mode-switch transaction', async () => {
  const calls = []
  const definition = createOnboardingPageDefinition({
    getRepository: () => ({
      getProfile: () => successfulProfile('check-waiting', true),
      switchExperienceMode: async (input, finalize) => {
        calls.push(input)
        return finalize()
      }
    }),
    reLaunch: (options) => options.success()
  })
  const page = pageFor(definition)

  await page.onLoad({ mode: 'choose-care' })
  page.data.onboarding = {
    step: 3,
    experienceMode: 'care-journey',
    stageId: 'follow-up-life',
    consentAccepted: true
  }
  await page.onFinish()

  assert.deepEqual(calls, [
    { expectedMode: 'awareness', mode: 'care-journey', stageId: 'follow-up-life' }
  ])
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
  const reLaunch = (options) => {
    routes.push(options.url)
    options.success()
  }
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
