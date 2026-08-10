const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  PLAN_EDITOR_ROUTE,
  PLAN_LIST_ROUTE,
  TREATMENT_PLAN_ENTRY_QUEUE_KEY,
  clearTreatmentPlanEntryQueue,
  createStageDetailPageDefinition,
  readTreatmentPlanEntryQueue
} = require('../../miniprogram/pages/stage-detail/stage-detail')

const PAGE_ROOT = path.resolve(__dirname, '../../miniprogram/pages/stage-detail/stage-detail')
const wxml = fs.readFileSync(`${PAGE_ROOT}.wxml`, 'utf8')
const wxss = fs.readFileSync(`${PAGE_ROOT}.wxss`, 'utf8')

function pageFor(definition) {
  return {
    ...definition,
    data: JSON.parse(JSON.stringify(definition.data)),
    setData(patch) { Object.assign(this.data, patch) }
  }
}

function memoryQueueStorage(options = {}) {
  const values = new Map()
  let removeEnabled = options.removeEnabled !== false
  return {
    storage: {
      get: (key) => values.get(key),
      set: (key, value) => values.set(key, JSON.parse(JSON.stringify(value))),
      remove: (key) => removeEnabled && values.delete(key)
    },
    values,
    setRemoveEnabled(value) { removeEnabled = value }
  }
}

function queueStorageWrapper(values, overrides = {}) {
  return {
    get: (key) => values.get(key),
    set: overrides.set || ((key, value) => values.set(key, JSON.parse(JSON.stringify(value)))),
    remove: overrides.remove || ((key) => values.delete(key))
  }
}

test('radio-chemo stage offers multi-type plan setup without blocking stage content', async () => {
  const { storage } = memoryQueueStorage()
  const page = pageFor(createStageDetailPageDefinition({
    listPlans: async () => ({ ok: true, data: [] }),
    queueStorage: storage
  }))

  await page.loadStage('radio-chemo-adjuvant')
  assert.equal(page.data.showTreatmentPlanEntry, true)
  assert.equal(page.data.viewState, 'ready')
  assert.ok(page.data.content.explanation)

  page.onOpenTreatmentTypeSheet()
  assert.equal(page.data.treatmentTypeSheetVisible, true)
  page.onSkipTreatmentPlanSetup()
  assert.equal(page.data.treatmentTypeSheetVisible, false)
  assert.equal(page.data.viewState, 'ready')
  assert.ok(page.data.content.explanation)
})

test('other stages never show subtype setup and repository failures preserve readable stage content', async () => {
  let reads = 0
  const page = pageFor(createStageDetailPageDefinition({
    listPlans: async () => {
      reads += 1
      return { ok: false, error: { code: 'STORAGE_READ_FAILED', message: '暂时读取失败' } }
    }
  }))

  await page.loadStage('surgery-recovery')
  assert.equal(page.data.showTreatmentPlanEntry, false)
  assert.equal(page.data.viewState, 'ready')
  assert.equal(reads, 0)

  await page.loadStage('radio-chemo-adjuvant')
  assert.equal(page.data.showTreatmentPlanEntry, true)
  assert.equal(page.data.viewState, 'ready')
  assert.match(page.data.planLoadWarning, /稍后/)
  assert.ok(page.data.scienceCards.length)
})

test('non-cycle stage opens a verified preset reminder with its own stage id', async () => {
  const routes = []
  const page = pageFor(createStageDetailPageDefinition({
    navigateTo: ({ url }) => { routes.push(url); return true }
  }))

  await page.loadStage('surgery-recovery')

  assert.equal(page.data.showTreatmentPlanEntry, false)
  assert.equal(page.data.showStageRecordEntry, true)
  assert.equal(page.data.stageRecordEntryOptions[0].id, 'surgery-date')
  page.onOpenStageRecordEntry({ currentTarget: { dataset: { presetId: 'surgery-date' } } })
  page.onOpenGenericStageReminder()

  assert.deepEqual(routes, [
    '/pages/treatment-reminder/treatment-reminder?stageId=surgery-recovery&eventType=surgery&presetId=surgery-date',
    '/pages/treatment-reminder/treatment-reminder?stageId=surgery-recovery'
  ])
})

test('cycle-treatment stage keeps its existing special plan card and has no generic stage shortcuts', async () => {
  const page = pageFor(createStageDetailPageDefinition({ listPlans: async () => ({ ok: true, data: [] }) }))

  await page.loadStage('radio-chemo-adjuvant')

  assert.equal(page.data.showTreatmentPlanEntry, true)
  assert.equal(page.data.showStageRecordEntry, false)
  assert.deepEqual(page.data.stageRecordEntryOptions, [])
})

test('multi-select queues independent editor routes and offers the next type only after a save', async () => {
  const routes = []
  let plans = []
  const { storage } = memoryQueueStorage()
  const page = pageFor(createStageDetailPageDefinition({
    listPlans: async () => ({ ok: true, data: plans }),
    queueStorage: storage,
    now: () => 1000,
    navigateTo: ({ url }) => {
      routes.push(url)
      return true
    }
  }))
  await page.loadStage('radio-chemo-adjuvant')

  page.onOpenTreatmentTypeSheet()
  page.onTreatmentTypeToggle({ currentTarget: { dataset: { treatmentType: 'chemotherapy' } } })
  page.onTreatmentTypeToggle({ currentTarget: { dataset: { treatmentType: 'radiotherapy' } } })
  await page.onStartSelectedTreatmentPlans()

  assert.deepEqual(page.data.pendingTreatmentTypes, ['chemotherapy', 'radiotherapy'])
  assert.equal(routes[0], `${PLAN_EDITOR_ROUTE}?treatmentType=chemotherapy`)

  plans = [{ planId: 'tpl_20260804_stage0001', treatmentType: 'chemotherapy' }]
  await page.onShow()
  assert.equal(page.data.nextTreatmentType, 'radiotherapy')
  assert.equal(page.data.nextTreatmentTypeLabel, '放疗')

  await page.onContinueTreatmentPlanQueue()
  assert.equal(routes[1], `${PLAN_EDITOR_ROUTE}?treatmentType=radiotherapy`)
  page.onSkipRemainingTreatmentPlans()
  assert.deepEqual(page.data.pendingTreatmentTypes, [])
  assert.equal(page.data.viewState, 'ready')
})

test('saved subtype queue survives page reconstruction and offers the next independent type', async () => {
  const { storage, values } = memoryQueueStorage()
  const routes = []
  let plans = []
  const dependencies = {
    listPlans: async () => ({ ok: true, data: plans }),
    queueStorage: storage,
    now: () => 1000,
    navigateTo: ({ url }) => { routes.push(url); return true }
  }
  const firstPage = pageFor(createStageDetailPageDefinition(dependencies))
  await firstPage.loadStage('radio-chemo-adjuvant')
  firstPage.onOpenTreatmentTypeSheet()
  firstPage.onTreatmentTypeToggle({ currentTarget: { dataset: { treatmentType: 'chemotherapy' } } })
  firstPage.onTreatmentTypeToggle({ currentTarget: { dataset: { treatmentType: 'radiotherapy' } } })
  await firstPage.onStartSelectedTreatmentPlans()
  assert.equal(values.get(TREATMENT_PLAN_ENTRY_QUEUE_KEY).phase, 'awaiting-save')

  plans = [{ planId: 'tpl_20260804_reloaded1', treatmentType: 'chemotherapy' }]
  const reconstructed = pageFor(createStageDetailPageDefinition(dependencies))
  await reconstructed.loadStage('radio-chemo-adjuvant')
  assert.equal(reconstructed.data.nextTreatmentType, 'radiotherapy')
  assert.equal(reconstructed.data.nextTreatmentTypeLabel, '放疗')
  assert.equal(values.get(TREATMENT_PLAN_ENTRY_QUEUE_KEY).phase, 'offer-next')

  reconstructed.onSkipRemainingTreatmentPlans()
  assert.equal(values.has(TREATMENT_PLAN_ENTRY_QUEUE_KEY), false)
})

test('corrupt or stage-mismatched subtype queues fail closed and expose a verified clear contract', async () => {
  const { storage, values } = memoryQueueStorage()
  values.set(TREATMENT_PLAN_ENTRY_QUEUE_KEY, { schemaVersion: 1, unexpected: true })
  const radioPage = pageFor(createStageDetailPageDefinition({
    listPlans: async () => ({ ok: true, data: [] }),
    queueStorage: storage,
    now: () => 1000
  }))
  await radioPage.loadStage('radio-chemo-adjuvant')
  assert.equal(radioPage.data.viewState, 'ready')
  assert.equal(radioPage.data.nextTreatmentType, '')
  assert.equal(values.has(TREATMENT_PLAN_ENTRY_QUEUE_KEY), false)

  values.set(TREATMENT_PLAN_ENTRY_QUEUE_KEY, {
    schemaVersion: 1,
    stageId: 'radio-chemo-adjuvant',
    phase: 'offer-next',
    remainingTypes: ['radiotherapy'],
    awaitingType: null,
    baselinePlanIds: ['tpl_20260804_oldqueue'],
    updatedAt: 1000
  })
  const otherStage = pageFor(createStageDetailPageDefinition({ queueStorage: storage, now: () => 1000 }))
  await otherStage.loadStage('surgery-recovery')
  assert.equal(values.has(TREATMENT_PLAN_ENTRY_QUEUE_KEY), false)

  values.set(TREATMENT_PLAN_ENTRY_QUEUE_KEY, {
    schemaVersion: 1,
    stageId: 'radio-chemo-adjuvant',
    phase: 'offer-next',
    remainingTypes: ['radiotherapy'],
    awaitingType: null,
    baselinePlanIds: [],
    updatedAt: 1
  })
  const expiredPage = pageFor(createStageDetailPageDefinition({
    listPlans: async () => ({ ok: true, data: [] }),
    queueStorage: storage,
    now: () => 8 * 24 * 60 * 60 * 1000
  }))
  await expiredPage.loadStage('radio-chemo-adjuvant')
  assert.equal(expiredPage.data.nextTreatmentType, '')
  assert.equal(values.has(TREATMENT_PLAN_ENTRY_QUEUE_KEY), false)

  values.set(TREATMENT_PLAN_ENTRY_QUEUE_KEY, { stale: true })
  assert.deepEqual(clearTreatmentPlanEntryQueue(storage), { ok: true, data: null })
  assert.equal(values.has(TREATMENT_PLAN_ENTRY_QUEUE_KEY), false)
})

test('failed verified skip keeps the queue visible across reconstruction and allows retry', async () => {
  const { storage, values, setRemoveEnabled } = memoryQueueStorage({ removeEnabled: false })
  values.set(TREATMENT_PLAN_ENTRY_QUEUE_KEY, {
    schemaVersion: 1,
    stageId: 'radio-chemo-adjuvant',
    phase: 'offer-next',
    remainingTypes: ['radiotherapy'],
    awaitingType: null,
    baselinePlanIds: ['tpl_20260804_saved0001'],
    updatedAt: 1000
  })
  const dependencies = {
    listPlans: async () => ({ ok: true, data: [] }),
    queueStorage: storage,
    now: () => 1000
  }
  const page = pageFor(createStageDetailPageDefinition(dependencies))
  await page.loadStage('radio-chemo-adjuvant')
  assert.equal(page.data.nextTreatmentType, 'radiotherapy')
  const directClear = clearTreatmentPlanEntryQueue(storage)
  assert.equal(directClear.ok, false)
  assert.equal(directClear.error.code, 'QUEUE_CLEAR_FAILED')

  const failed = page.onSkipRemainingTreatmentPlans()
  assert.equal(failed.ok, false)
  assert.equal(failed.error.code, 'QUEUE_CLEAR_FAILED')
  assert.equal(page.data.nextTreatmentType, 'radiotherapy')
  assert.equal(page.data.queueCleanupPending, true)
  assert.match(page.data.inlinePlanError, /重试/)

  const reconstructed = pageFor(createStageDetailPageDefinition(dependencies))
  await reconstructed.loadStage('radio-chemo-adjuvant')
  assert.equal(reconstructed.data.nextTreatmentType, 'radiotherapy')
  assert.equal(values.has(TREATMENT_PLAN_ENTRY_QUEUE_KEY), true)

  setRemoveEnabled(true)
  const retried = reconstructed.onSkipRemainingTreatmentPlans()
  assert.deepEqual(retried, { ok: true, data: null })
  assert.equal(reconstructed.data.nextTreatmentType, '')
  assert.equal(reconstructed.data.queueCleanupPending, false)
  assert.equal(values.has(TREATMENT_PLAN_ENTRY_QUEUE_KEY), false)
})

test('partial clear rewrites and verifies the retained queue for a fresh reconstruction', async () => {
  const values = new Map()
  const retainedQueue = {
    schemaVersion: 1,
    stageId: 'radio-chemo-adjuvant',
    phase: 'offer-next',
    remainingTypes: ['radiotherapy'],
    awaitingType: null,
    baselinePlanIds: ['tpl_20260804_saved0010'],
    updatedAt: 1000
  }
  values.set(TREATMENT_PLAN_ENTRY_QUEUE_KEY, retainedQueue)
  const partialRemove = (key) => values.set(key, { partial: true })
  const firstStorage = queueStorageWrapper(values, { remove: partialRemove })
  const page = pageFor(createStageDetailPageDefinition({
    listPlans: async () => ({ ok: true, data: [] }),
    queueStorage: firstStorage,
    now: () => 1000
  }))
  await page.loadStage('radio-chemo-adjuvant')

  const failed = page.onSkipRemainingTreatmentPlans()
  assert.equal(failed.ok, false)
  assert.equal(failed.error.code, 'QUEUE_CLEAR_FAILED')
  assert.deepEqual(values.get(TREATMENT_PLAN_ENTRY_QUEUE_KEY), retainedQueue)
  assert.equal(page.data.nextTreatmentType, 'radiotherapy')

  const reconstructed = pageFor(createStageDetailPageDefinition({
    listPlans: async () => ({ ok: true, data: [] }),
    queueStorage: queueStorageWrapper(values, { remove: partialRemove }),
    now: () => 1000
  }))
  const reconstructedResult = await reconstructed.loadStage('radio-chemo-adjuvant')
  assert.equal(reconstructedResult.ok, true)
  assert.equal(reconstructed.data.nextTreatmentType, 'radiotherapy')
})

test('setup-sheet skip snapshots an actionable queue before a partial removal', async () => {
  const values = new Map()
  const retainedQueue = {
    schemaVersion: 1,
    stageId: 'radio-chemo-adjuvant',
    phase: 'offer-next',
    remainingTypes: ['radiotherapy'],
    awaitingType: null,
    baselinePlanIds: ['tpl_20260804_saved0012'],
    updatedAt: 1000
  }
  values.set(TREATMENT_PLAN_ENTRY_QUEUE_KEY, retainedQueue)
  const partialRemove = (key) => values.set(key, { partial: true })
  const dependencies = {
    listPlans: async () => ({ ok: true, data: [] }),
    queueStorage: queueStorageWrapper(values, { remove: partialRemove }),
    now: () => 1000
  }
  const page = pageFor(createStageDetailPageDefinition(dependencies))
  await page.loadStage('radio-chemo-adjuvant')
  page.onOpenTreatmentTypeSheet()

  const failed = page.onSkipTreatmentPlanSetup()
  assert.equal(failed.ok, false)
  assert.equal(failed.error.code, 'QUEUE_CLEAR_FAILED')
  assert.equal(page.data.treatmentTypeSheetVisible, true)
  assert.equal(page.data.nextTreatmentType, 'radiotherapy')
  assert.deepEqual(values.get(TREATMENT_PLAN_ENTRY_QUEUE_KEY), retainedQueue)

  const reconstructed = pageFor(createStageDetailPageDefinition(dependencies))
  const reconstructedResult = await reconstructed.loadStage('radio-chemo-adjuvant')
  assert.equal(reconstructedResult.ok, true)
  assert.equal(reconstructed.data.nextTreatmentType, 'radiotherapy')
})

test('failed retained-queue verification reports restore failure without hiding current actions', async () => {
  const values = new Map()
  values.set(TREATMENT_PLAN_ENTRY_QUEUE_KEY, {
    schemaVersion: 1,
    stageId: 'radio-chemo-adjuvant',
    phase: 'offer-next',
    remainingTypes: ['radiotherapy'],
    awaitingType: null,
    baselinePlanIds: [],
    updatedAt: 1000
  })
  const storage = queueStorageWrapper(values, {
    set: () => {},
    remove: (key) => values.set(key, { partial: true })
  })
  const page = pageFor(createStageDetailPageDefinition({
    listPlans: async () => ({ ok: true, data: [] }),
    queueStorage: storage,
    now: () => 1000
  }))
  await page.loadStage('radio-chemo-adjuvant')

  const failed = page.onSkipRemainingTreatmentPlans()
  assert.equal(failed.ok, false)
  assert.equal(failed.error.code, 'QUEUE_RESTORE_FAILED')
  assert.equal(page.data.nextTreatmentType, 'radiotherapy')
  assert.equal(page.data.queueCleanupPending, true)
  assert.match(page.data.inlinePlanError, /恢复|重试/)
})

test('cleanup retry also restores the exact valid queue after a partial removal', async () => {
  const values = new Map()
  const retainedQueue = {
    schemaVersion: 1,
    stageId: 'radio-chemo-adjuvant',
    phase: 'offer-next',
    remainingTypes: ['radiotherapy'],
    awaitingType: null,
    baselinePlanIds: [],
    updatedAt: 1000
  }
  values.set(TREATMENT_PLAN_ENTRY_QUEUE_KEY, retainedQueue)
  let removal = 'noop'
  const storage = queueStorageWrapper(values, {
    remove: (key) => {
      if (removal === 'partial') values.set(key, { partial: true })
      if (removal === 'delete') values.delete(key)
    }
  })
  const page = pageFor(createStageDetailPageDefinition({
    listPlans: async () => ({ ok: true, data: [] }),
    queueStorage: storage,
    now: () => 1000
  }))
  await page.loadStage('radio-chemo-adjuvant')
  const firstFailure = page.onSkipRemainingTreatmentPlans()
  assert.equal(firstFailure.error.code, 'QUEUE_CLEAR_FAILED')

  removal = 'partial'
  const retryFailure = page.onRetryTreatmentPlanQueueCleanup()
  assert.equal(retryFailure.error.code, 'QUEUE_CLEAR_FAILED')
  assert.deepEqual(values.get(TREATMENT_PLAN_ENTRY_QUEUE_KEY), retainedQueue)
  assert.equal(page.data.nextTreatmentType, 'radiotherapy')

  removal = 'delete'
  assert.deepEqual(page.onRetryTreatmentPlanQueueCleanup(), { ok: true, data: null })
  assert.equal(values.has(TREATMENT_PLAN_ENTRY_QUEUE_KEY), false)
})

test('a new valid queue remains actionable after an earlier corrupt read failed cleanup', async () => {
  const values = new Map([[TREATMENT_PLAN_ENTRY_QUEUE_KEY, { corrupt: true }]])
  const storage = queueStorageWrapper(values, { remove: () => {} })
  const routes = []
  let plans = []
  const page = pageFor(createStageDetailPageDefinition({
    listPlans: async () => ({ ok: true, data: plans }),
    queueStorage: storage,
    now: () => 1000,
    navigateTo: ({ url }) => { routes.push(url); return true }
  }))
  const corruptResult = await page.loadStage('radio-chemo-adjuvant')
  assert.equal(corruptResult.ok, false)
  assert.equal(corruptResult.error.code, 'QUEUE_CLEAR_FAILED')
  assert.equal(page.data.nextTreatmentType, '')

  page.onOpenTreatmentTypeSheet()
  page.onTreatmentTypeToggle({ currentTarget: { dataset: { treatmentType: 'chemotherapy' } } })
  page.onTreatmentTypeToggle({ currentTarget: { dataset: { treatmentType: 'radiotherapy' } } })
  assert.equal(page.onStartSelectedTreatmentPlans(), true)
  assert.equal(routes[0], `${PLAN_EDITOR_ROUTE}?treatmentType=chemotherapy`)

  plans = [{ planId: 'tpl_20260804_saved0011', treatmentType: 'chemotherapy' }]
  const showResult = await page.onShow()
  assert.equal(showResult.ok, true)
  assert.equal(page.data.nextTreatmentType, 'radiotherapy')
  assert.equal(page.data.queueCleanupPending, false)
})

test('failed completion cleanup reloads its queue and exposes an explicit retry', async () => {
  const { storage, values, setRemoveEnabled } = memoryQueueStorage({ removeEnabled: false })
  values.set(TREATMENT_PLAN_ENTRY_QUEUE_KEY, {
    schemaVersion: 1,
    stageId: 'radio-chemo-adjuvant',
    phase: 'awaiting-save',
    remainingTypes: ['chemotherapy'],
    awaitingType: 'chemotherapy',
    baselinePlanIds: ['tpl_20260804_before0001'],
    updatedAt: 1000
  })
  const page = pageFor(createStageDetailPageDefinition({
    listPlans: async () => ({ ok: true, data: [
      { planId: 'tpl_20260804_before0001', treatmentType: 'radiotherapy' },
      { planId: 'tpl_20260804_saved0002', treatmentType: 'chemotherapy' }
    ] }),
    queueStorage: storage,
    now: () => 1000
  }))

  const loadResult = await page.loadStage('radio-chemo-adjuvant')
  assert.equal(loadResult.ok, false)
  assert.equal(loadResult.error.code, 'QUEUE_CLEAR_FAILED')
  assert.equal(page.data.viewState, 'ready')
  assert.deepEqual(page.data.pendingTreatmentTypes, ['chemotherapy'])
  assert.equal(page.data.awaitingEditorType, 'chemotherapy')
  assert.equal(page.data.queueCleanupPending, true)
  assert.match(page.data.inlinePlanError, /重试/)

  const showResult = await page.onShow()
  assert.equal(showResult.ok, false)
  assert.equal(showResult.error.code, 'QUEUE_CLEAR_FAILED')
  assert.equal(page.data.viewState, 'ready')

  setRemoveEnabled(true)
  const retried = page.onRetryTreatmentPlanQueueCleanup()
  assert.deepEqual(retried, { ok: true, data: null })
  assert.deepEqual(page.data.pendingTreatmentTypes, [])
  assert.equal(page.data.queueCleanupPending, false)
  assert.equal(values.has(TREATMENT_PLAN_ENTRY_QUEUE_KEY), false)
})

test('failed corrupt or stage-mismatch cleanup stays non-actionable across reconstruction', async () => {
  const corrupt = memoryQueueStorage({ removeEnabled: false })
  corrupt.values.set(TREATMENT_PLAN_ENTRY_QUEUE_KEY, { schemaVersion: 1, unexpected: true })
  const corruptDependencies = {
    listPlans: async () => ({ ok: true, data: [] }),
    queueStorage: corrupt.storage,
    now: () => 1000
  }
  const corruptPage = pageFor(createStageDetailPageDefinition(corruptDependencies))
  await corruptPage.loadStage('radio-chemo-adjuvant')
  assert.equal(corruptPage.data.nextTreatmentType, '')
  assert.equal(corruptPage.data.queueCleanupPending, true)
  assert.match(corruptPage.data.inlinePlanError, /清除|读取/)

  const corruptReconstruction = pageFor(createStageDetailPageDefinition(corruptDependencies))
  await corruptReconstruction.loadStage('radio-chemo-adjuvant')
  assert.equal(corruptReconstruction.data.nextTreatmentType, '')
  assert.match(corruptReconstruction.data.inlinePlanError, /清除|读取/)

  const mismatchedValues = new Map()
  const storedQueue = {
    schemaVersion: 1,
    stageId: 'radio-chemo-adjuvant',
    phase: 'offer-next',
    remainingTypes: ['radiotherapy'],
    awaitingType: null,
    baselinePlanIds: [],
    updatedAt: 1000
  }
  mismatchedValues.set(TREATMENT_PLAN_ENTRY_QUEUE_KEY, storedQueue)
  const brokenWrites = {
    set: () => { throw new Error('set unavailable') },
    remove: () => {}
  }
  const firstWrapper = queueStorageWrapper(mismatchedValues, brokenWrites)
  const directMismatch = readTreatmentPlanEntryQueue(firstWrapper, 'surgery-recovery')
  assert.equal(directMismatch.ok, false)
  assert.equal(directMismatch.error.code, 'QUEUE_CLEAR_FAILED')
  assert.equal(directMismatch.data, undefined)

  const otherStage = pageFor(createStageDetailPageDefinition({
    queueStorage: firstWrapper,
    now: () => 1000
  }))
  const firstMismatch = await otherStage.loadStage('surgery-recovery')
  assert.equal(firstMismatch.ok, false)
  assert.equal(firstMismatch.error.code, 'QUEUE_CLEAR_FAILED')
  assert.equal(otherStage.data.queueCleanupPending, true)
  assert.match(otherStage.data.inlinePlanError, /清除/)
  assert.deepEqual(mismatchedValues.get(TREATMENT_PLAN_ENTRY_QUEUE_KEY), storedQueue)

  const freshWrapper = queueStorageWrapper(mismatchedValues, brokenWrites)
  const directFreshMismatch = readTreatmentPlanEntryQueue(freshWrapper, 'surgery-recovery')
  assert.equal(directFreshMismatch.ok, false)
  assert.equal(directFreshMismatch.error.code, 'QUEUE_CLEAR_FAILED')
  assert.equal(directFreshMismatch.data, undefined)
  const otherReconstruction = pageFor(createStageDetailPageDefinition({
    queueStorage: freshWrapper,
    now: () => 1000
  }))
  const freshMismatch = await otherReconstruction.loadStage('surgery-recovery')
  assert.equal(freshMismatch.ok, false)
  assert.equal(freshMismatch.error.code, 'QUEUE_CLEAR_FAILED')
  assert.equal(otherReconstruction.data.nextTreatmentType, '')
  assert.match(otherReconstruction.data.inlinePlanError, /清除|读取/)
})

test('sparse queue and selected arrays are rejected instead of skipping their holes', async () => {
  for (const sparseField of ['remainingTypes', 'baselinePlanIds']) {
    const { storage, values } = memoryQueueStorage()
    const remainingTypes = ['radiotherapy']
    const baselinePlanIds = ['tpl_20260804_dense0001']
    if (sparseField === 'remainingTypes') {
      remainingTypes.length = 2
      delete remainingTypes[0]
      remainingTypes[1] = 'radiotherapy'
    } else {
      baselinePlanIds.length = 2
      delete baselinePlanIds[0]
      baselinePlanIds[1] = 'tpl_20260804_dense0001'
    }
    values.set(TREATMENT_PLAN_ENTRY_QUEUE_KEY, {
      schemaVersion: 1,
      stageId: 'radio-chemo-adjuvant',
      phase: 'offer-next',
      remainingTypes,
      awaitingType: null,
      baselinePlanIds,
      updatedAt: 1000
    })
    const page = pageFor(createStageDetailPageDefinition({
      listPlans: async () => ({ ok: true, data: [] }),
      queueStorage: storage,
      now: () => 1000
    }))
    await page.loadStage('radio-chemo-adjuvant')
    assert.equal(page.data.nextTreatmentType, '', sparseField)
    assert.equal(values.has(TREATMENT_PLAN_ENTRY_QUEUE_KEY), false, sparseField)
  }

  const routes = []
  const page = pageFor(createStageDetailPageDefinition({
    listPlans: async () => ({ ok: true, data: [] }),
    queueStorage: memoryQueueStorage().storage,
    navigateTo: ({ url }) => { routes.push(url); return true }
  }))
  await page.loadStage('radio-chemo-adjuvant')
  page.onOpenTreatmentTypeSheet()
  page.data.selectedTreatmentTypes = new Array(2)
  page.data.selectedTreatmentTypes[1] = 'radiotherapy'
  const started = page.onStartSelectedTreatmentPlans()
  assert.equal(started, false)
  assert.equal(page.data.treatmentTypeSheetVisible, true)
  assert.match(page.data.inlinePlanError, /重新选择/)
  assert.deepEqual(routes, [])

  page.data.selectedTreatmentTypes = null
  assert.equal(page.onStartSelectedTreatmentPlans(), false)
  assert.equal(page.data.treatmentTypeSheetVisible, true)
  assert.match(page.data.inlinePlanError, /重新选择/)
  assert.deepEqual(routes, [])
})

test('stage plan entry exposes accessible multi-select state and management routes', () => {
  assert.match(wxml, /aria-role="group" aria-label="治疗类型"/)
  assert.match(wxml, /aria-role="checkbox"/)
  assert.match(wxml, /aria-checked="\{\{item\.selected\}\}"/)
  assert.match(wxml, />已选</)
  assert.match(wxml, /wx:if="\{\{queueCleanupPending\}\}"[^>]*bindtap="onRetryTreatmentPlanQueueCleanup"/)
  assert.match(createStageDetailPageDefinition().data.safetyCopy, /请按医院已经确定的方案填写/)
  assert.match(wxss, /min-height:\s*var\(--touch-target\)/)
  assert.match(wxss, /flex-wrap:\s*wrap/)
  assert.doesNotMatch(wxss, /white-space:\s*nowrap/)
  assert.equal(PLAN_LIST_ROUTE, '/pages/treatment-plan-list/treatment-plan-list')
})
