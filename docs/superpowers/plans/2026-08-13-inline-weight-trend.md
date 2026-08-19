# 体重录入页内嵌趋势 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在体重录入页展示截至所选日期的近 7 天水彩叶芽折线趋势，并在新增或同日更新成功后立即刷新。

**Architecture:** 现有 wellness repository 与趋势领域函数继续作为唯一数据源；Canvas 选择、缩放和绘制被抽取为 wellness 子包共享模块，录入页与完整趋势页共同调用。录入页先更新完整文字明细，再绘图，并使用请求序号防止旧日期请求覆盖新选择。

**Tech Stack:** 原生微信小程序 JavaScript/WXML/WXSS、Canvas 2D、CommonJS、Node.js `node:test`、OpenSpec、微信开发者工具 CLI。

## Global Constraints

- 单位文案固定为“公斤（kg）”和“斤（500g）”；内部继续以 kg 保存，`1 斤 = 0.5 kg`。
- 内嵌窗口固定为截至 `selectedDate` 的 7 个设备本地自然日；完整趋势页继续支持今天结束的 7/30 天。
- 缺失日期显示“未记录”，不得补零、插值、前向填充或跨缺失日期连接折线/面积。
- 不使用 K 线、BMI、目标值、推荐范围、风险颜色或医学判断。
- Canvas 失败时仍显示完整 7 行文字明细和重试入口。
- 分享不得包含体重、趋势、日期明细、记录 ID 或单位偏好。
- 新代码留在 wellness 子包，不引入依赖或位图；标准/大字/特大字和 390/320 px 均可操作。
- 不触碰或暂存现有用户改动 `project.config.json`。

---

### Task 1: 抽取共享 wellness Canvas 渲染器

**Files:**
- Create: `miniprogram/subpackages/wellness/services/wellness-chart-canvas.js`
- Create: `tests/services/wellness-chart-canvas.test.js`
- Modify: `miniprogram/subpackages/wellness/pages/trends/trends.js`
- Test: `tests/pages/wellness-trends-page.test.js`

**Interfaces:**
- Consumes: `buildSleepBarGeometry()` and `buildWeightLineGeometry()`.
- Produces: `selectWellnessCanvas(canvasId)`, `drawSleepTrendCanvas(result, series)`, `drawWeightTrendCanvas(result, series, { highlightedDate })`, and `groupContiguousWeightPoints(points)`.

- [ ] **Step 1: Write the failing renderer tests**

Create a recording 2D context and assert:

```js
assert.deepEqual(
  groupContiguousWeightPoints([{ index: 0 }, { index: 2 }, { index: 3 }]).map((g) => g.map((p) => p.index)),
  [[0], [2, 3]]
)
const geometry = drawWeightTrendCanvas(canvas.result, [
  { localDate: '2026-08-11', state: 'recorded', value: 60 },
  { localDate: '2026-08-12', state: 'missing', value: null },
  { localDate: '2026-08-13', state: 'recorded', value: 60.5 }
], { highlightedDate: '2026-08-13' })
assert.equal(canvas.node.width, 600) // logical 300 × pixelRatio 2
assert.equal(geometry.lineSegments.length, 0)
assert.equal(geometry.points.filter((point) => point.highlighted).length, 1)
assert.throws(() => drawWeightTrendCanvas(noContextCanvas, []), /Canvas unavailable/)
```

- [ ] **Step 2: Run RED**

Run `node --test tests/services/wellness-chart-canvas.test.js`.

Expected: FAIL because `wellness-chart-canvas.js` does not exist.

- [ ] **Step 3: Implement the minimal shared module**

Use these exact exports:

```js
module.exports = {
  drawSleepTrendCanvas,
  drawWeightTrendCanvas,
  groupContiguousWeightPoints,
  selectWellnessCanvas
}
```

The Canvas surface helper validates `getContext('2d')`, sets physical width/height by `pixelRatio`, scales once, and retains logical geometry. Use guide `#e7e0eb`, area `rgba(182,166,205,.16)`, line `#8879a4`, leaf `#8fa184`, highlight `#e1bd70`. Each fill path receives exactly one contiguous point group.

- [ ] **Step 4: Migrate the full trends page and run GREEN**

Replace its local selector/surface/draw functions with:

```js
const {
  drawSleepTrendCanvas,
  drawWeightTrendCanvas,
  selectWellnessCanvas
} = require('../../services/wellness-chart-canvas')
```

Preserve injected `options.selectCanvas`, `CHART_FAILURE_NOTICE`, 7/30 behavior, and fallback. Run:

```bash
node --test tests/services/wellness-chart-canvas.test.js tests/domain/wellness-trend.test.js tests/pages/wellness-trends-page.test.js
```

Expected: PASS.

- [ ] **Step 5: Track and commit**

Mark OpenSpec 1.1–1.3 complete, run `git diff --check`, stage only Task 1 files plus `tasks.md`, and commit `refactor: share wellness trend canvas`.

---

### Task 2: 实现所选日期 7 天数据控制器和请求排序

**Files:**
- Modify: `miniprogram/subpackages/wellness/pages/record/record.js`
- Modify: `tests/pages/wellness-record-page.test.js`

**Interfaces:**
- Produces: `createInlineWeightTrendController({ wellnessRepository }).load({ endDate, unit })` returning `{ endDate, unit, series, details, isEmpty }` in the existing Result envelope.
- Produces: `refreshInlineWeightTrend({ highlightedDate = '' })` with stale-request suppression.

- [ ] **Step 1: Write selected-date RED tests**

Add these exact helpers, then use one Aug 5 record:

```js
function storedWeight(localDate, valueKg) {
  const measuredAt = new Date(`${localDate}T09:00:00`).getTime()
  return {
    schemaVersion: 1,
    recordId: `wgt_${localDate.replaceAll('-', '')}`,
    localDate,
    measuredAt,
    valueKg,
    inputUnit: 'kg',
    createdAt: measuredAt,
    updatedAt: measuredAt
  }
}

const controller = createInlineWeightTrendController({
  wellnessRepository: {
    listWeightRecords: async () => successful([storedWeight('2026-08-05', 60)])
  }
})
const result = await controller.load({ endDate: '2026-08-05', unit: 'jin' })
assert.deepEqual(result.data.details.map((item) => item.localDate), [
  '2026-07-30', '2026-07-31', '2026-08-01', '2026-08-02',
  '2026-08-03', '2026-08-04', '2026-08-05'
])
assert.equal(result.data.details.at(-1).label, '120.0 斤')
assert.equal(result.data.details[0].label, '未记录')
```

Add a repository failure case and assert its original `STORAGE_READ_FAILED` code/message are retained.

- [ ] **Step 2: Run RED**

Run `node --test --test-name-pattern="inline trend" tests/pages/wellness-record-page.test.js`.

Expected: FAIL because `createInlineWeightTrendController` is not exported.

- [ ] **Step 3: Implement the controller**

Call `listWeightRecords()`, then:

```js
const dates = buildLocalDateWindow(endDate, 7)
const displayUnit = unit === 'jin' ? 'jin' : 'kg'
const series = buildWeightTrend(records.data, dates, displayUnit)
return success({
  endDate,
  unit: displayUnit,
  series,
  details: series.map((entry) => ({ localDate: entry.localDate, label: entry.label })),
  isEmpty: series.every((entry) => entry.state === 'missing')
})
```

The controller does not read preferences or mutate records.

- [ ] **Step 4: Add RED/GREEN race coverage**

Start Aug 12 and Aug 13 deferred loads, resolve Aug 13 first, then Aug 12. Assert final `weightTrendEndDate === '2026-08-13'` and the Aug 12 result never draws. Implement monotonically increasing `_weightTrendRequestId`; check it after load and immediately before drawing. A stale request returns `{ ok: true, data: null, stale: true }` without `setData`.

- [ ] **Step 5: Run and commit**

Run `node --test --test-name-pattern="inline trend|request" tests/pages/wellness-record-page.test.js`. Expected: PASS. Mark OpenSpec 2.1–2.3, run `git diff --check`, and commit `feat: load inline weight trend` with only `record.js`, its test, and `tasks.md`.

---

### Task 3: 集成单位文案、趋势卡和保存后即时刷新

**Files:**
- Modify: `miniprogram/subpackages/wellness/pages/record/record.js`
- Modify: `miniprogram/subpackages/wellness/pages/record/record.wxml`
- Modify: `miniprogram/subpackages/wellness/pages/record/record.wxss`
- Modify: `tests/pages/wellness-record-page.test.js`

**Interfaces:**
- Consumes Task 1 renderer and Task 2 controller.
- Produces: `drawInlineWeightTrend()`, `onRetryWeightTrend()`, and `weightTrendState`, `weightTrendEndDate`, `weightTrendUnit`, `weightTrendDetails`, `weightTrendNotice`, `canRetryWeightTrend`, `highlightedWeightDate`.

- [ ] **Step 1: Write copy, structure, and draw-order RED tests**

Assert WXML contains:

```js
assert.match(source, />公斤（kg）<\/button>/)
assert.match(source, />斤（500g）<\/button>/)
assert.match(source, /id="inlineWeightTrendCanvas"/)
assert.match(source, /wx:for="\{\{weightTrendDetails\}\}"/)
assert.match(source, /这 7 天还没有体重记录/)
assert.match(source, /bindtap="onRetryWeightTrend"/)
```

Inject `selectCanvas` and capture `page.data.weightTrendDetails` when it is called; assert all 7 rows already exist.

- [ ] **Step 2: Run RED**

Run `node --test --test-name-pattern="unit copy|inline details" tests/pages/wellness-record-page.test.js`.

Expected: FAIL because current WXML uses `kg`/`斤` and has no inline card.

- [ ] **Step 3: Add state and Canvas hooks**

Inject `selectWellnessCanvas` and `drawWeightTrendCanvas`. Initialize all seven state fields. Implement the draw result exactly as:

```js
async drawInlineWeightTrend() {
  try {
    const canvas = await selectCanvas('inlineWeightTrendCanvas')
    drawWeightCanvas(canvas, this._inlineWeightTrendSeries, {
      highlightedDate: this.data.highlightedWeightDate
    })
    this.setData({ weightTrendNotice: '', canRetryWeightTrend: false })
    return success(null)
  } catch {
    const message = '图形暂时没有显示，下面的记录明细仍可查看。'
    this.setData({ weightTrendNotice: message, canRetryWeightTrend: true })
    return failure('CHART_UNAVAILABLE', message)
  }
}
```

Refresh after weight-page load, successful date change, and unit change. Commit details before calling the Canvas selector.

- [ ] **Step 4: Add exact WXML and responsive WXSS**

Change the buttons to “公斤（kg）” and “斤（500g）”. After the action row add a weight-only card with title “近 7 天体重趋势”, `截至 {{weightTrendEndDate}}`, current unit, leaf empty state, Canvas, all 7 rows, notice, and retry.

Use normal flow: `margin-top:28rpx`, `padding:28rpx`, `border-radius:28rpx`, cream/lilac gradient, Canvas `width:100%;height:300rpx`. At `max-width:500px`, Canvas is `260rpx`; rows wrap. No trend content or control uses fixed/absolute positioning.

- [ ] **Step 5: Write save/update RED tests**

With a mutable fake repository, save a new Aug 13 value and assert the final row and renderer contain that point before `onSaveWeight()` resolves. Update Aug 13 and assert one record remains. For save-success/trend-failure assert:

```js
assert.equal(result.ok, true)
assert.equal(result.trendPending, true)
assert.match(page.data.inlineError, /体重已保存，趋势暂时没有刷新/)
assert.equal(repository.persisted.valueKg, 61)
```

- [ ] **Step 6: Implement save-aware refresh and retry**

After verified save and unit-preference handling, await:

```js
const trend = await definition.refreshInlineWeightTrend.call(this, {
  highlightedDate: this.data.selectedDate
})
const trendPending = !trend.ok
```

Return `{ ...result, preferencePending: !preference.ok, trendPending }`. Trend failure adds a warning but never changes save success. `onRetryWeightTrend()` only reads/draws and never writes.

- [ ] **Step 7: Run and commit**

Run:

```bash
node --test tests/pages/wellness-record-page.test.js tests/services/wellness-chart-canvas.test.js tests/pages/wellness-trends-page.test.js
```

Expected: PASS. Mark OpenSpec 3.1–3.3, run `git diff --check`, and commit `feat: refresh inline weight trend after save` with scoped page/test/checklist files.

---

### Task 4: 完成水彩叶芽、布局矩阵与隐私回归

**Files:**
- Modify: `miniprogram/subpackages/wellness/services/wellness-chart-canvas.js`
- Modify: `miniprogram/subpackages/wellness/pages/record/record.wxss`
- Modify: `tests/services/wellness-chart-canvas.test.js`
- Modify: `tests/pages/wellness-record-page.test.js`
- Modify: `tests/static/safety-boundaries.test.js`
- Modify: `tests/static/global-font-size-page-coverage.test.js`

- [ ] **Step 1: Write visual-semantics RED tests**

Assert one point has no line, equal values have finite padded scale, and recorded-missing-recorded has no line/shared fill. Record Canvas calls and assert no red/green direction palette:

```js
assert.equal(single.geometry.lineSegments.length, 0)
assert.ok(single.geometry.scaleMax > single.geometry.scaleMin)
assert.equal(gapped.geometry.lineSegments.length, 0)
assert.doesNotMatch(JSON.stringify(equal.context.calls), /#(?:ff0000|00ff00)|red|green/i)
```

- [ ] **Step 2: Write layout/share RED tests**

Read the actual WXML/WXSS, then run the structural layout contract with no synthetic renderer helper:

```js
const RECORD_WXML = path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/record/record.wxml')
const RECORD_WXSS = path.resolve(__dirname, '../../miniprogram/subpackages/wellness/pages/record/record.wxss')
const wxml = fs.readFileSync(RECORD_WXML, 'utf8')
const wxss = fs.readFileSync(RECORD_WXSS, 'utf8')
for (const font of ['font-size-standard', 'font-size-large', 'font-size-extra-large']) {
  assert.match(wxml, /wellness-record \{\{fontSizeClass\}\}/, font)
  for (const width of [390, 320]) {
    assert.doesNotMatch(wxss, /wellness-record__trend-(?:card|details|row)[^{]*\{[^}]*(?:position:fixed|position:absolute)/s, `${font}:${width}`)
    if (width === 320) assert.match(wxss, /@media\(max-width:500px\)[\s\S]*wellness-record__trend-canvas/)
  }
}
```

Call `onShareAppMessage` with populated trend state and assert serialized output contains none of `60`, `2026-08-13`, `wgt_`, `weightTrendDetails`, or `jin`.

- [ ] **Step 3: Finish the watercolor renderer**

Draw in this order: clear, three neutral guides, one translucent fill per contiguous group, adjacent purple lines, green leaf-bud points, selected-date warm halo/value label, sparse date labels. Use static highlight only—no keyframe, timer, `requestAnimationFrame`, or repeated redraw—so reduced-motion is satisfied without a pet-domain dependency.

- [ ] **Step 4: Run GREEN**

```bash
node --test tests/services/wellness-chart-canvas.test.js tests/pages/wellness-record-page.test.js tests/pages/wellness-trends-page.test.js tests/static/safety-boundaries.test.js tests/static/global-font-size-page-coverage.test.js tests/static/page-sharing-coverage.test.js
```

Expected: PASS with complete 7-row fallback and data-free sharing.

- [ ] **Step 5: Track and commit**

Mark OpenSpec 4.1–4.3, run `git diff --check`, and commit scoped renderer/style/tests/checklist files as `style: polish watercolor weight trend`.

---

### Task 5: 完整验证与微信开发者工具验收

**Files:**
- Create: `docs/testing/2026-08-13-inline-weight-trend-verification.md`
- Modify: `openspec/changes/embed-weight-trend-in-record-page/tasks.md`

- [ ] **Step 1: Run focused and full verification**

```bash
npm run build:sharing
node --test tests/domain/wellness-trend.test.js tests/services/wellness-chart-canvas.test.js tests/pages/wellness-record-page.test.js tests/pages/wellness-trends-page.test.js tests/static/safety-boundaries.test.js tests/static/global-font-size-page-coverage.test.js tests/static/page-sharing-coverage.test.js
npm test
openspec validate embed-weight-trend-in-record-page --strict
npm run verify
git diff --check
```

Expected: every command exits `0`, generated sharing matches sources, and every package is within budget.

- [ ] **Step 2: Open and compile the exact worktree**

```bash
'/Applications/wechatwebdevtools.app/Contents/MacOS/cli' open --project "$PWD" --disable-gpu --lang zh
```

Expected: no page registration, WXML, WXSS, Canvas, or runtime compilation error.

- [ ] **Step 3: Verify the simulator matrix**

At 390 px and 320 px verify empty state, kg save, same-date update, 斤 conversion, historical backfill, Canvas failure/retry, and standard/large/extra-large text. Do not mark a device/layout/screenshot passed unless actually observed.

- [ ] **Step 4: Record exact evidence**

Create the report with headings `Revision`, `Automated verification`, `Package bytes`, `WeChat Developer Tools`, `Observed scenarios`, and `Unverified items`. Include actual commands, pass counts, byte margins, tool/SDK version, and observations; committed evidence contains no placeholders.

- [ ] **Step 5: Complete evidenced tasks and review**

Mark OpenSpec 5.1–5.3 only when evidence exists. Run `git status --short`, `git diff --check`, and inspect the report/checklist diff. Confirm `project.config.json` remains unstaged.

- [ ] **Step 6: Commit and finish**

Commit only the report and checklist as `test: verify inline weight trend`. Then use `superpowers:verification-before-completion`, `superpowers:requesting-code-review`, and `superpowers:finishing-a-development-branch`. Do not merge, push, upload, or bump a version unless separately requested.
