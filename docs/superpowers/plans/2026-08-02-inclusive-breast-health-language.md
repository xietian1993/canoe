# Inclusive Breast Health Language Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace diagnosis-assuming and romanticized “journey” language with an inclusive “breast health record + stage” vocabulary that works for screening, result-waiting, treatment, recovery, and follow-up users.

**Architecture:** Change user-visible strings only. Keep `journey` route IDs, JavaScript module names, storage keys, event fields, and existing records unchanged, so the copy update requires no data migration.

**Tech Stack:** Native WeChat Mini Program WXML/JavaScript/JSON, Node.js `node:test`, existing project verifier, WeChat DevTools CLI.

## Global Constraints

- Use “乳腺健康记录” for the welcome-page title and “阶段” for the first bottom-navigation item.
- The welcome copy must explicitly include screening, waiting for results, treatment, and follow-up.
- Do not use “旅程” in reachable page copy, shared navigation, recoverable error text, or current release documentation.
- Do not assign the user a “患者”, “病友”, or “治疗中” identity before they select a stage.
- Do not rename routes, module exports, storage keys, event fields, CSS classes, or icon types.
- Preserve the six existing deleted preview-image changes and the untracked `package-lock.json`; do not stage them.

---

### Task 1: Inclusive Runtime Copy

**Files:**
- Modify: `tests/static/onboarding-copy.test.js`
- Modify: `tests/static/components.test.js`
- Modify: `tests/pages/profile-page.test.js`
- Modify: `tests/pages/privacy-page.test.js`
- Modify: `tests/static/journey-pages.test.js`
- Modify: `miniprogram/pages/onboarding/onboarding.wxml`
- Modify: `miniprogram/pages/onboarding/onboarding.json`
- Modify: `miniprogram/pages/onboarding/onboarding.js`
- Modify: `miniprogram/pages/journey/journey.wxml`
- Modify: `miniprogram/pages/journey/journey.js`
- Modify: `miniprogram/pages/stage-detail/stage-detail.wxml`
- Modify: `miniprogram/pages/profile/profile.wxml`
- Modify: `miniprogram/pages/profile/profile.js`
- Modify: `miniprogram/pages/privacy/privacy.wxml`
- Modify: `miniprogram/pages/treatment-record/treatment-record.js`
- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.js`
- Modify: `miniprogram/pages/progress/progress.js`
- Modify: `miniprogram/components/bottom-nav/bottom-nav.js`
- Modify: `miniprogram/components/privacy-card/privacy-card.wxml`
- Modify: `miniprogram/content/stage-detail-content.js`
- Modify: `miniprogram/services/network-status.js`

**Interfaces:**
- Consumes: existing route ID `journey`, `NAV_ITEMS`, current stage taxonomy, local repositories.
- Produces: unchanged runtime behavior with inclusive visible strings.

- [ ] **Step 1: Write failing copy-contract tests**

Update assertions to require:

```js
assert.match(onboardingSource, /无论你正在筛查、等待结果、接受治疗或进入随访/)
assert.match(onboardingSource, />开始使用<\/button>/)
assert.doesNotMatch(onboardingSource, /旅程/)
assert.deepEqual(NAV_ITEMS, [
  { id: 'journey', label: '阶段', iconType: 'journey' },
  { id: 'record', label: '记录', iconType: 'calendar' },
  { id: 'profile', label: '我的', iconType: 'profile' }
])
```

Add assertions that the reachable onboarding, journey, profile, privacy, stage-detail, privacy-card, and bottom-nav sources do not contain `旅程`.

- [ ] **Step 2: Run tests to verify red**

Run:

```bash
node --test tests/static/onboarding-copy.test.js tests/static/components.test.js tests/pages/profile-page.test.js tests/pages/privacy-page.test.js tests/static/journey-pages.test.js
```

Expected: FAIL on old `旅程` strings and the old navigation label.

- [ ] **Step 3: Replace runtime copy without renaming internals**

Use these exact primary strings:

```text
导航标题：乳腺健康记录
欢迎页主按钮：开始使用
底部导航：阶段 / 记录 / 我的
阶段图 aria-label：乳腺健康阶段导览
我的页 eyebrow：我的阶段与数据
```

Use this welcome body exactly:

```text
无论你正在筛查、等待结果、接受治疗或进入随访，这里都可以帮助你记录当下的信息和感受。不需要留下电话、位置、头像或病历。
```

Replace all other reachable `旅程` strings with concrete terms such as `阶段页`, `当前阶段`, `本机记录`, or `乳腺健康记录` according to context. Leave identifiers like `JOURNEY_ROUTE`, `journey__map`, and `{ id: 'journey' }` unchanged.

- [ ] **Step 4: Run targeted tests to verify green**

Run the Step 2 command.

Expected: PASS.

- [ ] **Step 5: Commit runtime copy**

```bash
git add miniprogram tests/static/onboarding-copy.test.js tests/static/components.test.js tests/pages/profile-page.test.js tests/pages/privacy-page.test.js tests/static/journey-pages.test.js
git commit -m "fix: use inclusive breast health language"
```

---

### Task 2: Current Documentation and Release Verification

**Files:**
- Modify: `README.md`
- Modify: `docs/testing/quick-release-checklist.md`
- Modify: `docs/testing/treatment-record-calendar-checklist.md`
- Modify: `scripts/verify-miniprogram.js`
- Modify: `tests/static/safety-boundaries.test.js`

**Interfaces:**
- Consumes: runtime copy contract from Task 1.
- Produces: release documentation and verifier that enforce the inclusive vocabulary.

- [ ] **Step 1: Add a failing verifier assertion**

Require the scanner to report reachable visible `旅程` copy and require the new boundary strings:

```js
for (const copy of ['乳腺健康记录', '无论你正在筛查', '阶段']) {
  assert.ok(result.requiredBoundaryCopy.includes(copy))
}
assert.equal(result.errors.some((error) => error.includes('旅程')), false)
```

Add a fixture mutation that inserts `返回旅程` into a registered WXML page and assert the scanner rejects it.

- [ ] **Step 2: Run the scanner test to verify red**

Run:

```bash
node --test tests/static/safety-boundaries.test.js
```

Expected: FAIL because the verifier does not yet enforce the inclusive vocabulary.

- [ ] **Step 3: Update current docs and verifier**

Change current README/checklist descriptions to `乳腺健康记录`, `阶段导览`, and `阶段 / 记录 / 我的`. Do not rewrite historical test reports or archived design documents.

In `scripts/verify-miniprogram.js`, require the new welcome/navigation copy and reject `旅程` only in registered runtime WXML/component WXML and inspected user-facing JavaScript string literals. Do not reject route paths, variable names, CSS classes, or the `journey` icon type.

- [ ] **Step 4: Run full verification**

Run:

```bash
npm test
npm run verify
find miniprogram cloudfunctions scripts tests -name '*.js' -type f -print0 | xargs -0 -n1 node --check
git diff --check
```

Expected: all tests PASS and verifier prints `RESULT=PASS`.

- [ ] **Step 5: Compile through WeChat DevTools CLI**

Run:

```bash
task_tmp=$(mktemp -d /tmp/canoe-inclusive-copy.XXXXXX)
/Applications/wechatwebdevtools.app/Contents/MacOS/cli preview \
  --project "/Users/xietian/Documents/个人/canoe/.worktrees/mvp-prototypes" \
  --qr-format image --qr-output "$task_tmp/preview.png" \
  --info-output "$task_tmp/info.json" --disable-gpu
```

Expected: `✔ preview` with AppID `wxb5e471c1eba2d869` and no WXML compiler errors.

- [ ] **Step 6: Commit documentation and verification**

```bash
git add README.md docs/testing/quick-release-checklist.md docs/testing/treatment-record-calendar-checklist.md scripts/verify-miniprogram.js tests/static/safety-boundaries.test.js
git commit -m "test: enforce inclusive breast health copy"
```
