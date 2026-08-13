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

function awarenessSummary(overrides = {}) {
  return {
    observationCount: 2,
    latestObservationDate: '2026-08-11',
    hasPrepareConsultation: true,
    hasRecentSleep: false,
    hasRecentWeight: true,
    ...overrides
  }
}

function createPage(definition, overrides = {}) {
  return {
    ...definition,
    data: { ...definition.data, ...overrides },
    setData(patch) { Object.assign(this.data, patch) }
  }
}

test('profile controller loads the current stage while legacy membership remains optional', async () => {
  const result = await createProfileController({
    repository: {
      getProfile: async () => ({ ok: true, data: completeProfile() }),
      getExperienceMode: async () => ({ ok: true, data: 'care-journey' }),
      getSupportGroupMembership: async () => ({ ok: false, error: { message: '旧名单不可用' } })
    }
  }).load()

  assert.equal(result.ok, true)
  assert.equal(result.data.stage.label, '手术与恢复')
  assert.equal(result.data.legacyMembership, null)
  assert.equal(result.data.serviceNotice, '旧名单不可用')
})

test('profile normalizes malformed repository failures instead of throwing while loading care', async () => {
  const result = await createProfileController({
    repository: {
      getProfile: async () => ({ ok: true, data: completeProfile() }),
      getExperienceMode: async () => ({ ok: true, data: 'care-journey' }),
      getSupportGroupMembership: async () => ({ ok: false })
    }
  }).load()

  assert.equal(result.ok, true)
  assert.equal(result.data.experienceMode, 'care-journey')
  assert.equal(result.data.legacyMembership, null)
  assert.equal(result.data.serviceNotice, '旧版本名单状态暂时无法读取，你仍可正常使用阶段与记录功能。')
})

test('profile stays available in daily awareness mode without requiring a treatment stage', async () => {
  let treatmentReadCount = 0
  const result = await createProfileController({
    repository: {
      getProfile: async () => ({ ok: true, data: { stageId: null, consent: { accepted: true, version: 'v1', updatedAt: 1 } } }),
      getExperienceMode: async () => ({ ok: true, data: 'awareness' }),
      getAwarenessProfile: async () => ({
        ok: true,
        data: {
          schemaVersion: 1,
          ageBand: 'prefer-not-to-say',
          familyHistory: {
            breastCancer: 'unknown', ovarianCancer: 'unknown', knownPathogenicVariant: 'unknown'
          },
          createdAt: 1786492800000,
          updatedAt: 1786492800000
        }
      }),
      getSupportGroupMembership: async () => { treatmentReadCount += 1; throw new Error('care-only') },
      listJourneyRecords: async () => { treatmentReadCount += 1; throw new Error('care-only') }
    },
    petRepository: { getAwarenessSummary: async () => ({ ok: true, data: awarenessSummary() }) }
  }).load()

  assert.equal(result.ok, true)
  assert.deepEqual(result.data, {
    experienceMode: 'awareness',
    observationCount: 2,
    latestObservationDate: '2026-08-11',
    awarenessProfileComplete: true,
    shortcuts: ['awareness', 'records', 'companion', 'font']
  })
  assert.equal(treatmentReadCount, 0)
})

test('awareness profile completeness depends only on a successful saved timestamp', async () => {
  for (const [profile, expected] of [
    [{ createdAt: 0, updatedAt: 0 }, false],
    [{ createdAt: 1786492800000, updatedAt: 1786492800000, ageBand: 'prefer-not-to-say' }, true]
  ]) {
    const result = await createProfileController({
      repository: {
        getProfile: async () => ({ ok: true, data: { stageId: null, consent: { accepted: true, version: 'v1', updatedAt: 1 } } }),
        getExperienceMode: async () => ({ ok: true, data: 'awareness' }),
        getAwarenessProfile: async () => ({ ok: true, data: profile })
      },
      petRepository: { getAwarenessSummary: async () => ({ ok: true, data: awarenessSummary() }) }
    }).load()

    assert.equal(result.ok, true)
    assert.equal(result.data.awarenessProfileComplete, expected)
  }
})

test('care profile keeps its stage summary and opens awareness as read-only without changing mode', async () => {
  let saveModeCount = 0
  const repository = {
    getProfile: async () => ({ ok: true, data: completeProfile() }),
    getExperienceMode: async () => ({ ok: true, data: 'care-journey' }),
    getSupportGroupMembership: async () => ({ ok: true, data: null }),
    saveExperienceMode: async () => { saveModeCount += 1; return { ok: true, data: 'awareness' } }
  }
  const result = await createProfileController({
    repository,
    petRepository: { getAwarenessSummary: async () => { throw new Error('awareness-only') } }
  }).load()
  const routes = []
  const definition = createProfilePageDefinition({
    getRepository: () => repository,
    getWxApi: () => ({ navigateTo: ({ url }) => routes.push(url) })
  })
  const page = createPage(definition, { experienceMode: 'care-journey' })

  definition.onOpenAwareness.call(page)

  assert.equal(result.ok, true)
  assert.equal(result.data.experienceMode, 'care-journey')
  assert.equal(result.data.stage.label, '手术与恢复')
  assert.deepEqual(routes, ['/pages/breast-awareness/breast-awareness?preview=1'])
  assert.equal(saveModeCount, 0)
})

test('awareness shortcuts open editable profile, wellness center, shared companion, and existing font control', () => {
  const routes = []
  const definition = createProfilePageDefinition({
    getWxApi: () => ({ navigateTo: ({ url }) => routes.push(url) })
  })
  const page = createPage(definition, { experienceMode: 'awareness' })

  definition.onOpenAwareness.call(page)
  definition.onOpenRecords.call(page)
  definition.onOpenCompanion.call(page)

  assert.deepEqual(routes, [
    '/subpackages/breast-awareness/pages/profile/profile',
    '/subpackages/wellness/pages/center/center',
    '/pages/companion/companion'
  ])
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/profile/profile.wxml'), 'utf8')
  assert.match(source, /shortcuts/)
  assert.match(source, /font-size-control/)
  assert.match(source, /bind:change="onGlobalFontSizeChange"/)
})

test('care switches to awareness only after explicit confirmation, persisted write, and verified read-back', async () => {
  const calls = []
  const repository = {
    switchExperienceMode: async (input, finalize) => {
      calls.push(['switch', input])
      const navigated = await finalize()
      calls.push(['finalized', navigated.ok])
      return navigated.ok
        ? { ok: true, data: { mode: input.mode, stageId: 'surgery-recovery' } }
        : navigated
    }
  }
  const wxApi = {
    showModal(options) {
      calls.push(['modal', options])
      options.success({ confirm: true })
    },
    reLaunch(options) {
      calls.push(['reLaunch', options.url])
      options.success()
    }
  }
  const definition = createProfilePageDefinition({ getRepository: () => repository, getWxApi: () => wxApi })
  const page = createPage(definition, { experienceMode: 'care-journey', shortcuts: [] })

  await definition.onSwitchExperienceMode.call(page)

  assert.equal(calls[0][0], 'modal')
  assert.equal(calls[0][1].content, '只改变默认首页和导航，不删除任何资料')
  assert.deepEqual(calls.slice(1), [
    ['switch', { expectedMode: 'care-journey', mode: 'awareness' }],
    ['reLaunch', '/pages/breast-awareness/breast-awareness'],
    ['finalized', true]
  ])
})

test('care switch rolls persistent mode back after an asynchronous relaunch failure and keeps the visible profile', async () => {
  let mode = 'care-journey'
  const repository = {
    switchExperienceMode: async (input, finalize) => {
      mode = input.mode
      const finalized = await finalize()
      if (!finalized.ok) mode = input.expectedMode
      return finalized.ok ? { ok: true, data: { mode, stageId: 'surgery-recovery' } } : finalized
    }
  }
  const definition = createProfilePageDefinition({
    getRepository: () => repository,
    getWxApi: () => ({
      showModal(options) { options.success({ confirm: true }) },
      reLaunch(options) { queueMicrotask(() => options.fail({ errMsg: 'reLaunch:fail' })) }
    })
  })
  const originalShortcuts = ['care-stage', 'care-records']
  const page = createPage(definition, {
    experienceMode: 'care-journey',
    shortcuts: originalShortcuts,
    stage: { id: 'surgery-recovery', label: '手术与恢复' }
  })

  const result = await definition.onSwitchExperienceMode.call(page)

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'NAVIGATION_FAILED')
  assert.equal(page.data.experienceMode, 'care-journey')
  assert.equal(page.data.shortcuts, originalShortcuts)
  assert.equal(page.data.stage.label, '手术与恢复')
  assert.equal(page.data.isSwitchingMode, false)
  assert.equal(page.data.actionError, '暂时没有切换成功，原使用方向已保留。')
  assert.equal(mode, 'care-journey')
})

test('an overlapping profile mode-switch request is ignored while the first transaction is pending', async () => {
  let releaseSwitch
  const pendingSwitch = new Promise((resolve) => { releaseSwitch = resolve })
  let switchCount = 0
  let modalCount = 0
  const repository = {
    switchExperienceMode: async () => {
      switchCount += 1
      return pendingSwitch
    }
  }
  const definition = createProfilePageDefinition({
    getRepository: () => repository,
    getWxApi: () => ({
      showModal(options) { modalCount += 1; options.success({ confirm: true }) }
    })
  })
  const page = createPage(definition, { experienceMode: 'care-journey', isSwitchingMode: false })

  const first = definition.onSwitchExperienceMode.call(page)
  await new Promise((resolve) => setImmediate(resolve))
  const second = await definition.onSwitchExperienceMode.call(page)

  assert.equal(second.ok, false)
  assert.equal(second.error.code, 'MODE_SWITCH_PENDING')
  assert.equal(modalCount, 1)
  assert.equal(switchCount, 1)

  releaseSwitch({ ok: true, data: { mode: 'awareness', stageId: 'surgery-recovery' } })
  await first
  assert.equal(page.data.isSwitchingMode, true)
})

test('cancelling care to awareness switch does not write or navigate', async () => {
  let saveCount = 0
  let navigationCount = 0
  const definition = createProfilePageDefinition({
    getRepository: () => ({ saveExperienceMode: async () => { saveCount += 1; return { ok: true, data: 'awareness' } } }),
    getWxApi: () => ({
      showModal(options) { options.success({ confirm: false }) },
      reLaunch() { navigationCount += 1 }
    })
  })
  const page = createPage(definition, { experienceMode: 'care-journey' })

  await definition.onSwitchExperienceMode.call(page)

  assert.equal(saveCount, 0)
  assert.equal(navigationCount, 0)
  assert.equal(page.data.experienceMode, 'care-journey')
})

test('awareness enters the existing care-stage selector without changing mode first', async () => {
  let saveCount = 0
  const routes = []
  const definition = createProfilePageDefinition({
    getRepository: () => ({ saveExperienceMode: async () => { saveCount += 1; return { ok: true, data: 'care-journey' } } }),
    getWxApi: () => ({ navigateTo: ({ url }) => routes.push(url) })
  })
  const page = createPage(definition, { experienceMode: 'awareness' })

  await definition.onSwitchExperienceMode.call(page)

  assert.deepEqual(routes, ['/pages/onboarding/onboarding?mode=choose-care'])
  assert.equal(saveCount, 0)
  assert.equal(page.data.experienceMode, 'awareness')
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/profile/profile.wxml'), 'utf8')
  assert.match(source, /不会删除任何资料/)
})

test('mode transaction failure keeps the original page and never deletes any repository data', async () => {
  for (const failurePoint of ['write', 'read-back', 'rollback']) {
    const destructiveCalls = []
    const navigations = []
    const repository = {
      switchExperienceMode: async () => ({
        ok: false,
        error: {
          code: failurePoint === 'rollback' ? 'MODE_SWITCH_ROLLBACK_FAILED' : 'MODE_SWITCH_FAILED',
          message: `${failurePoint} failed`,
          rollbackFailed: failurePoint === 'rollback'
        }
      }),
      saveStage: async () => { destructiveCalls.push('saveStage') },
      deleteAwarenessObservation: async () => { destructiveCalls.push('deleteAwarenessObservation') },
      clearLocalDemoData: async () => { destructiveCalls.push('clearLocalDemoData') }
    }
    const petRepository = {
      clearLocalPetData: async () => { destructiveCalls.push('clearLocalPetData') }
    }
    const wellnessRepository = {
      deleteSleepSession: async () => { destructiveCalls.push('deleteSleepSession') },
      deleteWeightRecord: async () => { destructiveCalls.push('deleteWeightRecord') },
      clearLocalWellnessData: async () => { destructiveCalls.push('clearLocalWellnessData') }
    }
    const wxApi = {
      showModal(options) { options.success({ confirm: true }) },
      reLaunch({ url }) { navigations.push(url) }
    }
    const definition = createProfilePageDefinition({
      getRepository: () => repository,
      getPetRepository: () => petRepository,
      getWellnessRepository: () => wellnessRepository,
      getWxApi: () => wxApi
    })
    const originalShortcuts = ['care-stage', 'care-records']
    const page = createPage(definition, {
      experienceMode: 'care-journey', shortcuts: originalShortcuts, stage: { id: 'surgery-recovery', label: '手术与恢复' }
    })

    await definition.onSwitchExperienceMode.call(page)

    assert.equal(page.data.experienceMode, 'care-journey', failurePoint)
    assert.equal(page.data.shortcuts, originalShortcuts, failurePoint)
    assert.equal(page.data.stage.label, '手术与恢复', failurePoint)
    assert.deepEqual(navigations, [], failurePoint)
    assert.deepEqual(destructiveCalls, [], failurePoint)
    assert.equal(page.data.isSwitchingMode, false, failurePoint)
    assert.match(page.data.actionError, /failed/, failurePoint)
  }
})

test('mode read failure is retryable and never defaults the visible profile to care', async () => {
  let modeReads = 0
  const repository = {
    getProfile: async () => ({ ok: true, data: { stageId: null, consent: { accepted: true, version: 'v1', updatedAt: 1 } } }),
    getExperienceMode: async () => {
      modeReads += 1
      return modeReads === 1
        ? { ok: false, error: { message: 'mode damaged' } }
        : { ok: true, data: 'awareness' }
    },
    getAwarenessProfile: async () => ({ ok: true, data: { createdAt: 0, updatedAt: 0 } })
  }
  const definition = createProfilePageDefinition({
    getRepository: () => repository,
    getPetRepository: () => ({ getAwarenessSummary: async () => ({ ok: true, data: awarenessSummary() }) }),
    getWxApi: () => ({})
  })
  const page = createPage(definition, { experienceMode: 'awareness', shortcuts: ['awareness', 'records', 'companion', 'font'] })

  await definition.loadProfile.call(page)
  assert.equal(page.data.viewState, 'error')
  assert.equal(page.data.experienceMode, 'awareness')
  assert.match(page.data.errorMessage, /mode damaged/)

  await definition.onRetry.call(page)
  assert.equal(page.data.viewState, 'ready')
  assert.equal(page.data.experienceMode, 'awareness')
  assert.equal(modeReads, 2)
})

test('profile accepts a missing legacy mode but rejects a malformed successful mode payload', async () => {
  const repository = {
    getProfile: async () => ({
      ok: true,
      data: { stageId: 'surgery-recovery', consent: { accepted: true, version: 'v1', updatedAt: 1 } }
    }),
    getSupportGroupMembership: async () => ({ ok: true, data: null })
  }
  const legacy = await createProfileController({
    repository: { ...repository, getExperienceMode: async () => ({ ok: true, data: undefined }) }
  }).load()
  assert.equal(legacy.ok, true)
  assert.equal(legacy.data.experienceMode, 'care-journey')

  const malformed = await createProfileController({
    repository: { ...repository, getExperienceMode: async () => ({ ok: true, data: 'unexpected-mode' }) }
  }).load()
  assert.equal(malformed.ok, false)
  assert.equal(malformed.error.code, 'INVALID_EXPERIENCE_MODE')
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
  const carePage = { data: { experienceMode: 'care-journey' } }
  const awarenessPage = { data: { experienceMode: 'awareness' } }
  for (const id of ['journey', 'record', 'companion', 'profile', 'square']) {
    definition.onNavSelect.call(carePage, { detail: { id } })
    definition.onNavSelect.call(awarenessPage, { detail: { id } })
  }

  assert.equal(resolveVersion(wxApi), '1.0.0')
  assert.equal(resolveVersion(), '1.5.0 开发体验版')
  assert.equal(resolveVersion({ getAccountInfoSync: () => ({ miniProgram: { version: '', envVersion: 'trial' } }) }), '1.5.0 体验版')
  assert.equal(resolveVersion({ getAccountInfoSync: () => ({ miniProgram: { version: '', envVersion: 'release' } }) }), '1.5.0 正式版')
  assert.equal(resolveVersion({ getAccountInfoSync: () => ({ miniProgram: { version: '', envVersion: 'develop' } }) }), '1.5.0 开发版')
  assert.equal(resolveVersion({ getAccountInfoSync: () => { throw new Error('unavailable') } }), '1.5.0 开发体验版')
  assert.deepEqual(calls, [
    '/pages/journey/journey', '/pages/breast-awareness/breast-awareness',
    '/pages/treatment-calendar/treatment-calendar', '/subpackages/wellness/pages/center/center',
    '/pages/companion/companion', '/pages/companion/companion'
  ])
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/pages/profile/profile.wxml'), 'utf8')
  assert.match(source, /<bottom-nav[^>]*active="profile"[^>]*mode="\{\{experienceMode\}\}"/)
})
