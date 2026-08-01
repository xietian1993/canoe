# Journey Vertical Slice Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a directly runnable native WeChat mini-program vertical slice covering onboarding, journey home, stage detail, private progress/mood records and companion care.

**Architecture:** Native WXML/WXSS/CommonJS JavaScript pages consume Promise-based repository interfaces. The first implementation stores versioned data through an injected local-storage adapter; pure domain and repository modules run unchanged under Node.js tests so a later cloud repository can replace persistence without page rewrites.

**Tech Stack:** Native WeChat Mini Program, JavaScript with JSDoc, WXML, WXSS, `wx` local storage, Node.js built-in `node:test`, built-in image generation for companion/botanical assets, Git.

## Global Constraints

- Follow `docs/superpowers/specs/2026-08-01-journey-vertical-slice-engineering-design.md` and the approved product spec it references.
- Use `miniprogram/` as `miniprogramRoot`; use the current AppID `wxb5e471c1eba2d869`.
- Use native JavaScript/JSDoc with no runtime npm dependencies and no transpilation step.
- Keep the complete `miniprogram/` package below 1.8 MiB in this cycle; the three generated PNG assets together stay below 900 KiB.
- All repository methods return `Promise<{ ok: true, data: unknown } | { ok: false, error: { code: string, message: string } }>`.
- Use the exact eight-stage wording: `检查与等待 / 确诊与了解 / 制定治疗方案 / 术前治疗 / 手术与恢复 / 放化疗与辅助治疗 / 长期恢复 / 随访生活`.
- `术前治疗` is optional and must render as a branch; the app must never imply every user completes every stage.
- Stage storage requires separate sensitive-information consent. Journey records default to private.
- Do not request phone, location, camera, album or contacts. Do not collect real name, WeChat identity, hospital, doctor, medicine, dose or medical-record data.
- Do not implement community posting, stranger direct messages, cloud sync or moderation in this cycle. Disabled future navigation must say `下一阶段开放`.
- Preserve the approved warm ivory, dusty lavender, muted sage, pale peach and restrained coral visual language and the warm-white sprout-eared companion with a purple scarf.
- No diagnosis, medication advice, pink ribbon, hospital imagery, points, streaks, ranking or forced-positive copy.
- Every task follows TDD where logic is involved: failing test, observed failure, minimal implementation, passing focused test, full suite, commit.
- Preserve all files under `prototypes/mvp/`; implementation work must not modify accepted prototype PNGs.

---

### Task 1: Native Project Shell and Structural Verifier

**Files:**
- Create: `.gitignore`
- Create: `package.json`
- Create: `project.config.json`
- Create: `miniprogram/app.js`
- Create: `miniprogram/app.json`
- Create: `miniprogram/app.wxss`
- Create: `miniprogram/sitemap.json`
- Create: `miniprogram/pages/onboarding/onboarding.js`
- Create: `miniprogram/pages/onboarding/onboarding.json`
- Create: `miniprogram/pages/onboarding/onboarding.wxml`
- Create: `miniprogram/pages/onboarding/onboarding.wxss`
- Create: `scripts/verify-miniprogram.js`
- Test: `tests/static/project-structure.test.js`

**Interfaces:**
- Consumes: existing root WeChat AppID and approved `miniprogram/` layout.
- Produces: `verifyProject(rootDir)` and a compilable one-page native shell that later tasks extend.

- [ ] **Step 1: Write the failing structural test**

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { verifyProject } = require('../../scripts/verify-miniprogram')

test('native shell declares onboarding and valid miniprogramRoot', () => {
  const result = verifyProject(path.resolve(__dirname, '../..'))
  assert.equal(result.ok, true, result.errors.join('\n'))
  assert.equal(result.pages.includes('pages/onboarding/onboarding'), true)
})
```

- [ ] **Step 2: Run the test and observe the missing-module failure**

Run: `node --test tests/static/project-structure.test.js`  
Expected: FAIL because `scripts/verify-miniprogram.js` does not exist.

- [ ] **Step 3: Add the package/config shell and verifier**

`package.json`:

```json
{
  "name": "canoe-miniprogram",
  "private": true,
  "scripts": {
    "test": "node --test",
    "verify": "node scripts/verify-miniprogram.js"
  }
}
```

`project.config.json` must include:

```json
{
  "miniprogramRoot": "miniprogram/",
  "compileType": "miniprogram",
  "appid": "wxb5e471c1eba2d869",
  "setting": {
    "es6": true,
    "postcss": true,
    "minified": true,
    "minifyWXML": true
  }
}
```

`miniprogram/app.json` initially registers only `pages/onboarding/onboarding`. The placeholder WXML shows `欢迎来到这里`, `这里不是诊疗工具` and `开始我的旅程`. `verifyProject` checks JSON parsing, `miniprogramRoot`, AppID, registered page four-file sets and exports its function under Node while printing a summary when invoked directly.

`.gitignore` must include:

```text
project.private.config.json
node_modules/
coverage/
.DS_Store
```

- [ ] **Step 4: Run focused and full verification**

Run: `node --test tests/static/project-structure.test.js`  
Expected: PASS.

Run: `npm test && npm run verify`  
Expected: one passing test and `RESULT=PASS`.

- [ ] **Step 5: Commit**

```bash
git add .gitignore package.json project.config.json miniprogram scripts tests/static/project-structure.test.js
git commit -m "Build native mini-program shell"
```

### Task 2: Journey Domain and Local Repository

**Files:**
- Create: `miniprogram/domain/stages.js`
- Create: `miniprogram/domain/moods.js`
- Create: `miniprogram/domain/journey-record.js`
- Create: `miniprogram/services/storage.js`
- Create: `miniprogram/repositories/local-journey-repository.js`
- Create: `miniprogram/repositories/journey-repository.js`
- Test: `tests/domain/stages.test.js`
- Test: `tests/domain/journey-record.test.js`
- Test: `tests/repositories/local-journey-repository.test.js`

**Interfaces:**
- Consumes: CommonJS runtime and Node tests from Task 1.
- Produces: `STAGES`, `MOODS`, `validateJourneyRecord(input)`, `createLocalJourneyRepository(options)` and `getJourneyRepository()`.

- [ ] **Step 1: Write failing stage and record tests**

```js
test('stage taxonomy is canonical and preoperative treatment is optional', () => {
  assert.deepEqual(STAGES.map((stage) => stage.label), [
    '检查与等待', '确诊与了解', '制定治疗方案', '术前治疗',
    '手术与恢复', '放化疗与辅助治疗', '长期恢复', '随访生活'
  ])
  assert.equal(STAGES.find((stage) => stage.id === 'preoperative-treatment').optional, true)
})

test('journey records are private by default and reject overlong notes', () => {
  assert.equal(validateJourneyRecord({ stageId: 'surgery-recovery', moodId: 'tired', note: '' }).data.visibility, 'private')
  assert.equal(validateJourneyRecord({ stageId: 'surgery-recovery', moodId: 'tired', note: '心'.repeat(201) }).ok, false)
})
```

- [ ] **Step 2: Run the focused tests and observe missing-domain failures**

Run: `node --test tests/domain/stages.test.js tests/domain/journey-record.test.js`  
Expected: FAIL because the domain modules do not exist.

- [ ] **Step 3: Implement canonical domain modules**

`stages.js` exports eight frozen objects with stable IDs, `order`, `label`, `optional`, `groupId` and safe `summary`. `moods.js` exports `calm / worried / sad / tired / unsure`. `validateJourneyRecord` uses `Array.from(note).length`, validates stage and mood IDs and always returns `visibility: 'private'`.

- [ ] **Step 4: Write failing repository tests**

```js
test('stage cannot be saved before separate consent', async () => {
  const repo = createLocalJourneyRepository({ storage: createMemoryStorage(), now: () => 1000 })
  const result = await repo.saveStage('surgery-recovery')
  assert.equal(result.ok, false)
  assert.equal(result.error.code, 'CONSENT_REQUIRED')
})

test('consent, stage and private record persist', async () => {
  const storage = createMemoryStorage()
  const repo = createLocalJourneyRepository({ storage, now: () => 1000 })
  await repo.saveConsent({ accepted: true, version: '2026-08-01' })
  assert.equal((await repo.saveStage('surgery-recovery')).ok, true)
  assert.equal((await repo.addJourneyRecord({ stageId: 'surgery-recovery', moodId: 'tired', note: '今天慢一点' })).data.visibility, 'private')
})
```

- [ ] **Step 5: Implement injected storage and Promise repository**

`createLocalJourneyRepository({ storage, now })` implements:

```js
getProfile()
saveConsent(consent)
saveStage(stageId)
listCustomMoods()
saveCustomMood(label)
listJourneyRecords()
addJourneyRecord(input)
clearLocalDemoData()
```

Use keys `canoe:v1:profile`, `canoe:v1:consent`, `canoe:v1:journey-records`, `canoe:v1:custom-moods`. Convert storage exceptions to `STORAGE_READ_FAILED` or `STORAGE_WRITE_FAILED`. `journey-repository.js` creates a singleton with a `wx` adapter only when called inside the mini-program runtime.

- [ ] **Step 6: Run repository and full tests**

Run: `node --test tests/domain/*.test.js tests/repositories/*.test.js`  
Expected: all domain and repository tests PASS.

Run: `npm test`  
Expected: full suite PASS.

- [ ] **Step 7: Commit**

```bash
git add miniprogram/domain miniprogram/services miniprogram/repositories tests/domain tests/repositories
git commit -m "Add journey domain and local repository"
```

### Task 3: Visual Assets and Shared Components

**Files:**
- Create: `miniprogram/assets/companion/companion-neutral.png`
- Create: `miniprogram/assets/companion/companion-breathe.png`
- Create: `miniprogram/assets/botanicals/corner-sage.png`
- Create: `miniprogram/components/state-panel/state-panel.js`
- Create: `miniprogram/components/state-panel/state-panel.json`
- Create: `miniprogram/components/state-panel/state-panel.wxml`
- Create: `miniprogram/components/state-panel/state-panel.wxss`
- Create: `miniprogram/components/privacy-card/privacy-card.js`
- Create: `miniprogram/components/privacy-card/privacy-card.json`
- Create: `miniprogram/components/privacy-card/privacy-card.wxml`
- Create: `miniprogram/components/privacy-card/privacy-card.wxss`
- Create: `miniprogram/components/bottom-nav/bottom-nav.js`
- Create: `miniprogram/components/bottom-nav/bottom-nav.json`
- Create: `miniprogram/components/bottom-nav/bottom-nav.wxml`
- Create: `miniprogram/components/bottom-nav/bottom-nav.wxss`
- Create: `miniprogram/components/companion-card/companion-card.js`
- Create: `miniprogram/components/companion-card/companion-card.json`
- Create: `miniprogram/components/companion-card/companion-card.wxml`
- Create: `miniprogram/components/companion-card/companion-card.wxss`
- Create: `miniprogram/components/stage-path/stage-path.js`
- Create: `miniprogram/components/stage-path/stage-path.json`
- Create: `miniprogram/components/stage-path/stage-path.wxml`
- Create: `miniprogram/components/stage-path/stage-path.wxss`
- Modify: `scripts/verify-miniprogram.js`
- Test: `tests/static/components.test.js`

**Interfaces:**
- Consumes: `STAGES` and the approved visual anchor.
- Produces: reusable components with properties/events used by Tasks 4–6.

- [ ] **Step 1: Write the failing component inventory test**

```js
test('shared components expose complete four-file sets', () => {
  const result = verifyComponents(projectRoot, [
    'state-panel', 'privacy-card', 'bottom-nav', 'companion-card', 'stage-path'
  ])
  assert.equal(result.ok, true, result.errors.join('\n'))
})
```

- [ ] **Step 2: Run the test and observe missing component failures**

Run: `node --test tests/static/components.test.js`  
Expected: FAIL listing the five missing component directories.

- [ ] **Step 3: Generate and inspect the visual assets**

Use built-in image generation with `docs/superpowers/specs/assets/journey-home-visual-reference.png` as the character/style reference. Generate two transparent companion poses and one transparent botanical corner. The companion must remain warm-white and round with sprout ears and a purple scarf. Resize the accepted companion assets to at most `512 × 512` and the botanical asset to at most `640 × 360`, preserving aspect ratio and transparency; each file must be below 300 KiB and the three combined below 900 KiB. Inspect each PNG at original detail and verify non-zero dimensions; reject identity drift, text, hospital imagery or pink ribbons.

- [ ] **Step 4: Implement the five components**

- `state-panel`: properties `mode`, `title`, `description`; emits `retry`; exact failure action `重新加载`.
- `privacy-card`: properties `checked`, `compact`; emits `change`; includes `健康信息属于敏感个人信息`.
- `bottom-nav`: property `active`; fixed order `旅程 / 广场 / 小组 / 我的`; non-journey taps emit `future`.
- `companion-card`: properties `pose`, `title`, `description`; uses canonical asset paths.
- `stage-path`: properties `stages`, `currentStageId`; renders `optional` as a side branch and emits `select`.

Global design tokens live in `app.wxss`: ivory background, lavender/sage/peach/coral colors, 24–36rpx radii, minimum 88rpx touch targets and readable text contrast.

- [ ] **Step 5: Run static and full verification**

Run: `node --test tests/static/components.test.js && npm test && npm run verify`  
Expected: PASS and all asset files reported non-zero.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/assets miniprogram/components miniprogram/app.wxss scripts/verify-miniprogram.js tests/static/components.test.js
git commit -m "Add shared journey components"
```

### Task 4: Three-Step Onboarding Flow

**Files:**
- Create: `miniprogram/domain/onboarding-state.js`
- Modify: `miniprogram/pages/onboarding/onboarding.js`
- Modify: `miniprogram/pages/onboarding/onboarding.json`
- Modify: `miniprogram/pages/onboarding/onboarding.wxml`
- Modify: `miniprogram/pages/onboarding/onboarding.wxss`
- Test: `tests/domain/onboarding-state.test.js`
- Test: `tests/static/onboarding-copy.test.js`

**Interfaces:**
- Consumes: repository consent/stage methods, `STAGES`, `privacy-card`, `stage-path` and companion assets.
- Produces: `createOnboardingState(): OnboardingState`, `selectStage(state, stageId): Result<OnboardingState>`, `setConsent(state, checked): OnboardingState`, `canContinueToJourney(state): boolean`, and successful `wx.reLaunch({ url: '/pages/journey/journey' })` after consent and stage persistence.

- [ ] **Step 1: Write failing onboarding state tests**

```js
test('cannot finish stage selection without separate consent', () => {
  const state = createOnboardingState()
  assert.equal(selectStage(state, 'surgery-recovery').ok, true)
  assert.equal(canContinueToJourney(state), false)
})

test('consent and valid stage allow continuation', () => {
  let state = createOnboardingState()
  state = selectStage(state, 'surgery-recovery').data
  state = setConsent(state, true)
  assert.equal(canContinueToJourney(state), true)
})
```

- [ ] **Step 2: Run tests and observe the missing state module**

Run: `node --test tests/domain/onboarding-state.test.js`  
Expected: FAIL because `onboarding-state.js` does not exist.

- [ ] **Step 3: Implement the pure state machine and page**

The page has three internal steps:

1. `欢迎来到这里` + `这里不是诊疗工具` + custom nickname/avatar explanation.
2. `你现在走到哪里了？` + eight stages + separate sensitive-information checkbox.
3. `安心小组` explanation + `小组功能将在下一阶段开放` + primary action `先进入旅程`.

On completion call `saveConsent`, then `saveStage`; preserve selection and show an inline retry if either fails. If a profile with consent and valid stage already exists, re-launch journey from `onLoad`.

- [ ] **Step 4: Add and pass copy/behavior tests**

The static copy test reads WXML and asserts the five exact strings above, all eight stage labels via the shared module, and absence of `手机号`, `位置授权`, `上传病历` controls.

Run: `node --test tests/domain/onboarding-state.test.js tests/static/onboarding-copy.test.js`  
Expected: PASS.

Run: `npm test && npm run verify`  
Expected: full suite PASS.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/domain/onboarding-state.js miniprogram/pages/onboarding tests/domain/onboarding-state.test.js tests/static/onboarding-copy.test.js
git commit -m "Build private onboarding flow"
```

### Task 5: Journey Home and Stage Detail

**Files:**
- Create: `miniprogram/domain/journey-view-model.js`
- Create: `miniprogram/content/stage-detail-content.js`
- Create: `miniprogram/pages/journey/journey.js`
- Create: `miniprogram/pages/journey/journey.json`
- Create: `miniprogram/pages/journey/journey.wxml`
- Create: `miniprogram/pages/journey/journey.wxss`
- Create: `miniprogram/pages/stage-detail/stage-detail.js`
- Create: `miniprogram/pages/stage-detail/stage-detail.json`
- Create: `miniprogram/pages/stage-detail/stage-detail.wxml`
- Create: `miniprogram/pages/stage-detail/stage-detail.wxss`
- Modify: `miniprogram/app.json`
- Modify: `scripts/verify-miniprogram.js`
- Test: `tests/domain/journey-view-model.test.js`
- Test: `tests/static/journey-pages.test.js`

**Interfaces:**
- Consumes: repository profile/records, `STAGES`, `stage-path`, `bottom-nav`, `state-panel`, `companion-card`.
- Produces: journey navigation to stage detail, progress and companion routes.

- [ ] **Step 1: Write failing view-model tests**

```js
test('journey model marks one current stage and one optional branch', () => {
  const model = buildJourneyViewModel(STAGES, 'surgery-recovery')
  assert.equal(model.filter((stage) => stage.current).length, 1)
  assert.equal(model.find((stage) => stage.id === 'preoperative-treatment').branch, true)
  assert.equal(model.find((stage) => stage.id === 'surgery-recovery').label, '手术与恢复')
})
```

- [ ] **Step 2: Run focused tests and observe missing modules/pages**

Run: `node --test tests/domain/journey-view-model.test.js tests/static/journey-pages.test.js`  
Expected: FAIL with missing view model and pages.

- [ ] **Step 3: Implement journey home**

Register `pages/journey/journey`. On `onShow`, load profile and records. No profile redirects to onboarding. Success renders `慢慢走，也是在向前`, the branched stage path, current stage, recent private note and three actions: `查看这个阶段`, `记录今天的一小步`, `我想被陪一会儿`. Repository failure uses `state-panel` with retry. Future bottom-nav taps show `下一阶段开放`.

- [ ] **Step 4: Implement stage detail with transparent demo content**

Register `pages/stage-detail/stage-detail`. Resolve `stageId` only from `STAGES`; invalid IDs return to journey with a toast. Show `平台阶段说明`, three safe concern chips, two cards labeled `原型演示内容`, and `个人经历，不构成医疗建议`. Do not show join-group as available; use `安心小组将在下一阶段开放`.

- [ ] **Step 5: Run focused and full verification**

Run: `node --test tests/domain/journey-view-model.test.js tests/static/journey-pages.test.js`  
Expected: PASS.

Run: `npm test && npm run verify`  
Expected: full suite PASS and three registered pages.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/domain/journey-view-model.js miniprogram/content miniprogram/pages/journey miniprogram/pages/stage-detail miniprogram/app.json scripts/verify-miniprogram.js tests/domain/journey-view-model.test.js tests/static/journey-pages.test.js
git commit -m "Build journey and stage pages"
```

### Task 6: Private Progress and Companion Care

**Files:**
- Create: `miniprogram/domain/companion-state.js`
- Create: `miniprogram/pages/progress/progress.js`
- Create: `miniprogram/pages/progress/progress.json`
- Create: `miniprogram/pages/progress/progress.wxml`
- Create: `miniprogram/pages/progress/progress.wxss`
- Create: `miniprogram/pages/companion/companion.js`
- Create: `miniprogram/pages/companion/companion.json`
- Create: `miniprogram/pages/companion/companion.wxml`
- Create: `miniprogram/pages/companion/companion.wxss`
- Modify: `miniprogram/app.json`
- Modify: `scripts/verify-miniprogram.js`
- Test: `tests/domain/companion-state.test.js`
- Test: `tests/static/progress-companion.test.js`

**Interfaces:**
- Consumes: repository `saveStage`/`addJourneyRecord`, `MOODS`, `stage-path`, privacy and companion components.
- Produces: persisted private record and deterministic care content for four emotion choices.

- [ ] **Step 1: Write failing companion state tests**

```js
test('each supported feeling maps to non-medical grounding copy', () => {
  for (const feeling of ['afraid', 'sad', 'tired', 'quiet']) {
    const result = selectFeeling(feeling)
    assert.equal(result.ok, true)
    assert.equal(result.data.includesDiagnosis, false)
  }
})
```

- [ ] **Step 2: Run focused tests and observe missing page/state failures**

Run: `node --test tests/domain/companion-state.test.js tests/static/progress-companion.test.js`  
Expected: FAIL because the state module and pages do not exist.

- [ ] **Step 3: Implement the progress page**

Register `pages/progress/progress`. Render the canonical stage selector, five moods and a 200-character optional note. Display `只记录给自己`; do not expose a share toggle. Save stage first, then add the private record. Keep form values on errors and show `没有保存成功，请再试一次`. On success navigate back to journey.

- [ ] **Step 4: Implement deterministic companion care**

Register `pages/companion/companion`. Exact choices: `害怕 / 难过 / 疲惫 / 只想安静一下`. Each maps to fixed grounding text and the approved neutral/breathing poses. Include `我在这里陪你`, `先陪自己慢慢呼吸`, a quiet option, and a separated urgent card directing the user to a trusted nearby person, local emergency assistance, their supervising doctor or a regular medical institution. No text input or generated reply.

- [ ] **Step 5: Run focused and full verification**

Run: `node --test tests/domain/companion-state.test.js tests/static/progress-companion.test.js`  
Expected: PASS.

Run: `npm test && npm run verify`  
Expected: full suite PASS and all five pages registered.

- [ ] **Step 6: Commit**

```bash
git add miniprogram/domain/companion-state.js miniprogram/pages/progress miniprogram/pages/companion miniprogram/app.json scripts/verify-miniprogram.js tests/domain/companion-state.test.js tests/static/progress-companion.test.js
git commit -m "Add private progress and companion care"
```

### Task 7: Integration QA and Developer Handoff

**Files:**
- Modify: `README.md`
- Modify: `scripts/verify-miniprogram.js`
- Create: `tests/static/safety-boundaries.test.js`
- Create: `docs/testing/journey-vertical-slice-checklist.md`

**Interfaces:**
- Consumes: the complete five-page mini-program.
- Produces: repeatable automated verification and a manual WeChat DevTools acceptance checklist.

- [ ] **Step 1: Write the failing safety-boundary test**

```js
test('implemented UI contains required boundaries and no out-of-scope controls', () => {
  const result = scanMiniProgram(projectRoot)
  assert.deepEqual(result.missingRequiredCopy, [])
  assert.deepEqual(result.forbiddenCopy, [])
  assert.equal(result.registeredPages.length, 5)
})
```

Required copy includes `这里不是诊疗工具`, `健康信息属于敏感个人信息`, `个人经历，不构成医疗建议`, `只记录给自己`, `下一阶段开放`, `重新加载`. Forbidden available features include `私聊`, `添加微信`, `上传病历`, `医院排名`, `医生推荐`, `用药推荐`, `积分`, `连续签到`.

- [ ] **Step 2: Run the focused test and observe verifier-export failure**

Run: `node --test tests/static/safety-boundaries.test.js`  
Expected: FAIL because `scanMiniProgram` is not exported.

- [ ] **Step 3: Complete verifier, README and manual checklist**

`scanMiniProgram` reads page/component WXML and JS, distinguishes prohibited available controls from safety copy, verifies five pages, verifies all asset files and confirms accepted prototype PNG hashes are unchanged from `779aad8`. Root README documents:

```text
npm test
npm run verify
微信开发者工具 → 导入项目根目录 → 使用现有 AppID → 编译
```

The manual checklist covers fresh launch, consent required, stage persistence, optional branch, stage detail labels, private record persistence, companion care, storage failure retry, large font and narrow-screen checks.

- [ ] **Step 4: Run final automated verification**

Run: `npm test`  
Expected: all tests PASS with zero failures.

Run: `npm run verify`  
Expected: `pages=5`, `components=5`, `assets=3`, `RESULT=PASS`.

Run: `git diff --check`  
Expected: exit 0 with no output.

- [ ] **Step 5: Perform proportional visual verification**

Open all five page WXML/WXSS pairs and the three final assets. If WeChat DevTools CLI is locally available, compile the project and capture one journey-page screenshot for visual comparison with the approved anchor. If it is unavailable, record that limitation in the checklist and rely on import/compile instructions; do not claim a simulator pass.

- [ ] **Step 6: Commit**

```bash
git add README.md scripts/verify-miniprogram.js tests/static/safety-boundaries.test.js docs/testing/journey-vertical-slice-checklist.md
git commit -m "Verify journey vertical slice"
```

### Task 8: Final Privacy Closure and Safety Hardening

**Files:**
- Create: `miniprogram/domain/consent.js`
- Modify: `miniprogram/repositories/local-journey-repository.js`
- Modify: `miniprogram/pages/onboarding/onboarding.js`
- Modify: `miniprogram/pages/journey/journey.js`
- Modify: `miniprogram/pages/progress/progress.js`
- Modify: `miniprogram/pages/progress/progress.wxml`
- Modify: `miniprogram/pages/progress/progress.wxss`
- Modify: `miniprogram/pages/companion/companion.js`
- Modify: `miniprogram/pages/companion/companion.wxml`
- Modify: `miniprogram/components/companion-card/companion-card.wxml`
- Modify: `miniprogram/components/companion-card/companion-card.wxss`
- Modify: `scripts/verify-miniprogram.js`
- Modify: `README.md`
- Modify: `docs/testing/journey-vertical-slice-checklist.md`
- Test: `tests/domain/consent.test.js`
- Test: `tests/repositories/local-journey-repository.test.js`
- Test: `tests/pages/journey-page.test.js`
- Test: `tests/static/components.test.js`
- Test: `tests/static/onboarding-copy.test.js`
- Test: `tests/static/progress-companion.test.js`
- Test: `tests/static/safety-boundaries.test.js`

**Interfaces:**
- Produces canonical `CONSENT_VERSION = 'v1'`, strict stored-consent validation and `isAcceptedConsent` for every page entry gate.
- Extends the existing progress page with a user-facing, confirmed and verified `clearLocalDemoData()` flow; it does not add a sixth page and does not claim remote deletion.
- Preserves dirty progress input across `onHide` / `onShow` / retry loads and preserves existing in-flight save idempotency.
- Makes progress and companion bottom navigation functional for the journey route while every future item keeps the exact `下一阶段开放` message.

- [ ] **Step 1: Add failing consent and lifecycle regression tests**

Cover canonical `v1`, accepted `false`, unknown/stale versions, malformed timestamps, repository read failures and the onboarding/journey/progress entry gates. Add a progress lifecycle test proving a persisted stage initializes only a pristine form and cannot overwrite user-edited stage, mood or note.

- [ ] **Step 2: Centralize consent and preserve dirty forms**

Implement the shared consent module, import it from the repository and all three entry gates, and mark all valid user edits as dirty. Keep the existing in-flight submission lock and operation ID behavior unchanged.

- [ ] **Step 3: Add failing local-clear repository and page tests**

Cover modal cancellation, explicit confirmation, successful re-launch, all-three-key removal attempts, partial removal, residual values, verification read errors and a successful retry. A failed clear must keep the current page and form and show calm copy that some data may already have been removed.

- [ ] **Step 4: Implement and verify the local-only privacy closure**

Add the `本机数据与隐私` card and destructive-secondary `清除本机数据` button to the progress page. The confirmation must name profile/stage, consent and all private records, say deletion cannot be recovered, and clarify that this version only clears the current device. The repository must attempt every removal and verify every key absent before returning success; only verified success may re-launch onboarding.

- [ ] **Step 5: Harden identity, navigation and the WXML safety scanner**

Render the non-overridable label `平台虚拟陪伴员` inside every companion card. Bind `select` and `future` on progress and companion bottom navigation with injected seams for tests. Replace paired-tag WXML matching with a comment-aware tokenizer/stack that inspects every nested element, descendant visible text, interaction attributes, sibling controls and malformed input without `eval` or an XML dependency.

- [ ] **Step 6: Update handoff documentation and run final verification**

Document the working clear entry and its local-only semantics in README and the manual checklist while leaving the unexecuted DevTools evidence unchanged. Run focused RED/GREEN tests, then `npm test`, `npm run verify`, `node --check` for every JavaScript file and `git diff --check`. Confirm exactly five pages, five components and three generated assets remain within the package budget; do not claim a simulator pass.

- [ ] **Step 7: Keep deletion recovery available before consent and after partial deletion**

Extract the confirmation copy, retry error and clear-only controller into a neutral shared service. Render the same confirmed `清除本机数据` action unconditionally on the onboarding welcome/privacy route so it remains available while the profile is loading, incomplete or unreadable. A verified onboarding clear resets to step one with a visible success notice and must never call `saveConsent` or `saveStage`. Add an integration regression covering partial progress deletion, redirect to onboarding and a successful second clear that verifies every key absent.

- [ ] **Step 8: Await navigation after verified deletion**

Wrap `wx.reLaunch` as an awaitable adapter that observes callback success/failure, thrown errors, explicit `false` and rejected promises. After a verified clear, progress remains locked until the one navigation attempt settles. If navigation fails, unlock the page and show `本机数据已清除，请重新打开小程序返回欢迎页。`; do not show the partial-deletion error because the data is already verified absent. Duplicate taps share the same clear/navigation operation.
