# 日常关注观察卡日期选择器 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让轻量观察卡在真机上默认显示设备当天日期，并通过微信原生日期选择器修改日期。

**Architecture:** 保留 `AwarenessObservationV1.observedAt` 字符串字段和现有仓库校验，只在页面层替换输入控件。页面定义允许注入本地日期函数以稳定测试，原生 `picker` 事件只更新观察卡草稿，不新增存储或依赖。

**Tech Stack:** 微信小程序原生 JavaScript、WXML、WXSS、Node.js `node:test`、微信开发者工具 CLI。

## Global Constraints

- 新建观察卡和保存成功后的空白表单默认使用设备本地当天日期，格式为 `YYYY-MM-DD`。
- 编辑已有观察卡时保留原日期。
- 不限制过去或未来日期。
- 不修改观察卡 schema、存储键、医学内容或隐私边界。
- 不引入第三方日期库、自定义日历、网络请求或系统权限。

---

## File Structure

- Modify `miniprogram/subpackages/breast-awareness/pages/home/home.js`: 日期函数注入、日期选择事件和保存后重置。
- Modify `miniprogram/subpackages/breast-awareness/pages/home/home.wxml`: 普通日期输入替换为微信原生日期选择器。
- Modify `tests/pages/breast-awareness-page.test.js`: 默认日期、有效/无效事件、编辑保留、保存重置和 WXML 结构回归。

### Task 1: 页面日期状态与原生选择器

**Files:**
- Modify: `miniprogram/subpackages/breast-awareness/pages/home/home.js`
- Modify: `miniprogram/subpackages/breast-awareness/pages/home/home.wxml`
- Test: `tests/pages/breast-awareness-page.test.js`

**Interfaces:**
- Consumes: `createBreastAwarenessPageDefinition(options)`，新增可选 `options.getLocalDate(): string` 测试注入。
- Produces: `onObservationDateChange(event)`，从 `event.detail.value` 接收 `YYYY-MM-DD` 并更新 `observationDraft.observedAt`。

- [ ] **Step 1: 写默认日期与事件的失败测试**

在 `tests/pages/breast-awareness-page.test.js` 增加：

```js
test('new awareness observation defaults to the injected local date', () => {
  const definition = createBreastAwarenessPageDefinition({ getLocalDate: () => '2026-08-09' })
  assert.equal(definition.data.observationDraft.observedAt, '2026-08-09')
})

test('native date selection updates only a valid observation date', () => {
  const definition = createBreastAwarenessPageDefinition({ getLocalDate: () => '2026-08-09' })
  const page = {
    data: structuredClone(definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }
  definition.onObservationDateChange.call(page, { detail: { value: '2026-08-12' } })
  assert.equal(page.data.observationDraft.observedAt, '2026-08-12')
  definition.onObservationDateChange.call(page, { detail: { value: '' } })
  assert.equal(page.data.observationDraft.observedAt, '2026-08-12')
})
```

- [ ] **Step 2: 运行页面测试确认 RED**

Run: `node --test tests/pages/breast-awareness-page.test.js`

Expected: FAIL，因为页面尚未支持 `getLocalDate`，也没有 `onObservationDateChange`。

- [ ] **Step 3: 注入本地日期并实现选择事件**

在 `createBreastAwarenessPageDefinition(options = {})` 内定义：

```js
const getLocalDate = typeof options.getLocalDate === 'function' ? options.getLocalDate : localDate
```

初始草稿和保存成功后的重置均调用 `getLocalDate()`；日期事件只接受完整格式：

```js
onObservationDateChange(event) {
  const value = event && event.detail && event.detail.value
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return
  this.setData({
    observationDraft: Object.assign({}, this.data.observationDraft, { observedAt: value })
  })
}
```

同时将 `onDraftField` 的白名单收窄为仅 `note`。

- [ ] **Step 4: 将 WXML 日期输入改为原生 picker**

替换日期 `<input>`：

```xml
<picker mode="date" value="{{observationDraft.observedAt}}" bindchange="onObservationDateChange">
  <view class="awareness__picker">观察日期：{{observationDraft.observedAt}}</view>
</picker>
```

该控件仍位于 `wx:if="{{!isReadOnly}}"` 内，因此只读模式不会出现编辑入口。

- [ ] **Step 5: 补充编辑、重置和模板结构回归测试**

增加断言：

```js
assert.match(wxml, /<picker mode="date" value="\{\{observationDraft\.observedAt\}\}" bindchange="onObservationDateChange">/)
assert.doesNotMatch(wxml, /data-field="observedAt"/)
```

复用页面上下文调用 `onEditObservation`，确认旧卡日期保持不变；调用成功保存路径并注入新的 `getLocalDate()` 返回值，确认空白表单恢复当天日期。

- [ ] **Step 6: 运行聚焦测试确认 GREEN**

Run: `node --test tests/pages/breast-awareness-page.test.js`

Expected: PASS，页面日期相关及既有导航测试全部通过。

- [ ] **Step 7: 提交页面改动**

```bash
git add miniprogram/subpackages/breast-awareness/pages/home/home.js \
  miniprogram/subpackages/breast-awareness/pages/home/home.wxml \
  tests/pages/breast-awareness-page.test.js
git commit -m "fix: use native picker for awareness observation dates"
```

### Task 2: 发布与真机预览验证

**Files:**
- No product file changes expected.

**Interfaces:**
- Consumes: Task 1 committed page behavior。
- Produces: 可扫描预览码和微信开发者工具编译证据。

- [ ] **Step 1: 运行全量测试和发布校验**

Run:

```bash
npm test
npm run verify
git diff --check
```

Expected: 全部退出 0，`RESULT=PASS`。

- [ ] **Step 2: 在微信开发者工具中打开并生成预览**

Run:

```bash
/Applications/wechatwebdevtools.app/Contents/MacOS/cli open --project "$PWD" --port 44663
/Applications/wechatwebdevtools.app/Contents/MacOS/cli preview --project "$PWD" \
  --qr-output /tmp/canoe-awareness-date-picker-preview.png \
  --info-output /tmp/canoe-awareness-date-picker-preview.json \
  --port 44663
```

Expected: `✔ open`、`✔ preview`，并生成预览码；不上传版本。

- [ ] **Step 3: 检查分支状态**

Run:

```bash
git status --short
git log -3 --oneline
```

Expected: 仅保留微信开发者工具产生的既有 `project.config.json` 本地改动；日期控件代码已经提交。
