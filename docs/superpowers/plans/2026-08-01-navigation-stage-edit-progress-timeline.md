# Journey Usability Improvements Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 修复微信运行时底部导航图标失真，提供安全的治疗阶段重选入口，并在“一小步”页面展示和即时更新全部本机私密记录时间线。

**Architecture:** 保留五页原生小程序和本机 repository 合同。导航图标只用 WXML/WXSS 几何节点；旅程页用 `mode=edit-stage` 复用 onboarding 页面，并以独立控制器隔离“首次同意”和“只更新阶段”；新增纯领域模块负责时间线的校验、标签映射、本地时间格式化、稳定排序和幂等插入，progress 页面仅协调加载、保存与视图状态。

**Tech Stack:** 微信小程序原生 WXML/WXSS/CommonJS、微信 `wx.*` API、Node.js `node:test`、现有本机缓存 repository、`scripts/verify-miniprogram.js`。

## Global Constraints

- 不改三个缓存 key，不迁移、不复制数据；历史记录的 `stageId` 不随当前阶段变化。
- 不新增页面、原生 `tabBar`、图片图标、依赖、网络请求、云同步、单条编辑或删除。
- 读取失败不能伪装为空时间线；隐藏页面的旧响应继续由加载令牌/提交对象隔离。
- 每项执行 Red → Green → Refactor；所有命令均在 `/Users/xietian/Documents/个人/canoe/.worktrees/mvp-prototypes` 执行。

---

## Task 1: Replace Font-Dependent Bottom Navigation Glyphs

**Files:**

- Modify: `miniprogram/components/bottom-nav/bottom-nav.js`
- Modify: `miniprogram/components/bottom-nav/bottom-nav.wxml`
- Modify: `miniprogram/components/bottom-nav/bottom-nav.wxss`
- Modify: `tests/static/components.test.js`

- [ ] **Step 1: Add the failing component contract**

在 `tests/static/components.test.js` 引入 `NAV_ITEMS` 并增加：

```js
const { NAV_ITEMS } = require('../../miniprogram/components/bottom-nav/bottom-nav')

test('bottom navigation uses stable geometric icons instead of font glyphs', () => {
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/components/bottom-nav/bottom-nav.wxml'), 'utf8')
  assert.deepEqual(NAV_ITEMS, [
    { id: 'journey', label: '旅程', iconType: 'journey' },
    { id: 'square', label: '广场', iconType: 'square' },
    { id: 'groups', label: '小组', iconType: 'groups' },
    { id: 'profile', label: '我的', iconType: 'profile' }
  ])
  assert.equal(NAV_ITEMS.some((item) => Object.hasOwn(item, 'icon')), false)
  assert.doesNotMatch(source, /item\.icon\}\}/)
  for (const type of ['journey', 'square', 'groups', 'profile']) {
    assert.match(source, new RegExp(`item\\.iconType === '${type}'`))
  }
  assert.match(source, /aria-hidden="true"/)
})
```

- [ ] **Step 2: Confirm red**

Run `node --test tests/static/components.test.js`.

Expected: FAIL because the module calls unguarded `Component`, exports nothing, and uses `⌁/◌/◎/◠`.

- [ ] **Step 3: Make component data stable and import-safe**

Replace `bottom-nav.js` with:

```js
const NAV_ITEMS = Object.freeze([
  Object.freeze({ id: 'journey', label: '旅程', iconType: 'journey' }),
  Object.freeze({ id: 'square', label: '广场', iconType: 'square' }),
  Object.freeze({ id: 'groups', label: '小组', iconType: 'groups' }),
  Object.freeze({ id: 'profile', label: '我的', iconType: 'profile' })
])

function createBottomNavDefinition() {
  return {
    properties: { active: { type: String, value: 'journey' } },
    data: { items: NAV_ITEMS },
    methods: {
      onTap(event) {
        const item = event.currentTarget.dataset.item
        if (item.id === 'journey') this.triggerEvent('select', { id: item.id })
        else this.triggerEvent('future', { id: item.id, label: item.label })
      }
    }
  }
}

if (typeof Component === 'function') Component(createBottomNavDefinition())
module.exports = { NAV_ITEMS, createBottomNavDefinition }
```

- [ ] **Step 4: Replace the text glyph with four WXML geometries**

Keep the button and label, and use this icon block:

```xml
<view class="bottom-nav__icon" aria-hidden="true">
  <view wx:if="{{item.iconType === 'journey'}}" class="bottom-nav__journey">
    <view class="bottom-nav__journey-line"></view>
    <view class="bottom-nav__journey-stop bottom-nav__journey-stop--start"></view>
    <view class="bottom-nav__journey-stop bottom-nav__journey-stop--end"></view>
  </view>
  <view wx:elif="{{item.iconType === 'square'}}" class="bottom-nav__bubble"><view class="bottom-nav__bubble-tail"></view></view>
  <view wx:elif="{{item.iconType === 'groups'}}" class="bottom-nav__group">
    <view class="bottom-nav__person bottom-nav__person--back"><view class="bottom-nav__person-head"></view><view class="bottom-nav__person-body"></view></view>
    <view class="bottom-nav__person bottom-nav__person--front"><view class="bottom-nav__person-head"></view><view class="bottom-nav__person-body"></view></view>
  </view>
  <view wx:elif="{{item.iconType === 'profile'}}" class="bottom-nav__profile"><view class="bottom-nav__profile-head"></view><view class="bottom-nav__profile-body"></view></view>
</view>
```

WXSS 必须满足：图标盒固定 `44rpx × 40rpx`；路径用带两个圆点的曲线；广场用圆角气泡；小组用两个重叠头像/肩线；我的用单头像/肩线。全部边框为 `currentColor`，普通态 `#899d85`、选中态 `#54735c`，移除 icon 的 `font-size`/`line-height`。每个轮廓的最大边界不得超出图标盒。

- [ ] **Step 5: Verify and commit**

```bash
node --test tests/static/components.test.js
npm run verify
git diff --check
git add miniprogram/components/bottom-nav tests/static/components.test.js
git commit -m "Fix bottom navigation icon rendering"
```

---

## Task 2: Add a Safe Treatment Stage Edit Mode

**Files:**

- Modify: `miniprogram/pages/journey/journey.js`
- Modify: `miniprogram/pages/journey/journey.wxml`
- Modify: `miniprogram/pages/journey/journey.wxss`
- Modify: `miniprogram/pages/onboarding/onboarding.js`
- Modify: `miniprogram/pages/onboarding/onboarding.wxml`
- Modify: `miniprogram/pages/onboarding/onboarding.wxss`
- Modify: `tests/pages/journey-page.test.js`
- Modify: `tests/static/onboarding-copy.test.js`

- [ ] **Step 1: Add failing navigation and controller tests**

Import `EDIT_STAGE_ROUTE`, `createJourneyPageDefinition`, and `createStageEditController`, then add:

```js
test('journey opens onboarding in isolated stage edit mode', () => {
  const routes = []
  const definition = createJourneyPageDefinition({ navigateTo: (options) => routes.push(options.url) })
  definition.onEditStage.call({})
  assert.equal(EDIT_STAGE_ROUTE, '/pages/onboarding/onboarding?mode=edit-stage')
  assert.deepEqual(routes, [EDIT_STAGE_ROUTE])
})

test('stage edit loads a complete profile and saves only the new stage', async () => {
  const calls = []
  const routes = []
  const controller = createStageEditController({
    repository: {
      getProfile: () => successfulProfile('surgery-recovery', true),
      saveConsent: async () => { calls.push('consent'); return { ok: true, data: null } },
      saveStage: async (stageId) => { calls.push(['stage', stageId]); return { ok: true, data: { stageId } } }
    },
    reLaunch: (options) => routes.push(options.url)
  })
  assert.deepEqual(await controller.load(), { ok: true, data: { fallbackToOnboarding: false, stageId: 'surgery-recovery' } })
  assert.equal((await controller.save('follow-up-life')).ok, true)
  assert.deepEqual(calls, [['stage', 'follow-up-life']])
  assert.deepEqual(routes, ['/pages/journey/journey'])
})

test('stage edit falls back for incomplete profiles and rejects invalid stages', async () => {
  const calls = []
  const controller = createStageEditController({
    repository: {
      getProfile: () => successfulProfile('surgery-recovery', false),
      saveStage: async () => { calls.push('stage'); return { ok: true, data: null } }
    }
  })
  assert.deepEqual(await controller.load(), { ok: true, data: { fallbackToOnboarding: true } })
  assert.equal((await controller.save('made-up')).error.code, 'INVALID_STAGE')
  assert.deepEqual(calls, [])
})
```

Add a static test that requires `pageMode === 'edit-stage'`, copy “重新选择治疗阶段”, `onCancelStageEdit`, `onSaveStageEdit`, and a separate `pageMode === 'onboarding'` block.

- [ ] **Step 2: Confirm red**

Run `node --test tests/pages/journey-page.test.js tests/static/onboarding-copy.test.js`.

- [ ] **Step 3: Refactor journey into an import-safe page factory**

Add the route constant, wrap the complete existing page object in `createJourneyPageDefinition(options)`, and inject only the two dependencies that tests need. The exact new expressions are:

```js
const EDIT_STAGE_ROUTE = `${ONBOARDING_ROUTE}?mode=edit-stage`
const getRepository = options && typeof options.getRepository === 'function' ? options.getRepository : getJourneyRepository
const navigateTo = options && typeof options.navigateTo === 'function' ? options.navigateTo : (value) => callWx('navigateTo', value)
onEditStage() { navigateTo({ url: EDIT_STAGE_ROUTE }) }
```

The returned object must retain exactly these existing keys: `data`, `onShow`, `onHide`, `onUnload`, `loadJourney`, `onRetry`, `openStage`, `onStageSelect`, `onViewCurrentStage`, `onRecordProgress`, `onOpenCompanion`, and `onFuture`; change only `getJourneyRepository()` to `getRepository()`, then add `onEditStage`. Register with `if (typeof Page === 'function') Page(createJourneyPageDefinition())`, and export both new symbols. Add “重新选择治疗阶段” below the current-stage primary button and style it as a full-width sage outline button.

- [ ] **Step 4: Implement the isolated edit controller**

Add and export:

```js
function createStageEditController(options) {
  const repository = options && options.repository
  const reLaunch = options && typeof options.reLaunch === 'function' ? options.reLaunch : null
  return {
    async load() {
      const result = await invoke(repository, 'getProfile', [], 'PROFILE_READ_FAILED', '暂时没能读取你的旅程，请重新加载。')
      if (!result.ok) return result
      if (!profileCanEnterJourney(result.data)) return { ok: true, data: { fallbackToOnboarding: true } }
      return { ok: true, data: { fallbackToOnboarding: false, stageId: result.data.stageId } }
    },
    async save(stageId) {
      if (!isCanonicalStageId(stageId)) return failure('INVALID_STAGE', '请选择有效的治疗阶段。')
      const result = await invoke(repository, 'saveStage', [stageId], 'STAGE_SAVE_FAILED', '暂时没有保存成功，请再试一次。')
      if (!result.ok) return result
      try {
        if (reLaunch) reLaunch({ url: JOURNEY_ROUTE })
        return success(null)
      } catch (error) {
        return failure('NAVIGATION_FAILED', '已保存你的选择，请重新打开页面继续。')
      }
    }
  }
}
```

- [ ] **Step 5: Implement page mode and isolated template**

Add `pageMode: 'onboarding'`. `onLoad(options)` calls `loadStageEdit()` only for `mode=edit-stage`; otherwise retains `loadExistingProfile()`. `loadStageEdit()` must:

1. use the existing load token;
2. show the controlled load error on repository failure;
3. fall back to `pageMode: 'onboarding'` and `createOnboardingState()` for incomplete consent/profile;
4. initialize step 2/current stage using `setStep`, `setConsent`, and `selectStage` for a valid profile.

`onSaveStageEdit()` validates and calls only `createStageEditController().save(stageId)`; `onCancelStageEdit()` reLaunches journey without writing. Clear-data success resets `pageMode` to ordinary onboarding. Edit-mode markup contains the shared `stage-path`, copy explaining historical records do not change, and buttons “返回旅程”/“保存新阶段”; it must not contain `privacy-card`, step 1, or step 3.

- [ ] **Step 6: Verify and commit**

```bash
node --test tests/pages/journey-page.test.js tests/static/onboarding-copy.test.js tests/domain/onboarding-state.test.js tests/repositories/local-journey-repository.test.js
npm run verify
git diff --check
git add miniprogram/pages/journey miniprogram/pages/onboarding tests/pages/journey-page.test.js tests/static/onboarding-copy.test.js
git commit -m "Add treatment stage reselection flow"
```

---

## Task 3: Build the Pure Private Progress Timeline Domain

**Files:**

- Create: `miniprogram/domain/progress-timeline.js`
- Create: `tests/domain/progress-timeline.test.js`

- [ ] **Step 1: Write the failing transformation tests**

Create `tests/domain/progress-timeline.test.js`:

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const { buildProgressTimeline, insertProgressTimelineRecord } = require('../../miniprogram/domain/progress-timeline')

function localTimestamp(year, monthIndex, day, hour, minute) {
  return new Date(year, monthIndex, day, hour, minute, 0, 0).getTime()
}

function record(overrides = {}) {
  return Object.assign({ id: '100-1', createdAt: 100, stageId: 'surgery-recovery', moodId: 'calm', note: '', visibility: 'private' }, overrides)
}

test('timeline filters invalid/non-private records, maps labels, and sorts newest first', () => {
  const olderAt = localTimestamp(2026, 6, 31, 8, 5)
  const newerAt = localTimestamp(2026, 7, 1, 9, 7)
  const timeline = buildProgressTimeline([
    record({ id: `${olderAt}-1`, createdAt: olderAt, note: '慢慢走' }),
    record({ id: `${newerAt}-2`, createdAt: newerAt, stageId: 'follow-up-life', moodId: 'worried', note: '今天复查' }),
    record({ id: `${newerAt}-3`, createdAt: newerAt, visibility: 'public' }),
    record({ id: `${newerAt}-4`, createdAt: newerAt, stageId: 'unknown' })
  ])
  assert.deepEqual(timeline.map((item) => item.id), [`${newerAt}-2`, `${olderAt}-1`])
  assert.deepEqual(timeline[0], {
    id: `${newerAt}-2`, createdAt: newerAt, dateLabel: '2026年8月1日', timeLabel: '09:07',
    stageId: 'follow-up-life', stageLabel: '随访生活', moodId: 'worried', moodLabel: '有点担心', note: '今天复查'
  })
})

test('timeline uses descending id for equal timestamps and preserves complete notes', () => {
  const createdAt = localTimestamp(2026, 7, 1, 9, 7)
  const note = '🙂'.repeat(200)
  const timeline = buildProgressTimeline([
    record({ id: `${createdAt}-1`, createdAt, note }),
    record({ id: `${createdAt}-2`, createdAt }),
    record({ id: '-1-3', createdAt: -1 }),
    record({ id: '1.5-4', createdAt: 1.5 })
  ])
  assert.deepEqual(timeline.map((item) => item.id), [`${createdAt}-2`, `${createdAt}-1`])
  assert.equal(timeline[1].note, note)
})

test('inserting a saved record is ordered and idempotent', () => {
  const initial = buildProgressTimeline([record({ id: '100-1', createdAt: 100 })])
  const saved = record({ id: '200-2', createdAt: 200, moodId: 'tired', note: '保存成功' })
  const inserted = insertProgressTimelineRecord(initial, saved)
  assert.deepEqual(inserted.map((item) => item.id), ['200-2', '100-1'])
  assert.deepEqual(insertProgressTimelineRecord(inserted, saved), inserted)
})
```

- [ ] **Step 2: Confirm red**

Run `node --test tests/domain/progress-timeline.test.js`; expect `MODULE_NOT_FOUND`.

- [ ] **Step 3: Implement the pure domain module**

Create `miniprogram/domain/progress-timeline.js`:

```js
const { STAGES } = require('./stages')
const { MOODS } = require('./moods')
const { validateJourneyRecord } = require('./journey-record')

function pad2(value) { return String(value).padStart(2, '0') }

function compareTimelineItems(left, right) {
  if (left.createdAt !== right.createdAt) return right.createdAt - left.createdAt
  return right.id.localeCompare(left.id)
}

function toProgressTimelineItem(record) {
  if (!record || record.visibility !== 'private') return null
  if (!Number.isSafeInteger(record.createdAt) || record.createdAt < 0) return null
  if (typeof record.id !== 'string' || !record.id || !validateJourneyRecord(record).ok) return null
  const stage = STAGES.find((item) => item.id === record.stageId)
  const mood = MOODS.find((item) => item.id === record.moodId)
  if (!stage || !mood) return null
  const date = new Date(record.createdAt)
  if (!Number.isFinite(date.getTime())) return null
  return {
    id: record.id,
    createdAt: record.createdAt,
    dateLabel: `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`,
    timeLabel: `${pad2(date.getHours())}:${pad2(date.getMinutes())}`,
    stageId: stage.id,
    stageLabel: stage.label,
    moodId: mood.id,
    moodLabel: mood.label,
    note: record.note
  }
}

function buildProgressTimeline(records) {
  if (!Array.isArray(records)) return []
  return records.map(toProgressTimelineItem).filter(Boolean).sort(compareTimelineItems)
}

function insertProgressTimelineRecord(timeline, record) {
  const item = toProgressTimelineItem(record)
  const current = Array.isArray(timeline) ? timeline : []
  if (!item || current.some((entry) => entry.id === item.id)) return current.slice()
  return current.concat(item).sort(compareTimelineItems)
}

module.exports = { buildProgressTimeline, compareTimelineItems, insertProgressTimelineRecord, toProgressTimelineItem }
```

Use local `Date` getters, never `toISOString()`, so labels match the device timezone.

- [ ] **Step 4: Verify and commit**

```bash
node --test tests/domain/progress-timeline.test.js tests/domain/journey-record.test.js
node --check miniprogram/domain/progress-timeline.js
git diff --check
git add miniprogram/domain/progress-timeline.js tests/domain/progress-timeline.test.js
git commit -m "Add private progress timeline domain"
```

---

## Task 4: Integrate the Timeline and Stay on the Record Page

**Files:**

- Modify: `miniprogram/pages/progress/progress.js`
- Modify: `miniprogram/pages/progress/progress.wxml`
- Modify: `miniprogram/pages/progress/progress.wxss`
- Modify: `tests/static/progress-companion.test.js`

- [ ] **Step 1: Expand fixtures and add failing load tests**

Add this default to `repositoryWith()`:

```js
listJourneyRecords: async () => ({ ok: true, data: [] }),
```

Import `buildProgressTimeline`. Change the valid-load assertion to include `timeline: buildProgressTimeline([record])`. Add:

```js
test('progress treats record read failure as an error instead of an empty timeline', async () => {
  const controller = createProgressController({
    repository: repositoryWith({ listJourneyRecords: async () => ({ ok: false, error: { message: 'read failed' } }) })
  })
  const result = await controller.load()
  assert.equal(result.ok, false)
  assert.equal(result.error.message, '暂时没能读取你的记录，请重新加载。')
})
```

- [ ] **Step 2: Replace old auto-return tests with the new save contract**

Add:

```js
test('progress save stays, inserts once, and resets only mood and note', async () => {
  const routes = []
  const saved = { id: '200-2', createdAt: 200, stageId: 'surgery-recovery', moodId: 'calm', note: '今天的一小步', visibility: 'private' }
  const definition = createProgressPageDefinition({
    createOperationId: () => 'op_abcdefghijklmnop',
    getRepository: () => repositoryWith({ addJourneyRecord: async () => ({ ok: true, data: saved }) }),
    returnToJourney: () => routes.push('return')
  })
  const page = {
    _visible: true,
    data: Object.assign({}, definition.data, { viewState: 'ready', form: { stageId: 'surgery-recovery', moodId: 'calm', note: '今天的一小步' } }),
    setData(patch) { Object.assign(this.data, patch) }
  }
  await definition.onSave.call(page)
  assert.deepEqual(routes, [])
  assert.deepEqual(page.data.form, { stageId: 'surgery-recovery', moodId: '', note: '' })
  assert.equal(page.data.noteCount, 0)
  assert.equal(page.data.saveNotice, '已保存到本机')
  assert.deepEqual(page.data.timeline.map((item) => item.id), ['200-2'])
  assert.equal(page._submission, null)
})

test('progress returns only from the explicit action', () => {
  const calls = []
  const definition = createProgressPageDefinition({ returnToJourney: () => calls.push('return') })
  definition.onReturnToJourney.call({})
  assert.deepEqual(calls, ['return'])
})
```

Update the existing hide/show test to assert no `return`, exactly one saved ID, and no duplicate after load plus settlement. Retain all partial-save/retry operation-ID assertions.

- [ ] **Step 3: Add the failing markup test**

```js
test('progress renders the complete timeline between save and privacy controls', () => {
  const source = fs.readFileSync(progressPage, 'utf8')
  const saveIndex = source.indexOf('bindtap="onSave"')
  const timelineIndex = source.indexOf('我的小步时间线')
  const privacyIndex = source.indexOf('本机数据与隐私')
  assert.ok(saveIndex >= 0 && timelineIndex > saveIndex && privacyIndex > timelineIndex)
  assert.match(source, /wx:for="\{\{timeline\}\}"/)
  for (const field of ['dateLabel', 'timeLabel', 'stageLabel', 'moodLabel']) assert.match(source, new RegExp(`item\\.${field}`))
  assert.match(source, /item\.note \|\| '你为自己留下一次安静的记录。'/)
  assert.match(source, /bindtap="onReturnToJourney"/)
})
```

Run `node --test tests/static/progress-companion.test.js`; confirm failure from missing timeline data/markup and old navigation behavior.

- [ ] **Step 4: Load complete records in the controller**

Import `buildProgressTimeline` and `insertProgressTimelineRecord`. After validating the profile, call:

```js
const recordsResult = await invoke(repository, 'listJourneyRecords', [], '暂时没能读取你的记录，请重新加载。')
if (!recordsResult.ok) return recordsResult
return {
  ok: true,
  data: {
    redirectToOnboarding: false,
    stageId: result.data.stageId,
    timeline: buildProgressTimeline(recordsResult.data)
  }
}
```

Add `timeline: []` and `saveNotice: ''` to page data. `loadProgress()` sets `timeline: result.data.timeline`; it must keep the existing `_formDirty` form-preservation behavior.

- [ ] **Step 5: Handle successful saves locally and idempotently**

Replace successful `surfaceSettlement()` navigation with:

```js
if (submission.result.ok) {
  if (submission.handled) return
  submission.handled = true
  const stageId = page.data.form.stageId
  page.setData({
    isSaving: false,
    inlineError: '',
    saveDetail: '',
    saveNotice: '已保存到本机',
    timeline: insertProgressTimelineRecord(page.data.timeline, submission.result.data),
    form: { stageId, moodId: '', note: '' },
    noteCount: 0
  })
  page._formDirty = true
  page._submission = null
  return
}
```

The `true` form-dirty state is intentional: a concurrent `onShow()` load must not overwrite the freshly reset form. Each edit handler clears `saveNotice`; the failure branch also clears it. Add `onReturnToJourney() { navigateToJourney() }`. Clearing `_submission` guarantees the next save receives a new operation ID, while a failed submission retains the old one for safe retry.

- [ ] **Step 6: Render the full timeline**

Insert after save and before privacy controls:

```xml
<text wx:if="{{saveNotice}}" class="progress__save-notice" role="status">{{saveNotice}}</text>
<button class="progress__return" bindtap="onReturnToJourney">返回我的旅程</button>
<view class="progress__timeline-card">
  <text class="progress__section-title">我的小步时间线</text>
  <text class="progress__timeline-note">以下内容只保存在当前设备</text>
  <view wx:if="{{timeline.length}}" class="progress__timeline">
    <view wx:for="{{timeline}}" wx:key="id" class="progress__timeline-item">
      <view class="progress__timeline-rail"><view class="progress__timeline-dot"></view><view wx:if="{{index < timeline.length - 1}}" class="progress__timeline-line"></view></view>
      <view class="progress__timeline-content">
        <text class="progress__timeline-date">{{item.dateLabel}} · {{item.timeLabel}}</text>
        <view class="progress__timeline-tags"><text class="progress__timeline-tag">{{item.stageLabel}}</text><text class="progress__timeline-tag progress__timeline-tag--mood">{{item.moodLabel}}</text></view>
        <text class="progress__timeline-copy">{{item.note || '你为自己留下一次安静的记录。'}}</text>
      </view>
    </view>
  </view>
  <text wx:else class="progress__timeline-empty">还没有记录也没关系，想说的时候再写下第一句。</text>
</view>
```

WXSS adds a warm card, lavender timeline dot/connector, sage and lavender pill tags, full-width sage outline return button, and `overflow-wrap: anywhere` for the complete 200-character note. No fixed height or truncation rule is permitted on the list or note.

- [ ] **Step 7: Verify lifecycle, retry, clear, and timeline behavior; commit**

```bash
node --test tests/static/progress-companion.test.js tests/domain/progress-timeline.test.js tests/repositories/local-journey-repository.test.js
npm test
npm run verify
git diff --check
git add miniprogram/pages/progress tests/static/progress-companion.test.js
git commit -m "Show complete private progress timeline"
```

---

## Task 5: Documentation, Full Verification, and WeChat DevTools Acceptance

**Files:**

- Modify: `README.md`
- Modify: `docs/testing/journey-vertical-slice-checklist.md`
- Modify only if a verified invariant requires it: `scripts/verify-miniprogram.js`

- [ ] **Step 1: Update MVP documentation**

Document that navigation uses font-independent geometry, journey can reselect the current stage without rewriting history, and progress shows the complete local timeline while remaining on the page after save. Do not describe future square/groups/profile functionality as open.

- [ ] **Step 2: Add exact DevTools acceptance cases**

```md
## 导航、阶段重选与时间线

- [ ] 四个图标在模拟器 100% 缩放下轮廓清楚、尺寸一致，无替代方框或基线漂移。
- [ ] “重新选择治疗阶段”直接显示八阶段导览，不显示隐私同意卡。
- [ ] “返回旅程”不改阶段；保存新阶段后首页立即更新，历史记录仍显示原阶段。
- [ ] 无记录时显示温和空状态。
- [ ] 连续保存两条后仍停留记录页，时间线完整、最新在上，阶段保留，感受/留言清空。
- [ ] 空留言显示默认句；200 个 Unicode 字符完整显示且不溢出卡片。
- [ ] 清除本机数据后重新进入引导，时间线为空。
```

- [ ] **Step 3: Run the full automated gate**

```bash
npm test
npm run verify
find miniprogram scripts tests -name '*.js' -print0 | xargs -0 -n1 node --check
git diff --check
git status --short
```

Expected: test count exceeds the previous 107; verifier still reports 5 pages, 5 components, 3 PNG assets and 16 prototypes; JS syntax and whitespace checks pass.

- [ ] **Step 4: Run WeChat DevTools acceptance**

Use the existing acceptance/tourist project copy if the real AppID session is expired. Capture outside the package: journey with four crisp icons/edit button; edit mode with no consent card; progress after two saves with newest-first timeline and “已保存到本机”. If clipping appears, change only WXML/WXSS, rerun all gates, and repeat the affected case.

- [ ] **Step 5: Commit docs, review scope, and push the draft PR branch**

```bash
git add README.md docs/testing/journey-vertical-slice-checklist.md
git commit -m "Document journey usability acceptance"
git status --short
git log --oneline --decorate -8
git diff origin/agent/mvp-prototypes...HEAD --stat
git diff origin/agent/mvp-prototypes...HEAD --check
git push origin agent/mvp-prototypes
```

Do not add local AppID config, DevTools cache, tourist copies, or screenshots inside `miniprogram/`.

---

## Final Review Checklist

- [ ] No Unicode navigation glyph remains; future items still emit `future`, journey emits `select`.
- [ ] Ordinary onboarding still requires current-version consent; edit mode cannot bypass it or write consent.
- [ ] Stage reselection leaves every historical record unchanged.
- [ ] Timeline shows every valid private record with complete note and device-local time.
- [ ] Equal timestamps sort deterministically; save insertion is idempotent.
- [ ] Successful save stays, preserves stage, clears mood/note, and uses a new operation ID next time.
- [ ] Failed/partial save preserves form and retry operation ID.
- [ ] Explicit return, bottom nav, clear-data, and lifecycle cancellation still work.
- [ ] Full tests, verifier, syntax, whitespace, DevTools acceptance, and draft PR push pass.
