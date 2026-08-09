# 日常乳腺关注科普扩充 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将日常乳腺关注资料扩展为 9 个有权威来源、可分层阅读且保持医学边界的图文主题。

**Architecture:** 保留现有日常关注子包与卡片展开交互，在文章对象上增加 `keyPoints`、`sections`、`actions` 和 `doctorQuestions`，由页面统一渲染。公开来源继续通过全局来源注册表解析，两张新增图片只进入子包，既有本机数据与路由不变。

**Tech Stack:** 微信小程序原生 WXML/WXSS/CommonJS、Node.js `node:test`、OpenSpec、JPEG 本地资源。

## Global Constraints

- 不生成个人诊断、风险等级、固定筛查频率、饮食处方或治疗建议。
- 不声称某种食物能够“抑制雌激素”、预防乳腺癌或替代医学干预。
- 普通豆制品与浓缩补品必须分开解释；不得要求用户自行停用避孕药、补品或其他药物。
- 亚洲人群语境不得用于推断个人乳腺密度或推荐统一检查路径。
- 所有文章必须显示权威公开来源、完整免责声明、本地图片、替代文本与说明。
- 不修改观察卡、治疗记录、宠物成长和本机模式数据结构。
- 当前共享工作树含既有未提交改动；只修改计划列出的文件，不自动提交或覆盖无关内容。

---

### Task 1: Establish source and content contracts

**Files:**
- Modify: `tests/content/breast-awareness-content.test.js`
- Modify: `tests/content/science-sources.test.js`
- Modify: `miniprogram/content/science/science-sources.js`

**Interfaces:**
- Consumes: `getScienceSource(sourceId: string): ScienceSource | null`
- Produces: source IDs used by all nine awareness articles

- [ ] **Step 1: Write failing source and article-contract tests**

```js
assert.equal(AWARENESS_ARTICLES.length, 9)
for (const article of AWARENESS_ARTICLES) {
  assert.ok(article.keyPoints.length >= 3)
  assert.ok(article.sections.length >= 2)
  assert.ok(article.actions.length >= 2)
  assert.ok(article.doctorQuestions.length >= 2)
}
for (const sourceId of REQUIRED_AWARENESS_SOURCE_IDS) {
  assert.ok(getScienceSource(sourceId), sourceId)
}
```

- [ ] **Step 2: Run tests and verify RED**

Run: `node --test tests/content/breast-awareness-content.test.js tests/content/science-sources.test.js`

Expected: FAIL because there are seven articles, layered fields are absent, and the new source IDs are not registered.

- [ ] **Step 3: Register authoritative sources**

Add source definitions for WHO/CDC breast awareness, NCI prevention and activity, WCRF soy evidence, National Health Commission screening context and ultrasound quality. Keep every URL HTTPS and metadata immutable through the existing registry construction.

- [ ] **Step 4: Run the source test and verify the registry portion passes**

Run: `node --test tests/content/science-sources.test.js`

Expected: PASS with the updated exact source count and traceability assertions.

### Task 2: Implement the nine layered articles

**Files:**
- Modify: `miniprogram/subpackages/breast-awareness/content.js`
- Test: `tests/content/breast-awareness-content.test.js`

**Interfaces:**
- Consumes: source IDs from Task 1 and existing `illustration(id, alt)` helper
- Produces: `getAwarenessArticles(): AwarenessArticle[]`, where each article includes `body`, `keyPoints`, `sections`, `actions`, `doctorQuestions`, resolved `sources`, `disclaimer`, and `illustration`

- [ ] **Step 1: Add focused failing safety tests**

```js
const copy = JSON.stringify(AWARENESS_ARTICLES)
assert.equal(/食物.*抑制.*雌激素|豆浆.*不能喝|熬夜.*导致.*乳腺癌/.test(copy), false)
assert.match(copy, /自我观察不是筛查/)
assert.match(copy, /超声.*操作者|扫查.*经验/)
assert.match(copy, /预防性.*不可逆|风险降低手术.*不可逆/)
```

- [ ] **Step 2: Run the content test and verify RED**

Run: `node --test tests/content/breast-awareness-content.test.js`

Expected: FAIL on missing layered fields and the two missing article IDs.

- [ ] **Step 3: Implement the seven expanded and two new articles**

Use the common object shape:

```js
{
  id,
  title,
  summary,
  body,
  keyPoints: ['…'],
  sections: [{ title: '…', paragraphs: ['…'], bullets: ['…'] }],
  actions: ['…'],
  doctorQuestions: ['…'],
  sources: ['source-id'],
  illustration: illustration(id, '…')
}
```

Keep self-observation non-diagnostic; distinguish density from ethnicity; explain ultrasound operator dependence without dismissing its clinical value; frame soy, supplements, alcohol, weight, activity and sleep accurately; balance family history, BRCA, irreversible risk-reducing surgery and oral-contraceptive benefits/risks.

- [ ] **Step 4: Run the content tests and verify GREEN**

Run: `node --test tests/content/breast-awareness-content.test.js tests/content/science-sources.test.js`

Expected: PASS.

### Task 3: Render layered articles and add two illustrations

**Files:**
- Modify: `tests/pages/breast-awareness-page.test.js`
- Modify: `miniprogram/subpackages/breast-awareness/pages/home/home.wxml`
- Modify: `miniprogram/subpackages/breast-awareness/pages/home/home.wxss`
- Create: `miniprogram/subpackages/breast-awareness/assets/illustrations/modifiable-risk.jpg`
- Create: `miniprogram/subpackages/breast-awareness/assets/illustrations/risk-and-genetics.jpg`

**Interfaces:**
- Consumes: layered `articles` returned by `getAwarenessArticles()`
- Produces: an expanded card that renders all layers and source metadata in a deterministic order

- [ ] **Step 1: Write a failing template test**

```js
for (const binding of ['item.keyPoints', 'item.sections', 'item.actions', 'item.doctorQuestions']) {
  assert.match(wxml, new RegExp(binding.replace('.', '\\.'), 'u'))
}
assert.match(wxml, /source\.institution/)
assert.match(wxml, /source\.year/)
```

- [ ] **Step 2: Run the page test and verify RED**

Run: `node --test tests/pages/breast-awareness-page.test.js`

Expected: FAIL because the existing template only renders `body` and source title.

- [ ] **Step 3: Update WXML and WXSS**

Render “一分钟了解”“详细说明”“可以这样做”“可以和医生讨论”“公开来源” as block sections. Use block-level text, wrapping lists, visible focus/tap boundaries, `line-height >= 1.6`, and no fixed heights that clip large-font content.

- [ ] **Step 4: Create the two 640×480 JPEG illustrations**

Create calm original watercolor information images without text, risk meters, tumors, diagnostic color coding or frightening anatomy. Verify dimensions and keep both files inside the breast-awareness subpackage.

- [ ] **Step 5: Run page/content tests and verify GREEN**

Run: `node --test tests/pages/breast-awareness-page.test.js tests/content/breast-awareness-content.test.js`

Expected: PASS, including the asset existence and accessibility assertions.

### Task 4: Validate the release boundary

**Files:**
- Modify: `openspec/changes/expand-breast-awareness-education/tasks.md`
- Verify: all files changed in Tasks 1–3

**Interfaces:**
- Consumes: completed content, UI and image assets
- Produces: apply-ready verified change with recorded evidence

- [ ] **Step 1: Run focused tests**

Run: `node --test tests/content/breast-awareness-content.test.js tests/content/science-sources.test.js tests/pages/breast-awareness-page.test.js`

Expected: PASS with zero failures.

- [ ] **Step 2: Run full verification**

Run: `npm test && npm run verify`

Expected: all Node tests pass and verification reports `RESULT=PASS`, including package-size checks.

- [ ] **Step 3: Validate OpenSpec and whitespace**

Run: `openspec validate expand-breast-awareness-education --strict && git diff --check`

Expected: both commands exit 0.

- [ ] **Step 4: Review scope and mark tasks complete**

Inspect `git status --short` and file-specific diffs; mark only verified checklist entries as complete. Do not stage or commit unrelated pre-existing worktree changes.
