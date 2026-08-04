# Pet Feeling Expression and Encouragement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Align the watercolor pet face, persist the expression derived from the user's last selected feeling, and show one low-frequency preset encouragement after the third successful pet interaction for supported negative feelings.

**Architecture:** Add a small pure domain module for feeling presentation, encouragement eligibility, and safe reply selection; keep reviewed copy in a separate frozen content module. The companion page owns only session counters and transient-vs-base expression coordination, while `pet-avatar` keeps visual offsets inside non-animated positioning wrappers so existing motion transforms remain intact.

**Tech Stack:** WeChat Mini Program JavaScript/WXML/WXSS, CommonJS, Node.js built-in test runner, deterministic Terser companion-page build, WeChat Developer Tools CLI `auto-preview`.

## Global Constraints

- Continue using the existing transparent watercolor pet layers; do not redraw the pet body or introduce a second renderer.
- Use the cheek midpoint `x = 148` as the face axis: eye group `translateX(4rpx)`, neutral/concerned mouth `translateX(1rpx)`, smile mouth `translateX(-6rpx)`, cheeks unchanged.
- Preserve watercolor asymmetry inside the eye asset; move the pair as one unit and never stretch, scale, or rotate facial assets for alignment.
- The last successfully loaded or actively selected feeling is the only source for `baseExpression`; transient interactions must restore it rather than hard-coded `neutral`.
- Feeling mapping is exact: `afraid/sad -> concerned`, `tired/quiet -> quiet`, `calm/reassured -> soft`, `stronger/okay -> happy`, missing/invalid -> `neutral`.
- Negative encouragement applies only to `afraid`, `sad`, `tired`, and `quiet`, on the third successful direct interaction, at most once per visible page session, and no sooner than six hours after the last encouragement.
- Do not use background timers, interval polling, random popups, audio, TTS, Canvas, GIF, free-text chat, generative AI, or network requests.
- Encouragement ends by restoring the selected negative expression; it must not force a permanent happy state or deny the user's feeling.
- Do not read or copy notes, project/medicine/examination names, dose, result, treatment plan, WeChat identity, phone number, or any other free text into pet reply context.
- Keep safety-help content visible and never replace, delay, or cover it with encouragement.
- Reduced-motion mode changes static expression only and adds no nod, displacement, sway, or auto-dismiss timer.
- Keep all reply content locally preset and forbid recovery guarantees, treatment judgments, persistence pressure, guilt, and win/loss framing.
- `sources/miniprogram/pages/companion/companion.js` remains the readable authority; regenerate `miniprogram/pages/companion/companion.js` with `npm run build:companion` after every source-page change.
- Main-package budget remains below `1.8 MiB`; do not add image assets or dependencies for this change.
- Do not merge, push, upload a development version, submit review, or alter the dirty main checkout without a separate explicit request.

---

## File Structure

- Create `miniprogram/domain/pet-feeling-presentation.js`: pure feeling mapping, encouragement cooldown/eligibility, privacy-safe context normalization, and deterministic encouragement selection.
- Create `miniprogram/content/pet-negative-encouragement-content.js`: eight frozen, manually reviewed local encouragement entries.
- Create `tests/domain/pet-feeling-presentation.test.js`: mapping, cooldown, selection, dedupe, and privacy tests.
- Create `tests/content/pet-negative-encouragement-content.test.js`: schema, coverage, and forbidden-copy tests.
- Modify `miniprogram/components/pet-avatar/pet-avatar.wxml`: add non-animated feature-offset wrappers for eyes and mouth variants.
- Modify `miniprogram/components/pet-avatar/pet-avatar.wxss`: apply the four approved alignment offsets without weakening reduced-motion behavior.
- Modify `tests/static/components.test.js`: lock the wrapper structure and exact WXSS offsets.
- Modify `sources/miniprogram/pages/companion/companion.js`: store/restore `baseExpression`, guard stale motion completion, count successful direct interactions, and select encouragement.
- Regenerate `miniprogram/pages/companion/companion.js`: deterministic runtime output consumed by page tests and Developer Tools.
- Modify `tests/pages/companion-page.test.js`: page reload, async-load ordering, transient restoration, third-interaction, cooldown, failure, reduced-motion, and privacy integration coverage.

---

### Task 1: Pure Feeling Presentation and Eligibility Rules

**Files:**

- Create: `miniprogram/domain/pet-feeling-presentation.js`
- Create: `tests/domain/pet-feeling-presentation.test.js`

**Interfaces:**

- Consumes: `unpackReplyHistoryEntry(entry)` from `miniprogram/domain/pet-reply-history.js`.
- Produces: `deriveFeelingPresentation(feelingId) -> { expression, idleMotion, needsEncouragement }`.
- Produces: `isNegativeEncouragementReplyId(replyId) -> boolean`.
- Produces: `shouldShowNegativeEncouragement({ feelingId, successfulInteractionCount, sessionShown, dialogueHistory, now }) -> boolean`.
- Produces: `NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS = 21600000` for selector and boundary tests.

- [ ] **Step 1: Write mapping and cooldown failure tests.**

Create `tests/domain/pet-feeling-presentation.test.js` with these initial tests:

```js
const test = require('node:test')
const assert = require('node:assert/strict')

const {
  NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS,
  deriveFeelingPresentation,
  isNegativeEncouragementReplyId,
  shouldShowNegativeEncouragement
} = require('../../miniprogram/domain/pet-feeling-presentation')

const NOW = Date.UTC(2026, 7, 4, 12, 0, 0)

test('every supported feeling derives one exact stable presentation', () => {
  const expected = {
    afraid: ['concerned', true],
    sad: ['concerned', true],
    tired: ['quiet', true],
    quiet: ['quiet', true],
    calm: ['soft', false],
    reassured: ['soft', false],
    stronger: ['happy', false],
    okay: ['happy', false]
  }
  for (const [feelingId, [expression, needsEncouragement]] of Object.entries(expected)) {
    assert.deepEqual(deriveFeelingPresentation(feelingId), {
      expression,
      idleMotion: 'breathe',
      needsEncouragement
    })
  }
  for (const value of [null, undefined, '', 'unknown', {}, 3]) {
    assert.deepEqual(deriveFeelingPresentation(value), {
      expression: 'neutral', idleMotion: 'breathe', needsEncouragement: false
    })
  }
})

test('negative encouragement is eligible on the third successful interaction', () => {
  for (const feelingId of ['afraid', 'sad', 'tired', 'quiet']) {
    assert.equal(shouldShowNegativeEncouragement({
      feelingId,
      successfulInteractionCount: 2,
      sessionShown: false,
      dialogueHistory: { entries: [] },
      now: NOW
    }), false)
    assert.equal(shouldShowNegativeEncouragement({
      feelingId,
      successfulInteractionCount: 3,
      sessionShown: false,
      dialogueHistory: { entries: [] },
      now: NOW
    }), true)
  }
})

test('positive feelings and a completed page session never trigger negative encouragement', () => {
  for (const feelingId of ['calm', 'reassured', 'stronger', 'okay', null]) {
    assert.equal(shouldShowNegativeEncouragement({
      feelingId,
      successfulInteractionCount: 3,
      sessionShown: false,
      dialogueHistory: { entries: [] },
      now: NOW
    }), false)
  }
  assert.equal(shouldShowNegativeEncouragement({
    feelingId: 'sad',
    successfulInteractionCount: 9,
    sessionShown: true,
    dialogueHistory: { entries: [] },
    now: NOW
  }), false)
})

test('encouragement becomes eligible exactly six hours after its last history entry', () => {
  const replyId = 'pe-negative-shared-1'
  assert.equal(isNegativeEncouragementReplyId(replyId), true)
  assert.equal(isNegativeEncouragementReplyId('pi-head-1'), false)

  for (const age of [0, NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS - 1]) {
    assert.equal(shouldShowNegativeEncouragement({
      feelingId: 'sad', successfulInteractionCount: 3, sessionShown: false,
      dialogueHistory: { entries: [{ replyId, shownAt: NOW - age }] }, now: NOW
    }), false)
  }
  assert.equal(shouldShowNegativeEncouragement({
    feelingId: 'sad', successfulInteractionCount: 3, sessionShown: false,
    dialogueHistory: { entries: [{ replyId, shownAt: NOW - NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS }] }, now: NOW
  }), true)
})

test('packed history entries participate in the six-hour encouragement cooldown', () => {
  const shownAt = NOW - 60 * 60 * 1000
  const packed = `seen_v2_${shownAt.toString(36)}-pe-negative-shared-2`
  assert.equal(shouldShowNegativeEncouragement({
    feelingId: 'afraid', successfulInteractionCount: 3, sessionShown: false,
    dialogueHistory: { entries: [{ replyId: packed, shownAt }] }, now: NOW
  }), false)
})

test('invalid counts, time, and history fail closed without throwing', () => {
  for (const input of [
    { feelingId: 'sad', successfulInteractionCount: -1, sessionShown: false, dialogueHistory: { entries: [] }, now: NOW },
    { feelingId: 'sad', successfulInteractionCount: 3, sessionShown: false, dialogueHistory: null, now: NOW },
    { feelingId: 'sad', successfulInteractionCount: 3, sessionShown: false, dialogueHistory: { entries: 'bad' }, now: NOW },
    { feelingId: 'sad', successfulInteractionCount: 3, sessionShown: false, dialogueHistory: { entries: [] }, now: NaN }
  ]) assert.equal(shouldShowNegativeEncouragement(input), false)
})
```

- [ ] **Step 2: Run the new domain test and verify the missing-module failure.**

Run:

```bash
node --test tests/domain/pet-feeling-presentation.test.js
```

Expected: FAIL with `Cannot find module '../../miniprogram/domain/pet-feeling-presentation'`.

- [ ] **Step 3: Implement the minimal pure mapping and cooldown logic.**

Create `miniprogram/domain/pet-feeling-presentation.js` with this structure:

```js
const { unpackReplyHistoryEntry } = require('./pet-reply-history')

const NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS = 6 * 60 * 60 * 1000
const NEGATIVE_FEELING_IDS = new Set(['afraid', 'sad', 'tired', 'quiet'])
const PRESENTATIONS = Object.freeze({
  afraid: Object.freeze({ expression: 'concerned', idleMotion: 'breathe', needsEncouragement: true }),
  sad: Object.freeze({ expression: 'concerned', idleMotion: 'breathe', needsEncouragement: true }),
  tired: Object.freeze({ expression: 'quiet', idleMotion: 'breathe', needsEncouragement: true }),
  quiet: Object.freeze({ expression: 'quiet', idleMotion: 'breathe', needsEncouragement: true }),
  calm: Object.freeze({ expression: 'soft', idleMotion: 'breathe', needsEncouragement: false }),
  reassured: Object.freeze({ expression: 'soft', idleMotion: 'breathe', needsEncouragement: false }),
  stronger: Object.freeze({ expression: 'happy', idleMotion: 'breathe', needsEncouragement: false }),
  okay: Object.freeze({ expression: 'happy', idleMotion: 'breathe', needsEncouragement: false })
})
const DEFAULT_PRESENTATION = Object.freeze({
  expression: 'neutral', idleMotion: 'breathe', needsEncouragement: false
})

function deriveFeelingPresentation(feelingId) {
  return PRESENTATIONS[feelingId] || DEFAULT_PRESENTATION
}

function isNegativeEncouragementReplyId(replyId) {
  return typeof replyId === 'string' && replyId.startsWith('pe-')
}

function latestEncouragementShownAt(entries, now) {
  return entries.flatMap(unpackReplyHistoryEntry)
    .filter((entry) => isNegativeEncouragementReplyId(entry.replyId) && entry.shownAt <= now)
    .reduce((latest, entry) => Math.max(latest, entry.shownAt), -1)
}

function shouldShowNegativeEncouragement(value) {
  if (!value || typeof value !== 'object') return false
  const { feelingId, successfulInteractionCount, sessionShown, dialogueHistory, now } = value
  if (!NEGATIVE_FEELING_IDS.has(feelingId)
    || !Number.isSafeInteger(successfulInteractionCount)
    || successfulInteractionCount < 3
    || sessionShown === true
    || !Number.isSafeInteger(now)
    || now < 0
    || !dialogueHistory
    || !Array.isArray(dialogueHistory.entries)) return false
  const latest = latestEncouragementShownAt(dialogueHistory.entries, now)
  return latest < 0 || now - latest >= NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS
}

module.exports = {
  NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS,
  deriveFeelingPresentation,
  isNegativeEncouragementReplyId,
  shouldShowNegativeEncouragement
}
```

- [ ] **Step 4: Run the domain test and existing reply-history tests.**

Run:

```bash
node --test tests/domain/pet-feeling-presentation.test.js tests/domain/pet-interaction.test.js tests/repositories/local-pet-repository.test.js
```

Expected: PASS with no mutation of existing history serialization behavior.

- [ ] **Step 5: Commit the pure presentation rules.**

```bash
git add miniprogram/domain/pet-feeling-presentation.js tests/domain/pet-feeling-presentation.test.js
git commit -m "feat: derive persistent pet feeling expressions"
```

---

### Task 2: Reviewed Negative-Feeling Encouragement Replies

**Files:**

- Create: `miniprogram/content/pet-negative-encouragement-content.js`
- Create: `tests/content/pet-negative-encouragement-content.test.js`
- Modify: `miniprogram/domain/pet-feeling-presentation.js`
- Modify: `tests/domain/pet-feeling-presentation.test.js`

**Interfaces:**

- Consumes: `normalizePetNickname(value)` from `miniprogram/domain/pet-companion.js`.
- Consumes: `recentReplyIds(entries, now)` from `miniprogram/domain/pet-reply-history.js`.
- Produces: `PET_NEGATIVE_ENCOURAGEMENTS`, a frozen array of eight `{ id, feelingIds, text }` entries.
- Produces: `normalizeNegativeEncouragementContext(value) -> { nickname, feelingId, interactionType, timeBand }`.
- Produces: `selectNegativeEncouragementReply(context, history) -> { ok, data: { replyId, fragmentIds, text } } | { ok: false, error }`.

- [ ] **Step 1: Write failing content schema and safety tests.**

Create `tests/content/pet-negative-encouragement-content.test.js`:

```js
const test = require('node:test')
const assert = require('node:assert/strict')
const { PET_NEGATIVE_ENCOURAGEMENTS } = require('../../miniprogram/content/pet-negative-encouragement-content')

const NEGATIVE_IDS = new Set(['afraid', 'sad', 'tired', 'quiet'])
const FORBIDDEN = /保证|治愈|一定会好|振作|别难过|必须开心|必须坚持|不能放弃|做得不够|输|赢|药名|剂量|检查结果/

test('negative encouragement copy is frozen, complete, and medically safe', () => {
  assert.equal(Object.isFrozen(PET_NEGATIVE_ENCOURAGEMENTS), true)
  assert.equal(PET_NEGATIVE_ENCOURAGEMENTS.length, 8)
  assert.equal(new Set(PET_NEGATIVE_ENCOURAGEMENTS.map((item) => item.id)).size, 8)
  for (const item of PET_NEGATIVE_ENCOURAGEMENTS) {
    assert.equal(Object.isFrozen(item), true)
    assert.equal(Object.isFrozen(item.feelingIds), true)
    assert.deepEqual(Object.keys(item).sort(), ['feelingIds', 'id', 'text'])
    assert.match(item.id, /^negative-[a-z]+-\d$/)
    assert.ok(item.text.length >= 8 && item.text.length <= 32)
    assert.equal(FORBIDDEN.test(item.text), false)
    assert.ok(item.feelingIds.length >= 2)
    assert.equal(item.feelingIds.every((id) => NEGATIVE_IDS.has(id)), true)
  }
})

test('each negative feeling has four reviewed candidates', () => {
  for (const feelingId of NEGATIVE_IDS) {
    assert.equal(PET_NEGATIVE_ENCOURAGEMENTS.filter((item) => item.feelingIds.includes(feelingId)).length, 4)
  }
})
```

- [ ] **Step 2: Extend the domain test with selector, dedupe, and privacy cases.**

Append to `tests/domain/pet-feeling-presentation.test.js` and add the new imports:

```js
const {
  normalizeNegativeEncouragementContext,
  selectNegativeEncouragementReply
} = require('../../miniprogram/domain/pet-feeling-presentation')

test('encouragement selection uses only its four-field privacy allowlist', () => {
  const input = {
    nickname: '  小舟  ', feelingId: 'sad', interactionType: 'stroke', timeBand: 'evening',
    note: '私密备注', labelSnapshot: '私密检查名', dose: '私密剂量', result: '私密结果', phone: '13800138000'
  }
  assert.deepEqual(normalizeNegativeEncouragementContext(input), {
    nickname: '小舟', feelingId: 'sad', interactionType: 'stroke', timeBand: 'evening'
  })
  const result = selectNegativeEncouragementReply(input, { entries: [], now: NOW })
  assert.equal(result.ok, true)
  assert.match(result.data.replyId, /^pe-negative-[a-z]+-\d$/)
  assert.match(result.data.text, /^小舟，/)
  for (const privateValue of ['私密备注', '私密检查名', '私密剂量', '私密结果', '13800138000']) {
    assert.equal(JSON.stringify(result).includes(privateValue), false)
  }
})

test('encouragement replies skip complete IDs seen within seven days', () => {
  const context = { nickname: '小舟', feelingId: 'sad', interactionType: 'tap', timeBand: 'morning' }
  const first = selectNegativeEncouragementReply(context, { entries: [], now: NOW })
  const second = selectNegativeEncouragementReply(context, {
    entries: [{ replyId: first.data.replyId, shownAt: NOW - 60 * 1000 }], now: NOW
  })
  assert.equal(first.ok, true)
  assert.equal(second.ok, true)
  assert.notEqual(second.data.replyId, first.data.replyId)
})

test('an encouragement reply becomes selectable again exactly seven days later', () => {
  const context = { nickname: '小舟', feelingId: 'sad', interactionType: 'tap', timeBand: 'morning' }
  const first = selectNegativeEncouragementReply(context, { entries: [], now: NOW })
  const afterSevenDays = selectNegativeEncouragementReply(context, {
    entries: [{ replyId: first.data.replyId, shownAt: NOW - 7 * 24 * 60 * 60 * 1000 }],
    now: NOW
  })
  assert.equal(afterSevenDays.ok, true)
  assert.equal(afterSevenDays.data.replyId, first.data.replyId)
})

test('encouragement selection fails closed for positive feelings or exhausted candidates', () => {
  assert.equal(selectNegativeEncouragementReply({
    nickname: '小舟', feelingId: 'calm', interactionType: 'tap', timeBand: 'morning'
  }, { entries: [], now: NOW }).ok, false)

  const context = { nickname: '小舟', feelingId: 'quiet', interactionType: 'long-press', timeBand: 'evening' }
  const entries = []
  for (let index = 0; index < 4; index += 1) {
    const reply = selectNegativeEncouragementReply(context, { entries, now: NOW })
    assert.equal(reply.ok, true)
    entries.push({ replyId: reply.data.replyId, shownAt: NOW })
  }
  assert.deepEqual(selectNegativeEncouragementReply(context, { entries, now: NOW }), {
    ok: false,
    error: { code: 'NO_COMPATIBLE_NEGATIVE_ENCOURAGEMENT', message: '小舟会继续安静陪在这里。' }
  })
})
```

- [ ] **Step 3: Run both tests and verify missing content/exports fail.**

```bash
node --test tests/content/pet-negative-encouragement-content.test.js tests/domain/pet-feeling-presentation.test.js
```

Expected: FAIL because the content module and selector exports do not exist.

- [ ] **Step 4: Create the eight reviewed local replies.**

Create `miniprogram/content/pet-negative-encouragement-content.js`:

```js
function encouragement(id, feelingIds, text) {
  return Object.freeze({ id, feelingIds: Object.freeze(feelingIds), text })
}

const PET_NEGATIVE_ENCOURAGEMENTS = Object.freeze([
  encouragement('negative-tender-1', ['afraid', 'sad'], '我在这里，陪你慢慢来。'),
  encouragement('negative-tender-2', ['afraid', 'sad'], '这份感受还在也没关系，我陪你待一会儿。'),
  encouragement('negative-tender-3', ['afraid', 'sad'], '不用马上变开心，我想轻轻回应你一下。'),
  encouragement('negative-tender-4', ['afraid', 'sad'], '现在先照顾好这一小会儿就可以。'),
  encouragement('negative-quiet-1', ['tired', 'quiet'], '我们把这一刻放慢一点，我陪你安静待着。'),
  encouragement('negative-quiet-2', ['tired', 'quiet'], '不用多做什么，我在旁边陪着。'),
  encouragement('negative-quiet-3', ['tired', 'quiet'], '想停一停也可以，我们慢慢呼吸。'),
  encouragement('negative-quiet-4', ['tired', 'quiet'], '这一会儿不赶路，我陪你歇一歇。')
])

module.exports = { PET_NEGATIVE_ENCOURAGEMENTS }
```

- [ ] **Step 5: Implement safe context normalization and deterministic unseen selection.**

Extend `miniprogram/domain/pet-feeling-presentation.js` with:

```js
const { normalizePetNickname } = require('./pet-companion')
const { recentReplyIds, unpackReplyHistoryEntry } = require('./pet-reply-history')
const { PET_NEGATIVE_ENCOURAGEMENTS } = require('../content/pet-negative-encouragement-content')

const DIRECT_INTERACTION_TYPES = new Set(['tap', 'long-press', 'stroke', 'item'])
const TIME_BANDS = new Set(['morning', 'evening'])

function normalizeNegativeEncouragementContext(value) {
  const source = value && typeof value === 'object' ? value : {}
  return {
    nickname: normalizePetNickname(source.nickname).data,
    feelingId: NEGATIVE_FEELING_IDS.has(source.feelingId) ? source.feelingId : null,
    interactionType: DIRECT_INTERACTION_TYPES.has(source.interactionType) ? source.interactionType : null,
    timeBand: TIME_BANDS.has(source.timeBand) ? source.timeBand : null
  }
}

function selectNegativeEncouragementReply(context, history = {}) {
  const normalized = normalizeNegativeEncouragementContext(context)
  const failure = {
    ok: false,
    error: {
      code: 'NO_COMPATIBLE_NEGATIVE_ENCOURAGEMENT',
      message: `${normalized.nickname}会继续安静陪在这里。`
    }
  }
  if (!normalized.feelingId || !normalized.interactionType) return failure
  const now = Number.isSafeInteger(history.now) && history.now >= 0 ? history.now : Date.now()
  const seen = recentReplyIds(history.entries, now)
  const selected = PET_NEGATIVE_ENCOURAGEMENTS.find((item) => (
    item.feelingIds.includes(normalized.feelingId) && !seen.has(`pe-${item.id}`)
  ))
  if (!selected) return failure
  return {
    ok: true,
    data: {
      replyId: `pe-${selected.id}`,
      fragmentIds: [selected.id],
      text: `${normalized.nickname}，${selected.text}`
    }
  }
}
```

Export both new functions. Replace the first `pet-reply-history` import rather than declaring it twice.

- [ ] **Step 6: Run content, domain, privacy, and safety tests.**

```bash
node --test tests/content/pet-negative-encouragement-content.test.js tests/domain/pet-feeling-presentation.test.js tests/static/safety-boundaries.test.js
```

Expected: PASS; all reply IDs begin with `pe-`, all contexts contain exactly four fields, and forbidden copy is absent.

- [ ] **Step 7: Commit reviewed encouragement selection.**

```bash
git add miniprogram/content/pet-negative-encouragement-content.js miniprogram/domain/pet-feeling-presentation.js tests/content/pet-negative-encouragement-content.test.js tests/domain/pet-feeling-presentation.test.js
git commit -m "feat: add safe negative feeling encouragements"
```

---

### Task 3: Face-Axis Alignment Without Animation Conflicts

**Files:**

- Modify: `miniprogram/components/pet-avatar/pet-avatar.wxml:33-41`
- Modify: `miniprogram/components/pet-avatar/pet-avatar.wxss:8-49`
- Modify: `tests/static/components.test.js:150-180`

**Interfaces:**

- Consumes: existing `pet-avatar__layer-group--eyes` and `pet-avatar__layer-group--mouth` animation containers.
- Produces: inner `.pet-avatar__feature-offset` wrappers that own only static alignment transforms.
- Preserves: existing component properties, events, layer assets, animation names, and reduced-motion completion behavior.

- [ ] **Step 1: Add failing structural and exact-offset assertions.**

Append a focused test to `tests/static/components.test.js`:

```js
test('pet facial features share the measured watercolor face axis without animation transform conflicts', () => {
  const root = path.resolve(__dirname, '../../miniprogram/components/pet-avatar/pet-avatar')
  const markup = fs.readFileSync(`${root}.wxml`, 'utf8')
  const style = fs.readFileSync(`${root}.wxss`, 'utf8')

  assert.match(markup, /pet-avatar__layer-group--eyes[\s\S]*pet-avatar__feature-offset--eyes[\s\S]*assets\.eyesOpen[\s\S]*assets\.eyesClosed/)
  assert.match(markup, /pet-avatar__layer-group--mouth[\s\S]*pet-avatar__feature-offset--mouth-neutral[\s\S]*assets\.mouthNeutral/)
  assert.match(markup, /pet-avatar__feature-offset--mouth-smile[\s\S]*assets\.mouthSmile/)
  assert.match(markup, /pet-avatar__feature-offset--mouth-concerned[\s\S]*assets\.mouthConcerned/)
  assert.match(style, /\.pet-avatar__feature-offset--eyes\s*\{[^}]*transform:\s*translateX\(4rpx\)/s)
  assert.match(style, /\.pet-avatar__feature-offset--mouth-neutral[^}]*translateX\(1rpx\)/s)
  assert.match(style, /\.pet-avatar__feature-offset--mouth-concerned[^}]*translateX\(1rpx\)/s)
  assert.match(style, /\.pet-avatar__feature-offset--mouth-smile\s*\{[^}]*translateX\(-6rpx\)/s)
  assert.doesNotMatch(style, /pet-avatar--reduced[^}]*pet-avatar__feature-offset/)
})
```

- [ ] **Step 2: Run the component test and verify wrapper assertions fail.**

```bash
node --test tests/static/components.test.js
```

Expected: FAIL because `.pet-avatar__feature-offset--eyes` is missing.

- [ ] **Step 3: Add static offset wrappers inside the animated groups.**

Replace only the eyes and mouth blocks in `pet-avatar.wxml`:

```xml
<view class="pet-avatar__layer-group pet-avatar__layer-group--eyes">
  <view class="pet-avatar__feature-offset pet-avatar__feature-offset--eyes">
    <image class="pet-avatar__layer pet-avatar__layer--eyes-open" src="{{assets.eyesOpen}}" mode="aspectFit" binderror="onAssetError" />
    <image class="pet-avatar__layer pet-avatar__layer--eyes-closed" src="{{assets.eyesClosed}}" mode="aspectFit" binderror="onAssetError" />
  </view>
</view>
<view class="pet-avatar__layer-group pet-avatar__layer-group--mouth">
  <view class="pet-avatar__feature-offset pet-avatar__feature-offset--mouth-neutral">
    <image class="pet-avatar__layer pet-avatar__layer--mouth-neutral" src="{{assets.mouthNeutral}}" mode="aspectFit" binderror="onAssetError" />
  </view>
  <view class="pet-avatar__feature-offset pet-avatar__feature-offset--mouth-smile">
    <image class="pet-avatar__layer pet-avatar__layer--mouth-smile" src="{{assets.mouthSmile}}" mode="aspectFit" binderror="onAssetError" />
  </view>
  <view class="pet-avatar__feature-offset pet-avatar__feature-offset--mouth-concerned">
    <image class="pet-avatar__layer pet-avatar__layer--mouth-concerned" src="{{assets.mouthConcerned}}" mode="aspectFit" binderror="onAssetError" />
  </view>
</view>
```

- [ ] **Step 4: Apply the approved offsets only to the new inner wrappers.**

Add to `pet-avatar.wxss` before expression opacity rules:

```css
.pet-avatar__feature-offset {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.pet-avatar__feature-offset--eyes { transform: translateX(4rpx); }
.pet-avatar__feature-offset--mouth-neutral,
.pet-avatar__feature-offset--mouth-concerned { transform: translateX(1rpx); }
.pet-avatar__feature-offset--mouth-smile { transform: translateX(-6rpx); }
```

Do not add `.pet-avatar__feature-offset` to the existing reduced-motion `transform: none !important` selectors. Motion transforms remain on outer `.pet-avatar__layer-group` elements.

- [ ] **Step 5: Run component and package visual checks.**

```bash
node --test tests/static/components.test.js
npm run verify
```

Expected: PASS; all 14 watercolor layers remain registered, no asset sizes change, one pet renderer remains, and the package budget stays below `1.8 MiB`.

- [ ] **Step 6: Commit face-axis alignment.**

```bash
git add miniprogram/components/pet-avatar/pet-avatar.wxml miniprogram/components/pet-avatar/pet-avatar.wxss tests/static/components.test.js
git commit -m "fix: align watercolor pet facial features"
```

---

### Task 4: Persist and Restore the Feeling-Derived Base Expression

**Files:**

- Modify: `sources/miniprogram/pages/companion/companion.js:1-80,331-650`
- Regenerate: `miniprogram/pages/companion/companion.js`
- Modify: `tests/pages/companion-page.test.js:88-186,430-657`
- Verify: `tests/static/companion-build.test.js`

**Interfaces:**

- Consumes: `deriveFeelingPresentation(feelingId)` from Task 1.
- Produces page data: `baseExpression`, initialized to `neutral` and updated only from a valid selected/saved feeling.
- Produces page helper behavior: every transient failure, dismissal, and completed motion restores `{ motion: 'breathe', expression: baseExpression }`.
- Preserves: current journey feeling storage key and repository methods; no second cached expression is written.

- [ ] **Step 1: Add failing page tests for mapping, reload, and load-order stability.**

Update the existing selection/reopen tests and add:

```js
test('saved feelings restore their exact base expression when the pet home is reopened', async () => {
  for (const [feelingId, expression] of [
    ['afraid', 'concerned'], ['sad', 'concerned'], ['tired', 'quiet'], ['quiet', 'quiet'],
    ['calm', 'soft'], ['reassured', 'soft'], ['stronger', 'happy'], ['okay', 'happy']
  ]) {
    const definition = createCompanionPageDefinition({
      getRepository: () => ({
        getCompanionFeeling: async () => ({ ok: true, data: { feelingId, updatedAt: 1 } })
      })
    })
    const page = {
      data: { ...definition.data },
      setData(patch) { Object.assign(this.data, patch) }
    }
    await definition.loadSavedFeeling.call(page)
    assert.equal(page.data.selectedFeelingId, feelingId)
    assert.equal(page.data.baseExpression, expression)
    assert.equal(page.data.expression, expression)
  }
})

test('missing saved feeling keeps a neutral base instead of treating fallback care as a selection', async () => {
  const definition = createCompanionPageDefinition({
    getRepository: () => ({ getCompanionFeeling: async () => ({ ok: true, data: null }) })
  })
  const page = { data: { ...definition.data }, setData(patch) { Object.assign(this.data, patch) } }
  await definition.loadSavedFeeling.call(page)
  assert.equal(page.data.selectedFeelingId, '')
  assert.equal(page.data.baseExpression, 'neutral')
  assert.equal(page.data.expression, 'neutral')
})

test('task home loading never overwrites a previously restored feeling expression', () => {
  const { definition, page } = interactionPage()
  page.data.selectedFeelingId = 'sad'
  page.data.baseExpression = 'concerned'
  page.data.expression = 'concerned'
  definition.applyPetHomeView.call(page, {
    profile: { nickname: '小舟', reducedMotion: false }, rewards: [], tasks: [{ taskState: 'today' }],
    reply: null, syncPending: false
  })
  assert.equal(page.data.baseExpression, 'concerned')
  assert.equal(page.data.expression, 'concerned')
})
```

- [ ] **Step 2: Add failing restoration and stale-motion tests.**

Append:

```js
test('dismissal, motion completion, and reply failure restore the selected negative base expression', async () => {
  const { page } = interactionPage({
    selectInteractionReply: () => ({
      ok: true, data: { replyId: 'reply-head', fragmentIds: ['fixture'], text: '小舟，我在这里。' }
    }),
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  Object.assign(page.data, { selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned' })

  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'body', itemId: null, direction: null })
  assert.equal(page.data.expression, 'happy')
  page.onDismissReply()
  assert.equal(page.data.expression, 'concerned')

  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
  await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  assert.equal(page.data.expression, 'concerned')
})

test('an old motion completion event cannot overwrite a newer interaction', async () => {
  const { page } = interactionPage({
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  Object.assign(page.data, { selectedFeelingId: 'tired', baseExpression: 'quiet' })
  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
  const oldRun = page.data.motionRun
  page.onDismissReply()
  await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'body', itemId: null, direction: null })
  await page.onPetMotionEnd({ detail: { motionRun: oldRun } })
  assert.equal(page.data.motion, 'smile')
  assert.equal(page.data.expression, 'happy')
})
```

In the existing `an exhausted interaction reply pool calmly resets active and queued interactions` test, configure and assert the restored base explicitly:

```js
Object.assign(page.data, {
  selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned'
})
// After the exhausted selector path:
assert.equal(page.data.motion, 'breathe')
assert.equal(page.data.expression, 'concerned')
assert.equal(page.data.replyVisible, false)
```

Leave neutral expectations only in fixtures with no selected feeling.

- [ ] **Step 3: Run page tests and verify the new base-expression assertions fail.**

```bash
node --test tests/pages/companion-page.test.js
```

Expected: FAIL because `baseExpression` is missing and current exits hard-code `neutral`.

- [ ] **Step 4: Import the presentation domain and add one restoration helper.**

In the readable companion source, import `deriveFeelingPresentation`. Add these helpers inside `createCompanionPageDefinition`:

```js
function activePetInteraction(page) {
  const state = page._petInteractionState
  return Boolean(state && state.phase && state.phase !== 'idle')
}

function restorePetBase(page, patch = {}) {
  page.setData({
    ...patch,
    motion: 'breathe',
    expression: page.data.baseExpression || 'neutral'
  })
}

function applyFeelingPresentation(page, feelingId, care, patch = {}) {
  const presentation = deriveFeelingPresentation(feelingId)
  const next = {
    ...patch,
    selectedFeelingId: feelingId,
    care,
    baseExpression: presentation.expression
  }
  if (!activePetInteraction(page)) next.expression = presentation.expression
  page.setData(next)
  return presentation
}
```

Initialize `selectedFeelingId: ''`, `baseExpression: 'neutral'`, `expression: 'neutral'`, while retaining `care: selectFeeling('quiet').data` only as non-selected fallback guidance.

- [ ] **Step 5: Route feeling load, selection, home load, and every exit through the base expression.**

Implement these exact behaviors in the readable source:

```js
// loadSavedFeeling success
applyFeelingPresentation(this, selected.data.id, selected.data, { saveNotice: '' })

// onFeelingSelect before repository save
const presentation = applyFeelingPresentation(this, result.data.id, result.data, { saveNotice: '' })
this.setData({
  expression: presentation.expression,
  motion: presentation.expression === 'concerned'
    ? 'lower-head'
    : presentation.expression === 'quiet' ? 'curl' : 'look-up'
})

// applyPetHomeView
expression: activePetInteraction(this)
  ? this.data.expression
  : (this.data.baseExpression || 'neutral')
```

Replace hard-coded neutral resets in `resetPetInteractionWithoutReply`, `onPetMotionEnd`, and `onDismissReply` with `restorePetBase`. At the start of `onPetMotionEnd(event)`, ignore an integer `event.detail.motionRun` that differs from `this.data.motionRun`; calls without an event remain supported by existing unit tests.

- [ ] **Step 6: Regenerate runtime and run focused page/build tests.**

```bash
npm run build:companion
node --test tests/pages/companion-page.test.js tests/static/companion-build.test.js tests/domain/pet-feeling-presentation.test.js
```

Expected: PASS; runtime is byte-for-byte generated from the readable authority.

- [ ] **Step 7: Commit base-expression persistence.**

```bash
git add sources/miniprogram/pages/companion/companion.js miniprogram/pages/companion/companion.js tests/pages/companion-page.test.js
git commit -m "fix: persist selected pet feeling expression"
```

---

### Task 5: Third-Interaction Encouragement Integration

**Files:**

- Modify: `sources/miniprogram/pages/companion/companion.js:331-650`
- Regenerate: `miniprogram/pages/companion/companion.js`
- Modify: `tests/pages/companion-page.test.js:312-810`
- Verify: `tests/domain/pet-feeling-presentation.test.js`
- Verify: `tests/content/pet-negative-encouragement-content.test.js`

**Interfaces:**

- Consumes: `shouldShowNegativeEncouragement(value)` and `selectNegativeEncouragementReply(context, history)` from Tasks 1–2.
- Produces session fields: `_successfulPetInteractions` and `_negativeEncouragementShown`, reset when the page becomes visible.
- Produces dependency injection option: `selectEncouragementReply`, defaulting to `selectNegativeEncouragementReply`.
- Preserves: existing serialized reply writes, queue semantics, direct-interaction allowlist, and ordinary reply fallback.

- [ ] **Step 1: Add a failing third-interaction integration test.**

Append to `tests/pages/companion-page.test.js`:

```js
test('the third successful interaction with a negative feeling shows one gentle encouragement', async () => {
  const writes = []
  const ordinary = []
  const encouragement = []
  const { page } = interactionPage({
    now: () => NOW,
    selectInteractionReply: (context) => {
      ordinary.push(context.interactionType)
      return { ok: true, data: { replyId: `ordinary-${ordinary.length}`, fragmentIds: ['fixture'], text: '小舟，我在这里。' } }
    },
    selectEncouragementReply: (context) => {
      encouragement.push(context)
      return { ok: true, data: { replyId: 'pe-negative-tender-1', fragmentIds: ['negative-tender-1'], text: '小舟，我在这里，陪你慢慢来。' } }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async (replyId) => { writes.push(replyId); return { ok: true, data: {} } }
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'sad', baseExpression: 'concerned', expression: 'concerned', canGentleNod: true
  })

  for (const hitZone of ['head', 'body', 'scarf']) {
    await page.handlePetInteraction({ interactionType: 'tap', hitZone, itemId: null, direction: null })
    if (hitZone !== 'scarf') await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  }

  assert.deepEqual(ordinary, ['tap', 'tap'])
  assert.equal(encouragement.length, 1)
  assert.deepEqual(Object.keys(encouragement[0]).sort(), ['feelingId', 'interactionType', 'nickname', 'timeBand'])
  assert.equal(page.data.reply.replyId, 'pe-negative-tender-1')
  assert.equal(page.data.expression, 'soft')
  assert.equal(page.data.motion, 'gentle-nod')
  assert.deepEqual(writes, ['ordinary-1', 'ordinary-2', 'pe-negative-tender-1'])

  await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  assert.equal(page.data.expression, 'concerned')
})
```

- [ ] **Step 2: Add failing once-per-session, cooldown, positive, reduced-motion, and write-failure tests.**

Add these cases using `interactionPage`:

```js
test('negative encouragement is suppressed by session and six-hour history gates', async () => {
  let encouragementSelections = 0
  const recent = { replyId: 'pe-negative-tender-1', shownAt: NOW - 60 * 60 * 1000 }
  const { page } = interactionPage({
    now: () => NOW,
    selectEncouragementReply: () => {
      encouragementSelections += 1
      return { ok: true, data: { replyId: 'pe-negative-tender-2', fragmentIds: ['negative-tender-2'], text: '小舟，我陪你待一会儿。' } }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [recent], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  Object.assign(page.data, { selectedFeelingId: 'afraid', baseExpression: 'concerned' })
  for (let index = 0; index < 4; index += 1) {
    await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
    await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  }
  assert.equal(encouragementSelections, 0)
})

test('positive feelings never request negative encouragement', async () => {
  let encouragementSelections = 0
  const { page } = interactionPage({
    selectEncouragementReply: () => { encouragementSelections += 1; throw new Error('must not run') },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  Object.assign(page.data, { selectedFeelingId: 'okay', baseExpression: 'happy' })
  for (let index = 0; index < 3; index += 1) {
    await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
    await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  }
  assert.equal(encouragementSelections, 0)
})

test('reduced motion keeps encouragement static and restores the base on dismissal', async () => {
  const { page } = interactionPage({
    selectEncouragementReply: () => ({
      ok: true, data: { replyId: 'pe-negative-quiet-1', fragmentIds: ['negative-quiet-1'], text: '小舟，我陪你安静待着。' }
    }),
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: false, error: { code: 'STORAGE_WRITE_FAILED', message: 'write failed' } })
    })
  })
  Object.assign(page.data, {
    selectedFeelingId: 'tired', baseExpression: 'quiet', reducedMotion: true
  })
  for (let index = 0; index < 3; index += 1) {
    await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
    if (index < 2) await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
  }
  assert.equal(page.data.reply.replyId, 'pe-negative-quiet-1')
  assert.equal(page.data.motion, 'breathe')
  assert.equal(page.data.expression, 'soft')
  page.onDismissReply()
  assert.equal(page.data.expression, 'quiet')
  assert.equal(page._negativeEncouragementShown, true)
})
```

Add this distinct once-per-session case with empty history:

```js
test('one visible page session shows at most one negative encouragement', async () => {
  let encouragementSelections = 0
  const { page } = interactionPage({
    selectEncouragementReply: () => {
      encouragementSelections += 1
      return {
        ok: true,
        data: {
          replyId: 'pe-negative-tender-1',
          fragmentIds: ['negative-tender-1'],
          text: '小舟，我在这里，陪你慢慢来。'
        }
      }
    },
    getPetRepository: () => ({
      getDialogueHistory: async () => ({ ok: true, data: { entries: [], snoozedReminders: [] } }),
      recordReply: async () => ({ ok: true, data: {} })
    })
  })
  Object.assign(page.data, { selectedFeelingId: 'sad', baseExpression: 'concerned' })
  for (let index = 0; index < 6; index += 1) {
    await page.handlePetInteraction({ interactionType: 'tap', hitZone: 'head', itemId: null, direction: null })
    await page.onPetMotionEnd({ detail: { motionRun: page.data.motionRun } })
    if (index === 2) assert.equal(page._negativeEncouragementShown, true)
  }
  assert.equal(encouragementSelections, 1)
})
```

- [ ] **Step 3: Run page tests and verify encouragement integration fails.**

```bash
node --test tests/pages/companion-page.test.js
```

Expected: FAIL because `selectEncouragementReply`, session counters, and eligibility selection are not wired into the page.

- [ ] **Step 4: Add the injectable selector and session reset.**

In `createCompanionPageDefinition`, import the two domain functions and define:

```js
const selectEncouragementReply = typeof options.selectEncouragementReply === 'function'
  ? options.selectEncouragementReply
  : selectNegativeEncouragementReply

function resetEncouragementSession(page) {
  page._successfulPetInteractions = 0
  page._negativeEncouragementShown = false
}

function encouragementReaction(page) {
  if (page.data.reducedMotion) return { motion: 'breathe', expression: 'soft' }
  if (page.data.canGentleNod) return { motion: 'gentle-nod', expression: 'soft' }
  if (page.data.welcomeUnlocked) return { motion: 'welcome', expression: 'soft' }
  return { motion: 'breathe', expression: 'soft' }
}
```

Call `resetEncouragementSession(this)` at the start of `onShow()`. Do not persist either counter and do not add a storage key.

- [ ] **Step 5: Choose encouragement before ordinary reply on the third successful interaction.**

Inside the existing interaction branch of `showReply`, after one successful history read and context normalization:

```js
const proposedCount = (Number.isSafeInteger(page._successfulPetInteractions)
  ? page._successfulPetInteractions : 0) + 1
const encouragementContext = {
  nickname: page.data.nickname,
  feelingId: page.data.selectedFeelingId,
  interactionType: context.interactionType,
  timeBand: timeBand(now())
}
const encouragementEligible = shouldShowNegativeEncouragement({
  feelingId: page.data.selectedFeelingId,
  successfulInteractionCount: proposedCount,
  sessionShown: page._negativeEncouragementShown === true,
  dialogueHistory: history.data,
  now: now()
})
const encouragementResult = encouragementEligible
  ? selectEncouragementReply(encouragementContext, { entries: history.data.entries, now: now() })
  : null
const ordinaryResult = encouragementResult && encouragementResult.ok
  ? null
  : selectInteractionReply(context, { entries: history.data.entries, now: now() })
const result = encouragementResult && encouragementResult.ok ? encouragementResult : ordinaryResult
const isEncouragement = Boolean(encouragementResult && encouragementResult.ok)
```

Keep the existing selector `try/catch` boundary around both calls. Only after `result.ok`:

```js
page._successfulPetInteractions = proposedCount
if (isEncouragement) page._negativeEncouragementShown = true
page.setData({
  reply: result.data,
  replyVisible: true,
  ...(isEncouragement ? encouragementReaction(page) : petReaction(interaction)),
  motionRun: nextPetMotionRun(page)
})
```

Use the existing serialized `recordReply(result.data.replyId)` path for either reply type. A write failure must not clear `_negativeEncouragementShown` in the current session. If eligibility or encouragement selection fails, ordinary reply selection remains the fallback and the page remains usable.

- [ ] **Step 6: Regenerate runtime and run focused integration tests.**

```bash
npm run build:companion
node --test tests/pages/companion-page.test.js tests/domain/pet-feeling-presentation.test.js tests/content/pet-negative-encouragement-content.test.js tests/static/companion-build.test.js
```

Expected: PASS; third interaction shows encouragement only for negative feelings, history/write failures remain non-blocking, and generated runtime matches source.

- [ ] **Step 7: Run the no-timer and privacy audits before committing.**

```bash
rg -n "setInterval|setTimeout|requestAnimationFrame|createInnerAudioContext|canvas|\.gif" miniprogram/domain/pet-feeling-presentation.js miniprogram/content/pet-negative-encouragement-content.js sources/miniprogram/pages/companion/companion.js
rg -n "note|labelSnapshot|dose|result|treatmentPlan|wechatNickname|phone" miniprogram/domain/pet-feeling-presentation.js miniprogram/content/pet-negative-encouragement-content.js
```

Expected: both commands produce no runtime matches.

- [ ] **Step 8: Commit page encouragement integration.**

```bash
git add sources/miniprogram/pages/companion/companion.js miniprogram/pages/companion/companion.js tests/pages/companion-page.test.js
git commit -m "feat: encourage negative feelings after pet interaction"
```

---

### Task 6: Full Verification, Developer Tools Auto-Preview, and iOS Acceptance

**Files:**

- Verify only: all changed code and tests from Tasks 1–5.
- No release screenshot is replaced until the iOS result is visually accepted.

**Interfaces:**

- Consumes: the feature branch HEAD produced by Tasks 1–5.
- Produces: automated test/package evidence, a successful Developer Tools `auto-preview`, and an iOS acceptance result reported with the exact feature commit.

- [ ] **Step 1: Confirm generated runtime and working-tree scope.**

```bash
npm run build:companion
git diff --exit-code -- miniprogram/pages/companion/companion.js
git status --short
git log -6 --oneline
```

Expected: build creates no new runtime diff, and status contains no uncommitted product changes.

- [ ] **Step 2: Run the focused behavior and visual suites.**

```bash
node --test tests/domain/pet-feeling-presentation.test.js tests/content/pet-negative-encouragement-content.test.js tests/pages/companion-page.test.js tests/static/components.test.js tests/static/companion-build.test.js tests/static/safety-boundaries.test.js
```

Expected: PASS for mapping, six-hour boundary, seven-day dedupe, privacy allowlist, face offsets, page restoration, third-interaction encouragement, reduced motion, and deterministic build.

- [ ] **Step 3: Run the complete automated suite and release verifier.**

```bash
npm test
npm run verify
du -sk miniprogram
git diff --check
```

Expected: all Node tests pass; verifier reports one pet renderer, valid transparent assets, no privacy violations, and a main package below `1.8 MiB`.

- [ ] **Step 4: Audit product source for forbidden implementation shortcuts and private context.**

```bash
rg -n "setInterval|setTimeout|requestAnimationFrame|createInnerAudioContext|canvas|\.gif|fetch\(|wx\.request" miniprogram/domain/pet-feeling-presentation.js miniprogram/content/pet-negative-encouragement-content.js miniprogram/components/pet-avatar sources/miniprogram/pages/companion/companion.js
rg -n "note|labelSnapshot|dose|result|treatmentPlan|wechatNickname|phone" miniprogram/domain/pet-feeling-presentation.js miniprogram/content/pet-negative-encouragement-content.js
rg -n "振作|别难过|必须开心|必须坚持|一定会好|保证治愈|做得不够|输|赢" miniprogram/content/pet-negative-encouragement-content.js
```

Expected: all three commands return no matches in product code.

- [ ] **Step 5: Launch the feature worktree with the known-good iOS auto-preview path.**

```bash
preview_dir="$(mktemp -d /tmp/canoe-pet-preview.XXXXXX)"
/Applications/wechatwebdevtools.app/Contents/MacOS/cli islogin
/Applications/wechatwebdevtools.app/Contents/MacOS/cli auto-preview \
  --project /Users/xietian/Documents/个人/canoe/.worktrees/electronic-pet-v1-1 \
  --info-output "$preview_dir/info.json" \
  --lang zh
```

Expected: `islogin` reports the active Developer Tools session and `auto-preview` ends with `✔ auto-preview` for AppID `wxb5e471c1eba2d869`. Do not substitute the ordinary preview QR path that previously produced “该小程序处于测试状态”.

- [ ] **Step 6: Complete the iOS visual and behavior matrix.**

On the bound administrator iPhone, verify in this order:

1. neutral face after clearing/no saved feeling: eyes, cheeks, and neutral mouth share one axis;
2. `sad`: concerned mouth appears centered and survives dismissing a reply;
3. reopen pet home: `sad` still maps to `concerned`;
4. `tired`: closed eyes and quiet mouth remain centered;
5. `calm`/`reassured`: soft expression persists after one pet motion;
6. `stronger`/`okay`: smile mouth is centered rather than shifted right;
7. with `sad`, first two successful touches show ordinary replies and the third shows one gentle encouragement;
8. closing/completing encouragement restores `concerned`, not `neutral` or permanent `happy`;
9. interactions four through six do not show a second encouragement in the same visible session;
10. reduced-motion mode shows a static soft encouragement and returns to the saved base on dismissal;
11. standard, large, and extra-large text do not clip the reply or safety-help region;
12. task loading, vertical scrolling, long press, stroke, visible controls, and unlocked-item interaction still work.

- [ ] **Step 7: Perform required completion review and re-run verification after fixes.**

Invoke `superpowers:requesting-code-review` against the design spec and this implementation plan. Resolve every confirmed finding with a failing test first, then invoke `superpowers:verification-before-completion` and re-run:

```bash
npm test
npm run verify
git diff --check
git status --short --branch
git log -1 --oneline
git rev-list --left-right --count main...HEAD
```

Expected: all checks pass, the feature worktree is clean, and the exact feature HEAD plus ahead/behind counts are available for handoff.

- [ ] **Step 8: Stop before integration and report evidence.**

Report the focused/full test counts, verifier/package output, `auto-preview` result, iOS matrix result, exact feature commit, clean status, and `main...HEAD` counts. Do not merge, push, upload, or submit review without a new explicit request.
