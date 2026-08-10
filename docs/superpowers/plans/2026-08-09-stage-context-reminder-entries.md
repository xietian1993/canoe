# 阶段化已确定安排入口 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让 1–5、7–8 站能从对应阶段页直接创建预填、可编辑的本机未来安排，同时保持第 6 站周期治疗方案与既有日历/小舟链路不变。

**Architecture:** 新建纯数据模块，集中定义各阶段允许的快捷入口及预填名称；阶段详情页只读取该模块并导航；未来安排控制器验证路由参数、恢复正确的阶段并把已验证的预设名称放入草稿。提醒保存仍经过现有 `treatment-reminder` 域校验和仓库，因此不引入新存储结构。

**Tech Stack:** 微信小程序原生 WXML/WXSS、CommonJS、Node `node:test`、现有本机提醒仓库。

## Global Constraints

- 第 6 站 `radio-chemo-adjuvant` 的周期性治疗方案、队列和编辑器不得改变。
- 只记录医院已经确认的安排；不得输出诊断、风险判断、固定检查频率或治疗建议。
- 只使用既有 `medication`、`examination`、`treatment`、`surgery` 四类未来安排；不改变提醒持久化 schema。
- 路由预设必须对 `stageId` 和 `eventType` 严格校验；无效或篡改参数必须安全降级为普通新建提醒。
- 不暂存、提交或修改工具生成的 `project.config.json`。

---

### Task 1: 阶段预设的纯数据接口

**Files:**
- Create: `miniprogram/content/stage-record-entry-options.js`
- Test: `tests/content/stage-record-entry-options.test.js`

**Interfaces:**
- Produces `getStageRecordEntryOptions(stageId): Array<{id, eventType, label, hint}>`。
- Produces `getStageRecordEntryPreset(stageId, eventType, presetId): {id, eventType, label, hint} | null`。
- Consumes `STAGES` 仅用于限制合法阶段；第 6 站返回空数组。

- [ ] **Step 1: Write the failing test**

```js
const { getStageRecordEntryOptions, getStageRecordEntryPreset } = require('../../miniprogram/content/stage-record-entry-options')

test('stage record options expose only the confirmed items allowed for surgery recovery', () => {
  assert.deepEqual(
    getStageRecordEntryOptions('surgery-recovery').map((item) => [item.id, item.eventType, item.label]),
    [
      ['surgery-date', 'surgery', '手术安排'],
      ['preoperative-check', 'examination', '麻醉或术前检查'],
      ['postoperative-follow-up', 'treatment', '术后复诊或恢复治疗']
    ]
  )
})

test('preset lookup rejects a valid id when its route type or stage is forged', () => {
  assert.equal(getStageRecordEntryPreset('surgery-recovery', 'examination', 'surgery-date'), null)
  assert.equal(getStageRecordEntryPreset('follow-up-life', 'surgery', 'surgery-date'), null)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/content/stage-record-entry-options.test.js`

Expected: FAIL because `stage-record-entry-options` does not exist.

- [ ] **Step 3: Write minimal implementation**

```js
function getStageRecordEntryOptions(stageId) {
  return (OPTIONS_BY_STAGE[stageId] || []).map((item) => ({ ...item }))
}

function getStageRecordEntryPreset(stageId, eventType, presetId) {
  return getStageRecordEntryOptions(stageId).find((item) => item.id === presetId && item.eventType === eventType) || null
}
```

Define the exact 21 options listed in `docs/superpowers/specs/2026-08-09-stage-context-record-entry-design.md`; omit `radio-chemo-adjuvant`.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/content/stage-record-entry-options.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/content/stage-record-entry-options.js tests/content/stage-record-entry-options.test.js
git commit -m "feat: add stage record entry presets"
```

### Task 2: 阶段页快捷入口与安全导航

**Files:**
- Modify: `miniprogram/pages/stage-detail/stage-detail.js`
- Modify: `miniprogram/pages/stage-detail/stage-detail.wxml`
- Modify: `miniprogram/pages/stage-detail/stage-detail.wxss`
- Modify: `tests/pages/stage-detail-page.test.js`

**Interfaces:**
- Consumes `getStageRecordEntryOptions(stageId)` and `getStageRecordEntryPreset(stageId, eventType, presetId)` from Task 1.
- Produces `stageRecordEntryOptions`, `showStageRecordEntry`, `onOpenStageRecordEntry(event)` and `onOpenGenericStageReminder()` in the stage page.
- Navigates to `/pages/treatment-reminder/treatment-reminder?stageId=<encoded>&eventType=<encoded>&presetId=<encoded>` only for a preset returned by Task 1.

- [ ] **Step 1: Write the failing test**

```js
test('non-cycle stage opens a verified preset reminder with its own stage id', async () => {
  const routes = []
  const page = pageFor(createStageDetailPageDefinition({
    navigateTo: ({ url }) => { routes.push(url); return true }
  }))
  await page.loadStage('surgery-recovery')
  assert.equal(page.data.showTreatmentPlanEntry, false)
  assert.equal(page.data.showStageRecordEntry, true)
  assert.equal(page.data.stageRecordEntryOptions[0].id, 'surgery-date')
  page.onOpenStageRecordEntry({ currentTarget: { dataset: { presetId: 'surgery-date' } } })
  assert.equal(routes[0], '/pages/treatment-reminder/treatment-reminder?stageId=surgery-recovery&eventType=surgery&presetId=surgery-date')
})

test('cycle-treatment stage keeps its existing special plan card and has no generic stage shortcuts', async () => {
  const page = pageFor(createStageDetailPageDefinition({ listPlans: async () => ({ ok: true, data: [] }) }))
  await page.loadStage('radio-chemo-adjuvant')
  assert.equal(page.data.showTreatmentPlanEntry, true)
  assert.equal(page.data.showStageRecordEntry, false)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/pages/stage-detail-page.test.js`

Expected: FAIL because the generic stage-entry state and handler do not exist.

- [ ] **Step 3: Write minimal implementation**

```js
const REMINDER_ROUTE = '/pages/treatment-reminder/treatment-reminder'

function stageReminderRoute(stageId, option) {
  return `${REMINDER_ROUTE}?stageId=${encodeURIComponent(stageId)}&eventType=${encodeURIComponent(option.eventType)}&presetId=${encodeURIComponent(option.id)}`
}
```

In `loadStage`, calculate `stageRecordEntryOptions` only when `detail.stage.id !== TREATMENT_STAGE_ID`; retain every existing treatment-plan queue path. Render a card after the special plan card position, with one button per option and a final button that routes to `?stageId=<stageId>` without an event type. Handler validation must call `getStageRecordEntryPreset(this.data.stage.id, option.eventType, presetId)` before navigating.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/pages/stage-detail-page.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/pages/stage-detail/stage-detail.js miniprogram/pages/stage-detail/stage-detail.wxml miniprogram/pages/stage-detail/stage-detail.wxss tests/pages/stage-detail-page.test.js
git commit -m "feat: add contextual stage record shortcuts"
```

### Task 3: 未来安排页的预填与阶段路由校验

**Files:**
- Modify: `miniprogram/pages/treatment-reminder/treatment-reminder.js`
- Modify: `miniprogram/pages/treatment-reminder/treatment-reminder.wxml`
- Modify: `tests/pages/treatment-reminder-page.test.js`

**Interfaces:**
- Consumes `getStageRecordEntryPreset(stageId, eventType, presetId)` from Task 1.
- `createTreatmentReminderController().load(query)` accepts `stageId` and `presetId` for create mode only.
- Valid preset returns a draft with `stageId` from query, `eventType` from query, `catalogItemId: null`, and `labelSnapshot` from the preset.
- Invalid `stageId` falls back to `profile.stageId`; an invalid preset never supplies a label. A valid stage without a preset is the generic stage-entry route and remains selected.

- [ ] **Step 1: Write the failing test**

```js
test('a verified stage preset keeps its route stage and prefills an editable label', async () => {
  const controller = createTreatmentReminderController(dependencies())
  const result = await controller.load({
    stageId: 'surgery-recovery',
    eventType: 'surgery',
    presetId: 'surgery-date'
  })
  assert.equal(result.ok, true)
  assert.equal(result.data.draft.stageId, 'surgery-recovery')
  assert.equal(result.data.draft.eventType, 'surgery')
  assert.equal(result.data.draft.catalogItemId, null)
  assert.equal(result.data.draft.labelSnapshot, '手术安排')
})

test('a forged preset never prefills a label but leaves a valid requested stage editable', async () => {
  const controller = createTreatmentReminderController(dependencies())
  const result = await controller.load({
    stageId: 'surgery-recovery',
    eventType: 'examination',
    presetId: 'surgery-date'
  })
  assert.equal(result.data.draft.stageId, 'surgery-recovery')
  assert.equal(result.data.draft.labelSnapshot, '')
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/pages/treatment-reminder-page.test.js`

Expected: FAIL because route `stageId` and `presetId` are ignored.

- [ ] **Step 3: Write minimal implementation**

```js
function validStageId(value) {
  return typeof value === 'string' && STAGES.some((stage) => stage.id === value) ? value : null
}

function resolveCreatePreset(query, profileStageId) {
  const eventType = REMINDER_TYPES.includes(query.eventType) ? query.eventType : ''
  const stageId = validStageId(query.stageId)
  const preset = stageId && eventType
    ? getStageRecordEntryPreset(stageId, eventType, query.presetId)
    : null
  return {
    stageId: stageId || profileStageId,
    eventType,
    preset
  }
}
```

Use the resolver only for create mode. In `onLoad`, preserve validated `stageId` and string `presetId`; do not accept them for edits. When a preset is present, initialise `customLabelMode: true` so the visible input shows the prefilled label and can be edited without selecting a catalog item. Add a small status text above the name section: `已为你选好：{{presetLabel}}` only when a valid preset exists.

- [ ] **Step 4: Run test to verify it passes**

Run: `node --test tests/pages/treatment-reminder-page.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/pages/treatment-reminder/treatment-reminder.js miniprogram/pages/treatment-reminder/treatment-reminder.wxml tests/pages/treatment-reminder-page.test.js
git commit -m "feat: prefill stage reminder entries"
```

### Task 4: 回归、编译安全性与交付

**Files:**
- Modify: `tests/content/stage-record-entry-options.test.js`
- Modify: no production file unless a test exposes an error.

**Interfaces:**
- Verifies Tasks 1–3 preserve the existing reminder domain schema, treatment-plan cycle route, calendar and pet consumers.

- [ ] **Step 1: Add a regression assertion for all expected stages**

```js
test('all non-cycle treatment stages expose at least one stage record entry', () => {
  for (const stageId of ['check-waiting', 'diagnosis-understanding', 'treatment-planning', 'preoperative-treatment', 'surgery-recovery', 'long-term-recovery', 'follow-up-life']) {
    assert.ok(getStageRecordEntryOptions(stageId).length > 0, stageId)
  }
  assert.deepEqual(getStageRecordEntryOptions('radio-chemo-adjuvant'), [])
})
```

- [ ] **Step 2: Run focused tests, then the entire test suite**

Run: `node --test tests/content/stage-record-entry-options.test.js tests/pages/stage-detail-page.test.js tests/pages/treatment-reminder-page.test.js tests/domain/treatment-reminder.test.js tests/domain/treatment-calendar.test.js tests/domain/pet-companion.test.js`

Expected: PASS.

Run: `npm test`

Expected: PASS with zero failures.

- [ ] **Step 3: Run release verification and whitespace check**

Run: `npm run verify && git diff --check && git status --short`

Expected: verification reports `RESULT=PASS`; whitespace check prints no errors; only intended files are staged before committing.

- [ ] **Step 4: Commit**

```bash
git add docs/superpowers/specs/2026-08-09-stage-context-record-entry-design.md docs/superpowers/plans/2026-08-09-stage-context-reminder-entries.md
git commit -m "docs: plan stage record entry shortcuts"
```
