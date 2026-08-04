const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  HISTORY_ROUTE,
  createInitialPlanDraft,
  createTreatmentPlanEditorController,
  createTreatmentPlanEditorPageDefinition
} = require('../../miniprogram/pages/treatment-plan-editor/treatment-plan-editor')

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

  const preview = await controller.preview(VALID_INPUT, { page: 1, pageSize: 2 })
  assert.equal(preview.ok, true)
  assert.equal(createPlanInputs.length, 0)
  assert.deepEqual(preview.data.dates, ['2026-06-01', '2026-06-22'])
  assert.deepEqual(
    { totalCount: preview.data.totalCount, firstDate: preview.data.firstDate, lastDate: preview.data.lastDate },
    { totalCount: 6, firstDate: '2026-06-01', lastDate: '2026-09-14' }
  )
  assert.equal(preview.data.input.stageId, 'radio-chemo-adjuvant')

  const saved = await controller.save(preview.data.input)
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

  const failed = await controller.save({ ...VALID_INPUT, stageId: 'radio-chemo-adjuvant' })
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
  const preview = await createTreatmentPlanEditorController({ repository, today: () => '2026-08-04' }).preview(VALID_INPUT)
  const page = pageFor(definition, { step: 4, draft, preview: preview.data, viewState: 'ready' })

  await definition.onSave.call(page)
  assert.equal(routes.length, 1)
  assert.match(routes[0], new RegExp(`^${HISTORY_ROUTE}\\?planId=tpl_20260804_editor001`))
  assert.match(routes[0], /completedCount=3/)

  shouldFail = true
  routes.length = 0
  const before = JSON.parse(JSON.stringify(page.data.draft))
  await definition.onSave.call(page)
  assert.deepEqual(page.data.draft, before)
  assert.equal(page.data.inlineError, '方案已发生变化，请重试。')
  assert.deepEqual(routes, [])
})
