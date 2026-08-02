# First-Use Onboarding Guidance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a one-time, two-step spotlight guide that helps first-time users select their current breast-health stage and then deliberately consent to local storage without assuming a cancer diagnosis or auto-accepting privacy terms.

**Architecture:** Store only a versioned device-local guidance status in the existing journey repository. Keep the guidance state separate from health data, drive the two visual steps from the onboarding page, and preserve the existing stage IDs, routes, consent record, and cloud-ready treatment records unchanged.

**Tech Stack:** Native WeChat Mini Program JavaScript/WXML/WXSS, synchronous `wx` storage behind the existing repository, Node.js 18+ built-in `node:test`, WeChat DevTools CLI preview compiler.

## Global Constraints

- User-facing language uses “乳腺健康记录＋阶段” and must include screening, waiting for results, treatment, recovery, and follow-up without assuming a diagnosis.
- The guide appears only during first-run onboarding step 2 and never in edit-stage mode.
- The guide never selects a stage, checks consent, or advances the onboarding step for the user.
- The step-2 Continue button requires both a canonical stage and explicit consent.
- The guide can be skipped, but skipping only hides teaching UI and does not bypass required input.
- Spotlight animation runs at most two iterations and then remains still.
- Guidance metadata is device-only, contains no health information, is never uploaded, and is removed by the complete local-data clear.
- Preserve existing routes, `journey` internal identifiers, v1/v2 health records, and the six pre-existing deleted release previews.

---

### Task 1: Persist Device-Only Guidance Status

**Files:**
- Modify: `miniprogram/repositories/local-journey-repository.js`
- Modify: `tests/repositories/local-journey-repository.test.js`
- Modify: `tests/services/local-data-clear.test.js`

**Interfaces:**
- Produces: `STORAGE_KEYS.onboardingGuidance = 'canoe:v2:onboarding-guidance'`.
- Produces: `repository.getOnboardingGuidance(): Promise<{ok: true, data: {schemaVersion: 1, status: 'pending'|'completed'|'skipped', updatedAt: number|null}} | {ok: false, error}>`.
- Produces: `repository.saveOnboardingGuidance(status: 'completed'|'skipped'): Promise<Result<GuidanceStatus>>`.
- Consumes: existing `read`, `write`, `currentTimestamp`, and `clearLocalDemoData` helpers.

- [ ] **Step 1: Write failing repository tests**

Add these cases to `tests/repositories/local-journey-repository.test.js`:

```js
test('onboarding guidance defaults to pending and persists only completed or skipped device state', async () => {
  const storage = createMemoryStorage()
  const repo = createLocalJourneyRepository({ storage, now: () => 1785657008000 })

  assert.deepEqual(await repo.getOnboardingGuidance(), {
    ok: true,
    data: { schemaVersion: 1, status: 'pending', updatedAt: null }
  })
  assert.equal((await repo.saveOnboardingGuidance('made-up')).error.code, 'INVALID_GUIDANCE_STATUS')
  assert.deepEqual((await repo.saveOnboardingGuidance('skipped')).data, {
    schemaVersion: 1,
    status: 'skipped',
    updatedAt: 1785657008000
  })
})

test('clear removes onboarding guidance metadata with every v1 and v2 key', async () => {
  const storage = createMemoryStorage({
    'canoe:v2:onboarding-guidance': { schemaVersion: 1, status: 'completed', updatedAt: 1785657008000 }
  })
  const repo = createLocalJourneyRepository({ storage })

  assert.equal((await repo.clearLocalDemoData()).ok, true)
  assert.equal(storage.get('canoe:v2:onboarding-guidance'), undefined)
})
```

Extend the shared clear-confirmation assertion with `/操作引导状态/`.

- [ ] **Step 2: Run tests to verify red**

Run: `node --test tests/repositories/local-journey-repository.test.js tests/services/local-data-clear.test.js`

Expected: FAIL because the key and repository methods do not exist.

- [ ] **Step 3: Implement strict storage validation**

Add this key and validator:

```js
onboardingGuidance: 'canoe:v2:onboarding-guidance'

function isValidOnboardingGuidance(value) {
  return isPlainObject(value)
    && value.schemaVersion === 1
    && (value.status === 'completed' || value.status === 'skipped')
    && Number.isSafeInteger(value.updatedAt)
    && value.updatedAt >= 0
}
```

An absent key returns `{schemaVersion: 1, status: 'pending', updatedAt: null}`. A malformed stored object fails closed with `STORAGE_READ_FAILED`. Saving any status other than `completed` or `skipped` returns `INVALID_GUIDANCE_STATUS` and performs no write. Update `CLEAR_CONFIRM_CONTENT` to explicitly include “操作引导状态”.

- [ ] **Step 4: Run repository and clear tests to verify green**

Run: `node --test tests/repositories/local-journey-repository.test.js tests/services/local-data-clear.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/repositories/local-journey-repository.js miniprogram/services/local-data-clear.js tests/repositories/local-journey-repository.test.js tests/services/local-data-clear.test.js
git commit -m "feat: persist first-use guidance status"
```

---

### Task 2: Drive the Two-Step Guidance State

**Files:**
- Modify: `miniprogram/pages/onboarding/onboarding.js`
- Modify: `tests/static/onboarding-copy.test.js`

**Interfaces:**
- Consumes: `repository.getOnboardingGuidance()` and `repository.saveOnboardingGuidance(status)` from Task 1.
- Produces page data: `guideStep: ''|'stage'|'privacy'`, `isGuideVisible: boolean`.
- Produces handlers: `onSkipGuide()`, extended `onStageSelect(event)`, extended `onConsentChange(event)`.
- Consumes injected `scrollToPrivacy(options?: {selector: string, duration: number}): boolean` for deterministic tests; runtime uses `wx.pageScrollTo` with `#onboarding-privacy-target` and `350` ms.

- [ ] **Step 1: Write failing page-state tests**

Add focused cases to `tests/static/onboarding-copy.test.js`:

```js
function pageFor(definition) {
  return {
    data: JSON.parse(JSON.stringify(definition.data)),
    setData(patch) { Object.assign(this.data, patch) }
  }
}

test('first-run guidance moves from stage to privacy without choosing or consenting for the user', async () => {
  const saved = []
  const scrolls = []
  const definition = createOnboardingPageDefinition({
    getRepository: () => ({
      getProfile: async () => ({ ok: true, data: { stageId: null, consent: null } }),
      getOnboardingGuidance: async () => ({
        ok: true,
        data: { schemaVersion: 1, status: 'pending', updatedAt: null }
      }),
      saveOnboardingGuidance: async (status) => { saved.push(status); return { ok: true, data: { status } } }
    }),
    scrollToPrivacy: (options) => { scrolls.push(options); return true }
  })
  const page = pageFor(definition)

  await definition.onLoad.call(page, {})
  await definition.onContinue.call(page)
  assert.equal(page.data.guideStep, 'stage')
  assert.equal(page.data.onboarding.stageId, null)
  assert.equal(page.data.onboarding.consentAccepted, false)

  definition.onStageSelect.call(page, { detail: { stageId: 'check-waiting' } })
  assert.equal(page.data.guideStep, 'privacy')
  assert.deepEqual(scrolls, [{ selector: '#onboarding-privacy-target', duration: 350 }])
  assert.equal(page.data.onboarding.consentAccepted, false)

  await definition.onConsentChange.call(page, { detail: { checked: true } })
  assert.equal(page.data.guideStep, '')
  assert.deepEqual(saved, ['completed'])
})

test('skipping guidance never changes stage or consent and edit mode never opens guidance', async () => {
  const saved = []
  const pendingGuidance = async () => ({
    ok: true,
    data: { schemaVersion: 1, status: 'pending', updatedAt: null }
  })
  const firstRun = createOnboardingPageDefinition({
    getRepository: () => ({
      getProfile: async () => ({ ok: true, data: { stageId: null, consent: null } }),
      getOnboardingGuidance: pendingGuidance,
      saveOnboardingGuidance: async (status) => { saved.push(status); return { ok: true, data: { status } } }
    })
  })
  const firstRunPage = pageFor(firstRun)
  await firstRun.onLoad.call(firstRunPage, {})
  await firstRun.onContinue.call(firstRunPage)
  await firstRun.onSkipGuide.call(firstRunPage)

  assert.equal(firstRunPage.data.isGuideVisible, false)
  assert.equal(firstRunPage.data.onboarding.stageId, null)
  assert.equal(firstRunPage.data.onboarding.consentAccepted, false)
  assert.deepEqual(saved, ['skipped'])

  const edit = createOnboardingPageDefinition({
    getRepository: () => ({
      getProfile: async () => successfulProfile('check-waiting', true),
      getOnboardingGuidance: pendingGuidance
    })
  })
  const editPage = pageFor(edit)
  await edit.onLoad.call(editPage, { mode: 'edit-stage' })
  assert.equal(editPage.data.guideStep, '')
  assert.equal(editPage.data.isGuideVisible, false)
})

test('step two cannot advance until stage and consent are both explicit', async () => {
  const definition = createOnboardingPageDefinition({ getRepository: () => ({}) })
  const page = pageFor(definition)
  page.data.onboarding = { step: 2, stageId: null, consentAccepted: false }

  await definition.onContinue.call(page)
  assert.equal(page.data.onboarding.step, 2)
  assert.match(page.data.inlineError, /先选择当前阶段/)

  page.data.onboarding = { step: 2, stageId: 'check-waiting', consentAccepted: false }
  await definition.onContinue.call(page)
  assert.equal(page.data.onboarding.step, 2)

  page.data.onboarding = { step: 2, stageId: 'check-waiting', consentAccepted: true }
  await definition.onContinue.call(page)
  assert.equal(page.data.onboarding.step, 3)
})
```

- [ ] **Step 2: Run the onboarding test to verify red**

Run: `node --test tests/static/onboarding-copy.test.js`

Expected: FAIL because guide state, persistence, scrolling, and the stricter step-2 gate do not exist.

- [ ] **Step 3: Implement the smallest state machine in the page definition**

Load the device-only guidance record after the existing profile gate. When first-run step 1 advances to step 2 and stored status is `pending`, set `{isGuideVisible: true, guideStep: 'stage'}`. On a valid stage selection, preserve the selected stage, move to `privacy`, and invoke the injected/runtime scroll exactly once. On checked consent, preserve explicit consent and persist `completed`; on skip, preserve all onboarding values and persist `skipped`.

Before advancing from step 2, require both `onboarding.stageId` and `onboarding.consentAccepted`. On failure, keep step 2 and set `inlineError` to `请先选择当前阶段，并阅读后自主勾选本机保存说明。`.

- [ ] **Step 4: Run page tests to verify green**

Run: `node --test tests/static/onboarding-copy.test.js tests/domain/onboarding-state.test.js`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/pages/onboarding/onboarding.js tests/static/onboarding-copy.test.js
git commit -m "feat: guide first-time stage and privacy setup"
```

---

### Task 3: Render the Accessible Spotlight Layers

**Files:**
- Modify: `miniprogram/pages/onboarding/onboarding.wxml`
- Modify: `miniprogram/pages/onboarding/onboarding.wxss`
- Modify: `miniprogram/components/privacy-card/privacy-card.wxml`
- Modify: `tests/static/onboarding-copy.test.js`

**Interfaces:**
- Consumes page data and handlers from Task 2.
- Produces target IDs `onboarding-stage-target` and `onboarding-privacy-target`.
- Produces exact copy: “先选择你现在所处的阶段”, “再阅读并自主勾选”, “跳过引导”, and “我们不会自动替你同意”.

- [ ] **Step 1: Write failing markup and motion-boundary assertions**

Add assertions that the onboarding source contains both target IDs, both guide steps, a real `bindtap="onSkipGuide"` button, and that the step-2 Continue button has:

```wxml
disabled="{{!onboarding.stageId || !onboarding.consentAccepted}}"
```

Read `onboarding.wxss` and assert the spotlight pulse rule uses exactly `animation-iteration-count: 2`, target layers are above the noninteractive backdrop, and the guide card remains interactive. Assert the privacy-card description contains “用于恢复你的乳腺健康记录” and its aria label does not contain “旅程”.

- [ ] **Step 2: Run the onboarding test to verify red**

Run: `node --test tests/static/onboarding-copy.test.js`

Expected: FAIL on missing guidance markup and styles.

- [ ] **Step 3: Add semantic guidance markup**

Wrap the stage card and privacy card in target views with stable IDs. Render one noninteractive backdrop and one coach card only while `isGuideVisible` is true. Use `role="status"` and `aria-live="polite"` for changing instructional copy. Keep the skip action a native button with a 44px-equivalent touch target. Do not bind either overlay to `onStageSelect` or `onConsentChange`.

- [ ] **Step 4: Add bounded animation and safe stacking**

Use a relative target layer above a fixed, `pointer-events: none` backdrop. The guide card remains fixed and interactive; the spotlight uses two iterations and a static outline afterward. Keep stage buttons scrollable and tappable. Do not add image assets or font icons.

- [ ] **Step 5: Verify markup, component, and safe-area tests**

Run: `node --test tests/static/onboarding-copy.test.js tests/static/components.test.js tests/pages/journey-header.test.js`

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/pages/onboarding/onboarding.wxml miniprogram/pages/onboarding/onboarding.wxss miniprogram/components/privacy-card/privacy-card.wxml tests/static/onboarding-copy.test.js
git commit -m "feat: render two-step onboarding spotlight"
```

---

### Task 4: Update Boundaries, Documentation, and Release Verification

**Files:**
- Modify: `README.md`
- Modify: `docs/testing/quick-release-checklist.md`
- Modify: `docs/testing/treatment-record-calendar-checklist.md`
- Modify: `scripts/verify-miniprogram.js`
- Modify: `tests/static/safety-boundaries.test.js`

**Interfaces:**
- Consumes all runtime behavior from Tasks 1–3.
- Produces verifier requirements for inclusive copy, three navigation labels, two guide steps, and no automatic-consent control.

- [ ] **Step 1: Write failing verifier coverage**

Extend static verifier tests to require `乳腺健康记录`, `无论你正在筛查、等待结果、接受治疗或进入随访`, `先选择你现在所处的阶段`, and `我们不会自动替你同意`. Add a fixture mutation that removes `bindtap="onSkipGuide"` and assert the scanner reports the onboarding guidance action as missing.

- [ ] **Step 2: Run boundary tests to verify red**

Run: `node --test tests/static/safety-boundaries.test.js tests/static/journey-pages.test.js`

Expected: FAIL until the verifier recognizes the new guidance contract.

- [ ] **Step 3: Update verifier and current documentation**

Require the four exact strings in registered sources, assert bottom navigation is `阶段 / 记录 / 我的`, and keep existing checks against out-of-scope controls and private APIs. Update current release documentation to describe the inclusive audience and first-use two-step guide. Historical test reports remain unchanged.

- [ ] **Step 4: Run targeted verification**

Run: `node --test tests/static/safety-boundaries.test.js tests/static/journey-pages.test.js && npm run verify`

Expected: PASS and `RESULT=PASS`.

- [ ] **Step 5: Run full regression and official compilation**

Run:

```bash
npm test
npm run verify
find miniprogram cloudfunctions scripts tests -name '*.js' -type f -print0 | xargs -0 -n1 node --check
git diff --check
/Applications/wechatwebdevtools.app/Contents/MacOS/cli preview \
  --project "/Users/xietian/Documents/个人/canoe/.worktrees/mvp-prototypes" \
  --qr-format image \
  --qr-output "/tmp/canoe-onboarding-guide-preview.png" \
  --info-output "/tmp/canoe-onboarding-guide-preview.json" \
  --disable-gpu
```

Expected: all Node tests pass, verifier prints `RESULT=PASS`, all syntax checks exit zero, `git diff --check` is clean, and WeChat DevTools reports `✔ preview` with AppID `wxb5e471c1eba2d869`.

- [ ] **Step 6: Commit**

```bash
git add README.md docs/testing/quick-release-checklist.md docs/testing/treatment-record-calendar-checklist.md scripts/verify-miniprogram.js tests/static/safety-boundaries.test.js
git commit -m "docs: verify inclusive onboarding guidance"
```
