# 小程序操作按钮垂直对齐实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为小程序所有操作型按钮建立统一、可回归验证的垂直居中规则，并保证大字、特大字及窄屏下多行文字自动增高且整体居中。

**Architecture:** 新增一个共享 `ui-action-button` WXSS 基类，主包与分包页面通过 `app.wxss` 使用，样式隔离组件在自身 WXSS 中显式引入。所有原生按钮被分为“居中操作按钮”和“专用内容按钮”；静态测试使用现有 WXML tokenizer 检查每个按钮必须属于其中一类，避免以后再次依赖微信原生按钮的默认行盒布局。

**Tech Stack:** 微信小程序 WXML/WXSS、Node.js `node:test`、现有 `scripts/verify-miniprogram.js` 静态解析器、微信开发者工具 CLI。

## Global Constraints

- 单行操作按钮上下左右居中。
- 大字、特大字或窄屏下文字可以自然换行，按钮自动增高，文字块整体居中。
- 操作按钮继续满足 `--touch-target` 最小触控高度。
- 文章卡、阶段卡、治疗类型卡、日历日期格等复合内容按钮保留专用布局。
- 不修改按钮文案、业务行为、颜色体系、页面网格或数据结构。
- 不使用固定高度、负 margin、文字 translate 或平台像素补偿模拟垂直居中。
- 全程保留微信开发者工具产生但不属于功能提交的 `project.config.json` 工作区改动，不得暂存或覆盖。

---

## File Structure

- Create: `miniprogram/styles/action-button.wxss` — 操作按钮共享盒模型、居中、换行和触控高度。
- Modify: `miniprogram/app.wxss` — 引入共享按钮样式供所有页面及分包页面使用。
- Modify: `scripts/verify-miniprogram.js` — 只导出现有 `tokenizeWxmlElements`，供静态契约测试复用真实 WXML 解析器。
- Create: `tests/helpers/button-alignment-assertions.js` — 读取 WXML，判定每个按钮是共享操作按钮或显式内容按钮。
- Create: `tests/static/button-alignment.test.js` — 共享样式、页面分组和全量文件覆盖测试。
- Modify: `miniprogram/components/*/*.wxml|wxss` — 对样式隔离组件中的操作按钮接入共享类。
- Modify: `miniprogram/pages/**/*.wxml|wxss` — 为主包操作按钮增加语义类，并去掉与自然行高冲突的固定行高。
- Modify: `miniprogram/subpackages/**/*.wxml|wxss` — 为日常关注与科普分包操作按钮增加语义类。

---

### Task 1: 建立共享按钮样式与可复用静态断言

**Files:**
- Create: `miniprogram/styles/action-button.wxss`
- Modify: `miniprogram/app.wxss:1`
- Modify: `scripts/verify-miniprogram.js:1299-1312`
- Create: `tests/helpers/button-alignment-assertions.js`
- Create: `tests/static/button-alignment.test.js`

**Interfaces:**
- Produces: WXML class `ui-action-button`；函数 `assertButtonsClassified(files, contentButtonClasses)`；导出函数 `tokenizeWxmlElements(wxmlSource)`。
- Consumes: `--touch-target` 和现有 `scripts/verify-miniprogram.js` tokenizer。

- [ ] **Step 1: 写共享样式失败测试**

在 `tests/static/button-alignment.test.js` 新增：

```js
const fs = require('fs')
const path = require('path')
const test = require('node:test')
const assert = require('node:assert/strict')

const ROOT = path.resolve(__dirname, '../..')
const stylePath = path.join(ROOT, 'miniprogram/styles/action-button.wxss')

test('shared action button style centers a wrapping label without fixing its height', () => {
  const style = fs.readFileSync(stylePath, 'utf8')
  const rule = style.match(/\.ui-action-button\.ui-action-button\s*\{([^}]*)\}/s)?.[1] || ''
  assert.match(rule, /display:\s*flex/)
  assert.match(rule, /box-sizing:\s*border-box/)
  assert.match(rule, /min-height:\s*var\(--touch-target\)/)
  assert.match(rule, /align-items:\s*center/)
  assert.match(rule, /justify-content:\s*center/)
  assert.match(rule, /padding:\s*12rpx\s+[^;]+/)
  assert.match(rule, /line-height:\s*1\.4/)
  assert.match(rule, /text-align:\s*center/)
  assert.match(rule, /white-space:\s*normal/)
  assert.match(rule, /overflow-wrap:\s*anywhere/)
  assert.doesNotMatch(rule, /(?:^|;)\s*height\s*:/)
})

test('the app imports the shared action button style', () => {
  const appStyle = fs.readFileSync(path.join(ROOT, 'miniprogram/app.wxss'), 'utf8')
  assert.match(appStyle, /@import\s+["']\.\/styles\/action-button\.wxss["'];/)
})
```

- [ ] **Step 2: 运行测试并确认 RED**

Run: `node --test tests/static/button-alignment.test.js`

Expected: FAIL because `miniprogram/styles/action-button.wxss` does not exist.

- [ ] **Step 3: 实现共享样式**

创建 `miniprogram/styles/action-button.wxss`：

```css
.ui-action-button.ui-action-button {
  display: flex;
  box-sizing: border-box;
  min-height: var(--touch-target);
  align-items: center;
  justify-content: center;
  padding: 12rpx 24rpx;
  line-height: 1.4;
  text-align: center;
  white-space: normal;
  overflow-wrap: anywhere;
}
```

在 `miniprogram/app.wxss` 第一行加入：

```css
@import "./styles/action-button.wxss";
```

双类选择器用于高于页面中单个专用类选择器的优先级，防止旧的 `display:block` 或固定 `line-height` 覆盖共享居中规则；页面专用样式仍可设置颜色、宽度、横向内边距和更大的 `min-height`。

- [ ] **Step 4: 写 WXML 分类辅助函数失败测试**

先在 `tests/static/button-alignment.test.js` 增加：

```js
const { assertButtonsClassified } = require('../helpers/button-alignment-assertions')

test('button classifier rejects an unclassified native button', () => {
  const fixture = path.join(ROOT, 'tests/fixtures/button-alignment-unclassified.wxml')
  assert.throws(
    () => assertButtonsClassified([fixture], new Set()),
    /unclassified button/
  )
})
```

创建 `tests/fixtures/button-alignment-unclassified.wxml`：

```xml
<view><button bindtap="onTap">没有分类</button></view>
```

Run: `node --test tests/static/button-alignment.test.js`

Expected: FAIL because the helper and tokenizer export are not available.

- [ ] **Step 5: 导出 tokenizer 并实现分类辅助函数**

在 `scripts/verify-miniprogram.js` 的 `module.exports` 中加入：

```js
tokenizeWxmlElements,
```

创建 `tests/helpers/button-alignment-assertions.js`：

```js
const fs = require('fs')
const path = require('path')
const assert = require('node:assert/strict')
const { tokenizeWxmlElements } = require('../../scripts/verify-miniprogram')

const ACTION_CLASS = 'ui-action-button'

function hasStaticClass(classValue, expected) {
  return String(classValue || '').split(/\s+/).includes(expected)
}

function assertButtonsClassified(files, contentButtonClasses) {
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8')
    const buttons = tokenizeWxmlElements(source).filter((node) => node.tagName === 'button')
    for (const button of buttons) {
      const classValue = button.attributeMap.class || ''
      const centered = hasStaticClass(classValue, ACTION_CLASS)
      const contentButton = [...contentButtonClasses].some((name) => hasStaticClass(classValue, name))
      assert.ok(
        centered || contentButton,
        `unclassified button in ${path.relative(process.cwd(), file)}: ${button.descendantText.trim()}`
      )
    }
  }
}

module.exports = { ACTION_CLASS, assertButtonsClassified, hasStaticClass }
```

- [ ] **Step 6: 验证 GREEN 并提交**

Run: `node --test tests/static/button-alignment.test.js`

Expected: PASS.

Run: `git diff --check`

Commit:

```bash
git add miniprogram/styles/action-button.wxss miniprogram/app.wxss scripts/verify-miniprogram.js tests/helpers/button-alignment-assertions.js tests/static/button-alignment.test.js tests/fixtures/button-alignment-unclassified.wxml
git commit -m "feat: add shared action button alignment contract"
```

---

### Task 2: 修复宠物小屋与样式隔离组件

**Files:**
- Modify: `tests/static/button-alignment.test.js`
- Modify: `miniprogram/pages/companion/companion.wxml`
- Modify: `miniprogram/pages/companion/companion.wxss`
- Modify: `miniprogram/components/pet-avatar/pet-avatar.wxml`
- Modify: `miniprogram/components/pet-avatar/pet-avatar.wxss`
- Modify: `miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxml`
- Modify: `miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxss`
- Modify: `miniprogram/components/science-article-view/science-article-view.wxml`
- Modify: `miniprogram/components/science-article-view/science-article-view.wxss`
- Modify: `miniprogram/components/science-reader/science-reader.wxml`
- Modify: `miniprogram/components/science-reader/science-reader.wxss`
- Modify: `miniprogram/components/state-panel/state-panel.wxml`
- Modify: `miniprogram/components/state-panel/state-panel.wxss`

**Interfaces:**
- Consumes: `ui-action-button` and `assertButtonsClassified` from Task 1.
- Produces: 截图所示宠物小屋按钮及五个样式隔离组件的统一居中行为。

- [ ] **Step 1: 写宠物小屋与组件分类失败测试**

在 `tests/static/button-alignment.test.js` 增加：

```js
const companionAndActionComponents = [
  'miniprogram/pages/companion/companion.wxml',
  'miniprogram/components/pet-avatar/pet-avatar.wxml',
  'miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxml',
  'miniprogram/components/science-article-view/science-article-view.wxml',
  'miniprogram/components/science-reader/science-reader.wxml',
  'miniprogram/components/state-panel/state-panel.wxml'
].map((file) => path.join(ROOT, file))

test('companion and isolated action components classify every native button', () => {
  assertButtonsClassified(companionAndActionComponents, new Set())
})

test('isolated action components import the shared alignment style', () => {
  const styles = [
    'miniprogram/components/pet-avatar/pet-avatar.wxss',
    'miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxss',
    'miniprogram/components/science-article-view/science-article-view.wxss',
    'miniprogram/components/science-reader/science-reader.wxss',
    'miniprogram/components/state-panel/state-panel.wxss'
  ]
  for (const file of styles) {
    const source = fs.readFileSync(path.join(ROOT, file), 'utf8')
    assert.match(source, /@import\s+["']\.\.\/\.\.\/styles\/action-button\.wxss["'];/)
  }
})
```

Run: `node --test tests/static/button-alignment.test.js`

Expected: FAIL on the first companion button without `ui-action-button` and on missing component imports.

- [ ] **Step 2: 为宠物小屋所有操作按钮增加共享类**

在 `miniprogram/pages/companion/companion.wxml` 为以下按钮增加 `ui-action-button`：

- `companion__state-action`；
- 手势提示“知道了”；
- 三个 `companion__pet-control`；
- 三个 `companion__task-actions` 按钮；
- 四个 `companion__intents` 按钮；
- 两组 `companion__feeling` 按钮。

例如：

```xml
<button class="ui-action-button" bindtap="onDismissGestureHint">知道了</button>
<button class="companion__pet-control ui-action-button" bindtap="onStrokePet">摸摸{{nickname}}</button>
<button class="companion__task-primary ui-action-button" data-task-id="{{item.taskId}}" bindtap="onRecordTask">{{item.sourceKind === 'treatment-plan' ? '打开日历' : '去记录'}}</button>
```

保留 `companion.wxss` 中颜色、边框、圆角、网格和页面特定 `min-height`；不再以固定高度行高实现居中。现有相对行高 `1.35`、`1.4`、`1.45` 可保留，因为共享双类选择器保证统一 `1.4`。

- [ ] **Step 3: 接入五个样式隔离组件**

在五个组件 WXML 中为操作按钮增加 `ui-action-button`，并在每个组件 WXSS 第一行加入：

```css
@import "../../styles/action-button.wxss";
```

具体按钮：

- `pet-avatar__open-home`；
- `pet-speech-bubble__close`；
- `science-view__copy`；
- `science-reader` 的播放、上一段、停止、下一段和三档速度按钮；
- `state-panel__retry`。

从专用样式中删除会与共享布局冲突的声明：

```css
/* pet-avatar__open-home */
display: block;
line-height: 86rpx;

/* pet-speech-bubble__close */
line-height: var(--touch-target);

/* science-view__copy */
line-height: 88rpx;

/* state-panel__retry */
line-height: 88rpx;
```

- [ ] **Step 4: 运行聚焦测试并提交**

Run: `node --test tests/static/button-alignment.test.js tests/pages/companion-page.test.js tests/static/science-reader-component.test.js tests/static/components.test.js`

Expected: PASS.

Run: `git diff --check`

Commit:

```bash
git add tests/static/button-alignment.test.js miniprogram/pages/companion/companion.wxml miniprogram/pages/companion/companion.wxss miniprogram/components/pet-avatar miniprogram/components/pet-speech-bubble miniprogram/components/science-article-view miniprogram/components/science-reader miniprogram/components/state-panel
git commit -m "fix: center companion and component action labels"
```

---

### Task 3: 对齐主流程、资料与支持页面按钮

**Files:**
- Modify: `tests/static/button-alignment.test.js`
- Modify: `miniprogram/pages/journey/journey.wxml`
- Modify: `miniprogram/pages/onboarding/onboarding.wxml`
- Modify: `miniprogram/pages/pet-profile/pet-profile.wxml`
- Modify: `miniprogram/pages/privacy/privacy.wxml`
- Modify: `miniprogram/pages/profile/profile.wxml`
- Modify: `miniprogram/pages/science-article/science-article.wxml`
- Modify: `miniprogram/pages/stage-detail/stage-detail.wxml`
- Modify: `miniprogram/pages/support-group/support-group.wxml`
- Modify: 对应页面 WXSS 中含固定按钮行高的选择器

**Interfaces:**
- Consumes: `ui-action-button` and classifier.
- Produces: 主流程页面操作按钮分类完整；内容按钮保持专用布局。

- [ ] **Step 1: 写主流程分类失败测试**

在 `tests/static/button-alignment.test.js` 增加：

```js
const corePageFiles = [
  'miniprogram/pages/journey/journey.wxml',
  'miniprogram/pages/onboarding/onboarding.wxml',
  'miniprogram/pages/pet-profile/pet-profile.wxml',
  'miniprogram/pages/privacy/privacy.wxml',
  'miniprogram/pages/profile/profile.wxml',
  'miniprogram/pages/science-article/science-article.wxml',
  'miniprogram/pages/stage-detail/stage-detail.wxml',
  'miniprogram/pages/support-group/support-group.wxml'
].map((file) => path.join(ROOT, file))

const coreContentButtons = new Set([
  'journey__stage',
  'journey__shortcut',
  'onboarding__mode',
  'profile__row',
  'stage-detail__science-card',
  'stage-detail__type-option'
])

test('core pages classify every native button', () => {
  assertButtonsClassified(corePageFiles, coreContentButtons)
})
```

Run: `node --test tests/static/button-alignment.test.js`

Expected: FAIL on a plain core-page action button.

- [ ] **Step 2: 为所有主流程操作按钮增加共享类**

逐文件增加 `ui-action-button`：

- `journey`: `journey__edit`、`journey__awareness-entry`；
- `onboarding`: primary、secondary、guide-skip、retry、clear；
- `pet-profile`: retry、save、back；
- `privacy`: 两个 `privacy-page__button`；
- `profile`: 普通 `profile__button`、danger、feedback；不修改 `profile__row`；
- `science-article`: `science-page__back`；
- `stage-detail`: plan-primary、plan-secondary 和 sheet actions；不修改 science-card/type-option；
- `support-group`: match-tab、picker/map-picker、status、join、leave。

从上述页面 WXSS 中删除动作按钮选择器的固定像素/rpx 行高；保留相对行高或由共享规则接管。不得给内容按钮加入共享类。

- [ ] **Step 3: 运行主流程回归并提交**

Run:

```bash
node --test \
  tests/static/button-alignment.test.js \
  tests/static/journey-pages.test.js \
  tests/static/onboarding-copy.test.js \
  tests/pages/journey-page.test.js \
  tests/pages/profile-page.test.js \
  tests/pages/privacy-page.test.js \
  tests/pages/stage-detail-page.test.js
```

Expected: PASS.

Run: `git diff --check`

Commit:

```bash
git add tests/static/button-alignment.test.js miniprogram/pages/journey miniprogram/pages/onboarding miniprogram/pages/pet-profile miniprogram/pages/privacy miniprogram/pages/profile miniprogram/pages/science-article miniprogram/pages/stage-detail miniprogram/pages/support-group
git commit -m "fix: align core page action buttons"
```

---

### Task 4: 对齐记录、日历与治疗方案工作流按钮

**Files:**
- Modify: `tests/static/button-alignment.test.js`
- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.wxml`
- Modify: `miniprogram/pages/treatment-plan-editor/treatment-plan-editor.wxml`
- Modify: `miniprogram/pages/treatment-plan-history/treatment-plan-history.wxml`
- Modify: `miniprogram/pages/treatment-plan-list/treatment-plan-list.wxml`
- Modify: `miniprogram/pages/treatment-record/treatment-record.wxml`
- Modify: `miniprogram/pages/treatment-record-detail/treatment-record-detail.wxml`
- Modify: `miniprogram/pages/treatment-reminder/treatment-reminder.wxml`
- Modify: `miniprogram/pages/treatment-reminder-detail/treatment-reminder-detail.wxml`
- Modify: 对应八个页面 WXSS 中含固定按钮行高的选择器

**Interfaces:**
- Consumes: shared action style and classifier.
- Produces: 治疗工作流所有原生按钮完成语义分类和操作按钮居中。

- [ ] **Step 1: 写治疗工作流分类失败测试**

在 `tests/static/button-alignment.test.js` 增加：

```js
const treatmentPageFiles = [
  'miniprogram/pages/treatment-calendar/treatment-calendar.wxml',
  'miniprogram/pages/treatment-plan-editor/treatment-plan-editor.wxml',
  'miniprogram/pages/treatment-plan-history/treatment-plan-history.wxml',
  'miniprogram/pages/treatment-plan-list/treatment-plan-list.wxml',
  'miniprogram/pages/treatment-record/treatment-record.wxml',
  'miniprogram/pages/treatment-record-detail/treatment-record-detail.wxml',
  'miniprogram/pages/treatment-reminder/treatment-reminder.wxml',
  'miniprogram/pages/treatment-reminder-detail/treatment-reminder-detail.wxml'
].map((file) => path.join(ROOT, file))

const treatmentContentButtons = new Set([
  'calendar-page__day',
  'calendar-page__choice-button',
  'treatment-plan-editor__choice',
  'treatment-plan-editor__chip',
  'treatment-plan-history__select-all',
  'treatment-plan-history__checkbox',
  'treatment-plan-list__resume-option',
  'record-page__type'
])

test('treatment workflow classifies every native button', () => {
  assertButtonsClassified(treatmentPageFiles, treatmentContentButtons)
})
```

Run: `node --test tests/static/button-alignment.test.js`

Expected: FAIL on the first unclassified treatment action.

- [ ] **Step 2: 对齐治疗日历操作按钮**

为以下按钮增加 `ui-action-button`：月份左右箭头、回到今天、查看、方案确认/核对/修复/调整/未进行、新增浮动按钮、弹层取消、三种 occurrence choice、确认与返回。

不修改：`calendar-page__day` 和两种 `calendar-page__choice-button` 内容卡。月份箭头和新增按钮虽然只有图标，仍使用共享中心轴；页面专用宽高和圆形外观保持不变。

- [ ] **Step 3: 对齐方案编辑、历史与列表操作按钮**

- `treatment-plan-editor`: explain、分页上一页/下一页、secondary、primary；保留 choice/chip 的内容布局。
- `treatment-plan-history`: primary、decision、secondary；保留 select-all/checkbox 专用布局。
- `treatment-plan-list`: primary、action、secondary；保留 resume-option 专用布局。

删除这些操作按钮选择器中与共享自然行高冲突的固定 `line-height`。

- [ ] **Step 4: 对齐记录与提醒操作按钮**

- `treatment-record`: change、remove-item、chip、manual-add、save；保留 `record-page__type`。
- `treatment-reminder`: change、chip、save；保留 `record-page__type`。
- `treatment-record-detail`: edit、delete。
- `treatment-reminder-detail`: recovery-action、help-action、calendar、convert、edit、delete。

- [ ] **Step 5: 运行治疗工作流回归并提交**

Run:

```bash
node --test \
  tests/static/button-alignment.test.js \
  tests/pages/treatment-calendar-page.test.js \
  tests/pages/treatment-plan-editor-page.test.js \
  tests/pages/treatment-plan-history-page.test.js \
  tests/pages/treatment-plan-list-page.test.js \
  tests/pages/treatment-record-page.test.js \
  tests/pages/treatment-reminder-page.test.js
```

Expected: PASS.

Run: `git diff --check`

Commit:

```bash
git add tests/static/button-alignment.test.js miniprogram/pages/treatment-calendar miniprogram/pages/treatment-plan-editor miniprogram/pages/treatment-plan-history miniprogram/pages/treatment-plan-list miniprogram/pages/treatment-record miniprogram/pages/treatment-record-detail miniprogram/pages/treatment-reminder miniprogram/pages/treatment-reminder-detail
git commit -m "fix: align treatment workflow action buttons"
```

---

### Task 5: 完成日常关注、科普分包和全量按钮审计

**Files:**
- Modify: `tests/static/button-alignment.test.js`
- Modify: `miniprogram/subpackages/breast-awareness/pages/home/home.wxml`
- Modify: `miniprogram/subpackages/breast-awareness/pages/home/home.wxss`
- Modify: `miniprogram/subpackages/science-check-waiting/pages/article/article.wxml`
- Modify: `miniprogram/subpackages/science-diagnosis-understanding/pages/article/article.wxml`
- Modify: `miniprogram/subpackages/science-treatment-planning/pages/article/article.wxml`
- Modify: `miniprogram/subpackages/science-preoperative-treatment/pages/article/article.wxml`
- Modify: `miniprogram/subpackages/science-surgery-recovery/pages/article/article.wxml`
- Modify: `miniprogram/subpackages/science-radio-chemo-adjuvant/pages/article/article.wxml`
- Modify: `miniprogram/subpackages/science-long-term-recovery/pages/article/article.wxml`
- Modify: `miniprogram/subpackages/science-follow-up-life/pages/article/article.wxml`

**Interfaces:**
- Consumes: all previous button classifications.
- Produces: 所有现存 WXML 按钮均被分类；新增 WXML 按钮文件会触发静态测试失败。

- [ ] **Step 1: 写日常关注与科普分包失败测试**

在 `tests/static/button-alignment.test.js` 增加：

```js
const awarenessAndScienceFiles = [
  'miniprogram/subpackages/breast-awareness/pages/home/home.wxml',
  'miniprogram/subpackages/science-check-waiting/pages/article/article.wxml',
  'miniprogram/subpackages/science-diagnosis-understanding/pages/article/article.wxml',
  'miniprogram/subpackages/science-treatment-planning/pages/article/article.wxml',
  'miniprogram/subpackages/science-preoperative-treatment/pages/article/article.wxml',
  'miniprogram/subpackages/science-surgery-recovery/pages/article/article.wxml',
  'miniprogram/subpackages/science-radio-chemo-adjuvant/pages/article/article.wxml',
  'miniprogram/subpackages/science-long-term-recovery/pages/article/article.wxml',
  'miniprogram/subpackages/science-follow-up-life/pages/article/article.wxml'
].map((file) => path.join(ROOT, file))

test('awareness and science packages classify every native button', () => {
  assertButtonsClassified(awarenessAndScienceFiles, new Set(['awareness__article']))
})
```

Run: `node --test tests/static/button-alignment.test.js`

Expected: FAIL on `awareness__topic-refresh` or another action button.

- [ ] **Step 2: 对齐日常关注与八个科普返回按钮**

在日常关注页为 topic-refresh、topic、primary、edit、delete 和 secondary 增加 `ui-action-button`；不修改 `awareness__article` 内容卡。删除 primary/secondary/delete 等操作按钮的固定高度行高，保留现有 `min-height` 与视觉样式。

为八个科普分包中的 `science-pack-page__back` 增加 `ui-action-button`，并删除对应 WXSS 中等高固定 `line-height`（如存在）。

- [ ] **Step 3: 写全量 WXML 文件覆盖失败测试**

在 `tests/static/button-alignment.test.js` 增加递归发现函数和全量清单断言：

```js
function findWxmlWithButtons(directory, files = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name)
    if (entry.isDirectory()) findWxmlWithButtons(target, files)
    else if (entry.name.endsWith('.wxml') && fs.readFileSync(target, 'utf8').includes('<button')) files.push(target)
  }
  return files.sort()
}

const intentionallySpecializedComponents = [
  'miniprogram/components/bottom-nav/bottom-nav.wxml',
  'miniprogram/components/font-size-control/font-size-control.wxml',
  'miniprogram/components/privacy-card/privacy-card.wxml',
  'miniprogram/components/stage-path/stage-path.wxml'
].map((file) => path.join(ROOT, file))

const allPlannedButtonFiles = [
  ...companionAndActionComponents,
  ...corePageFiles,
  ...treatmentPageFiles,
  ...awarenessAndScienceFiles,
  ...intentionallySpecializedComponents
].sort()

test('every WXML file containing a button is covered by the alignment audit', () => {
  const discovered = findWxmlWithButtons(path.join(ROOT, 'miniprogram'))
  assert.deepEqual(discovered, allPlannedButtonFiles)
})

test('specialized components keep their deliberate content layouts', () => {
  assertButtonsClassified(intentionallySpecializedComponents, new Set([
    'bottom-nav__item',
    'font-size-control__option',
    'privacy-card__check',
    'stage-path__node',
    'stage-path__branch'
  ]))
})
```

Run: `node --test tests/static/button-alignment.test.js`

Expected: FAIL if any existing WXML button file or button class remains outside the planned groups.

- [ ] **Step 4: 修正遗漏并运行全量自动化验证**

只处理测试指出的未分类按钮：纯操作按钮增加 `ui-action-button`；确为复合内容布局的按钮必须用其现有稳定类加入对应有限例外集合，不得使用通配符或文件级跳过。

Run:

```bash
node --test tests/static/button-alignment.test.js
npm test
npm run verify
git diff --check
```

Expected:

- button alignment tests PASS；
- full Node suite PASS；
- verifier prints `RESULT=PASS`；
- `main_package_bytes` remains below the configured 1.8 MiB limit；
- `git diff --check` prints nothing。

- [ ] **Step 5: 微信开发者工具视觉验证**

打开当前工作树：

```bash
/Applications/wechatwebdevtools.app/Contents/MacOS/cli open --project "$PWD" --port 44663
```

依次检查：

1. 宠物小屋标准字号：知道了、资料、摸摸小舟、陪我坐会儿、任务、互动意图和感受按钮文字中心线一致；
2. 宠物小屋大字和特大字：两行按钮自动增高，文字块上下居中；
3. 窄屏模拟器：两列变单列的按钮无裁切；
4. 治疗方案第 1–4 步：操作按钮居中，治疗类型/周期内容卡仍左对齐；
5. 治疗日历：普通操作按钮居中，日期格、月份箭头和新增按钮无位移；
6. 日常关注与科普阅读：换一批、关键词、保存、返回、朗读控制居中；文章卡不改变布局；
7. loading 和 disabled 状态不改变按钮高度或文字中心线。

生成预览码：

```bash
preview_dir=$(mktemp -d /tmp/canoe-button-alignment-preview.XXXXXX)
/Applications/wechatwebdevtools.app/Contents/MacOS/cli preview \
  --project "$PWD" \
  --qr-output "$preview_dir/preview.png" \
  --info-output "$preview_dir/info.json" \
  --port 44663
```

Expected: CLI exits 0 and reports preview success.

- [ ] **Step 6: 提交最终审计**

确认 `project.config.json` 不在暂存区：

```bash
git status --short
git diff --cached --name-only
```

Commit:

```bash
git add tests/static/button-alignment.test.js miniprogram/subpackages/breast-awareness miniprogram/subpackages/science-check-waiting miniprogram/subpackages/science-diagnosis-understanding miniprogram/subpackages/science-treatment-planning miniprogram/subpackages/science-preoperative-treatment miniprogram/subpackages/science-surgery-recovery miniprogram/subpackages/science-radio-chemo-adjuvant miniprogram/subpackages/science-long-term-recovery miniprogram/subpackages/science-follow-up-life
git commit -m "fix: complete global action button alignment audit"
```

最后再次运行：

```bash
npm test && npm run verify && git diff --check
```

Expected: all commands exit 0.
