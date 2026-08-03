# Treatment Record Calendar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a local-only, cloud-ready treatment record calendar where users can create, review, edit, and soft-delete medication, examination, treatment, surgery, and emotion events by date and time.

**Architecture:** Introduce a versioned health-event domain and a dedicated local repository whose business documents already match the future cloud shape. Keep device-only sync metadata separate, migrate legacy journey records idempotently, and render the feature through a month-first calendar, a category-first record form, and a detail page.

**Tech Stack:** Native WeChat Mini Program JavaScript/WXML/WXSS, synchronous `wx` storage behind repositories, Node.js 18+ built-in `node:test`, existing safe-area and state-panel components.

## Global Constraints

- Keep the quick-release build fully local: no `wx.cloud`, login, upload, camera, album, OCR, runtime permission, or `requiredPrivateInfos`.
- Events are private and exactly one of `medication`, `examination`, `treatment`, `surgery`, or `emotion`.
- First release accepts only `inputMethod: "manual"`, requires `attachments: []`, and rejects future `occurredAt`.
- Business documents use `schemaVersion: 2`; device sync metadata stays separate with `syncState: "local-only"`.
- Migrate valid private journey records without losing time, stage, mood label, or note; migration is deterministic and idempotent.
- Catalog choices are recording aids, not recommendations; never prefill a dose and always preserve manual entry.
- Do not diagnose, interpret results, recommend treatment, or describe local cache as a medical-record backup.
- Use native geometric icons, not Unicode or font icons.
- Preserve the six already-deleted `docs/release/previews-1.0.0/*.jpg` changes and never stage them in feature commits.
- Follow red-green-refactor for every behavior: failing test first, verify expected failure, minimal implementation, then refactor.

## File Map

- `miniprogram/domain/health-event.js`: schema, validation, IDs, create/update/delete transitions.
- `miniprogram/data/treatment-record-catalog.js`: sourced, versioned breast-cancer recording terms.
- `miniprogram/domain/treatment-catalog.js`: search and ranked catalog sections.
- `miniprogram/domain/treatment-calendar.js`: month grid, dots, ledger ordering, display summaries.
- `miniprogram/domain/legacy-health-event-migration.js`: deterministic v1-to-v2 conversion.
- `miniprogram/repositories/local-health-event-repository.js`: consent-gated v2 CRUD, migration, recents, sync metadata.
- `miniprogram/repositories/health-event-repository.js`: runtime singleton and unavailable fallback.
- `miniprogram/pages/treatment-calendar/*`: accepted month-first calendar.
- `miniprogram/pages/treatment-record/*`: accepted category-first create/edit flow.
- `miniprogram/pages/treatment-record-detail/*`: detail and confirmed soft delete.
- Existing shell, navigation, clear-data, verifier, README, and test files integrate and verify the feature.

---

### Task 1: Versioned Health Event Domain

**Files:**
- Create: `miniprogram/domain/health-event.js`
- Create: `tests/domain/health-event.test.js`

**Interfaces:**
- Produces: `EVENT_TYPES`, `SCHEMA_VERSION`, `createEventId(now, randomText)`, `validateHealthEventInput(input, now)`, `createHealthEvent(input, context)`, `updateHealthEvent(existing, input, now)`, `softDeleteHealthEvent(existing, now)`, `isStoredHealthEvent(value)`.
- Consumes: canonical stages and mood resolution.

- [ ] **Step 1: Write failing tests for five types and common invariants**

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const { createHealthEvent, updateHealthEvent, softDeleteHealthEvent, validateHealthEventInput } = require('../../miniprogram/domain/health-event')

const NOW = new Date(2026, 7, 2, 12, 0).getTime()
const medication = {
  eventType: 'medication', occurredAt: new Date(2026, 7, 2, 8, 30).getTime(),
  localDate: '2026-08-02', localTime: '08:30', timezoneOffset: new Date().getTimezoneOffset(),
  stageId: 'radio-chemo-adjuvant', catalogItemId: 'med-endocrine-letrozole',
  labelSnapshot: '来曲唑', details: { doseValue: '1', doseUnit: '片', route: '口服' },
  note: '', inputMethod: 'manual', attachments: []
}

test('creates a private schema-v2 medication event without sync fields', () => {
  const result = createHealthEvent(medication, { now: NOW, eventId: 'evt_20260802_abc123xyz' })
  assert.equal(result.ok, true)
  assert.equal(result.data.schemaVersion, 2)
  assert.equal(result.data.visibility, 'private')
  assert.equal(result.data.revision, 1)
  assert.equal(result.data.deletedAt, null)
  assert.equal(Object.hasOwn(result.data, 'syncState'), false)
})

test('rejects future, attachment, OCR, and mismatched detail input', () => {
  assert.equal(validateHealthEventInput({ ...medication, occurredAt: NOW + 1 }, NOW).error.code, 'FUTURE_EVENT')
  assert.equal(validateHealthEventInput({ ...medication, attachments: ['report.jpg'] }, NOW).error.code, 'ATTACHMENTS_UNSUPPORTED')
  assert.equal(validateHealthEventInput({ ...medication, inputMethod: 'ocr' }, NOW).error.code, 'INPUT_METHOD_UNSUPPORTED')
  assert.equal(validateHealthEventInput({ ...medication, eventType: 'emotion' }, NOW).error.code, 'INVALID_EVENT_DETAILS')
})

test('update preserves identity and soft delete increments revision', () => {
  const created = createHealthEvent(medication, { now: NOW, eventId: 'evt_20260802_abc123xyz' }).data
  const updated = updateHealthEvent(created, { ...medication, note: '晚饭后服用' }, NOW + 10).data
  const deleted = softDeleteHealthEvent(updated, NOW + 20).data
  assert.equal(updated.eventId, created.eventId)
  assert.equal(updated.createdAt, created.createdAt)
  assert.equal(updated.revision, 2)
  assert.equal(deleted.revision, 3)
  assert.equal(deleted.deletedAt, NOW + 20)
})
```

Add one valid fixture per remaining type and assert its exact `details` shape.

- [ ] **Step 2: Verify red**

Run: `node --test tests/domain/health-event.test.js`

Expected: FAIL with missing `health-event` module.

- [ ] **Step 3: Implement strict validation and transitions**

Use these exact contracts:

```js
const EVENT_TYPES = Object.freeze(['medication', 'examination', 'treatment', 'surgery', 'emotion'])
const INTENSITIES = Object.freeze(['mild', 'noticeable', 'strong'])
const DETAIL_KEYS = Object.freeze({
  medication: ['doseValue', 'doseUnit', 'route'],
  examination: ['hospital', 'resultSummary'],
  treatment: ['sessionLabel', 'hospital'],
  surgery: ['hospital'],
  emotion: ['moodId', 'intensity']
})
```

Rules: snapshot label is required and at most 60 Unicode characters; note/result text is at most 500; catalog ID is `null` or `/^[a-z0-9][a-z0-9-]{2,79}$/`; local date/time matches the supplied timestamp and offset; unknown top-level/detail keys fail; emotion resolves a canonical/custom mood; all stored timestamps are safe nonnegative integers; revision starts at one.

- [ ] **Step 4: Verify green and regression**

Run: `node --test tests/domain/health-event.test.js tests/domain/journey-record.test.js tests/domain/moods.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/domain/health-event.js tests/domain/health-event.test.js
git commit -m "feat: add cloud-ready health event domain"
```

---

### Task 2: Sourced Recording Catalog

**Files:**
- Create: `miniprogram/data/treatment-record-catalog.js`
- Create: `miniprogram/domain/treatment-catalog.js`
- Create: `tests/domain/treatment-catalog.test.js`

**Interfaces:**
- Produces: `CATALOG_VERSION`, `CATALOG_SOURCES`, `CATALOG_ITEMS`, `findCatalogItem`, `buildCatalogSections({ type, stageId, recentItemIds, query })`.
- Stage affects ordering only and never filters choices out.

- [ ] **Step 1: Write failing source, ranking, and manual-entry tests**

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const { CATALOG_ITEMS } = require('../../miniprogram/data/treatment-record-catalog')
const { buildCatalogSections } = require('../../miniprogram/domain/treatment-catalog')

test('catalog entries are versioned and traceable', () => {
  assert.ok(CATALOG_ITEMS.length >= 30)
  for (const item of CATALOG_ITEMS) {
    assert.equal(item.catalogVersion, 'breast-cancer-cn-v1')
    assert.match(item.itemId, /^[a-z0-9][a-z0-9-]{2,79}$/)
    assert.ok(item.sourceIds.includes('nhc-breast-cancer-2022'))
  }
})

test('recent and stage groups precede all items and manual entry is always last', () => {
  const sections = buildCatalogSections({
    type: 'examination', stageId: 'diagnosis-understanding',
    recentItemIds: ['exam-blood-routine'], query: ''
  })
  assert.equal(sections[0].id, 'recent')
  assert.equal(sections[0].items[0].itemId, 'exam-blood-routine')
  assert.equal(sections.at(-1).id, 'manual')
  assert.equal(sections.at(-1).items[0].itemId, null)
})

test('HER2 search keeps the manual fallback', () => {
  const sections = buildCatalogSections({ type: 'examination', stageId: null, recentItemIds: [], query: 'HER2' })
  assert.ok(sections.flatMap((section) => section.items).some((item) => item.label.includes('HER2')))
  assert.equal(sections.at(-1).items[0].label, '没有找到，手动填写')
})
```

- [ ] **Step 2: Verify red**

Run: `node --test tests/domain/treatment-catalog.test.js`

Expected: FAIL with missing catalog modules.

- [ ] **Step 3: Add the exact initial label set**

```js
const INITIAL_LABELS = Object.freeze({
  medication: [
    '多柔比星', '表柔比星', '环磷酰胺', '紫杉醇', '多西他赛', '卡培他滨',
    '他莫昔芬', '托瑞米芬', '来曲唑', '阿那曲唑', '依西美坦', '氟维司群',
    '戈舍瑞林', '曲妥珠单抗', '帕妥珠单抗', '恩美曲妥珠单抗', '吡咯替尼'
  ],
  examination: [
    '乳腺超声', '乳腺X线检查', '乳腺MRI', '粗针穿刺活检', '病理检查',
    '免疫组化', 'HER2 FISH检测', '血常规', '肝功能', '肾功能', '胸部CT',
    '腹部超声', '心电图', '心脏超声'
  ],
  treatment: ['化疗', '放疗', '内分泌治疗', '靶向治疗', '免疫治疗', '康复治疗'],
  surgery: ['保乳手术', '乳房切除术', '前哨淋巴结活检', '腋窝淋巴结清扫', '乳房重建']
})
```

Each final entry explicitly carries version, stable ID, type, group, label, aliases, stage IDs, and source IDs. Add official source objects for the NHC 2022 breast-cancer guideline and 2023 oncology quality indicators. Do not encode regimens, schedules, doses, suitability, or rankings.

- [ ] **Step 4: Implement deterministic search sections**

Return nonempty sections in `recent`, `stage`, `all`, `manual` order, deduplicated by item ID. Query matches normalized label/aliases; manual choice is always present.

- [ ] **Step 5: Verify green and medical boundaries**

Run: `node --test tests/domain/treatment-catalog.test.js tests/static/safety-boundaries.test.js`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/data/treatment-record-catalog.js miniprogram/domain/treatment-catalog.js tests/domain/treatment-catalog.test.js
git commit -m "feat: add sourced treatment recording catalog"
```

---

### Task 3: Calendar View Model

**Files:**
- Create: `miniprogram/domain/treatment-calendar.js`
- Create: `tests/domain/treatment-calendar.test.js`

**Interfaces:**
- Produces: `buildMonthGrid(year, monthIndex, events, selectedDate, today)`, `buildDayTimeline(events, localDate)`, `summarizeHealthEvent(event)`, `shiftMonth(year, monthIndex, delta)`.

- [ ] **Step 1: Write failing grid and ledger tests**

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const { buildDayTimeline, buildMonthGrid } = require('../../miniprogram/domain/treatment-calendar')

function event(eventId, eventType, localDate, localTime, deletedAt = null) {
  const occurredAt = new Date(`${localDate}T${localTime}:00`).getTime()
  const detailsByType = {
    medication: { doseValue: '', doseUnit: '', route: '' },
    examination: { hospital: '', resultSummary: '' },
    treatment: { sessionLabel: '', hospital: '' },
    surgery: { hospital: '' },
    emotion: { moodId: 'calm', intensity: null }
  }
  return {
    schemaVersion: 2, eventId, eventType, occurredAt, localDate, localTime,
    timezoneOffset: new Date(occurredAt).getTimezoneOffset(),
    stageId: 'radio-chemo-adjuvant', catalogItemId: null, labelSnapshot: eventType,
    details: detailsByType[eventType],
    note: '', inputMethod: 'manual', attachments: [], visibility: 'private',
    createdAt: occurredAt, updatedAt: occurredAt, revision: 1, deletedAt, legacySourceId: null
  }
}

test('month grid emits one dot per active event type', () => {
  const events = [
    event('evt_20260802_a123456789', 'medication', '2026-08-02', '08:00'),
    event('evt_20260802_b123456789', 'medication', '2026-08-02', '09:00'),
    event('evt_20260802_c123456789', 'examination', '2026-08-02', '10:00'),
    event('evt_20260802_d123456789', 'surgery', '2026-08-02', '11:00', 99)
  ]
  const day = buildMonthGrid(2026, 7, events, '2026-08-02', '2026-08-02')
    .find((item) => item.localDate === '2026-08-02')
  assert.deepEqual(day.eventTypes, ['medication', 'examination'])
  assert.equal(day.selected, true)
})

test('ledger sorts by occurredAt then eventId', () => {
  const timeline = buildDayTimeline([
    event('evt_20260802_b123456789', 'examination', '2026-08-02', '10:00'),
    event('evt_20260802_a123456789', 'medication', '2026-08-02', '08:00')
  ], '2026-08-02')
  assert.deepEqual(timeline.map((item) => item.eventId), [
    'evt_20260802_a123456789', 'evt_20260802_b123456789'
  ])
})
```

- [ ] **Step 2: Verify red**

Run: `node --test tests/domain/treatment-calendar.test.js`

Expected: FAIL with missing module.

- [ ] **Step 3: Implement a Monday-first 42-cell grid**

Each cell returns exact local date, day number, current-month/today/selected booleans, and deduplicated event types. Exclude soft-deleted events. Summary functions echo stored literal fields and never interpret results or doses.

- [ ] **Step 4: Verify green**

Run: `node --test tests/domain/treatment-calendar.test.js tests/domain/health-event.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/domain/treatment-calendar.js tests/domain/treatment-calendar.test.js
git commit -m "feat: build treatment calendar view model"
```

---

### Task 4: Local Repository and Legacy Migration

**Files:**
- Create: `miniprogram/domain/legacy-health-event-migration.js`
- Create: `miniprogram/repositories/local-health-event-repository.js`
- Create: `miniprogram/repositories/health-event-repository.js`
- Create: `tests/domain/legacy-health-event-migration.test.js`
- Create: `tests/repositories/local-health-event-repository.test.js`

**Interfaces:**
- Repository produces approved CRUD/migration methods plus `listRecentCatalogItems(type)` and `markCatalogItemUsed(type, itemId)`.
- Consumes accepted v1 consent, existing v1 records, storage adapter, and Tasks 1–3.

- [ ] **Step 1: Write failing migration tests**

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const { migrateLegacyJourneyRecord } = require('../../miniprogram/domain/legacy-health-event-migration')

test('legacy record migration is deterministic and lossless', () => {
  const old = {
    id: '1785637200000-1', createdAt: 1785637200000,
    stageId: 'radio-chemo-adjuvant', moodId: 'calm', note: '今天慢一点', visibility: 'private'
  }
  const first = migrateLegacyJourneyRecord(old)
  assert.deepEqual(migrateLegacyJourneyRecord(old), first)
  assert.equal(first.eventType, 'emotion')
  assert.equal(first.legacySourceId, old.id)
  assert.equal(first.labelSnapshot, '平静')
  assert.equal(first.note, old.note)
})
```

- [ ] **Step 2: Write failing repository tests**

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const {
  HEALTH_EVENT_STORAGE_KEYS,
  createLocalHealthEventRepository
} = require('../../miniprogram/repositories/local-health-event-repository')

const NOW = new Date(2026, 7, 2, 12, 0).getTime()

function createMemoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial))
  return {
    get: (key) => values.get(key),
    set: (key, value) => values.set(key, value),
    remove: (key) => values.delete(key)
  }
}

function validMedicationInput() {
  return {
    eventType: 'medication', occurredAt: new Date(2026, 7, 2, 8, 30).getTime(),
    localDate: '2026-08-02', localTime: '08:30', timezoneOffset: new Date().getTimezoneOffset(),
    stageId: 'radio-chemo-adjuvant', catalogItemId: null, labelSnapshot: '来曲唑',
    details: { doseValue: '1', doseUnit: '片', route: '口服' }, note: '',
    inputMethod: 'manual', attachments: []
  }
}

function readyRepository(extra = {}) {
  return createLocalHealthEventRepository({
    storage: createMemoryStorage(Object.assign({
      'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
    }, extra)),
    now: () => NOW,
    randomText: () => 'abc123xyz789'
  })
}

test('business event and device sync metadata stay separate', async () => {
  const storage = createMemoryStorage({
    'canoe:v1:consent': { accepted: true, version: 'v1', updatedAt: 1 }
  })
  const repo = createLocalHealthEventRepository({ storage, now: () => NOW, randomText: () => 'abc123xyz789' })
  const created = await repo.createHealthEvent(validMedicationInput())
  assert.equal(created.ok, true)
  assert.equal(storage.get(HEALTH_EVENT_STORAGE_KEYS.events)[0].syncState, undefined)
  assert.deepEqual(storage.get(HEALTH_EVENT_STORAGE_KEYS.syncMeta)[created.data.eventId], {
    eventId: created.data.eventId, syncState: 'local-only', lastSyncedAt: null
  })
})

test('migration deduplicates retries and only then records completion', async () => {
  const repo = readyRepository({
    'canoe:v1:journey-records': [{
      id: '1785637200000-1', createdAt: 1785637200000,
      stageId: 'radio-chemo-adjuvant', moodId: 'calm', note: '今天慢一点', visibility: 'private'
    }]
  })
  assert.equal((await repo.migrateLegacyJourneyRecords()).ok, true)
  assert.equal((await repo.migrateLegacyJourneyRecords()).ok, true)
  assert.equal((await repo.listHealthEvents({ includeDeleted: true })).data.length, 1)
})

test('update and delete enforce expected revision', async () => {
  const repo = readyRepository()
  const created = (await repo.createHealthEvent(validMedicationInput())).data
  assert.equal((await repo.updateHealthEvent(created.eventId, validMedicationInput(), 99)).error.code, 'REVISION_CONFLICT')
  assert.equal((await repo.softDeleteHealthEvent(created.eventId, created.revision)).ok, true)
})
```

- [ ] **Step 3: Verify red**

Run: `node --test tests/domain/legacy-health-event-migration.test.js tests/repositories/local-health-event-repository.test.js`

Expected: FAIL with missing modules.

- [ ] **Step 4: Implement exact storage keys and transactional rules**

```js
const HEALTH_EVENT_STORAGE_KEYS = Object.freeze({
  events: 'canoe:v2:health-events',
  syncMeta: 'canoe:v2:health-event-sync-meta',
  migration: 'canoe:v2:journey-migration',
  catalogRecent: 'canoe:v2:treatment-catalog-recent'
})
```

Mutations require accepted current consent. Clone on read/write. Validate the entire stored array. Compare expected revision before updates. Migration writes deduplicated events, reads back and verifies expected deterministic IDs, then writes `{ version: 1, completedAt }`; a failure never writes the marker or deletes v1 data. The unavailable repository implements every public method with `RUNTIME_UNAVAILABLE`.

- [ ] **Step 5: Verify green and storage regression**

Run: `node --test tests/domain/legacy-health-event-migration.test.js tests/repositories/local-health-event-repository.test.js tests/repositories/local-journey-repository.test.js`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/domain/legacy-health-event-migration.js miniprogram/repositories/local-health-event-repository.js miniprogram/repositories/health-event-repository.js tests/domain/legacy-health-event-migration.test.js tests/repositories/local-health-event-repository.test.js
git commit -m "feat: persist and migrate local health events"
```

---

### Task 5: Category-First Create and Edit Page

**Files:**
- Create: `miniprogram/pages/treatment-record/treatment-record.js`
- Create: `miniprogram/pages/treatment-record/treatment-record.json`
- Create: `miniprogram/pages/treatment-record/treatment-record.wxml`
- Create: `miniprogram/pages/treatment-record/treatment-record.wxss`
- Create: `tests/pages/treatment-record-page.test.js`

**Interfaces:**
- Produces: `createTreatmentRecordController`, `createTreatmentRecordPageDefinition`, `emptyDraft`.
- Consumes journey profile/custom moods, health-event CRUD/recents, stages, catalog sections, and domain validation.

- [ ] **Step 1: Write failing A1 flow and save-preservation tests**

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const { createTreatmentRecordPageDefinition } = require('../../miniprogram/pages/treatment-record/treatment-record')

function dependencies(healthOverrides = {}) {
  const journeyRepository = {
    getProfile: async () => ({
      ok: true,
      data: { stageId: 'radio-chemo-adjuvant', consent: { accepted: true, version: 'v1', updatedAt: 1 } }
    }),
    listCustomMoods: async () => ({ ok: true, data: [] })
  }
  const healthRepository = Object.assign({
    getHealthEvent: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: '记录不存在。' } }),
    createHealthEvent: async (input) => ({ ok: true, data: Object.assign({ eventId: 'evt_20260802_saved123' }, input) }),
    updateHealthEvent: async (eventId, input) => ({ ok: true, data: Object.assign({ eventId }, input) }),
    listRecentCatalogItems: async () => ({ ok: true, data: [] })
  }, healthOverrides)
  return {
    getJourneyRepository: () => journeyRepository,
    getHealthEventRepository: () => healthRepository,
    now: () => new Date(2026, 7, 2, 10, 20).getTime(),
    redirectTo: () => true
  }
}

function pageFor(definition) {
  return {
    data: JSON.parse(JSON.stringify(definition.data)),
    setData(patch) { Object.assign(this.data, patch) }
  }
}

function readyMedicationPage(definition) {
  const page = pageFor(definition)
  page.data.step = 'form'
  page.data.selectedDate = '2026-08-02'
  page.data.selectedTime = '08:30'
  page.data.draft = {
    eventType: 'medication', stageId: 'radio-chemo-adjuvant', catalogItemId: null,
    labelSnapshot: '来曲唑', details: { doseValue: '1', doseUnit: '片', route: '口服' },
    note: '', inputMethod: 'manual', attachments: []
  }
  return page
}

test('plain create starts on type step and emotion deep link starts on form', () => {
  const definition = createTreatmentRecordPageDefinition(dependencies())
  const plain = pageFor(definition)
  definition.onLoad.call(plain, { date: '2026-08-02' })
  assert.equal(plain.data.step, 'type')
  const emotion = pageFor(definition)
  definition.onLoad.call(emotion, { date: '2026-08-02', eventType: 'emotion' })
  assert.equal(emotion.data.step, 'form')
  assert.equal(emotion.data.draft.eventType, 'emotion')
})

test('catalog choice keeps id and historical label snapshot', () => {
  const definition = createTreatmentRecordPageDefinition(dependencies())
  const page = pageFor(definition)
  definition.onCatalogSelect.call(page, {
    currentTarget: { dataset: { itemId: 'exam-breast-ultrasound', label: '乳腺超声' } }
  })
  assert.equal(page.data.draft.catalogItemId, 'exam-breast-ultrasound')
  assert.equal(page.data.draft.labelSnapshot, '乳腺超声')
})

test('failed save preserves the complete draft', async () => {
  const definition = createTreatmentRecordPageDefinition(dependencies({
    createHealthEvent: async () => ({ ok: false, error: { message: '没有保存成功，请再试一次。' } })
  }))
  const page = readyMedicationPage(definition)
  const before = JSON.parse(JSON.stringify(page.data.draft))
  await definition.onSave.call(page)
  assert.deepEqual(page.data.draft, before)
  assert.equal(page.data.inlineError, '没有保存成功，请再试一次。')
})
```

- [ ] **Step 2: Verify red**

Run: `node --test tests/pages/treatment-record-page.test.js`

Expected: FAIL with missing page module.

- [ ] **Step 3: Implement this exact state contract and controller behavior**

```js
{
  mode: 'create', step: 'type', viewState: 'loading',
  selectedDate: '2026-08-02', selectedTime: '10:20',
  draft: {
    eventType: '', stageId: '', catalogItemId: null, labelSnapshot: '',
    details: {}, note: '', inputMethod: 'manual', attachments: []
  },
  catalogQuery: '', catalogSections: [], customLabelMode: false,
  isSaving: false, inlineError: ''
}
```

Load complete consent/profile and custom moods. An `eventType` query skips to its form; an `eventId` query loads edit mode and revision. Changing type clears incompatible fields. Standard selection writes ID and snapshot; manual choice clears ID. Create/update success redirects to calendar with the event date; failure retains all state. Use load tokens to discard stale responses.

- [ ] **Step 4: Build accepted A1 native UI**

Step one has date/time and five large category buttons. Step two shows only type-specific fields, searchable sections (`最近使用`, `当前阶段常见记录项`, `全部常见项`), permanent manual entry, stage picker, note, privacy copy, inline error, and a safe-area sticky save button.

Required copy:

```text
以下是常见记录选项，不代表治疗建议，请按实际医嘱和已经发生的情况填写。
这些内容只保存在当前设备。
```

- [ ] **Step 5: Verify green**

Run: `node --test tests/pages/treatment-record-page.test.js tests/domain/health-event.test.js tests/domain/treatment-catalog.test.js`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/pages/treatment-record tests/pages/treatment-record-page.test.js
git commit -m "feat: add category-first treatment record form"
```

---

### Task 6: Month-First Calendar Page

**Files:**
- Create: `miniprogram/pages/treatment-calendar/treatment-calendar.js`
- Create: `miniprogram/pages/treatment-calendar/treatment-calendar.json`
- Create: `miniprogram/pages/treatment-calendar/treatment-calendar.wxml`
- Create: `miniprogram/pages/treatment-calendar/treatment-calendar.wxss`
- Create: `tests/pages/treatment-calendar-page.test.js`

**Interfaces:**
- Produces: `createTreatmentCalendarController`, `createTreatmentCalendarPageDefinition`.
- Consumes complete profile consent, migration, health-event list, calendar view model, bottom navigation, safe-area utility.

- [ ] **Step 1: Write failing load and route tests**

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const {
  createTreatmentCalendarController,
  createTreatmentCalendarPageDefinition
} = require('../../miniprogram/pages/treatment-calendar/treatment-calendar')

function completeJourneyRepository() {
  return {
    getProfile: async () => ({
      ok: true,
      data: { stageId: 'radio-chemo-adjuvant', consent: { accepted: true, version: 'v1', updatedAt: 1 } }
    })
  }
}

function pageFor(definition, patch = {}) {
  return {
    data: Object.assign(JSON.parse(JSON.stringify(definition.data)), patch),
    setData(next) { Object.assign(this.data, next) }
  }
}

test('calendar migrates before list and returns a selected 42-cell month', async () => {
  const calls = []
  const result = await createTreatmentCalendarController({
    journeyRepository: completeJourneyRepository(),
    healthRepository: {
      migrateLegacyJourneyRecords: async () => { calls.push('migrate'); return { ok: true, data: { migrated: 1 } } },
      listHealthEvents: async () => { calls.push('list'); return { ok: true, data: [] } }
    },
    now: () => new Date(2026, 7, 2, 9, 0).getTime()
  }).load('2026-08-02')
  assert.deepEqual(calls, ['migrate', 'list'])
  assert.equal(result.data.days.length, 42)
  assert.equal(result.data.selectedDate, '2026-08-02')
})

test('add and detail routes preserve selected date and stable id', () => {
  const routes = []
  const definition = createTreatmentCalendarPageDefinition({ navigateTo: ({ url }) => routes.push(url) })
  const page = pageFor(definition, { selectedDate: '2026-08-02' })
  definition.onAdd.call(page)
  definition.onEventSelect.call(page, { currentTarget: { dataset: { eventId: 'evt_20260802_a123456789' } } })
  assert.deepEqual(routes, [
    '/pages/treatment-record/treatment-record?date=2026-08-02',
    '/pages/treatment-record-detail/treatment-record-detail?eventId=evt_20260802_a123456789'
  ])
})
```

- [ ] **Step 2: Verify red**

Run: `node --test tests/pages/treatment-calendar-page.test.js`

Expected: FAIL with missing page module.

- [ ] **Step 3: Implement migration-aware loading and stale-response protection**

Check complete profile first. Run migration before v2 list. Migration/read failure is an error, never an empty calendar. Reload in `onShow`; use `_loadToken` on every month change/load. Accept a valid nonfuture `date` query or select today. Previous/next month retain the closest valid day; “回到今天” resets month and selection.

- [ ] **Step 4: Build the accepted full-month visual**

WXML/WXSS includes a custom safe-area header, month controls, Monday-first weekday row, 42 date buttons, five geometric dot classes, a text legend, selected-day ledger, warm empty state, floating plus button, and `<bottom-nav active="record">`. Cards show literal stored data only; no streaks, charts, missed-day warnings, diagnosis, or recommendation copy.

- [ ] **Step 5: Verify green**

Run: `node --test tests/pages/treatment-calendar-page.test.js tests/domain/treatment-calendar.test.js tests/repositories/local-health-event-repository.test.js`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/pages/treatment-calendar tests/pages/treatment-calendar-page.test.js
git commit -m "feat: add month-first treatment calendar"
```

---

### Task 7: Detail Page and Confirmed Soft Delete

**Files:**
- Create: `miniprogram/pages/treatment-record-detail/treatment-record-detail.js`
- Create: `miniprogram/pages/treatment-record-detail/treatment-record-detail.json`
- Create: `miniprogram/pages/treatment-record-detail/treatment-record-detail.wxml`
- Create: `miniprogram/pages/treatment-record-detail/treatment-record-detail.wxss`
- Create: `tests/pages/treatment-record-detail-page.test.js`

**Interfaces:**
- Produces: `requestDeleteConfirmation`, `createTreatmentRecordDetailController`, `createTreatmentRecordDetailPageDefinition`.
- Consumes get, soft delete, event formatting, modal and navigation adapters.

- [ ] **Step 1: Write failing detail/edit/delete tests**

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const {
  createTreatmentRecordDetailController,
  createTreatmentRecordDetailPageDefinition
} = require('../../miniprogram/pages/treatment-record-detail/treatment-record-detail')

function activeEvent() {
  return {
    eventId: 'evt_20260802_a123456789',
    localDate: '2026-08-02',
    revision: 1,
    deletedAt: null
  }
}

test('edit route carries stable event id', () => {
  const routes = []
  const definition = createTreatmentRecordDetailPageDefinition({ navigateTo: ({ url }) => routes.push(url) })
  definition.onEdit.call({ data: { event: { eventId: 'evt_20260802_a123456789' } } })
  assert.deepEqual(routes, ['/pages/treatment-record/treatment-record?eventId=evt_20260802_a123456789'])
})

test('cancelled delete does not touch repository', async () => {
  const calls = []
  const result = await createTreatmentRecordDetailController({
    repository: { softDeleteHealthEvent: async (...args) => { calls.push(args); return { ok: true } } },
    confirmDelete: async () => false
  }).remove(activeEvent())
  assert.deepEqual(result, { ok: true, data: { cancelled: true } })
  assert.deepEqual(calls, [])
})

test('confirmed delete passes expected revision and returns deleted event date', async () => {
  const calls = []
  const event = activeEvent()
  const result = await createTreatmentRecordDetailController({
    repository: {
      softDeleteHealthEvent: async (...args) => {
        calls.push(args)
        return { ok: true, data: Object.assign({}, event, { revision: 2, deletedAt: 200 }) }
      }
    },
    confirmDelete: async () => true
  }).remove(event)
  assert.deepEqual(calls, [[event.eventId, event.revision]])
  assert.equal(result.data.localDate, '2026-08-02')
})

test('failed delete keeps an actionable error and missing records never render success', async () => {
  const controller = createTreatmentRecordDetailController({
    repository: {
      getHealthEvent: async () => ({ ok: false, error: { code: 'NOT_FOUND', message: '记录不存在。' } }),
      softDeleteHealthEvent: async () => ({ ok: false, error: { message: '没有删除成功，请再试一次。' } })
    },
    confirmDelete: async () => true
  })
  assert.equal((await controller.load('invalid')).ok, false)
  assert.equal((await controller.remove(activeEvent())).error.message, '没有删除成功，请再试一次。')
})
```

- [ ] **Step 2: Verify red**

Run: `node --test tests/pages/treatment-record-detail-page.test.js`

Expected: FAIL with missing page module.

- [ ] **Step 3: Implement controlled detail and modal behavior**

Use exact modal options:

```js
{
  title: '删除这条记录？',
  content: '删除后会从日历中隐藏。以后开启云端同步时，也会同步这次删除。',
  confirmText: '确认删除', confirmColor: '#B45D50', cancelText: '先保留'
}
```

Success redirects to the event's date. Cancellation stays. Failure displays retry without hiding the event. Missing/malformed/deleted data shows a controlled unavailable state.

- [ ] **Step 4: Build detail WXML/WXSS**

Display snapshot title, type, occurrence date/time, stage, every nonempty type-specific literal field, note, and modified time. Hide internal ID, sync state, revision, and migration source. Keep edit primary and delete visually quiet.

- [ ] **Step 5: Verify green**

Run: `node --test tests/pages/treatment-record-detail-page.test.js tests/domain/health-event.test.js`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/pages/treatment-record-detail tests/pages/treatment-record-detail-page.test.js
git commit -m "feat: add treatment record detail and delete"
```

---

### Task 8: Routes, Navigation, Journey, and Progress Compatibility

**Files:**
- Modify: `miniprogram/app.json`
- Modify: `miniprogram/components/bottom-nav/bottom-nav.js`
- Modify: `miniprogram/components/bottom-nav/bottom-nav.wxml`
- Modify: `miniprogram/components/bottom-nav/bottom-nav.wxss`
- Modify: `miniprogram/pages/journey/journey.js`
- Modify: `miniprogram/pages/profile/profile.js`
- Modify: `miniprogram/pages/companion/companion.js`
- Modify: `miniprogram/pages/progress/progress.js`
- Modify: `miniprogram/pages/progress/progress.wxml`
- Modify: `miniprogram/pages/progress/progress.wxss`
- Modify: `tests/static/components.test.js`
- Modify: `tests/pages/journey-page.test.js`
- Modify: `tests/pages/profile-page.test.js`
- Create: `tests/static/progress-compatibility.test.js`
- Create: `tests/pages/companion-page.test.js`
- Delete: `tests/static/progress-companion.test.js`

**Interfaces:**
- Produces one-tap record navigation, emotion-preselected journey shortcut, v2 emotion preview, and a no-write v1 route redirect.

- [ ] **Step 1: Change tests first to the accepted navigation contract**

```js
assert.deepEqual(NAV_ITEMS, [
  { id: 'journey', label: '旅程', iconType: 'journey' },
  { id: 'record', label: '记录', iconType: 'calendar' },
  { id: 'profile', label: '我的', iconType: 'profile' }
])
```

Assert journey/profile/companion route `record` to `/pages/treatment-calendar/treatment-calendar`. Assert journey `onRecordProgress` routes to `/pages/treatment-record/treatment-record?eventType=emotion`. Assert direct progress load redirects to the same path and exports no save controller.

- [ ] **Step 2: Verify red**

Run: `node --test tests/static/components.test.js tests/pages/journey-page.test.js tests/pages/profile-page.test.js tests/static/progress-compatibility.test.js`

Expected: FAIL because record navigation and compatibility redirect are missing.

- [ ] **Step 3: Register the three complete page bundles and geometric calendar icon**

Append these `app.json` routes:

```json
"pages/treatment-calendar/treatment-calendar",
"pages/treatment-record/treatment-record",
"pages/treatment-record-detail/treatment-record-detail"
```

Calendar icon uses a rounded outline, two binder rings, and a 2-by-2 view grid. Expand the component allowlist to `journey`, `record`, `profile`.

- [ ] **Step 4: Integrate v2 emotion history into journey**

Inject health repository; migrate, list v2, select latest valid undeleted emotion, and map `labelSnapshot`/`note` to existing preview. Migration/read failure is a real load error, not empty history. The shortcut opens the emotion form.

- [ ] **Step 5: Replace progress with compatibility redirect**

Progress becomes a minimal loading page whose `onLoad` redirects to emotion form and cannot write v1 data. Before deleting the mixed legacy test, copy its companion controller, feeling-selection, save-error, safe-area, bottom-navigation, and WXML source assertions into `tests/pages/companion-page.test.js`; Tasks 5–7 replace its progress-form coverage. Retain v1 domain/repository tests because migration consumes that format.

- [ ] **Step 6: Verify green across integration**

Run: `node --test tests/static/components.test.js tests/pages/journey-page.test.js tests/pages/profile-page.test.js tests/pages/companion-page.test.js tests/static/progress-compatibility.test.js tests/pages/treatment-calendar-page.test.js tests/pages/treatment-record-page.test.js`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add miniprogram/app.json miniprogram/components/bottom-nav miniprogram/pages/journey miniprogram/pages/profile miniprogram/pages/companion miniprogram/pages/progress tests/static/components.test.js tests/pages/journey-page.test.js tests/pages/profile-page.test.js tests/pages/companion-page.test.js tests/static/progress-compatibility.test.js tests/static/progress-companion.test.js
git commit -m "feat: integrate treatment calendar navigation"
```

---

### Task 9: Complete Data Clearing, Privacy, and Verification

**Files:**
- Modify: `miniprogram/repositories/local-journey-repository.js`
- Modify: `miniprogram/services/local-data-clear.js`
- Modify: `miniprogram/pages/privacy/privacy.wxml`
- Modify: `miniprogram/pages/profile/profile.wxml`
- Modify: `tests/repositories/local-journey-repository.test.js`
- Modify: `tests/services/local-data-clear.test.js`
- Modify: `tests/pages/privacy-page.test.js`
- Modify: `tests/pages/profile-page.test.js`
- Modify: `tests/static/journey-pages.test.js`
- Modify: `tests/static/safety-boundaries.test.js`
- Modify: `tests/static/project-structure.test.js`
- Modify: `scripts/verify-miniprogram.js`
- Modify: `README.md`
- Create: `docs/testing/treatment-record-calendar-checklist.md`

**Interfaces:**
- Produces one verified clear-data surface covering every v1/v2 key and updated release checks.

- [ ] **Step 1: Add failing tests for all new keys and copy**

Use these exact keys in fixtures:

```js
[
  'canoe:v2:health-events',
  'canoe:v2:health-event-sync-meta',
  'canoe:v2:journey-migration',
  'canoe:v2:treatment-catalog-recent'
]
```

Assert confirmed clear removes and reads back all v1/v2 keys, including tombstones. Partial removal returns `CLEAR_LOCAL_ERROR`. Assert privacy/profile show the local-cache warning and no-upload/no-camera/no-album/no-OCR boundary.

- [ ] **Step 2: Verify red**

Run: `node --test tests/services/local-data-clear.test.js tests/repositories/local-journey-repository.test.js tests/pages/privacy-page.test.js tests/pages/profile-page.test.js`

Expected: FAIL for missing v2 coverage and copy.

- [ ] **Step 3: Expand clear implementation and visible privacy copy**

Confirmation explicitly names treatment calendar events, migration/sync metadata, legacy records, stage, consent, custom moods, companion feeling, and legacy lists. Add:

```text
本机缓存不是医疗档案备份。卸载小程序、清理微信数据或更换设备后，记录可能无法恢复。
```

Also state current records are not uploaded and the feature requests no camera, album, or OCR access.

- [ ] **Step 4: Update static verifier expectations**

Set expected pages to existing seven plus the three new routes. Verify complete four-file bundles, calendar/profile clear access, required cache warning and catalog disclaimer, package budget, no cloud initialization, no private API declarations, and three geometric navigation icons. Update tests that expected seven pages or two nav items.

- [ ] **Step 5: Update README and write the manual checklist**

Checklist has ten exact checks: safe areas; three equal nav targets; month controls; five types on one date; standard/manual choice; past accepted/future rejected; edit/revision/delete/refresh; idempotent legacy migration; full offline CRUD; complete clear and zero cloud requests.

- [ ] **Step 6: Verify green**

Run: `node --test tests/services/local-data-clear.test.js tests/repositories/local-journey-repository.test.js tests/pages/privacy-page.test.js tests/pages/profile-page.test.js tests/static/journey-pages.test.js tests/static/safety-boundaries.test.js tests/static/project-structure.test.js`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add miniprogram/repositories/local-journey-repository.js miniprogram/services/local-data-clear.js miniprogram/pages/privacy miniprogram/pages/profile tests scripts/verify-miniprogram.js README.md docs/testing/treatment-record-calendar-checklist.md
git commit -m "docs: verify treatment calendar privacy boundaries"
```

---

### Task 10: Full Regression and WeChat Acceptance

**Files:**
- Modify only files required by a reproduced failure.
- Update: `docs/testing/treatment-record-calendar-checklist.md` with observed tool/device results.

**Interfaces:**
- Produces a clean automated suite, clean static verifier, and recorded simulator/real-device acceptance.

- [ ] **Step 1: Run full tests**

Run: `npm test`

Expected: all tests PASS without warnings or unhandled rejections.

- [ ] **Step 2: Run verifier, syntax, and whitespace checks**

```bash
npm run verify
find miniprogram cloudfunctions scripts tests -name '*.js' -type f -print0 | xargs -0 -n1 node --check
git diff --check
```

Expected: verifier `RESULT=PASS`; syntax commands exit zero; diff check prints nothing.

- [ ] **Step 3: Audit scope without staging user changes**

```bash
git status --short
git diff --stat
git diff -- miniprogram tests scripts README.md docs/testing/treatment-record-calendar-checklist.md
```

Expected: feature files plus the pre-existing preview-image deletions; deletions remain unstaged and unchanged.

- [ ] **Step 4: Open the exact worktree in WeChat Developer Tools**

```bash
/Applications/wechatwebdevtools.app/Contents/MacOS/cli open --project "/Users/xietian/Documents/个人/canoe/.worktrees/mvp-prototypes" --disable-gpu
```

Expected: AppID `wxb5e471c1eba2d869`, no compile error, no cloud prompt, calendar available in one nav tap.

- [ ] **Step 5: Execute and record the ten-item manual checklist**

Record PASS/FAIL, simulator model, base-library version, and real-device result. Every defect first gets a failing automated reproduction, then the minimum fix.

- [ ] **Step 6: Re-run all checks after manual fixes**

```bash
npm test
npm run verify
find miniprogram cloudfunctions scripts tests -name '*.js' -type f -print0 | xargs -0 -n1 node --check
git diff --check
```

Expected: all commands PASS.

- [ ] **Step 7: Commit acceptance evidence**

```bash
git add miniprogram tests scripts README.md docs/testing/treatment-record-calendar-checklist.md
git commit -m "test: verify treatment record calendar"
```

Do not stage the pre-existing preview-image deletions.
