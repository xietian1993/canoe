# Sleep and Weight Wellness Records Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add local-only multi-segment sleep and daily weight records, 7/30-day trends, optional repeated phone-calendar reminders, and idempotent pet growth integration.

**Architecture:** Keep daily wellness data in a new domain and repository rather than extending `HealthEventV3`. Put the domain, repository, charts and three focused pages in a `subpackages/wellness` package; the main package retains only two record-page routes, full-clear keys and minimal date-level pet reconciliation. Derive charts from pure projection functions and pass only stable growth IDs into pet progress.

**Tech Stack:** WeChat Mini Program JavaScript/WXML/WXSS, Node `node:test`, local `wx` storage, Canvas 2D, `wx.addPhoneRepeatCalendar`, OpenSpec, existing font-size and safe-page-sharing wrappers.

## Global Constraints

- All sleep, weight, reminder and chart data remains on the current device; no cloud database, account sync or health-platform import.
- `HealthEventV3`, treatment plans, future reminders and existing 1–8 stages remain unchanged.
- Sleep supports multiple non-overlapping segments per day; cross-midnight sleep belongs to the local wake date; one segment is at most 24 hours.
- Weight has exactly one record per local date; storage is canonical kg with `1 斤 = 0.5 kg`; input supports kg and 斤.
- Missing dates remain blank and display “未记录”; they are never zero-filled or carried forward.
- Sleep charts are bars; weight charts are lines with a break across missing dates; no K-line, BMI, target range, diagnosis or quality score.
- Pet growth counts sleep at most once per wake date and weight at most once per local date; edits and retries do not add growth, and deletion does not claw rewards back.
- Pet replies, phone calendar content and logs must not receive weight values, sleep duration, bedtime or wake time.
- Repeated phone-calendar sync is explicit and user-confirmed; unsupported, denied or failed sync never blocks local recording.
- New pages must support standard, large, extra-large and narrow-screen layouts, safe page sharing and text alternatives for charts.
- Do not add a large chart dependency; use pure projections plus the native Canvas 2D API.
- All wellness implementation files except the two record-page entry buttons, full-clear inventory and pet growth reconciliation live under `miniprogram/subpackages/wellness`; the main package must retain at least 8 KiB safety headroom after verification.
- Release version is `1.4.0`.

---

### Task 1: Create the apply-ready OpenSpec change

**Files:**
- Create: `openspec/changes/add-sleep-weight-wellness-records/proposal.md`
- Create: `openspec/changes/add-sleep-weight-wellness-records/design.md`
- Create: `openspec/changes/add-sleep-weight-wellness-records/specs/wellness-records/spec.md`
- Create: `openspec/changes/add-sleep-weight-wellness-records/specs/wellness-trends/spec.md`
- Create: `openspec/changes/add-sleep-weight-wellness-records/specs/wellness-reminders/spec.md`
- Create: `openspec/changes/add-sleep-weight-wellness-records/tasks.md`

**Interfaces:**
- Consumes: confirmed design `docs/superpowers/specs/2026-08-12-sleep-weight-wellness-records-design.md`.
- Produces: apply-ready OpenSpec change `add-sleep-weight-wellness-records` whose tasks mirror Tasks 2–8 below.

- [ ] **Step 1: Scaffold the change**

Run:

```bash
openspec new change add-sleep-weight-wellness-records
openspec status --change add-sleep-weight-wellness-records
```

Expected: the change exists and OpenSpec lists proposal, design, specs and tasks as required artifacts.

- [ ] **Step 2: Write the proposal and design from the confirmed decisions**

The proposal capability list must be exactly:

```markdown
### New Capabilities
- `wellness-records`: 本机多段睡眠、每日唯一体重、kg/斤规范化与幂等成长事件。
- `wellness-trends`: 近 7 天和近 30 天的睡眠柱状图、体重折线图及文字明细。
- `wellness-reminders`: 睡眠和体重每日提醒偏好及用户确认后的手机重复日历同步。
```

The design must explicitly record the three storage keys, wake-date grouping, date-level growth IDs, missing-date semantics, Canvas fallback and phone-calendar update limitation.

- [ ] **Step 3: Write normative capability requirements**

Each spec uses `## ADDED Requirements` and includes executable scenarios. At minimum include these exact requirement headings:

```markdown
### Requirement: Multiple sleep segments use the local wake date
### Requirement: Weight is unique per local date and stored canonically in kilograms
### Requirement: Wellness writes are verified and recoverable
### Requirement: Missing trend dates remain missing
### Requirement: Charts have readable text equivalents
### Requirement: Daily reminders require explicit phone-calendar confirmation
### Requirement: Wellness values remain outside pet and calendar copy
```

- [ ] **Step 4: Write the OpenSpec task checklist**

Use one checklist section for each of Tasks 2–8 and list the failing-test step before implementation in every section.

- [ ] **Step 5: Validate and commit the apply-ready change**

Run:

```bash
openspec validate add-sleep-weight-wellness-records --strict
git diff --check
git add openspec/changes/add-sleep-weight-wellness-records
git commit -m "docs: specify sleep and weight wellness records"
```

Expected: strict validation passes and only the new OpenSpec artifacts are committed.

---

### Task 2: Implement the pure wellness record domain

**Files:**
- Create: `miniprogram/subpackages/wellness/domain/wellness-record.js`
- Test: `tests/domain/wellness-record.test.js`
- Modify: `openspec/changes/add-sleep-weight-wellness-records/tasks.md`

**Interfaces:**
- Consumes: no repository or `wx` API.
- Produces:
  - `createSleepSession(input, options) -> { ok, data | error }`
  - `normalizeWeightRecord(input, options) -> { ok, data | error }`
  - `isStoredSleepSession(value) -> boolean`
  - `isStoredWeightRecord(value) -> boolean`
  - `summarizeSleepByWakeDate(sessions) -> Array<{ localDate, totalMinutes, segments }>`
  - `sleepGrowthEventId(wakeDate) -> string`
  - `weightGrowthEventId(localDate) -> string`

- [ ] **Step 1: Write failing validation and aggregation tests**

Add tests equivalent to:

```js
test('cross-midnight sleep belongs to the local wake date and segments aggregate', () => {
  const first = createSleepSession(
    { sleepAt: new Date('2026-08-11T23:30:00').getTime(), wakeAt: new Date('2026-08-12T06:30:00').getTime() },
    { sessionId: 'slp_20260812_night0001', now: () => new Date('2026-08-12T12:00:00').getTime() }
  )
  const nap = createSleepSession(
    { sleepAt: new Date('2026-08-12T13:00:00').getTime(), wakeAt: new Date('2026-08-12T13:30:00').getTime() },
    { sessionId: 'slp_20260812_nap00001', now: () => new Date('2026-08-12T14:00:00').getTime() }
  )
  assert.equal(first.data.wakeDate, '2026-08-12')
  assert.equal(summarizeSleepByWakeDate([first.data, nap.data])[0].totalMinutes, 450)
})

test('weight normalizes 斤 to kg and keeps one stable date identity', () => {
  const result = normalizeWeightRecord(
    { localDate: '2026-08-12', measuredAt: 1786492800000, value: '120.0', unit: 'jin' },
    { recordId: 'wgt_20260812', now: () => 1786492801000, today: '2026-08-12' }
  )
  assert.equal(result.data.valueKg, 60)
  assert.equal(weightGrowthEventId('2026-08-12'), 'evt_wellness_weight_20260812')
})
```

Also assert rejection of overlapping intervals, equal/reversed times, duration over 24 hours, future wake time, invalid dates, weight outside 1–500 kg, unsafe timestamps and malformed stored objects.

- [ ] **Step 2: Run the focused tests and verify failure**

Run: `node --test tests/domain/wellness-record.test.js`

Expected: FAIL because `miniprogram/subpackages/wellness/domain/wellness-record.js` does not exist.

- [ ] **Step 3: Implement the minimal pure domain**

Use strict result objects and stable date-level growth IDs:

```js
function sleepGrowthEventId(localDate) {
  return validateLocalDate(localDate)
    ? `evt_wellness_sleep_${localDate.replaceAll('-', '')}`
    : ''
}

function weightGrowthEventId(localDate) {
  return validateLocalDate(localDate)
    ? `evt_wellness_weight_${localDate.replaceAll('-', '')}`
    : ''
}

function summarizeSleepByWakeDate(sessions) {
  const grouped = new Map()
  for (const session of sessions.filter(isStoredSleepSession)) {
    const entry = grouped.get(session.wakeDate) || { localDate: session.wakeDate, totalMinutes: 0, segments: [] }
    entry.totalMinutes += Math.round((session.wakeAt - session.sleepAt) / 60000)
    entry.segments.push({ sessionId: session.sessionId, sleepAt: session.sleepAt, wakeAt: session.wakeAt })
    grouped.set(session.wakeDate, entry)
  }
  return [...grouped.values()].sort((a, b) => a.localDate.localeCompare(b.localDate))
}
```

Use half-open intervals (`left.sleepAt < right.wakeAt && right.sleepAt < left.wakeAt`) for overlap checks. Round canonical kg to one decimal with decimal-string parsing rather than binary string concatenation.

- [ ] **Step 4: Run the focused tests**

Run: `node --test tests/domain/wellness-record.test.js`

Expected: PASS for every record-domain test.

- [ ] **Step 5: Mark the OpenSpec domain items and commit**

```bash
git add miniprogram/subpackages/wellness/domain/wellness-record.js tests/domain/wellness-record.test.js openspec/changes/add-sleep-weight-wellness-records/tasks.md
git commit -m "feat: add sleep and weight record domain"
```

---

### Task 3: Add verified local storage and full-clear integration

**Files:**
- Create: `miniprogram/subpackages/wellness/repositories/local-wellness-repository.js`
- Create: `miniprogram/subpackages/wellness/repositories/wellness-repository.js`
- Test: `tests/repositories/local-wellness-repository.test.js`
- Test: `tests/repositories/wellness-repository.test.js`
- Modify: `miniprogram/repositories/local-journey-repository.js`
- Modify: `miniprogram/services/local-data-clear.js`
- Modify: `tests/repositories/local-journey-repository.test.js`
- Modify: `tests/services/local-data-clear.test.js`
- Modify: `openspec/changes/add-sleep-weight-wellness-records/tasks.md`

**Interfaces:**
- Consumes: validators and growth adapters from Task 2; existing `createWxStorage`.
- Produces public async methods:
  - `listSleepSessions()`
  - `getSleepSession(sessionId)`
  - `createSleepSession(input, { sessionId })`
  - `updateSleepSession(sessionId, input)`
  - `deleteSleepSession(sessionId)`
  - `listWeightRecords()`
  - `getWeightRecord(localDate)`
  - `upsertWeightRecord(input)`
  - `getPreferences()`
  - `savePreferences(input)`
  - `clearLocalWellnessData()`

- [ ] **Step 1: Write failing repository tests**

Use an in-memory storage adapter and assert these exact persistence keys:

```js
const WELLNESS_STORAGE_KEYS = {
  sleepSessions: 'canoe:v1:wellness-sleep-sessions',
  weightRecords: 'canoe:v1:wellness-weight-records',
  preferences: 'canoe:v1:wellness-preferences'
}
```

Cover create/read/update/delete, stable same-date weight upsert, duplicate sleep retry with the same `sessionId`, overlap rejection, malformed-cache read failure, write/read-back failure and verified clearing. Add a clear-all test proving the journey repository removes and re-reads all three keys.

- [ ] **Step 2: Run repository tests and verify failure**

Run:

```bash
node --test tests/repositories/local-wellness-repository.test.js tests/repositories/wellness-repository.test.js tests/repositories/local-journey-repository.test.js tests/services/local-data-clear.test.js
```

Expected: FAIL because the wellness repositories and storage keys do not exist.

- [ ] **Step 3: Implement strict stores and verified writes**

Persist versioned envelopes:

```js
{ schemaVersion: 1, entries: [], updatedAt: 1786492800000 }
```

`createSleepSession` must treat an existing identical `sessionId` as idempotent success and reject the same ID with different content. `upsertWeightRecord` must reuse `wgt_<YYYYMMDD>` and preserve `createdAt`. Every write must set, re-read, validate and compare the intended identity before returning success.

- [ ] **Step 4: Add the facade and unavailable repository**

```js
const PUBLIC_METHODS = Object.freeze([
  'listSleepSessions', 'getSleepSession', 'createSleepSession', 'updateSleepSession', 'deleteSleepSession',
  'listWeightRecords', 'getWeightRecord', 'upsertWeightRecord',
  'getPreferences', 'savePreferences', 'clearLocalWellnessData'
])
```

Create the singleton through `createWxStorage(wx)` and make every unavailable method return `RUNTIME_UNAVAILABLE` without throwing.

- [ ] **Step 5: Integrate full local-data clearing**

Add the three wellness keys to `local-journey-repository`'s clear inventory and update `CLEAR_CONFIRM_CONTENT` so users are told that sleep, weight and reminder preferences are deleted. Verify absence after removal; one residual key must fail the overall clear.

- [ ] **Step 6: Run focused tests and commit**

```bash
node --test tests/repositories/local-wellness-repository.test.js tests/repositories/wellness-repository.test.js tests/repositories/local-journey-repository.test.js tests/services/local-data-clear.test.js
git add miniprogram/subpackages/wellness/repositories/local-wellness-repository.js miniprogram/subpackages/wellness/repositories/wellness-repository.js miniprogram/repositories/local-journey-repository.js miniprogram/services/local-data-clear.js tests/repositories/local-wellness-repository.test.js tests/repositories/wellness-repository.test.js tests/repositories/local-journey-repository.test.js tests/services/local-data-clear.test.js openspec/changes/add-sleep-weight-wellness-records/tasks.md
git commit -m "feat: persist local wellness records"
```

Expected: all focused repository and clear tests pass.

---

### Task 4: Add sleep and weight recording flows

**Files:**
- Create: `miniprogram/subpackages/wellness/pages/record/record.js`
- Create: `miniprogram/subpackages/wellness/pages/record/record.json`
- Create: `miniprogram/subpackages/wellness/pages/record/record.wxml`
- Create: `miniprogram/subpackages/wellness/pages/record/record.wxss`
- Test: `tests/pages/wellness-record-page.test.js`
- Modify: `miniprogram/pages/treatment-record/treatment-record.js`
- Modify: `miniprogram/pages/treatment-record/treatment-record.wxml`
- Modify: `miniprogram/pages/treatment-record/treatment-record.wxss`
- Modify: `tests/pages/treatment-record-page.test.js`
- Modify: `openspec/changes/add-sleep-weight-wellness-records/tasks.md`

**Interfaces:**
- Consumes: wellness repository from Task 3 and `petRepository.registerPetRecord(eventId)`.
- Produces:
  - `createWellnessRecordController({ wellnessRepository, petRepository, now })`
  - routes `/subpackages/wellness/pages/record/record?type=sleep` and `?type=weight`
  - `onAddSleepSegment`, `onSaveSleep`, `onSaveWeight`, `onDeleteSleepSegment`, `onOpenTrends`, `onOpenReminders`.

- [ ] **Step 1: Write failing controller and page-structure tests**

Assert:

```js
test('weight save updates the same date and registers one stable growth id', async () => {
  const registered = []
  const controller = createWellnessRecordController({
    wellnessRepository: fakeRepository,
    petRepository: { registerPetRecord: async (id) => { registered.push(id); return { ok: true, data: { added: true } } } },
    now: () => new Date('2026-08-12T09:00:00').getTime()
  })
  const result = await controller.saveWeight({ localDate: '2026-08-12', value: '120', unit: 'jin' })
  assert.equal(result.ok, true)
  assert.deepEqual(registered, ['evt_wellness_weight_20260812'])
})
```

Also test default-today values, native date/time changes, cross-midnight presentation, adding a second segment, overlap error retention, duplicate-save lock, same-date weight button copy, kg/斤 conversion copy, pet-write failure returning `growthPending: true`, load-time `petRepository.syncPetProgress([])` repair, and routing from the two new treatment-record choices.

- [ ] **Step 2: Run page tests and verify failure**

Run: `node --test tests/pages/wellness-record-page.test.js tests/pages/treatment-record-page.test.js`

Expected: FAIL because the wellness page and routes do not exist.

- [ ] **Step 3: Add the two record choices without extending `EVENT_TYPES`**

Add UI-only choices to `TYPE_OPTIONS`:

```js
{ id: 'sleep', label: '睡眠', hint: '记下入睡、起床和午睡时间', route: '/subpackages/wellness/pages/record/record?type=sleep' }
{ id: 'weight', label: '体重', hint: '记下今天测得的体重', route: '/subpackages/wellness/pages/record/record?type=weight' }
```

`onTypeSelect` must navigate immediately when `route` exists; medical types continue through the current `HealthEvent` flow unchanged.

- [ ] **Step 4: Implement the focused wellness record page**

Wrap the definition with `withFontSizePreference`. Use `<picker mode="date">` and `<picker mode="time">`; never accept free-form date/time text. Retain one generated `sessionId` in page state until save succeeds so a double tap or uncertain retry is idempotent.

The sleep form must render a list such as:

```xml
<view wx:for="{{sleepSegments}}" wx:key="sessionId" class="wellness-record__segment">
  <text>{{item.sleepLabel}}—{{item.wakeLabel}}</text>
  <button class="ui-action-button" data-session-id="{{item.sessionId}}" bindtap="onDeleteSleepSegment">删除</button>
</view>
```

The weight form must show the converted value as read-only copy and use “保存今天的体重” or “更新今天的体重” from repository state.

- [ ] **Step 5: Run page tests and commit**

```bash
node --test tests/pages/wellness-record-page.test.js tests/pages/treatment-record-page.test.js
git add miniprogram/subpackages/wellness/pages/record miniprogram/pages/treatment-record tests/pages/wellness-record-page.test.js tests/pages/treatment-record-page.test.js openspec/changes/add-sleep-weight-wellness-records/tasks.md
git commit -m "feat: add sleep and weight record forms"
```

Expected: focused page tests pass and existing medical save tests remain unchanged.

---

### Task 5: Build pure trend projections and accessible charts

**Files:**
- Create: `miniprogram/subpackages/wellness/domain/wellness-trend.js`
- Create: `miniprogram/subpackages/wellness/pages/trends/trends.js`
- Create: `miniprogram/subpackages/wellness/pages/trends/trends.json`
- Create: `miniprogram/subpackages/wellness/pages/trends/trends.wxml`
- Create: `miniprogram/subpackages/wellness/pages/trends/trends.wxss`
- Test: `tests/domain/wellness-trend.test.js`
- Test: `tests/pages/wellness-trends-page.test.js`
- Modify: `openspec/changes/add-sleep-weight-wellness-records/tasks.md`

**Interfaces:**
- Consumes: `summarizeSleepByWakeDate`, stored weight records and preferred unit.
- Produces:
  - `buildLocalDateWindow(today, dayCount) -> string[]`
  - `buildSleepTrend(sessions, dates) -> Array<{ localDate, state, totalMinutes, segments }>`
  - `buildWeightTrend(records, dates, unit) -> Array<{ localDate, state, value, label }>`
  - `buildSleepBarGeometry(series, width, height)`
  - `buildWeightLineGeometry(series, width, height)` where missing days split line segments.
  - route `/subpackages/wellness/pages/trends/trends`.

- [ ] **Step 1: Write failing trend tests**

```js
test('weight line breaks across a missing date', () => {
  const series = buildWeightTrend([
    weight('2026-08-10', 60),
    weight('2026-08-12', 61)
  ], ['2026-08-10', '2026-08-11', '2026-08-12'], 'kg')
  const geometry = buildWeightLineGeometry(series, 300, 160)
  assert.equal(series[1].state, 'missing')
  assert.equal(geometry.lineSegments.length, 0)
  assert.equal(geometry.points.length, 2)
})
```

Cover exact 7/30 local dates, month/year boundaries, no-data state, one-point weight data, all-equal values, kg/斤 labels, sleep aggregation, canvas dimensions and text rows matching chart values.

- [ ] **Step 2: Run focused trend tests and verify failure**

Run: `node --test tests/domain/wellness-trend.test.js tests/pages/wellness-trends-page.test.js`

Expected: FAIL because trend functions and page do not exist.

- [ ] **Step 3: Implement projections before Canvas drawing**

Represent missing days explicitly:

```js
{ localDate: '2026-08-11', state: 'missing', value: null, label: '未记录' }
```

Only connect adjacent recorded weight indices. Scale all-equal values with a symmetric non-medical display padding so the line remains visible; do not synthesize data points.

- [ ] **Step 4: Implement the trend page and drawing fallback**

The page loads repository data, builds both 7/30 projections, updates text detail first, then attempts Canvas 2D drawing. If node selection or drawing throws, set `chartNotice` to “图形暂时没有显示，下面的记录明细仍可查看。” and keep the full date/value list visible.

Use tabs implemented as accessible buttons and draw sleep bars and weight line in separate canvases. Do not use a timer for animation.

- [ ] **Step 5: Run tests and commit**

```bash
node --test tests/domain/wellness-trend.test.js tests/pages/wellness-trends-page.test.js
git add miniprogram/subpackages/wellness/domain/wellness-trend.js miniprogram/subpackages/wellness/pages/trends tests/domain/wellness-trend.test.js tests/pages/wellness-trends-page.test.js openspec/changes/add-sleep-weight-wellness-records/tasks.md
git commit -m "feat: add wellness trend charts"
```

---

### Task 6: Add daily reminder preferences and repeated phone-calendar sync

**Files:**
- Create: `miniprogram/subpackages/wellness/services/wellness-phone-calendar.js`
- Create: `miniprogram/subpackages/wellness/pages/reminders/reminders.js`
- Create: `miniprogram/subpackages/wellness/pages/reminders/reminders.json`
- Create: `miniprogram/subpackages/wellness/pages/reminders/reminders.wxml`
- Create: `miniprogram/subpackages/wellness/pages/reminders/reminders.wxss`
- Test: `tests/services/wellness-phone-calendar.test.js`
- Test: `tests/pages/wellness-reminders-page.test.js`
- Modify: `openspec/changes/add-sleep-weight-wellness-records/tasks.md`

**Interfaces:**
- Consumes: `wellnessRepository.getPreferences/savePreferences`, injected `wxApi` and `now`.
- Produces:
  - `buildRepeatCalendarPayload(kind, time, now) -> { title, startTime, description, alarm, alarmOffset, repeatInterval } | null`
  - `reminderFingerprint(kind, time) -> string`
  - `addDailyWellnessReminder(kind, time, { wxApi, now }) -> Promise<Result>`
  - route `/subpackages/wellness/pages/reminders/reminders`.

- [ ] **Step 1: Write failing phone-calendar service tests**

Assert exact privacy-safe payloads:

```js
assert.deepEqual(buildRepeatCalendarPayload('weight', '09:00', now), {
  title: '轻舟陪伴 · 记录体重',
  startTime: expectedStartSeconds,
  description: '如果今天测了体重，可以顺手记下来。',
  alarm: true,
  alarmOffset: 0,
  repeatInterval: 'day'
})
```

Cover sleep copy, next-occurrence calculation, invalid time, unsupported API, permission denial, native failure and synchronous throw. Assert payloads never contain values, durations or record notes.

- [ ] **Step 2: Write failing reminder-page tests**

Cover independent toggles/times, saving local preference without native calls, explicit modal confirmation, successful fingerprint persistence, denied/unsupported/failed retry state, no silent duplicate when fingerprint is unchanged, and `unknown` state plus deletion guidance when time changes after an added fingerprint.

- [ ] **Step 3: Run focused tests and verify failure**

Run: `node --test tests/services/wellness-phone-calendar.test.js tests/pages/wellness-reminders-page.test.js`

Expected: FAIL because service and page do not exist.

- [ ] **Step 4: Implement the service using `wx.addPhoneRepeatCalendar`**

Return one of `added`, `denied`, `unsupported` or `failed` inside an `ok: true` device result, matching the existing treatment-calendar convention. Never fall back to hundreds of `wx.addPhoneCalendar` calls.

- [ ] **Step 5: Implement reminder settings and confirmation copy**

Use native time pickers. Save local settings first. Only call the native service after a modal whose content names the reminder and time. If an existing added fingerprint changes, show: “请先在手机系统日历删除旧提醒，再重新添加新的时间。” and do not invoke the native API until the user confirms they have handled the old entry.

- [ ] **Step 6: Run tests and commit**

```bash
node --test tests/services/wellness-phone-calendar.test.js tests/pages/wellness-reminders-page.test.js
git add miniprogram/subpackages/wellness/services/wellness-phone-calendar.js miniprogram/subpackages/wellness/pages/reminders tests/services/wellness-phone-calendar.test.js tests/pages/wellness-reminders-page.test.js openspec/changes/add-sleep-weight-wellness-records/tasks.md
git commit -m "feat: add wellness calendar reminders"
```

---

### Task 7: Reconcile date-level wellness growth in the pet home

**Files:**
- Modify: `miniprogram/repositories/local-pet-repository.js`
- Modify: `tests/repositories/local-pet-repository.test.js`
- Modify: `openspec/changes/add-sleep-weight-wellness-records/tasks.md`

**Interfaces:**
- Consumes: the two versioned wellness record envelopes through the pet repository's existing injected storage adapter, plus existing `petRepository.syncPetProgress(healthEvents)` calls.
- Produces: pet synchronization that appends stable `evt_wellness_*` date IDs internally without exposing wellness values to the companion controller or reply context.

- [ ] **Step 1: Write failing pet repository and controller tests**

```js
test('stored wellness dates are accepted once and deletion does not reduce progress', async () => {
  storage.set('canoe:v1:wellness-sleep-sessions', {
    schemaVersion: 1,
    entries: [{ schemaVersion: 1, sessionId: 'slp_20260812_night0001', sleepAt: 1, wakeAt: 2, wakeDate: '2026-08-12', createdAt: 2, updatedAt: 2 }],
    updatedAt: 2
  })
  assert.equal((await repo.syncPetProgress([])).data.addedCount, 1)
  assert.equal((await repo.syncPetProgress([])).data.addedCount, 0)
  storage.remove('canoe:v1:wellness-sleep-sessions')
  assert.equal((await repo.syncPetProgress([])).data.recordCount, 1)
})
```

Add equivalent weight and same-date multi-segment tests. Assert malformed wellness envelopes return a controlled sync failure without deleting existing pet progress, and assert the progress store contains only stable IDs—never `valueKg`, `sleepAt`, `wakeAt`, duration or record notes.

- [ ] **Step 2: Run focused tests and verify failure**

Run: `node --test tests/repositories/local-pet-repository.test.js`

Expected: FAIL because pet synchronization does not inspect the wellness storage envelopes.

- [ ] **Step 3: Add a private privacy-minimizing wellness date reader**

Read only the two record keys and immediately project them to IDs:

```js
const WELLNESS_RECORD_KEYS = Object.freeze({
  sleep: 'canoe:v1:wellness-sleep-sessions',
  weight: 'canoe:v1:wellness-weight-records'
})

function wellnessGrowthIds(storage) {
  const specs = [
    { key: WELLNESS_RECORD_KEYS.sleep, field: 'wakeDate', prefix: 'evt_wellness_sleep_' },
    { key: WELLNESS_RECORD_KEYS.weight, field: 'localDate', prefix: 'evt_wellness_weight_' }
  ]
  const ids = []
  for (const spec of specs) {
    const stored = storage.get(spec.key)
    if (stored === undefined || stored === null || stored === '') continue
    if (!isPlainObject(stored) || stored.schemaVersion !== 1 || !Array.isArray(stored.entries)) {
      throw new Error('Malformed wellness growth store')
    }
    for (const entry of stored.entries) {
      const localDate = entry && entry[spec.field]
      if (typeof localDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(localDate)) {
        throw new Error('Malformed wellness growth date')
      }
      ids.push(`${spec.prefix}${localDate.replaceAll('-', '')}`)
    }
  }
  return [...new Set(ids)]
}
```

Do not add sleep/weight to `HealthEvent.EVENT_TYPES`, medical forms or treatment calendars. Do not retain full wellness entries after ID projection.

- [ ] **Step 4: Append IDs inside the existing sync operation**

Keep the public `syncPetProgress(healthEvents)` signature unchanged. After filtering medical event IDs, append `wellnessGrowthIds(storage)`, de-duplicate, and use the existing monotonic write. Therefore the existing companion load automatically repairs growth without importing a subpackage module or changing reply selection.

- [ ] **Step 5: Run tests and commit**

```bash
node --test tests/repositories/local-pet-repository.test.js tests/pages/companion-page.test.js
git add miniprogram/repositories/local-pet-repository.js tests/repositories/local-pet-repository.test.js openspec/changes/add-sleep-weight-wellness-records/tasks.md
git commit -m "feat: include wellness records in pet growth"
```

---

### Task 8: Register pages, update release metadata and verify delivery

**Files:**
- Modify: `miniprogram/app.json`
- Create: `sources/miniprogram/pages/treatment-record/treatment-record.js`
- Create: `scripts/build-treatment-record-page.js`
- Create: `tests/static/treatment-record-build.test.js`
- Modify: `miniprogram/pages/treatment-record/treatment-record.js`
- Modify: `package.json`
- Modify: `scripts/verify-miniprogram.js`
- Modify: `tests/static/project-structure.test.js`
- Modify: `tests/static/journey-pages.test.js`
- Modify: `tests/static/safety-boundaries.test.js`
- Modify: `tests/static/global-font-size-page-coverage.test.js`
- Modify: `tests/static/button-alignment.test.js`
- Modify: `miniprogram/pages/profile/profile.js`
- Modify: `tests/pages/profile-page.test.js`
- Modify: `docs/testing/quick-release-checklist.md`
- Modify: `openspec/changes/add-sleep-weight-wellness-records/tasks.md`

**Interfaces:**
- Consumes: all pages and repositories from Tasks 2–7.
- Produces: registered, share-safe, font-size-aware release `1.4.0` that satisfies package and deterministic build checks.

- [ ] **Step 1: Write failing static coverage tests**

Require one subpackage registration with exact order:

```js
{
  root: 'subpackages/wellness',
  pages: ['pages/record/record', 'pages/trends/trends', 'pages/reminders/reminders']
}
```

Add the subpackage pages to release inventory, safe-sharing, global-font-size and action-button scans. Tests must reject a page that omits `withFontSizePreference` or a normal action button that omits `ui-action-button`. Add a deterministic treatment-record build test using the exact locked Terser version and assert a second build is byte-identical.

- [ ] **Step 2: Run static tests and verify failure**

Run:

```bash
node --test tests/static/project-structure.test.js tests/static/journey-pages.test.js tests/static/safety-boundaries.test.js tests/static/global-font-size-page-coverage.test.js tests/static/button-alignment.test.js tests/static/treatment-record-build.test.js tests/pages/profile-page.test.js
```

Expected: FAIL because subpackage inventories, deterministic record build and the displayed version do not include the wellness release.

- [ ] **Step 3: Add a deterministic treatment-record build to reclaim main-package space**

Move the readable treatment-record controller source to `sources/miniprogram/pages/treatment-record/treatment-record.js`. Implement `scripts/build-treatment-record-page.js` with the same locked Terser options as companion and journey, generate the runtime file, and add `"build:record": "node scripts/build-treatment-record-page.js"` to `package.json`. The generator must be deterministic and must not read or write `project.config.json`.

Use this generator structure:

```js
const fs = require('node:fs')
const path = require('node:path')
const { minify } = require('terser')
const ROOT = path.resolve(__dirname, '..')
const SOURCE_PATH = path.join(ROOT, 'sources/miniprogram/pages/treatment-record/treatment-record.js')
const RUNTIME_PATH = path.join(ROOT, 'miniprogram/pages/treatment-record/treatment-record.js')
const TERSER_OPTIONS = Object.freeze({ compress: true, mangle: true })

async function buildTreatmentRecordPage(options = {}) {
  const result = await minify(fs.readFileSync(SOURCE_PATH, 'utf8'), TERSER_OPTIONS)
  if (!result || !result.code) throw new Error('Terser did not produce the treatment record runtime')
  if (options.write !== false) fs.writeFileSync(RUNTIME_PATH, result.code)
  return result.code
}
```

- [ ] **Step 4: Register the subpackage and update version copy**

Add the `subpackages/wellness` entry to `miniprogram/app.json` and every expected subpackage-page inventory in `scripts/verify-miniprogram.js`. Change `RELEASE_VERSION` and all `resolveVersion` fallbacks in `profile.js` from `1.3.0` to `1.4.0`; update the profile tests accordingly.

Set a main-package safety guard in the verifier:

```js
const MIN_MAIN_PACKAGE_HEADROOM_BYTES = 8 * 1024
const MAX_MAIN_PACKAGE_BYTES = MAX_SINGLE_PACKAGE_BYTES - MIN_MAIN_PACKAGE_HEADROOM_BYTES
```

Use `MAX_MAIN_PACKAGE_BYTES` only for the main package and retain the existing 1.8 MiB limit for each subpackage.

- [ ] **Step 5: Run focused and full verification**

```bash
npm run build:sharing
npm run build:companion
npm run build:journey
npm run build:record
node --test tests/domain/wellness-record.test.js tests/domain/wellness-trend.test.js tests/repositories/local-wellness-repository.test.js tests/repositories/wellness-repository.test.js tests/pages/wellness-record-page.test.js tests/pages/wellness-trends-page.test.js tests/pages/wellness-reminders-page.test.js tests/services/wellness-phone-calendar.test.js tests/repositories/local-pet-repository.test.js tests/pages/companion-page.test.js
npm test
openspec validate add-sleep-weight-wellness-records --strict
npm run verify
git diff --check
```

Expected: every command exits 0; generated source checks are deterministic; the main package is at most `MAX_SINGLE_PACKAGE_BYTES - 8192`; the wellness subpackage is below 1.8 MiB.

- [ ] **Step 6: Compile with WeChat Developer Tools**

Use the installed Developer Tools CLI against the worktree project. Expected: compile succeeds with no page-registration, WXML, Canvas or base-library API error. In the simulator verify new record routing, today defaults, 7/30 tabs, missing dates, kg/斤 conversion and denied calendar permission.

- [ ] **Step 7: Perform iOS device verification**

Verify on iOS:

1. native date/time pickers return values;
2. cross-midnight sleep is grouped under wake date;
3. a second sleep segment aggregates without overlap;
4. same-day weight updates instead of duplicating;
5. charts and text details agree at standard/large/extra-large font sizes;
6. repeated calendar confirmation adds a privacy-safe item or reports denied/unsupported without losing local data;
7. pet growth increments once per category/date and does not reveal values.

- [ ] **Step 8: Update checklist, mark OpenSpec tasks and commit**

```bash
git add miniprogram/app.json sources/miniprogram/pages/treatment-record/treatment-record.js scripts/build-treatment-record-page.js miniprogram/pages/treatment-record/treatment-record.js package.json scripts/verify-miniprogram.js tests/static miniprogram/pages/profile/profile.js tests/pages/profile-page.test.js docs/testing/quick-release-checklist.md openspec/changes/add-sleep-weight-wellness-records/tasks.md
git commit -m "chore: prepare wellness records release 1.4.0"
```

- [ ] **Step 9: Request independent review and apply the finishing workflow**

Review the complete change against the confirmed design and OpenSpec. Fix every critical or important finding through a failing regression test. Re-run Step 5, then use `superpowers:finishing-a-development-branch` so the user explicitly chooses merge, PR or branch retention; do not merge or upload automatically.
