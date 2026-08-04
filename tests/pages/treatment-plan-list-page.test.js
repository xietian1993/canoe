const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  CALENDAR_ROUTE,
  HISTORY_ROUTE,
  PLAN_EDITOR_ROUTE,
  createTreatmentPlanListController,
  createTreatmentPlanListPageDefinition,
  presentPlanCard
} = require('../../miniprogram/pages/treatment-plan-list/treatment-plan-list')
const {
  TREATMENT_PLAN_STORAGE_KEYS,
  createLocalTreatmentPlanRepository
} = require('../../miniprogram/repositories/local-treatment-plan-repository')
const { eventIdForOccurrence } = require('../../miniprogram/domain/treatment-plan')

const PAGE_ROOT = path.resolve(__dirname, '../../miniprogram/pages/treatment-plan-list/treatment-plan-list')
const wxml = fs.readFileSync(`${PAGE_ROOT}.wxml`, 'utf8')
const wxss = fs.readFileSync(`${PAGE_ROOT}.wxss`, 'utf8')
const TODAY = '2026-08-04'

function memoryRepository() {
  const values = new Map([['canoe:v1:consent', { accepted: true, version: 'v1', updatedAt: 1 }]])
  let tick = new Date(`${TODAY}T09:00:00`).getTime()
  const repository = createLocalTreatmentPlanRepository({
    storage: {
      get: (key) => values.get(key),
      set: (key, value) => values.set(key, value),
      remove: (key) => values.delete(key)
    },
    now: () => tick++,
    randomText: (() => {
      let sequence = 0
      return () => `list${String(++sequence).padStart(4, '0')}`
    })()
  })
  return { repository, values }
}

function input(treatmentType, title) {
  return {
    stageId: 'radio-chemo-adjuvant',
    treatmentType,
    title,
    planStateAtCreation: 'not-started',
    startDate: TODAY,
    scheduleRule: { kind: 'interval', everyDays: 7 },
    scheduleEnd: { kind: 'count', count: 6 }
  }
}

function pageFor(definition) {
  return {
    ...definition,
    data: JSON.parse(JSON.stringify(definition.data)),
    setData(patch) { Object.assign(this.data, patch) }
  }
}

test('presents type, title, next date, completed progress and text status from the full logical schedule', () => {
  const plan = {
    ...input('chemotherapy', '周三化疗'),
    planId: 'tpl_20260804_card0001',
    status: 'active',
    revision: 3
  }
  const occurrences = [
    { planId: plan.planId, sequence: 1, scheduledDate: '2026-07-01', state: 'completed' },
    { planId: plan.planId, sequence: 2, scheduledDate: '2026-07-08', state: 'completed' },
    { planId: plan.planId, sequence: 3, scheduledDate: TODAY, state: 'pending' }
  ]

  const card = presentPlanCard(plan, occurrences, TODAY)
  assert.equal(card.typeLabel, '化疗')
  assert.equal(card.title, '周三化疗')
  assert.equal(card.nextScheduledDate, TODAY)
  assert.equal(card.progressLabel, '第 2 / 6 次')
  assert.equal(card.statusLabel, '进行中')
})

test('lists concurrent plans and previews affected future dates before update', async () => {
  const { repository } = memoryRepository()
  const first = await repository.createPlan(input('chemotherapy', '化疗日程'), { today: TODAY })
  const second = await repository.createPlan(input('radiotherapy', '放疗日程'), { today: TODAY })
  assert.equal(first.ok && second.ok, true)

  const controller = createTreatmentPlanListController({ repository, today: () => TODAY })
  const result = await controller.load()
  assert.equal(result.ok, true)
  assert.equal(result.data.cards.length, 2)
  assert.deepEqual(new Set(result.data.cards.map((card) => card.typeLabel)), new Set(['化疗', '放疗']))

  const plan = first.data.plan
  const preview = await controller.previewStatusChange(plan.planId, 'paused')
  assert.equal(preview.ok, true)
  assert.equal(preview.data.requiresConfirmation, true)
  assert.equal(preview.data.expectedRevision, plan.revision)
  assert.equal(preview.data.affectedCount, 6)
  assert.equal(preview.data.affectedDates[0], TODAY)
})

test('status preview covers the full logical range while respecting stored terminal and moved rows', async () => {
  const { repository, values } = memoryRepository()
  const created = await repository.createPlan({
    ...input('endocrine', '长期日程'),
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'count', count: 365 }
  }, { today: TODAY })
  assert.equal(created.ok, true)
  assert.ok(values.get(TREATMENT_PLAN_STORAGE_KEYS.occurrences).length <= 90)

  const materialized = (await repository.listOccurrences({ planId: created.data.plan.planId, today: TODAY })).data
  await repository.setOccurrenceState(materialized[0].occurrenceId, 'skipped', materialized[0].revision)
  await repository.rescheduleOccurrence(materialized[1].occurrenceId, '2027-08-10', materialized[1].revision)

  const preview = await createTreatmentPlanListController({ repository, today: () => TODAY })
    .previewStatusChange(created.data.plan.planId, 'paused')
  assert.equal(preview.ok, true)
  assert.equal(preview.data.affectedCount, 364)
  assert.equal(preview.data.affectedFirstDate, '2026-08-06')
  assert.equal(preview.data.affectedLastDate, '2027-08-10')
  assert.equal(preview.data.affectedDatesTruncated, true)
  assert.ok(preview.data.affectedDates.length < preview.data.affectedCount)
})

test('occurrence changes invalidate a status preview without changing the plan status', async () => {
  const { repository } = memoryRepository()
  const created = await repository.createPlan(input('chemotherapy', '化疗日程'), { today: TODAY })
  const plan = created.data.plan
  const controller = createTreatmentPlanListController({ repository, today: () => TODAY })
  const preview = await controller.previewStatusChange(plan.planId, 'paused')
  assert.match(preview.data.previewToken, /^[a-f0-9]{16}$/)

  const occurrence = (await repository.listOccurrences({ planId: plan.planId, today: TODAY })).data[0]
  const moved = await repository.rescheduleOccurrence(occurrence.occurrenceId, '2026-08-20', occurrence.revision)
  assert.equal(moved.ok, true)

  const result = await controller.confirmStatusChange(preview.data)
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'PREVIEW_STALE')
  assert.equal(result.data.requiresConfirmation, true)
  assert.notEqual(result.data.previewToken, preview.data.previewToken)
  assert.equal(result.data.affectedDates.includes('2026-08-20'), true)
  assert.equal((await repository.getPlan(plan.planId)).data.status, 'active')

  const latestOccurrence = (await repository.getOccurrence(occurrence.occurrenceId)).data
  const skipped = await repository.setOccurrenceState(latestOccurrence.occurrenceId, 'skipped', latestOccurrence.revision)
  assert.equal(skipped.ok, true)
  const stateChanged = await controller.confirmStatusChange(result.data)
  assert.equal(stateChanged.error.code, 'PREVIEW_STALE')
  assert.notEqual(stateChanged.data.previewToken, result.data.previewToken)
  assert.equal((await repository.getPlan(plan.planId)).data.status, 'active')
})

test('status confirmation re-reads the latest revision and refuses a stale preview', async () => {
  const { repository } = memoryRepository()
  const created = await repository.createPlan(input('chemotherapy', '化疗日程'), { today: TODAY })
  const controller = createTreatmentPlanListController({ repository, today: () => TODAY })
  const preview = await controller.previewStatusChange(created.data.plan.planId, 'paused')

  const external = await repository.updatePlan(
    created.data.plan.planId,
    input('chemotherapy', '化疗日程（已更新）'),
    created.data.plan.revision,
    { today: TODAY }
  )
  assert.equal(external.ok, true)
  const result = await controller.confirmStatusChange(preview.data)
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'REVISION_CONFLICT')
  assert.equal(result.data.requiresConfirmation, true)
  assert.equal(result.data.expectedRevision, external.data.revision)
  assert.equal((await repository.getPlan(created.data.plan.planId)).data.status, 'active')
})

test('archive keeps completed history and removes the plan only from active defaults', async () => {
  const { repository, values } = memoryRepository()
  const created = await repository.createPlan(input('chemotherapy', '化疗日程'), { today: TODAY })
  const plan = created.data.plan
  const occurrence = (await repository.listOccurrences({ planId: plan.planId, today: TODAY })).data[0]
  const completed = await repository.completeOccurrence(
    occurrence.occurrenceId,
    TODAY,
    eventIdForOccurrence(occurrence.occurrenceId),
    'today',
    occurrence.revision
  )
  assert.equal(completed.ok, true)

  const controller = createTreatmentPlanListController({ repository, today: () => TODAY })
  const archived = await controller.archive(plan.planId, plan.revision)
  assert.equal(archived.ok, true)
  assert.equal((await controller.load()).data.cards.some((card) => card.planId === plan.planId), false)

  const history = await repository.listOccurrences({ planId: plan.planId, includeInactive: true, today: TODAY })
  assert.ok(history.data.some((item) => item.occurrenceId === occurrence.occurrenceId && item.state === 'completed'))
  assert.ok(values.get(TREATMENT_PLAN_STORAGE_KEYS.occurrences).length)
})

test('progress stays semantically honest when preserved completion history exceeds the revised total', () => {
  const plan = {
    ...input('chemotherapy', '缩短后的方案'),
    scheduleEnd: { kind: 'count', count: 2 },
    planId: 'tpl_20260804_history1',
    status: 'active',
    revision: 5
  }
  const occurrences = [1, 2, 3, 4].map((sequence) => ({
    planId: plan.planId,
    sequence,
    scheduledDate: `2026-07-${String(sequence).padStart(2, '0')}`,
    state: 'completed'
  }))

  const card = presentPlanCard(plan, occurrences, TODAY)
  assert.equal(card.progressLabel, '已记录 4 次 · 当前方案共 2 次')
  assert.equal(card.progressAriaLabel, '已记录 4 次，当前方案共 2 次')
  assert.doesNotMatch(card.progressLabel, /4 \/ 2/)
})

test('card counts reviewable logical history by planned date even after it is rescheduled', () => {
  const plan = {
    ...input('chemotherapy', '历史待核对方案'),
    planStateAtCreation: 'in-progress',
    planId: 'tpl_20260804_reviewcard',
    status: 'active',
    revision: 2
  }
  const occurrences = [
    { planId: plan.planId, occurrenceId: 'toc_review_1', sequence: 1, plannedDate: '2026-07-01', scheduledDate: '2026-08-20', state: 'needs-review' },
    { planId: plan.planId, occurrenceId: 'toc_review_2', sequence: 2, plannedDate: TODAY, scheduledDate: TODAY, state: 'pending' },
    { planId: plan.planId, occurrenceId: 'toc_review_3', sequence: 3, plannedDate: '2026-08-20', scheduledDate: '2026-07-20', state: 'needs-review' },
    { planId: plan.planId, occurrenceId: 'toc_review_4', sequence: 4, plannedDate: '2026-07-22', scheduledDate: '2026-07-22', state: 'skipped' }
  ]

  const card = presentPlanCard(plan, occurrences, TODAY)

  assert.equal(card.historyReviewCount, 2)
  assert.equal(card.hasHistoryReview, true)
  assert.equal(card.historyReviewLabel, '继续核对历史日期（2 个待核对）')
  assert.equal(presentPlanCard(plan, occurrences.map((item) => ({ ...item, state: 'skipped' })), TODAY).hasHistoryReview, false)
  assert.equal(presentPlanCard({ ...plan, planStateAtCreation: 'not-started' }, [
    { ...occurrences[1], state: 'pending' }
  ], TODAY).historyReviewCount, 1)
  assert.equal(presentPlanCard({ ...plan, planStateAtCreation: 'not-started' }, [
    { ...occurrences[1], plannedDate: '2026-08-05', scheduledDate: '2026-08-05', state: 'pending' }
  ], TODAY).historyReviewCount, 0)
})

test('management page exposes a restart-safe history action and routes with list origin', async () => {
  const routes = []
  const plan = {
    ...input('chemotherapy', '化疗日程'),
    planStateAtCreation: 'in-progress',
    schemaVersion: 1,
    planId: 'tpl_20260804_reviewpage',
    status: 'active',
    visibility: 'private',
    createdAt: 1,
    updatedAt: 1,
    revision: 1
  }
  const repository = {
    listPlans: async () => ({ ok: true, data: [plan] }),
    listOccurrences: async () => ({ ok: true, data: [
      { planId: plan.planId, occurrenceId: 'toc_review_page', sequence: 1, plannedDate: '2026-07-01', scheduledDate: '2026-08-20', state: 'needs-review' }
    ] })
  }
  const page = pageFor(createTreatmentPlanListPageDefinition({
    getTreatmentPlanRepository: () => repository,
    today: () => TODAY,
    navigateTo: ({ url }) => routes.push(url)
  }))

  await page.loadPlans()
  page.onContinueHistory({ currentTarget: { dataset: { planId: plan.planId } } })

  assert.equal(page.data.cards[0].historyReviewCount, 1)
  assert.equal(routes[0], `${HISTORY_ROUTE}?planId=${plan.planId}&origin=list`)
})

test('management page routes edits through the recovery-aware editor and confirms every lifecycle mutation', async () => {
  const routes = []
  const plan = {
    ...input('chemotherapy', '化疗日程'),
    schemaVersion: 1,
    planId: 'tpl_20260804_page0001',
    status: 'active',
    visibility: 'private',
    createdAt: 1,
    updatedAt: 1,
    revision: 1
  }
  const repository = {
    listPlans: async () => ({ ok: true, data: [plan] }),
    listOccurrences: async () => ({ ok: true, data: [] }),
    getPlan: async () => ({ ok: true, data: plan }),
    setPlanStatus: async () => ({ ok: true, data: { ...plan, status: 'paused', revision: 2 } })
  }
  const definition = createTreatmentPlanListPageDefinition({
    getTreatmentPlanRepository: () => repository,
    today: () => TODAY,
    navigateTo: ({ url }) => routes.push(url)
  })
  const page = pageFor(definition)
  await page.loadPlans()

  page.onEditPlan({ currentTarget: { dataset: { planId: plan.planId } } })
  page.onViewCalendar({ currentTarget: { dataset: { planId: plan.planId } } })
  assert.equal(routes[0], `${PLAN_EDITOR_ROUTE}?planId=${plan.planId}`)
  assert.equal(routes[1], `${CALENDAR_ROUTE}?planId=${plan.planId}`)

  await page.onRequestStatusChange({ currentTarget: { dataset: { planId: plan.planId, status: 'paused' } } })
  assert.equal(page.data.confirmationVisible, true)
  assert.equal(page.data.pendingMutation.requiresConfirmation, true)
  assert.equal(page.data.pendingMutation.affectedCount, 6)
})

test('resume requires choosing preserved dates or recovery-aware editing before activation', async () => {
  const routes = []
  let statusWrites = 0
  const plan = {
    ...input('chemotherapy', '暂停的化疗日程'),
    schemaVersion: 1,
    planId: 'tpl_20260804_resume01',
    status: 'paused',
    visibility: 'private',
    createdAt: 1,
    updatedAt: 1,
    revision: 2
  }
  const repository = {
    listPlans: async () => ({ ok: true, data: [plan] }),
    listOccurrences: async () => ({ ok: true, data: [] }),
    getPlan: async () => ({ ok: true, data: plan }),
    setPlanStatus: async () => {
      statusWrites += 1
      return { ok: true, data: { ...plan, status: 'active', revision: 3 } }
    }
  }
  const page = pageFor(createTreatmentPlanListPageDefinition({
    getTreatmentPlanRepository: () => repository,
    today: () => TODAY,
    navigateTo: ({ url }) => routes.push(url)
  }))
  await page.loadPlans()
  await page.onRequestStatusChange({ currentTarget: { dataset: { planId: plan.planId, status: 'active' } } })

  await page.onConfirmMutation()
  assert.equal(statusWrites, 0)
  assert.match(page.data.inlineError, /选择/)

  page.onResumeModeSelect({ currentTarget: { dataset: { resumeMode: 'edit' } } })
  await page.onConfirmMutation()
  assert.equal(statusWrites, 0)
  assert.equal(routes[0], `${PLAN_EDITOR_ROUTE}?planId=${plan.planId}`)
  assert.equal(page.data.confirmationVisible, false)
})

test('cards, actions and confirmation remain readable with large text and narrow screens', () => {
  for (const copy of ['并行治疗方案', '查看日历', '继续核对历史日期', '调整未来安排', '暂停', '恢复', '归档', '保留', '新增', '取消']) {
    assert.match(wxml, new RegExp(copy))
  }
  assert.match(wxml, /role="status"/)
  assert.match(wxml, /role="alert"/)
  assert.match(wxml, /aria-role="radiogroup" aria-label="恢复方式"/)
  assert.match(wxml, /aria-role="radio"/)
  assert.match(wxml, /aria-label="\{\{item\.progressAriaLabel\}\}"/)
  assert.match(wxml, /aria-label="\{\{item\.historyReviewLabel\}\}"/)
  assert.match(wxss, /min-height:\s*var\(--touch-target\)/)
  assert.match(wxss, /flex-wrap:\s*wrap/)
  assert.match(wxss, /@media\s*\(max-width:/)
  assert.doesNotMatch(wxss, /white-space:\s*nowrap/)
})
