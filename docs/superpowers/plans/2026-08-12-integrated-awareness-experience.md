# Integrated Awareness Experience Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把“日常乳腺关注”从孤立的科普页升级为具有全局字号、完整文章、独立记录中心、同一只小舟和模式化“我的”的完整本机体验，同时不改变治疗记录、宠物成长或医疗判断边界。

**Architecture:** 使用一个纯函数主导航解析器统一两种体验模式；日常长文和图片留在 breast-awareness 分包，观察卡/睡眠/体重记录中心放在 wellness 分包以避免跨分包引用；主包只保留隐私白名单摘要和共享小舟/“我的”逻辑。所有写入继续由原仓库负责，跨页面只使用只读投影。

**Tech Stack:** 原生微信小程序 JavaScript/WXML/WXSS、CommonJS、Node.js 内置 `node:test`、现有本机 repository 与 `withFontSizePreference`、OpenSpec、微信开发者工具 CLI。

## Global Constraints

- 在 `/Users/xietian/Documents/protection/canoe/.worktrees/main-preview` 执行；保留且不得暂存现有 `project.config.json` 本地改动。
- 严格 TDD：每个行为先写失败测试并实际看到预期失败，再写最小实现；每个任务完成后做聚焦测试、`git diff --check` 和独立提交。
- 不新增云端、账号、远程图片、AI 医疗判断或第二套字号存储；不修改 1–8 阶段、治疗方案/日历、`HealthEvent`、pet progress 或既有 wellness 存储结构。
- 微信分包不能互相引用：breast-awareness 分包不得 require wellness 分包；统一记录中心放入 wellness 分包，只 require 主包的 journey 仓库和自身 wellness 仓库。
- “最近睡眠/体重”统一定义为以本机自然日计算、包含今天在内的最近 30 天；跨页面摘要只暴露布尔值，不暴露记录日期和数值。
- 小舟白名单固定为 `observationCount`、`latestObservationDate`、`hasPrepareConsultation`、`hasRecentSleep`、`hasRecentWeight`。备注、具体变化、家族史、遗传信息、检查结果、体重数值、睡眠时间/时长/趋势不得进入宠物控制器、回复上下文、历史、日志或进度存储。
- 观察卡新增、编辑、重试、删除均不得调用 `registerPetRecord`、`syncPetProgress`、治疗庆祝或 `HealthEvent` 写入。
- 医学内容实施时必须重新核对公开权威原始资料；只使用可追溯且允许随包分发的图片，记录机构、原始链接、年份和授权/公有领域说明。不得输出个人诊断、风险等级、固定筛查频率、自动 BI-RADS 解读或食物“抑制雌激素/抗癌”承诺。
- 本功能不自行修改版本号；沿用当前 release 元数据，版本提交或上传需另有明确授权。

## File Structure

### New files

- `miniprogram/domain/primary-navigation.js` — 两种模式的四入口标签、路由和跳转方式的唯一纯函数契约。
- `tests/domain/primary-navigation.test.js` — 模式、入口、旧用户默认和非法输入测试。
- `miniprogram/domain/awareness-experience-summary.js` — 三类记录的显示投影、分类、排序、局部错误和宠物/资料白名单摘要。
- `tests/domain/awareness-experience-summary.test.js` — 日期边界、错误隔离和敏感字段排除测试。
- `miniprogram/subpackages/wellness/pages/center/center.{js,json,wxml,wxss}` — 日常记录中心、观察卡表单及 sleep/weight 跳转。
- `tests/pages/awareness-record-center.test.js` — 中心控制器、表单、路由、字号和不游戏化测试。
- `miniprogram/subpackages/breast-awareness/content/article-schema.js` — 十六篇文章统一结构验证和防御性克隆。
- `miniprogram/subpackages/breast-awareness/content/articles-changes.js` — 日常变化、自我观察、疼痛、乳头、皮肤和生命阶段。
- `miniprogram/subpackages/breast-awareness/content/articles-screening.js` — 筛查、密度/影像、BI-RADS 和随访用语。
- `miniprogram/subpackages/breast-awareness/content/articles-findings.js` — 结节/纤维腺瘤、囊肿和常见报告用语。
- `miniprogram/subpackages/breast-awareness/content/articles-decisions.js` — 预约、就诊准备、可改变风险、遗传/风险因素。
- `miniprogram/subpackages/breast-awareness/pages/article/article.{js,json,wxml,wxss}` — 独立完整文章页和段落定位。
- `miniprogram/subpackages/breast-awareness/pages/profile/profile.{js,json,wxml,wxss}` — 年龄段/家族史资料编辑页。
- `miniprogram/subpackages/breast-awareness/assets/illustrations/ATTRIBUTION.md` — 每张专业公开图片的来源与授权记录。

### Modified files

- `miniprogram/subpackages/breast-awareness/content.js`, `sources.js`, `domain/awareness-topic-navigation.js` — 聚合十六篇目录、文章读取和精确文章路由。
- `miniprogram/subpackages/breast-awareness/pages/home/home.{js,json,wxml,wxss}` — 首页去除长文和表单，增加字号、目录、摘要和资料/记录入口。
- `miniprogram/components/bottom-nav/bottom-nav.{js,wxml,wxss}` — 模式感知四入口和小舟几何图标。
- `miniprogram/repositories/local-pet-repository.js`, `pet-repository.js` — 读取白名单日常摘要，不改变成长接口。
- `miniprogram/pages/companion/companion.{js,wxml,wxss}` — 同一小屋的 awareness 分支。
- `miniprogram/pages/profile/profile.{js,json,wxml,wxss}` — 模式摘要、快捷入口与无损切换。
- `miniprogram/pages/journey/journey.js`, `miniprogram/pages/treatment-calendar/treatment-calendar.js` — 接入集中主导航并添加小舟入口。
- `miniprogram/app.json` — 注册文章、日常资料和记录中心页面。
- 现有 awareness/content/page/component/profile/companion/journey/calendar/app 静态与控制器测试 — 更新为新契约并保留回归断言。

---

## Task 1: 建立集中模式感知主导航契约

**Files:**

- Create: `miniprogram/domain/primary-navigation.js`
- Create: `tests/domain/primary-navigation.test.js`

**Interfaces:**

```js
resolvePrimaryNavigation(mode) // -> { ok, data: { mode, items } } | failure
resolvePrimaryDestination(mode, itemId) // -> { ok, data: { id, label, iconType, route, method } } | failure
```

入口 ID 固定为 `journey`、`record`、`companion`、`profile`，避免破坏现有 active 值；`journey` 在 awareness 模式显示“关注”。目标固定如下：

```js
const ROUTES = {
  awareness: {
    journey: '/pages/breast-awareness/breast-awareness',
    record: '/subpackages/wellness/pages/center/center'
  },
  'care-journey': {
    journey: '/pages/journey/journey',
    record: '/pages/treatment-calendar/treatment-calendar'
  },
  companion: '/pages/companion/companion',
  profile: '/pages/profile/profile'
}
```

- [ ] **Step 1: 写两种模式的失败测试。**

```js
test('primary navigation exposes four stable mode-aware destinations', () => {
  const awareness = resolvePrimaryNavigation('awareness')
  assert.equal(awareness.ok, true)
  assert.deepEqual(awareness.data.items.map(({ id, label }) => [id, label]), [
    ['journey', '关注'], ['record', '记录'], ['companion', '小舟'], ['profile', '我的']
  ])
  assert.equal(resolvePrimaryDestination('awareness', 'record').data.route,
    '/subpackages/wellness/pages/center/center')
  assert.equal(resolvePrimaryDestination('care-journey', 'record').data.route,
    '/pages/treatment-calendar/treatment-calendar')
})
```

- [ ] **Step 2: 写非法模式、非法入口和防御性克隆测试。** 验证 `undefined/null/''` 按旧用户规则解析为 `care-journey`；畸形字符串返回 `INVALID_EXPERIENCE_MODE`，无效入口返回 `INVALID_PRIMARY_DESTINATION`；修改一次返回值不影响下次调用。
- [ ] **Step 3: 运行 `node --test tests/domain/primary-navigation.test.js`。** 预期：因模块不存在而 FAIL。
- [ ] **Step 4: 实现最小纯函数。** 复用 `normalizeExperienceMode`；不读取 storage、不调用 `wx`，并冻结内部常量。
- [ ] **Step 5: 再运行聚焦测试。** 预期：全部 PASS；再运行 `git diff --check`。
- [ ] **Step 6: 提交。**

```bash
git add miniprogram/domain/primary-navigation.js tests/domain/primary-navigation.test.js
git commit -m "feat: define mode-aware primary navigation"
```

---

## Task 2: 建立日常记录投影与隐私白名单摘要

**Files:**

- Create: `miniprogram/domain/awareness-experience-summary.js`
- Create: `tests/domain/awareness-experience-summary.test.js`

**Interfaces:**

```js
buildAwarenessRecordProjection({ observationsResult, sleepResult, weightResult })
// -> { items, counts, sources: { observation, sleep, weight } }

buildAwarenessCompanionSummary({ observations, sleepSessions, weightRecords, today })
// -> exactly five whitelist fields
```

统一显示卡只允许：

```js
{ id, sourceId, type, localDate, title, statusLabel, route }
```

- [ ] **Step 1: 写排序和四分类测试。** 构造跨三类、跨日期数据，要求全部列表按 `localDate` 降序并以 `id` 稳定打破同日平局，counts 为 `{ all, observation, sleep, weight }`。
- [ ] **Step 2: 写局部失败测试。** 传入 sleep failure、其他 success，要求 observation/weight 仍在 items，`sources.sleep` 保留原错误且不会变成空成功。
- [ ] **Step 3: 写隐私测试。** 使用包含 `note: 'private-change'`、`valueKg: 62.4`、睡眠起止时间、家族史和影像文本的输入，断言：

```js
const summary = buildAwarenessCompanionSummary(input)
assert.deepEqual(Object.keys(summary).sort(), [
  'hasPrepareConsultation', 'hasRecentSleep', 'hasRecentWeight',
  'latestObservationDate', 'observationCount'
].sort())
assert.doesNotMatch(JSON.stringify(summary), /private-change|62\.4|sleepAt|familyHistory|BI-RADS/)
```

- [ ] **Step 4: 写 30 天本机自然日边界测试。** `today='2026-08-12'` 时，`2026-07-14` 为最近记录、`2026-07-13` 不是；无有效记录返回 false，未来日期不计 recent。
- [ ] **Step 5: 运行 `node --test tests/domain/awareness-experience-summary.test.js`。** 预期：因模块不存在 FAIL。
- [ ] **Step 6: 实现最小投影。** 使用现有本地日期校验/比较辅助，任何原始对象都只在函数栈内读取；返回新对象，不修改输入。
- [ ] **Step 7: 运行聚焦测试和 `git diff --check`。** 预期：PASS。
- [ ] **Step 8: 提交。**

```bash
git add miniprogram/domain/awareness-experience-summary.js tests/domain/awareness-experience-summary.test.js
git commit -m "feat: project privacy-safe awareness summaries"
```

---

## Task 3: 新增日常记录中心并迁移观察卡操作

**Files:**

- Create: `miniprogram/subpackages/wellness/pages/center/center.js`
- Create: `miniprogram/subpackages/wellness/pages/center/center.json`
- Create: `miniprogram/subpackages/wellness/pages/center/center.wxml`
- Create: `miniprogram/subpackages/wellness/pages/center/center.wxss`
- Create: `tests/pages/awareness-record-center.test.js`
- Modify: `miniprogram/app.json`
- Modify: `tests/pages/breast-awareness-page.test.js`
- Modify: `tests/static/font-size-control-integration.test.js`

**Controller contract:**

```js
createAwarenessRecordCenterDefinition({
  journeyRepository,
  wellnessRepository,
  now,
  wxApi
})
```

页面分别调用 `listAwarenessObservations()`、`listSleepSessions()`、`listWeightRecords()`，每项用独立 safe invoke 包裹；不得将 `Promise.all` 的一个 rejection 扩散为全页失败。

- [ ] **Step 1: 写首次加载失败测试。** awareness 模式且无 treatment stage 时应成功加载三个空列表，不触发 onboarding；care 模式直接拒绝为 `MODE_MISMATCH`，由导航路由到治疗日历。
- [ ] **Step 2: 写局部错误和筛选测试。** sleep read failure 时 observation/weight 可见；点击“全部/观察卡/睡眠/体重”只改变 visible items，不重读或改写失败仓库。
- [ ] **Step 3: 写观察卡 CRUD 测试。** 保存前要求本机同意；新增/更新/删除只调用 journey 仓库对应方法，成功后重新读取投影，并显示“已经帮你记下，可以带给医生看看”。
- [ ] **Step 4: 写不游戏化测试。** 注入会抛错的 `registerPetRecord`、health repository 和 celebration service，完成 observation CRUD 后断言它们从未被调用。
- [ ] **Step 5: 写 sleep/weight 路由测试。** sleep 跳 `/subpackages/wellness/pages/record/record?type=sleep`，weight 跳 `?type=weight`，趋势/提醒继续使用既有页面。
- [ ] **Step 6: 写静态页面测试。** `center.json` 注册 `font-size-control` 和 `bottom-nav`；WXML 有原生 date picker、四个 tabs、retry、空状态和可增高按钮；WXSS 不使用固定单行高度截断正文。
- [ ] **Step 7: 运行：**

```bash
node --test tests/pages/awareness-record-center.test.js tests/repositories/local-wellness-repository.test.js tests/domain/breast-awareness.test.js
```

预期：新页面模块/注册缺失而 FAIL，既有仓库测试继续 PASS。

- [ ] **Step 8: 实现控制器和页面。** 将当前 awareness home 中的观察卡 draft/编辑/删除逻辑移动到 center；内部原始 observation 仅用于编辑，不放进汇总/宠物状态。将 `pages/center/center` 追加到 wellness 分包 pages 数组末尾，保留既有 record/trends/reminders 顺序。
- [ ] **Step 9: 运行聚焦测试和 `git diff --check`。** 预期：PASS。
- [ ] **Step 10: 提交。**

```bash
git add miniprogram/subpackages/wellness/pages/center miniprogram/app.json \
  tests/pages/awareness-record-center.test.js tests/pages/breast-awareness-page.test.js \
  tests/static/font-size-control-integration.test.js
git commit -m "feat: add awareness record center"
```

---

## Task 4: 扩展为十六篇结构化、可追溯科普

**Files:**

- Create: `miniprogram/subpackages/breast-awareness/content/article-schema.js`
- Create: `miniprogram/subpackages/breast-awareness/content/articles-changes.js`
- Create: `miniprogram/subpackages/breast-awareness/content/articles-screening.js`
- Create: `miniprogram/subpackages/breast-awareness/content/articles-findings.js`
- Create: `miniprogram/subpackages/breast-awareness/content/articles-decisions.js`
- Create: `miniprogram/subpackages/breast-awareness/assets/illustrations/ATTRIBUTION.md`
- Create: seven new `.jpg` files under `miniprogram/subpackages/breast-awareness/assets/illustrations/`
- Modify: `miniprogram/subpackages/breast-awareness/content.js`
- Modify: `miniprogram/subpackages/breast-awareness/sources.js`
- Modify: `tests/content/breast-awareness-content.test.js`

**Article contract:**

```js
{
  id, title, category, summary, readMinutes,
  oneMinute, sections, observeAndRecord,
  careGuidance: { appointment, urgent },
  doctorQuestions, discoverKeywords,
  illustration, sources, disclaimer
}
```

必须包含以下 16 个稳定 ID：

```js
[
  'daily-changes', 'self-awareness-boundaries', 'screening-and-symptoms',
  'lumps-and-fibroadenoma', 'dense-breasts-and-imaging',
  'when-to-make-an-appointment', 'prepare-for-consultation',
  'modifiable-risk', 'risk-and-genetics', 'breast-pain-cycles',
  'nipple-changes', 'skin-appearance-changes',
  'cysts-and-common-wording', 'birads-boundaries',
  'life-stage-changes', 'follow-up-wording'
]
```

- [ ] **Step 1: 先更新目录测试。** 断言 16 个稳定 ID、唯一标题、`readMinutes` 为 2–15 的整数，所有数组非空，每篇含 appointment/urgent、至少两个医生问题、一个本地 jpg 和完整来源。
- [ ] **Step 2: 增加来源与图片归属测试。** 每个 source 必须含 `institution/title/year/url`；每个 illustration 的文件必须存在，且 `ATTRIBUTION.md` 包含该文件名、机构、原始 URL 和授权说明。
- [ ] **Step 3: 增加医学安全静态扫描。** 禁止个人确诊/高低风险、统一固定筛查频率、自动解释个人 BI-RADS、豆浆致癌、菌菇或食物抑制雌激素、补品预防/治疗癌症等表达。
- [ ] **Step 4: 运行 `node --test tests/content/breast-awareness-content.test.js`。** 预期：文章数和结构断言 FAIL。
- [ ] **Step 5: 用互联网核对权威一手资料。** 优先 NHC/国家癌症中心、WHO/IARC、NCI、ACS、ACR、NHS；逐条记录访问页、机构、标题、年份。技术/医学检索只使用官方页面或正式指南，不用营销、论坛或二手摘要。
- [ ] **Step 6: 实现 article schema 和四组内容文件。** `content.js` 保留 `AWARENESS_ARTICLES`、`getAwarenessArticles()` 兼容导出，并新增 `getAwarenessArticleById(id)`；所有读取返回防御性克隆。
- [ ] **Step 7: 加入七张专业公开图片。** 仅下载明确公有领域或可再分发素材；若官方图未授予再分发，则用同一权威资料制作原创非诊断示意图并在归属文件中写明“依据来源概念重绘”，不得复制受限图片。
- [ ] **Step 8: 压缩与检查图片。** 每张控制在实际可读尺寸和分包预算内；alt/caption 不含诊断或风险结论。
- [ ] **Step 9: 运行内容测试和 `npm run verify`。** 预期：PASS 且分包预算未超限。
- [ ] **Step 10: 提交。**

```bash
git add miniprogram/subpackages/breast-awareness/content.js \
  miniprogram/subpackages/breast-awareness/content \
  miniprogram/subpackages/breast-awareness/sources.js \
  miniprogram/subpackages/breast-awareness/assets/illustrations \
  tests/content/breast-awareness-content.test.js
git commit -m "feat: expand awareness reading library"
```

---

## Task 5: 新增独立文章/资料页并精简关注首页

**Files:**

- Create: `miniprogram/subpackages/breast-awareness/pages/article/article.{js,json,wxml,wxss}`
- Create: `miniprogram/subpackages/breast-awareness/pages/profile/profile.{js,json,wxml,wxss}`
- Modify: `miniprogram/subpackages/breast-awareness/pages/home/home.{js,json,wxml,wxss}`
- Modify: `miniprogram/domain/awareness-topic-navigation.js`
- Modify: `miniprogram/app.json`
- Modify: `tests/pages/breast-awareness-page.test.js`
- Modify: `tests/domain/awareness-topic-navigation.test.js`
- Modify: `tests/static/font-size-control-integration.test.js`
- Modify: `tests/static/global-font-size-page-coverage.test.js`

**Page contracts:**

```js
createAwarenessArticleDefinition({ getArticleById, wxApi })
createAwarenessProfileDefinition({ journeyRepository, wxApi })
```

- [ ] **Step 1: 写首页结构失败测试。** WXML 必须有 visible `font-size-control`、分类、摘要、`readMinutes`、“查看完整内容”、最近记录摘要和资料入口；不得再遍历 `item.sections` 或在首页渲染长正文。
- [ ] **Step 2: 写文章路由测试。** 点击卡片进入 `/subpackages/breast-awareness/pages/article/article?id=<id>`；关键词携带 `section=<index>`；未知/非法 ID 显示安全错误和“返回日常关注”，不替换成其他文章。
- [ ] **Step 3: 写文章完整结构测试。** WXML 依次渲染一分钟了解、详细说明、观察记录、预约/及时就医、医生问题、图片、来源/延伸阅读和免责声明；本地图片在断网时仍可读取。
- [ ] **Step 4: 写字号失败回滚测试。** 首页/文章/记录中心注册 `font-size-control`，复用 `onGlobalFontSizeChange`；storage write failure 后 `fontSizeClass` 保持旧值并显示错误。
- [ ] **Step 5: 写资料页测试。** 从首页进入独立资料页；保存继续调用 `saveAwarenessProfile`，年龄/家族史只生成讨论清单；不进入宠物上下文。
- [ ] **Step 6: 运行：**

```bash
node --test tests/pages/breast-awareness-page.test.js \
  tests/domain/awareness-topic-navigation.test.js \
  tests/static/font-size-control-integration.test.js \
  tests/static/global-font-size-page-coverage.test.js
```

预期：新页面、控件注册和路由断言 FAIL。

- [ ] **Step 7: 实现文章页、资料页和首页精简。** `article.onLoad` 先验证 ID，再获取内容；section 只允许非负整数且存在时滚动。首页观察卡表单删除，改为记录中心入口；资料表单移动到 profile 子页。
- [ ] **Step 8: 更新 topic navigation。** `resolveAwarenessKeywordTarget` 返回 `{ articleId, sectionIndex, route }`，route 固定到独立文章页；保留三批关键词顺序和换一批逻辑。
- [ ] **Step 9: 注册 breast-awareness 子包页面。** pages 顺序为 `pages/home/home`、`pages/article/article`、`pages/profile/profile`；保留主包兼容入口。
- [ ] **Step 10: 运行聚焦测试、`npm run verify` 和 `git diff --check`。** 预期：PASS。
- [ ] **Step 11: 提交。**

```bash
git add miniprogram/subpackages/breast-awareness/pages \
  miniprogram/domain/awareness-topic-navigation.js miniprogram/app.json \
  tests/pages/breast-awareness-page.test.js tests/domain/awareness-topic-navigation.test.js \
  tests/static/font-size-control-integration.test.js tests/static/global-font-size-page-coverage.test.js
git commit -m "feat: add complete awareness reading surfaces"
```

---

## Task 6: 让同一只小舟安全适配日常模式

**Files:**

- Modify: `miniprogram/repositories/local-pet-repository.js`
- Modify: `miniprogram/repositories/pet-repository.js`
- Modify: `miniprogram/pages/companion/companion.js`
- Modify: `miniprogram/pages/companion/companion.wxml`
- Modify: `miniprogram/pages/companion/companion.wxss`
- Modify: `miniprogram/domain/pet-interaction.js` only if awareness reply selection needs a new safe scene
- Modify: `tests/repositories/local-pet-repository.test.js`
- Modify: `tests/repositories/pet-repository.test.js`
- Modify: `tests/pages/companion-page.test.js`
- Modify: `tests/domain/pet-interaction.test.js` only when the selector changes

**Repository addition:**

```js
getAwarenessSummary()
// Promise<{ ok: true, data: {
//   observationCount, latestObservationDate,
//   hasPrepareConsultation, hasRecentSleep, hasRecentWeight
// }}> | failure
```

- [ ] **Step 1: 写本机宠物仓库隐私测试。** 用真实形状的 observation/wellness envelopes，断言只返回五字段；畸形任一 cache 返回 `STORAGE_READ_FAILED` 且 storage `set/remove` 未调用。
- [ ] **Step 2: 写 awareness controller 加载测试。** mode 为 awareness、无 stage 时小屋可打开；治疗 health/reminder/plan/reconciliation 依赖设置为 throw，断言从未调用；pet profile/progress/room 仍加载。
- [ ] **Step 3: 写视图差异测试。** awareness 隐藏“最近安排”“一起收好了 N 条治疗/健康记录”和治疗烟花；显示“日常关注”“去记录”“看看资料”等安全入口。care-journey 现有 WXML 和任务仍可见。
- [ ] **Step 4: 写交互隐私测试。** reply context 只能收到 mode 和五字段；使用敏感 marker 后扫描 controller data、selected reply、history write、progress write，均不得出现 marker 或具体健康数值。
- [ ] **Step 5: 写不增长测试。** 保存/更新/删除 observation 前后 `processedEventIds`、level、rewards 不变；既有 sleep/weight 日期级同步测试仍 PASS。
- [ ] **Step 6: 运行：**

```bash
node --test tests/repositories/local-pet-repository.test.js \
  tests/repositories/pet-repository.test.js tests/pages/companion-page.test.js \
  tests/domain/pet-interaction.test.js tests/domain/pet-growth.test.js
```

预期：`getAwarenessSummary` 和 awareness 分支缺失而 FAIL。

- [ ] **Step 7: 实现仓库白名单读取。** 复用 local-pet 已有 wellness envelope 校验；新增 awareness observation store 校验并调用 Task 2 纯摘要构建器。把方法加入 `PUBLIC_METHODS` 和 unavailable repository。
- [ ] **Step 8: 实现 awareness 小屋分支。** `load()` 先读取 consent/mode；awareness 分支不读 treatment repositories，care 分支保持原调用顺序。WXML 用 `experienceMode` 条件渲染，不创建第二个 avatar 或 room。
- [ ] **Step 9: 添加简短日常安全回应。** 只根据 `hasPrepareConsultation/hasRecentSleep/hasRecentWeight` 和日期级摘要选择；候选不足保持通用陪伴，不推断观察内容。
- [ ] **Step 10: 运行聚焦测试、`git diff --check`。** 预期：全部 PASS。
- [ ] **Step 11: 提交。**

```bash
git add miniprogram/repositories/local-pet-repository.js \
  miniprogram/repositories/pet-repository.js miniprogram/pages/companion \
  miniprogram/domain/pet-interaction.js tests/repositories/local-pet-repository.test.js \
  tests/repositories/pet-repository.test.js tests/pages/companion-page.test.js \
  tests/domain/pet-interaction.test.js
git commit -m "feat: adapt companion to awareness mode"
```

仅暂存实际改动文件；如果 `pet-interaction` 未变，不把它加入提交。

---

## Task 7: 扩展“我的”并实现无损模式切换

**Files:**

- Modify: `miniprogram/pages/profile/profile.js`
- Modify: `miniprogram/pages/profile/profile.json`
- Modify: `miniprogram/pages/profile/profile.wxml`
- Modify: `miniprogram/pages/profile/profile.wxss`
- Modify: `tests/pages/profile-page.test.js`
- Modify: `tests/repositories/local-journey-repository.test.js` only for switch/read-failure coverage

**Awareness view model:**

```js
{
  experienceMode: 'awareness',
  observationCount,
  latestObservationDate,
  awarenessProfileComplete,
  shortcuts: ['awareness', 'records', 'companion', 'font']
}
```

资料完善规则固定为：默认资料 `createdAt === 0 && updatedAt === 0` 为未完善；任意一次成功保存后 `updatedAt > 0` 为已完善，不根据用户选择“不愿透露”推断缺失。

- [ ] **Step 1: 写 awareness profile 加载测试。** 无 stage 但 mode=awareness 时成功；显示五字段安全摘要和资料状态，不要求 treatment repositories。
- [ ] **Step 2: 写 care profile 回归测试。** 继续显示当前阶段和治疗入口；日常资料按钮打开 `/pages/breast-awareness/breast-awareness?preview=1` 且不调用 `saveExperienceMode`。
- [ ] **Step 3: 写 awareness 快捷入口测试。** 日常资料不带 preview；记录去 wellness center；小舟去共享 companion；字号仍由现有组件管理。
- [ ] **Step 4: 写 care -> awareness 切换测试。** 必须先调用确认弹窗；确认后 `saveExperienceMode('awareness')` 成功才 `reLaunch` 日常首页。取消不写入、不跳转。
- [ ] **Step 5: 写 awareness -> care 测试。** 只进入 onboarding 阶段选择路径并展示“不删除资料”说明；在阶段确认前不改 mode。
- [ ] **Step 6: 写失败原子性测试。** mode write/read-back failure 后仍显示原 mode/items，未 reLaunch，stage/observation/wellness/pet repo 的 delete/clear 均未调用。
- [ ] **Step 7: 运行 `node --test tests/pages/profile-page.test.js tests/repositories/local-journey-repository.test.js`。** 预期：新摘要和切换断言 FAIL。
- [ ] **Step 8: 实现模式化 view model、四快捷入口和显式确认。** 所有仓库结果用 safe result 处理；失败状态带 retry，不能把损坏 mode 当 care。
- [ ] **Step 9: 运行聚焦测试和 `git diff --check`。** 预期：PASS。
- [ ] **Step 10: 提交。**

```bash
git add miniprogram/pages/profile tests/pages/profile-page.test.js
git add tests/repositories/local-journey-repository.test.js  # 仅当该文件实际修改
git commit -m "feat: integrate awareness into profile"
```

---

## Task 8: 接入四入口底部导航与兼容路由

**Files:**

- Modify: `miniprogram/components/bottom-nav/bottom-nav.js`
- Modify: `miniprogram/components/bottom-nav/bottom-nav.wxml`
- Modify: `miniprogram/components/bottom-nav/bottom-nav.wxss`
- Modify: `miniprogram/pages/journey/journey.js`
- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.js`
- Modify: `miniprogram/pages/companion/companion.js`
- Modify: `miniprogram/pages/profile/profile.js`
- Modify: `miniprogram/subpackages/breast-awareness/pages/home/home.js`
- Modify: `miniprogram/subpackages/wellness/pages/center/center.js`
- Modify: relevant page `.json/.wxml`
- Modify: `tests/static/components.test.js`
- Modify: `tests/pages/journey-page.test.js`
- Modify: `tests/pages/treatment-calendar-page.test.js`
- Modify: `tests/pages/companion-page.test.js`
- Modify: `tests/pages/profile-page.test.js`
- Modify: `tests/pages/breast-awareness-page.test.js`
- Modify: `tests/pages/awareness-record-center.test.js`

- [ ] **Step 1: 写 component 失败测试。** mode=awareness/care 时 `items` 分别为四标签；onTap 只接受四个 ID；WXML 有小舟几何图标且无 emoji/font glyph；safe-bottom 逻辑保持。
- [ ] **Step 2: 写六个主页面路由测试。** 每页从 repository 读取已验证 mode，把 mode 传给 bottom-nav，并通过 `resolvePrimaryDestination()` 决定 route/method；页面内不再硬编码 awareness/care record 目标。
- [ ] **Step 3: 写旧用户和错误测试。** mode key 缺失进入 care；storage read/malformed failure 显示 retry，不能 reLaunch awareness 或 care；awareness 无 stage 点击 record 不去 onboarding。
- [ ] **Step 4: 运行：**

```bash
node --test tests/static/components.test.js tests/pages/journey-page.test.js \
  tests/pages/treatment-calendar-page.test.js tests/pages/companion-page.test.js \
  tests/pages/profile-page.test.js tests/pages/breast-awareness-page.test.js \
  tests/pages/awareness-record-center.test.js
```

预期：3 项旧导航断言、新 companion 入口和集中路由断言 FAIL。

- [ ] **Step 5: 更新 bottom-nav。** 新增 `mode` property observer，调用 Task 1 解析器；默认 care；active ID 继续使用 `journey/record/companion/profile`；增加 pet 的纯 WXSS 图形和四等分/可换行布局。
- [ ] **Step 6: 更新主页面。** 只在 load/retry 时读取 mode；失败保持页面；`onNavSelect` 只消费 resolver 返回值并调用指定的 `reLaunch` 或 `navigateTo`。
- [ ] **Step 7: 保留兼容入口语义。** `/pages/breast-awareness/breast-awareness`：care 用户以 `preview=1` 打开只读资料且 mode 不变；awareness 用户正常打开；非法 mode 只显示 retry。
- [ ] **Step 8: 运行聚焦测试、`npm run verify` 和 `git diff --check`。** 预期：PASS，无页面未注册/组件缺失。
- [ ] **Step 9: 提交。**

```bash
git add miniprogram/components/bottom-nav miniprogram/pages/journey \
  miniprogram/pages/treatment-calendar miniprogram/pages/companion \
  miniprogram/pages/profile miniprogram/subpackages/breast-awareness/pages/home \
  miniprogram/subpackages/wellness/pages/center tests/static/components.test.js \
  tests/pages/journey-page.test.js tests/pages/treatment-calendar-page.test.js \
  tests/pages/companion-page.test.js tests/pages/profile-page.test.js \
  tests/pages/breast-awareness-page.test.js tests/pages/awareness-record-center.test.js
git commit -m "feat: connect mode-aware primary navigation"
```

---

## Task 9: 完整回归、布局矩阵和微信开发者工具验收

**Files:**

- Modify: `tests/static/global-font-size-page-coverage.test.js`
- Modify: `tests/static/font-size-control-integration.test.js`
- Modify: `tests/static/components.test.js`
- Modify: `docs/testing/quick-release-checklist.md` or create a dated awareness verification report if the checklist should remain historical
- Modify: `openspec/changes/integrate-awareness-experience/tasks.md` only to mark completed items after evidence exists

- [ ] **Step 1: 增加跨页面静态隐私扫描。** 扫描 companion/profile/nav 依赖和序列化调用，禁止 `note/valueKg/sleepAt/wakeAt/familyHistory/knownPathogenicVariant/imaging` 等进入日常摘要路径。
- [ ] **Step 2: 增加六组合布局契约。** 对 home/article/center/companion/profile/bottom-nav 检查标准、大字、特大字 × 常规、窄屏；断言关键容器可换行、无 `white-space: nowrap` 锁死文本、无横向 page overflow、按钮最小点击区仍存在。
- [ ] **Step 3: 运行所有聚焦套件。**

```bash
node --test tests/domain/primary-navigation.test.js \
  tests/domain/awareness-experience-summary.test.js \
  tests/content/breast-awareness-content.test.js \
  tests/pages/breast-awareness-page.test.js \
  tests/pages/awareness-record-center.test.js \
  tests/pages/companion-page.test.js tests/pages/profile-page.test.js \
  tests/static/font-size-control-integration.test.js \
  tests/static/global-font-size-page-coverage.test.js tests/static/components.test.js
```

预期：全部 PASS。

- [ ] **Step 4: 运行全量自动验证。**

```bash
npm test
npm run verify
openspec validate integrate-awareness-experience --strict
git diff --check
```

预期：Node 0 fail；verify `RESULT=PASS`；OpenSpec valid；diff check 无输出。记录主包和 breast-awareness/wellness 分包字节数，任何预算超限都先压缩/拆分后再继续。

- [ ] **Step 5: 检查工作区和提交自动化证据。** `git status --short` 只允许既有 `project.config.json` 与本任务明确文件；不得把开发者工具本地配置加入提交。
- [ ] **Step 6: 用微信开发者工具打开并编译。**

```bash
'/Applications/wechatwebdevtools.app/Contents/MacOS/cli' open \
  --project '/Users/xietian/Documents/protection/canoe/.worktrees/main-preview' \
  --disable-gpu --lang zh
```

预期：AppID `wxb5e471c1eba2d869`，无页面注册、WXML/WXSS、分包 require、组件或运行时编译错误；此步骤不上传版本。

- [ ] **Step 7: 在模拟器跑关键路径。** 分别设置 awareness/care：四入口、无 stage 的 awareness record、16 篇文章、关键词段落、三档字号、观察卡 CRUD、sleep/weight 路由、小舟差异、profile 切换失败/成功。使用常规 iPhone 和窄屏，逐项记录实际结果，不用推测代替观察。
- [ ] **Step 8: 在 iOS 真机验收。** 验证系统字体、底部安全区、日期选择、返回栈、离线文章图片、模式持久化；不使用会触发测试状态限制的普通二维码路径，沿用已验证的开发管理员真机方式。
- [ ] **Step 9: 更新 OpenSpec 任务勾选和验收报告。** 只勾选有自动化/实际 UI 证据的项；未执行真机项保持未勾选并明确说明。
- [ ] **Step 10: 提交最终测试/文档。**

```bash
git add tests/static docs/testing openspec/changes/integrate-awareness-experience/tasks.md
git commit -m "test: verify integrated awareness experience"
```

提交前用 `git diff --cached --name-only` 确认未包含 `project.config.json`。

---

## Final Self-Review

- [ ] 对照四份 OpenSpec capability，逐条把每个 Requirement/Scenario 映射到至少一个自动化测试或明确的微信开发者工具验收步骤。
- [ ] 扫描计划和实现：`rg -n "TODO|TBD|待补|以后再" . | rg -v "扫描计划和实现"`，不得残留未定义行为或占位内容。
- [ ] 核对公共接口名在测试、实现和 unavailable repository 中完全一致；核对页面路径全部注册且无跨分包 require。
- [ ] 核对隐私白名单恰好五字段，观察卡不会进入成长；核对 care-journey 旧路径和旧用户默认值仍通过。
- [ ] 在声明完成前重新运行 `npm test`、`npm run verify`、OpenSpec strict validation 和 `git diff --check`，并引用当次实际输出。
