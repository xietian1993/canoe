const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  PLAN_EDITOR_ROUTE,
  PLAN_LIST_ROUTE,
  TREATMENT_PLAN_ENTRY_QUEUE_KEY,
  clearTreatmentPlanEntryQueue,
  createStageDetailPageDefinition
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

  await page.loadStage('radio-chemo-adjuvant')
  assert.deepEqual(page.data.pendingTreatmentTypes, ['chemotherapy'])
  assert.equal(page.data.awaitingEditorType, 'chemotherapy')
  assert.equal(page.data.queueCleanupPending, true)
  assert.match(page.data.inlinePlanError, /重试/)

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

  const mismatched = memoryQueueStorage({ removeEnabled: false })
  mismatched.values.set(TREATMENT_PLAN_ENTRY_QUEUE_KEY, {
    schemaVersion: 1,
    stageId: 'radio-chemo-adjuvant',
    phase: 'offer-next',
    remainingTypes: ['radiotherapy'],
    awaitingType: null,
    baselinePlanIds: [],
    updatedAt: 1000
  })
  const otherStage = pageFor(createStageDetailPageDefinition({
    queueStorage: mismatched.storage,
    now: () => 1000
  }))
  await otherStage.loadStage('surgery-recovery')
  assert.equal(otherStage.data.queueCleanupPending, true)
  assert.match(otherStage.data.inlinePlanError, /清除/)
  assert.deepEqual(mismatched.values.get(TREATMENT_PLAN_ENTRY_QUEUE_KEY), {
    schemaVersion: 0,
    invalidated: true
  })

  const radioReconstruction = pageFor(createStageDetailPageDefinition({
    listPlans: async () => ({ ok: true, data: [] }),
    queueStorage: { ...mismatched.storage },
    now: () => 1000
  }))
  await radioReconstruction.loadStage('radio-chemo-adjuvant')
  assert.equal(radioReconstruction.data.nextTreatmentType, '')
  assert.match(radioReconstruction.data.inlinePlanError, /清除|读取/)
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
