const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  OLD_REMINDER_GUIDANCE,
  createWellnessRemindersPageDefinition: createRemindersPageDefinition
} = require('../../miniprogram/subpackages/wellness/pages/reminders/reminders')

const NOW = new Date(2026, 7, 12, 8, 0).getTime()

function createWellnessRemindersPageDefinition(options = {}) {
  return createRemindersPageDefinition({
    getJourneyRepository: () => ({
      getProfile: async () => successful({ consent: { accepted: true, version: 'v1', updatedAt: NOW } })
    }),
    ...options
  })
}

function successful(data) { return { ok: true, data } }

function persistFontSize(definition, page, level) {
  const previousWx = global.wx
  global.wx = { getStorageSync: () => 'standard', setStorageSync() {} }
  try {
    return definition.onGlobalFontSizeChange.call(page, { detail: { level } })
  } finally {
    if (previousWx === undefined) delete global.wx
    else global.wx = previousWx
  }
}

function preferences(overrides = {}) {
  return {
    schemaVersion: 1,
    preferredWeightUnit: 'kg',
    sleepReminder: {
      enabled: false,
      time: '22:00',
      phoneCalendarFingerprint: null,
      phoneCalendarState: 'not-added'
    },
    weightReminder: {
      enabled: false,
      time: '09:00',
      phoneCalendarFingerprint: null,
      phoneCalendarState: 'not-added'
    },
    updatedAt: NOW,
    ...overrides
  }
}

function fakeRepository(initial = preferences(), overrides = {}) {
  let current = JSON.parse(JSON.stringify(initial))
  const saves = []
  return {
    saves,
    get current() { return current },
    async getPreferences() { return successful(JSON.parse(JSON.stringify(current))) },
    async savePreferences(input) {
      saves.push(JSON.parse(JSON.stringify(input)))
      current = { schemaVersion: 1, ...JSON.parse(JSON.stringify(input)), updatedAt: NOW }
      return successful(JSON.parse(JSON.stringify(current)))
    },
    ...overrides
  }
}

function pageFor(definition) {
  return {
    data: JSON.parse(JSON.stringify(definition.data)),
    setData(patch) { Object.assign(this.data, patch) }
  }
}

async function loadPage(definition) {
  const page = pageFor(definition)
  await definition.onLoad.call(page)
  return page
}

test('loads independent 22:00 sleep and 09:00 weight defaults', async () => {
  const definition = createWellnessRemindersPageDefinition({
    getWellnessRepository: () => fakeRepository(),
    now: () => NOW
  })
  const page = await loadPage(definition)
  assert.equal(page.data.viewState, 'ready')
  assert.deepEqual(
    [page.data.sleepReminder.enabled, page.data.sleepReminder.time, page.data.weightReminder.enabled, page.data.weightReminder.time],
    [false, '22:00', false, '09:00']
  )
})

test('saves independent local toggles and times without invoking native calendar', async () => {
  const repository = fakeRepository()
  let nativeCalls = 0
  const definition = createWellnessRemindersPageDefinition({
    getWellnessRepository: () => repository,
    addDailyWellnessReminder: async () => { nativeCalls += 1; return successful({ calendarState: 'added' }) },
    now: () => NOW
  })
  const page = await loadPage(definition)

  definition.onToggleChange.call(page, { currentTarget: { dataset: { kind: 'sleep' } }, detail: { value: true } })
  definition.onTimeChange.call(page, { currentTarget: { dataset: { kind: 'sleep' } }, detail: { value: '23:15' } })
  definition.onToggleChange.call(page, { currentTarget: { dataset: { kind: 'weight' } }, detail: { value: true } })
  const result = await definition.onSavePreferences.call(page)

  assert.equal(result.ok, true)
  assert.equal(nativeCalls, 0)
  assert.equal(repository.saves.length, 1)
  assert.deepEqual(repository.saves[0], {
    preferredWeightUnit: 'kg',
    sleepReminder: {
      enabled: true, time: '23:15', phoneCalendarFingerprint: null, phoneCalendarState: 'not-added'
    },
    weightReminder: {
      enabled: true, time: '09:00', phoneCalendarFingerprint: null, phoneCalendarState: 'not-added'
    }
  })
  assert.equal(page.data.hasUnsavedChanges, false)
})

test('requires local save and explicit modal confirmation before phone-calendar sync', async () => {
  const repository = fakeRepository()
  const confirmations = []
  const nativeCalls = []
  let confirmed = false
  const definition = createWellnessRemindersPageDefinition({
    getWellnessRepository: () => repository,
    confirmPhoneCalendar: async (details) => { confirmations.push(details); return confirmed },
    addDailyWellnessReminder: async (kind, time) => {
      nativeCalls.push([kind, time])
      return successful({
        kind,
        calendarState: 'added',
        addedAt: NOW,
        addedFingerprint: 'fp_dbbe0472',
        lastErrorCode: null
      })
    },
    now: () => NOW
  })
  const page = await loadPage(definition)

  definition.onToggleChange.call(page, { currentTarget: { dataset: { kind: 'weight' } }, detail: { value: true } })
  assert.equal((await definition.onAddPhoneCalendar.call(page, { currentTarget: { dataset: { kind: 'weight' } } })).ok, false)
  assert.match(page.data.calendarMessages.weight, /先保存本机提醒设置/)
  assert.equal(confirmations.length, 0)
  assert.equal(nativeCalls.length, 0)

  await definition.onSavePreferences.call(page)
  const cancelled = await definition.onAddPhoneCalendar.call(page, { currentTarget: { dataset: { kind: 'weight' } } })
  assert.equal(cancelled.ok, false)
  assert.equal(nativeCalls.length, 0)

  confirmed = true
  const added = await definition.onAddPhoneCalendar.call(page, { currentTarget: { dataset: { kind: 'weight' } } })
  assert.equal(added.ok, true)
  assert.deepEqual(nativeCalls, [['weight', '09:00']])
  assert.match(confirmations.at(-1).content, /记录体重/)
  assert.match(confirmations.at(-1).content, /09:00/)
  assert.match(confirmations.at(-1).content, /每天/)
  assert.equal(repository.current.weightReminder.phoneCalendarState, 'added')
  assert.equal(repository.current.weightReminder.phoneCalendarFingerprint, 'fp_dbbe0472')
})

test('shows denied, unsupported, and failed device states as retryable without claiming success', async () => {
  for (const [calendarState, copy] of [
    ['denied', /日历权限/],
    ['unsupported', /暂不支持/],
    ['failed', /没有添加成功/]
  ]) {
    const repository = fakeRepository(preferences({
      weightReminder: { enabled: true, time: '09:00', phoneCalendarFingerprint: null, phoneCalendarState: 'not-added' }
    }))
    const definition = createWellnessRemindersPageDefinition({
      getWellnessRepository: () => repository,
      confirmPhoneCalendar: async () => true,
      addDailyWellnessReminder: async (kind) => successful({
        kind, calendarState, addedAt: null, addedFingerprint: null, lastErrorCode: calendarState
      }),
      now: () => NOW
    })
    const page = await loadPage(definition)
    const result = await definition.onAddPhoneCalendar.call(page, { currentTarget: { dataset: { kind: 'weight' } } })
    assert.equal(result.ok, true)
    assert.equal(page.data.calendarStates.weight, calendarState)
    assert.equal(page.data.calendarRetryable.weight, true)
    assert.match(page.data.calendarMessages.weight, copy)
    assert.doesNotMatch(page.data.calendarMessages.weight, /已成功添加/)
    assert.equal(repository.current.weightReminder.phoneCalendarState, 'not-added')
    assert.equal(repository.current.weightReminder.phoneCalendarFingerprint, null)
  }
})

test('does not silently duplicate an unchanged added fingerprint', async () => {
  let confirmations = 0
  let nativeCalls = 0
  const definition = createWellnessRemindersPageDefinition({
    getWellnessRepository: () => fakeRepository(preferences({
      sleepReminder: {
        enabled: true, time: '22:00', phoneCalendarFingerprint: 'fp_ro53za', phoneCalendarState: 'added'
      }
    })),
    confirmPhoneCalendar: async () => { confirmations += 1; return true },
    addDailyWellnessReminder: async () => { nativeCalls += 1; return successful({ calendarState: 'added' }) },
    now: () => NOW
  })
  const page = await loadPage(definition)
  const result = await definition.onAddPhoneCalendar.call(page, { currentTarget: { dataset: { kind: 'sleep' } } })
  assert.equal(result.ok, true)
  assert.equal(result.data.calendarState, 'already-added')
  assert.equal(confirmations, 0)
  assert.equal(nativeCalls, 0)
  assert.match(page.data.calendarMessages.sleep, /已标记为添加/)
})

test('changed added time becomes unknown and requires old-entry confirmation before retrying native sync', async () => {
  const repository = fakeRepository(preferences({
    sleepReminder: {
      enabled: true, time: '22:00', phoneCalendarFingerprint: 'fp_ro53za', phoneCalendarState: 'added'
    }
  }))
  const confirmations = []
  let nativeCalls = 0
  let confirmed = false
  const definition = createWellnessRemindersPageDefinition({
    getWellnessRepository: () => repository,
    confirmPhoneCalendar: async (details) => { confirmations.push(details); return confirmed },
    addDailyWellnessReminder: async () => {
      nativeCalls += 1
      return successful({ kind: 'sleep', calendarState: 'added', addedAt: NOW, addedFingerprint: 'fp_db750feb', lastErrorCode: null })
    },
    now: () => NOW
  })
  const page = await loadPage(definition)

  definition.onTimeChange.call(page, { currentTarget: { dataset: { kind: 'sleep' } }, detail: { value: '23:00' } })
  await definition.onSavePreferences.call(page)
  assert.equal(repository.current.sleepReminder.phoneCalendarState, 'unknown')
  assert.equal(repository.current.sleepReminder.phoneCalendarFingerprint, 'fp_ro53za')
  assert.equal(page.data.calendarMessages.sleep, OLD_REMINDER_GUIDANCE)
  assert.equal(page.data.calendarMetadataPending.sleep, false)
  assert.equal(nativeCalls, 0)

  await definition.onAddPhoneCalendar.call(page, { currentTarget: { dataset: { kind: 'sleep' } } })
  assert.equal(confirmations.at(-1).needsOldRemoval, true)
  assert.match(confirmations.at(-1).content, new RegExp(OLD_REMINDER_GUIDANCE))
  assert.equal(nativeCalls, 0)

  confirmed = true
  await definition.onAddPhoneCalendar.call(page, { currentTarget: { dataset: { kind: 'sleep' } } })
  assert.equal(nativeCalls, 1)
  assert.equal(repository.current.sleepReminder.phoneCalendarState, 'added')
  assert.equal(repository.current.sleepReminder.phoneCalendarFingerprint, 'fp_db750feb')
})

test('native success with failed metadata persistence stays unknown and retries metadata without another native add', async () => {
  let saveCalls = 0
  let nativeCalls = 0
  const initial = preferences({
    weightReminder: { enabled: true, time: '09:00', phoneCalendarFingerprint: null, phoneCalendarState: 'not-added' }
  })
  let current = initial
  let addedSaveFailed = false
  const repository = {
    async getPreferences() { return successful(current) },
    async savePreferences(input) {
      saveCalls += 1
      if (input.weightReminder.phoneCalendarState === 'added' && !addedSaveFailed) {
        addedSaveFailed = true
        return { ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: '状态没有保存成功。' } }
      }
      current = { schemaVersion: 1, ...input, updatedAt: NOW }
      return successful(current)
    }
  }
  const definition = createWellnessRemindersPageDefinition({
    getWellnessRepository: () => repository,
    confirmPhoneCalendar: async () => true,
    addDailyWellnessReminder: async () => {
      nativeCalls += 1
      return successful({ kind: 'weight', calendarState: 'added', addedAt: NOW, addedFingerprint: 'fp_dbbe0472', lastErrorCode: null })
    },
    now: () => NOW
  })
  const page = await loadPage(definition)

  await definition.onAddPhoneCalendar.call(page, { currentTarget: { dataset: { kind: 'weight' } } })
  assert.equal(nativeCalls, 1)
  assert.equal(page.data.calendarStates.weight, 'unknown')
  assert.equal(page.data.calendarRetryable.weight, true)
  assert.equal(page.data.calendarMetadataPending.weight, true)
  assert.match(page.data.calendarMessages.weight, /可能已添加/)
  assert.doesNotMatch(page.data.calendarMessages.weight, /已成功添加/)

  const blockedDuplicate = await definition.onAddPhoneCalendar.call(page, { currentTarget: { dataset: { kind: 'weight' } } })
  assert.equal(blockedDuplicate.ok, false)
  assert.equal(blockedDuplicate.error.code, 'CALENDAR_METADATA_PENDING')
  assert.equal(nativeCalls, 1)

  const retried = await definition.onRetryCalendarMetadata.call(page, { currentTarget: { dataset: { kind: 'weight' } } })
  assert.equal(retried.ok, true)
  assert.equal(nativeCalls, 1)
  assert.equal(page.data.calendarStates.weight, 'added')
  assert.equal(page.data.calendarMetadataPending.weight, false)
  assert.equal(current.weightReminder.phoneCalendarFingerprint, 'fp_dbbe0472')
})

test('persists unknown before native add so reload cannot blindly repeat after added metadata fails', async () => {
  let current = preferences({
    weightReminder: { enabled: true, time: '09:00', phoneCalendarFingerprint: null, phoneCalendarState: 'not-added' }
  })
  const events = []
  const repository = {
    async getPreferences() { return successful(JSON.parse(JSON.stringify(current))) },
    async savePreferences(input) {
      const state = input.weightReminder.phoneCalendarState
      events.push(`save:${state}`)
      if (state === 'added') {
        return { ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: '状态没有保存成功。' } }
      }
      current = { schemaVersion: 1, ...JSON.parse(JSON.stringify(input)), updatedAt: NOW }
      return successful(JSON.parse(JSON.stringify(current)))
    }
  }
  let nativeCalls = 0
  const firstDefinition = createWellnessRemindersPageDefinition({
    getWellnessRepository: () => repository,
    confirmPhoneCalendar: async () => true,
    addDailyWellnessReminder: async () => {
      events.push('native')
      nativeCalls += 1
      return successful({ kind: 'weight', calendarState: 'added', addedAt: NOW, addedFingerprint: 'fp_dbbe0472', lastErrorCode: null })
    },
    now: () => NOW
  })
  const firstPage = await loadPage(firstDefinition)
  await firstDefinition.onAddPhoneCalendar.call(firstPage, { currentTarget: { dataset: { kind: 'weight' } } })

  assert.deepEqual(events, ['save:unknown', 'native', 'save:added'])
  assert.equal(current.weightReminder.phoneCalendarState, 'unknown')
  assert.equal(current.weightReminder.phoneCalendarFingerprint, 'fp_dbbe0472')

  const reloadConfirmations = []
  const secondDefinition = createWellnessRemindersPageDefinition({
    getWellnessRepository: () => repository,
    confirmPhoneCalendar: async (details) => { reloadConfirmations.push(details); return false },
    addDailyWellnessReminder: async () => { nativeCalls += 1; return successful({ calendarState: 'added' }) },
    now: () => NOW
  })
  const secondPage = await loadPage(secondDefinition)
  assert.equal(secondPage.data.calendarStates.weight, 'unknown')
  assert.equal(secondPage.data.calendarMessages.weight, OLD_REMINDER_GUIDANCE)

  await secondDefinition.onAddPhoneCalendar.call(secondPage, { currentTarget: { dataset: { kind: 'weight' } } })
  assert.equal(reloadConfirmations.length, 1)
  assert.equal(reloadConfirmations[0].needsOldRemoval, true)
  assert.equal(nativeCalls, 1)
})

test('coalesces repeated calendar taps while confirmation and the native add are in flight', async () => {
  let nativeCalls = 0
  let finishNative
  let markNativeStarted
  const nativeStarted = new Promise((resolve) => { markNativeStarted = resolve })
  const nativeResult = new Promise((resolve) => { finishNative = resolve })
  const definition = createWellnessRemindersPageDefinition({
    getWellnessRepository: () => fakeRepository(preferences({
      sleepReminder: { enabled: true, time: '22:00', phoneCalendarFingerprint: null, phoneCalendarState: 'not-added' }
    })),
    confirmPhoneCalendar: async () => true,
    addDailyWellnessReminder: async () => {
      nativeCalls += 1
      markNativeStarted()
      return nativeResult
    },
    now: () => NOW
  })
  const page = await loadPage(definition)
  const event = { currentTarget: { dataset: { kind: 'sleep' } } }

  const first = definition.onAddPhoneCalendar.call(page, event)
  const second = definition.onAddPhoneCalendar.call(page, event)
  await nativeStarted
  assert.equal(nativeCalls, 1)

  finishNative(successful({ kind: 'sleep', calendarState: 'added', addedAt: NOW, addedFingerprint: 'fp_63ba0766', lastErrorCode: null }))
  const [firstResult, secondResult] = await Promise.all([first, second])
  assert.equal(firstResult.ok, true)
  assert.equal(secondResult.ok, true)
  assert.equal(nativeCalls, 1)
})

test('serializes concurrent sleep and weight metadata merges so both fingerprints survive', async () => {
  let current = preferences({
    sleepReminder: { enabled: true, time: '22:00', phoneCalendarFingerprint: null, phoneCalendarState: 'not-added' },
    weightReminder: { enabled: true, time: '09:00', phoneCalendarFingerprint: null, phoneCalendarState: 'not-added' }
  })
  const repository = {
    async getPreferences() { return successful(JSON.parse(JSON.stringify(current))) },
    async savePreferences(input) {
      await Promise.resolve()
      current = { schemaVersion: 1, ...JSON.parse(JSON.stringify(input)), updatedAt: NOW }
      return successful(JSON.parse(JSON.stringify(current)))
    }
  }
  const nativeCalls = { sleep: 0, weight: 0 }
  const definition = createWellnessRemindersPageDefinition({
    getWellnessRepository: () => repository,
    confirmPhoneCalendar: async () => true,
    addDailyWellnessReminder: async (kind) => {
      nativeCalls[kind] += 1
      return successful({
        kind,
        calendarState: 'added',
        addedAt: NOW,
        addedFingerprint: kind === 'sleep' ? 'fp_63ba0766' : 'fp_dbbe0472',
        lastErrorCode: null
      })
    },
    now: () => NOW
  })
  const page = await loadPage(definition)

  await Promise.all([
    definition.onAddPhoneCalendar.call(page, { currentTarget: { dataset: { kind: 'sleep' } } }),
    definition.onAddPhoneCalendar.call(page, { currentTarget: { dataset: { kind: 'weight' } } })
  ])

  assert.deepEqual(nativeCalls, { sleep: 1, weight: 1 })
  assert.deepEqual(
    [current.sleepReminder.phoneCalendarState, current.sleepReminder.phoneCalendarFingerprint],
    ['added', 'fp_63ba0766']
  )
  assert.deepEqual(
    [current.weightReminder.phoneCalendarState, current.weightReminder.phoneCalendarFingerprint],
    ['added', 'fp_dbbe0472']
  )
})

test('local preference save re-reads and preserves a newer other-kind calendar fingerprint', async () => {
  let current = preferences()
  const repository = {
    async getPreferences() { return successful(JSON.parse(JSON.stringify(current))) },
    async savePreferences(input) {
      current = { schemaVersion: 1, ...JSON.parse(JSON.stringify(input)), updatedAt: NOW }
      return successful(JSON.parse(JSON.stringify(current)))
    }
  }
  const definition = createWellnessRemindersPageDefinition({ getWellnessRepository: () => repository, now: () => NOW })
  const page = await loadPage(definition)
  current = preferences({
    weightReminder: { enabled: true, time: '09:00', phoneCalendarFingerprint: 'fp_dbbe0472', phoneCalendarState: 'added' }
  })

  definition.onToggleChange.call(page, { currentTarget: { dataset: { kind: 'sleep' } }, detail: { value: true } })
  await definition.onSavePreferences.call(page)

  assert.equal(current.sleepReminder.enabled, true)
  assert.deepEqual(
    [current.weightReminder.phoneCalendarState, current.weightReminder.phoneCalendarFingerprint],
    ['added', 'fp_dbbe0472']
  )
})

test('metadata retry re-reads and preserves a newer other-kind calendar fingerprint', async () => {
  let current = preferences({
    weightReminder: { enabled: true, time: '09:00', phoneCalendarFingerprint: null, phoneCalendarState: 'not-added' }
  })
  let failWeightAdded = true
  const repository = {
    async getPreferences() { return successful(JSON.parse(JSON.stringify(current))) },
    async savePreferences(input) {
      if (input.weightReminder.phoneCalendarState === 'added' && failWeightAdded) {
        failWeightAdded = false
        return { ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: '状态没有保存成功。' } }
      }
      current = { schemaVersion: 1, ...JSON.parse(JSON.stringify(input)), updatedAt: NOW }
      return successful(JSON.parse(JSON.stringify(current)))
    }
  }
  const definition = createWellnessRemindersPageDefinition({
    getWellnessRepository: () => repository,
    confirmPhoneCalendar: async () => true,
    addDailyWellnessReminder: async () => successful({
      kind: 'weight', calendarState: 'added', addedAt: NOW, addedFingerprint: 'fp_dbbe0472', lastErrorCode: null
    }),
    now: () => NOW
  })
  const page = await loadPage(definition)
  await definition.onAddPhoneCalendar.call(page, { currentTarget: { dataset: { kind: 'weight' } } })
  current = preferences({
    sleepReminder: { enabled: true, time: '22:00', phoneCalendarFingerprint: 'fp_63ba0766', phoneCalendarState: 'added' },
    weightReminder: current.weightReminder
  })

  await definition.onRetryCalendarMetadata.call(page, { currentTarget: { dataset: { kind: 'weight' } } })

  assert.deepEqual(
    [current.sleepReminder.phoneCalendarState, current.sleepReminder.phoneCalendarFingerprint],
    ['added', 'fp_63ba0766']
  )
  assert.deepEqual(
    [current.weightReminder.phoneCalendarState, current.weightReminder.phoneCalendarFingerprint],
    ['added', 'fp_dbbe0472']
  )
})

test('metadata retry refuses to mark an old fingerprint added after the same reminder time changes', async () => {
  let current = preferences({
    weightReminder: { enabled: true, time: '09:00', phoneCalendarFingerprint: null, phoneCalendarState: 'not-added' }
  })
  let failFirstAddedSave = true
  let nativeCalls = 0
  let allowConfirmation = true
  const confirmations = []
  const repository = {
    async getPreferences() { return successful(JSON.parse(JSON.stringify(current))) },
    async savePreferences(input) {
      if (input.weightReminder.phoneCalendarState === 'added' && failFirstAddedSave) {
        failFirstAddedSave = false
        return { ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: '状态没有保存成功。' } }
      }
      current = { schemaVersion: 1, ...JSON.parse(JSON.stringify(input)), updatedAt: NOW }
      return successful(JSON.parse(JSON.stringify(current)))
    }
  }
  const definition = createWellnessRemindersPageDefinition({
    getWellnessRepository: () => repository,
    confirmPhoneCalendar: async (details) => { confirmations.push(details); return allowConfirmation },
    addDailyWellnessReminder: async () => {
      nativeCalls += 1
      return successful({ kind: 'weight', calendarState: 'added', addedAt: NOW, addedFingerprint: 'fp_dbbe0472', lastErrorCode: null })
    },
    now: () => NOW
  })
  const page = await loadPage(definition)
  await definition.onAddPhoneCalendar.call(page, { currentTarget: { dataset: { kind: 'weight' } } })
  assert.equal(page.data.calendarMetadataPending.weight, true)

  definition.onTimeChange.call(page, { currentTarget: { dataset: { kind: 'weight' } }, detail: { value: '10:00' } })
  await definition.onSavePreferences.call(page)
  const retried = await definition.onRetryCalendarMetadata.call(page, { currentTarget: { dataset: { kind: 'weight' } } })

  assert.equal(retried.ok, false)
  assert.equal(retried.error.code, 'CALENDAR_OPERATION_STALE')
  assert.deepEqual(
    [current.weightReminder.time, current.weightReminder.phoneCalendarState, current.weightReminder.phoneCalendarFingerprint],
    ['10:00', 'unknown', 'fp_dbbe0472']
  )
  assert.equal(page.data.calendarMessages.weight, OLD_REMINDER_GUIDANCE)
  assert.equal(page.data.calendarMetadataPending.weight, false)
  assert.equal(nativeCalls, 1)

  allowConfirmation = false
  await definition.onAddPhoneCalendar.call(page, { currentTarget: { dataset: { kind: 'weight' } } })
  assert.equal(confirmations.at(-1).needsOldRemoval, true)
  assert.equal(nativeCalls, 1)
})

test('native completion stays unknown when the same reminder time changes while the add is in flight', async () => {
  let current = preferences({
    weightReminder: { enabled: true, time: '09:00', phoneCalendarFingerprint: null, phoneCalendarState: 'not-added' }
  })
  const repository = {
    async getPreferences() { return successful(JSON.parse(JSON.stringify(current))) },
    async savePreferences(input) {
      current = { schemaVersion: 1, ...JSON.parse(JSON.stringify(input)), updatedAt: NOW }
      return successful(JSON.parse(JSON.stringify(current)))
    }
  }
  let nativeCalls = 0
  let finishNative
  let markNativeStarted
  const nativeStarted = new Promise((resolve) => { markNativeStarted = resolve })
  const nativeResult = new Promise((resolve) => { finishNative = resolve })
  const definition = createWellnessRemindersPageDefinition({
    getWellnessRepository: () => repository,
    confirmPhoneCalendar: async () => true,
    addDailyWellnessReminder: async () => {
      nativeCalls += 1
      markNativeStarted()
      return nativeResult
    },
    now: () => NOW
  })
  const page = await loadPage(definition)
  const addPromise = definition.onAddPhoneCalendar.call(page, { currentTarget: { dataset: { kind: 'weight' } } })
  await nativeStarted

  definition.onTimeChange.call(page, { currentTarget: { dataset: { kind: 'weight' } }, detail: { value: '10:00' } })
  await definition.onSavePreferences.call(page)
  finishNative(successful({ kind: 'weight', calendarState: 'added', addedAt: NOW, addedFingerprint: 'fp_dbbe0472', lastErrorCode: null }))
  const added = await addPromise

  assert.equal(added.metadataSaved, false)
  assert.equal(added.staleOperation, true)
  assert.deepEqual(
    [current.weightReminder.time, current.weightReminder.phoneCalendarState, current.weightReminder.phoneCalendarFingerprint],
    ['10:00', 'unknown', 'fp_dbbe0472']
  )
  assert.equal(page.data.calendarStates.weight, 'unknown')
  assert.equal(page.data.calendarMessages.weight, OLD_REMINDER_GUIDANCE)
  assert.equal(page.data.calendarMetadataPending.weight, false)
  assert.equal(nativeCalls, 1)
})

test('disabling a possibly added reminder only asks the user to check the phone calendar', async () => {
  const repository = fakeRepository(preferences({
    weightReminder: {
      enabled: true, time: '09:00', phoneCalendarFingerprint: 'fp_dbbe0472', phoneCalendarState: 'added'
    }
  }))
  const definition = createWellnessRemindersPageDefinition({ getWellnessRepository: () => repository, now: () => NOW })
  const page = await loadPage(definition)
  definition.onToggleChange.call(page, { currentTarget: { dataset: { kind: 'weight' } }, detail: { value: false } })
  await definition.onSavePreferences.call(page)
  assert.equal(repository.current.weightReminder.phoneCalendarState, 'unknown')
  assert.match(page.data.calendarMessages.weight, /请检查手机系统日历/)
  assert.doesNotMatch(page.data.calendarMessages.weight, /已删除/)
})

test('uses native time pickers, wrap-safe scalable layout, classified actions, and neutral sharing', () => {
  const wxml = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/reminders/reminders.wxml'), 'utf8')
  const wxss = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/reminders/reminders.wxss'), 'utf8')
  const definition = createWellnessRemindersPageDefinition({ now: () => NOW })

  assert.match(wxml, /class="wellness-reminders \{\{fontSizeClass\}\}"/)
  assert.equal((wxml.match(/<picker mode="time"/g) || []).length, 2)
  assert.match(wxml, /<switch[^>]*data-kind="sleep"[^>]*bindchange="onToggleChange"/)
  assert.match(wxml, /<switch[^>]*data-kind="weight"[^>]*bindchange="onToggleChange"/)
  assert.match(wxml, /bindtap="onSavePreferences"/)
  assert.match(wxml, /bindtap="onAddPhoneCalendar"/)
  for (const button of wxml.match(/<button\b[^>]*>/g) || []) assert.match(button, /ui-action-button/)
  assert.match(wxss, /overflow-x:hidden/)
  assert.match(wxss, /font-size:var\(--font-/)
  assert.match(wxss, /flex-wrap:wrap/)
  assert.match(wxss, /white-space:normal/)
  assert.match(wxss, /overflow-wrap:anywhere/)
  assert.match(wxss, /@media\(max-width:500px\)/)
  assert.doesNotMatch(wxss, /text-overflow:ellipsis|white-space:nowrap/)

  const share = definition.onShareAppMessage.call({
    data: {
      sleepReminder: { enabled: true, time: '22:00' },
      weightReminder: { enabled: true, time: '09:00' }
    }
  })
  assert.deepEqual(share, {
    title: '轻舟陪伴｜乳腺健康记录与温和科普',
    path: '/pages/onboarding/onboarding',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
  assert.doesNotMatch(JSON.stringify(share), /22:00|09:00/)
})

test('reminder page defines wrap-safe action wiring and both branches of the 3×2 font/width contract', async () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/reminders/reminders.wxml'), 'utf8')
  const style = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/reminders/reminders.wxss'), 'utf8')
  const rootRule = style.match(/\.wellness-reminders\{([^}]*)\}/s)?.[1] || ''
  const narrowRule = style.slice(style.indexOf('@media(max-width:500px)'))

  assert.match(source, /^<view class="wellness-reminders \{\{fontSizeClass\}\}">/)
  assert.match(rootRule, /box-sizing:border-box/)
  assert.match(rootRule, /overflow-x:hidden/)
  assert.match(style, /\.wellness-reminders__actions\{[^}]*display:flex;flex-wrap:wrap/s)
  assert.match(style, /\.wellness-reminders__button,\.wellness-reminders__save\{[^}]*min-height:var\(--touch-target\)/s)
  assert.doesNotMatch(style, /\.wellness-reminders__(?:actions|button|save)[^}]*position:(?:absolute|fixed)/s)

  for (const level of ['standard', 'large', 'extra-large']) {
    for (const width of [750, 500]) {
      const definition = createWellnessRemindersPageDefinition({
        getWellnessRepository: () => fakeRepository(),
        now: () => NOW
      })
      const page = await loadPage(definition)
      persistFontSize(definition, page, level)

      assert.equal(page.data.fontSizeClass, `font-size--${level}`)
      assert.equal(page.data.viewState, 'ready')
      assert.match(source, /class="ui-action-button wellness-reminders__save"[^>]*bindtap="onSavePreferences"/)
      assert.match(source, /class="ui-action-button wellness-reminders__button"[^>]*bindtap="onAddPhoneCalendar"/)
      if (width <= 500) {
        assert.match(narrowRule, /\.wellness-reminders__actions\{flex-direction:column\}/)
        assert.match(narrowRule, /\.wellness-reminders__button\{width:100%\}/)
      } else {
        assert.match(style, /\.wellness-reminders__button\{flex:1 1 280rpx/)
      }
    }
  }
})

test('contains no background timers or subscription-message calls', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/reminders/reminders.js'), 'utf8')
  assert.doesNotMatch(source, /setTimeout|setInterval|requestSubscribeMessage/)
})
