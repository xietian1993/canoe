# Universal WeChat Timeline Sharing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enable privacy-safe WeChat timeline sharing on all 27 registered Mini Program pages while preserving article-aware sharing on the nine public science article routes.

**Architecture:** Keep `sources/miniprogram/services/page-sharing.js` as the readable authority and `miniprogram/services/page-sharing.js` as its deterministic minified runtime. The universal page shell already reaches every registered page, so the sharing wrapper will always add a generic timeline handler and will use `sharePublicScience` only to select the validated article-aware payload.

**Tech Stack:** WeChat Mini Program page lifecycle APIs, CommonJS, Node.js built-in test runner, Terser deterministic build, OpenSpec, WeChat Developer Tools CLI.

## Global Constraints

- Every page registered in `miniprogram/app.json` must expose `onShareAppMessage` and `onShareTimeline`.
- Generic timeline payloads contain only the fixed public title, an empty query, and `/assets/companion/companion-neutral.png`.
- Public science articles may additionally use only validated packaged `articleId`, `stageId`, and title fields.
- No payload may contain observations, family history, notes, health event or plan identifiers, nickname, treatment details, form values, or arbitrary current-route query data.
- Timeline shares open the current WeChat route; the implementation must not claim to redirect them to onboarding.
- Add no backend, cloud function, URL Link service, network request, external dependency, or local-storage schema.
- Preserve existing page lifecycle return values, arguments, and `this` binding.
- Keep `project.config.json` out of every commit.

---

### Task 1: Universal Generic Timeline Handler

**Files:**
- Modify: `tests/services/page-sharing.test.js:16-34`
- Modify: `sources/miniprogram/services/page-sharing.js:5-55`
- Generate: `miniprogram/services/page-sharing.js`
- Modify: `openspec/changes/enable-safe-page-sharing/tasks.md`

**Interfaces:**
- Consumes: `withSafePageSharing(definition = {}, dependencies = {})`
- Produces: every wrapped definition has `onShareTimeline(): { title: string, query: string, imageUrl: string }`
- Preserves: article definitions marked `sharePublicScience: true` use `shareArticle(this, true)`

- [ ] **Step 1: Replace the generic-wrapper expectation with a failing universal timeline test**

```js
test('wrapper requests both share menus and gives generic pages a private-data-free timeline payload', () => {
  const calls = []
  const context = { marker: 'page', data: { note: 'private', eventId: 'evt_1', nickname: 'secret' } }
  const definition = withSafePageSharing({
    onShow(value) {
      calls.push(['original', this.marker, value])
      return 'shown'
    }
  }, {
    getWxApi: () => ({ showShareMenu: (options) => calls.push(['menu', options]) })
  })

  assert.equal(definition.onShow.call(context, 'argument'), 'shown')
  assert.deepEqual(calls, [
    ['menu', { menus: ['shareAppMessage', 'shareTimeline'] }],
    ['original', 'page', 'argument']
  ])
  assert.deepEqual(definition.onShareTimeline.call(context), {
    title: '轻舟陪伴｜乳腺健康记录与温和科普',
    query: '',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
  assert.doesNotMatch(JSON.stringify(definition.onShareTimeline.call(context)), /private|evt_1|secret/)
})
```

- [ ] **Step 2: Run the focused test and verify the expected red failure**

Run: `node --test tests/services/page-sharing.test.js`

Expected: FAIL because the menu currently contains only `shareAppMessage` and a generic definition has no `onShareTimeline`.

- [ ] **Step 3: Add the smallest generic timeline payload and universal handler**

```js
function genericTimelineShare() {
  return {
    title: '轻舟陪伴｜乳腺健康记录与温和科普',
    query: '',
    imageUrl: SHARE_IMAGE
  }
}

function withSafePageSharing(definition = {}, dependencies = {}) {
  const getWxApi = dependencies.getWxApi || (() => wx)
  const originalOnShow = definition.onShow
  const publicScience = definition.sharePublicScience === true
  return {
    ...definition,
    onShow(...args) {
      try {
        getWxApi().showShareMenu({ menus: ['shareAppMessage', 'shareTimeline'] })
      } catch (error) {}
      return originalOnShow && originalOnShow.apply(this, args)
    },
    onShareAppMessage: publicScience
      ? function onShareAppMessage() { return shareArticle(this, false) }
      : genericShare,
    onShareTimeline: publicScience
      ? function onShareTimeline() { return shareArticle(this, true) }
      : genericTimelineShare
  }
}
```

- [ ] **Step 4: Generate the packaged runtime and run focused tests**

Run:

```bash
npm run build:sharing
node --test tests/services/page-sharing.test.js tests/services/with-font-size-preference.test.js tests/pages/science-article-page.test.js tests/pages/science-pack-sharing.test.js
```

Expected: all focused tests PASS, including the unchanged article-aware friend and timeline payloads.

- [ ] **Step 5: Mark OpenSpec tasks 4.1 and 4.2 complete and commit**

```bash
git add tests/services/page-sharing.test.js sources/miniprogram/services/page-sharing.js miniprogram/services/page-sharing.js openspec/changes/enable-safe-page-sharing/tasks.md
git diff --cached --check
git commit -m "fix: enable timeline sharing on all pages"
```

### Task 2: Universal Coverage, Release Verification, and Development Upload

**Files:**
- Modify: `tests/static/page-sharing-coverage.test.js:24-63`
- Modify: `openspec/changes/enable-safe-page-sharing/tasks.md`
- Verify only: `miniprogram/app.json`
- Verify only: `miniprogram/services/with-font-size-preference.js`

**Interfaces:**
- Consumes: universal `withSafePageSharing` composition and the nine existing `sharePublicScience: true` registrations
- Produces: static proof that all 27 routes receive both handlers and only public article definitions opt into article-aware payloads

- [ ] **Step 1: Strengthen the static test to require universal timeline sharing**

```js
test('all registered pages receive universal friend and timeline sharing', () => {
  const pages = registeredPages()
  assert.equal(pages.length, 27)
  for (const page of pages) {
    assert.equal(fs.existsSync(page.filename), true, page.route)
    assert.match(fs.readFileSync(page.filename, 'utf8'), /withFontSizePreference\(/, page.route)
  }
  const wrapperSource = fs.readFileSync(path.join(miniprogramRoot, 'services/with-font-size-preference.js'), 'utf8')
  const sharingSource = fs.readFileSync(path.join(miniprogramRoot, 'services/page-sharing.js'), 'utf8')
  assert.match(wrapperSource, /withSafePageSharing\(/)
  assert.match(sharingSource, /onShareAppMessage/)
  assert.match(sharingSource, /onShareTimeline/)
  assert.match(sharingSource, /shareAppMessage.{0,80}shareTimeline/)
})
```

Rename the second test to `article-aware timeline payloads remain limited to exactly nine public science registrations` and retain its exact route list plus the assertion that breast-awareness home is generic.

- [ ] **Step 2: Run static and deterministic-build checks**

Run:

```bash
node --test tests/static/page-sharing-coverage.test.js tests/static/page-sharing-build.test.js
npm run build:sharing
git diff --exit-code -- miniprogram/services/page-sharing.js
```

Expected: both tests PASS and the generated runtime has no diff.

- [ ] **Step 3: Run complete automated verification**

Run:

```bash
npm test
npm run verify
openspec validate enable-safe-page-sharing --strict
git diff --check
```

Expected: zero test failures, `RESULT=PASS`, valid OpenSpec, and no whitespace errors. The main package must remain within the repository budget.

- [ ] **Step 4: Compile with WeChat Developer Tools and inspect the generic page menu**

Run:

```bash
'/Applications/wechatwebdevtools.app/Contents/MacOS/cli' open --project '/Users/xietian/Documents/protection/canoe/.worktrees/main-preview' --disable-gpu --lang zh
```

Open `subpackages/breast-awareness/pages/home/home` in the current iOS simulator or real-device preview and verify “转发给朋友”“分享到朋友圈”“复制链接” are available. Do not mark this step complete if only compilation, rather than the menu, was observed.

- [ ] **Step 5: Mark OpenSpec verification tasks complete and commit**

Mark 3.3, 4.3, and 4.4 only when their stated evidence exists. If real-device evidence is unavailable, leave 3.3/4.4 unchecked and state the remaining manual check.

```bash
git add tests/static/page-sharing-coverage.test.js openspec/changes/enable-safe-page-sharing/tasks.md
git diff --cached --check
git commit -m "test: enforce universal timeline sharing"
```

- [ ] **Step 6: Upload development version 1.3.2**

Run:

```bash
upload_dir=$(mktemp -d /tmp/canoe-upload-1.3.2.XXXXXX)
upload_commit=$(git rev-parse --short HEAD)
'/Applications/wechatwebdevtools.app/Contents/MacOS/cli' upload \
  --project '/Users/xietian/Documents/protection/canoe/.worktrees/main-preview' \
  --version '1.3.2' \
  --desc "全页面朋友圈安全分享（${upload_commit}）" \
  --info-output "$upload_dir/upload-info.json" \
  --lang zh
```

Expected: CLI prints `✔ upload`. Upload only to the development-version slot; do not submit for review or publish.
