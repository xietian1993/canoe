# Science Illustration System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give all 61 published science articles one medically reviewed B-style illustration loaded through eight stage subpackages.

**Architecture:** A strict illustration manifest maps article IDs to stage-local assets, alt text, captions, disclaimer, and approval state. Stage detail routes to a lightweight wrapper in the matching subpackage, while a main-package shared article-view component renders content consistently and provides recoverable image/package fallbacks.

**Tech Stack:** WeChat Mini Program subpackages, JavaScript/WXML/WXSS, Node.js `node:test`, AI-generated raster assets reviewed and compressed before inclusion.

## Global Constraints

- Exactly 61 published articles across 8 stages must have unique approved assets.
- Use B-style professional contemporary 2D animated editorial infographics.
- No embedded text, logos, watermarks, realistic lesions, blood, diagnostic certainty, or treatment promises.
- Every image needs non-empty alt, caption, fixed disclaimer, version, and `reviewStatus: 'approved'`.
- Main package must not contain the 61 final article images.
- Each subpackage must remain below the WeChat limit and leave upgrade headroom.
- A missing image or failed package load must never produce a blank article.
- Use the existing companion only as an occasional small guide, never as medical authority.

---

### Task 1: Strict illustration manifest and article contract

**Files:**
- Create: `miniprogram/content/science/science-illustrations.js`
- Modify: `miniprogram/domain/stage-science-library.js`
- Modify: `miniprogram/content/science/index.js`
- Create: `tests/content/science-illustrations.test.js`
- Modify: `tests/domain/stage-science-library.test.js`
- Modify: `tests/content/stage-science-library-content.test.js`

**Interfaces:**
- Consumes: 61 published article IDs and stage IDs.
- Produces: `getAllScienceArticles()` from `content/science/index.js`; `getScienceIllustrationMetadata(articleId)` for build/review tooling; production-safe `getScienceIllustration(articleId)` that returns only approved entries; `getScienceArticleRoute(articleId)`; and frozen illustration objects `{assetKey,stageId,src,alt,caption,disclaimer,reviewStatus,version}`.

- [ ] **Step 1: Add failing contract and coverage tests**

```js
for (const article of getAllScienceArticles()) {
  const visual = getScienceIllustrationMetadata(article.articleId)
  assert.equal(visual.stageId, article.stageId)
  assert.equal(visual.reviewStatus, 'planned')
  assert.match(visual.src, new RegExp(`^/subpackages/science-${article.stageId}/assets/`))
  assert.match(visual.disclaimer, /科普示意图.*不用于判断个体病情/)
  assert.equal(getScienceIllustration(article.articleId), null)
}
assert.equal(new Set(getAllScienceArticles().map((article) => getScienceIllustrationMetadata(article.articleId).assetKey)).size, 61)
```

Also reject unknown fields, unsafe paths, empty accessibility text, duplicate keys, and non-approved production resources.

- [ ] **Step 2: Run manifest/library tests and verify RED**

Run: `node --test tests/content/science-illustrations.test.js tests/domain/stage-science-library.test.js tests/content/stage-science-library-content.test.js`

Expected: FAIL because illustration metadata does not exist.

- [ ] **Step 3: Implement the immutable manifest and route map**

Use one explicit `planned` entry per article. Only the medical/visual review task may change an entry to `approved`; production rendering must call `getScienceIllustration`, never the metadata accessor. Route selection may use the entry's stage even while planned so the wrapper can render the article text with the image fallback during development. Route format:

```js
const STAGE_PACKAGE_ROOT = {
  'check-waiting': '/subpackages/science-check-waiting/pages/article/article',
  'diagnosis-understanding': '/subpackages/science-diagnosis-understanding/pages/article/article',
  'treatment-planning': '/subpackages/science-treatment-planning/pages/article/article',
  'preoperative-treatment': '/subpackages/science-preoperative-treatment/pages/article/article',
  'surgery-recovery': '/subpackages/science-surgery-recovery/pages/article/article',
  'radio-chemo-adjuvant': '/subpackages/science-radio-chemo-adjuvant/pages/article/article',
  'long-term-recovery': '/subpackages/science-long-term-recovery/pages/article/article',
  'follow-up-life': '/subpackages/science-follow-up-life/pages/article/article'
}
```

`getScienceArticleRoute` returns `${root}?articleId=${encodeURIComponent(articleId)}` only for a published article with approved visual metadata.

- [ ] **Step 4: Run tests and verify GREEN**

Run: `node --test tests/content/science-illustrations.test.js tests/domain/stage-science-library.test.js tests/content/stage-science-library-content.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the content contract**

```bash
git add miniprogram/content/science miniprogram/domain/stage-science-library.js tests/content/science-illustrations.test.js tests/domain/stage-science-library.test.js tests/content/stage-science-library-content.test.js
git commit -m "feat: define science illustration manifest"
```

### Task 2: Shared article view and stage-subpackage routing

**Files:**
- Create: `miniprogram/components/science-article-view/science-article-view.js`
- Create: `miniprogram/components/science-article-view/science-article-view.json`
- Create: `miniprogram/components/science-article-view/science-article-view.wxml`
- Create: `miniprogram/components/science-article-view/science-article-view.wxss`
- Modify: `miniprogram/pages/science-article/science-article.js`
- Modify: `miniprogram/pages/science-article/science-article.wxml`
- Modify: `miniprogram/pages/science-article/science-article.json`
- Modify: `miniprogram/pages/stage-detail/stage-detail.js`
- Modify: `miniprogram/app.json`
- Modify: `tests/pages/science-article-page.test.js`
- Modify: `tests/content/stage-detail-content.test.js`
- Modify: `tests/static/project-structure.test.js`

**Interfaces:**
- Consumes: `getScienceArticle`, `getScienceIllustration`, and `getScienceArticleRoute`.
- Produces: reusable `<science-article-view article="{{article}}" stage="{{stage}}" illustration="{{illustration}}" />`; stage detail uses the package route; old main route remains a compatibility renderer.

- [ ] **Step 1: Add failing route, component, and `app.json` structure tests**

```js
assert.equal(
  buildScienceArticleRoute('dense-breasts-imaging'),
  '/subpackages/science-check-waiting/pages/article/article?articleId=dense-breasts-imaging'
)
assert.equal(app.subPackages.length, 8)
assert.ok(componentWxml.includes('illustration.alt'))
assert.ok(componentWxml.includes('binderror="onIllustrationError"'))
```

- [ ] **Step 2: Run focused tests and verify RED**

Run: `node --test tests/pages/science-article-page.test.js tests/content/stage-detail-content.test.js tests/static/project-structure.test.js`

Expected: FAIL because the main page owns the article markup and no subpackages exist.

- [ ] **Step 3: Extract the shared article component and register eight ordinary subpackages**

Move the existing article body, sources, extended reading, and disclaimer into the component. Add an illustration card before “先看一分钟” with fixed aspect ratio, alt text rendered for accessibility, caption, and disclaimer. `onIllustrationError` swaps to a warm fallback card while leaving the full article visible. When `getScienceIllustration` returns `null` for a planned entry, use the same fallback and never expose an unapproved asset.

`app.json` uses `subPackages` entries with roots under `subpackages/science-<stage-id>` and one page `pages/article/article` each. Do not use independent subpackages.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `node --test tests/pages/science-article-page.test.js tests/content/stage-detail-content.test.js tests/static/project-structure.test.js`

Expected: PASS.

- [ ] **Step 5: Commit the page architecture**

```bash
git add miniprogram/components/science-article-view miniprogram/pages/science-article miniprogram/pages/stage-detail/stage-detail.js miniprogram/app.json tests/pages/science-article-page.test.js tests/content/stage-detail-content.test.js tests/static/project-structure.test.js
git commit -m "feat: route science articles through stage packages"
```

### Task 3: Eight subpackage wrappers and recoverable loading states

**Files:**
- Create: `miniprogram/subpackages/science-*/pages/article/article.js` (8 files)
- Create: `miniprogram/subpackages/science-*/pages/article/article.json` (8 files)
- Create: `miniprogram/subpackages/science-*/pages/article/article.wxml` (8 files)
- Create: `miniprogram/subpackages/science-*/pages/article/article.wxss` (8 files)
- Create: `tests/pages/science-subpackage-pages.test.js`

**Interfaces:**
- Consumes: article ID query, fixed stage ID per wrapper, shared article-view component.
- Produces: each wrapper exports `resolvePackArticle(options)` and renders `loading`, `ready`, or `not-found` without a blank state.

- [ ] **Step 1: Add failing wrapper tests for all eight stages**

```js
const STAGE_IDS = [
  'check-waiting', 'diagnosis-understanding', 'treatment-planning', 'preoperative-treatment',
  'surgery-recovery', 'radio-chemo-adjuvant', 'long-term-recovery', 'follow-up-life'
]
const wrapperPath = (stageId) => `../../miniprogram/subpackages/science-${stageId}/pages/article/article`

for (const stageId of STAGE_IDS) {
  const wrapper = require(wrapperPath(stageId))
  const first = getStageScienceCards(stageId)[0]
  assert.equal(wrapper.resolvePackArticle({ articleId: first.articleId }).viewState, 'ready')
  assert.equal(wrapper.resolvePackArticle({ articleId: 'article-from-another-stage' }).viewState, 'not-found')
}
```

- [ ] **Step 2: Run wrapper tests and verify RED**

Run: `node --test tests/pages/science-subpackage-pages.test.js`

Expected: FAIL because wrapper files do not exist.

- [ ] **Step 3: Implement wrappers with exact stage guards**

Each page resolves the article only when `article.stageId === PACK_STAGE_ID` and uses its matching illustration. JSON registers `/components/science-article-view/science-article-view`. WXML must include a loading skeleton, the shared component, and a not-found card with a back button.

- [ ] **Step 4: Run wrapper tests and verify GREEN**

Run: `node --test tests/pages/science-subpackage-pages.test.js`

Expected: PASS.

- [ ] **Step 5: Commit wrapper pages**

```bash
git add miniprogram/subpackages tests/pages/science-subpackage-pages.test.js
git commit -m "feat: add science stage package pages"
```

### Task 4: Generate and review B-style assets for all 61 articles

**Files:**
- Create: `miniprogram/subpackages/science-<stage-id>/assets/<article-id>.png` (61 files)
- Create: `docs/content-review/science-illustrations-2026-08-02.md`

**Interfaces:**
- Consumes: article title, description, summary, sections, sources, manifest caption, and the approved B-style preview.
- Produces: one reviewed compressed PNG per manifest entry and a review ledger with article ID, visual concept, source check, prohibited-content check, reviewer status, and asset size.

- [ ] **Step 1: Generate each stage batch using the fixed mother prompt**

Use the approved B preview as style reference and this exact invariant prompt for every call:

```text
Professional contemporary 2D animated editorial infographic for an adult breast-health education article. Warm ivory background, sage green, lavender purple and coral orange; calm, respectful, scientifically grounded; clean rounded shapes, gentle depth, generous negative space, mobile-friendly 4:3 composition, one clear focal relationship. No embedded text, letters, numbers, logo or watermark. No realistic lesion, blood, wound, fear, diagnosis certainty, treatment promise or dosage. The existing seed-like virtual companion may appear only as a small supportive guide, never as medical authority.
```

Append one article-specific focal concept from its title/summary and an explicit list of medically important objects. Generate stage batches in this order and verify the exact counts: check-waiting 8, diagnosis-understanding 7, treatment-planning 9, preoperative-treatment 5, surgery-recovery 9, radio-chemo-adjuvant 9, long-term-recovery 7, follow-up-life 7.

- [ ] **Step 2: Perform visual and scientific review before copying an asset into the package**

For each candidate, compare with the article's source snapshots and record PASS/FAIL for: correct relationship direction, recognizable but non-diagnostic equipment, no unsupported claim, no generated text, no logo/watermark, adult respectful depiction, no frightening anatomy. Regenerate any failed candidate; do not mark it approved by explanation alone. Only after both review columns pass, use `apply_patch` to change that manifest entry from `planned` to `approved`.

- [ ] **Step 3: Compress reviewed assets and record sizes**

Preserve the reviewed source outside the application package; export the app copy without metadata at a quality that keeps lines and skin tones clean. Run:

```bash
find miniprogram/subpackages -path '*/assets/*.png' -type f -print0 | xargs -0 du -k
```

Record each final size in the ledger and ensure every file named in the manifest exists.

- [ ] **Step 4: Run asset coverage tests**

Run: `node --test tests/content/science-illustrations.test.js tests/pages/science-subpackage-pages.test.js`

Expected: PASS with exactly 61 existing assets and 61 `approved` manifest entries.

- [ ] **Step 5: Commit reviewed stage assets in bounded commits**

Commit one stage at a time, for example:

```bash
git add miniprogram/subpackages/science-check-waiting/assets docs/content-review/science-illustrations-2026-08-02.md
git commit -m "assets: add reviewed check waiting illustrations"
```

Repeat with the exact stage name until all eight batches are committed.

### Task 5: Package-size, fallback, and full verification

**Files:**
- Create: `scripts/verify-science-packages.js`
- Modify: `scripts/verify-miniprogram.js`
- Create: `tests/static/science-package-assets.test.js`

**Interfaces:**
- Consumes: `app.json`, manifest, and files under eight stage roots.
- Produces: deterministic verification of manifest coverage, package membership, and configured byte budgets.

- [ ] **Step 1: Add failing static verification tests**

Test that every manifest asset is inside its declared stage root, no science article PNG is in the main package, all eight roots are registered exactly once, and no unreferenced image remains.

- [ ] **Step 2: Run static tests and verify RED**

Run: `node --test tests/static/science-package-assets.test.js`

Expected: FAIL until the verifier is implemented.

- [ ] **Step 3: Implement the package verifier**

`verify-science-packages.js` returns nonzero when coverage/count/path/budget checks fail and prints stage byte totals. Set a conservative per-stage warning budget from the measured development build while keeping every package below the official hard limit; hard-limit breaches must fail.

- [ ] **Step 4: Run complete verification**

Run: `npm test && npm run verify`

Expected: all tests pass; output lists 61 assets and eight passing stage package totals.

- [ ] **Step 5: Inspect and commit verification tooling**

```bash
git diff --check
git add scripts/verify-science-packages.js scripts/verify-miniprogram.js tests/static/science-package-assets.test.js
git commit -m "test: verify science illustration packages"
```
