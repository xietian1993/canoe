const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  HISTORY_ROUTE,
  createInitialPlanDraft,
  createTreatmentPlanEditorController,
  createTreatmentPlanEditorPageDefinition,
  inputFromDraft
} = require('../../miniprogram/pages/treatment-plan-editor/treatment-plan-editor')
const {
  TREATMENT_PLAN_STORAGE_KEYS,
  createLocalTreatmentPlanRepository
} = require('../../miniprogram/repositories/local-treatment-plan-repository')

const PAGE_ROOT = path.resolve(__dirname, '../../miniprogram/pages/treatment-plan-editor/treatment-plan-editor')
const wxml = fs.readFileSync(`${PAGE_ROOT}.wxml`, 'utf8')
const wxss = fs.readFileSync(`${PAGE_ROOT}.wxss`, 'utf8')

const VALID_INPUT = {
  treatmentType: 'chemotherapy',
  planStateAtCreation: 'in-progress',
  startDate: '2026-06-01',
  scheduleRule: { kind: 'interval', everyDays: 21 },
  scheduleEnd: { kind: 'count', count: 6 },
  title: '本机方案名'
}

function pageFor(definition, patch = {}) {
  return {
    data: Object.assign(JSON.parse(JSON.stringify(definition.data)), patch),
    setData(next) { Object.assign(this.data, next) }
  }
}

function controlledOccurrenceStorage() {
  const values = new Map([['canoe:v1:consent', { accepted: true, version: 'v1', updatedAt: 1 }]])
  let remainingOccurrenceFailures = 0
  return {
    storage: {
      get: (key) => values.get(key),
      set(key, value) {
        if (key === TREATMENT_PLAN_STORAGE_KEYS.occurrences && remainingOccurrenceFailures > 0) {
          remainingOccurrenceFailures -= 1
          throw new Error('occurrence write failed')
        }
        values.set(key, value)
      },
      remove: (key) => values.delete(key)
    },
    failOccurrenceWrites(count) { remainingOccurrenceFailures = count },
    get: (key) => values.get(key)
  }
}

test('editor previews without writing and saves exactly once after confirmation', async () => {
  const createPlanInputs = []
  const repository = {
    createPlan: async (input) => {
      createPlanInputs.push(input)
      return { ok: true, data: { plan: { planId: 'tpl_20260804_editor001', ...input } } }
    }
  }
  const controller = createTreatmentPlanEditorController({
    repository,
    today: () => '2026-08-04'
  })

  const preview = await controller.preview(VALID_INPUT, { page: 1, pageSize: 2, completedCount: 3 })
  assert.equal(preview.ok, true)
  assert.equal(createPlanInputs.length, 0)
  assert.deepEqual(preview.data.dates, ['2026-06-01', '2026-06-22'])
  assert.deepEqual(
    { totalCount: preview.data.totalCount, firstDate: preview.data.firstDate, lastDate: preview.data.lastDate },
    { totalCount: 6, firstDate: '2026-06-01', lastDate: '2026-09-14' }
  )
  assert.equal(preview.data.input.stageId, 'radio-chemo-adjuvant')

  const saved = await controller.save(preview.data.input, { completedCount: 3 })
  assert.equal(saved.ok, true)
  assert.equal(createPlanInputs.length, 1)
  assert.deepEqual(createPlanInputs[0], preview.data.input)
})

test('invalid previews and repository failures stay controlled and recoverable', async () => {
  let createPlanCalls = 0
  const controller = createTreatmentPlanEditorController({
    repository: {
      createPlan: async () => {
        createPlanCalls += 1
        throw new Error('storage unavailable')
      }
    },
    today: () => '2026-08-04'
  })

  const invalid = await controller.preview({ ...VALID_INPUT, scheduleEnd: { kind: 'count', count: 0 } })
  assert.equal(invalid.ok, false)
  assert.equal(invalid.error.code, 'INVALID_SCHEDULE_COUNT')
  assert.equal(createPlanCalls, 0)

  const failed = await controller.save({ ...VALID_INPUT, stageId: 'radio-chemo-adjuvant' }, { completedCount: 3 })
  assert.equal(failed.ok, false)
  assert.equal(failed.error.code, 'REQUEST_FAILED')
  assert.match(failed.error.message, /没有保存成功/)
  assert.equal(createPlanCalls, 1)
})

test('initial draft sanitizes query values and never auto-selects a schedule', () => {
  const valid = createInitialPlanDraft({
    treatmentType: 'radiotherapy',
    planStateAtCreation: 'completed',
    startDate: '2026-07-01'
  })
  assert.equal(valid.treatmentType, 'radiotherapy')
  assert.equal(valid.planStateAtCreation, 'completed')
  assert.equal(valid.startDate, '2026-07-01')
  assert.equal(valid.templateId, '')
  assert.equal(valid.scheduleRule, null)

  const invalid = createInitialPlanDraft({
    treatmentType: 'surgery',
    planStateAtCreation: 'private-state',
    startDate: '2026-02-30'
  })
  assert.equal(invalid.treatmentType, '')
  assert.equal(invalid.planStateAtCreation, 'not-started')
  assert.notEqual(invalid.startDate, '2026-02-30')
})

test('page renders exactly four decisions, accessible controls and static-only pet explanation', () => {
  for (const step of [1, 2, 3, 4]) assert.match(wxml, new RegExp(`step === ${step}`))
  assert.doesNotMatch(wxml, /step === 5/)
  for (const copy of [
    '治疗类型', '当前状态', '周期模板或自定义规则',
    '开始日期', '计划次数', '结束日期', '方案名称（可选）',
    '总次数', '首次日期', '最后日期', '请小舟解释这一页', '截至今天已完成几次'
  ]) assert.match(wxml, new RegExp(copy))

  assert.match(wxml, /<pet-speech-bubble[^>]*text="\{\{stepExplanation\}\}"/)
  assert.doesNotMatch(wxml, /<pet-speech-bubble[^>]*(?:draft|title|startDate|scheduleRule)/)
  assert.match(wxml, /class="treatment-plan-editor \{\{fontSizeClass\}\}"/)
  assert.match(wxss, /min-height:\s*var\(--touch-target\)/)
  assert.match(wxss, /flex-wrap:\s*wrap/)
  assert.doesNotMatch(wxss, /white-space:\s*nowrap/)
  assert.doesNotMatch(wxml, /\.indexOf\(|\.includes\(/)
  assert.doesNotMatch(wxml, /<\/?strong\b/)
  assert.doesNotMatch(wxss, /width:\s*min\(/)

  for (const label of ['治疗类型', '当前状态', '周期模板', '自定义规则', '结束方式']) {
    assert.match(wxml, new RegExp(`aria-role="radiogroup" aria-label="${label}"[\\s\\S]*?aria-role="radio"[\\s\\S]*?aria-checked=`))
  }
  assert.match(wxml, /aria-role="group" aria-label="每周日期"[\s\S]*?aria-role="checkbox"[\s\S]*?aria-checked=/)
  assert.doesNotMatch(wxml, /\srole="(?:radiogroup|radio|group|checkbox)"/)
  assert.ok((wxml.match(/treatment-plan-editor__selected">已选/g) || []).length >= 6)
  assert.ok(wxml.indexOf('class="treatment-plan-editor__changes"') > wxml.indexOf('step === 4'))
})

test('pet guide keeps the avatar and explanation control symmetric on standard and narrow screens', () => {
  assert.match(wxss, /treatment-plan-editor__pet-row\s*\{[^}]*display:\s*grid[^}]*grid-template-columns:\s*150rpx\s+minmax\(0,\s*1fr\)[^}]*align-items:\s*center/s)
  assert.match(wxss, /treatment-plan-editor__explain\s*\{[^}]*width:\s*100%[^}]*display:\s*flex[^}]*align-items:\s*center[^}]*justify-content:\s*center[^}]*text-align:\s*center/s)
  assert.match(wxss, /@media \(max-width:\s*360px\)\s*\{[\s\S]*?treatment-plan-editor__pet-row\s*\{[^}]*grid-template-columns:\s*1fr[^}]*justify-items:\s*center/s)
})

test('in-progress save routes to explicit history review with count and keeps draft on failure', async () => {
  const routes = []
  let shouldFail = false
  const repository = {
    createPlan: async (input) => shouldFail
      ? { ok: false, error: { code: 'REVISION_CONFLICT', message: '方案已发生变化，请重试。' } }
      : { ok: true, data: { plan: { planId: 'tpl_20260804_editor001', ...input } } }
  }
  const definition = createTreatmentPlanEditorPageDefinition({
    getTreatmentPlanRepository: () => repository,
    today: () => '2026-08-04',
    navigateTo: ({ url }) => routes.push(url)
  })
  const draft = {
    ...createInitialPlanDraft({ treatmentType: 'chemotherapy', startDate: '2026-06-01' }),
    treatmentType: 'chemotherapy',
    planStateAtCreation: 'in-progress',
    scheduleRule: { kind: 'interval', everyDays: 21 },
    scheduleEnd: { kind: 'count', count: 6 },
    scheduleEndMode: 'count',
    scheduleCount: 6,
    completedCount: 3,
    title: '本机方案名'
  }
  const preview = await createTreatmentPlanEditorController({ repository, today: () => '2026-08-04' })
    .preview(VALID_INPUT, { completedCount: 3 })
  const page = pageFor(definition, { step: 4, draft, preview: preview.data, viewState: 'ready' })

  await definition.onSave.call(page)
  assert.equal(routes.length, 1)
  assert.match(routes[0], new RegExp(`^${HISTORY_ROUTE}\\?planId=tpl_20260804_editor001`))
  assert.match(routes[0], /completedCount=3/)
  assert.match(routes[0], /origin=editor/)

  shouldFail = true
  routes.length = 0
  const before = JSON.parse(JSON.stringify(page.data.draft))
  await definition.onSave.call(page)
  assert.deepEqual(page.data.draft, before)
  assert.equal(page.data.inlineError, '方案已发生变化，请重试。')
  assert.deepEqual(routes, [])
})

test('page exposes a repair action for partial success and navigates only after repair', async () => {
  const routes = []
  let occurrenceCalls = 0
  const plan = { planId: 'tpl_20260804_partialui', revision: 1, ...VALID_INPUT, stageId: 'radio-chemo-adjuvant' }
  const repository = {
    createPlan: async () => ({
      ok: false,
      error: { code: 'PLAN_CREATE_PARTIAL', message: '方案已保存，但日期安排还没有补齐。' },
      data: { plan, recovery: { kind: 'create', planId: plan.planId, expectedRevision: 1 } }
    }),
    repairPlanWrite: async () => {
      occurrenceCalls += 1
      return occurrenceCalls === 1
        ? { ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: '写入失败' } }
        : { ok: true, data: { plan, occurrences: [], recovered: true } }
    }
  }
  const definition = createTreatmentPlanEditorPageDefinition({
    getTreatmentPlanRepository: () => repository,
    today: () => '2026-08-04',
    navigateTo: ({ url }) => routes.push(url)
  })
  const draft = {
    ...createInitialPlanDraft({ treatmentType: 'chemotherapy', startDate: '2026-06-01' }),
    ...VALID_INPUT,
    completedCount: 3
  }
  const preview = (await createTreatmentPlanEditorController({ repository, today: () => '2026-08-04' })
    .preview(VALID_INPUT, { completedCount: 3 })).data
  const page = pageFor(definition, { step: 4, draft, preview, viewState: 'ready' })

  const partial = await definition.onSave.call(page)
  assert.equal(partial.error.code, 'PLAN_MATERIALIZATION_PENDING')
  assert.equal(page.data.saveRecovery.planId, plan.planId)
  assert.match(page.data.inlineError, /已保存/)
  assert.deepEqual(routes, [])
  definition.onPrevious.call(page)
  assert.equal(page.data.step, 4)

  const repaired = await definition.onSave.call(page)
  assert.equal(repaired.ok, true)
  assert.match(routes[0], new RegExp(`planId=${plan.planId}`))
})

test('page revalidates completed count immediately before save and history navigation', async () => {
  let createCalls = 0
  const routes = []
  const repository = {
    createPlan: async () => {
      createCalls += 1
      return { ok: true, data: { plan: { planId: 'tpl_should_not_save' } } }
    }
  }
  const definition = createTreatmentPlanEditorPageDefinition({
    getTreatmentPlanRepository: () => repository,
    today: () => '2026-08-04',
    navigateTo: ({ url }) => routes.push(url)
  })
  const draft = {
    ...createInitialPlanDraft({ treatmentType: 'chemotherapy', startDate: '2026-08-01' }),
    treatmentType: 'chemotherapy',
    planStateAtCreation: 'in-progress',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'count', count: 6 },
    scheduleEndMode: 'count',
    scheduleCount: 6,
    completedCount: 5
  }
  const preview = { input: inputFromDraft(draft), expectedRevision: null }
  const page = pageFor(definition, { step: 4, draft, preview, viewState: 'ready' })

  const result = await definition.onSave.call(page)
  assert.equal(result.error.code, 'COMPLETED_COUNT_EXCEEDS_TODAY')
  assert.equal(createCalls, 0)
  assert.deepEqual(routes, [])
})

test('create partial-write retry repairs the persisted plan without creating a duplicate', async () => {
  const flaky = controlledOccurrenceStorage()
  const repository = createLocalTreatmentPlanRepository({
    storage: flaky.storage,
    now: () => Date.UTC(2026, 7, 4, 8, 0),
    randomText: () => 'editorpartial1'
  })
  const controller = createTreatmentPlanEditorController({ repository, today: () => '2026-08-04' })
  flaky.failOccurrenceWrites(2)

  const first = await controller.save({ ...VALID_INPUT, stageId: 'radio-chemo-adjuvant' }, { completedCount: 3 })
  assert.equal(first.ok, false)
  assert.equal(first.error.code, 'PLAN_MATERIALIZATION_PENDING')
  assert.equal(first.data.recovery.kind, 'create')
  assert.equal(flaky.get(TREATMENT_PLAN_STORAGE_KEYS.plans).length, 1)

  const retried = await controller.save(VALID_INPUT, { recovery: first.data.recovery })
  assert.equal(retried.ok, true)
  assert.equal(retried.data.plan.planId, first.data.plan.planId)
  assert.equal(flaky.get(TREATMENT_PLAN_STORAGE_KEYS.plans).length, 1)
})

test('a reloaded editor discovers durable create recovery and repairs the same plan', async () => {
  const flaky = controlledOccurrenceStorage()
  const repository = createLocalTreatmentPlanRepository({
    storage: flaky.storage,
    now: () => Date.UTC(2026, 7, 4, 8, 0),
    randomText: () => 'reloadpartial1'
  })
  flaky.failOccurrenceWrites(2)
  const firstController = createTreatmentPlanEditorController({ repository, today: () => '2026-08-04' })
  const partial = await firstController.save(VALID_INPUT, { completedCount: 3 })
  assert.equal(partial.error.code, 'PLAN_MATERIALIZATION_PENDING')
  assert.ok(flaky.get(TREATMENT_PLAN_STORAGE_KEYS.recovery))

  const reloaded = await createTreatmentPlanEditorController({ repository, today: () => '2026-08-04' }).load({})
  assert.equal(reloaded.ok, true)
  assert.equal(reloaded.data.mode, 'edit')
  assert.equal(reloaded.data.planId, partial.data.plan.planId)
  assert.equal(flaky.get(TREATMENT_PLAN_STORAGE_KEYS.plans).length, 1)
  assert.equal(flaky.get(TREATMENT_PLAN_STORAGE_KEYS.recovery), undefined)
})

test('stale recovery refreshes the canonical edit and no longer blocks Previous', async () => {
  const canonical = {
    planId: 'tpl_20260804_stalerecovery',
    revision: 3,
    stageId: 'radio-chemo-adjuvant',
    treatmentType: 'chemotherapy',
    planStateAtCreation: 'not-started',
    startDate: '2026-08-04',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'count', count: 2 },
    title: '别人已修改',
    status: 'paused'
  }
  const repository = {
    repairPlanWrite: async () => ({
      ok: false,
      error: { code: 'PLAN_RECOVERY_STALE', message: '方案已发生变化，请重新核对。' },
      data: { plan: canonical }
    })
  }
  const definition = createTreatmentPlanEditorPageDefinition({
    getTreatmentPlanRepository: () => repository,
    today: () => '2026-08-04'
  })
  const recovery = { kind: 'edit', planId: canonical.planId, expectedRevision: 2 }
  const page = pageFor(definition, {
    viewState: 'ready',
    mode: 'edit',
    planId: canonical.planId,
    expectedRevision: 1,
    step: 4,
    preview: { input: VALID_INPUT, expectedRevision: 1 },
    saveRecovery: recovery
  })

  const result = await definition.onSave.call(page)
  assert.equal(result.error.code, 'PLAN_RECOVERY_STALE')
  assert.equal(page.data.saveRecovery, null)
  assert.equal(page.data.expectedRevision, 3)
  assert.equal(page.data.draft.title, '别人已修改')
  assert.equal(page.data.step, 3)
  definition.onPrevious.call(page)
  assert.equal(page.data.step, 2)
})

test('stale recovery without a remaining plan clears the token and returns to editable input', async () => {
  const repository = {
    repairPlanWrite: async () => ({
      ok: false,
      error: { code: 'PLAN_RECOVERY_STALE', message: '原方案已不存在，请重新核对。' },
      data: { plan: null, recovery: null }
    })
  }
  const definition = createTreatmentPlanEditorPageDefinition({
    getTreatmentPlanRepository: () => repository,
    today: () => '2026-08-04'
  })
  const page = pageFor(definition, {
    viewState: 'ready',
    mode: 'edit',
    planId: 'tpl_20260804_missingplan',
    step: 4,
    preview: { input: VALID_INPUT, expectedRevision: 2 },
    saveRecovery: { kind: 'edit', planId: 'tpl_20260804_missingplan', expectedRevision: 2 }
  })

  const result = await definition.onSave.call(page)
  assert.equal(result.error.code, 'PLAN_RECOVERY_STALE')
  assert.equal(page.data.saveRecovery, null)
  assert.equal(page.data.preview, null)
  assert.equal(page.data.mode, 'create')
  assert.equal(page.data.step, 3)
  definition.onPrevious.call(page)
  assert.equal(page.data.step, 2)
})

test('edit partial-write retry repairs the saved revision without issuing a stale update', async () => {
  const flaky = controlledOccurrenceStorage()
  const repository = createLocalTreatmentPlanRepository({
    storage: flaky.storage,
    now: () => Date.UTC(2026, 7, 3, 8, 0),
    randomText: () => 'editorpartial2'
  })
  const originalInput = {
    ...VALID_INPUT,
    planStateAtCreation: 'not-started',
    startDate: '2026-08-04',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'count', count: 4 }
  }
  const original = (await repository.createPlan({ ...originalInput, stageId: 'radio-chemo-adjuvant' }, { today: '2026-08-03' })).data.plan
  const changed = { ...originalInput, scheduleEnd: { kind: 'count', count: 2 } }
  const controller = createTreatmentPlanEditorController({ repository, today: () => '2026-08-03' })
  flaky.failOccurrenceWrites(2)

  const first = await controller.save(changed, { planId: original.planId, expectedRevision: original.revision })
  assert.equal(first.error.code, 'PLAN_MATERIALIZATION_PENDING')
  assert.equal(first.data.recovery.expectedRevision, original.revision + 1)

  const retried = await controller.save(changed, { recovery: first.data.recovery })
  assert.equal(retried.ok, true)
  assert.equal(retried.data.plan.revision, original.revision + 1)
  assert.equal((await repository.getPlan(original.planId)).data.revision, original.revision + 1)
})

test('edit preview uses repository diff and keeps an existing rescheduled date', async () => {
  const flaky = controlledOccurrenceStorage()
  const repository = createLocalTreatmentPlanRepository({
    storage: flaky.storage,
    now: () => Date.UTC(2026, 7, 3, 8, 0),
    randomText: () => 'editorpreview1'
  })
  const input = {
    treatmentType: 'chemotherapy',
    planStateAtCreation: 'not-started',
    startDate: '2026-08-04',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'count', count: 4 },
    title: '原方案'
  }
  const plan = (await repository.createPlan({ ...input, stageId: 'radio-chemo-adjuvant' }, { today: '2026-08-03' })).data.plan
  const occurrences = (await repository.listOccurrences({ planId: plan.planId, today: '2026-08-03' })).data
  await repository.rescheduleOccurrence(occurrences[2].occurrenceId, '2026-08-10', occurrences[2].revision)

  const preview = await createTreatmentPlanEditorController({ repository, today: () => '2026-08-03' }).preview(
    { ...input, title: '新方案名' },
    { planId: plan.planId, expectedRevision: plan.revision, page: 1, pageSize: 12 }
  )

  assert.equal(preview.ok, true)
  assert.deepEqual(preview.data.dates, ['2026-08-04', '2026-08-05', '2026-08-07', '2026-08-10'])
  assert.deepEqual(preview.data.changeSummary.preservedDates, preview.data.dates)
  assert.deepEqual(preview.data.changeSummary.addedDates, [])
  assert.deepEqual(preview.data.changeSummary.cancelledDates, [])
  assert.equal(preview.data.expectedRevision, plan.revision)
})

test('preview rejects impossible state and completed-count combinations against today', async () => {
  const controller = createTreatmentPlanEditorController({ repository: {}, today: () => '2026-08-04' })
  const daily = {
    treatmentType: 'chemotherapy',
    planStateAtCreation: 'in-progress',
    startDate: '2026-08-01',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'count', count: 6 },
    title: ''
  }

  const futureStart = await controller.preview({ ...daily, startDate: '2026-08-05' }, { completedCount: 1 })
  assert.equal(futureStart.error.code, 'PLAN_STATE_STARTS_IN_FUTURE')

  const notStartedInPast = await controller.preview({
    ...daily,
    planStateAtCreation: 'not-started'
  })
  assert.equal(notStartedInPast.error.code, 'NOT_STARTED_HAS_PAST_DATES')

  const tooManyCompleted = await controller.preview(daily, { completedCount: 5 })
  assert.equal(tooManyCompleted.error.code, 'COMPLETED_COUNT_EXCEEDS_TODAY')

  const completedWithFuture = await controller.preview({ ...daily, planStateAtCreation: 'completed' }, { completedCount: 4 })
  assert.equal(completedWithFuture.error.code, 'COMPLETED_PLAN_HAS_FUTURE_DATES')
})
