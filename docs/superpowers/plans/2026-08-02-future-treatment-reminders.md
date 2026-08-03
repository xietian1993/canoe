# Future Treatment Reminders Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend the local treatment calendar with past/today/future states, cloud-ready one-time treatment reminders, and explicit user-triggered phone-calendar alarms.

**Architecture:** Keep completed health events and future reminders as separate validated aggregates. Persist reminder business documents, cloud-sync metadata, and device-only phone-calendar metadata under separate storage keys; pages consume repositories and a narrow `phone-calendar-reminder` service. The calendar combines both read models without ever converting an overdue reminder automatically.

**Tech Stack:** WeChat Mini Program native WXML/WXSS/JavaScript, Node.js built-in test runner, local `wx` storage, `wx.addPhoneCalendar`, existing treatment catalog and consent repositories.

## Global Constraints

- Current release remains local-only; no OpenID, cloud database, subscription-message template, or AppSecret is added.
- A phone-calendar write occurs only after an explicit user tap and must never be triggered by page load or by saving a local reminder.
- Reminder types are exactly `medication`, `examination`, `treatment`, and `surgery`; emotion reminders are out of scope.
- Alarm offsets are exactly `0`, `1800`, `7200`, and `86400` seconds.
- Existing health events continue rejecting future timestamps.
- Device calendar metadata must never be embedded in the cloud-ready reminder business document.
- Calendar states must be distinguishable by text or geometry in addition to color.
- Existing unrelated preview-image deletions and untracked `package-lock.json` must not be staged.

---

### Task 1: Treatment Reminder Domain

**Files:**
- Create: `miniprogram/domain/treatment-reminder.js`
- Create: `tests/domain/treatment-reminder.test.js`

**Interfaces:**
- Produces: `REMINDER_TYPES`, `ALARM_OFFSETS`, `createReminderId(now, randomText)`, `validateReminderInput(input, now)`, `createTreatmentReminder(input, context)`, `updateTreatmentReminder(existing, input, now)`, `cancelTreatmentReminder(existing, now)`, `completeTreatmentReminder(existing, completedEventId, now)`, `isStoredTreatmentReminder(value)`.
- Consumes: canonical stage IDs from `domain/stages.js` and catalog ID syntax compatible with `domain/health-event.js`.

- [ ] **Step 1: Write failing domain tests**

```js
test('creates a private cloud-ready future reminder without device metadata', () => {
  const result = createTreatmentReminder(validMedicationReminder(), {
    now: NOW,
    reminderId: 'rmd_20260802_a123456789'
  })
  assert.equal(result.ok, true)
  assert.equal(result.data.status, 'active')
  assert.equal(result.data.visibility, 'private')
  assert.equal('calendarState' in result.data, false)
  assert.equal('openid' in result.data, false)
})

test('rejects past schedules, emotions, unknown fields and unsupported alarm offsets', () => {
  assert.equal(createTreatmentReminder({ ...validMedicationReminder(), scheduledAt: NOW }, { now: NOW }).error.code, 'REMINDER_NOT_FUTURE')
  assert.equal(createTreatmentReminder({ ...validMedicationReminder(), eventType: 'emotion' }, { now: NOW }).error.code, 'INVALID_REMINDER_TYPE')
  assert.equal(createTreatmentReminder({ ...validMedicationReminder(), alarmOffsetSeconds: 60 }, { now: NOW }).error.code, 'INVALID_ALARM_OFFSET')
  assert.equal(createTreatmentReminder({ ...validMedicationReminder(), calendarState: 'added' }, { now: NOW }).error.code, 'UNKNOWN_FIELD')
})
```

- [ ] **Step 2: Run the domain test and verify RED**

Run: `node --test tests/domain/treatment-reminder.test.js`

Expected: FAIL because `miniprogram/domain/treatment-reminder.js` does not exist.

- [ ] **Step 3: Implement the strict reminder aggregate**

Use exact input and stored field allowlists. Define type-specific details:

```js
const REMINDER_DETAIL_KEYS = Object.freeze({
  medication: Object.freeze(['doseValue', 'doseUnit', 'route']),
  examination: Object.freeze(['hospital']),
  treatment: Object.freeze(['sessionLabel', 'hospital']),
  surgery: Object.freeze(['hospital'])
})

const REMINDER_TYPES = Object.freeze(Object.keys(REMINDER_DETAIL_KEYS))
const ALARM_OFFSETS = Object.freeze([0, 1800, 7200, 86400])
```

Creation requires `scheduledAt > now`; stored-document validation permits an active reminder whose scheduled time has since passed. Completion requires an `evt_` ID matching the existing stable event pattern and sets `status: 'completed'`; cancellation sets `status: 'cancelled'`; both increment `revision` without fabricating a health event.

- [ ] **Step 4: Run the domain tests and existing health-event tests**

Run: `node --test tests/domain/treatment-reminder.test.js tests/domain/health-event.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/domain/treatment-reminder.js tests/domain/treatment-reminder.test.js
git commit -m "feat: add future treatment reminder domain"
```

### Task 2: Local Reminder Repository and Device Metadata

**Files:**
- Create: `miniprogram/repositories/local-treatment-reminder-repository.js`
- Create: `miniprogram/repositories/treatment-reminder-repository.js`
- Create: `tests/repositories/local-treatment-reminder-repository.test.js`

**Interfaces:**
- Consumes: Task 1 domain functions and the existing v1 consent record.
- Produces repository methods: `createReminder`, `getReminder`, `listReminders`, `updateReminder`, `cancelReminder`, `completeReminder`, `getDeviceMeta`, `saveDeviceMeta`, `clearLocalReminderData`.
- Produces storage constants: `REMINDER_STORAGE_KEYS.business`, `.syncMeta`, `.deviceMeta`.

- [ ] **Step 1: Write failing repository tests**

```js
test('persists business, sync and device metadata under separate keys', async () => {
  const repo = readyRepository()
  const created = await repo.createReminder(validMedicationReminder())
  assert.equal(created.ok, true)
  assert.equal(storage.get(REMINDER_STORAGE_KEYS.business)[0].reminderId, created.data.reminderId)
  assert.deepEqual(storage.get(REMINDER_STORAGE_KEYS.syncMeta)[created.data.reminderId], {
    reminderId: created.data.reminderId,
    syncState: 'local-only',
    lastSyncedAt: null
  })
  assert.equal(storage.get(REMINDER_STORAGE_KEYS.deviceMeta), undefined)
})

test('device metadata cannot mutate the reminder returned by listReminders', async () => {
  const repo = readyRepository()
  const created = (await repo.createReminder(validMedicationReminder())).data
  await repo.saveDeviceMeta(created.reminderId, {
    reminderId: created.reminderId,
    calendarState: 'added',
    addedAt: NOW,
    addedFingerprint: 'fp_123',
    lastErrorCode: null
  })
  assert.equal('calendarState' in (await repo.listReminders()).data[0], false)
})
```

- [ ] **Step 2: Run and verify RED**

Run: `node --test tests/repositories/local-treatment-reminder-repository.test.js`

Expected: FAIL because both repositories are missing.

- [ ] **Step 3: Implement local persistence and runtime wrapper**

Use the same defensive clone, exact-key validation, consent gating, revision conflict, and read-failure behavior as the health-event repository. Store:

```js
const REMINDER_STORAGE_KEYS = Object.freeze({
  business: 'canoe:v1:treatment-reminders',
  syncMeta: 'canoe:v1:treatment-reminder-sync-meta',
  deviceMeta: 'canoe:device:treatment-reminder-calendar-meta'
})
```

`listReminders({ fromDate, toDate, includeInactive, includeDeleted })` sorts by `scheduledAt`, then `reminderId`. `saveDeviceMeta` validates the exact device-only shape and never writes the business key. The runtime wrapper returns controlled `RUNTIME_UNAVAILABLE` results outside WeChat.

- [ ] **Step 4: Run repository tests**

Run: `node --test tests/repositories/local-treatment-reminder-repository.test.js tests/repositories/local-health-event-repository.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/repositories/local-treatment-reminder-repository.js miniprogram/repositories/treatment-reminder-repository.js tests/repositories/local-treatment-reminder-repository.test.js
git commit -m "feat: persist private treatment reminders"
```

### Task 3: Phone Calendar Adapter

**Files:**
- Create: `miniprogram/services/phone-calendar-reminder.js`
- Create: `tests/services/phone-calendar-reminder.test.js`

**Interfaces:**
- Consumes: a valid stored reminder and injected `wxApi`.
- Produces: `reminderFingerprint(reminder)`, `buildPhoneCalendarPayload(reminder)`, `addReminderToPhoneCalendar(reminder, options)`.
- Returns controlled results with `calendarState` equal to `added`, `denied`, `unsupported`, or `failed`.

- [ ] **Step 1: Write failing service tests**

```js
test('maps one reminder to an explicit system calendar alarm', async () => {
  const calls = []
  const result = await addReminderToPhoneCalendar(storedReminder(), {
    now: () => NOW,
    wxApi: { addPhoneCalendar(options) { calls.push(options); options.success({ errMsg: 'addPhoneCalendar:ok' }) } }
  })
  assert.equal(result.data.calendarState, 'added')
  assert.deepEqual(calls[0], {
    title: '轻舟陪伴 · 用药 · 来曲唑',
    startTime: FUTURE,
    description: '按自己记录的安排查看。请以医护人员给出的安排为准。',
    location: '',
    alarm: true,
    alarmOffset: 1800,
    success: calls[0].success,
    fail: calls[0].fail
  })
})

test('normalizes unsupported, denied, thrown and native failure cases', async () => {
  assert.equal((await addReminderToPhoneCalendar(storedReminder(), { wxApi: null, now: () => NOW })).data.calendarState, 'unsupported')
  assert.equal((await addReminderToPhoneCalendar(storedReminder(), { wxApi: denyingWx(), now: () => NOW })).data.calendarState, 'denied')
  assert.equal((await addReminderToPhoneCalendar(storedReminder(), { wxApi: failingWx(), now: () => NOW })).data.calendarState, 'failed')
})
```

- [ ] **Step 2: Run and verify RED**

Run: `node --test tests/services/phone-calendar-reminder.test.js`

Expected: FAIL because the service is missing.

- [ ] **Step 3: Implement the narrow native adapter**

Do not call `wx.authorize` separately. Call `wx.addPhoneCalendar` only from the exported action; classify native error strings containing `auth deny`, `authorize`, or `permission` as `denied`. Reject schedules at or before `now()` before invoking native code. Generate the fingerprint from stable user-visible reminder fields, not from revision or device metadata.

- [ ] **Step 4: Run service tests**

Run: `node --test tests/services/phone-calendar-reminder.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/services/phone-calendar-reminder.js tests/services/phone-calendar-reminder.test.js
git commit -m "feat: add phone calendar reminder adapter"
```

### Task 4: Calendar Read Model and Future Navigation

**Files:**
- Modify: `miniprogram/domain/treatment-calendar.js`
- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.js`
- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.wxml`
- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.wxss`
- Modify: `tests/domain/treatment-calendar.test.js`
- Modify: `tests/pages/treatment-calendar-page.test.js`

**Interfaces:**
- Extends `buildMonthGrid(year, monthIndex, events, selectedDate, today, reminders = [])` with `dateState`, `reminderTypes`, and `hasReminder`.
- Produces `buildReminderTimeline(reminders, localDate, now)` and `calendarDayMode(selectedDate, today)`.
- Calendar controller consumes both health-event and reminder repositories.

- [ ] **Step 1: Write failing read-model tests**

```js
test('month grid distinguishes past today and future while preserving reminder markers', () => {
  const grid = buildMonthGrid(2026, 7, [], '2026-08-03', '2026-08-02', [reminder('2026-08-03')])
  assert.equal(grid.find((day) => day.localDate === '2026-08-01').dateState, 'past')
  assert.equal(grid.find((day) => day.localDate === '2026-08-02').dateState, 'today')
  assert.deepEqual(grid.find((day) => day.localDate === '2026-08-03').reminderTypes, ['medication'])
})
```

- [ ] **Step 2: Write failing page tests**

Change the current “never moves beyond the current month” expectation to verify that next month opens. Assert future day selection, future add route `/pages/treatment-reminder/treatment-reminder?date=2026-09-03`, reminder detail route, and today action-choice state.

- [ ] **Step 3: Run and verify RED**

Run: `node --test tests/domain/treatment-calendar.test.js tests/pages/treatment-calendar-page.test.js`

Expected: FAIL because future days are disabled and reminder data is absent.

- [ ] **Step 4: Implement the combined calendar model and UI**

Load health events and reminders after consent validation. Remove all `selectedDate <= today` and next-month clamps. Render classes:

```wxml
calendar-page__day--{{item.dateState}}
{{item.hasReminder ? 'calendar-page__day--reminder' : ''}}
```

Add non-color legend labels “已发生”“今天”“未来安排” and a geometric bell marker. For future selections, render “这一天的安排”; for today render “今天的记录与安排”; for past render the existing title. Preserve event and reminder cards as separate loops.

- [ ] **Step 5: Run calendar tests**

Run: `node --test tests/domain/treatment-calendar.test.js tests/pages/treatment-calendar-page.test.js`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/domain/treatment-calendar.js miniprogram/pages/treatment-calendar tests/domain/treatment-calendar.test.js tests/pages/treatment-calendar-page.test.js
git commit -m "feat: show future treatment arrangements in calendar"
```

### Task 5: Reminder Create and Edit Page

**Files:**
- Create: `miniprogram/pages/treatment-reminder/treatment-reminder.js`
- Create: `miniprogram/pages/treatment-reminder/treatment-reminder.json`
- Create: `miniprogram/pages/treatment-reminder/treatment-reminder.wxml`
- Create: `miniprogram/pages/treatment-reminder/treatment-reminder.wxss`
- Create: `tests/pages/treatment-reminder-page.test.js`
- Modify: `miniprogram/app.json`
- Modify: `tests/static/project-structure.test.js`

**Interfaces:**
- Consumes: reminder repository, journey repository, `buildCatalogSections`, canonical stages.
- Produces: `createReminderDraft`, `createTreatmentReminderController`, `createTreatmentReminderPageDefinition`.

- [ ] **Step 1: Write failing controller tests**

```js
test('new reminder keeps catalog id and historical label snapshot', async () => {
  const result = await controller.save({
    eventType: 'medication',
    catalogItemId: 'med-endocrine-letrozole',
    labelSnapshot: '来曲唑',
    selectedDate: '2026-08-03',
    selectedTime: '20:30'
  })
  assert.equal(result.ok, true)
  assert.equal(saved.catalogItemId, 'med-endocrine-letrozole')
  assert.equal(saved.labelSnapshot, '来曲唑')
})

test('saving locally never calls the phone calendar API', async () => {
  await controller.save(validDraft())
  assert.equal(phoneCalendarCalls, 0)
})
```

- [ ] **Step 2: Run and verify RED**

Run: `node --test tests/pages/treatment-reminder-page.test.js tests/static/project-structure.test.js`

Expected: FAIL because the page bundle and app registration are missing.

- [ ] **Step 3: Implement the page bundle**

Reuse the record page’s catalog grouping and warm cards without sharing mutable page state. The page supports only four types, uses a date picker with `start="{{today}}"`, and blocks a same-day time that is no longer future at save time. The save result navigates to reminder detail; it does not request system-calendar permission.

- [ ] **Step 4: Register the page and update page-count expectations**

Add `pages/treatment-reminder/treatment-reminder` to `app.json`. Change static shell expectations from 11 pages to 12 and keep science article last only if the verifier requires stable order; otherwise assert both new routes by membership.

- [ ] **Step 5: Run page and static tests**

Run: `node --test tests/pages/treatment-reminder-page.test.js tests/static/project-structure.test.js`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/pages/treatment-reminder miniprogram/app.json tests/pages/treatment-reminder-page.test.js tests/static/project-structure.test.js
git commit -m "feat: add local treatment reminder form"
```

### Task 6: Reminder Detail, Phone Calendar Action, and Record Conversion

**Files:**
- Create: `miniprogram/pages/treatment-reminder-detail/treatment-reminder-detail.js`
- Create: `miniprogram/pages/treatment-reminder-detail/treatment-reminder-detail.json`
- Create: `miniprogram/pages/treatment-reminder-detail/treatment-reminder-detail.wxml`
- Create: `miniprogram/pages/treatment-reminder-detail/treatment-reminder-detail.wxss`
- Create: `tests/pages/treatment-reminder-detail-page.test.js`
- Modify: `miniprogram/pages/treatment-record/treatment-record.js`
- Modify: `tests/pages/treatment-record-page.test.js`
- Modify: `miniprogram/app.json`
- Modify: `tests/static/project-structure.test.js`

**Interfaces:**
- Detail page consumes reminder repository and Task 3 adapter.
- Treatment-record page accepts `reminderId`, loads the reminder, pre-fills a health-event draft, and calls `completeReminder(reminderId, eventId, expectedRevision)` only after health-event persistence succeeds.

- [ ] **Step 1: Write failing detail tests**

```js
test('phone calendar action persists only device metadata after native success', async () => {
  await definition.onAddToPhoneCalendar.call(page)
  assert.equal(deviceMeta.calendarState, 'added')
  assert.equal(page.data.reminder.calendarState, undefined)
})

test('cancel warns about an existing phone event but only cancels local data', async () => {
  await definition.onCancel.call(page)
  assert.equal(cancelledReminder.status, 'cancelled')
  assert.equal(nativeDeleteCalls, 0)
})
```

- [ ] **Step 2: Write failing conversion tests**

Assert that a reminder-prefilled record keeps the snapshot, defaults occurred time to now, and remains active if health-event save fails. Assert successful health-event save then marks the reminder completed with the newly created stable event ID.

- [ ] **Step 3: Run and verify RED**

Run: `node --test tests/pages/treatment-reminder-detail-page.test.js tests/pages/treatment-record-page.test.js tests/static/project-structure.test.js`

Expected: FAIL because the detail page and conversion path do not exist.

- [ ] **Step 4: Implement detail actions and conversion**

The system-calendar button is the only call site for `addReminderToPhoneCalendar`. Before re-adding the same fingerprint, show a calm confirmation. On changed content, display that the old phone-calendar event will not update automatically. “按实际情况记为已发生” navigates with only `reminderId` in the URL.

- [ ] **Step 5: Register the page and update shell expectations to 13 pages**

Add `pages/treatment-reminder-detail/treatment-reminder-detail` to `app.json`; verify all four native files exist and runtime requires use explicit file paths.

- [ ] **Step 6: Run detail and record tests**

Run: `node --test tests/pages/treatment-reminder-detail-page.test.js tests/pages/treatment-record-page.test.js tests/static/project-structure.test.js`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add miniprogram/pages/treatment-reminder-detail miniprogram/pages/treatment-record miniprogram/app.json tests/pages/treatment-reminder-detail-page.test.js tests/pages/treatment-record-page.test.js tests/static/project-structure.test.js
git commit -m "feat: connect reminders to phone calendar and records"
```

### Task 7: Data Rights, Privacy, and Package Verification

**Files:**
- Modify: `miniprogram/services/local-data-clear.js`
- Modify: `miniprogram/repositories/local-journey-repository.js`
- Modify: `miniprogram/pages/privacy/privacy.wxml`
- Modify: `tests/services/local-data-clear.test.js`
- Modify: `tests/repositories/local-journey-repository.test.js`
- Modify: `tests/pages/privacy-page.test.js`
- Modify: `scripts/verify-miniprogram.js`
- Modify: verifier/static tests that assume 11 pages.

**Interfaces:**
- Local data clear removes all reminder business, sync, and device keys.
- Privacy copy states that phone-calendar events are written only after a tap and are not removed by clearing mini-program data.

- [ ] **Step 1: Write failing clear and privacy tests**

```js
test('clear removes reminder business sync and device metadata', async () => {
  const result = await repository.clearLocalDemoData()
  assert.equal(result.ok, true)
  assert.equal(storage.get('canoe:v1:treatment-reminders'), undefined)
  assert.equal(storage.get('canoe:v1:treatment-reminder-sync-meta'), undefined)
  assert.equal(storage.get('canoe:device:treatment-reminder-calendar-meta'), undefined)
})
```

Pressure-test privacy semantics through the existing registered-page scanner: it must observe local-only storage, explicit phone-calendar handoff, and the warning that clearing local data does not remove phone-calendar events.

- [ ] **Step 2: Run and verify RED**

Run: `node --test tests/services/local-data-clear.test.js tests/repositories/local-journey-repository.test.js tests/pages/privacy-page.test.js`

Expected: FAIL because reminder keys and disclosures are missing.

- [ ] **Step 3: Implement clear integration and privacy copy**

Extend shared key inventories rather than adding page-specific removal code. Update confirmation copy to mention local reminders and the phone-calendar exception without implying that the app can revoke OS calendar entries.

- [ ] **Step 4: Update package verification**

Make the verifier count 13 pages and verify both reminder bundles. Keep package budget checks and prohibited remote-control scans intact.

- [ ] **Step 5: Run focused tests**

Run: `node --test tests/services/local-data-clear.test.js tests/repositories/local-journey-repository.test.js tests/pages/privacy-page.test.js tests/static/project-structure.test.js`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/services/local-data-clear.js miniprogram/repositories/local-journey-repository.js miniprogram/pages/privacy tests/services/local-data-clear.test.js tests/repositories/local-journey-repository.test.js tests/pages/privacy-page.test.js scripts/verify-miniprogram.js tests/static
git commit -m "feat: cover reminder privacy and data rights"
```

### Task 8: Full Verification and WeChat Runtime Acceptance

**Files:**
- Modify only files required by failures directly caused by Tasks 1–7.
- Create or refresh implementation evidence only if the repository already tracks such evidence.

**Interfaces:**
- Produces a clean verified branch with reminder behavior and no unrelated staged files.

- [ ] **Step 1: Run the complete automated suite**

Run: `npm test`

Expected: all tests pass with zero failures.

- [ ] **Step 2: Run package verification and whitespace checks**

Run: `npm run verify`

Expected: `RESULT=PASS`, `pages=13`, and both reminder bundles present.

Run: `git diff --check`

Expected: no output.

- [ ] **Step 3: Reload the official WeChat DevTools project**

```bash
'/Applications/wechatwebdevtools.app/Contents/MacOS/cli' cache --project '/Users/xietian/Documents/个人/canoe/.worktrees/mvp-prototypes' --clean compile --debug
'/Applications/wechatwebdevtools.app/Contents/MacOS/cli' open --project '/Users/xietian/Documents/个人/canoe/.worktrees/mvp-prototypes' --debug
```

Expected: the CLI uses AppID `wxb5e471c1eba2d869` and reports success.

- [ ] **Step 4: Perform simulator and real-device acceptance**

In the simulator verify past/today/future color and shape states, future month navigation, reminder create/edit/cancel, and denied/unsupported phone-calendar copy. On a real phone, tap “加入手机日历并提醒”, grant `scope.addPhoneCalendar`, and verify the event title, time, location, and alarm offset in the system calendar.

- [ ] **Step 5: Review the final staged scope**

Run: `git status --short` and `git diff --stat HEAD~8..HEAD`.

Expected: user-owned preview deletions and `package-lock.json` remain unstaged; only reminder feature commits are included.
