# Stage Science Library Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add an offline, source-traceable breast-cancer science library to all eight treatment stages, with one-minute summaries, original educational articles, care-team questions, source snapshots, and fixed medical disclaimers.

**Architecture:** Keep stage science as a static, versioned content subsystem that is independent from treatment records. Store authoritative sources in one registry, articles in one file per stage, validate and filter them through a pure domain module, render cards on the existing stage-detail page, and open a dedicated article page. Invalid or draft articles stay hidden without breaking other stages.

**Tech Stack:** Native WeChat Mini Program JavaScript/WXML/WXSS, bundled static content, Node.js 18+ built-in `node:test`, existing stage domain, safe-area layout, static verifier, and package-size checks.

## Global Constraints

- Execute this plan only after the treatment-record calendar plan is complete and green; the expected page count at the start of this plan is 10.
- Keep all article content bundled and readable offline: no `wx.request`, `web-view`, CMS, cloud database, login, upload, or runtime permission.
- Publish exactly the eight confirmed stage packs and 61 confirmed topics in this plan; do not add cross-stage search, recommendations, comments, likes, favorites, or reading history.
- Every visible article must pass schema validation and have `reviewStatus: "published"`; invalid and draft articles must remain invisible.
- Every article uses original Chinese wording, 3–5 one-minute summary bullets, at least two sections, 2–5 care-team questions, 1–20 reading minutes, source snapshots, content version, review date, and the fixed disclaimer type.
- `reviewedAt` means content整理复核日期 only. Never display or encode “专家审核” unless a real reviewer name, qualification, institution, and review date are later supplied.
- Do not copy paragraphs, chapter structures, cases, figures, or illustrations from sources. 《她说：菠萝解密乳腺癌》 is extended-reading metadata and topic inspiration only, never the sole medical evidence.
- Do not diagnose, interpret a user's report, rank treatments, prescribe, recommend doses, tell users to start/stop/adjust treatment, or imply guaranteed outcomes.
- Preserve treatment-record data and vocabulary snapshots; this subsystem must not read or write user storage.
- Preserve the six user-deleted `docs/release/previews-1.0.0/*.jpg` changes and all unrelated untracked files; stage only files named by each task.
- Follow red-green-refactor for every behavior: write the failing test, verify the intended failure, implement the smallest complete change, rerun focused tests, then commit.

## File Map

- `miniprogram/content/science/science-sources.js`: authoritative source registry, fixed disclaimers, and extended-reading metadata.
- `miniprogram/domain/stage-science-library.js`: validation, source resolution, stage-card building, and published-article lookup.
- `miniprogram/content/science/check-waiting.js`, `diagnosis-understanding.js`, `treatment-planning.js`, `preoperative-treatment.js`, `surgery-recovery.js`, `radio-chemo-adjuvant.js`, `long-term-recovery.js`, and `follow-up-life.js`: one immutable article pack per stage.
- `miniprogram/content/science/index.js`: all eight packs and the runtime library singleton.
- `miniprogram/pages/stage-detail/*`: article-card entry from the current stage.
- `miniprogram/pages/science-article/*`: summary, full article, care-team questions, sources, metadata, and disclaimer.
- `tests/content/*`, `tests/domain/*`, `tests/pages/*`, and `tests/static/*`: schema, medical boundary, routing, layout, and package verification.

## Canonical Content Manifest

Use these exact `stageId`, file, article ID, title, and source-ref contracts. The prose may be edited for clarity only if it keeps the confirmed meaning and medical boundary.

| Stage | Content file | Article ID | Display title | Source refs |
|---|---|---|---|---|
| `check-waiting` | `check-waiting.js` | `risk-factors-not-causes` | 哪些因素与乳腺癌风险相关？ | `who-breast-cancer-2026`, `nhc-breast-cancer-2022` |
| `check-waiting` | `check-waiting.js` | `estrogen-and-breast-cancer` | 乳腺癌与雌激素有什么关系？ | `nci-biomarker-tests`, `nci-hormone-therapy` |
| `check-waiting` | `check-waiting.js` | `oral-contraceptives-and-risk` | 口服避孕药会导致乳腺癌吗？ | `nci-oral-contraceptives`, `who-breast-cancer-2026` |
| `check-waiting` | `check-waiting.js` | `hereditary-breast-cancer-brca` | 遗传性乳腺癌与 BRCA | `nci-brca`, `nhc-breast-cancer-2022` |
| `check-waiting` | `check-waiting.js` | `fibroadenoma-vs-breast-cancer` | 乳腺纤维腺瘤与乳腺癌有什么不同？ | `nci-understanding-breast-changes`, `nhc-breast-cancer-2022` |
| `check-waiting` | `check-waiting.js` | `breast-self-awareness` | 怎样观察乳房变化？ | `who-breast-cancer-2026`, `nhc-breast-cancer-2022` |
| `check-waiting` | `check-waiting.js` | `dense-breasts-imaging` | 致密型乳腺会影响哪些检查？ | `nci-dense-breasts`, `nci-mammograms`, `nhc-breast-cancer-2022` |
| `check-waiting` | `check-waiting.js` | `screening-vs-diagnostic` | 筛查和因症状就医检查有什么不同？ | `who-breast-cancer-2026`, `nci-breast-diagnosis` |
| `diagnosis-understanding` | `diagnosis-understanding.js` | `how-diagnosis-is-confirmed` | 乳腺癌通常怎样确诊？ | `nhc-breast-cancer-2022`, `nci-breast-diagnosis` |
| `diagnosis-understanding` | `diagnosis-understanding.js` | `in-situ-and-invasive-types` | 原位癌、浸润性癌和常见病理类型 | `who-breast-cancer-2026`, `nci-breast-diagnosis` |
| `diagnosis-understanding` | `diagnosis-understanding.js` | `pathology-report-first-look` | 病理报告先看哪些栏目？ | `nhc-breast-cancer-2022`, `nci-biomarker-tests` |
| `diagnosis-understanding` | `diagnosis-understanding.js` | `er-pr-her2-ki67` | ER、PR、HER2、Ki-67 表示什么？ | `nhc-breast-cancer-2022`, `nci-biomarker-tests` |
| `diagnosis-understanding` | `diagnosis-understanding.js` | `clinical-pathological-tnm-stage` | 临床分期、病理分期和 TNM | `nhc-breast-cancer-2022`, `nhc-oncology-quality-2023` |
| `diagnosis-understanding` | `diagnosis-understanding.js` | `screening-and-diagnostic-tools` | 常见筛查与诊断手段及其限制 | `nhc-breast-cancer-2022`, `nci-breast-diagnosis`, `nci-mammograms` |
| `diagnosis-understanding` | `diagnosis-understanding.js` | `why-treatment-differs` | 为什么同样叫乳腺癌，方案可能不同？ | `who-breast-cancer-2026`, `nci-biomarker-tests` |
| `treatment-planning` | `treatment-planning.js` | `major-treatment-types` | 乳腺癌有哪些主要疗法？ | `who-breast-cancer-2026`, `nci-cancer-treatment` |
| `treatment-planning` | `treatment-planning.js` | `hr-positive-treatment` | 激素受体阳性乳腺癌的治疗逻辑 | `nci-hormone-therapy`, `nci-targeted-therapy` |
| `treatment-planning` | `treatment-planning.js` | `cdk46-inhibitors` | CDK4/6 抑制剂是什么？ | `nci-targeted-therapy`, `nci-hormone-therapy` |
| `treatment-planning` | `treatment-planning.js` | `her2-positive-treatment` | HER2 阳性乳腺癌的治疗逻辑 | `nci-targeted-therapy`, `nci-biomarker-tests` |
| `treatment-planning` | `treatment-planning.js` | `triple-negative-treatment` | 三阴性乳腺癌的治疗逻辑 | `nci-triple-negative`, `nci-triple-negative-treatment` |
| `treatment-planning` | `treatment-planning.js` | `immunotherapy-boundaries` | 乳腺癌免疫治疗为什么不是人人适用？ | `nci-immunotherapy`, `nci-triple-negative-treatment` |
| `treatment-planning` | `treatment-planning.js` | `breast-cancer-during-pregnancy` | 妊娠期或哺乳期确诊怎么办？ | `nci-breast-cancer-pregnancy`, `nhc-breast-cancer-2022` |
| `treatment-planning` | `treatment-planning.js` | `complementary-vs-alternative` | 补充疗法与替代疗法有什么区别？ | `nci-cam`, `nci-dietary-interactions` |
| `treatment-planning` | `treatment-planning.js` | `preparing-for-multidisciplinary-care` | 怎样为多学科讨论准备问题和资料？ | `who-breast-cancer-2026`, `nhc-breast-cancer-2022` |
| `preoperative-treatment` | `preoperative-treatment.js` | `what-neoadjuvant-means` | 新辅助治疗是什么？ | `nhc-breast-cancer-2022`, `nci-chemotherapy` |
| `preoperative-treatment` | `preoperative-treatment.js` | `why-treatment-before-surgery` | 为什么可能先治疗再手术？ | `nhc-breast-cancer-2022`, `nci-chemotherapy` |
| `preoperative-treatment` | `preoperative-treatment.js` | `response-assessment` | 术前治疗期间怎样评估反应？ | `nhc-breast-cancer-2022`, `nhc-oncology-quality-2023` |
| `preoperative-treatment` | `preoperative-treatment.js` | `pathological-complete-response` | 病理完全缓解是什么意思？ | `nhc-breast-cancer-2022` |
| `preoperative-treatment` | `preoperative-treatment.js` | `record-and-communicate-during-neoadjuvant` | 术前治疗期间怎样记录和沟通？ | `who-breast-cancer-2026`, `nci-cancer-treatment` |
| `surgery-recovery` | `surgery-recovery.js` | `preparing-for-surgery` | 手术前通常需要准备什么？ | `nci-breast-surgery`, `nhc-breast-cancer-2022` |
| `surgery-recovery` | `surgery-recovery.js` | `preoperative-tests` | 手术前可能安排哪些检查？ | `nhc-breast-cancer-2022`, `nhc-oncology-quality-2023` |
| `surgery-recovery` | `surgery-recovery.js` | `surgery-overview` | 常见乳腺手术方式概览 | `nci-breast-surgery`, `nhc-breast-cancer-2022` |
| `surgery-recovery` | `surgery-recovery.js` | `lumpectomy-vs-mastectomy` | 保乳与全切分别意味着什么？ | `nci-choosing-surgery`, `nci-lumpectomy`, `nci-mastectomy` |
| `surgery-recovery` | `surgery-recovery.js` | `sentinel-vs-axillary` | 前哨淋巴结活检与腋窝清扫 | `nci-breast-surgery`, `who-breast-cancer-2026` |
| `surgery-recovery` | `surgery-recovery.js` | `breast-reconstruction-basics` | 乳房重建的时机和基本类型 | `nci-mastectomy`, `nci-breast-surgery` |
| `surgery-recovery` | `surgery-recovery.js` | `postoperative-recovery` | 手术后恢复一般注意什么？ | `nci-lumpectomy`, `nci-mastectomy` |
| `surgery-recovery` | `surgery-recovery.js` | `lymphedema-risk-management` | 淋巴水肿与日常风险管理 | `nci-lymphedema`, `nci-breast-surgery` |
| `surgery-recovery` | `surgery-recovery.js` | `body-image-after-surgery` | 术后身体形象与情绪变化 | `nci-breast-survivorship` |
| `radio-chemo-adjuvant` | `radio-chemo-adjuvant.js` | `chemotherapy-drug-groups` | 化疗药物类别和方案名称怎样读？ | `nhc-breast-cancer-2022`, `nci-chemotherapy` |
| `radio-chemo-adjuvant` | `radio-chemo-adjuvant.js` | `chemotherapy-cycles-and-records` | 化疗周期和检查记录 | `nci-chemotherapy`, `nhc-breast-cancer-2022` |
| `radio-chemo-adjuvant` | `radio-chemo-adjuvant.js` | `nutrition-during-chemotherapy` | 化疗期间怎样理解饮食？ | `nci-dietary-interactions`, `nci-cam` |
| `radio-chemo-adjuvant` | `radio-chemo-adjuvant.js` | `chemotherapy-side-effects` | 化疗常见反应与沟通时机 | `nci-chemotherapy`, `nci-cancer-treatment` |
| `radio-chemo-adjuvant` | `radio-chemo-adjuvant.js` | `psychological-support-during-chemotherapy` | 化疗期间的心理支持 | `nci-breast-survivorship`, `nci-new-normal` |
| `radio-chemo-adjuvant` | `radio-chemo-adjuvant.js` | `radiation-types-and-fractions` | 放疗方式、分次和疗程怎样理解？ | `nci-radiation`, `nhc-breast-cancer-2022` |
| `radio-chemo-adjuvant` | `radio-chemo-adjuvant.js` | `radiation-side-effects` | 放疗期间常见反应与一般照护 | `nci-radiation`, `nci-lymphedema` |
| `radio-chemo-adjuvant` | `radio-chemo-adjuvant.js` | `psychological-support-during-radiation` | 放疗期间的心理支持和生活安排 | `nci-breast-survivorship`, `nci-new-normal` |
| `radio-chemo-adjuvant` | `radio-chemo-adjuvant.js` | `long-term-adjuvant-treatment-records` | 长期辅助治疗记录什么？ | `nci-hormone-therapy`, `nci-targeted-therapy` |
| `long-term-recovery` | `long-term-recovery.js` | `recovery-is-not-linear` | 恢复不是一条直线 | `nci-breast-survivorship`, `nci-new-normal` |
| `long-term-recovery` | `long-term-recovery.js` | `balanced-diet-and-supplements` | 均衡饮食与补充剂边界 | `nci-dietary-interactions`, `nci-cam` |
| `long-term-recovery` | `long-term-recovery.js` | `gradual-activity` | 怎样循序渐进地恢复活动？ | `nci-follow-up-care`, `nci-breast-survivorship` |
| `long-term-recovery` | `long-term-recovery.js` | `sleep-anxiety-and-support` | 睡眠、焦虑、低落与支持 | `nci-new-normal`, `nci-breast-survivorship` |
| `long-term-recovery` | `long-term-recovery.js` | `body-image-intimacy-fertility` | 身体形象、亲密关系与生育需求 | `nci-breast-survivorship`, `nci-fertility-women` |
| `long-term-recovery` | `long-term-recovery.js` | `returning-to-work-and-family` | 返回工作和照顾家庭 | `nci-breast-survivorship`, `nci-new-normal` |
| `long-term-recovery` | `long-term-recovery.js` | `long-term-oral-treatment` | 长期口服治疗怎样记录？ | `nci-hormone-therapy`, `nci-targeted-therapy` |
| `follow-up-life` | `follow-up-life.js` | `purpose-of-follow-up` | 随访的目的和复诊前准备 | `nci-follow-up-care`, `nci-breast-survivorship` |
| `follow-up-life` | `follow-up-life.js` | `follow-up-tests-not-more-is-better` | 随访检查不是越多越好 | `nhc-breast-cancer-2022`, `nci-follow-up-care` |
| `follow-up-life` | `follow-up-life.js` | `organizing-treatment-records` | 怎样整理治疗记录？ | `nci-follow-up-care`, `who-breast-cancer-2026` |
| `follow-up-life` | `follow-up-life.js` | `bone-heart-long-term-health` | 骨骼、心脏和长期健康关注 | `nci-breast-survivorship`, `nci-follow-up-care` |
| `follow-up-life` | `follow-up-life.js` | `when-to-contact-care-team` | 哪些变化适合联系医护团队？ | `who-breast-cancer-2026`, `nci-follow-up-care` |
| `follow-up-life` | `follow-up-life.js` | `work-travel-exercise` | 工作、旅行、运动中的常见问题 | `nci-follow-up-care`, `nci-breast-survivorship` |
| `follow-up-life` | `follow-up-life.js` | `fear-of-recurrence` | 怎样面对对复发的担心？ | `nci-breast-survivorship`, `nci-new-normal` |

---

### Task 1: Source Registry and Article Domain

**Files:**
- Create: `miniprogram/content/science/science-sources.js`
- Create: `miniprogram/domain/stage-science-library.js`
- Create: `tests/content/science-sources.test.js`
- Create: `tests/domain/stage-science-library.test.js`
- Create: `tests/helpers/stage-science-assertions.js`

**Interfaces:**
- Sources: `SCIENCE_SOURCES`, `EXTENDED_READING`, `SHORT_DISCLAIMER`, `FULL_DISCLAIMER`, `getScienceSource(sourceId)`.
- Domain: `validateScienceArticle(article, context)`, `createStageScienceLibrary(packs, sources)`, `buildStageArticleCards(library, stageId)`, `getPublishedArticle(library, articleId)`.

- [ ] **Step 1: Write failing source and domain tests**

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const {
  SCIENCE_SOURCES, EXTENDED_READING, SHORT_DISCLAIMER, FULL_DISCLAIMER
} = require('../../miniprogram/content/science/science-sources')
const {
  validateScienceArticle, createStageScienceLibrary,
  buildStageArticleCards, getPublishedArticle
} = require('../../miniprogram/domain/stage-science-library')

const article = {
  schemaVersion: 1,
  articleId: 'dense-breasts-imaging',
  stageId: 'check-waiting',
  title: '致密型乳腺会影响哪些检查？',
  description: '理解乳腺超声、乳腺 X 线与 MRI 的不同作用。',
  oneMinuteSummary: ['乳腺密度会影响部分影像的辨认。', '不同检查各有适用情境。', '检查组合需结合个人情况确认。'],
  sections: [
    { heading: '为什么会影响影像', paragraphs: ['致密腺体会增加部分影像的辨认难度。'] },
    { heading: '怎样理解组合检查', paragraphs: ['不同检查不能简单互相替代。'] }
  ],
  questionsForCareTeam: ['我的乳腺密度属于哪一类？', '当前检查想解决什么问题？'],
  sourceRefs: ['nci-dense-breasts', 'nhc-breast-cancer-2022'],
  readingMinutes: 6,
  contentVersion: '1.0.0',
  reviewedAt: '2026-08-02',
  reviewStatus: 'published',
  disclaimerType: 'general-medical-education'
}

test('source registry is complete, HTTPS-only, and immutable', () => {
  assert.ok(Object.keys(SCIENCE_SOURCES).length >= 30)
  for (const source of Object.values(SCIENCE_SOURCES)) {
    assert.match(source.sourceId, /^[a-z0-9][a-z0-9-]{2,79}$/)
    assert.ok(source.institution && source.title && Number.isInteger(source.year))
    assert.match(source.url, /^https:\/\//)
    assert.match(source.accessedAt, /^\d{4}-\d{2}-\d{2}$/)
  }
  assert.deepEqual(EXTENDED_READING, [{
    title: '她说：菠萝解密乳腺癌', author: '李治中（菠萝）',
    publisher: '清华大学出版社', year: 2019,
    usage: '延伸阅读与选题参考，不作为单一医学证据'
  }])
  assert.match(SHORT_DISCLAIMER, /不能替代医生/)
  assert.match(FULL_DISCLAIMER, /请不要据此自行开始、停止或调整/)
})

test('only complete published articles enter the library', () => {
  assert.equal(validateScienceArticle(article, { sources: SCIENCE_SOURCES }).ok, true)
  const draft = { ...article, articleId: 'draft-item', reviewStatus: 'draft' }
  const invalid = { ...article, articleId: 'invalid-item', sourceRefs: ['missing-source'] }
  const library = createStageScienceLibrary([
    { stageId: 'check-waiting', articles: [article, draft, invalid] }
  ], SCIENCE_SOURCES)
  assert.deepEqual(buildStageArticleCards(library, 'check-waiting').map((item) => item.articleId), ['dense-breasts-imaging'])
  assert.equal(getPublishedArticle(library, 'draft-item'), null)
  assert.equal(getPublishedArticle(library, 'dense-breasts-imaging').sources.length, 2)
})
```

- [ ] **Step 2: Verify red**

Run: `node --test tests/content/science-sources.test.js tests/domain/stage-science-library.test.js`

Expected: FAIL because both modules are missing.

- [ ] **Step 3: Implement the exact source registry**

Register the two NHC documents and every WHO/NCI source named in the canonical manifest. Use these canonical URLs:

```js
const SOURCE_URLS = Object.freeze({
  'nhc-breast-cancer-2022': 'https://www.nhc.gov.cn/cms-search/downFiles/c001a73dfefc4ace889a1ea6e0230865.pdf',
  'nhc-oncology-quality-2023': 'https://www.nhc.gov.cn/cms-search/downFiles/5f70b46bc36843babaeaf4d384bad161.pdf',
  'who-breast-cancer-2026': 'https://www.who.int/news-room/fact-sheets/detail/breast-cancer',
  'nci-oral-contraceptives': 'https://www.cancer.gov/about-cancer/causes-prevention/risk/hormones/oral-contraceptives-fact-sheet',
  'nci-brca': 'https://www.cancer.gov/about-cancer/causes-prevention/genetics/brca-fact-sheet',
  'nci-understanding-breast-changes': 'https://www.cancer.gov/types/breast/breast-changes/understanding-breast-changes.pdf',
  'nci-dense-breasts': 'https://www.cancer.gov/types/breast/screening/dense-breasts',
  'nci-breast-diagnosis': 'https://www.cancer.gov/types/breast/diagnosis',
  'nci-mammograms': 'https://www.cancer.gov/types/breast/screening/mammograms',
  'nci-biomarker-tests': 'https://www.cancer.gov/types/breast/diagnosis/breast-cancer-biomarker-tests',
  'nci-hormone-therapy': 'https://www.cancer.gov/types/breast/treatment/hormone-therapy',
  'nci-targeted-therapy': 'https://www.cancer.gov/types/breast/treatment/targeted-therapy',
  'nci-triple-negative': 'https://www.cancer.gov/types/breast/breast-cancer-types/triple-negative',
  'nci-triple-negative-treatment': 'https://www.cancer.gov/types/breast/treatment/triple-negative-breast-cancer',
  'nci-immunotherapy': 'https://www.cancer.gov/types/breast/treatment/immunotherapy',
  'nci-breast-cancer-pregnancy': 'https://www.cancer.gov/types/breast/breast-cancer-during-pregnancy',
  'nci-cam': 'https://www.cancer.gov/about-cancer/treatment/cam/patient',
  'nci-dietary-interactions': 'https://www.cancer.gov/about-cancer/treatment/cam/patient/dietary-interactions-pdq',
  'nci-cancer-treatment': 'https://www.cancer.gov/about-cancer/treatment',
  'nci-breast-surgery': 'https://www.cancer.gov/types/breast/treatment/surgery',
  'nci-lumpectomy': 'https://www.cancer.gov/types/breast/treatment/surgery/lumpectomy',
  'nci-mastectomy': 'https://www.cancer.gov/types/breast/treatment/surgery/mastectomy',
  'nci-choosing-surgery': 'https://www.cancer.gov/types/breast/treatment/surgery/choosing-lumpectomy-mastectomy',
  'nci-lymphedema': 'https://www.cancer.gov/about-cancer/treatment/side-effects/lymphedema',
  'nci-chemotherapy': 'https://www.cancer.gov/types/breast/treatment/chemotherapy',
  'nci-radiation': 'https://www.cancer.gov/types/breast/treatment/radiation',
  'nci-breast-survivorship': 'https://www.cancer.gov/types/breast/breast-cancer-survivorship',
  'nci-follow-up-care': 'https://www.cancer.gov/about-cancer/coping/survivorship/follow-up-care',
  'nci-new-normal': 'https://www.cancer.gov/about-cancer/coping/survivorship/new-normal',
  'nci-fertility-women': 'https://www.cancer.gov/about-cancer/treatment/side-effects/fertility-women'
})
```

Every source object copies its title, institution, year, URL, `accessedAt: "2026-08-02"`, and one of `government-guideline`, `government-standard`, `international-health`, or `national-cancer-institute`.

- [ ] **Step 4: Implement strict validation and published filtering**

Validation requires: known stage, unique article ID, exact schema version, 3–5 nonempty summary bullets, at least two sections with nonempty paragraph arrays, 2–5 questions, 1–20 reading minutes, semantic version, valid review date, known sources, and `disclaimerType: "general-medical-education"`. Resolve sources to copied display snapshots when building the library. Freeze output collections and return `null` instead of throwing for unknown article IDs.

- [ ] **Step 5: Add the reusable pack assertion**

```js
const assert = require('node:assert/strict')

function assertStagePack(pack, expectedStageId, expectedIds, sources, validateScienceArticle) {
  assert.equal(pack.stageId, expectedStageId)
  assert.deepEqual(pack.articles.map((article) => article.articleId), expectedIds)
  for (const article of pack.articles) {
    assert.equal(validateScienceArticle(article, { sources }).ok, true)
    assert.equal(article.reviewStatus, 'published')
    assert.ok(article.sections.reduce((sum, section) => sum + section.paragraphs.join('').length, 0) >= 600)
    assert.ok(article.sections.reduce((sum, section) => sum + section.paragraphs.join('').length, 0) <= 1200)
  }
}

module.exports = { assertStagePack }
```

- [ ] **Step 6: Verify green**

Run: `node --test tests/content/science-sources.test.js tests/domain/stage-science-library.test.js`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add miniprogram/content/science/science-sources.js miniprogram/domain/stage-science-library.js tests/content/science-sources.test.js tests/domain/stage-science-library.test.js tests/helpers/stage-science-assertions.js
git commit -m "feat: add sourced science article domain"
```

---

### Task 2: Stage 1 — Screening and Waiting

**Files:**
- Create: `miniprogram/content/science/check-waiting.js`
- Create: `tests/content/science-check-waiting.test.js`

- [ ] **Step 1: Write the failing exact-manifest test**

```js
const test = require('node:test')
const { SCIENCE_SOURCES } = require('../../miniprogram/content/science/science-sources')
const { validateScienceArticle } = require('../../miniprogram/domain/stage-science-library')
const { assertStagePack } = require('../helpers/stage-science-assertions')
const pack = require('../../miniprogram/content/science/check-waiting')

test('screening and waiting pack is complete and publishable', () => {
  assertStagePack(pack, 'check-waiting', [
    'risk-factors-not-causes', 'estrogen-and-breast-cancer', 'oral-contraceptives-and-risk',
    'hereditary-breast-cancer-brca', 'fibroadenoma-vs-breast-cancer', 'breast-self-awareness',
    'dense-breasts-imaging', 'screening-vs-diagnostic'
  ], SCIENCE_SOURCES, validateScienceArticle)
})
```

- [ ] **Step 2: Verify red**

Run: `node --test tests/content/science-check-waiting.test.js`

Expected: FAIL with missing pack.

- [ ] **Step 3: Write all eight complete articles**

Use the exact titles and source refs in the canonical manifest. The oral-contraceptive article distinguishes association, relative risk, absolute risk, duration, and individual context; the BRCA article describes when genetic counseling may be discussed without telling a user to test; the self-awareness article states that observation cannot rule out cancer or replace screening; the dense-breast article explains complementary roles without declaring one test universally best.

- [ ] **Step 4: Verify green and wording boundaries**

Run: `node --test tests/content/science-check-waiting.test.js tests/static/safety-boundaries.test.js`

Expected: PASS and no absolute causal or diagnostic wording.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/content/science/check-waiting.js tests/content/science-check-waiting.test.js
git commit -m "content: add screening and waiting science articles"
```

---

### Task 3: Stage 2 — Diagnosis and Understanding

**Files:**
- Create: `miniprogram/content/science/diagnosis-understanding.js`
- Create: `tests/content/science-diagnosis-understanding.test.js`

- [ ] **Step 1: Write the failing exact-manifest test**

```js
test('diagnosis and understanding pack is complete and publishable', () => {
  assertStagePack(pack, 'diagnosis-understanding', [
    'how-diagnosis-is-confirmed', 'in-situ-and-invasive-types', 'pathology-report-first-look',
    'er-pr-her2-ki67', 'clinical-pathological-tnm-stage', 'screening-and-diagnostic-tools',
    'why-treatment-differs'
  ], SCIENCE_SOURCES, validateScienceArticle)
})
```

Import the same four dependencies used by Task 2.

- [ ] **Step 2: Verify red**

Run: `node --test tests/content/science-diagnosis-understanding.test.js`

Expected: FAIL with missing pack.

- [ ] **Step 3: Write all seven complete articles**

Use the exact manifest. Explain that imaging raises or narrows questions, tissue sampling provides material, and pathology supports diagnosis. Define biomarkers and stages as concepts without interpreting any user value. State that Ki-67 assessment and treatment meaning depend on laboratory, pathology context, and clinical judgment.

- [ ] **Step 4: Verify green**

Run: `node --test tests/content/science-diagnosis-understanding.test.js tests/static/safety-boundaries.test.js`

Expected: PASS with no personal report interpretation.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/content/science/diagnosis-understanding.js tests/content/science-diagnosis-understanding.test.js
git commit -m "content: add diagnosis science articles"
```

---

### Task 4: Stage 3 — Treatment Planning

**Files:**
- Create: `miniprogram/content/science/treatment-planning.js`
- Create: `tests/content/science-treatment-planning.test.js`

- [ ] **Step 1: Write the failing exact-manifest test**

```js
test('treatment planning pack is complete and publishable', () => {
  assertStagePack(pack, 'treatment-planning', [
    'major-treatment-types', 'hr-positive-treatment', 'cdk46-inhibitors',
    'her2-positive-treatment', 'triple-negative-treatment', 'immunotherapy-boundaries',
    'breast-cancer-during-pregnancy', 'complementary-vs-alternative',
    'preparing-for-multidisciplinary-care'
  ], SCIENCE_SOURCES, validateScienceArticle)
})
```

- [ ] **Step 2: Verify red**

Run: `node --test tests/content/science-treatment-planning.test.js`

Expected: FAIL with missing pack.

- [ ] **Step 3: Write all nine complete articles**

Use the exact manifest. Describe therapies by purpose and decision factors, not as a regimen chooser. CDK4/6, HER2, triple-negative, and immunotherapy articles must use “会在部分情境讨论” and avoid dosing or eligibility conclusions. Pregnancy content must emphasize coordinated specialist assessment. Complementary/alternative content must state that unproven methods cannot replace standard care and that supplements can interact with treatment.

- [ ] **Step 4: Verify green and high-risk topic sources**

Run: `node --test tests/content/science-treatment-planning.test.js tests/static/safety-boundaries.test.js`

Expected: PASS; pregnancy, immunotherapy, and CAM articles each have at least two source refs.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/content/science/treatment-planning.js tests/content/science-treatment-planning.test.js
git commit -m "content: add treatment planning science articles"
```

---

### Task 5: Stage 4 — Preoperative Treatment

**Files:**
- Create: `miniprogram/content/science/preoperative-treatment.js`
- Create: `tests/content/science-preoperative-treatment.test.js`

- [ ] **Step 1: Write the failing exact-manifest test**

```js
test('preoperative treatment pack is complete and publishable', () => {
  assertStagePack(pack, 'preoperative-treatment', [
    'what-neoadjuvant-means', 'why-treatment-before-surgery', 'response-assessment',
    'pathological-complete-response', 'record-and-communicate-during-neoadjuvant'
  ], SCIENCE_SOURCES, validateScienceArticle)
})
```

- [ ] **Step 2: Verify red**

Run: `node --test tests/content/science-preoperative-treatment.test.js`

Expected: FAIL with missing pack.

- [ ] **Step 3: Write all five complete articles**

Use the exact manifest. Explain that response assessment combines clinical, imaging, and later pathology information; pathological complete response is a term, not a promise about an individual's future; preoperative treatment does not automatically cancel surgery or fix its final extent. The recording article may link conceptually to the calendar but must not read or mutate event data.

- [ ] **Step 4: Verify green**

Run: `node --test tests/content/science-preoperative-treatment.test.js tests/static/safety-boundaries.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/content/science/preoperative-treatment.js tests/content/science-preoperative-treatment.test.js
git commit -m "content: add preoperative treatment science articles"
```

---

### Task 6: Stage 5 — Surgery and Recovery

**Files:**
- Create: `miniprogram/content/science/surgery-recovery.js`
- Create: `tests/content/science-surgery-recovery.test.js`

- [ ] **Step 1: Write the failing exact-manifest test**

```js
test('surgery and recovery pack is complete and publishable', () => {
  assertStagePack(pack, 'surgery-recovery', [
    'preparing-for-surgery', 'preoperative-tests', 'surgery-overview',
    'lumpectomy-vs-mastectomy', 'sentinel-vs-axillary', 'breast-reconstruction-basics',
    'postoperative-recovery', 'lymphedema-risk-management', 'body-image-after-surgery'
  ], SCIENCE_SOURCES, validateScienceArticle)
})
```

- [ ] **Step 2: Verify red**

Run: `node --test tests/content/science-surgery-recovery.test.js`

Expected: FAIL with missing pack.

- [ ] **Step 3: Write all nine complete articles**

Use the exact manifest. Do not present breast-conserving surgery or mastectomy as universally superior. Distinguish sentinel-node biopsy from axillary dissection without recommending one. Keep wound, drain, activity, and lymphedema advice general and repeatedly direct individualized restrictions to the surgical team. Use warm, nonjudgmental language for body image.

- [ ] **Step 4: Verify green**

Run: `node --test tests/content/science-surgery-recovery.test.js tests/static/safety-boundaries.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/content/science/surgery-recovery.js tests/content/science-surgery-recovery.test.js
git commit -m "content: add surgery and recovery science articles"
```

---

### Task 7: Stage 6 — Radio, Chemo, and Adjuvant Treatment

**Files:**
- Create: `miniprogram/content/science/radio-chemo-adjuvant.js`
- Create: `tests/content/science-radio-chemo-adjuvant.test.js`

- [ ] **Step 1: Write the failing exact-manifest test**

```js
test('radio chemo and adjuvant pack is complete and publishable', () => {
  assertStagePack(pack, 'radio-chemo-adjuvant', [
    'chemotherapy-drug-groups', 'chemotherapy-cycles-and-records', 'nutrition-during-chemotherapy',
    'chemotherapy-side-effects', 'psychological-support-during-chemotherapy',
    'radiation-types-and-fractions', 'radiation-side-effects',
    'psychological-support-during-radiation', 'long-term-adjuvant-treatment-records'
  ], SCIENCE_SOURCES, validateScienceArticle)
})
```

- [ ] **Step 2: Verify red**

Run: `node --test tests/content/science-radio-chemo-adjuvant.test.js`

Expected: FAIL with missing pack.

- [ ] **Step 3: Write all nine complete articles**

Use the exact manifest. Drug content explains classes and how to read a plan name but contains no dose, schedule, regimen ranking, or personal suitability. Nutrition rejects extreme restrictions and “anti-cancer food” claims. Side-effect articles use the warm heading “什么时候适合联系医护团队”, offer general contact guidance, and do not attempt emergency triage. Psychology content never pressures users to stay positive.

- [ ] **Step 4: Verify green and no-dose boundary**

Run: `node --test tests/content/science-radio-chemo-adjuvant.test.js tests/static/safety-boundaries.test.js`

Expected: PASS and no dose-pattern or stop-treatment language.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/content/science/radio-chemo-adjuvant.js tests/content/science-radio-chemo-adjuvant.test.js
git commit -m "content: add radio chemo and adjuvant articles"
```

---

### Task 8: Stage 7 — Long-Term Recovery

**Files:**
- Create: `miniprogram/content/science/long-term-recovery.js`
- Create: `tests/content/science-long-term-recovery.test.js`

- [ ] **Step 1: Write the failing exact-manifest test**

```js
test('long-term recovery pack is complete and publishable', () => {
  assertStagePack(pack, 'long-term-recovery', [
    'recovery-is-not-linear', 'balanced-diet-and-supplements', 'gradual-activity',
    'sleep-anxiety-and-support', 'body-image-intimacy-fertility',
    'returning-to-work-and-family', 'long-term-oral-treatment'
  ], SCIENCE_SOURCES, validateScienceArticle)
})
```

- [ ] **Step 2: Verify red**

Run: `node --test tests/content/science-long-term-recovery.test.js`

Expected: FAIL with missing pack.

- [ ] **Step 3: Write all seven complete articles**

Use the exact manifest. Normalize nonlinear recovery without promising a timeline. Diet and supplement content explains interaction risk. Activity content avoids universal targets. Emotional content offers support without diagnosing mental illness. Fertility content encourages early discussion but does not estimate personal fertility. Long-term oral-treatment content explicitly says records support conversations and cannot justify self-adjustment.

- [ ] **Step 4: Verify green**

Run: `node --test tests/content/science-long-term-recovery.test.js tests/static/safety-boundaries.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/content/science/long-term-recovery.js tests/content/science-long-term-recovery.test.js
git commit -m "content: add long-term recovery science articles"
```

---

### Task 9: Stage 8 — Follow-Up Life

**Files:**
- Create: `miniprogram/content/science/follow-up-life.js`
- Create: `tests/content/science-follow-up-life.test.js`

- [ ] **Step 1: Write the failing exact-manifest test**

```js
test('follow-up life pack is complete and publishable', () => {
  assertStagePack(pack, 'follow-up-life', [
    'purpose-of-follow-up', 'follow-up-tests-not-more-is-better', 'organizing-treatment-records',
    'bone-heart-long-term-health', 'when-to-contact-care-team',
    'work-travel-exercise', 'fear-of-recurrence'
  ], SCIENCE_SOURCES, validateScienceArticle)
})
```

- [ ] **Step 2: Verify red**

Run: `node --test tests/content/science-follow-up-life.test.js`

Expected: FAIL with missing pack.

- [ ] **Step 3: Write all seven complete articles**

Use the exact manifest. Explain that follow-up is purposeful and individualized, not “more tests are always better”. The care-team contact article uses calm, general wording and avoids diagnostic or emergency decision rules. Work, travel, and activity remain discussion prompts rather than permission. Fear-of-recurrence content validates the feeling without claiming it predicts recurrence.

- [ ] **Step 4: Verify green**

Run: `node --test tests/content/science-follow-up-life.test.js tests/static/safety-boundaries.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/content/science/follow-up-life.js tests/content/science-follow-up-life.test.js
git commit -m "content: add follow-up life science articles"
```

---

### Task 10: Runtime Content Index and Complete-Library Validation

**Files:**
- Create: `miniprogram/content/science/index.js`
- Create: `tests/content/stage-science-library-content.test.js`
- Modify: `tests/static/safety-boundaries.test.js`

**Interfaces:**
- Produces: `STAGE_SCIENCE_PACKS`, `STAGE_SCIENCE_LIBRARY`, `getStageScienceCards(stageId)`, `getScienceArticle(articleId)`.

- [ ] **Step 1: Write the failing whole-library test**

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const {
  STAGE_SCIENCE_PACKS, getStageScienceCards, getScienceArticle
} = require('../../miniprogram/content/science')

test('ships eight stage packs and 61 unique published articles', () => {
  assert.equal(STAGE_SCIENCE_PACKS.length, 8)
  const articles = STAGE_SCIENCE_PACKS.flatMap((pack) => pack.articles)
  assert.equal(articles.length, 61)
  assert.equal(new Set(articles.map((article) => article.articleId)).size, 61)
  assert.deepEqual(getStageScienceCards('check-waiting').map((item) => item.articleId).slice(0, 2), [
    'risk-factors-not-causes', 'estrogen-and-breast-cancer'
  ])
  assert.equal(getScienceArticle('risk-factors-not-causes').stageId, 'check-waiting')
  assert.equal(getScienceArticle('unknown'), null)
})

test('does not expose draft or fake expert-review claims', () => {
  const serialized = JSON.stringify(STAGE_SCIENCE_PACKS)
  assert.equal(serialized.includes('专家审核'), false)
  assert.equal(serialized.includes('保证治愈'), false)
  assert.equal(serialized.includes('最佳方案'), false)
})
```

- [ ] **Step 2: Verify red**

Run: `node --test tests/content/stage-science-library-content.test.js`

Expected: FAIL with missing index.

- [ ] **Step 3: Build the immutable runtime singleton**

```js
const checkWaiting = require('./check-waiting')
const diagnosisUnderstanding = require('./diagnosis-understanding')
const treatmentPlanning = require('./treatment-planning')
const preoperativeTreatment = require('./preoperative-treatment')
const surgeryRecovery = require('./surgery-recovery')
const radioChemoAdjuvant = require('./radio-chemo-adjuvant')
const longTermRecovery = require('./long-term-recovery')
const followUpLife = require('./follow-up-life')
const { SCIENCE_SOURCES } = require('./science-sources')
const { createStageScienceLibrary, buildStageArticleCards, getPublishedArticle } = require('../../domain/stage-science-library')

const STAGE_SCIENCE_PACKS = Object.freeze([
  checkWaiting, diagnosisUnderstanding, treatmentPlanning, preoperativeTreatment,
  surgeryRecovery, radioChemoAdjuvant, longTermRecovery, followUpLife
])
const STAGE_SCIENCE_LIBRARY = createStageScienceLibrary(STAGE_SCIENCE_PACKS, SCIENCE_SOURCES)

function getStageScienceCards(stageId) {
  return buildStageArticleCards(STAGE_SCIENCE_LIBRARY, stageId)
}

function getScienceArticle(articleId) {
  return getPublishedArticle(STAGE_SCIENCE_LIBRARY, articleId)
}

module.exports = { STAGE_SCIENCE_PACKS, STAGE_SCIENCE_LIBRARY, getStageScienceCards, getScienceArticle }
```

- [ ] **Step 4: Extend static prohibited-copy and medical-boundary assertions**

Scan all `miniprogram/content/science/*.js` files. Reject “专家审核”, guaranteed efficacy, treatment rankings, direct stop/start instructions, and long copied passages. Add a heuristic that rejects any single paragraph over 450 Chinese characters so content remains independently structured and readable.

- [ ] **Step 5: Verify green**

Run: `node --test tests/content/*.test.js tests/domain/stage-science-library.test.js tests/static/safety-boundaries.test.js`

Expected: PASS with exactly 61 articles.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/content/science/index.js tests/content/stage-science-library-content.test.js tests/static/safety-boundaries.test.js
git commit -m "feat: assemble staged science content library"
```

---

### Task 11: Stage Cards and Science Article Page

**Files:**
- Modify: `miniprogram/content/stage-detail-content.js`
- Modify: `miniprogram/pages/stage-detail/stage-detail.js`
- Modify: `miniprogram/pages/stage-detail/stage-detail.wxml`
- Modify: `miniprogram/pages/stage-detail/stage-detail.wxss`
- Create: `miniprogram/pages/science-article/science-article.js`
- Create: `miniprogram/pages/science-article/science-article.json`
- Create: `miniprogram/pages/science-article/science-article.wxml`
- Create: `miniprogram/pages/science-article/science-article.wxss`
- Modify: `tests/content/stage-detail-content.test.js`
- Create: `tests/pages/science-article-page.test.js`
- Modify: `tests/static/page-structure.test.js`

**Interfaces:**
- Stage page: `resolveStageDetail(stageId)` returns `{ stage, content, scienceCards, scienceDisclaimer }`; `openScienceArticle(event)` routes by article ID.
- Article page: `decodeArticleId(options)`, `resolveScienceArticle(options)`, `createScienceArticlePageDefinition(dependencies)`, `copySourceUrl(event)`.

- [ ] **Step 1: Write failing page-controller tests**

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const {
  resolveScienceArticle, createScienceArticlePageDefinition
} = require('../../miniprogram/pages/science-article/science-article')

test('resolves a published article with source snapshots and full disclaimer', () => {
  const view = resolveScienceArticle({ articleId: 'dense-breasts-imaging' })
  assert.equal(view.viewState, 'ready')
  assert.equal(view.article.articleId, 'dense-breasts-imaging')
  assert.ok(view.article.sources.length >= 2)
  assert.match(view.disclaimer, /不能替代执业医师/)
})

test('returns a recoverable empty state for unknown or malformed ids', () => {
  assert.equal(resolveScienceArticle({ articleId: '../private' }).viewState, 'not-found')
  assert.equal(resolveScienceArticle({ articleId: 'missing' }).viewState, 'not-found')
})

test('copies a selected HTTPS source and handles failure', async () => {
  const calls = []
  const page = createScienceArticlePageDefinition({
    setClipboardData: ({ data, success }) => { calls.push(data); success() },
    showToast: ({ title }) => calls.push(title)
  })
  page.data = { article: { sources: [{ sourceId: 'nci-dense-breasts', url: 'https://www.cancer.gov/example' }] } }
  page.copySourceUrl({ currentTarget: { dataset: { sourceId: 'nci-dense-breasts' } } })
  assert.deepEqual(calls, ['https://www.cancer.gov/example', '来源链接已复制'])
})
```

Add stage-detail tests asserting the current stage shows only its own article cards and routes to:

```text
/pages/science-article/science-article?articleId=dense-breasts-imaging
```

- [ ] **Step 2: Verify red**

Run: `node --test tests/pages/science-article-page.test.js tests/content/stage-detail-content.test.js`

Expected: FAIL because the page and card integration do not exist.

- [ ] **Step 3: Replace simple stage science cards with library cards**

Keep each stage's platform explanation and concern chips. Remove the old two-card prototype `science` arrays and the generic source block from `stage-detail-content.js`. In WXML render:

```xml
<view class="science-library" wx:if="{{scienceCards.length}}">
  <view class="science-library__heading">这一站可以先了解</view>
  <view class="science-library__meta">{{scienceCards.length}} 篇 · 可离线阅读</view>
  <view class="science-card" wx:for="{{scienceCards}}" wx:key="articleId"
        data-article-id="{{item.articleId}}" bindtap="openScienceArticle">
    <view class="science-card__title">{{item.title}}</view>
    <view class="science-card__description">{{item.description}}</view>
    <view class="science-card__footer">约 {{item.readingMinutes}} 分钟 · {{item.sourceLabel}}</view>
  </view>
  <view class="science-library__disclaimer">{{scienceDisclaimer}}</view>
</view>
```

If no valid articles exist, render a warm empty state and no unfinished placeholder cards.

- [ ] **Step 4: Implement the article page**

Render, in order: stage eyebrow and title; description and reading time; “先看一分钟” list; every section heading and paragraph; “可以向医护团队询问什么”; source list with institution/title/year and copy button; content version and `reviewedAt` labelled “资料整理复核”; extended-reading metadata; full disclaimer. The article page must not use `rich-text`, HTML strings, or web-view.

Use a dependency-injected clipboard controller for testability. On clipboard failure show `复制失败，可长按选择链接`; keep the source URL as selectable text. Unknown articles show a state panel with “这篇内容暂时无法打开” and a back action.

- [ ] **Step 5: Add high-fidelity responsive styles**

Use the existing warm paper palette, botanical ornament assets already in the package, 44px minimum tap targets, 1.7+ paragraph line height, 32rpx card radius, source cards with visible URLs, and `padding-bottom: calc(48rpx + env(safe-area-inset-bottom))`. Verify no content sits behind the native menu capsule or iPhone home indicator.

- [ ] **Step 6: Verify green**

Run: `node --test tests/pages/science-article-page.test.js tests/content/stage-detail-content.test.js tests/static/page-structure.test.js`

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add miniprogram/content/stage-detail-content.js miniprogram/pages/stage-detail miniprogram/pages/science-article tests/content/stage-detail-content.test.js tests/pages/science-article-page.test.js tests/static/page-structure.test.js
git commit -m "feat: add staged science reading experience"
```

---

### Task 12: Route, Verifier, Documentation, and Release Acceptance

**Files:**
- Modify: `miniprogram/app.json`
- Modify: `scripts/verify-miniprogram.js`
- Modify: `tests/static/miniprogram-safety.test.js`
- Modify: `tests/static/package-size.test.js`
- Modify: `README.md`
- Create: `docs/testing/stage-science-library-checklist.md`

- [ ] **Step 1: Write failing route and release checks**

```js
test('registers the science article page after the treatment calendar pages', () => {
  const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'miniprogram/app.json'), 'utf8'))
  assert.equal(app.pages.length, 11)
  assert.ok(app.pages.includes('pages/science-article/science-article'))
})

test('science library remains static and permission free', () => {
  const source = readTree(path.join(ROOT, 'miniprogram'))
  assert.equal(/wx\.request|wx\.cloud|web-view|requiredPrivateInfos/.test(source), false)
})
```

Add the exact expected article count `61`, source count `30`, stage count `8`, and page count `11` to `scripts/verify-miniprogram.js`. Require exact counts in release verification; never use a minimum.

- [ ] **Step 2: Verify red**

Run: `node --test tests/static/miniprogram-safety.test.js tests/static/package-size.test.js`

Expected: FAIL because the article route and verifier expectations are not integrated.

- [ ] **Step 3: Register the route and extend the verifier**

Append `pages/science-article/science-article` to `app.json`. Keep `requiredPrivateInfos` absent. Verify every registered page has `.js/.json/.wxml/.wxss`, all 61 articles validate, all source refs resolve, all source URLs are HTTPS, only published content is exposed, JavaScript parses, and the package remains within the existing release budget.

- [ ] **Step 4: Document user-visible behavior and editorial governance**

README must say: eight-stage offline science library; original educational summaries; traceable public sources; no personal diagnosis or treatment recommendation; source links are copied for later reading; book metadata is extended reading only. The checklist must include every stage, article count, offline behavior, long-text layout, source-copy success/failure, disclaimers, and prohibited-claim review.

- [ ] **Step 5: Run complete automated verification**

Run:

```bash
npm test
npm run verify:miniprogram
```

Expected: all tests pass, verifier reports 11 pages, 8 stage packs, 61 published articles, 30 sources, no permissions/network/cloud APIs, valid JavaScript, and package size within budget.

- [ ] **Step 6: Perform WeChat Developer Tools acceptance**

With AppID `wxb5e471c1eba2d869`, compile and check:

1. Open each of the eight stages and confirm its article count/order matches the manifest.
2. Open at least one article per stage within two taps from Journey.
3. Switch the simulator offline and confirm summaries, body, questions, sources, metadata, and disclaimers still render.
4. Test the longest title, longest article, three-source article, clipboard success, and clipboard failure.
5. Check iPhone 12/13 notch and home indicator plus a common Android size; no top capsule or bottom safe-area overlap.
6. Confirm no “专家审核”, diagnosis, prescription, dose, treatment ranking, unfinished placeholder, or user-data mutation appears.

Record pass/fail, device, date, and screenshot path in `docs/testing/stage-science-library-checklist.md`.

- [ ] **Step 7: Commit**

```bash
git add miniprogram/app.json scripts/verify-miniprogram.js tests/static/miniprogram-safety.test.js tests/static/package-size.test.js README.md docs/testing/stage-science-library-checklist.md
git commit -m "test: verify staged science library release"
```

---

## Final Completion Gate

- [ ] Confirm Tasks 1–12 each have a focused green test and an intentional commit.
- [ ] Confirm all 61 article IDs, titles, stage IDs, and source refs match the canonical manifest.
- [ ] Confirm all prose is original, medically bounded, and 600–1200 Chinese characters per article body.
- [ ] Confirm every visible article resolves complete source snapshots and the fixed full disclaimer.
- [ ] Confirm 《她说：菠萝解密乳腺癌》 appears only in extended-reading metadata with author, publisher, year, and usage boundary.
- [ ] Confirm the feature performs no storage, network, cloud, authorization, or private-data operations.
- [ ] Confirm `npm test` and `npm run verify:miniprogram` pass from a clean checkout with only intended files staged.
