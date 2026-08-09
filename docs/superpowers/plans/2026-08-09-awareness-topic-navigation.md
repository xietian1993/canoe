# 日常乳腺关注关键词导航 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将日常乳腺关注页的静态主题词升级为三批可轮换关键词，并在点击后展开并定位到对应科普文章小节。

**Architecture:** 内容包为每篇文章声明经过编辑的 `discoverKeywords`；独立纯函数模块负责校验目标、生成批次和循环批次索引；页面只负责状态和微信页面滚动调用。WXML 使用稳定 DOM id，WXSS 使用交替动画类完成定位反馈。

**Tech Stack:** 微信小程序原生 JavaScript/WXML/WXSS、Node.js `node:test`、OpenSpec、现有发布校验脚本。

## Global Constraints

- 每篇文章的医学结论、公开来源和免责声明保持不变。
- 首版关键词总数固定为 21，每批固定 7 个，按声明顺序循环，不随机、不持久化。
- 点击关键词在当前页面展开文章并定位，不新增详情页。
- 滚动能力不可用时必须保留展开结果，不阻断阅读。
- 不新增第三方依赖、本机存储键、用户画像或网络请求。
- 必须兼容标准、大字、特大字、窄屏和减少动态设置。

---

## File Structure

- Create `miniprogram/domain/awareness-topic-navigation.js`: 关键词扁平化、批次生成、循环索引和导航目标解析纯函数。
- Modify `miniprogram/subpackages/breast-awareness/content.js`: 在现有九篇文章上维护 21 个关键词元数据。
- Modify `miniprogram/subpackages/breast-awareness/pages/home/home.js`: 页面批次状态、换批事件、关键词点击和页面滚动协调。
- Modify `miniprogram/subpackages/breast-awareness/pages/home/home.wxml`: 动态关键词按钮、换批按钮、文章与小节锚点。
- Modify `miniprogram/subpackages/breast-awareness/pages/home/home.wxss`: 标题行、按钮、关键词换行和定位反馈。
- Create `tests/domain/awareness-topic-navigation.test.js`: 纯函数边界测试。
- Modify `tests/content/breast-awareness-content.test.js`: 21 个关键词及目标完整性测试。
- Modify `tests/pages/breast-awareness-page.test.js`: 页面换批、展开、滚动与降级测试。

### Task 1: 关键词内容与纯函数

**Files:**
- Create: `miniprogram/domain/awareness-topic-navigation.js`
- Modify: `miniprogram/subpackages/breast-awareness/content.js`
- Create: `tests/domain/awareness-topic-navigation.test.js`
- Modify: `tests/content/breast-awareness-content.test.js`

**Interfaces:**
- Consumes: `Article[]`，每篇文章包含 `id`、`sections` 和 `discoverKeywords`。
- Produces: `buildAwarenessKeywordBatches(articles, batchSize = 7) -> KeywordTarget[][]`、`nextAwarenessKeywordBatchIndex(currentIndex, batchCount) -> number`、`resolveAwarenessKeywordTarget(articles, keywordId) -> KeywordTarget | null`。
- `KeywordTarget`: `{ id, label, articleId, sectionIndex, selector }`，`selector` 为 `#awareness-article-<articleId>` 或 `#awareness-section-<articleId>-<sectionIndex>`。

- [ ] **Step 1: 写内容元数据失败测试**

在 `tests/content/breast-awareness-content.test.js` 增加：

```js
test('awareness discovery keywords are unique and point to existing article sections', () => {
  const keywords = AWARENESS_ARTICLES.flatMap((article) => (
    article.discoverKeywords.map((keyword) => ({ article, keyword }))
  ))
  assert.equal(keywords.length, 21)
  assert.equal(new Set(keywords.map(({ keyword }) => keyword.id)).size, 21)
  for (const { article, keyword } of keywords) {
    assert.match(keyword.id, /^[a-z0-9-]+$/)
    assert.equal(typeof keyword.label, 'string')
    assert.equal(keyword.label.trim().length > 0, true)
    assert.equal(keyword.sectionIndex === null || Boolean(article.sections[keyword.sectionIndex]), true)
  }
})
```

- [ ] **Step 2: 运行内容测试确认 RED**

Run: `node --test tests/content/breast-awareness-content.test.js`

Expected: FAIL，因为文章尚无 `discoverKeywords`。

- [ ] **Step 3: 为内容增加 21 个关键词**

在九篇文章中按现有主题加入以下目标；同一文章可有多个关键词：

```js
discoverKeywords: [
  { id: 'daily-changes', label: '我发现了乳腺变化', sectionIndex: null },
  { id: 'skin-and-nipple-changes', label: '皮肤与乳头变化', sectionIndex: 1 }
]
```

21 个显示主题依次为：我发现了乳腺变化、皮肤与乳头变化、正确自我观察、自查有哪些边界、筛查还是因症就医、亚洲致密乳腺、结节与纤维腺瘤、乳腺密度怎么看、超声检查受哪些影响、什么时候适合预约、我准备去医院咨询、报告该怎么问、饮酒与乳腺癌风险、运动与体重、豆浆能不能喝、补品与雌激素、熬夜与夜班、家族史与风险、BRCA 与遗传检测、预防性手术的利弊、避孕药如何权衡。

- [ ] **Step 4: 写纯函数失败测试**

创建 `tests/domain/awareness-topic-navigation.test.js`：

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const {
  buildAwarenessKeywordBatches,
  nextAwarenessKeywordBatchIndex,
  resolveAwarenessKeywordTarget
} = require('../../miniprogram/domain/awareness-topic-navigation')

const articles = [
  {
    id: 'one',
    sections: [{ title: 'A' }],
    discoverKeywords: [
      { id: 'overview', label: '概览', sectionIndex: null },
      { id: 'detail', label: '详情', sectionIndex: 0 },
      { id: 'stale', label: '旧目标', sectionIndex: 8 }
    ]
  }
]

test('builds stable non-empty keyword batches', () => {
  const batches = buildAwarenessKeywordBatches(articles, 2)
  assert.deepEqual(batches.map((batch) => batch.map((item) => item.id)), [['overview', 'detail'], ['stale']])
})

test('wraps the final keyword batch back to the first batch', () => {
  assert.equal(nextAwarenessKeywordBatchIndex(0, 3), 1)
  assert.equal(nextAwarenessKeywordBatchIndex(2, 3), 0)
  assert.equal(nextAwarenessKeywordBatchIndex(4, 0), 0)
})

test('resolves section anchors and degrades stale sections to the article anchor', () => {
  assert.equal(resolveAwarenessKeywordTarget(articles, 'detail').selector, '#awareness-section-one-0')
  assert.equal(resolveAwarenessKeywordTarget(articles, 'stale').selector, '#awareness-article-one')
  assert.equal(resolveAwarenessKeywordTarget(articles, 'missing'), null)
})
```

- [ ] **Step 5: 运行领域测试确认 RED**

Run: `node --test tests/domain/awareness-topic-navigation.test.js`

Expected: FAIL，模块不存在。

- [ ] **Step 6: 实现最小纯函数**

在 `miniprogram/domain/awareness-topic-navigation.js` 实现防御性数组读取、稳定扁平化、正整数批量回退为 7、循环索引，以及受控 selector 生成。不得修改传入文章。

- [ ] **Step 7: 运行 Task 1 测试确认 GREEN**

Run: `node --test tests/domain/awareness-topic-navigation.test.js tests/content/breast-awareness-content.test.js`

Expected: 全部 PASS。

- [ ] **Step 8: 提交 Task 1**

```bash
git add miniprogram/domain/awareness-topic-navigation.js miniprogram/subpackages/breast-awareness/content.js tests/domain/awareness-topic-navigation.test.js tests/content/breast-awareness-content.test.js
git commit -m "feat: define awareness discovery keywords"
```

### Task 2: 页面批次与滚动定位

**Files:**
- Modify: `miniprogram/subpackages/breast-awareness/pages/home/home.js`
- Modify: `tests/pages/breast-awareness-page.test.js`

**Interfaces:**
- Consumes: Task 1 的三个领域函数。
- Produces: 页面数据 `keywordBatches`、`visibleKeywords`、`keywordBatchIndex`、`highlightedTargetId`、`navigationRun`；事件 `onNextKeywordBatch()` 与 `onSelectKeyword(event)`。

- [ ] **Step 1: 写页面批次失败测试**

构造带同步 `setData` 的页面上下文并断言：

```js
test('awareness page shows the first discovery batch and cycles batches in order', () => {
  const definition = createBreastAwarenessPageDefinition()
  const context = {
    data: { keywordBatches: [[{ id: 'a' }], [{ id: 'b' }]], keywordBatchIndex: 0, visibleKeywords: [{ id: 'a' }] },
    setData(patch) { Object.assign(this.data, patch) }
  }
  definition.onNextKeywordBatch.call(context)
  assert.equal(context.data.keywordBatchIndex, 1)
  assert.deepEqual(context.data.visibleKeywords, [{ id: 'b' }])
  definition.onNextKeywordBatch.call(context)
  assert.equal(context.data.keywordBatchIndex, 0)
})
```

- [ ] **Step 2: 写展开与滚动失败测试**

注入 `pageScrollTo` 并使用支持完成回调的 `setData`：

```js
test('selecting a discovery keyword expands its article before scrolling to its section', () => {
  const calls = []
  const definition = createBreastAwarenessPageDefinition({ pageScrollTo: (options) => calls.push(options) })
  const context = {
    data: { articles: [{ id: 'one', sections: [{}], discoverKeywords: [{ id: 'detail', label: '详情', sectionIndex: 0 }] }], navigationRun: 0 },
    setData(patch, done) { Object.assign(this.data, patch); if (done) done() }
  }
  definition.onSelectKeyword.call(context, { currentTarget: { dataset: { keywordId: 'detail' } } })
  assert.equal(context.data.expandedArticleId, 'one')
  assert.equal(context.data.highlightedTargetId, 'awareness-section-one-0')
  assert.deepEqual(calls, [{ selector: '#awareness-section-one-0', duration: 320 }])
})
```

再增加未知关键词不调用滚动，以及 `pageScrollTo` 抛错后文章仍展开的断言。

- [ ] **Step 3: 运行页面测试确认 RED**

Run: `node --test tests/pages/breast-awareness-page.test.js`

Expected: FAIL，因为事件和页面状态尚不存在。

- [ ] **Step 4: 实现页面状态与事件**

在页面 definition 的 `data` 中增加批次和定位状态；`loadAwareness` 成功后通过 `buildAwarenessKeywordBatches(result.data.articles, 7)` 设置第一批。注入默认滚动实现：

```js
const pageScrollTo = typeof options.pageScrollTo === 'function'
  ? options.pageScrollTo
  : (scrollOptions) => wx.pageScrollTo(scrollOptions)
```

`onNextKeywordBatch` 使用 `nextAwarenessKeywordBatchIndex`；`onSelectKeyword` 解析目标，使用 `setData(patch, callback)` 保证展开完成后滚动，并捕获滚动异常。

- [ ] **Step 5: 运行页面测试确认 GREEN**

Run: `node --test tests/pages/breast-awareness-page.test.js`

Expected: 全部 PASS。

- [ ] **Step 6: 提交 Task 2**

```bash
git add miniprogram/subpackages/breast-awareness/pages/home/home.js tests/pages/breast-awareness-page.test.js
git commit -m "feat: navigate awareness topics to article sections"
```

### Task 3: 动态关键词视图与定位反馈

**Files:**
- Modify: `miniprogram/subpackages/breast-awareness/pages/home/home.wxml`
- Modify: `miniprogram/subpackages/breast-awareness/pages/home/home.wxss`
- Modify: `tests/pages/breast-awareness-page.test.js`

**Interfaces:**
- Consumes: Task 2 的 `visibleKeywords`、`onNextKeywordBatch`、`onSelectKeyword`、`highlightedTargetId` 和 `navigationRun`。
- Produces: 可访问的换批按钮、关键词按钮、`awareness-article-*` 与 `awareness-section-*` 锚点、交替定位类。

- [ ] **Step 1: 写 WXML/WXSS 失败测试**

在页面测试中断言：

```js
assert.match(wxml, /bindtap="onNextKeywordBatch"/)
assert.match(wxml, />换一批</)
assert.match(wxml, /wx:for="\{\{visibleKeywords\}\}"/)
assert.match(wxml, /data-keyword-id="\{\{item\.id\}\}"/)
assert.match(wxml, /id="awareness-article-\{\{item\.id\}\}"/)
assert.match(wxml, /id="awareness-section-\{\{item\.id\}\}-\{\{sectionIndex\}\}"/)
assert.match(wxss, /@media \(prefers-reduced-motion: reduce\)/)
```

- [ ] **Step 2: 运行页面测试确认 RED**

Run: `node --test tests/pages/breast-awareness-page.test.js`

Expected: FAIL，因为视图仍是静态 `text`。

- [ ] **Step 3: 实现 WXML 结构**

将标题改为同一行容器，加入 `button` 类型的换批控件；用 `visibleKeywords` 渲染关键词 `button`。为文章卡和详细小节分别添加稳定 id，并根据定位 id 与 `navigationRun` 绑定 `--target-a` 或 `--target-b` 类。小节循环声明 `wx:for-index="sectionIndex"`。

- [ ] **Step 4: 实现 WXSS 和减少动态**

标题行使用 `display:flex; align-items:center; justify-content:space-between`；换批按钮为透明背景并保证最小点击区域；主题按钮允许多行且不设置固定高度。添加两组低幅度淡紫色描边动画，`@media (prefers-reduced-motion: reduce)` 下取消动画和 transform，只保留描边。

- [ ] **Step 5: 运行 Task 3 测试确认 GREEN**

Run: `node --test tests/pages/breast-awareness-page.test.js tests/static/global-font-size-styles.test.js`

Expected: 全部 PASS。

- [ ] **Step 6: 提交 Task 3**

```bash
git add miniprogram/subpackages/breast-awareness/pages/home/home.wxml miniprogram/subpackages/breast-awareness/pages/home/home.wxss tests/pages/breast-awareness-page.test.js
git commit -m "feat: add awareness keyword batch controls"
```

### Task 4: OpenSpec、发布校验与开发者工具预览

**Files:**
- Modify: `openspec/changes/add-awareness-topic-navigation/tasks.md`

**Interfaces:**
- Consumes: Tasks 1–3 的完整功能。
- Produces: apply-ready 任务完成记录、完整验证证据和微信开发者工具预览结果。

- [ ] **Step 1: 运行聚焦测试**

Run: `node --test tests/domain/awareness-topic-navigation.test.js tests/content/breast-awareness-content.test.js tests/pages/breast-awareness-page.test.js`

Expected: 0 failures。

- [ ] **Step 2: 运行全量测试**

Run: `npm test`

Expected: 0 failures。

- [ ] **Step 3: 运行发布校验和格式检查**

Run: `npm run verify && git diff --check`

Expected: `RESULT=PASS`、主包不超过 1.8 MiB、退出码 0。

- [ ] **Step 4: 完成并严格校验 OpenSpec**

勾选 `openspec/changes/add-awareness-topic-navigation/tasks.md` 中经过验证的所有任务，然后运行：

```bash
openspec validate add-awareness-topic-navigation --strict
```

Expected: strict validation PASS。

- [ ] **Step 5: 微信开发者工具编译预览**

打开当前工作树项目，编译后进入日常乳腺关注页。验证首批 7 个关键词、“换一批”循环、至少一个文章概览关键词和一个详细小节关键词的展开滚动，并检查标准、大字、特大字和窄屏布局。

- [ ] **Step 6: 提交验证记录**

```bash
git add openspec/changes/add-awareness-topic-navigation docs/superpowers/plans/2026-08-09-awareness-topic-navigation.md
git commit -m "docs: record awareness topic navigation delivery"
```

### Delivery Record (2026-08-09)

- Focused navigation tests passed: 26 tests, 0 failures.
- The initially over-budget `miniprogram/domain/awareness-topic-navigation.js` was equivalently minified with the locked `terser@5.49.0`, from 2,339 to 1,429 bytes (910 bytes saved).
- Full `npm test` passed: 736 tests, 0 failures.
- `npm run verify` passed with `main_package_bytes=1887378`, 58 bytes below the 1.8 MiB limit; `git diff --check` passed.
- `openspec validate add-awareness-topic-navigation --strict` passed.
- WeChat DevTools CLI preview completed successfully and generated a 47,150-byte QR image plus 1,086-byte preview info file. DevTools compiled the main package at 1,738,085 bytes and the breast-awareness subpackage at 522,871 bytes; no version upload occurred.
- Official `miniprogram-automator` verified the ready breast-awareness route, the initial seven keywords, ordered batch cycling (0→1→2→0), and section navigation with restartable alternating feedback. Standard, large, and extra-large runtime layouts loaded ready with seven keywords each; large and extra-large screenshots showed no text or button overflow. The review follow-up additionally verified an iPhone 5 runtime viewport at 320 pixels with extra-large text, seven in-bounds keyword buttons, no horizontal overflow, and saved reduced-motion rendering; complete evidence is recorded in `.superpowers/sdd/2026-08-09-awareness-topic-navigation/task-4-report.md`.
