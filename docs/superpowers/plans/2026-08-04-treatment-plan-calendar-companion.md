# Treatment Plan Calendar and Companion Feedback Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为“放化疗与辅助治疗”阶段增加可并行的治疗方案、周期日历、进行中方案历史补记，以及小舟嘴边气泡和明显完成庆祝反馈。

**Architecture:** 以纯函数日期规则生成逻辑日历，以独立的 `TreatmentPlanV1` 和 `TreatmentOccurrenceV1` 仓库保存计划与有状态实例；统一日历视图聚合健康记录、手工未来安排和方案实例。一次安排确认完成时通过确定性健康记录 ID 实现幂等写入，并由独立庆祝选择器触发一次性小舟反馈。

**Tech Stack:** 微信小程序原生 WXML/WXSS/CommonJS JavaScript、Node.js 内置测试运行器、注入式 `wx` 本机存储、现有 `pet-avatar` 分层 PNG 与 WXSS 动画、Terser 生成宠物小屋运行文件。

## Global Constraints

- 发布版本升级为 `1.2.0`；不加入账号、云数据库、AI 接口、订阅消息、音频、GIF、Lottie 或新的运行时依赖。
- 治疗类型和周期只能作为用户录入医院既定方案的模板，不能推荐类型、疗程、药物、剂量或适用性。
- 支持化疗、放疗、靶向治疗、内分泌治疗、免疫治疗和其他治疗；同一用户可以建立多条并行方案。
- 一次完成操作对应当天一次治疗安排，不拆分药物、剂量、照射部位或医疗步骤。
- 历史推算结果一律先标记 `needs-review`，不得自动判定为已完成。
- 已完成健康记录不可因方案调整、暂停、归档或后续写入失败而回滚或覆盖。
- 小舟上下文不得包含方案标题、药物、剂量、检查结果、医院或备注；所有回复仍为本机预设文案。
- 普通完成动画持续约 `1.5–2s`，节点动画约 `2–2.5s`；普通跳跃 `20–28rpx`、缩放 `1.06–1.08`、摆动 `6–8deg`。
- “减少动态”时不得执行明显位移、旋转、缩放或烟花扩散，只显示静态暖光、星点和表情。
- 单条长期方案最多跨十年；待核实实例只物化今天起未来 90 天窗口，历史有状态实例永久保留。
- 所有日期以本地 `YYYY-MM-DD` 自然日计算；不得用 UTC 毫秒差直接替代自然日规则。
- 主包继续保持在 `1.8 MiB` 安全预算内。
- 宠物小屋逻辑只修改 `sources/miniprogram/pages/companion/companion.js`，然后运行 `npm run build:companion` 生成 `miniprogram/pages/companion/companion.js`；不得直接维护压缩产物。
- 不合并主干、不推送、不上传开发版本或提交微信审核，除非用户另行明确要求。

---

## File Responsibility Map

- `miniprogram/domain/treatment-schedule.js`：本地自然日解析、周期校验、逻辑日期生成、分页预览和 90 天窗口。
- `miniprogram/domain/treatment-plan.js`：方案与实例严格结构、生命周期、未来变更差异和确定性 ID。
- `miniprogram/domain/treatment-celebration.js`：普通、首次、半程、最终节点的幂等选择。
- `miniprogram/domain/calendar-item-view.js`：把健康记录、手工提醒和方案实例规范成统一只读日历项。
- `miniprogram/repositories/local-treatment-plan-repository.js`：三个本机键、并发修订、滚动物化、修复与清除。
- `miniprogram/repositories/treatment-plan-repository.js`：微信运行时单例与不可用兜底接口。
- `miniprogram/services/treatment-plan-completion.js`：方案实例到健康记录的一致性协调、历史批量补记和宠物成长登记。
- `miniprogram/data/treatment-plan-templates.js`：仅用于录入的类型、周期模板和安全说明。
- `miniprogram/components/pet-speech-bubble/*`：嘴边箭头、关闭、特大字滚动和减少动态气泡。
- `miniprogram/pages/treatment-plan-editor/*`：四步新建/编辑向导与日期预览。
- `miniprogram/pages/treatment-plan-list/*`：并行方案管理、暂停、恢复、归档和调整入口。
- `miniprogram/pages/treatment-plan-history/*`：过去实例批量核对、例外日期和部分失败重试。
- `miniprogram/pages/treatment-calendar/*`：统一日历、当天完成动作、小舟反馈和庆祝背景。
- `sources/miniprogram/pages/companion/companion.js`：宠物小屋统一任务源与气泡状态；运行文件由构建脚本生成。

---

### Task 1: Local-Date Schedule Engine

**Files:**
- Create: `miniprogram/domain/treatment-schedule.js`
- Create: `tests/domain/treatment-schedule.test.js`

**Interfaces:**
- Produces: `TREATMENT_TYPES`, `SCHEDULE_KINDS`, `MAX_PLAN_SPAN_DAYS`, `MATERIALIZATION_WINDOW_DAYS`.
- Produces: `validateLocalDate(value)`, `addLocalDays(value, amount)`, `buildSchedule(input)`, `buildSchedulePreview(input, options)`, `sliceScheduleWindow(schedule, fromDate, toDate)`.
- `buildSchedule(input)` returns `{ ok: true, data: { dates, totalCount, firstDate, lastDate } }` or a controlled `{ ok: false, error }`.

- [ ] **Step 1: Write failing interval and weekday tests**

```js
test('generates 7, 14 and 21 day natural-date schedules across month boundaries', () => {
  for (const [everyDays, expected] of [
    [7, ['2026-08-28', '2026-09-04', '2026-09-11']],
    [14, ['2026-08-28', '2026-09-11', '2026-09-25']],
    [21, ['2026-08-28', '2026-09-18', '2026-10-09']]
  ]) {
    const result = buildSchedule({
      startDate: '2026-08-28',
      scheduleRule: { kind: 'interval', everyDays },
      scheduleEnd: { kind: 'count', count: 3 }
    })
    assert.deepEqual(result.data.dates, expected)
  }
})

test('generates weekday radiation entries until the selected count', () => {
  const result = buildSchedule({
    startDate: '2026-08-03',
    scheduleRule: { kind: 'weekdays', weekdays: [1, 2, 3, 4, 5] },
    scheduleEnd: { kind: 'count', count: 7 }
  })
  assert.deepEqual(result.data.dates, [
    '2026-08-03', '2026-08-04', '2026-08-05', '2026-08-06',
    '2026-08-07', '2026-08-10', '2026-08-11'
  ])
})
```

- [ ] **Step 2: Add failing validation, leap-year, explicit-date, end-date and long-window tests**

```js
test('rejects infinite, malformed and over-ten-year schedules', () => {
  assert.equal(buildSchedule({ startDate: '2026-08-01', scheduleRule: { kind: 'daily' } }).error.code, 'SCHEDULE_END_REQUIRED')
  assert.equal(buildSchedule({ startDate: '2026-02-30', scheduleRule: { kind: 'daily' }, scheduleEnd: { kind: 'count', count: 2 } }).error.code, 'INVALID_LOCAL_DATE')
  assert.equal(buildSchedule({ startDate: '2026-08-01', scheduleRule: { kind: 'interval', everyDays: 0 }, scheduleEnd: { kind: 'count', count: 2 } }).error.code, 'INVALID_INTERVAL')
})

test('slices a stable 90-day materialization window without renumbering', () => {
  const schedule = buildSchedule({
    startDate: '2026-01-01',
    scheduleRule: { kind: 'daily' },
    scheduleEnd: { kind: 'end-date', endDate: '2028-12-31' }
  }).data
  const window = sliceScheduleWindow(schedule, '2026-08-01', '2026-10-29')
  assert.equal(window[0].sequence, 213)
  assert.equal(window.at(-1).localDate, '2026-10-29')
})
```

- [ ] **Step 3: Run the tests and verify RED**

Run: `node --test tests/domain/treatment-schedule.test.js`

Expected: FAIL because `miniprogram/domain/treatment-schedule.js` does not exist.

- [ ] **Step 4: Implement strict natural-date generation**

Use UTC only as a parsing/formatting container for already validated calendar parts:

```js
function dateOrdinal(value) {
  const [year, month, day] = value.split('-').map(Number)
  return Math.floor(Date.UTC(year, month - 1, day) / 86400000)
}

function addLocalDays(value, amount) {
  const date = new Date((dateOrdinal(value) + amount) * 86400000)
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`
}
```

Normalize weekday lists by deduplicating and sorting `0–6`. Explicit dates are deduplicated, sorted and derive their own count. Other rules require exactly one end condition. `buildSchedulePreview` returns page data plus total/first/last summaries instead of requiring the UI to render thousands of rows.

- [ ] **Step 5: Run focused tests**

Run: `node --test tests/domain/treatment-schedule.test.js`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/domain/treatment-schedule.js tests/domain/treatment-schedule.test.js
git commit -m "feat: add treatment schedule engine"
```

### Task 2: Treatment Plan, Occurrence, Diff, and Celebration Domains

**Files:**
- Create: `miniprogram/domain/treatment-plan.js`
- Create: `miniprogram/domain/treatment-celebration.js`
- Create: `tests/domain/treatment-plan.test.js`
- Create: `tests/domain/treatment-celebration.test.js`

**Interfaces:**
- Consumes: Task 1 schedule engine.
- Produces: `createTreatmentPlan(input, context)`, `isStoredTreatmentPlan(value)`, `createOccurrence(plan, sequence, date, context)`, `isStoredTreatmentOccurrence(value)`.
- Produces: `previewPlanUpdate(plan, occurrences, input, today)`, `changePlanStatus(plan, status, now)`, `rescheduleOccurrence(occurrence, nextDate, now)`, `changeOccurrenceState(occurrence, state, now)`.
- Produces: `occurrenceIdFor(planId, sequence)`, `eventIdForOccurrence(occurrenceId)`.
- Produces: `selectTreatmentCelebration(context)` returning `ordinary`, `first`, `half`, `final`, `static-summary`, or `null`.

- [ ] **Step 1: Write failing aggregate and deterministic-ID tests**

```js
test('creates a private active plan and stable occurrence ids', () => {
  const plan = createTreatmentPlan(validPlanInput(), {
    now: 1000,
    planId: 'tpl_20260804_plan000001'
  }).data
  const first = createOccurrence(plan, 1, '2026-08-10', { now: 1000 }).data
  const moved = rescheduleOccurrence(first, '2026-08-11', 2000).data
  assert.equal(first.occurrenceId, 'toc_tpl_20260804_plan000001_0001')
  assert.equal(moved.occurrenceId, first.occurrenceId)
  assert.equal(moved.plannedDate, '2026-08-10')
  assert.equal(moved.scheduledDate, '2026-08-11')
  assert.match(eventIdForOccurrence(first.occurrenceId), /^evt_plan_[a-f0-9]{32}$/)
})
```

- [ ] **Step 2: Write failing update-diff and history-protection tests**

```js
test('plan update preserves terminal history and cancels only removed future occurrences', () => {
  const diff = previewPlanUpdate(plan, [
    occurrence({ sequence: 1, state: 'completed', scheduledDate: '2026-08-01' }),
    occurrence({ sequence: 2, state: 'pending', scheduledDate: '2026-08-22' }),
    occurrence({ sequence: 3, state: 'pending', scheduledDate: '2026-09-12' })
  ], { ...planInput, scheduleEnd: { kind: 'count', count: 2 } }, '2026-08-04')
  assert.deepEqual(diff.data.preserved.map(item => item.sequence), [1, 2])
  assert.deepEqual(diff.data.cancelled.map(item => item.sequence), [3])
})
```

- [ ] **Step 3: Write failing celebration boundary tests**

```js
test('selects first, half and final once without celebrating skipped endings', () => {
  assert.equal(selectTreatmentCelebration({ completedCount: 1, totalCount: 6, isCompletionAction: true, seen: [] }).kind, 'first')
  assert.equal(selectTreatmentCelebration({ completedCount: 3, totalCount: 6, isCompletionAction: true, seen: ['first'] }).kind, 'half')
  assert.equal(selectTreatmentCelebration({ completedCount: 6, totalCount: 6, remainingCount: 0, isCompletionAction: true, seen: ['first', 'half'] }).kind, 'final')
  assert.equal(selectTreatmentCelebration({ completedCount: 5, totalCount: 6, remainingCount: 0, endedBy: 'cancelled', seen: [] }), null)
})
```

- [ ] **Step 4: Run and verify RED**

Run: `node --test tests/domain/treatment-plan.test.js tests/domain/treatment-celebration.test.js`

Expected: FAIL because both modules are missing.

- [ ] **Step 5: Implement strict stored shapes and lifecycle guards**

Use exact field allowlists and include `revision` for conflict detection. `occurrenceId` depends on plan ID and sequence, never on date. `previewPlanUpdate` may mutate only future `pending` or `needs-review` instances; completed, skipped and cancelled history is returned unchanged. Status transitions allow `active ↔ paused`, `active|paused → completed|archived`; archived plans cannot be reopened in v1.

- [ ] **Step 6: Run focused tests**

Run: `node --test tests/domain/treatment-plan.test.js tests/domain/treatment-celebration.test.js tests/domain/health-event.test.js`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add miniprogram/domain/treatment-plan.js miniprogram/domain/treatment-celebration.js tests/domain/treatment-plan.test.js tests/domain/treatment-celebration.test.js
git commit -m "feat: add treatment plan lifecycle"
```

### Task 3: Local Treatment Plan Repository and Rolling Materialization

**Files:**
- Create: `miniprogram/repositories/local-treatment-plan-repository.js`
- Create: `miniprogram/repositories/treatment-plan-repository.js`
- Create: `tests/repositories/local-treatment-plan-repository.test.js`

**Interfaces:**
- Consumes: Task 1 and Task 2 domains plus current v1 consent.
- Produces repository methods: `createPlan`, `getPlan`, `listPlans`, `previewPlanUpdate`, `updatePlan`, `setPlanStatus`, `listOccurrences`, `getOccurrence`, `rescheduleOccurrence`, `setOccurrenceState`, `completeOccurrence`, `reconcileCompletedEvents`, `getCelebrationState`, `markCelebrated`, `clearLocalTreatmentPlanData`.
- Produces storage constants `TREATMENT_PLAN_STORAGE_KEYS.plans`, `.occurrences`, `.celebrations`.

- [ ] **Step 1: Write failing storage separation and consent tests**

```js
test('stores plans, occurrences and celebration ids in separate local keys', async () => {
  const repo = readyRepository()
  const created = await repo.createPlan(validPlanInput(), { today: '2026-08-04' })
  assert.equal(created.ok, true)
  assert.equal(storage.get('canoe:v1:treatment-plans').length, 1)
  assert.ok(storage.get('canoe:v1:treatment-occurrences').length > 0)
  assert.deepEqual(storage.get('canoe:v1:treatment-celebrations'), {})
})

test('refuses mutations without current consent and returns cloned values', async () => {
  const result = await repositoryWithoutConsent().createPlan(validPlanInput())
  assert.equal(result.error.code, 'CONSENT_REQUIRED')
})
```

- [ ] **Step 2: Write failing rolling-window, conflict, repair and clear tests**

```js
test('materializes only stateful history and the next 90 days', async () => {
  const repo = readyRepository()
  const plan = (await repo.createPlan(longDailyPlan(), { today: '2026-08-04' })).data.plan
  const stored = storage.get(TREATMENT_PLAN_STORAGE_KEYS.occurrences)
  assert.ok(stored.length <= 91)
  await repo.listOccurrences({ planId: plan.planId, fromDate: '2026-10-01', toDate: '2026-12-29' })
  assert.ok(storage.get(TREATMENT_PLAN_STORAGE_KEYS.occurrences).some(item => item.scheduledDate === '2026-12-29'))
})

test('in-progress and completed-at-creation plans require review for every inferred past date', async () => {
  const created = await repo.createPlan(inProgressPlan(), { today: '2026-08-04' })
  const past = (await repo.listOccurrences({ planId: created.data.plan.planId, toDate: '2026-08-03' })).data
  assert.ok(past.length > 0)
  assert.ok(past.every(item => item.state === 'needs-review'))
  assert.equal(created.data.plan.status, 'active')
})

test('clear removes and verifies all three treatment plan keys', async () => {
  assert.deepEqual(await repo.clearLocalTreatmentPlanData(), { ok: true, data: null })
  for (const key of Object.values(TREATMENT_PLAN_STORAGE_KEYS)) assert.equal(storage.get(key), undefined)
})
```

- [ ] **Step 3: Run and verify RED**

Run: `node --test tests/repositories/local-treatment-plan-repository.test.js`

Expected: FAIL because repository modules are missing.

- [ ] **Step 4: Implement defensive local persistence**

Use exact validators, JSON cloning, accepted-consent gating and `expectedRevision` conflicts matching the health/reminder repositories. Store:

```js
const TREATMENT_PLAN_STORAGE_KEYS = Object.freeze({
  plans: 'canoe:v1:treatment-plans',
  occurrences: 'canoe:v1:treatment-occurrences',
  celebrations: 'canoe:v1:treatment-celebrations'
})
```

Write the plan before generated instances so a partial failure is repairable by rematerializing from the rule. `listOccurrences` validates the full arrays, materializes missing stable IDs in the requested window, and never deletes terminal history. A `completed` creation state remains operationally `active` until its inferred history has been reviewed; the history page marks the plan completed only after no `needs-review` or pending logical dates remain. Runtime fallback implements every public method with `RUNTIME_UNAVAILABLE`.

- [ ] **Step 5: Run repository regression tests**

Run: `node --test tests/repositories/local-treatment-plan-repository.test.js tests/repositories/local-treatment-reminder-repository.test.js tests/repositories/local-health-event-repository.test.js`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/repositories/local-treatment-plan-repository.js miniprogram/repositories/treatment-plan-repository.js tests/repositories/local-treatment-plan-repository.test.js
git commit -m "feat: persist treatment plans locally"
```

### Task 4: Completion Coordinator and Unified Calendar Item View

**Files:**
- Create: `miniprogram/services/treatment-plan-completion.js`
- Create: `miniprogram/domain/calendar-item-view.js`
- Create: `tests/services/treatment-plan-completion.test.js`
- Create: `tests/domain/calendar-item-view.test.js`

**Interfaces:**
- Consumes: treatment-plan, health-event, pet and reminder repositories.
- Produces: `completeTreatmentOccurrence(input, dependencies)`, `backfillTreatmentOccurrences(input, dependencies)`, `reconcileTreatmentCompletions(dependencies)`.
- Produces: `buildCalendarItems({ events, reminders, occurrences, plans, now })`, `buildPetScheduleItems(calendarItems)`.

- [ ] **Step 1: Write failing one-click completion and idempotency tests**

```js
test('writes one deterministic treatment event before completing the occurrence', async () => {
  const result = await completeTreatmentOccurrence({
    occurrenceId: OCCURRENCE_ID,
    actualDate: '2026-08-04',
    completionSource: 'today'
  }, dependencies())
  assert.equal(result.ok, true)
  assert.equal(healthCalls[0].options.eventId, eventIdForOccurrence(OCCURRENCE_ID))
  assert.equal(healthCalls[0].input.eventType, 'treatment')
  assert.equal(planCalls.completeOccurrence[0].eventId, healthCalls[0].options.eventId)
})

test('returns eventSaved when occurrence update fails and retry creates no duplicate', async () => {
  const first = await completeTreatmentOccurrence(input, dependencies({ failOccurrenceWrite: true }))
  assert.equal(first.data.eventSaved, true)
  const second = await completeTreatmentOccurrence(input, dependencies({ existingEvent: first.data.eventId }))
  assert.equal(second.ok, true)
  assert.equal(healthCreateCount, 1)
})
```

- [ ] **Step 2: Write failing historical partial-result and sanitization tests**

```js
test('backfill keeps successful rows and reports failed dates for retry', async () => {
  const result = await backfillTreatmentOccurrences({
    entries: [
      { occurrenceId: 'toc_plan_0001', actualDate: '2026-07-01' },
      { occurrenceId: 'toc_plan_0002', actualDate: '2026-07-22' }
    ]
  }, dependencies({ failIds: ['toc_plan_0002'] }))
  assert.deepEqual(result.data.completedIds, ['toc_plan_0001'])
  assert.deepEqual(result.data.failedIds, ['toc_plan_0002'])
})

test('pet schedule items contain generic type and state but no plan title', () => {
  const petItems = buildPetScheduleItems(buildCalendarItems(fixture()))
  assert.equal(petItems[0].sourceKind, 'treatment-plan')
  assert.equal(petItems[0].labelSnapshot, '治疗安排')
  assert.equal(JSON.stringify(petItems).includes('用户输入的方案名称'), false)
})
```

- [ ] **Step 3: Run and verify RED**

Run: `node --test tests/services/treatment-plan-completion.test.js tests/domain/calendar-item-view.test.js`

Expected: FAIL because coordinator and unified view are missing.

- [ ] **Step 4: Implement deterministic date-only health records**

For past dates, create the health timestamp at local noon; for today before noon, use the current minute so the event never appears in the future. Plan-generated IDs use `evt_plan_` and view models suppress the synthetic time, displaying “具体时间未记录”. Build the event with one custom item using the local plan title, but strip that title before any pet task or reply context is built.

Coordinator order is: load plan/occurrence → create or reuse deterministic health event → register pet growth → complete occurrence. Pet growth failure is non-blocking. Occurrence failure returns `eventSaved: true`; `reconcileTreatmentCompletions` finds deterministic event IDs and repairs the occurrence on the next calendar load.

- [ ] **Step 5: Implement unified read views**

Each item has:

```js
{
  itemId, sourceKind, sourceId, eventType, localDate, localTime,
  state, stateLabel, title, detailLines, actionable, sortTimestamp
}
```

Manual reminders retain their existing labels for the calendar. Treatment-plan items use plan titles only in the calendar and record views; `buildPetScheduleItems` replaces them with generic `治疗安排` and includes only type, date, time and overdue/today/future state.

- [ ] **Step 6: Run focused tests**

Run: `node --test tests/services/treatment-plan-completion.test.js tests/domain/calendar-item-view.test.js tests/domain/health-event.test.js tests/domain/pet-companion.test.js`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add miniprogram/services/treatment-plan-completion.js miniprogram/domain/calendar-item-view.js tests/services/treatment-plan-completion.test.js tests/domain/calendar-item-view.test.js
git commit -m "feat: complete treatment plan occurrences safely"
```

### Task 5: Treatment Templates, Speech Bubble Component, and Four-Step Editor

**Files:**
- Create: `miniprogram/data/treatment-plan-templates.js`
- Create: `miniprogram/components/pet-speech-bubble/pet-speech-bubble.js`
- Create: `miniprogram/components/pet-speech-bubble/pet-speech-bubble.json`
- Create: `miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxml`
- Create: `miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxss`
- Create: `miniprogram/pages/treatment-plan-editor/treatment-plan-editor.js`
- Create: `miniprogram/pages/treatment-plan-editor/treatment-plan-editor.json`
- Create: `miniprogram/pages/treatment-plan-editor/treatment-plan-editor.wxml`
- Create: `miniprogram/pages/treatment-plan-editor/treatment-plan-editor.wxss`
- Modify: `miniprogram/app.json`
- Modify: `scripts/verify-miniprogram.js`
- Create: `tests/data/treatment-plan-templates.test.js`
- Create: `tests/components/pet-speech-bubble.test.js`
- Create: `tests/pages/treatment-plan-editor-page.test.js`
- Modify: `tests/static/project-structure.test.js`

**Interfaces:**
- Consumes: Tasks 1–3 repository and preview interfaces.
- Produces: `TREATMENT_TYPE_OPTIONS`, `templatesForTreatmentType(type)`, `safeExplanationForStep(step)`.
- Produces: `createTreatmentPlanEditorController(options)`, `createTreatmentPlanEditorPageDefinition(options)`, `createInitialPlanDraft(query)`.
- Bubble properties: `text`, `visible`, `side`, `reducedMotion`, `closable`, and event `bind:dismiss`.

- [ ] **Step 1: Write failing template safety tests**

```js
test('templates cover six types and never claim to recommend treatment', () => {
  assert.deepEqual(TREATMENT_TYPE_OPTIONS.map(item => item.id), [
    'chemotherapy', 'radiotherapy', 'targeted', 'endocrine', 'immunotherapy', 'other'
  ])
  const serialized = JSON.stringify({ TREATMENT_TYPE_OPTIONS, templates: TREATMENT_TYPE_OPTIONS.flatMap(item => templatesForTreatmentType(item.id)) })
  for (const forbidden of ['推荐方案', '适合你', '疗效更好', '必须坚持']) assert.equal(serialized.includes(forbidden), false)
  assert.match(SAFETY_COPY, /医院已经确定的方案/)
})
```

- [ ] **Step 2: Write failing bubble and editor controller tests**

```js
test('editor advances one decision per step and does not write before preview confirmation', async () => {
  const controller = createTreatmentPlanEditorController({ repository })
  const preview = await controller.preview({
    treatmentType: 'chemotherapy',
    planStateAtCreation: 'in-progress',
    startDate: '2026-06-01',
    scheduleRule: { kind: 'interval', everyDays: 21 },
    scheduleEnd: { kind: 'count', count: 6 }
  })
  assert.equal(preview.ok, true)
  assert.equal(createPlanCalls, 0)
  await controller.save(preview.data.input)
  assert.equal(createPlanCalls, 1)
})

test('speech bubble has a mouth pointer, dismiss event and reduced-motion class', () => {
  assert.match(wxml, /bindtap="onDismiss"/)
  assert.match(wxml, /pet-speech-bubble__pointer/)
  assert.match(wxss, /pet-speech-bubble--reduced/)
})
```

- [ ] **Step 3: Run and verify RED**

Run: `node --test tests/data/treatment-plan-templates.test.js tests/components/pet-speech-bubble.test.js tests/pages/treatment-plan-editor-page.test.js tests/static/project-structure.test.js`

Expected: FAIL because templates, component, page and route are missing.

- [ ] **Step 4: Implement the four-step editor**

Render exactly:

1. treatment type + `not-started|in-progress|completed`;
2. type-compatible template or custom rule;
3. start date + count/end date + optional local title;
4. total/first/last summary and paged date preview.

For in-progress/completed plans, ask “截至今天已完成几次” and route to history review after save. Each step offers “请小舟解释这一页”; pass only the static explanation string to `pet-speech-bubble`. Do not pass the draft object to the component.

- [ ] **Step 5: Register and verify the page**

Add `pages/treatment-plan-editor/treatment-plan-editor` to `app.json` and `EXPECTED_PAGES`. Add `pet-speech-bubble` to `EXPECTED_COMPONENTS`. Update static page/component counts by membership rather than fragile numeric totals.

- [ ] **Step 6: Run page and structure tests**

Run: `node --test tests/data/treatment-plan-templates.test.js tests/components/pet-speech-bubble.test.js tests/pages/treatment-plan-editor-page.test.js tests/static/project-structure.test.js tests/static/components.test.js`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add miniprogram/data/treatment-plan-templates.js miniprogram/components/pet-speech-bubble miniprogram/pages/treatment-plan-editor miniprogram/app.json scripts/verify-miniprogram.js tests/data tests/components/pet-speech-bubble.test.js tests/pages/treatment-plan-editor-page.test.js tests/static/project-structure.test.js
git commit -m "feat: add guided treatment plan editor"
```

### Task 6: Stage Subtype Entry and Parallel Plan Management

**Files:**
- Modify: `miniprogram/pages/stage-detail/stage-detail.js`
- Modify: `miniprogram/pages/stage-detail/stage-detail.wxml`
- Modify: `miniprogram/pages/stage-detail/stage-detail.wxss`
- Modify: `miniprogram/pages/stage-detail/stage-detail.json`
- Create: `miniprogram/pages/treatment-plan-list/treatment-plan-list.js`
- Create: `miniprogram/pages/treatment-plan-list/treatment-plan-list.json`
- Create: `miniprogram/pages/treatment-plan-list/treatment-plan-list.wxml`
- Create: `miniprogram/pages/treatment-plan-list/treatment-plan-list.wxss`
- Modify: `miniprogram/app.json`
- Modify: `scripts/verify-miniprogram.js`
- Create: `tests/pages/stage-detail-page.test.js`
- Create: `tests/pages/treatment-plan-list-page.test.js`
- Modify: `tests/static/project-structure.test.js`

**Interfaces:**
- Consumes: plan repository and editor route from Task 5.
- Produces routes `PLAN_EDITOR_ROUTE` and `PLAN_LIST_ROUTE`.
- Produces: `createTreatmentPlanListController(options)`, `createTreatmentPlanListPageDefinition(options)`, `presentPlanCard(plan, occurrences, today)`.

- [ ] **Step 1: Write failing stage-entry tests**

```js
test('radio-chemo stage offers multi-type plan setup without blocking stage content', async () => {
  const page = pageFor(createStageDetailPageDefinition({ listPlans }))
  await page.loadStage('radio-chemo-adjuvant')
  assert.equal(page.data.showTreatmentPlanEntry, true)
  page.onOpenTreatmentTypeSheet()
  assert.equal(page.data.treatmentTypeSheetVisible, true)
  page.onSkipTreatmentPlanSetup()
  assert.equal(page.data.viewState, 'ready')
})
```

- [ ] **Step 2: Write failing management lifecycle tests**

```js
test('lists concurrent plans and previews affected future dates before update', async () => {
  const result = await controller.load()
  assert.equal(result.data.cards.length, 2)
  assert.match(result.data.cards[0].progressLabel, /第 2 \/ 6 次/)
  const preview = await controller.previewStatusChange(PLAN_ID, 'paused')
  assert.equal(preview.data.requiresConfirmation, true)
})

test('archive keeps completed history and removes the plan only from active defaults', async () => {
  await controller.archive(PLAN_ID, REVISION)
  assert.equal((await controller.load()).data.cards.some(card => card.planId === PLAN_ID), false)
  assert.ok((await repository.listOccurrences({ planId: PLAN_ID, includeTerminal: true })).data.length)
})
```

- [ ] **Step 3: Run and verify RED**

Run: `node --test tests/pages/stage-detail-page.test.js tests/pages/treatment-plan-list-page.test.js tests/static/project-structure.test.js`

Expected: FAIL because stage integration and list page are missing.

- [ ] **Step 4: Implement stage entry and management UI**

Only `radio-chemo-adjuvant` displays the subtype card. The multi-select sheet queues selected types and opens the editor for the first; after each save it offers the next selected type. “暂时跳过” closes the sheet and preserves the current stage page.

Plan cards show type, user title, next scheduled date, completed/total progress and status. Actions are view calendar, edit future rule, pause/resume and archive. Every mutation reads the latest revision; edit mode uses Task 2’s diff and shows retained/added/cancelled counts before confirmation.

- [ ] **Step 5: Register page and run tests**

Add `pages/treatment-plan-list/treatment-plan-list` to `app.json`, verifier and static membership expectations.

Run: `node --test tests/pages/stage-detail-page.test.js tests/pages/treatment-plan-list-page.test.js tests/pages/science-article-page.test.js tests/static/project-structure.test.js`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/pages/stage-detail miniprogram/pages/treatment-plan-list miniprogram/app.json scripts/verify-miniprogram.js tests/pages/stage-detail-page.test.js tests/pages/treatment-plan-list-page.test.js tests/static/project-structure.test.js
git commit -m "feat: manage parallel treatment plans"
```

### Task 7: In-Progress Plan History Review and Backfill

**Files:**
- Create: `miniprogram/pages/treatment-plan-history/treatment-plan-history.js`
- Create: `miniprogram/pages/treatment-plan-history/treatment-plan-history.json`
- Create: `miniprogram/pages/treatment-plan-history/treatment-plan-history.wxml`
- Create: `miniprogram/pages/treatment-plan-history/treatment-plan-history.wxss`
- Modify: `miniprogram/app.json`
- Modify: `scripts/verify-miniprogram.js`
- Create: `tests/pages/treatment-plan-history-page.test.js`
- Modify: `tests/static/project-structure.test.js`

**Interfaces:**
- Consumes: `backfillTreatmentOccurrences` and repository `needs-review` instances.
- Produces: `createTreatmentPlanHistoryController(options)`, `createTreatmentPlanHistoryPageDefinition(options)`, `buildHistoryReviewRows(occurrences, selectedIds)`.

- [ ] **Step 1: Write failing history selection and exception-date tests**

```js
test('past generated dates begin uncompleted and can be bulk selected', async () => {
  const result = await controller.load(PLAN_ID, '2026-08-04')
  assert.ok(result.data.rows.every(row => row.state === 'needs-review'))
  assert.equal(result.data.selectedCount, 0)
})

test('editing one actual date changes only that review row', () => {
  const rows = updateHistoryActualDate(reviewRows, OCCURRENCE_2, '2026-07-24')
  assert.equal(rows.find(row => row.occurrenceId === OCCURRENCE_1).actualDate, '2026-07-01')
  assert.equal(rows.find(row => row.occurrenceId === OCCURRENCE_2).actualDate, '2026-07-24')
})
```

- [ ] **Step 2: Write failing partial-failure and non-celebration tests**

```js
test('submit preserves successes, selects failures for retry and emits one static summary', async () => {
  const result = await controller.submit(selectedRows)
  assert.deepEqual(result.data.failedIds, [OCCURRENCE_2])
  assert.equal(result.data.feedback.kind, 'static-summary')
  assert.equal(result.data.fireworks, false)
})
```

- [ ] **Step 3: Run and verify RED**

Run: `node --test tests/pages/treatment-plan-history-page.test.js tests/services/treatment-plan-completion.test.js tests/static/project-structure.test.js`

Expected: FAIL because the page is missing.

- [ ] **Step 4: Implement accessible batch review**

Rows show planned date, editable actual date, sequence and text state. Provide “选择全部推算日期”, individual checkboxes, and per-row “跳过/取消/保留待补记”. Before submit show the exact record count. On partial failure, remove successful rows, keep failed rows selected and show their dates. No generated past row is completed on load. For a plan created as `completed`, change operational status to `completed` only after all inferred rows have reached a terminal reviewed state; leaving any row `needs-review` keeps the plan active and visible.

- [ ] **Step 5: Register and test page**

Add `pages/treatment-plan-history/treatment-plan-history` to `app.json`, verifier and static membership expectations.

Run: `node --test tests/pages/treatment-plan-history-page.test.js tests/services/treatment-plan-completion.test.js tests/static/project-structure.test.js`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/pages/treatment-plan-history miniprogram/app.json scripts/verify-miniprogram.js tests/pages/treatment-plan-history-page.test.js tests/static/project-structure.test.js
git commit -m "feat: backfill in-progress treatment history"
```

### Task 8: Unified Calendar and Pet-Home Treatment Tasks

**Files:**
- Modify: `miniprogram/domain/treatment-calendar.js`
- Modify: `miniprogram/domain/pet-companion.js`
- Modify: `miniprogram/repositories/local-pet-repository.js`
- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.js`
- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.wxml`
- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.wxss`
- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.json`
- Modify: `miniprogram/pages/treatment-record-detail/treatment-record-detail.js`
- Modify: `sources/miniprogram/pages/companion/companion.js`
- Generate: `miniprogram/pages/companion/companion.js`
- Modify: `tests/domain/treatment-calendar.test.js`
- Modify: `tests/domain/pet-companion.test.js`
- Modify: `tests/repositories/local-pet-repository.test.js`
- Modify: `tests/pages/treatment-calendar-page.test.js`
- Modify: `tests/pages/treatment-record-detail-page.test.js`
- Modify: `tests/pages/companion-page.test.js`
- Modify: `tests/static/companion-build.test.js`

**Interfaces:**
- Consumes: unified calendar items and completion coordinator.
- Extends pet task input to `{ taskId, sourceKind, sourceId, eventType, scheduledAt, localDate, localTime, status, labelSnapshot }` while normalizing existing reminders for backward compatibility.
- Produces occurrence route handling and one-click completion action.

- [ ] **Step 1: Write failing aggregation and duplicate-suppression tests**

```js
test('calendar merges events, manual reminders and plan occurrences once', async () => {
  const result = await controller.load('2026-08-10')
  assert.deepEqual(result.data.dayItems.map(item => item.sourceKind), [
    'health-event', 'manual-reminder', 'treatment-plan'
  ])
  assert.equal(new Set(result.data.dayItems.map(item => item.itemId)).size, result.data.dayItems.length)
})
```

- [ ] **Step 2: Write failing completion and pet-task routing tests**

```js
test('confirming a treatment-plan item completes it and requests one feedback', async () => {
  await page.onConfirmOccurrence({ currentTarget: { dataset: { occurrenceId: OCCURRENCE_ID } } })
  assert.equal(completionCalls.length, 1)
  assert.equal(page.data.petFollow.occurrenceId, OCCURRENCE_ID)
})

test('plan-generated record detail does not expose the internal noon timestamp', () => {
  const display = presentEvent({ ...storedTreatmentEvent, eventId: 'evt_plan_0123456789abcdef0123456789abcdef' })
  assert.equal(display.dateTimeLabel, '2026-08-04 · 具体时间未记录')
})

test('pet home routes plan tasks to calendar and strips the plan title', async () => {
  const result = await createPetHomeController(dependencies).load()
  const task = result.data.tasks.find(item => item.sourceKind === 'treatment-plan')
  assert.equal(task.title, '治疗安排')
  page.onRecordTask({ currentTarget: { dataset: { taskId: task.taskId } } })
  assert.match(routes[0], /treatment-calendar\?occurrenceId=/)
})
```

- [ ] **Step 3: Run and verify RED**

Run: `node --test tests/domain/treatment-calendar.test.js tests/domain/pet-companion.test.js tests/repositories/local-pet-repository.test.js tests/pages/treatment-calendar-page.test.js tests/pages/treatment-record-detail-page.test.js tests/pages/companion-page.test.js`

Expected: FAIL because plan items are not yet loaded or routed.

- [ ] **Step 4: Implement the unified calendar load and action states**

Load events, manual reminders, plans and occurrences behind one page load token. If treatment-plan repository read fails, keep existing events/reminders visible and show a non-empty controlled warning. Calendar day markers aggregate types from unified items. Plan cards expose “确认已完成”“调整日期”“今天未进行”; the last opens `reschedule|skipped|cancelled` choices without judgmental copy.

Run reconciliation before displaying completion state. `evt_plan_` events display date plus “具体时间未记录”, never the internal compatibility timestamp. Update `treatment-record-detail.presentEvent` with the same deterministic-prefix rule so opening the record cannot reveal the synthetic noon value.

- [ ] **Step 5: Extend pet task IDs without breaking stored history**

Normalize legacy reminders to `taskId = reminderId`, `sourceKind = 'manual-reminder'`. Allow `local-pet-repository` snooze entries to validate either `rmd_...` or `toc_...` IDs while keeping the stored field name `reminderId` for schema compatibility. Update companion datasets from `reminderId` to `taskId`; route manual reminders to the record form and plan occurrences back to the calendar.

- [ ] **Step 6: Rebuild the generated companion runtime**

Run: `npm run build:companion`

Expected: `miniprogram/pages/companion/companion.js` changes and `tests/static/companion-build.test.js` confirms it exactly matches minified source.

- [ ] **Step 7: Run focused integration tests**

Run: `node --test tests/domain/treatment-calendar.test.js tests/domain/pet-companion.test.js tests/repositories/local-pet-repository.test.js tests/pages/treatment-calendar-page.test.js tests/pages/treatment-record-detail-page.test.js tests/pages/companion-page.test.js tests/static/companion-build.test.js`

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add miniprogram/domain/treatment-calendar.js miniprogram/domain/pet-companion.js miniprogram/repositories/local-pet-repository.js miniprogram/pages/treatment-calendar miniprogram/pages/treatment-record-detail/treatment-record-detail.js sources/miniprogram/pages/companion/companion.js miniprogram/pages/companion/companion.js tests/domain/treatment-calendar.test.js tests/domain/pet-companion.test.js tests/repositories/local-pet-repository.test.js tests/pages/treatment-calendar-page.test.js tests/pages/treatment-record-detail-page.test.js tests/pages/companion-page.test.js tests/static/companion-build.test.js
git commit -m "feat: merge treatment plans into calendar tasks"
```

### Task 9: Mouth-Anchored Replies and Distinct Celebration Animation

**Files:**
- Modify: `miniprogram/components/pet-avatar/pet-avatar.js`
- Modify: `miniprogram/components/pet-avatar/pet-avatar.wxml`
- Modify: `miniprogram/components/pet-avatar/pet-avatar.wxss`
- Modify: `miniprogram/pages/companion/companion.json`
- Modify: `miniprogram/pages/companion/companion.wxml`
- Modify: `miniprogram/pages/companion/companion.wxss`
- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.wxml`
- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.wxss`
- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.js`
- Modify: `tests/components/pet-speech-bubble.test.js`
- Modify: `tests/pages/companion-page.test.js`
- Modify: `tests/pages/treatment-calendar-page.test.js`
- Modify: `tests/static/components.test.js`
- Modify: `tests/static/safety-boundaries.test.js`

**Interfaces:**
- Adds pet motions `treatment-celebrate` and `treatment-milestone` with existing `motionRun` restart semantics and `motionend` completion.
- Calendar consumes `selectTreatmentCelebration` result and stores its key only after feedback is rendered.

- [ ] **Step 1: Write failing bubble-placement and old-box removal tests**

```js
test('companion reply uses one mouth-anchored bubble and removes the old lower reply panel', () => {
  assert.match(companionWxml, /<pet-speech-bubble/)
  assert.doesNotMatch(companionWxml, /class="companion__reply"/)
  assert.match(companionWxss, /companion__speech-anchor/)
})

test('extra-large text constrains and scrolls bubble content', () => {
  assert.match(bubbleWxml, /scroll-y="\{\{true\}\}"/)
  assert.match(bubbleWxss, /max-height:/)
})
```

- [ ] **Step 2: Write failing animation amplitude, layer, idempotency and reduced-motion tests**

```js
test('celebration motion has visible amplitude and a static reduced-motion substitute', () => {
  assert.match(avatarWxss, /translateY\(-2[0-8]rpx\)/)
  assert.match(avatarWxss, /scale\(1\.0[6-8]\)/)
  assert.match(avatarWxss, /rotate\([68]deg\)/)
  assert.match(calendarWxml, /calendar-page__celebration--\{\{celebration.kind\}\}/)
  assert.match(calendarWxss, /calendar-page__celebration--reduced/)
})

test('dismiss or repeated load cannot replay an acknowledged occurrence celebration', async () => {
  await page.showCelebration(feedback)
  await page.onDismissPetFollow()
  await page.loadCalendar('2026-08-04')
  assert.equal(page.data.celebration, null)
})
```

- [ ] **Step 3: Run and verify RED**

Run: `node --test tests/components/pet-speech-bubble.test.js tests/pages/companion-page.test.js tests/pages/treatment-calendar-page.test.js tests/static/components.test.js tests/static/safety-boundaries.test.js`

Expected: FAIL because replies still render below the pet and celebration motions do not exist.

- [ ] **Step 4: Move replies into the pet scenes**

Register `pet-speech-bubble` in companion and calendar JSON. Position the anchor at the pet mouth and flip it on narrow layouts. Keep one visible reply, close on bubble close or scene blank tap, and allow internal scroll only when text exceeds the maximum height. The bubble bounces once; reduced motion only fades in.

- [ ] **Step 5: Implement obvious but bounded pet and background motion**

`treatment-celebrate` performs one `20–28rpx` jump, `1.06–1.08` scale and `6–8deg` sway with arm, scarf and leaf expansion. `treatment-milestone` performs two unequal jumps plus turn/wave in `2–2.5s`. Render fireworks/star/petal elements behind the pet and bubble with `pointer-events: none`; destroy the layer on animation end and return the avatar to `breathe`.

No animation uses an interval or background JavaScript timer. Reduced motion renders a non-animated warm radial layer and smile.

- [ ] **Step 6: Run animation and safety tests**

Run: `node --test tests/components/pet-speech-bubble.test.js tests/pages/companion-page.test.js tests/pages/treatment-calendar-page.test.js tests/static/components.test.js tests/static/safety-boundaries.test.js`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add miniprogram/components/pet-avatar miniprogram/pages/companion miniprogram/pages/treatment-calendar tests/components/pet-speech-bubble.test.js tests/pages/companion-page.test.js tests/pages/treatment-calendar-page.test.js tests/static/components.test.js tests/static/safety-boundaries.test.js
git commit -m "feat: celebrate treatment records with xiaozhou"
```

### Task 10: Full Local Clear, Privacy, Release Metadata, and Verification

**Files:**
- Modify: `miniprogram/repositories/local-journey-repository.js`
- Modify: `miniprogram/services/local-data-clear.js`
- Modify: `miniprogram/pages/privacy/privacy.wxml`
- Modify: `miniprogram/pages/profile/profile.js`
- Modify: `tests/repositories/local-journey-repository.test.js`
- Modify: `tests/services/local-data-clear.test.js`
- Modify: `tests/pages/privacy-page.test.js`
- Modify: `tests/pages/profile-page.test.js`
- Modify: `tests/static/global-font-size-page-coverage.test.js`
- Modify: `scripts/verify-miniprogram.js`
- Create: `docs/release/screenshots-1.2.0/README.md`
- Create during visual verification: `docs/release/screenshots-1.2.0/01-treatment-type-sheet.png`
- Create during visual verification: `docs/release/screenshots-1.2.0/02-chemotherapy-plan-preview.png`
- Create during visual verification: `docs/release/screenshots-1.2.0/03-history-backfill.png`
- Create during visual verification: `docs/release/screenshots-1.2.0/04-parallel-plan-calendar.png`
- Create during visual verification: `docs/release/screenshots-1.2.0/05-completion-celebration.png`
- Create during visual verification: `docs/release/screenshots-1.2.0/06-reduced-motion.png`
- Create during visual verification: `docs/release/screenshots-1.2.0/07-extra-large-text.png`
- Create during visual verification: `docs/release/screenshots-1.2.0/08-privacy-and-clear.png`
- Modify: `docs/release/wechat-backend-filing-copy.md`

**Interfaces:**
- Adds all three treatment-plan keys to the existing all-local clear contract.
- Sets development fallback version to `1.2.0`.

- [ ] **Step 1: Write failing clear, privacy and version tests**

```js
test('all-local clear removes and verifies treatment plans, occurrences and celebrations', async () => {
  const values = readyLocalValues()
  const result = await repository(values).clearLocalDemoData()
  assert.equal(result.ok, true)
  for (const key of ['canoe:v1:treatment-plans', 'canoe:v1:treatment-occurrences', 'canoe:v1:treatment-celebrations']) {
    assert.equal(values.has(key), false)
  }
})

test('privacy names local treatment plans and denies medical recommendation', () => {
  assert.match(privacySource, /治疗方案和周期日历/)
  assert.match(privacySource, /只用于录入医院已经确定的安排/)
  assert.match(privacySource, /不推荐治疗类型、周期、药物或剂量/)
})

test('profile uses 1.2.0 as the development fallback', () => {
  assert.equal(resolveVersion({ getAccountInfoSync: () => ({ miniProgram: { version: '', envVersion: 'develop' } }) }), '1.2.0 开发版')
})
```

- [ ] **Step 2: Run and verify RED**

Run: `node --test tests/repositories/local-journey-repository.test.js tests/services/local-data-clear.test.js tests/pages/privacy-page.test.js tests/pages/profile-page.test.js tests/static/global-font-size-page-coverage.test.js`

Expected: FAIL because new keys, copy, routes and version are absent.

- [ ] **Step 3: Implement clear and disclosure updates**

Add `treatmentPlans`, `treatmentOccurrences`, and `treatmentCelebrations` to `STORAGE_KEYS` so the existing remove-then-readback loop verifies them. Extend confirmation copy to name treatment plans and completion feedback state. Privacy copy must say data is local, templates are not recommendations, historical dates require user confirmation, and pet replies do not receive medical details. Add `treatment-plan-editor`, `treatment-plan-list`, and `treatment-plan-history` to the global font-size coverage test so each page uses `withFontSizePreference` and the shared `fontSizeClass` root binding.

- [ ] **Step 4: Run all automated checks**

Run: `npm run build:companion && npm test`

Expected: all tests PASS.

Run: `npm run verify`

Expected: `PASS`, AppID `wxb5e471c1eba2d869`, every page/component present, main package below `1.8 MiB`, total package below verifier limit.

- [ ] **Step 5: Compile in WeChat Developer Tools and inspect simulator variants**

Open the feature worktree project with AppID `wxb5e471c1eba2d869`, compile, and verify console has no errors. Check standard, large, extra-large text and a narrow iPhone simulator for:

- subtype sheet and four editor steps;
- 21-day chemotherapy and weekday radiotherapy previews;
- in-progress history review with one changed exception date;
- two parallel plans on one calendar day;
- ordinary and milestone celebration placement;
- reduced-motion static substitute.

- [ ] **Step 6: Run iOS real-device validation and capture release screenshots**

Create a new iOS real-device preview from the exact feature worktree commit. Verify one-click completion, mouth bubble, 20–28rpx visible jump, background fireworks behind content, safe-area placement and no replay after reopening. Save the eight named PNGs and record device, iOS, WeChat/base-library version and PASS/FAIL in `docs/release/screenshots-1.2.0/README.md`.

- [ ] **Step 7: Update backend filing copy and run final diff review**

Document that 1.2.0 stores user-entered treatment plans locally, does not recommend treatment, and uses preset pet feedback. Run:

```bash
git diff --check
git status --short
git diff --stat
```

Expected: only treatment-plan feature, release documentation and generated companion runtime changes are present.

- [ ] **Step 8: Commit**

```bash
git add miniprogram/repositories/local-journey-repository.js miniprogram/services/local-data-clear.js miniprogram/pages/privacy/privacy.wxml miniprogram/pages/profile/profile.js scripts/verify-miniprogram.js tests/repositories/local-journey-repository.test.js tests/services/local-data-clear.test.js tests/pages/privacy-page.test.js tests/pages/profile-page.test.js tests/static/global-font-size-page-coverage.test.js docs/release/screenshots-1.2.0 docs/release/wechat-backend-filing-copy.md
git commit -m "release: prepare treatment plan calendar 1.2.0"
```

## Final Verification Gate

- [ ] Run `npm run build:companion` and confirm no new diff is produced.
- [ ] Run `npm test` and record the exact passing test count.
- [ ] Run `npm run verify` and record main/total package bytes.
- [ ] Run `git diff --check` and confirm a clean working tree.
- [ ] Review every commit against `docs/superpowers/specs/2026-08-04-treatment-plan-calendar-companion-design.md`.
- [ ] Confirm no pet context contains plan title, hospital, drug, dose, result or note.
- [ ] Confirm historical inferred dates remain uncompleted until explicit selection.
- [ ] Confirm skipped/cancelled/paused/archived plans never trigger final fireworks.
- [ ] Confirm standard, large, extra-large, narrow simulator and iOS real-device checks are documented.
