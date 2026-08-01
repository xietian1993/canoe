const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const { verifyJourneyPages } = require('../../scripts/verify-miniprogram')
const {
  createProgressController,
  createProgressPageDefinition,
  isCompleteProfile,
  normalizeNote,
  returnToJourney,
  validateProgressInput
} = require('../../miniprogram/pages/progress/progress')
const { createCompanionPageDefinition } = require('../../miniprogram/pages/companion/companion')
const { buildProgressTimeline } = require('../../miniprogram/domain/progress-timeline')
const { MOODS, createCustomMood } = require('../../miniprogram/domain/moods')
const {
  CLEAR_NAVIGATION_NOTICE,
  requestClearConfirmation
} = require('../../miniprogram/services/local-data-clear')

const rootDir = path.resolve(__dirname, '../..')
const progressPage = path.join(rootDir, 'miniprogram/pages/progress/progress.wxml')
const companionPage = path.join(rootDir, 'miniprogram/pages/companion/companion.wxml')
const companionDomain = path.join(rootDir, 'miniprogram/domain/companion-state.js')
const PENDING_CONFIRMATION = Symbol('pending confirmation')

function settleConfirmationWithoutHanging(promise) {
  return Promise.race([
    promise,
    new Promise((resolve) => setImmediate(() => resolve(PENDING_CONFIRMATION)))
  ])
}

function validProfile() {
  return { stageId: 'surgery-recovery', consent: { accepted: true, version: 'v1', updatedAt: 1 } }
}

function repositoryWith(overrides = {}) {
  return Object.assign({
    getProfile: async () => ({ ok: true, data: validProfile() }),
    listCustomMoods: async () => ({ ok: true, data: [] }),
    saveCustomMood: async (label) => ({ ok: true, data: createCustomMood(label) }),
    listJourneyRecords: async () => ({ ok: true, data: [] }),
    saveStage: async () => ({ ok: true, data: { stageId: 'surgery-recovery' } }),
    addJourneyRecord: async () => ({ ok: true, data: { id: '1-1' } })
  }, overrides)
}

test('journey verifier confirms the seven registered quick-release page bundles', () => {
  const result = verifyJourneyPages(rootDir)

  assert.equal(result.ok, true, result.errors.join('\n'))
  assert.deepEqual(result.pages, [
    'pages/onboarding/onboarding',
    'pages/journey/journey',
    'pages/stage-detail/stage-detail',
    'pages/progress/progress',
    'pages/companion/companion',
    'pages/profile/profile',
    'pages/privacy/privacy'
  ])
})

test('progress controller redirects incomplete profiles and loads a valid private form', async () => {
  const journeyRecord = {
    id: '100-1',
    createdAt: 100,
    stageId: 'surgery-recovery',
    moodId: 'calm',
    note: '今天走了一小步。',
    visibility: 'private'
  }
  const incomplete = createProgressController({ repository: repositoryWith({ getProfile: async () => ({ ok: true, data: { stageId: null, consent: null } }) }) })
  const valid = createProgressController({
    repository: repositoryWith({
      listJourneyRecords: async () => ({ ok: true, data: [journeyRecord] })
    })
  })

  assert.deepEqual(await incomplete.load(), { ok: true, data: { redirectToOnboarding: true } })
  assert.deepEqual(await valid.load(), {
    ok: true,
    data: {
      redirectToOnboarding: false,
      stageId: 'surgery-recovery',
      moods: MOODS,
      timeline: buildProgressTimeline([journeyRecord])
    }
  })
  assert.equal(isCompleteProfile(validProfile()), true)
  assert.equal(isCompleteProfile({ stageId: 'made-up', consent: { accepted: true } }), false)
  assert.equal(isCompleteProfile({ stageId: 'surgery-recovery', consent: { accepted: true, version: 'v2', updatedAt: 1 } }), false)
  assert.equal(isCompleteProfile({ stageId: 'surgery-recovery', consent: { accepted: true, version: 'v1', updatedAt: -1 } }), false)
})

test('progress treats a record read failure as an error instead of an empty timeline', async () => {
  const controller = createProgressController({
    repository: repositoryWith({
      listJourneyRecords: async () => ({ ok: false, error: { message: 'read failed' } })
    })
  })

  const result = await controller.load()

  assert.equal(result.ok, false)
  assert.equal(result.error.message, '暂时没能读取你的记录，请重新加载。')
})

test('progress loads saved custom moods and saves a new label for immediate selection', async () => {
  const savedMood = createCustomMood('松了一口气')
  const loaded = createProgressController({
    repository: repositoryWith({
      listCustomMoods: async () => ({ ok: true, data: [savedMood] })
    })
  })
  assert.deepEqual((await loaded.load()).data.moods, MOODS.concat(savedMood))

  const calls = []
  const definition = createProgressPageDefinition({
    getRepository: () => repositoryWith({
      saveCustomMood: async (label) => {
        calls.push(label)
        return { ok: true, data: savedMood }
      }
    })
  })
  const page = {
    data: Object.assign({}, definition.data, {
      viewState: 'ready',
      customMoodInput: '  松了一口气  ',
      isCustomMoodComposerOpen: true,
      form: { stageId: 'surgery-recovery', moodId: '', note: '' }
    }),
    setData(patch) { Object.assign(this.data, patch) }
  }

  const result = await definition.onSaveCustomMood.call(page)

  assert.equal(result.ok, true)
  assert.deepEqual(calls, ['  松了一口气  '])
  assert.equal(page.data.form.moodId, savedMood.id)
  assert.equal(page.data.form.moodLabel, savedMood.label)
  assert.equal(page.data.moods.filter((item) => item.id === savedMood.id).length, 1)
  assert.equal(page.data.customMoodInput, '')
  assert.equal(page.data.isCustomMoodComposerOpen, false)
  assert.match(page.data.customMoodNotice, /已保存到本机/)
})

test('progress validation accepts the canonical private form and counts Unicode characters', () => {
  const result = validateProgressInput({
    stageId: 'check-waiting',
    moodId: 'calm',
    note: '🙂'.repeat(200)
  })

  assert.deepEqual(result, {
    ok: true,
    data: { stageId: 'check-waiting', moodId: 'calm', note: '🙂'.repeat(200), visibility: 'private' }
  })
  assert.equal(normalizeNote('🙂'.repeat(201)).ok, false)
  assert.equal(validateProgressInput({ stageId: 'wrong', moodId: 'calm', note: '' }).ok, false)
  assert.equal(validateProgressInput({ stageId: 'check-waiting', moodId: 'wrong', note: '' }).ok, false)
})

test('progress save persists stage before the private record and retains form data after a result error', async () => {
  const calls = []
  const form = { stageId: 'surgery-recovery', moodId: 'tired', note: '今天有点累。' }
  const controller = createProgressController({
    repository: repositoryWith({
      saveStage: async (stageId) => {
        calls.push(['saveStage', stageId])
        return { ok: true, data: { stageId } }
      },
      addJourneyRecord: async (record) => {
        calls.push(['addJourneyRecord', record])
        return { ok: false, error: { message: 'write failed' } }
      }
    })
  })

  const result = await controller.save(form)
  assert.deepEqual(calls, [
    ['saveStage', 'surgery-recovery'],
    ['addJourneyRecord', { stageId: 'surgery-recovery', moodId: 'tired', note: '今天有点累。', visibility: 'private' }]
  ])
  assert.deepEqual(result, {
    ok: false,
    error: {
      message: '没有保存成功，请再试一次',
      detail: '治疗阶段可能已经更新，但今天的记录尚未确认；再次保存可以安全重试，不会重复记录。'
    },
    data: form
  })
})

test('progress save keeps form data on a rejected persistence promise and never calls the repository for invalid data', async () => {
  const form = { stageId: 'surgery-recovery', moodId: 'sad', note: '还在这里。' }
  const rejected = createProgressController({
    repository: repositoryWith({ saveStage: async () => { throw new Error('offline') } })
  })
  const unused = createProgressController({
    repository: repositoryWith({
      saveStage: async () => { throw new Error('should not call') },
      addJourneyRecord: async () => { throw new Error('should not call') }
    })
  })

  assert.deepEqual(await rejected.save(form), { ok: false, error: { message: '没有保存成功，请再试一次' }, data: form })
  assert.deepEqual(await unused.save({ stageId: 'bad', moodId: 'sad', note: '' }), {
    ok: false,
    error: { message: '请选择有效的治疗阶段。' },
    data: { stageId: 'bad', moodId: 'sad', note: '' }
  })
})

test('progress retains a stable operation ID after partial success so a retry is safe', async () => {
  const form = { stageId: 'surgery-recovery', moodId: 'calm', note: '留给自己' }
  const calls = []
  let attempt = 0
  const controller = createProgressController({
    repository: repositoryWith({
      saveStage: async () => { calls.push('stage'); return { ok: true, data: {} } },
      addJourneyRecord: async (record) => {
        calls.push(record.operationId)
        attempt += 1
        return attempt === 1 ? { ok: false, error: { message: 'ambiguous' } } : { ok: true, data: { id: 'one' } }
      }
    })
  })

  const first = await controller.save(form, 'op_abcdefghijklmnop')
  const retry = await controller.save(form, 'op_abcdefghijklmnop')

  assert.equal(first.ok, false)
  assert.equal(first.error.message, '没有保存成功，请再试一次')
  assert.match(first.error.detail, /治疗阶段可能已经更新/)
  assert.equal(retry.ok, true)
  assert.deepEqual(calls, ['stage', 'op_abcdefghijklmnop', 'stage', 'op_abcdefghijklmnop'])
})

test('progress keeps one in-flight transaction across hide and show and handles success once', async () => {
  let resolveRecord
  const calls = []
  const definition = createProgressPageDefinition({
    createOperationId: () => 'op_abcdefghijklmnop',
    getRepository: () => repositoryWith({
      saveStage: async () => { calls.push('stage'); return { ok: true, data: {} } },
      addJourneyRecord: (record) => {
        calls.push(record.operationId)
        return new Promise((resolve) => { resolveRecord = resolve })
      }
    }),
    returnToJourney: () => calls.push('return')
  })
  const page = { data: Object.assign({}, definition.data, { viewState: 'ready', form: { stageId: 'surgery-recovery', moodId: 'calm', note: '' } }), setData(patch) { Object.assign(this.data, patch) }, loadProgress: definition.loadProgress }

  const first = definition.onSave.call(page)
  await Promise.resolve(); await Promise.resolve()
  definition.onHide.call(page)
  await definition.onShow.call(page)
  const second = definition.onSave.call(page)
  resolveRecord({
    ok: true,
    data: {
      id: '1-1',
      createdAt: 1,
      stageId: 'surgery-recovery',
      moodId: 'calm',
      note: '',
      visibility: 'private'
    }
  })
  await Promise.all([first, second])

  assert.deepEqual(calls, ['stage', 'op_abcdefghijklmnop'])
  assert.deepEqual(page.data.timeline.map((item) => item.id), ['1-1'])
})

test('progress ignores edits while an operation is in flight', () => {
  const definition = createProgressPageDefinition()
  const page = {
    _submission: { settled: false },
    data: Object.assign({}, definition.data, { form: { stageId: 'surgery-recovery', moodId: 'calm', note: '' } }),
    setData(patch) { Object.assign(this.data, patch) }
  }

  definition.onMoodSelect.call(page, { currentTarget: { dataset: { moodId: 'sad' } } })
  definition.onNoteInput.call(page, { detail: { value: 'edited' } })

  assert.deepEqual(page.data.form, { stageId: 'surgery-recovery', moodId: 'calm', note: '' })
})

test('progress page prevents a duplicate save, stays, and resets only mood and note', async () => {
  let resolveSave
  const calls = []
  const definition = createProgressPageDefinition({
    getRepository: () => repositoryWith({
      saveStage: async (stageId) => {
        calls.push(['stage', stageId])
        return { ok: true, data: { stageId } }
      },
      addJourneyRecord: () => new Promise((resolve) => { resolveSave = resolve })
    }),
    returnToJourney: () => calls.push(['return'])
  })
  const page = {
    data: Object.assign({}, definition.data, { form: { stageId: 'surgery-recovery', moodId: 'calm', note: '' } }),
    setData(patch) { Object.assign(this.data, patch) }
  }

  const first = definition.onSave.call(page)
  const second = definition.onSave.call(page)
  await Promise.resolve()
  await Promise.resolve()
  assert.equal(page.data.isSaving, true)
  assert.deepEqual(calls, [['stage', 'surgery-recovery']])
  resolveSave({
    ok: true,
    data: {
      id: '1-1',
      createdAt: 1,
      stageId: 'surgery-recovery',
      moodId: 'calm',
      note: '',
      visibility: 'private'
    }
  })
  await Promise.all([first, second])

  assert.deepEqual(calls, [['stage', 'surgery-recovery']])
  assert.deepEqual(page.data.form, { stageId: 'surgery-recovery', moodId: '', note: '' })
  assert.equal(page.data.noteCount, 0)
  assert.equal(page.data.saveNotice, '已保存到本机')
  assert.deepEqual(page.data.timeline.map((item) => item.id), ['1-1'])
  assert.equal(page._submission, null)
})

test('progress returns to journey only from the explicit action', () => {
  const calls = []
  const definition = createProgressPageDefinition({
    returnToJourney: () => calls.push('return')
  })

  definition.onReturnToJourney.call({})

  assert.deepEqual(calls, ['return'])
})

test('progress page ignores a profile response that arrives after the page is hidden', async () => {
  let resolveProfile
  const definition = createProgressPageDefinition({
    getRepository: () => repositoryWith({
      getProfile: () => new Promise((resolve) => { resolveProfile = resolve })
    })
  })
  const page = {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }

  const pending = definition.loadProgress.call(page)
  definition.onHide.call(page)
  resolveProfile({ ok: true, data: validProfile() })
  await pending

  assert.equal(page.data.viewState, 'loading')
  assert.equal(page.data.form.stageId, '')
})

test('progress page clears an abandoned saving state when it becomes visible again', async () => {
  const definition = createProgressPageDefinition({ getRepository: () => repositoryWith() })
  const page = {
    data: Object.assign({}, definition.data, { isSaving: true }),
    setData(patch) { Object.assign(this.data, patch) },
    loadProgress: definition.loadProgress
  }

  await definition.loadProgress.call(page)

  assert.equal(page.data.isSaving, false)
  assert.equal(page.data.viewState, 'ready')
})

test('progress lifecycle reload preserves every field after the user edits the initialized form', async () => {
  const definition = createProgressPageDefinition({
    getRepository: () => repositoryWith({
      getProfile: async () => ({ ok: true, data: validProfile() })
    })
  })
  const page = {
    data: Object.assign({}, definition.data, {
      form: Object.assign({}, definition.data.form)
    }),
    setData(patch) { Object.assign(this.data, patch) },
    loadProgress() {
      this._lastLoad = definition.loadProgress.call(this)
      return this._lastLoad
    }
  }

  definition.onShow.call(page)
  await page._lastLoad
  definition.onStageSelect.call(page, { detail: { stageId: 'follow-up-life' } })
  definition.onMoodSelect.call(page, { currentTarget: { dataset: { moodId: 'sad' } } })
  definition.onNoteInput.call(page, { detail: { value: '这些还想留在这里。' } })
  definition.onHide.call(page)
  definition.onShow.call(page)
  await page._lastLoad

  assert.deepEqual(page.data.form, {
    stageId: 'follow-up-life',
    moodId: 'sad',
    note: '这些还想留在这里。'
  })
  assert.equal(page.data.noteCount, 9)
})

test('local clear confirmation names every local category and requires explicit confirmation', async () => {
  let modalOptions
  const confirmed = await requestClearConfirmation((options) => {
    modalOptions = options
    options.success({ confirm: false, cancel: true })
  })

  assert.equal(confirmed, false)
  assert.equal(modalOptions.confirmText, '确认清除')
  assert.equal(modalOptions.cancelText, '先保留')
  assert.match(modalOptions.content, /治疗阶段/)
  assert.match(modalOptions.content, /隐私同意/)
  assert.match(modalOptions.content, /自定义感受标签/)
  assert.match(modalOptions.content, /全部私密记录/)
  assert.match(modalOptions.content, /无法恢复/)
  assert.match(modalOptions.content, /删除当前设备/)
})

test('local clear confirmation cancels safely when the native modal cannot be opened', async () => {
  const outcome = await Promise.race([
    requestClearConfirmation(() => false),
    new Promise((resolve) => setImmediate(() => resolve('still-pending')))
  ])

  assert.equal(outcome, false)
})

test('progress default modal boundary settles promise confirm, cancel and rejection', async (t) => {
  const previousWx = global.wx
  t.after(() => { global.wx = previousWx })
  const calls = []
  const repository = repositoryWith({
    clearLocalDemoData: async () => { calls.push('clear'); return { ok: true, data: null } }
  })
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
    const definition = createProgressPageDefinition({
      getRepository: () => repository,
      reLaunchOnboarding: async () => { calls.push('relaunch'); return true }
    })
    const page = {
      data: Object.assign({}, definition.data, { viewState: 'ready' }),
      setData(patch) { Object.assign(this.data, patch) }
    }

    const result = await settleConfirmationWithoutHanging(definition.onClearLocalData.call(page))

    assert.notEqual(result, PENDING_CONFIRMATION, `${scenario.label} did not settle`)
    assert.equal(Boolean(result.data && result.data.cancelled), scenario.cancelled, scenario.label)
  }
  assert.deepEqual(calls, ['clear', 'relaunch'])
})

test('progress local clear cancel is a no-op while verified success relaunches onboarding once', async () => {
  const calls = []
  let confirm = false
  const definition = createProgressPageDefinition({
    confirmClearLocalData: async () => confirm,
    getRepository: () => repositoryWith({
      clearLocalDemoData: async () => { calls.push('clear'); return { ok: true, data: null } }
    }),
    reLaunchOnboarding: async () => { calls.push('relaunch'); return true }
  })
  const page = {
    data: Object.assign({}, definition.data, {
      viewState: 'ready',
      form: { stageId: 'surgery-recovery', moodId: 'sad', note: '保留表单' }
    }),
    setData(patch) { Object.assign(this.data, patch) }
  }

  const cancelled = await definition.onClearLocalData.call(page)
  confirm = true
  const cleared = await definition.onClearLocalData.call(page)

  assert.equal(cancelled.data.cancelled, true)
  assert.equal(cleared.ok, true)
  assert.deepEqual(calls, ['clear', 'relaunch'])
})

test('progress keeps the page and form after a partial clear failure, then allows retry', async () => {
  const calls = []
  let attempt = 0
  const definition = createProgressPageDefinition({
    confirmClearLocalData: async () => true,
    getRepository: () => repositoryWith({
      clearLocalDemoData: async () => {
        attempt += 1
        return attempt === 1
          ? { ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: '部分数据可能已经移除，你可以再试一次。' } }
          : { ok: true, data: null }
      }
    }),
    reLaunchOnboarding: async () => { calls.push('relaunch'); return true }
  })
  const form = { stageId: 'surgery-recovery', moodId: 'sad', note: '这一页先保留' }
  const page = {
    data: Object.assign({}, definition.data, { viewState: 'ready', form }),
    setData(patch) { Object.assign(this.data, patch) }
  }

  const first = await definition.onClearLocalData.call(page)
  assert.equal(first.ok, false)
  assert.deepEqual(page.data.form, form)
  assert.match(page.data.clearError, /部分数据可能已经移除/)
  assert.equal(page.data.isClearing, false)

  const retry = await definition.onClearLocalData.call(page)
  assert.equal(retry.ok, true)
  assert.deepEqual(calls, ['relaunch'])
})

test('progress reports cleared data calmly when onboarding relaunch fails', async () => {
  const calls = []
  const definition = createProgressPageDefinition({
    confirmClearLocalData: async () => true,
    getRepository: () => repositoryWith({
      clearLocalDemoData: async () => { calls.push('clear'); return { ok: true, data: null } }
    }),
    reLaunchOnboarding: async () => { calls.push('relaunch'); return false }
  })
  const page = {
    data: Object.assign({}, definition.data, { viewState: 'ready' }),
    setData(patch) { Object.assign(this.data, patch) }
  }

  const result = await definition.onClearLocalData.call(page)

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'NAVIGATION_FAILED')
  assert.equal(page.data.isClearing, false)
  assert.equal(page.data.clearError, '')
  assert.equal(page.data.clearNotice, CLEAR_NAVIGATION_NOTICE)
  assert.deepEqual(calls, ['clear', 'relaunch'])
})

test('progress duplicate clear taps share one verified clear and one awaited relaunch', async () => {
  let resolveNavigation
  let markNavigationStarted
  const navigationStarted = new Promise((resolve) => { markNavigationStarted = resolve })
  const calls = []
  const definition = createProgressPageDefinition({
    confirmClearLocalData: async () => true,
    getRepository: () => repositoryWith({
      clearLocalDemoData: async () => { calls.push('clear'); return { ok: true, data: null } }
    }),
    reLaunchOnboarding: () => {
      calls.push('relaunch')
      markNavigationStarted()
      return new Promise((resolve) => { resolveNavigation = resolve })
    }
  })
  const page = {
    data: Object.assign({}, definition.data, { viewState: 'ready' }),
    setData(patch) { Object.assign(this.data, patch) }
  }

  const first = definition.onClearLocalData.call(page)
  const duplicate = definition.onClearLocalData.call(page)
  await navigationStarted

  assert.equal(page.data.isClearing, true)
  assert.deepEqual(calls, ['clear', 'relaunch'])
  resolveNavigation(false)
  const [firstResult, duplicateResult] = await Promise.all([first, duplicate])

  assert.deepEqual(duplicateResult, firstResult)
  assert.equal(page.data.isClearing, false)
  assert.equal(page.data.clearNotice, CLEAR_NAVIGATION_NOTICE)
  assert.deepEqual(calls, ['clear', 'relaunch'])
})

test('progress and companion bottom navigation expose only journey and profile', () => {
  const calls = []
  const previousWx = global.wx
  global.wx = {
    reLaunch: ({ url }) => calls.push(['relaunch', url])
  }
  const progress = createProgressPageDefinition({
    navigateFromBottomNav: () => calls.push('progress-journey')
  })
  const companion = createCompanionPageDefinition({
    navigateFromBottomNav: () => calls.push('companion-journey')
  })

  try {
    progress.onNavSelect({ detail: { id: 'journey' } })
    progress.onNavSelect({ detail: { id: 'profile' } })
    progress.onNavSelect({ detail: { id: 'groups' } })
    companion.onNavSelect({ detail: { id: 'journey' } })
    companion.onNavSelect({ detail: { id: 'profile' } })
    companion.onNavSelect({ detail: { id: 'square' } })

    assert.deepEqual(calls, [
      'progress-journey',
      ['relaunch', '/pages/profile/profile'],
      'companion-journey',
      ['relaunch', '/pages/profile/profile']
    ])
  } finally {
    global.wx = previousWx
  }
})

test('companion selection updates every guidance block and saves the feeling for the journey', async () => {
  const saves = []
  const definition = createCompanionPageDefinition({
    getRepository: () => ({
      saveCompanionFeeling: async (feelingId) => {
        saves.push(feelingId)
        return { ok: true, data: { feelingId, updatedAt: 1 } }
      }
    })
  })
  const page = {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }

  await definition.onFeelingSelect.call(page, {
    currentTarget: { dataset: { feelingId: 'okay' } }
  })

  assert.equal(page.data.selectedFeelingId, 'okay')
  assert.equal(page.data.care.guidanceTitle, '允许今天就是还不错')
  assert.equal(page.data.care.supportTitle, '想把这份轻松保存下来')
  assert.equal(page.data.care.journeyCopy, '把今天的好收下')
  assert.deepEqual(saves, ['okay'])
})

test('companion restores the latest locally saved feeling when reopened', async () => {
  const definition = createCompanionPageDefinition({
    getRepository: () => ({
      getCompanionFeeling: async () => ({ ok: true, data: { feelingId: 'reassured', updatedAt: 1 } })
    })
  })
  const page = {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }

  await definition.loadSavedFeeling.call(page)

  assert.equal(page.data.selectedFeelingId, 'reassured')
  assert.equal(page.data.care.pose, 'reassured')
})

test('returnToJourney falls back to a journey relaunch when native back navigation fails', () => {
  const previousWx = global.wx
  const calls = []
  global.wx = {
    navigateBack(options) {
      calls.push(['back', options.delta])
      options.fail()
    },
    reLaunch(options) { calls.push(['relaunch', options.url]) }
  }

  try {
    returnToJourney()
    assert.deepEqual(calls, [['back', 1], ['relaunch', '/pages/journey/journey']])
  } finally {
    global.wx = previousWx
  }
})

test('progress and companion markup make privacy, canonical choices, calm care, and urgent support observable', () => {
  const progressSource = fs.readFileSync(progressPage, 'utf8')
  const companionSource = fs.readFileSync(companionPage, 'utf8')
  const companionDomainSource = fs.readFileSync(companionDomain, 'utf8')
  const companion = createCompanionPageDefinition()

  assert.match(progressSource, /<stage-path[^>]*stages="{{stages}}"/)
  assert.match(progressSource, /wx:for="{{moods}}"/)
  assert.match(progressSource, /bindtap="onToggleCustomMood"[^>]*>\+ 自定义感受/)
  assert.match(progressSource, /maxlength="12"[^>]*bindinput="onCustomMoodInput"/)
  assert.match(progressSource, /bindtap="onSaveCustomMood"/)
  assert.match(progressSource, /保存后，下次记录时还能继续选择/)
  assert.match(progressSource, /只记录给自己/)
  assert.doesNotMatch(progressSource, /分享|公开|公开互助|switch/)
  assert.match(progressSource, /maxlength="200"/)
  assert.match(progressSource, /bindtap="onSave"/)
  assert.match(progressSource, /本机数据与隐私/)
  assert.match(progressSource, /bindtap="onClearLocalData"[^>]*>清除本机数据/)
  assert.match(progressSource, /\{\{clearNotice\}\}/)
  assert.match(progressSource, /<bottom-nav[^>]*bind:select="onNavSelect"/)
  assert.doesNotMatch(progressSource, /bind:future|onFuture|下一阶段开放/)

  assert.deepEqual(companion.data.feelings.map((item) => item.label), [
    '害怕', '难过', '疲惫', '只想安静一下', '平静', '安心', '有一点力量', '今天还不错'
  ])
  for (const copy of ['我在这里陪你', '先陪自己慢慢呼吸', 'guidanceTitle', 'guidanceCopy', 'supportTitle', 'supportCopy']) {
    assert.match(companionSource, new RegExp(copy))
  }
  assert.match(companionDomainSource, /12356/)
  assert.match(companionSource, /任何时候想多一双耳朵/)
  assert.doesNotMatch(`${companionSource}\n${companionDomainSource}`, /危险|伤害/)
  assert.match(companionSource, /companion__urgent-card/)
  assert.match(companionSource, /<bottom-nav[^>]*bind:select="onNavSelect"/)
  assert.doesNotMatch(companionSource, /bind:future|onFuture|下一阶段开放/)
  assert.doesNotMatch(companionSource, /<input|<textarea|<form|治疗方案|诊断|保证|医生排名/)
})

test('progress renders the complete timeline between save and privacy controls', () => {
  const source = fs.readFileSync(progressPage, 'utf8')
  const saveIndex = source.indexOf('bindtap="onSave"')
  const timelineIndex = source.indexOf('我的小步时间线')
  const privacyIndex = source.indexOf('本机数据与隐私')

  assert.ok(saveIndex >= 0 && timelineIndex > saveIndex && privacyIndex > timelineIndex)
  assert.match(source, /wx:for="{{timeline}}"/)
  for (const field of ['dateLabel', 'timeLabel', 'stageLabel', 'moodLabel']) {
    assert.match(source, new RegExp(`item\\.${field}`))
  }
  assert.match(source, /item\.note \|\| '你为自己留下一次安静的记录。'/)
  assert.match(source, /bindtap="onReturnToJourney"/)
})
