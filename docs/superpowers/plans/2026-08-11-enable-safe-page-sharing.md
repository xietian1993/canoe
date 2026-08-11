# Safe Mini Program Page Sharing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (\`- [ ]\`) syntax for tracking.

**Goal:** Enable privacy-safe friend forwarding and built-in copy-link support on every registered Mini Program page while limiting timeline sharing to packaged public science articles.

**Architecture:** A focused \`page-sharing\` service builds closed, allowlisted payloads and wraps page definitions without reading repositories or arbitrary local data. The existing universal font-size page shell gives every registered page a safe generic policy; public science definitions declare \`sharePublicScience: true\`. A readable authority deterministically generates the compact runtime required by the main-package budget.

**Tech Stack:** WeChat Mini Program JavaScript lifecycle APIs, CommonJS modules, Node.js \`node:test\`, OpenSpec, existing release verifier.

## Global Constraints

- Every page in \`miniprogram/app.json\` must expose friend sharing.
- Only the main science article page and eight stage science subpackage article pages may expose timeline sharing.
- Generic shares use \`/pages/onboarding/onboarding\`, \`轻舟陪伴｜乳腺健康记录与温和科普\`, and \`/assets/companion/companion-neutral.png\`.
- No local health, treatment, awareness, profile, pet, note, identifier, or form data may enter a generic share payload.
- Article identifiers must resolve to packaged published content before entering a path or query.
- \`wx.showShareMenu\` failure must never block page lifecycle behavior.
- No cloud function, backend URL Link generation, external dependency, or network request may be added.
- Preserve \`project.config.json\` as an unrelated user/Developer Tools change and do not stage it.
- Keep the main package within the repository's existing 1.8 MiB release budget.

**Package-budget adaptation:** The first readable runtime exceeded the release gate. The final implementation therefore keeps readable policy code under \`sources/\`, generates \`miniprogram/services/page-sharing.js\` with the locked Terser version, and uses \`sharePublicScience: true\` instead of duplicating article handlers. The behavior and privacy contract are unchanged.

---

### Task 1: Safe sharing policy and universal composition

**Files:**
- Create: \`sources/miniprogram/services/page-sharing.js\`
- Generate: \`miniprogram/services/page-sharing.js\`
- Create: \`scripts/build-page-sharing.js\`
- Modify: \`package.json\`
- Modify: \`miniprogram/services/with-font-size-preference.js\`
- Create: \`tests/services/page-sharing.test.js\`
- Create: \`tests/static/page-sharing-build.test.js\`
- Modify: \`tests/services/with-font-size-preference.test.js\`

**Interfaces:**
- Produces: \`withSafePageSharing(definition, dependencies)\` and the \`sharePublicScience: true\` classification contract.
- \`withSafePageSharing\` consumes only an existing page definition and optional \`getWxApi\`; it never consumes repositories or page data.

- [ ] **Step 1: Write the failing generic payload and validation tests**

\`\`\`js
test('generic shares use a fixed public payload and ignore private input', () => {
  const payload = buildGenericFriendShare({ note: 'private', eventId: 'evt_1' })
  assert.deepEqual(payload, {
    title: '轻舟陪伴｜乳腺健康记录与温和科普',
    path: '/pages/onboarding/onboarding',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
  assert.doesNotMatch(JSON.stringify(payload), /private|evt_1/)
})

test('invalid article shares fall back without echoing input', () => {
  assert.deepEqual(
    buildArticleFriendShare(null, '/pages/private?note=x'),
    buildGenericFriendShare()
  )
  assert.deepEqual(buildArticleTimelineShare(null), {
    title: '轻舟陪伴｜乳腺健康科普',
    query: '',
    imageUrl: SAFE_SHARE_IMAGE
  })
})
\`\`\`

- [ ] **Step 2: Run the focused test and confirm RED**

Run: \`node --test tests/services/page-sharing.test.js\`

Expected: FAIL because \`miniprogram/services/page-sharing.js\` does not exist.

- [ ] **Step 3: Implement closed payload builders and lifecycle composition**

\`\`\`js
const GENERIC_SHARE_TITLE = '轻舟陪伴｜乳腺健康记录与温和科普'
const GENERIC_SHARE_PATH = '/pages/onboarding/onboarding'
const SAFE_SHARE_IMAGE = '/assets/companion/companion-neutral.png'

function buildGenericFriendShare() {
  return {
    title: GENERIC_SHARE_TITLE,
    path: GENERIC_SHARE_PATH,
    imageUrl: SAFE_SHARE_IMAGE
  }
}

function withSafePageSharing(definition = {}, dependencies = {}) {
  const getWxApi = dependencies.getWxApi ||
    (() => typeof wx === 'undefined' ? null : wx)
  const originalOnShow = definition.onShow
  const friendHandler = typeof definition.onShareAppMessage === 'function'
    ? definition.onShareAppMessage
    : buildGenericFriendShare
  const hasTimeline = typeof definition.onShareTimeline === 'function'
  return {
    ...definition,
    onShow(...args) {
      try {
        const api = getWxApi()
        if (api && typeof api.showShareMenu === 'function') {
          api.showShareMenu({
            menus: hasTimeline
              ? ['shareAppMessage', 'shareTimeline']
              : ['shareAppMessage']
          })
        }
      } catch (error) {}
      if (typeof originalOnShow === 'function') {
        return originalOnShow.apply(this, args)
      }
    },
    onShareAppMessage: friendHandler
  }
}
\`\`\`

Implement article builders with exact \`articleId\`/title checks and canonical science route validation. Return only \`title\`, \`path\` or \`query\`, and \`imageUrl\`.

- [ ] **Step 4: Run the service test and confirm GREEN**

Run: \`node --test tests/services/page-sharing.test.js\`

Expected: PASS for fixed payloads, hostile inputs, menu selection, missing/thrown API, custom handlers, and original \`onShow\` context and return preservation.

- [ ] **Step 5: Compose sharing through the universal page shell under test**

Extend \`with-font-size-preference.test.js\` to assert that the definition has \`onShareAppMessage\`, requests the friend menu once, and invokes the original \`onShow\` once. Then start \`withFontSizePreference\` with:

\`\`\`js
function withFontSizePreference(input = {}, dependencies = {}) {
  const definition = withSafePageSharing(input, {
    getWxApi: dependencies.getWxApi
  })
  // retain the existing font-size implementation below
}
\`\`\`

- [ ] **Step 6: Run both service suites**

Run: \`node --test tests/services/page-sharing.test.js tests/services/with-font-size-preference.test.js\`

Expected: PASS with unchanged font-size behavior.

- [ ] **Step 7: Commit Task 1**

\`\`\`bash
git add miniprogram/services/page-sharing.js \
  miniprogram/services/with-font-size-preference.js \
  tests/services/page-sharing.test.js \
  tests/services/with-font-size-preference.test.js \
  openspec/changes/enable-safe-page-sharing/tasks.md
git commit -m "feat: add safe page sharing policy"
\`\`\`

Do not add \`project.config.json\`.

### Task 2: Current-article friend and timeline sharing

**Files:**
- Modify: \`miniprogram/pages/science-article/science-article.js\`
- Modify: \`miniprogram/content/science/create-pack-page.js\`
- Modify: \`tests/pages/science-article-page.test.js\`
- Create: \`tests/pages/science-pack-sharing.test.js\`

**Interfaces:**
- Consumes the \`sharePublicScience: true\` contract from Task 1.
- Produces wrapper-derived \`onShareAppMessage\` and \`onShareTimeline\` handlers for all nine public article registrations.

- [ ] **Step 1: Write failing main-article handler tests**

\`\`\`js
test('shares the current published article to friends and timeline', () => {
  const definition = withFontSizePreference(createScienceArticlePageDefinition())
  const page = {
    data: resolveScienceArticle({ articleId: 'dense-breasts-imaging' })
  }
  assert.equal(
    definition.onShareAppMessage.call(page).path,
    '/subpackages/science-check-waiting/pages/article/article?articleId=dense-breasts-imaging'
  )
  assert.equal(
    definition.onShareTimeline.call(page).query,
    'articleId=dense-breasts-imaging'
  )
})

test('not-found articles never echo an untrusted identifier', () => {
  const definition = withFontSizePreference(createScienceArticlePageDefinition())
  const page = { data: resolveScienceArticle({ articleId: '../private' }) }
  assert.equal(
    definition.onShareAppMessage.call(page).path,
    '/pages/onboarding/onboarding'
  )
  assert.equal(definition.onShareTimeline.call(page).query, '')
})
\`\`\`

- [ ] **Step 2: Write failing stage-pack handler tests**

Create \`createPackPageDefinition('check-waiting')\`, load a valid check-waiting article, and assert friend/timeline payloads. Load an article from another stage and assert the generic fallback.

- [ ] **Step 3: Run page tests and confirm RED**

Run: \`node --test tests/pages/science-article-page.test.js tests/pages/science-pack-sharing.test.js\`

Expected: FAIL because article share handlers do not exist.

- [ ] **Step 4: Classify the packaged article definitions**

\`\`\`js
sharePublicScience: true
\`\`\`

The existing packaged article resolvers leave \`data.article\` null for malformed, unknown, or stage-mismatched identifiers before the wrapper builds a payload.

- [ ] **Step 5: Run page and service tests**

Run: \`node --test tests/pages/science-article-page.test.js tests/pages/science-pack-sharing.test.js tests/services/page-sharing.test.js\`

Expected: PASS for valid, malformed, unknown, and stage-mismatched articles.

- [ ] **Step 6: Commit Task 2**

\`\`\`bash
git add miniprogram/pages/science-article/science-article.js \
  miniprogram/content/science/create-pack-page.js \
  tests/pages/science-article-page.test.js \
  tests/pages/science-pack-sharing.test.js
git commit -m "feat: share current science articles"
\`\`\`

Do not add \`project.config.json\`.

### Task 3: Registered-page coverage and release verification

**Files:**
- Create: \`tests/static/page-sharing-coverage.test.js\`
- Modify: \`openspec/changes/enable-safe-page-sharing/tasks.md\`
- Modify: \`docs/superpowers/plans/2026-08-11-enable-safe-page-sharing.md\`

**Interfaces:**
- Consumes \`app.json\`, universal shell composition, and the explicit article handlers.
- Produces a static release gate for every registered route and an exact nine-route public timeline allowlist.

- [ ] **Step 1: Write the failing route-coverage test**

\`\`\`js
function registeredScripts(app) {
  const main = app.pages.map((route) => \`miniprogram/\${route}.js\`)
  const packs = app.subPackages.flatMap((pack) =>
    pack.pages.map((route) => \`miniprogram/\${pack.root}/\${route}.js\`))
  return main.concat(packs)
}

test('all registered pages receive the universal friend-share policy', () => {
  for (const filename of registeredScripts(app)) {
    const source = fs.readFileSync(path.join(root, filename), 'utf8')
    assert.match(source, /withFontSizePreference\\(/, filename)
  }
})
\`\`\`

Add an exact nine-route timeline allowlist: the main science article route plus the eight \`science-*\` subpackage article routes. Assert the awareness subpackage and all other routes are absent. Assert no \`generateUrlLink\`, \`wx.request\`, cloud initialization, or private payload fields occur in the sharing module.

- [ ] **Step 2: Run the static test and confirm RED**

Run: \`node --test tests/static/page-sharing-coverage.test.js\`

Expected: FAIL until complete page and timeline classification assertions are implemented.

- [ ] **Step 3: Complete the static gate and confirm GREEN**

Run: \`node --test tests/static/page-sharing-coverage.test.js tests/static/global-font-size-page-coverage.test.js\`

Expected: PASS with all 27 registered pages covered and exactly nine public timeline registrations.

- [ ] **Step 4: Run full automated verification**

\`\`\`bash
npm test
npm run verify
npm run build:sharing
git diff --exit-code -- miniprogram/services/page-sharing.js
npm run build:journey
git diff --exit-code -- miniprogram/pages/journey/journey.js
npm run build:companion
git diff --exit-code -- miniprogram/pages/companion/companion.js
openspec validate enable-safe-page-sharing --strict
git diff --check
\`\`\`

Expected: all tests pass; verifier reports \`RESULT=PASS\`; generated runtimes remain deterministic; strict OpenSpec validation passes; main package stays below 1.8 MiB; whitespace check is clean.

- [ ] **Step 5: Compile and inspect in WeChat Developer Tools**

Verify on a private/stateful page that friend sharing and the client copy-link entry are available and the card opens onboarding without local data. Verify on a science article that friend sharing preserves the article and timeline sharing is available. Verify timeline is unavailable on journey, calendar, companion, profile, and awareness observation pages.

- [ ] **Step 6: Complete OpenSpec tasks and commit**

\`\`\`bash
git add tests/static/page-sharing-coverage.test.js \
  openspec/changes/enable-safe-page-sharing \
  docs/superpowers/plans/2026-08-11-enable-safe-page-sharing.md
git commit -m "test: verify safe page sharing coverage"
\`\`\`

Do not add \`project.config.json\`.

## Self-Review

- Spec coverage: generic friend sharing, article friend sharing, timeline allowlist, lifecycle preservation, copy-link boundary, page coverage, privacy, and release verification map to Tasks 1–3.
- Placeholder scan: no deferred implementation or unspecified error-handling step remains.
- Interface consistency: all tasks use the same exported builder and wrapper names and the same generic title/path/image constants.
