# 治疗方案引导区对齐 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 让治疗方案向导顶部的小舟引导在窄屏和大字号下保持对称、对齐且可读。

**Architecture:** 仅调整页面 WXSS 布局；WXML 保持现有宠物、气泡和按钮顺序。以 CSS Grid 管理固定宠物列和自适应引导列，窄屏切换为单列。

**Tech Stack:** 微信小程序 WXML/WXSS、Node.js 内置 `node:test`、微信开发者工具。

## Global Constraints

- 保留现有 `pet-speech-bubble` 的显示、关闭与减少动态接口。
- 保留 `--touch-target` 和现有 `bindtap="onShowExplanation"` 行为。
- 不触碰治疗日期数据、记录、宠物文案或医疗提示。

---

### Task 1: 引导区响应式布局

**Files:**
- Modify: `miniprogram/pages/treatment-plan-editor/treatment-plan-editor.wxss`
- Modify: `tests/pages/treatment-plan-editor-page.test.js`

**Interfaces:**
- Consumes: `treatment-plan-editor__pet-row`、`treatment-plan-editor__explain` 和既有 `pet-speech-bubble` WXML 节点。
- Produces: 两列宽屏、单列窄屏的引导区样式；按钮文字在容器内居中。

- [ ] **Step 1: Write the failing test**

```js
assert.match(wxss, /treatment-plan-editor__pet-row\s*\{[^}]*display:\s*grid[^}]*grid-template-columns:\s*150rpx\s+minmax\(0,\s*1fr\)/s)
assert.match(wxss, /treatment-plan-editor__explain\s*\{[^}]*width:\s*100%[^}]*text-align:\s*center[^}]*justify-content:\s*center/s)
assert.match(wxss, /@media \(max-width:\s*360px\)[\s\S]*grid-template-columns:\s*1fr/)
```

- [ ] **Step 2: Run the focused test to verify it fails**

Run: `node --test tests/pages/treatment-plan-editor-page.test.js`

Expected: FAIL because the current pet row uses a wrapping flex layout rather than the required grid.

- [ ] **Step 3: Write the minimal WXSS implementation**

```css
.treatment-plan-editor__pet-row { display: grid; grid-template-columns: 150rpx minmax(0, 1fr); align-items: center; }
.treatment-plan-editor__explain { width: 100%; display: flex; align-items: center; justify-content: center; text-align: center; }
@media (max-width: 360px) { .treatment-plan-editor__pet-row { grid-template-columns: 1fr; } }
```

- [ ] **Step 4: Run focused and full verification**

Run: `node --test tests/pages/treatment-plan-editor-page.test.js && npm test && npm run verify`

Expected: all tests pass and the package verifier prints `RESULT=PASS`.

- [ ] **Step 5: Compile and commit**

Run: `/Applications/wechatwebdevtools.app/Contents/MacOS/cli open --project '/Users/xietian/Documents/protection/canoe/.worktrees/pet-bubble-fix' --disable-gpu --lang zh`

Expected: AppService reloads with no `SyntaxError`, `ReferenceError` or `TypeError`; commit the verified WXSS, test and OpenSpec task update.
