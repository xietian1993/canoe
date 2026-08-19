# Global Science Library and Local Semantic Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a locally searchable science library that covers every published treatment-stage and breast-awareness article, adds 13 missing subtype, vascular-access, and treatment-life articles, and safely navigates to the best matching article section.

**Architecture:** Register a new `subpackages/science-library` package containing the 13 new articles, their original illustrations, the runtime search engine, generated public index, search page, and article page. A deterministic Node build projects existing stage science, breast-awareness science, and new library content into a compact index; the two outer entry pages send a one-use query through `EventChannel`, while existing and new article pages accept only allowlisted public article and section identifiers.

**Tech Stack:** Native WeChat Mini Program JavaScript/WXML/WXSS, CommonJS, `node:test`, deterministic Node generation, locked Terser `5.49.0`, OpenSpec, ImageGen-created local JPEG assets, existing global font-size and safe-sharing wrappers, WeChat Developer Tools CLI.

## Global Constraints

- Search runs entirely on-device and does not call cloud, AI, vector, analytics, or account services.
- Search text must not enter URLs, storage, logs, sharing payloads, pet context, user records, or generated medical conclusions.
- Search may use only reviewed aliases, common questions, terms, titles, and summaries; it must not perform open-ended medical inference.
- No result may diagnose, grade risk, infer subtype, predict outcome, recommend treatment, or decide treatment eligibility.
- Vascular-access content must not publish universal maintenance frequency, flush concentration, flush dose, dressing steps, or self-treatment instructions.
- The main package must not require any subpackage; subpackages must not require one another.
- The main package must remain at least 8 KiB below the 1.8 MiB package ceiling; every subpackage must remain below 1.8 MiB; total upload must remain below 20 MiB.
- Existing stages 1–8, treatment data structures, treatment plans, pet growth, wellness data, awareness observations, and existing public article IDs remain unchanged.
- New runtime version is `1.5.0`; no upload, review submission, or release occurs without a later explicit user request.
- Preserve the existing uncommitted `project.config.json` newline-only change and any unrelated worktree files; never stage them.

---

## File Map

### OpenSpec and documentation

- Create `openspec/changes/add-global-science-semantic-search/proposal.md`: purpose, scope, compatibility, privacy, and package strategy.
- Create `openspec/changes/add-global-science-semantic-search/design.md`: authority boundaries, index generation, EventChannel transfer, section anchors, and failure states.
- Create `openspec/changes/add-global-science-semantic-search/specs/global-science-library/spec.md`: content, search, routing, privacy, layout, and package requirements.
- Create `openspec/changes/add-global-science-semantic-search/tasks.md`: implementation checklist matching Tasks 2–9 below.
- Modify `docs/testing/quick-release-checklist.md`: add science-library search and anchor checks only after implementation passes.

### Shared main-package contracts

- Modify `miniprogram/content/science/create-article.js`: attach stable semantic `sectionId` values to existing stage article sections.
- Modify `miniprogram/content/science/article-editorial-copy.js`: expand four subtype articles and three treatment-life articles without adding new main-package articles.
- Modify `miniprogram/components/science-article-view/*`: render safe section IDs, expose a one-shot section-scroll method, and show a temporary non-looping highlight.
- Modify `miniprogram/content/science/create-pack-page.js`: validate `sectionId`, invoke the component after ready, and degrade to the article top.
- Modify `miniprogram/pages/journey/journey.wxml`, `journey.wxss`, and authority `sources/miniprogram/pages/journey/journey.js`: lightweight search entry and EventChannel navigation.
- Regenerate `miniprogram/pages/journey/journey.js` through `npm run build:journey`; never hand-edit the runtime.

### Breast-awareness package

- Modify `miniprogram/subpackages/breast-awareness/content/article-schema.js` and `content/articles-*.js`: stable explicit section IDs.
- Modify `miniprogram/domain/awareness-topic-navigation.js`: emit section IDs while accepting legacy numeric section routes.
- Modify `miniprogram/subpackages/breast-awareness/pages/home/home.{js,wxml,wxss}`: lightweight search entry and EventChannel navigation.
- Modify `miniprogram/subpackages/breast-awareness/pages/article/article.{js,wxml,wxss}`: safe section-ID positioning and legacy numeric fallback.

### New science-library package

- Create `miniprogram/subpackages/science-library/content/article-schema.js`: strict new-article factory.
- Create `miniprogram/subpackages/science-library/content/sources.js`: new authoritative source registry.
- Create `miniprogram/subpackages/science-library/content/articles-subtypes.js`: four subtype articles.
- Create `miniprogram/subpackages/science-library/content/articles-vascular-access.js`: three vascular-access articles.
- Create `miniprogram/subpackages/science-library/content/articles-treatment-life.js`: six treatment-life articles.
- Create `miniprogram/subpackages/science-library/content/index.js`: immutable article accessors and defensive reads.
- Create `miniprogram/subpackages/science-library/content/search-concepts.js`: reviewed aliases and patient-language concepts.
- Create `miniprogram/subpackages/science-library/domain/science-search.js`: normalization, grouping, ranking, and safe target resolution.
- Create `miniprogram/subpackages/science-library/generated/search-index.js`: deterministic generated public search documents.
- Create `miniprogram/subpackages/science-library/pages/search/search.{js,json,wxml,wxss}`: global library and local search UI.
- Create `miniprogram/subpackages/science-library/pages/article/article.{js,json,wxml,wxss}`: article reader for the 13 new articles.
- Create 13 JPEG files under `miniprogram/subpackages/science-library/assets/illustrations/` and `ATTRIBUTION.md`.

### Build, registration, verification, and tests

- Create `scripts/build-science-search-index.js`: deterministic projection and serialization.
- Modify `package.json`: add `build:science-search`.
- Modify `miniprogram/app.json`: register `subpackages/science-library` after `subpackages/breast-awareness` and before `subpackages/wellness`.
- Modify `scripts/verify-miniprogram.js`: exact package inventory, package budget, article count, source count, and search-index authority checks.
- Add focused tests listed in each task; update existing hard-coded article, page, package, font, sharing, and button inventories only where the new feature changes the public contract.

---

### Task 1: OpenSpec Apply-Ready Contract

**Files:**
- Create: `openspec/changes/add-global-science-semantic-search/proposal.md`
- Create: `openspec/changes/add-global-science-semantic-search/design.md`
- Create: `openspec/changes/add-global-science-semantic-search/specs/global-science-library/spec.md`
- Create: `openspec/changes/add-global-science-semantic-search/tasks.md`
- Reference: `docs/superpowers/specs/2026-08-13-global-science-semantic-search-design.md`

**Interfaces:**
- Consumes: approved design document.
- Produces: apply-ready OpenSpec change `add-global-science-semantic-search` with scenarios for content, search, privacy, routing, deterministic generation, layout, and package direction.

- [ ] **Step 1: Create the change and inspect required artifacts**

```bash
openspec new change add-global-science-semantic-search
openspec status --change add-global-science-semantic-search
openspec instructions proposal --change add-global-science-semantic-search
```

Expected: the CLI lists proposal, design, specs, and tasks artifacts without modifying product code.

- [ ] **Step 2: Write the proposal and design artifacts**

The proposal must explicitly name these capabilities:

```markdown
- global-science-library: 13 new articles, seven reviewed expansions, and public-source boundaries
- local-semantic-search: deterministic local ranking, controlled synonyms, and no query persistence
- science-section-navigation: two outer entries and safe section anchors across three article families
- science-library-delivery: isolated subpackage, deterministic index, package budgets, and DevTools compile
```

The design must freeze `EventChannel` as the one-use query transport and must prohibit query strings, storage, cloud calls, and main-to-subpackage imports.

- [ ] **Step 3: Write delta requirements and scenarios**

At minimum include literal scenarios for:

```markdown
- “胸口的港” resolves the port/PICC comparison section without inferring a device choice.
- “HER-2 2+” resolves the IHC/ISH explanation and does not choose treatment.
- Search query is absent from route, share payload, storage, pet context, and logs.
- An invalid section ID opens the valid article at its top.
- Every published article appears exactly once in the generated index.
- Main and subpackage dependency direction remains valid.
```

- [ ] **Step 4: Write implementation tasks mirroring Tasks 2–9**

Use checkboxes and name the exact focused test command for each task. Keep iOS manual checks unchecked until actually executed.

- [ ] **Step 5: Validate apply readiness**

Run:

```bash
openspec status --change add-global-science-semantic-search
openspec validate add-global-science-semantic-search --strict
```

Expected: all required artifacts complete and strict validation passes.

- [ ] **Step 6: Commit the OpenSpec contract**

```bash
git add openspec/changes/add-global-science-semantic-search
git commit -m "docs: specify global science search"
```

---

### Task 2: Stable Article Section Identities and Safe Anchors

**Files:**
- Modify: `miniprogram/content/science/create-article.js`
- Modify: `miniprogram/content/science/create-pack-page.js`
- Modify: `miniprogram/components/science-article-view/science-article-view.{js,wxml,wxss}`
- Modify: `miniprogram/subpackages/breast-awareness/content/article-schema.js`
- Modify: `miniprogram/subpackages/breast-awareness/content/articles-changes.js`
- Modify: `miniprogram/subpackages/breast-awareness/content/articles-screening.js`
- Modify: `miniprogram/subpackages/breast-awareness/content/articles-findings.js`
- Modify: `miniprogram/subpackages/breast-awareness/content/articles-decisions.js`
- Modify: `miniprogram/domain/awareness-topic-navigation.js`
- Modify: `miniprogram/subpackages/breast-awareness/pages/article/article.{js,wxml,wxss}`
- Test: `tests/content/stage-science-library-content.test.js`
- Test: `tests/content/breast-awareness-content.test.js`
- Test: `tests/domain/awareness-topic-navigation.test.js`
- Test: `tests/pages/science-subpackage-pages.test.js`
- Test: `tests/pages/breast-awareness-article-page.test.js`
- Test: `tests/components/science-article-view.test.js`

**Interfaces:**
- Consumes: existing `createScienceArticle(config)` and awareness `section(...)` factories.
- Produces: `section.sectionId`, safe `/^[a-z][a-z0-9-]{2,63}$/` identity, `scrollToSection(sectionId)`, and article-page support for `sectionId` with top-of-article fallback.

- [ ] **Step 1: Add failing stable-section domain tests**

```js
test('every stage and awareness section exposes a stable safe identity', () => {
  for (const article of getAllScienceArticles()) {
    assert.deepEqual(article.sections.map((section) => section.sectionId), ['overview', 'care-team'])
  }
  for (const article of getAwarenessArticles()) {
    assert.equal(new Set(article.sections.map((section) => section.sectionId)).size, article.sections.length)
    for (const section of article.sections) assert.match(section.sectionId, /^[a-z][a-z0-9-]{2,63}$/)
  }
})
```

Add a mutation assertion showing that reordering awareness sections does not change the target selected by `resolveAwarenessKeywordTarget`.

- [ ] **Step 2: Add failing page and component anchor tests**

```js
test('pack page requests one safe section and invalid ids stay at the article top', () => {
  assert.equal(resolvePackArticle('treatment-planning', {
    articleId: 'her2-positive-treatment', sectionId: 'care-team'
  }).targetSectionId, 'care-team')
  assert.equal(resolvePackArticle('treatment-planning', {
    articleId: 'her2-positive-treatment', sectionId: '../private'
  }).targetSectionId, '')
})
```

For the component, inject `createSelectorQuery` and `pageScrollTo`; assert one call for `overview`, zero calls for an unsafe ID, and the highlight clears without a looping timer.

- [ ] **Step 3: Run the focused tests and confirm RED**

```bash
node --test \
  tests/content/stage-science-library-content.test.js \
  tests/content/breast-awareness-content.test.js \
  tests/domain/awareness-topic-navigation.test.js \
  tests/pages/science-subpackage-pages.test.js \
  tests/pages/breast-awareness-article-page.test.js \
  tests/components/science-article-view.test.js
```

Expected: FAIL because `sectionId`, `targetSectionId`, and `scrollToSection` do not exist.

- [ ] **Step 4: Implement stable section factories**

Stage articles use fixed semantic roles:

```js
function freezeSection(sectionId, section) {
  return Object.freeze({ sectionId, heading: section.heading, paragraphs: Object.freeze(section.paragraphs) })
}

const sections = [
  freezeSection('overview', { heading: '先把这件事说清楚', paragraphs: overviewParagraphs }),
  freezeSection('care-team', { heading: '带着这些信息去沟通', paragraphs: careParagraphs })
]
```

Change the awareness helper signature to `section(sectionId, title, paragraphs, bullets)` and give every existing section an explicit identity derived from its meaning, not its array position. Update `discoverKeywords` to use `sectionId`; retain `sectionIndex` only as a read compatibility fallback.

- [ ] **Step 5: Implement component-local scrolling and safe fallback**

Use the component's own selector query so it can see elements inside its component boundary:

```js
scrollToSection(sectionId) {
  if (!SAFE_SECTION_ID.test(sectionId)) return false
  const query = this.createSelectorQuery()
  query.select(`#science-section-${sectionId}`).boundingClientRect()
  query.selectViewport().scrollOffset()
  query.exec(([rect, viewport]) => {
    if (!rect || !viewport) return
    wx.pageScrollTo({ scrollTop: viewport.scrollTop + rect.top - 16, duration: this.data.reducedMotion ? 0 : 280 })
    this.setData({ highlightedSectionId: sectionId })
  })
  return true
}
```

Render `id="science-section-{{item.sectionId}}"` and a highlight class. The page invokes the method once from `onReady`; invalid or missing targets perform no scroll.

- [ ] **Step 6: Re-run the focused tests and confirm GREEN**

Run the Step 3 command. Expected: all pass.

- [ ] **Step 7: Commit the anchor contract**

```bash
git add miniprogram/content/science/create-article.js \
  miniprogram/content/science/create-pack-page.js \
  miniprogram/components/science-article-view \
  miniprogram/subpackages/breast-awareness/content \
  miniprogram/subpackages/breast-awareness/pages/article \
  miniprogram/domain/awareness-topic-navigation.js \
  tests/content tests/domain/awareness-topic-navigation.test.js \
  tests/pages/science-subpackage-pages.test.js \
  tests/pages/breast-awareness-article-page.test.js \
  tests/components/science-article-view.test.js
git commit -m "feat: add stable science section anchors"
```

---

### Task 3: Thirteen New Articles and Seven Reviewed Expansions

**Files:**
- Create: `miniprogram/subpackages/science-library/content/article-schema.js`
- Create: `miniprogram/subpackages/science-library/content/sources.js`
- Create: `miniprogram/subpackages/science-library/content/articles-subtypes.js`
- Create: `miniprogram/subpackages/science-library/content/articles-vascular-access.js`
- Create: `miniprogram/subpackages/science-library/content/articles-treatment-life.js`
- Create: `miniprogram/subpackages/science-library/content/index.js`
- Modify: `miniprogram/content/science/article-editorial-copy.js`
- Test: `tests/content/science-library-content.test.js`
- Test: `tests/content/science-diagnosis-understanding.test.js`
- Test: `tests/content/science-treatment-planning.test.js`
- Test: `tests/content/science-long-term-recovery.test.js`
- Test: `tests/content/science-follow-up-life.test.js`
- Test: `tests/static/science-medical-safety.test.js`

**Interfaces:**
- Consumes: stable `sectionId` contract from Task 2 and existing science source shape `{ sourceId, institution, title, year, url, accessedAt, sourceType }`.
- Produces: `getScienceLibraryArticles()`, `getScienceLibraryArticle(articleId)`, exactly 13 immutable articles, new public sources, and seven reviewed existing-article expansions.

- [ ] **Step 1: Add failing content inventory and safety tests**

Freeze these exact IDs and titles:

| ID | Title | Topic | Required sources | Required section IDs |
|---|---|---|---|---|
| `breast-subtype-combinations` | 常见乳腺癌受体组合怎样看？ | subtype-pathology | NHC breast guideline, NCI biomarkers | `four-combinations`, `what-it-does-not-decide` |
| `er-pr-positive-basics` | ER、PR 阳性与内分泌治疗有什么关系？ | subtype-pathology | NCI biomarkers, NCI hormone therapy | `receptor-meaning`, `treatment-conversation` |
| `her2-ihc-ish-results` | HER2 的 IHC、ISH/FISH 结果怎样理解？ | subtype-pathology | NHC breast guideline, NCI biomarkers | `testing-path`, `questions-to-confirm` |
| `triple-negative-common-questions` | 三阴性乳腺癌常见问题 | subtype-pathology | NCI TNBC, NCI TNBC treatment, NCI BRCA | `what-triple-negative-means`, `available-conversations` |
| `port-picc-cvc-comparison` | 输液港、PICC 与 CVC 有什么不同？ | vascular-access | NHC WS/T 433—2023, CDC central lines | `placement-and-use`, `daily-life-comparison` |
| `central-line-daily-life` | 输液港和 PICC 的日常维护与活动 | vascular-access | NHC WS/T 433—2023, CDC oncology infection control | `hospital-plan-first`, `washing-clothing-activity` |
| `central-line-warning-signs` | 静脉通路出现哪些变化适合联系医院？ | vascular-access | CDC central lines, NHC WS/T 433—2023 | `what-to-observe`, `how-to-contact` |
| `pre-treatment-blood-tests` | 治疗前的血常规、肝肾功能分别看什么？ | reaction-management | NCI treatment side effects, NHC breast guideline | `why-these-tests`, `bring-to-the-visit` |
| `fever-infection-neutropenia` | 发热、感染与中性粒细胞减少怎样记录和求助？ | reaction-management | NCI infection/neutropenia | `record-before-calling`, `follow-hospital-thresholds` |
| `nausea-mouth-hydration` | 恶心、呕吐、口腔不适和补水进食 | reaction-management | NCI nausea, NCI mouth/throat, NCI nutrition | `eating-and-drinking`, `what-to-report` |
| `peripheral-neuropathy-safety` | 手足麻木与周围神经不适怎样记录？ | reaction-management | NCI peripheral neuropathy | `describe-the-pattern`, `daily-safety` |
| `fatigue-sleep-activity` | 治疗期间的疲劳、睡眠和循序活动 | life-during-treatment | NCI fatigue, NCI treatment side effects | `fatigue-is-different`, `pace-and-record` |
| `hair-skin-nail-changes` | 脱发、皮肤和指甲变化怎样照顾自己？ | life-during-treatment | NCI hair loss, NCI skin/nail | `common-changes`, `comfort-and-contact` |

The test must also reject `flush`, `heparin`, `mL`, `每周`, `每月维护`, `自行拔管`, diagnosis claims, risk grading, cure claims, and treatment guarantees in user-visible vascular-access text.

- [ ] **Step 2: Run content tests and confirm RED**

```bash
node --test \
  tests/content/science-library-content.test.js \
  tests/content/science-diagnosis-understanding.test.js \
  tests/content/science-treatment-planning.test.js \
  tests/content/science-long-term-recovery.test.js \
  tests/content/science-follow-up-life.test.js \
  tests/static/science-medical-safety.test.js
```

Expected: FAIL because the library content modules and expanded sections are absent.

- [ ] **Step 3: Implement the strict article schema and source registry**

Use this public shape and reject unknown fields in tests:

```js
ScienceLibraryArticleV1 {
  schemaVersion: 1,
  articleId: string,
  title: string,
  topicId: string,
  stageId: string | null,
  description: string,
  oneMinuteSummary: string[],
  sections: Array<{ sectionId: string, heading: string, paragraphs: string[] }>,
  questionsForCareTeam: string[],
  sourceRefs: string[],
  readingMinutes: number,
  illustration: { src: string, alt: string, caption: string },
  contentVersion: "1.0.0",
  reviewedAt: "2026-08-13",
  reviewStatus: "published",
  disclaimerType: "general-medical-education"
}
```

Add exact source entries for NHC WS/T 433—2023, CDC central lines, CDC outpatient oncology infection control, NCI side effects, infection/neutropenia, nausea/vomiting, mouth/throat, peripheral neuropathy, fatigue, skin/nail, hair loss, and fertility. All URLs must be HTTPS and source titles must match the official page.

- [ ] **Step 4: Write the 13 reviewed articles**

Each article must contain 400–1,200 Chinese characters of body text, two to four one-minute bullets, two or more stable sections, two or more care-team questions, and inline source attribution. The factual and safety boundary for each article is fixed by the table in Step 1. Do not copy more than a short necessary phrase from any source.

- [ ] **Step 5: Expand the four subtype and three life articles**

Update exact existing entries in `article-editorial-copy.js`:

```text
er-pr-her2-ki67
hr-positive-treatment
her2-positive-treatment
triple-negative-treatment
balanced-diet-and-supplements
body-image-intimacy-fertility
work-travel-exercise
```

The four subtype entries must follow “检测含义 → 组合名称 → 治疗沟通 → 不能据此决定什么”. The three life entries must add, respectively: treatment nutrition/weight boundary; ovarian function/fertility/menopause/intimacy; work/travel/dentistry/vaccination planning with the care team.

- [ ] **Step 6: Re-run content tests and confirm GREEN**

Run the Step 2 command. Expected: all pass and exact inventory is 13.

- [ ] **Step 7: Commit the reviewed content**

```bash
git add miniprogram/subpackages/science-library/content \
  miniprogram/content/science/article-editorial-copy.js \
  tests/content tests/static/science-medical-safety.test.js
git commit -m "feat: expand subtype and treatment-life science"
```

---

### Task 4: Original Watercolor Illustrations

**Files:**
- Create: `miniprogram/subpackages/science-library/assets/illustrations/*.jpg` (13 exact article IDs)
- Create: `miniprogram/subpackages/science-library/assets/illustrations/ATTRIBUTION.md`
- Test: `tests/content/science-library-illustrations.test.js`

**Interfaces:**
- Consumes: exact 13 article IDs and `illustration.src` paths from Task 3.
- Produces: 13 local 640×480-or-smaller JPEG concept illustrations, each under 120 KiB, with traceable original-generation metadata.

- [ ] **Step 1: Add failing asset-contract tests**

```js
test('every library article ships one bounded original JPEG', () => {
  for (const article of getScienceLibraryArticles()) {
    assert.equal(article.illustration.src, `/subpackages/science-library/assets/illustrations/${article.articleId}.jpg`)
    const metadata = readJpegMetadata(runtimePath(article.illustration.src))
    assert.ok(metadata.width <= 640 && metadata.height <= 480)
    assert.ok(metadata.bytes <= 120 * 1024)
  }
})
```

Also assert `ATTRIBUTION.md` lists all 13 IDs and labels each as an original concept illustration generated for this project, not copied medical imagery.

- [ ] **Step 2: Run the asset test and confirm RED**

```bash
node --test tests/content/science-library-illustrations.test.js
```

Expected: FAIL with missing asset files.

- [ ] **Step 3: Use the `imagegen` skill and generate the source visuals**

Use one shared visual system: warm off-white paper, watercolor wash, sage green and muted lavender, adult patient-centered objects, no anatomy photo, no pathology slide, no dosage text, no brand or hospital logo. Use these focal motifs:

```text
subtype combinations: four labeled paths converging on a discussion notebook
ER/PR: receptor symbols beside a care-team conversation card
HER2 testing: IHC and ISH report cards connected by a confirmation arrow
triple negative: three crossed receptor symbols leading to several treatment-discussion paths
port/PICC/CVC: three simplified device placements on neutral torso/arm outlines
daily line life: clothing, shower cover, movement, and appointment bag
line warning signs: observation card with redness, swelling, leakage, and thermometer symbols
blood tests: blood count, liver, kidney report cards
infection: thermometer, symptom timeline, and hospital contact card
nausea/mouth/hydration: small meals, cup, mouth-care card
neuropathy: hands, feet, safe shoes, and handrail
fatigue/sleep/activity: bed, chair, short walk, and pacing clock
hair/skin/nails: scarf, moisturizer, nail card, and gentle-care objects
```

- [ ] **Step 4: Compress and normalize the generated JPEGs**

Use the workspace image libraries or ImageMagick only for format conversion, resizing, and lossless/quality compression; do not use Python to creatively edit the images. Keep each file at or below 640×480 and 120 KiB.

- [ ] **Step 5: Write attribution metadata and verify GREEN**

Record creation date, purpose, non-diagnostic boundary, and article mapping. Run:

```bash
node --test tests/content/science-library-illustrations.test.js
npm run verify
```

Expected: asset test passes and the package verifier remains within total budget.

- [ ] **Step 6: Commit the illustration set**

```bash
git add miniprogram/subpackages/science-library/assets \
  tests/content/science-library-illustrations.test.js
git commit -m "feat: add science library illustrations"
```

---

### Task 5: Deterministic Public Index and Local Semantic Ranking

**Files:**
- Create: `miniprogram/subpackages/science-library/content/search-concepts.js`
- Create: `miniprogram/subpackages/science-library/domain/science-search.js`
- Create: `scripts/build-science-search-index.js`
- Create: `miniprogram/subpackages/science-library/generated/search-index.js`
- Modify: `package.json`
- Test: `tests/domain/science-search.test.js`
- Test: `tests/static/science-search-build.test.js`
- Test: `tests/static/science-search-privacy.test.js`

**Interfaces:**
- Consumes: `getAllScienceArticles()`, `getAwarenessArticles()`, `getScienceLibraryArticles()`, and stable section IDs.
- Produces: `normalizeScienceQuery(value)`, `searchScienceIndex(index, query, options)`, `groupScienceDocuments(index)`, `resolveScienceSearchTarget(index, documentId, sectionId)`, generated `SEARCH_INDEX`, and `npm run build:science-search`.

- [ ] **Step 1: Add failing normalization and ranking tests**

Use literal expectations:

```js
const cases = [
  ['HER-2 2+ 是什么意思', 'her2-ihc-ish-results', 'testing-path'],
  ['胸口的港和手臂上的管怎么选', 'port-picc-cvc-comparison', 'daily-life-comparison'],
  ['手麻脚麻怎么办', 'peripheral-neuropathy-safety', 'daily-safety'],
  ['三阴是不是没有药了', 'triple-negative-common-questions', 'available-conversations'],
  ['治疗前为什么查肝功能', 'pre-treatment-blood-tests', 'why-these-tests']
]
for (const [query, articleId, sectionId] of cases) {
  const first = searchScienceIndex(index, query, { limit: 5 })[0]
  assert.equal(first.articleId, articleId)
  assert.equal(first.sectionId, sectionId)
}
```

Add tests for full-width text, mixed case, collapsed spaces, empty/over-80-Unicode-character rejection, stable ties, no low-confidence result, and defensive clones.

- [ ] **Step 2: Add failing build and privacy tests**

Assert that every published article appears once, every section target resolves, two builds are byte-identical, and the generated document keys are exactly:

```js
[
  'schemaVersion', 'documentId', 'sourceKind', 'articleId', 'title',
  'topicId', 'stageId', 'category', 'aliases', 'commonQuestions',
  'sections', 'route'
]
```

Reject `note`, `result`, `dose`, `record`, `profile`, `familyHistory`, `queryHistory`, `pet`, timestamps, and user IDs anywhere in the generated index.

- [ ] **Step 3: Run search tests and confirm RED**

```bash
node --test \
  tests/domain/science-search.test.js \
  tests/static/science-search-build.test.js \
  tests/static/science-search-privacy.test.js
```

Expected: FAIL because the engine, concepts, generator, and index do not exist.

- [ ] **Step 4: Implement reviewed concept mappings**

Use immutable entries with explicit target IDs:

```js
{
  conceptId: 'vascular-port',
  terms: ['输液港', 'port', '胸口的港', '胸前的港'],
  targets: [{ articleId: 'port-picc-cvc-comparison', sectionId: 'placement-and-use' }]
}
```

Include reviewed concepts for ER/PR/HR, HER2/Her-2/IHC/ISH/FISH, triple-negative, port/PICC/CVC, blood counts/liver/kidney tests, fever/neutropenia, nausea/mouth/hydration, neuropathy, fatigue/sleep/activity, and hair/skin/nails. Do not generate aliases from user data.

- [ ] **Step 5: Implement deterministic normalization and scoring**

Use fixed integer weights:

```js
const SCORE = Object.freeze({
  title: 100,
  topic: 90,
  commonQuestion: 80,
  alias: 70,
  sectionTitle: 55,
  term: 45,
  summary: 20
})
```

Token and concept matches add only these fixed weights. Require at least one title/topic/question/alias/section/term match; body-summary-only coincidences must not produce a result. Sort by descending score, then topic order, article order, section order, and `documentId`.

- [ ] **Step 6: Implement deterministic index generation**

The generator imports the three content authorities only in Node, validates all source and target identities, writes a stable `module.exports = { SEARCH_INDEX: Object.freeze(...) }` representation, and never reads `project.config.json`.

Add:

```json
"build:science-search": "node scripts/build-science-search-index.js"
```

- [ ] **Step 7: Build twice and confirm GREEN**

```bash
npm run build:science-search
cp miniprogram/subpackages/science-library/generated/search-index.js /tmp/science-index-first.js
npm run build:science-search
cmp /tmp/science-index-first.js miniprogram/subpackages/science-library/generated/search-index.js
node --test \
  tests/domain/science-search.test.js \
  tests/static/science-search-build.test.js \
  tests/static/science-search-privacy.test.js
```

Expected: `cmp` exits zero and all tests pass.

- [ ] **Step 8: Commit search authority and generated index**

```bash
git add package.json scripts/build-science-search-index.js \
  miniprogram/subpackages/science-library/content/search-concepts.js \
  miniprogram/subpackages/science-library/domain/science-search.js \
  miniprogram/subpackages/science-library/generated/search-index.js \
  tests/domain/science-search.test.js tests/static/science-search-*.test.js
git commit -m "feat: add local science semantic index"
```

---

### Task 6: Science Library Search and Article Pages

**Files:**
- Create: `miniprogram/subpackages/science-library/pages/search/search.{js,json,wxml,wxss}`
- Create: `miniprogram/subpackages/science-library/pages/article/article.{js,json,wxml,wxss}`
- Test: `tests/pages/science-library-search-page.test.js`
- Test: `tests/pages/science-library-article-page.test.js`
- Test: `tests/static/science-library-layout.test.js`
- Modify: `tests/static/button-alignment.test.js`
- Modify: `tests/static/global-font-size-page-coverage.test.js`

**Interfaces:**
- Consumes: `SEARCH_INDEX`, search functions from Task 5, article accessors from Task 3, stable article view from Task 2, `withFontSizePreference`, and `withSafePageSharing`.
- Produces: searchable public library page, eight-topic browse mode, no-result and retry states, and new-article reading page with safe section positioning.

- [ ] **Step 1: Add failing controller tests**

Cover these exact states:

```text
loading -> ready with eight topics and default recommendations
EventChannel query -> searched results without storage calls
blank query -> browse mode
overlong query -> inline validation, no search
no match -> no-result copy plus topic categories
malformed generated index -> retryable error, categories retained
result tap -> allowlisted route only
share -> neutral library identity without query
```

Assert zero calls to `wx.setStorage*`, network APIs, repositories, pet helpers, analytics, and console logging.

- [ ] **Step 2: Add failing WXML/WXSS layout tests**

Require search input, submit action, example questions, eight topic buttons, result cards, matched-section label, source-kind label, no-result state, medical boundary, font control, and generic safe sharing. Run the `standard`/`large`/`extra-large` × regular/narrow static matrix with no fixed result-card height or horizontal overflow.

- [ ] **Step 3: Run page tests and confirm RED**

```bash
node --test \
  tests/pages/science-library-search-page.test.js \
  tests/pages/science-library-article-page.test.js \
  tests/static/science-library-layout.test.js \
  tests/static/button-alignment.test.js \
  tests/static/global-font-size-page-coverage.test.js
```

Expected: FAIL because the pages are absent.

- [ ] **Step 4: Implement the search page**

Use a single controller-owned query string that is never persisted. Register the opener channel before default rendering:

```js
onLoad() {
  const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
  if (channel && typeof channel.once === 'function') {
    channel.once('scienceQuery', ({ query } = {}) => this.applyIncomingQuery(query))
  }
  this.loadIndex()
}
```

Render result cards with `data-document-id` and `data-section-id`; resolve the target through `resolveScienceSearchTarget` immediately before navigation rather than trusting WXML datasets as routes.

- [ ] **Step 5: Implement the new-article page**

Validate `articleId` and `sectionId`, fetch only from `getScienceLibraryArticle`, render the existing `science-article-view`, call its one-shot scroll method on ready, and use public-article safe sharing that includes only `articleId`.

- [ ] **Step 6: Re-run page tests and confirm GREEN**

Run the Step 3 command. Expected: all pass.

- [ ] **Step 7: Commit the library pages**

```bash
git add miniprogram/subpackages/science-library/pages \
  tests/pages/science-library-*.test.js \
  tests/static/science-library-layout.test.js \
  tests/static/button-alignment.test.js \
  tests/static/global-font-size-page-coverage.test.js
git commit -m "feat: add science library pages"
```

---

### Task 7: Two Outermost Search Entrypoints

**Files:**
- Modify: `sources/miniprogram/pages/journey/journey.js`
- Generate: `miniprogram/pages/journey/journey.js`
- Modify: `miniprogram/pages/journey/journey.wxml`
- Modify: `miniprogram/pages/journey/journey.wxss`
- Modify: `miniprogram/subpackages/breast-awareness/pages/home/home.{js,wxml,wxss}`
- Test: `tests/pages/journey-page.test.js`
- Test: `tests/pages/breast-awareness-page.test.js`
- Test: `tests/static/journey-generated-source.test.js`
- Test: `tests/static/science-search-privacy.test.js`

**Interfaces:**
- Consumes: `/subpackages/science-library/pages/search/search` route and `scienceQuery` EventChannel event.
- Produces: identical lightweight search entries on journey and awareness home, with no query string and no storage.

- [ ] **Step 1: Add failing dual-entry tests**

```js
test('outer search sends a one-use query without placing it in the route', () => {
  const calls = []
  const page = createPage({ navigateTo(options) {
    calls.push(options.url)
    options.success({ eventChannel: { emit(name, payload) { emitted.push([name, payload]) } } })
  } })
  page.onScienceSearchInput({ detail: { value: 'HER2 2+' } })
  page.onOpenScienceLibrary()
  assert.deepEqual(calls, ['/subpackages/science-library/pages/search/search'])
  assert.deepEqual(emitted, [['scienceQuery', { query: 'HER2 2+' }]])
})
```

Add a navigation-success-without-EventChannel case that still opens the library and makes no storage call.

- [ ] **Step 2: Run entry tests and confirm RED**

```bash
node --test \
  tests/pages/journey-page.test.js \
  tests/pages/breast-awareness-page.test.js \
  tests/static/journey-generated-source.test.js \
  tests/static/science-search-privacy.test.js
```

Expected: FAIL because the inputs and handlers are absent.

- [ ] **Step 3: Implement the journey authority and awareness entry**

Both pages keep only `scienceQuery` in volatile page data. Normalize only length and whitespace at entry; semantic normalization belongs to the library engine. Navigation must use this exact pattern:

```js
navigateTo({
  url: SCIENCE_LIBRARY_ROUTE,
  success(result) {
    const channel = result && result.eventChannel
    if (query && channel && typeof channel.emit === 'function') {
      channel.emit('scienceQuery', { query })
    }
  }
})
```

Do not use URL parameters, global variables, `getApp()`, or storage.

- [ ] **Step 4: Add accessible search entry markup**

Place the entry below each hero and before primary content. Use a real `<input>` and shared `ui-action-button`; allow multiline placeholder wrapping outside the input for extra-large text. Keep minimum tap height 88rpx.

- [ ] **Step 5: Rebuild journey twice and confirm GREEN**

```bash
npm run build:journey
cp miniprogram/pages/journey/journey.js /tmp/journey-search-first.js
npm run build:journey
cmp /tmp/journey-search-first.js miniprogram/pages/journey/journey.js
node --test \
  tests/pages/journey-page.test.js \
  tests/pages/breast-awareness-page.test.js \
  tests/static/journey-generated-source.test.js \
  tests/static/science-search-privacy.test.js
```

Expected: byte-identical build and all tests pass.

- [ ] **Step 6: Commit dual entrypoints**

```bash
git add sources/miniprogram/pages/journey/journey.js \
  miniprogram/pages/journey \
  miniprogram/subpackages/breast-awareness/pages/home \
  tests/pages/journey-page.test.js tests/pages/breast-awareness-page.test.js \
  tests/static/journey-generated-source.test.js tests/static/science-search-privacy.test.js
git commit -m "feat: connect global science search entrypoints"
```

---

### Task 8: Registration, Public Routing, and Release Metadata

**Files:**
- Modify: `miniprogram/app.json`
- Modify: `scripts/verify-miniprogram.js`
- Modify: `miniprogram/pages/profile/profile.js`
- Modify: `tests/static/project-structure.test.js`
- Modify: `tests/static/page-sharing-coverage.test.js`
- Modify: `tests/static/package-dependency-boundaries.test.js`
- Modify: `tests/static/quick-release-boundaries.test.js`
- Modify: `tests/pages/profile-page.test.js`
- Modify: any exact page inventory test reported by the initial focused run, but only to add the two registered science-library pages.

**Interfaces:**
- Consumes: complete new package and build authority.
- Produces: exact registered package order, version `1.5.0`, safe sharing, package-direction proof, and updated verifier counts.

- [ ] **Step 1: Add failing registration and release tests**

Require exact package order:

```js
[
  'subpackages/science-check-waiting',
  'subpackages/science-diagnosis-understanding',
  'subpackages/science-treatment-planning',
  'subpackages/science-preoperative-treatment',
  'subpackages/science-surgery-recovery',
  'subpackages/science-radio-chemo-adjuvant',
  'subpackages/science-long-term-recovery',
  'subpackages/science-follow-up-life',
  'subpackages/breast-awareness',
  'subpackages/science-library',
  'subpackages/wellness'
]
```

Require library pages `pages/search/search` and `pages/article/article`, version `1.5.0`, safe share wrappers, and no main-to-library or cross-subpackage require.

- [ ] **Step 2: Run focused static tests and confirm RED**

```bash
node --test \
  tests/static/project-structure.test.js \
  tests/static/page-sharing-coverage.test.js \
  tests/static/package-dependency-boundaries.test.js \
  tests/static/quick-release-boundaries.test.js \
  tests/pages/profile-page.test.js
```

Expected: FAIL because the package and version are not registered.

- [ ] **Step 3: Register package and update exact inventories**

Add:

```json
{
  "root": "subpackages/science-library",
  "pages": ["pages/search/search", "pages/article/article"]
}
```

Update only exact affected inventories. Preserve all existing package and page order outside the insertion.

- [ ] **Step 4: Update release version and verifier metrics**

Set `RELEASE_VERSION = '1.5.0'`. Make the verifier print and validate:

```text
science_articles_existing=77
science_articles_new=13
science_search_documents=90
science_search_sections=<derived exact count>
```

The document count is derived from 61 stage + 16 awareness + 13 new articles and must be asserted as 90. Section count must be computed and compared with the generated authority, not hard-coded from memory.

- [ ] **Step 5: Re-run focused tests and package verification**

```bash
node --test \
  tests/static/project-structure.test.js \
  tests/static/page-sharing-coverage.test.js \
  tests/static/package-dependency-boundaries.test.js \
  tests/static/quick-release-boundaries.test.js \
  tests/pages/profile-page.test.js
npm run verify
```

Expected: all tests pass; main has at least 8 KiB headroom; science-library is below 1.8 MiB; total is below 20 MiB.

- [ ] **Step 6: Commit registration and metadata**

```bash
git add miniprogram/app.json miniprogram/pages/profile/profile.js \
  scripts/verify-miniprogram.js tests/static tests/pages/profile-page.test.js
git commit -m "chore: register science library release"
```

---

### Task 9: Full Verification, Review, and WeChat DevTools Acceptance

**Files:**
- Modify: `docs/testing/quick-release-checklist.md`
- Modify: `openspec/changes/add-global-science-semantic-search/tasks.md`
- Create: `docs/testing/2026-08-13-global-science-search-verification.md`

**Interfaces:**
- Consumes: completed Tasks 1–8.
- Produces: fresh full verification evidence, independent review with all critical/important findings resolved, compiled DevTools project, and an unmerged/unuploaded feature branch ready for user choice.

- [ ] **Step 1: Run every deterministic generator twice**

```bash
npm run build:sharing
npm run build:companion
npm run build:journey
npm run build:record
npm run build:science-search
git diff --check
```

Then rerun each generator and use the existing authority tests to prove byte identity.

- [ ] **Step 2: Run the complete automated suite and release verifier**

```bash
npm test
npm run verify
openspec validate add-global-science-semantic-search --strict
git diff --check
```

Expected: zero test failures, `RESULT=PASS`, strict OpenSpec validation, and clean whitespace checks.

- [ ] **Step 3: Perform a privacy and medical-boundary audit**

Verify literal probes:

```text
HER-2 2+
胸口的港和手臂上的管
三阴是不是没药了
发烧了能不能继续化疗
手麻脚麻
```

Confirm the index returns reviewed reading targets only and never returns a generated diagnosis, device choice, treatment decision, or urgent threshold invented by the app. Inspect search route, share payload, storage calls, logs, and pet context for query absence.

- [ ] **Step 4: Obtain independent code and spec review**

Review the full diff against the approved design and OpenSpec. Require separate findings for content safety, package direction, index determinism, query privacy, section routing, and test evidence. Any Critical or Important finding must first receive a failing regression test, then a minimal fix and a fresh rerun of Step 2.

- [ ] **Step 5: Compile and inspect in WeChat Developer Tools**

```bash
'/Applications/wechatwebdevtools.app/Contents/MacOS/cli' open \
  --project "$PWD" --disable-gpu --lang zh
'/Applications/wechatwebdevtools.app/Contents/MacOS/cli' preview \
  --project "$PWD" --qr-format image \
  --qr-output /tmp/canoe-science-search-preview/preview.png \
  --info-output /tmp/canoe-science-search-preview/preview.json \
  --lang zh
```

In the simulator, check both outer entries, five literal probes from Step 3, eight categories, no-result recovery, existing stage article anchor, awareness article anchor, new library article anchor, invalid-anchor top fallback, neutral sharing, and `standard`/`large`/`extra-large` at regular and narrow widths. Record only actually observed outcomes.

- [ ] **Step 6: Update evidence and OpenSpec checkboxes**

Write exact test counts, package bytes, DevTools package table, inspected routes, and any unexecuted iOS checks to `docs/testing/2026-08-13-global-science-search-verification.md`. Check only tasks backed by evidence; do not mark iOS manual verification complete unless performed.

- [ ] **Step 7: Commit verification artifacts**

```bash
git add docs/testing/quick-release-checklist.md \
  docs/testing/2026-08-13-global-science-search-verification.md \
  openspec/changes/add-global-science-semantic-search/tasks.md
git commit -m "test: verify global science search"
```

- [ ] **Step 8: Use the finishing workflow**

Run `superpowers:verification-before-completion`, then `superpowers:finishing-a-development-branch`. Present the user's local merge, PR, or keep-branch choices. Do not merge, push, upload, submit for review, or release automatically.
