const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  HISTORY_ORIGINS,
  buildHistoryReviewRows,
  createTreatmentPlanHistoryController,
  createTreatmentPlanHistoryPageDefinition,
  updateHistoryActualDate,
  updateHistoryDecision
} = require('../../miniprogram/pages/treatment-plan-history/treatment-plan-history')

test('calendar is a valid treatment history return origin', () => {
  assert.equal(HISTORY_ORIGINS.calendar, 'calendar')
})
const {
  createTreatmentPlanListController
} = require('../../miniprogram/pages/treatment-plan-list/treatment-plan-list')
const {
  createLocalTreatmentPlanRepository
} = require('../../miniprogram/repositories/local-treatment-plan-repository')

const PAGE_ROOT = path.resolve(__dirname, '../../miniprogram/pages/treatment-plan-history/treatment-plan-history')
const wxml = fs.readFileSync(`${PAGE_ROOT}.wxml`, 'utf8')
const wxss = fs.readFileSync(`${PAGE_ROOT}.wxss`, 'utf8')

const TODAY = '2026-08-04'
const PLAN_ID = 'tpl_20260804_history001'
const OCCURRENCE_1 = `toc_${PLAN_ID}_0001`
const OCCURRENCE_2 = `toc_${PLAN_ID}_0002`
const OCCURRENCE_3 = `toc_${PLAN_ID}_0003`

function plan(overrides = {}) {
  return {
    schemaVersion: 1,
    planId: PLAN_ID,
    stageId: 'radio-chemo-adjuvant',
    treatmentType: 'chemotherapy',
    title: '化疗日程',
    planStateAtCreation: 'in-progress',
    scheduleRule: { kind: 'interval', everyDays: 21 },
    startDate: '2026-07-01',
    scheduleEnd: { kind: 'count', count: 4 },
    status: 'active',
    visibility: 'private',
    createdAt: 1,
    updatedAt: 1,
    revision: 4,
    ...overrides
  }
}

function occurrence(sequence, scheduledDate, state = 'needs-review', overrides = {}) {
  return {
    schemaVersion: 1,
    occurrenceId: `toc_${PLAN_ID}_${String(sequence).padStart(4, '0')}`,
    planId: PLAN_ID,
    sequence,
    plannedDate: scheduledDate,
    scheduledDate,
    actualDate: null,
    state,
    completedEventId: null,
    completionSource: null,
    createdAt: 1,
    updatedAt: 1,
    revision: 1,
    ...overrides
  }
}

function repositoryFor(planValue, initialOccurrences) {
  let currentPlan = { ...planValue }
  const stored = new Map(initialOccurrences.map((item) => [item.occurrenceId, { ...item }]))
  const listQueries = []
  return {
    async getPlan(planId) {
      return planId === currentPlan.planId
        ? { ok: true, data: { ...currentPlan } }
        : { ok: false, error: { code: 'NOT_FOUND', message: '没有找到方案。' } }
    },
    async listOccurrences(options = {}) {
      listQueries.push({ ...options })
      const data = [...stored.values()]
        .filter((item) => !options.planId || item.planId === options.planId)
        .filter((item) => !options.fromDate || item.scheduledDate >= options.fromDate)
        .filter((item) => !options.toDate || item.scheduledDate <= options.toDate)
      return { ok: true, data: data.map((item) => ({ ...item })) }
    },
    async setOccurrenceState(occurrenceId, state, expectedRevision) {
      const item = stored.get(occurrenceId)
      if (!item || item.revision !== expectedRevision) {
        return { ok: false, error: { code: 'REVISION_CONFLICT', message: '日期状态已变化。' } }
      }
      const next = { ...item, state, revision: item.revision + 1 }
      stored.set(occurrenceId, next)
      return { ok: true, data: { ...next } }
    },
    async setPlanStatus(planId, status, expectedRevision) {
      if (planId !== currentPlan.planId || expectedRevision !== currentPlan.revision) {
        return { ok: false, error: { code: 'REVISION_CONFLICT', message: '方案已变化。' } }
      }
      currentPlan = { ...currentPlan, status, revision: currentPlan.revision + 1 }
      return { ok: true, data: { ...currentPlan } }
    },
    complete(occurrenceId, actualDate) {
      const item = stored.get(occurrenceId)
      stored.set(occurrenceId, {
        ...item,
        state: 'completed',
        actualDate,
        completedEventId: `event_${occurrenceId}`,
        completionSource: 'history-backfill',
        revision: item.revision + 1
      })
    },
    currentPlan: () => ({ ...currentPlan }),
    stored,
    listQueries
  }
}

function pageFor(definition) {
  return {
    ...definition,
    data: JSON.parse(JSON.stringify(definition.data)),
    setData(patch) { Object.assign(this.data, patch) }
  }
}

function realRepository() {
  const values = new Map([['canoe:v1:consent', { accepted: true, version: 'v1', updatedAt: 1 }]])
  let tick = new Date(`${TODAY}T09:00:00`).getTime()
  return createLocalTreatmentPlanRepository({
    storage: {
      get: (key) => values.get(key),
      set: (key, value) => values.set(key, value),
      remove: (key) => values.delete(key)
    },
    now: () => tick++,
    randomText: () => 'rollover01'
  })
}

test('past generated dates begin uncompleted and unselected while today stays in the calendar', async () => {
  const repository = repositoryFor(plan(), [
    occurrence(1, '2026-07-01'),
    occurrence(2, '2026-07-22'),
    occurrence(3, TODAY, 'pending'),
    occurrence(4, '2026-08-25', 'pending')
  ])
  const controller = createTreatmentPlanHistoryController({ repository, today: () => TODAY })

  const result = await controller.load(PLAN_ID, TODAY)

  assert.equal(result.ok, true)
  assert.deepEqual(result.data.rows.map((row) => row.occurrenceId), [OCCURRENCE_1, OCCURRENCE_2])
  assert.ok(result.data.rows.every((row) => row.state === 'needs-review'))
  assert.ok(result.data.rows.every((row) => row.selected === false))
  assert.ok(result.data.rows.every((row) => row.decision === 'undecided'))
  assert.ok(result.data.rows.every((row) => row.decisionLabel === '尚未选择处理方式'))
  assert.equal(result.data.selectedCount, 0)
  assert.equal(repository.stored.size, 4)
})

test('not-started plans expose only past pending dates for historical review', async () => {
  const repository = repositoryFor(plan({ planStateAtCreation: 'not-started' }), [
    occurrence(1, '2026-08-03', 'pending'),
    occurrence(2, TODAY, 'pending'),
    occurrence(3, '2026-08-05', 'pending')
  ])
  const result = await createTreatmentPlanHistoryController({ repository, today: () => TODAY })
    .load(PLAN_ID, TODAY)

  assert.equal(result.ok, true)
  assert.deepEqual(result.data.rows.map((row) => row.occurrenceId), [OCCURRENCE_1])
  assert.ok(result.data.rows.every((row) => row.selected === false && row.decision === 'undecided'))
})

test('a pending date kept for later remains reachable from management after the local day rolls over', async () => {
  const repository = realRepository()
  let currentDay = TODAY
  const created = await repository.createPlan({
    stageId: 'radio-chemo-adjuvant',
    treatmentType: 'chemotherapy',
    title: '跨日待补记方案',
    planStateAtCreation: 'in-progress',
    startDate: TODAY,
    scheduleRule: { kind: 'interval', everyDays: 7 },
    scheduleEnd: { kind: 'count', count: 2 }
  }, { today: currentDay })
  assert.equal(created.ok, true)

  const firstHistory = createTreatmentPlanHistoryController({ repository, today: () => currentDay })
  const firstLoad = await firstHistory.load(created.data.plan.planId, currentDay)
  assert.equal(firstLoad.ok, true)
  assert.equal(firstLoad.data.rows.length, 0)
  const keptOccurrenceId = created.data.occurrences[0].occurrenceId
  assert.equal((await repository.getOccurrence(keptOccurrenceId)).data.state, 'pending')

  currentDay = '2026-08-05'
  const management = await createTreatmentPlanListController({ repository, today: () => currentDay }).load()
  assert.equal(management.ok, true)
  assert.equal(management.data.cards[0].historyReviewCount, 1)

  const nextHistory = await createTreatmentPlanHistoryController({ repository, today: () => currentDay })
    .load(created.data.plan.planId, currentDay)
  assert.equal(nextHistory.ok, true)
  assert.deepEqual(nextHistory.data.rows.map((row) => row.occurrenceId), [keptOccurrenceId])
  assert.equal(nextHistory.data.rows[0].selected, false)
  assert.equal(nextHistory.data.rows[0].decision, 'undecided')

  currentDay = '2026-08-06'
  const laterManagement = await createTreatmentPlanListController({ repository, today: () => currentDay }).load()
  const laterHistory = await createTreatmentPlanHistoryController({ repository, today: () => currentDay })
    .load(created.data.plan.planId, currentDay)
  assert.equal(laterManagement.data.cards[0].historyReviewCount, 1)
  assert.deepEqual(laterHistory.data.rows.map((row) => row.occurrenceId), [keptOccurrenceId])
})

test('bulk selection is explicit and editing one actual date changes only that review row', () => {
  const reviewRows = buildHistoryReviewRows([
    occurrence(1, '2026-07-01'),
    occurrence(2, '2026-07-22')
  ], [OCCURRENCE_1, OCCURRENCE_2])
  assert.equal(reviewRows.every((row) => row.selected && row.decision === 'complete'), true)

  const rows = updateHistoryActualDate(reviewRows, OCCURRENCE_2, '2026-07-24')
  assert.equal(rows.find((row) => row.occurrenceId === OCCURRENCE_1).actualDate, '2026-07-01')
  assert.equal(rows.find((row) => row.occurrenceId === OCCURRENCE_2).actualDate, '2026-07-24')
  assert.notEqual(rows, reviewRows)
})

test('history review leaves a pending occurrence on today for calendar confirmation', async () => {
  const repository = repositoryFor(plan(), [
    occurrence(1, '2026-08-03'),
    occurrence(2, TODAY, 'pending')
  ])
  const controller = createTreatmentPlanHistoryController({ repository, today: () => TODAY })

  const loaded = await controller.load(PLAN_ID, TODAY)

  assert.equal(loaded.ok, true)
  assert.deepEqual(loaded.data.rows.map((row) => row.occurrenceId), [OCCURRENCE_1])
})

test('future and duplicate actual dates stop the whole confirmation before any write', async () => {
  const repository = repositoryFor(plan(), [
    occurrence(1, '2026-07-01'),
    occurrence(2, '2026-07-22'),
    occurrence(3, '2026-07-29', 'completed', {
      actualDate: '2026-07-30',
      completedEventId: 'evt_plan_existing',
      completionSource: 'history-backfill'
    })
  ])
  let backfillCalls = 0
  const controller = createTreatmentPlanHistoryController({
    repository,
    today: () => TODAY,
    backfillTreatmentOccurrences: async () => {
      backfillCalls += 1
      return { ok: true, data: { completedIds: [], failedIds: [], failedDates: [] } }
    }
  })
  const loaded = await controller.load(PLAN_ID, TODAY)
  let rows = updateHistoryDecision(loaded.data.rows, OCCURRENCE_1, 'complete')
  rows = updateHistoryDecision(rows, OCCURRENCE_2, 'complete')
  rows = updateHistoryActualDate(rows, OCCURRENCE_1, '2026-07-30')
  rows = updateHistoryActualDate(rows, OCCURRENCE_2, '2026-08-05')

  const result = await controller.submit(rows)

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'INVALID_ACTUAL_DATES')
  assert.deepEqual(result.data.rowErrors, {
    [OCCURRENCE_1]: '这个实际日期已有一次完成记录。',
    [OCCURRENCE_2]: '实际日期不能晚于今天。'
  })
  assert.equal(backfillCalls, 0)
})

test('submit rechecks completed dates so a concurrent duplicate cannot create another record', async () => {
  const repository = repositoryFor(plan(), [
    occurrence(1, '2026-07-01'),
    occurrence(2, '2026-07-22', 'cancelled')
  ])
  let backfillCalls = 0
  const controller = createTreatmentPlanHistoryController({
    repository,
    today: () => TODAY,
    backfillTreatmentOccurrences: async () => {
      backfillCalls += 1
      return { ok: true, data: { completedIds: [], failedIds: [], failedDates: [] } }
    }
  })
  const loaded = await controller.load(PLAN_ID, TODAY)
  const rows = updateHistoryDecision(loaded.data.rows, OCCURRENCE_1, 'complete')
  repository.stored.set(OCCURRENCE_2, occurrence(2, '2026-07-22', 'completed', {
    actualDate: '2026-07-01',
    completedEventId: 'evt_plan_concurrent',
    completionSource: 'history-backfill',
    revision: 2
  }))

  const result = await controller.submit(rows)

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'INVALID_ACTUAL_DATES')
  assert.equal(result.data.rowErrors[OCCURRENCE_1], '这个实际日期已有一次完成记录。')
  assert.equal(backfillCalls, 0)
})

test('full-plan load keeps a past logical review row that was rescheduled after today unresolved', async () => {
  const repository = repositoryFor(plan({ planStateAtCreation: 'completed' }), [
    occurrence(1, '2026-08-05', 'needs-review', { plannedDate: '2026-07-01' })
  ])
  const controller = createTreatmentPlanHistoryController({ repository, today: () => TODAY })

  const result = await controller.load(PLAN_ID, TODAY)

  assert.equal(result.ok, true)
  assert.deepEqual(result.data.rows.map((row) => row.occurrenceId), [OCCURRENCE_1])
  assert.equal(result.data.rows[0].plannedDate, '2026-07-01')
  assert.equal(result.data.rows[0].scheduledDate, '2026-08-05')
  assert.equal(repository.currentPlan().status, 'active')
  assert.ok(repository.listQueries.every((query) => query.fromDate === undefined && query.toDate === undefined))
})

test('full-plan duplicate validation reserves completed actual dates even when scheduled dates moved out of range', async () => {
  const repository = repositoryFor(plan(), [
    occurrence(1, '2026-07-01'),
    occurrence(2, '2026-08-06', 'completed', {
      plannedDate: '2026-07-22',
      actualDate: '2026-07-01',
      completedEventId: 'evt_plan_moved_completed',
      completionSource: 'history-backfill'
    })
  ])
  let backfillCalls = 0
  const controller = createTreatmentPlanHistoryController({
    repository,
    today: () => TODAY,
    backfillTreatmentOccurrences: async () => {
      backfillCalls += 1
      return { ok: true, data: { completedIds: [OCCURRENCE_1], failedIds: [], failedDates: [] } }
    }
  })
  const loaded = await controller.load(PLAN_ID, TODAY)
  const rows = updateHistoryDecision(loaded.data.rows, OCCURRENCE_1, 'complete')

  const result = await controller.submit(rows)

  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'INVALID_ACTUAL_DATES')
  assert.equal(result.data.rowErrors[OCCURRENCE_1], '这个实际日期已有一次完成记录。')
  assert.equal(backfillCalls, 0)
})

test('submit preserves successes, selects failures for retry and emits one static summary', async () => {
  const repository = repositoryFor(plan(), [
    occurrence(1, '2026-07-01'),
    occurrence(2, '2026-07-22')
  ])
  const controller = createTreatmentPlanHistoryController({
    repository,
    today: () => TODAY,
    backfillTreatmentOccurrences: async ({ entries }) => {
      repository.complete(entries[0].occurrenceId, entries[0].actualDate)
      return {
        ok: true,
        data: {
          completedIds: [entries[0].occurrenceId],
          failedIds: [entries[1].occurrenceId],
          failedDates: [entries[1].actualDate]
        }
      }
    }
  })
  const loaded = await controller.load(PLAN_ID, TODAY)
  const selectedRows = loaded.data.rows.map((row) => ({ ...row, selected: true, decision: 'complete' }))

  const result = await controller.submit(selectedRows)

  assert.equal(result.ok, true)
  assert.deepEqual(result.data.completedIds, [OCCURRENCE_1])
  assert.deepEqual(result.data.failedIds, [OCCURRENCE_2])
  assert.deepEqual(result.data.failedDates, ['2026-07-22'])
  assert.deepEqual(result.data.rows.map((row) => row.occurrenceId), [OCCURRENCE_2])
  assert.equal(result.data.rows[0].selected, true)
  assert.equal(result.data.selectedCount, 1)
  assert.equal(result.data.feedback.kind, 'static-summary')
  assert.equal(result.data.fireworks, false)
  assert.match(result.data.feedback.text, /成功 1 条/)
  assert.match(result.data.feedback.text, /失败 1 条/)
})

test('skip, cancel and keep-pending remain distinct and never create records or celebration', async () => {
  const repository = repositoryFor(plan(), [
    occurrence(1, '2026-07-01'),
    occurrence(2, '2026-07-22'),
    occurrence(3, TODAY, 'pending')
  ])
  let backfillCalls = 0
  const controller = createTreatmentPlanHistoryController({
    repository,
    today: () => TODAY,
    backfillTreatmentOccurrences: async () => {
      backfillCalls += 1
      return { ok: true, data: { completedIds: [], failedIds: [], failedDates: [] } }
    }
  })
  const loaded = await controller.load(PLAN_ID, TODAY)
  let rows = updateHistoryDecision(loaded.data.rows, OCCURRENCE_1, 'skipped')
  rows = updateHistoryDecision(rows, OCCURRENCE_2, 'cancelled')

  const result = await controller.submit(rows)

  assert.equal(result.ok, true)
  assert.equal(backfillCalls, 0)
  assert.equal(repository.stored.get(OCCURRENCE_1).state, 'skipped')
  assert.equal(repository.stored.get(OCCURRENCE_2).state, 'cancelled')
  assert.equal(repository.stored.get(OCCURRENCE_3).state, 'pending')
  assert.deepEqual(result.data.rows.map((row) => row.occurrenceId), [])
  assert.equal(result.data.feedback.recordCount, 0)
  assert.equal(result.data.fireworks, false)
  assert.equal(result.data.planCompleted, false)
})

test('completed-at-entry plan changes status only after every inferred row is terminal', async () => {
  const repository = repositoryFor(plan({ planStateAtCreation: 'completed' }), [
    occurrence(1, '2026-07-01'),
    occurrence(2, '2026-07-22')
  ])
  const controller = createTreatmentPlanHistoryController({
    repository,
    today: () => TODAY,
    backfillTreatmentOccurrences: async ({ entries }) => {
      for (const entry of entries) repository.complete(entry.occurrenceId, entry.actualDate)
      return { ok: true, data: { completedIds: entries.map((entry) => entry.occurrenceId), failedIds: [], failedDates: [] } }
    }
  })
  const loaded = await controller.load(PLAN_ID, TODAY)
  let rows = updateHistoryDecision(loaded.data.rows, OCCURRENCE_1, 'complete')

  const pending = await controller.submit(rows)
  assert.equal(pending.data.planCompleted, false)
  assert.equal(repository.currentPlan().status, 'active')

  rows = updateHistoryDecision(pending.data.rows, OCCURRENCE_2, 'cancelled')
  const completed = await controller.submit(rows)
  assert.equal(completed.data.planCompleted, true)
  assert.equal(repository.currentPlan().status, 'completed')
  assert.deepEqual(completed.data.rows, [])
})

test('reload repairs a completed-at-entry plan whose rows are already terminal', async () => {
  const repository = repositoryFor(plan({ planStateAtCreation: 'completed' }), [
    occurrence(1, '2026-07-01', 'skipped'),
    occurrence(2, '2026-07-22', 'cancelled')
  ])
  const controller = createTreatmentPlanHistoryController({ repository, today: () => TODAY })

  const result = await controller.load(PLAN_ID, TODAY)

  assert.equal(result.ok, true)
  assert.deepEqual(result.data.rows, [])
  assert.equal(result.data.plan.status, 'completed')
  assert.equal(repository.currentPlan().status, 'completed')
})

test('page keeps retry rows and displays the exact record count before one submission', async () => {
  const repository = repositoryFor(plan(), [occurrence(1, '2026-07-01'), occurrence(2, '2026-07-22')])
  let submitCalls = 0
  const definition = createTreatmentPlanHistoryPageDefinition({
    getTreatmentPlanRepository: () => repository,
    today: () => TODAY,
    backfillTreatmentOccurrences: async ({ entries }) => {
      submitCalls += 1
      repository.complete(entries[0].occurrenceId, entries[0].actualDate)
      return {
        ok: true,
        data: { completedIds: [entries[0].occurrenceId], failedIds: [entries[1].occurrenceId], failedDates: [entries[1].actualDate] }
      }
    }
  })
  const page = pageFor(definition)
  definition.onLoad.call(page, { planId: PLAN_ID, completedCount: '2' })
  await page._loadPromise
  definition.onToggleAll.call(page)

  definition.onReviewSubmit.call(page)
  assert.equal(page.data.confirmationVisible, true)
  assert.equal(page.data.confirmationCount, 2)
  assert.match(page.data.confirmationCopy, /2 条历史健康记录/)
  assert.equal(submitCalls, 0)

  await definition.onConfirmSubmit.call(page)
  assert.equal(submitCalls, 1)
  assert.equal(page.data.confirmationVisible, false)
  assert.deepEqual(page.data.rows.map((row) => row.occurrenceId), [OCCURRENCE_2])
  assert.equal(page.data.rows[0].selected, true)
  assert.equal(page.data.feedback.kind, 'static-summary')
  assert.equal(page.data.fireworks, false)
})

test('page accepts an explicit keep-pending choice as a zero-record review session', async () => {
  const repository = repositoryFor(plan(), [occurrence(1, '2026-07-01')])
  const definition = createTreatmentPlanHistoryPageDefinition({
    getTreatmentPlanRepository: () => repository,
    today: () => TODAY,
    backfillTreatmentOccurrences: async () => {
      throw new Error('keep-pending must not create a health record')
    }
  })
  const page = pageFor(definition)
  await definition.onLoad.call(page, { planId: PLAN_ID })

  definition.onDecisionSelect.call(page, {
    currentTarget: { dataset: { occurrenceId: OCCURRENCE_1, decision: 'needs-review' } }
  })
  const result = definition.onReviewSubmit.call(page)

  assert.equal(result.ok, true)
  assert.equal(page.data.confirmationVisible, true)
  assert.equal(page.data.confirmationCount, 0)
  assert.match(page.data.confirmationCopy, /0 条历史健康记录/)
})

test('history return honors validated editor and list origins without guessing the page stack', async () => {
  const deltas = []
  const repository = repositoryFor(plan(), [occurrence(1, '2026-07-01')])
  const definition = createTreatmentPlanHistoryPageDefinition({
    getTreatmentPlanRepository: () => repository,
    today: () => TODAY,
    navigateBack: ({ delta }) => deltas.push(delta)
  })

  const editorPage = pageFor(definition)
  await definition.onLoad.call(editorPage, { planId: PLAN_ID, origin: HISTORY_ORIGINS.editor })
  definition.onDone.call(editorPage)

  const listPage = pageFor(definition)
  await definition.onLoad.call(listPage, { planId: PLAN_ID, origin: HISTORY_ORIGINS.list })
  definition.onDone.call(listPage)

  const unsafePage = pageFor(definition)
  await definition.onLoad.call(unsafePage, { planId: PLAN_ID, origin: 'editor&delta=99' })
  definition.onDone.call(unsafePage)

  assert.deepEqual(deltas, [2, 1, 1])
})

test('history review remains explicit, readable and operable with large text on narrow screens', () => {
  for (const copy of [
    '历史日期核对', '选择全部推算日期', '计划日期', '实际日期',
    '跳过', '取消', '保留待补记', '本次将创建 {{confirmationCount}} 条历史健康记录'
  ]) assert.match(wxml, new RegExp(copy))
  assert.match(wxml, /aria-role="checkbox"/)
  assert.match(wxml, /aria-checked="\{\{item\.selected\}\}"/)
  assert.match(wxml, /role="dialog"/)
  assert.match(wxml, /role="status"/)
  assert.match(wxml, /role="alert"/)
  assert.match(wxss, /min-height:\s*var\(--touch-target\)/)
  assert.match(wxss, /flex-wrap:\s*wrap/)
  assert.match(wxss, /overflow-wrap:\s*anywhere/)
  assert.match(wxss, /@media\s*\(max-width:/)
  assert.doesNotMatch(wxss, /white-space:\s*nowrap/)
})
