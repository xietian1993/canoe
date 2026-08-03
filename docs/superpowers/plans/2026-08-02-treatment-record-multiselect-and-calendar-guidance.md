# Treatment Record Multi-select and Calendar Guidance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Upgrade local health events to schema v3 combination records and give actionable iPhone calendar-permission guidance without losing existing data.

**Architecture:** The domain accepts structured item inputs and stores stable item IDs; the local repository migrates v2 storage into new v3 keys before serving reads. Pages render and edit item arrays, while the existing phone-calendar service keeps native error details in device-only metadata and the reminder detail page maps them to recovery actions.

**Tech Stack:** WeChat Mini Program JavaScript/WXML/WXSS, synchronous `wx` storage adapter, Node.js `node:test`.

## Global Constraints

- One save creates one combination record; do not create child health events.
- `medication`, `examination`, `treatment`, and `surgery` accept 1–30 items; `emotion` remains exactly one item.
- Preserve standard catalog IDs, historical label snapshots, and stable item IDs.
- Migrate schema v2 data to schema v3 idempotently and do not delete legacy source keys.
- Calendar permission failure must never roll back the locally saved reminder.
- Do not add cloud sync, subscription messages, dosage recommendations, or system-calendar reads.
- Use `apply_patch` for source edits and do not stage unrelated preview deletions or `package-lock.json`.

---

### Task 1: Schema v3 combination-event domain

**Files:**
- Modify: `miniprogram/domain/health-event.js`
- Modify: `tests/domain/health-event.test.js`

**Interfaces:**
- Consumes: existing event timestamps, stage IDs, type-specific `details`, and mood validation.
- Produces: `SCHEMA_VERSION === 3`; input `items: Array<{catalogItemId, labelSnapshot, source}>`; stored `items: Array<{itemId, catalogItemId, labelSnapshot, source}>`; unchanged `createHealthEvent`, `updateHealthEvent`, `softDeleteHealthEvent`, and `isStoredHealthEvent` exports.

- [ ] **Step 1: Replace singular-field fixtures with combination inputs and add failing validation tests**

```js
const input = {
  ...baseInput,
  eventType: 'examination',
  items: [
    { catalogItemId: 'exam-blood-routine', labelSnapshot: '血常规', source: 'catalog' },
    { catalogItemId: null, labelSnapshot: '专项检查', source: 'custom' }
  ],
  details: { hospital: '示例医院', resultSummary: '' }
}
assert.equal(createHealthEvent(input, context).data.items.length, 2)
assert.equal(new Set(createHealthEvent(input, context).data.items.map((item) => item.itemId)).size, 2)
assert.equal(validateHealthEventInput({ ...input, items: [] }, now).error.code, 'INVALID_EVENT_ITEMS')
assert.equal(validateHealthEventInput({ ...input, items: Array(31).fill(input.items[0]) }, now).error.code, 'TOO_MANY_EVENT_ITEMS')
```

Add cases for duplicate custom labels, catalog/custom source mismatch, unknown item fields, an emotion with two items, and `isStoredHealthEvent` rejecting stored items without `itemId`.

- [ ] **Step 2: Run the focused domain test and verify RED**

Run: `node --test tests/domain/health-event.test.js`

Expected: FAIL because schema v2 still requires `catalogItemId` and `labelSnapshot`.

- [ ] **Step 3: Implement strict input/stored item validation and deterministic item IDs**

Use exact field sets:

```js
const INPUT_ITEM_FIELDS = ['catalogItemId', 'labelSnapshot', 'source']
const STORED_ITEM_FIELDS = ['itemId', ...INPUT_ITEM_FIELDS]
const ITEM_ID_PATTERN = /^itm_[a-z0-9]{8,32}$/

function createItemId(eventId, item) {
  const identity = `${eventId}|${item.source}|${item.catalogItemId || ''}|${item.labelSnapshot}`
  return `itm_${fnv1a(identity).toString(36)}`
}

function fnv1a(value) {
  let hash = 2166136261
  for (const character of value) {
    hash ^= character.codePointAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}
```

`validateHealthEventInput` must return cloned input items without IDs. `createHealthEvent` assigns IDs. `updateHealthEvent` reuses an existing ID when source, catalog ID, and snapshot are unchanged and assigns a deterministic ID to new items. For emotion, call `resolveMood` using `items[0].labelSnapshot` and `details.moodId`.

- [ ] **Step 4: Run the focused test and verify GREEN**

Run: `node --test tests/domain/health-event.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the domain upgrade**

```bash
git add miniprogram/domain/health-event.js tests/domain/health-event.test.js
git commit -m "feat: support combination health events"
```

### Task 2: Idempotent v2-to-v3 local migration

**Files:**
- Modify: `miniprogram/repositories/local-health-event-repository.js`
- Modify: `miniprogram/domain/legacy-health-event-migration.js`
- Modify: `tests/repositories/local-health-event-repository.test.js`
- Modify: `tests/domain/legacy-health-event-migration.test.js`

**Interfaces:**
- Consumes: v2 keys `canoe:v2:health-events`, sync metadata, recent catalog map, and legacy journey records.
- Produces: v3 keys `canoe:v3:health-events`, `canoe:v3:health-event-sync-meta`, `canoe:v3:treatment-catalog-recent`, and marker `canoe:v3:health-event-migration`; repository public methods remain unchanged.

- [ ] **Step 1: Add failing migration tests**

```js
storage.set('canoe:v2:health-events', [v2MedicationEvent, v2DeletedEmotionEvent])
const repository = createLocalHealthEventRepository({ storage, now: () => now })
const result = await repository.listHealthEvents({ includeDeleted: true })
assert.equal(result.ok, true)
assert.equal(result.data[0].schemaVersion, 3)
assert.deepEqual(result.data[0].items.map((item) => item.labelSnapshot), ['来曲唑'])
assert.equal(result.data[1].deletedAt, v2DeletedEmotionEvent.deletedAt)
assert.deepEqual(storage.get('canoe:v2:health-events'), [v2MedicationEvent, v2DeletedEmotionEvent])
```

Also simulate a write failure before the v3 marker and assert the next repository call retries to the same final data without duplicated events.

- [ ] **Step 2: Run repository and legacy migration tests and verify RED**

Run: `node --test tests/repositories/local-health-event-repository.test.js tests/domain/legacy-health-event-migration.test.js`

Expected: FAIL because the repository only reads v2 schema.

- [ ] **Step 3: Implement marker-last migration**

Implement `migrateV2HealthEvent(value)` as a pure conversion that preserves all business and lifecycle fields and wraps the singular name in one input item before creating the stored item ID. Repository initialization order must be:

```text
read v3 marker
if absent: read and validate v2 data → convert → validate full v3 arrays
write v3 events → write v3 sync meta → write v3 recents → write marker last
serve reads only from validated v3 keys
```

If any write fails, return `STORAGE_WRITE_FAILED`; do not write the marker. Keep the existing journey-record migration, but make its target schema v3.

- [ ] **Step 4: Run migration tests and verify GREEN**

Run: `node --test tests/repositories/local-health-event-repository.test.js tests/domain/legacy-health-event-migration.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the storage migration**

```bash
git add miniprogram/repositories/local-health-event-repository.js miniprogram/domain/legacy-health-event-migration.js tests/repositories/local-health-event-repository.test.js tests/domain/legacy-health-event-migration.test.js
git commit -m "feat: migrate local health events to schema v3"
```

### Task 3: Multi-select treatment-record form

**Files:**
- Modify: `miniprogram/pages/treatment-record/treatment-record.js`
- Modify: `miniprogram/pages/treatment-record/treatment-record.wxml`
- Modify: `miniprogram/pages/treatment-record/treatment-record.wxss`
- Modify: `tests/pages/treatment-record-page.test.js`

**Interfaces:**
- Consumes: catalog sections from `buildCatalogSections`, schema v3 events, and singular reminders.
- Produces: draft `items`; handlers `onCatalogToggle`, `onRemoveSelectedItem`, `onManualLabelInput`, and `onAddManualItem`; `eventInput` sends item arrays.

- [ ] **Step 1: Add failing page tests for toggle, manual add, edit hydration, and failed-save preservation**

```js
definition.onCatalogToggle.call(page, { currentTarget: { dataset: { itemId: 'exam-blood-routine', label: '血常规' } } })
definition.onCatalogToggle.call(page, { currentTarget: { dataset: { itemId: 'exam-liver-function', label: '肝功能' } } })
assert.deepEqual(page.data.draft.items.map((item) => item.labelSnapshot), ['血常规', '肝功能'])
definition.onCatalogToggle.call(page, { currentTarget: { dataset: { itemId: 'exam-blood-routine', label: '血常规' } } })
assert.deepEqual(page.data.draft.items.map((item) => item.labelSnapshot), ['肝功能'])
```

Add a test that whitespace-only custom input is ignored, duplicate custom input is rejected with an inline message, and reminder conversion begins with one item.
When a custom label normalizes to the same visible label as an already selected catalog item, assert the page asks for confirmation before keeping both distinct sources.

- [ ] **Step 2: Run the page test and verify RED**

Run: `node --test tests/pages/treatment-record-page.test.js`

Expected: FAIL because the page still stores singular catalog fields.

- [ ] **Step 3: Implement the array draft and interaction**

`emptyDraft` returns `items: []`. Reminder hydration returns one item. Stored event hydration strips `itemId` only when passing data back to domain input. Standard chip active state is computed from `draft.items`; custom entry uses a separate `manualLabelDraft`, and clicking “加入这条记录” appends `{ catalogItemId: null, labelSnapshot: trimmed, source: 'custom' }`.

If the normalized custom label matches a selected catalog snapshot, call a user-confirmation dependency with “标准选项中已经有同名内容，仍要保留手动填写项吗？”. Append only after confirmation; custom/custom duplicates remain a direct inline validation error.

After save, mark every selected standard catalog ID as recent:

```js
for (const item of input.items.filter((value) => value.catalogItemId)) {
  await invoke(healthRepository, 'markCatalogItemUsed', [input.eventType, item.catalogItemId], '常用选项暂时没有更新。')
}
```

- [ ] **Step 4: Run page tests and verify GREEN**

Run: `node --test tests/pages/treatment-record-page.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the form**

```bash
git add miniprogram/pages/treatment-record tests/pages/treatment-record-page.test.js
git commit -m "feat: add multi-select treatment records"
```

### Task 4: Combination summaries in detail and calendar

**Files:**
- Modify: `miniprogram/pages/treatment-record-detail/treatment-record-detail.js`
- Modify: `miniprogram/pages/treatment-record-detail/treatment-record-detail.wxml`
- Modify: `miniprogram/pages/treatment-record-detail/treatment-record-detail.wxss`
- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.js`
- Modify: `tests/pages/treatment-record-detail-page.test.js`
- Modify: `tests/pages/treatment-calendar-page.test.js`

**Interfaces:**
- Consumes: stored v3 `event.items`.
- Produces: `summarizeEventItems(items)` returning full text for 1–2 items and `A、B等 N 项` for 3+; detail view `display.items` lists every snapshot and source label.

- [ ] **Step 1: Add failing summary and detail tests**

```js
assert.equal(summarizeEventItems([{ labelSnapshot: '血常规' }]), '血常规')
assert.equal(summarizeEventItems([{ labelSnapshot: '血常规' }, { labelSnapshot: '肝功能' }]), '血常规、肝功能')
assert.equal(summarizeEventItems([{ labelSnapshot: '血常规' }, { labelSnapshot: '肝功能' }, { labelSnapshot: '心电图' }]), '血常规、肝功能等 3 项')
```

- [ ] **Step 2: Run focused page tests and verify RED**

Run: `node --test tests/pages/treatment-record-detail-page.test.js tests/pages/treatment-calendar-page.test.js`

Expected: FAIL because views read `labelSnapshot` from the event root.

- [ ] **Step 3: Implement shared summary semantics and full item list UI**

Keep summary logic exported from `treatment-calendar.js` or a focused domain helper if both pages need it. Source labels are “标准词库” and “手动填写”; do not expose internal IDs.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `node --test tests/pages/treatment-record-detail-page.test.js tests/pages/treatment-calendar-page.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the read views**

```bash
git add miniprogram/pages/treatment-record-detail miniprogram/pages/treatment-calendar tests/pages/treatment-record-detail-page.test.js tests/pages/treatment-calendar-page.test.js
git commit -m "feat: present combination record summaries"
```

### Task 5: Calendar permission and notification recovery guidance

**Files:**
- Modify: `miniprogram/services/phone-calendar-reminder.js`
- Modify: `miniprogram/pages/treatment-reminder-detail/treatment-reminder-detail.js`
- Modify: `miniprogram/pages/treatment-reminder-detail/treatment-reminder-detail.wxml`
- Modify: `miniprogram/pages/treatment-reminder-detail/treatment-reminder-detail.wxss`
- Modify: `tests/services/phone-calendar-reminder.test.js`
- Modify: `tests/pages/treatment-reminder-detail-page.test.js`

**Interfaces:**
- Consumes: `calendarState` and device-only `lastErrorCode`.
- Produces: `calendarRecoveryFor(deviceMeta)` with `{kind,title,message,primaryAction,secondaryHint}` and page handlers `onOpenMiniProgramSettings`, `onShowNotificationHelp`, and `onRetryPhoneCalendar`.

- [ ] **Step 1: Add failing state-to-guidance tests**

```js
assert.equal(calendarRecoveryFor({ calendarState: 'denied' }).kind, 'permission')
assert.match(calendarRecoveryFor({ calendarState: 'denied' }).message, /设置.*隐私与安全性.*日历.*微信/)
assert.match(calendarRecoveryFor({ calendarState: 'added' }).secondaryHint, /通知.*日历/)
assert.equal(calendarRecoveryFor({ calendarState: 'failed' }).primaryAction, 'retry')
```

Test `wx.openSetting` success/failure as a best-effort action and confirm unsupported still preserves the reminder.

- [ ] **Step 2: Run service/page tests and verify RED**

Run: `node --test tests/services/phone-calendar-reminder.test.js tests/pages/treatment-reminder-detail-page.test.js`

Expected: FAIL because only generic action messages exist.

- [ ] **Step 3: Implement recovery mapping and warm guidance UI**

Keep native error strings only in device metadata; never display raw `errMsg`. Render the iPhone path as text. Call `wx.openSetting` only after a user tap; if unavailable, leave the written path visible. For `added`, show a secondary “没有收到提醒？” disclosure containing “设置 → 通知 → 日历”.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `node --test tests/services/phone-calendar-reminder.test.js tests/pages/treatment-reminder-detail-page.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the recovery guidance**

```bash
git add miniprogram/services/phone-calendar-reminder.js miniprogram/pages/treatment-reminder-detail tests/services/phone-calendar-reminder.test.js tests/pages/treatment-reminder-detail-page.test.js
git commit -m "feat: guide calendar permission recovery"
```

### Task 6: Data clearing, safety copy, and complete verification

**Files:**
- Modify: `miniprogram/services/local-data-clear.js`
- Modify: `miniprogram/pages/privacy/privacy.wxml`
- Modify: `tests/services/local-data-clear.test.js`
- Modify: `tests/pages/privacy-page.test.js`

**Interfaces:**
- Consumes: v2 and v3 storage key lists.
- Produces: clearing removes both generations; privacy copy explains combination records and system-calendar boundary.

- [ ] **Step 1: Add failing clearing and copy tests**

Assert all four v3 keys and all existing v2 keys are removed, while unrelated keys remain. Assert privacy text says that clearing mini-program data does not delete events already written to the phone calendar.

- [ ] **Step 2: Run focused tests and verify RED**

Run: `node --test tests/services/local-data-clear.test.js tests/pages/privacy-page.test.js`

Expected: FAIL before v3 keys/copy are added.

- [ ] **Step 3: Implement key clearing and copy**

Add explicit v3 keys to the fixed allowlist; do not use broad storage clearing. Update copy without implying cloud upload or medical advice.

- [ ] **Step 4: Run the full repository verification**

Run: `npm test && npm run verify`

Expected: all tests pass and mini-program verification exits 0.

- [ ] **Step 5: Inspect the final diff and commit**

```bash
git diff --check
git add miniprogram/services/local-data-clear.js miniprogram/pages/privacy/privacy.wxml tests/services/local-data-clear.test.js tests/pages/privacy-page.test.js
git commit -m "chore: cover schema v3 data rights"
```
