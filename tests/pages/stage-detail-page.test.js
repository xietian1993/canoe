const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  PLAN_EDITOR_ROUTE,
  PLAN_LIST_ROUTE,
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

test('radio-chemo stage offers multi-type plan setup without blocking stage content', async () => {
  const page = pageFor(createStageDetailPageDefinition({
    listPlans: async () => ({ ok: true, data: [] })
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
  const page = pageFor(createStageDetailPageDefinition({
    listPlans: async () => ({ ok: true, data: plans }),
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

test('stage plan entry exposes accessible multi-select state and management routes', () => {
  assert.match(wxml, /aria-role="group" aria-label="治疗类型"/)
  assert.match(wxml, /aria-role="checkbox"/)
  assert.match(wxml, /aria-checked="\{\{item\.selected\}\}"/)
  assert.match(wxml, />已选</)
  assert.match(createStageDetailPageDefinition().data.safetyCopy, /请按医院已经确定的方案填写/)
  assert.match(wxss, /min-height:\s*var\(--touch-target\)/)
  assert.match(wxss, /flex-wrap:\s*wrap/)
  assert.doesNotMatch(wxss, /white-space:\s*nowrap/)
  assert.equal(PLAN_LIST_ROUTE, '/pages/treatment-plan-list/treatment-plan-list')
})
