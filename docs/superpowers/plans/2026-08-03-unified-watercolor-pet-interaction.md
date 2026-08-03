# Unified Watercolor Pet Interaction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the geometric prototype pet with one reusable layered watercolor character and add calm, accessible pet-body interactions in the pet home plus an in-place first response on the journey page.

**Architecture:** Keep the current local pet profile/progress/history stores unchanged. Add a pure interaction domain for gesture classification, sanitized context, reply selection, and the single-active/last-queued state machine. Rebuild `pet-avatar` as the only runtime renderer using aligned transparent PNG layers; pages provide structured context and persist only selected reply IDs through the existing pet repository.

**Tech Stack:** WeChat Mini Program JavaScript/WXML/WXSS, transparent PNG assets, Node.js `node:test`, existing local repositories, `scripts/verify-miniprogram.js`, WeChat Developer Tools, iPhone real-device testing.

## Global Constraints

- Work only on `codex/electronic-pet-v1-1` in `/Users/xietian/Documents/个人/canoe/.worktrees/electronic-pet-v1-1` until the user explicitly authorizes integration into `main`.
- Follow TDD for every logic or behavior change: add the focused failing test, run it and observe the expected failure, implement the minimum behavior, rerun the focused test, then run the neighboring suite.
- Use the `imagegen` skill for new or edited pet raster assets. Inspect the existing `companion-neutral.png` and `companion-reassured.png` references before generating. Do not use Python as a substitute for visual asset editing.
- Never pass record notes, project/medicine/examination names, doses, results, treatment plans, WeChat profile data, or inferred feelings into pet interaction context.
- Do not add AI chat, free text, audio, TTS, GIF, video, Canvas animation, Lottie, or background JavaScript timers.
- Keep every visible equivalent interaction target at least `88rpx`; gestures must not be the only input path.
- Keep the main package below `1.8 MiB`, every PNG below `300 KiB`, and the verified visual asset set below `900 KiB`.
- Preserve unrelated user changes. Use `apply_patch` for source edits and non-interactive Git commands.

## File and Responsibility Map

| File | Responsibility after this change |
|---|---|
| `miniprogram/domain/pet-companion.js` | Existing task/reward and four-guided-intent reply behavior; no gesture state added here. |
| `miniprogram/domain/pet-interaction.js` | Pure gesture thresholds, semantic interaction validation, context sanitization, interaction state machine, and interaction reply selection. |
| `miniprogram/content/pet-interaction-content.js` | 50–70 reviewed fragments for body zones, quiet/stroke/item interactions, and journey-stage responses. |
| `miniprogram/components/pet-avatar/pet-avatar-assets.js` | Immutable layer/fallback asset manifest shared by component logic and tests. |
| `miniprogram/components/pet-avatar/*` | The only runtime layered pet renderer, touch recognition adapter, motion classes, fallback behavior, and semantic events. |
| `miniprogram/pages/companion/*` | Full pet-home interactions, accessible equivalent buttons, reply orchestration, and unlockable items. |
| `miniprogram/pages/journey/*` | First tap responds in place; explicit CTA opens the pet home. |
| `miniprogram/pages/treatment-calendar/*` | Small unified pet renderer for next-task and record-saved feedback; no body gestures. |
| `scripts/verify-miniprogram.js` | Layer asset alpha/dimension/size validation and package budgets. |
| `tests/domain/pet-interaction.test.js` | Gesture boundaries, state machine, privacy sanitization, and seven-day dedupe. |
| `tests/content/pet-interaction-content.test.js` | Fragment count/schema/safety/coverage. |
| `tests/static/components.test.js` | Layer manifest, one-component usage, motion limits, no timers, and asset validation. |
| Existing page test files | User-observable integration behavior and failure isolation. |

---

## Task 1: Build the Pure Pet Interaction Domain

**Files:**

- Create: `miniprogram/domain/pet-interaction.js`
- Create: `tests/domain/pet-interaction.test.js`

**Interfaces:**

```js
classifyPetGesture({ durationMs, deltaXRpx, deltaYRpx })
normalizePetInteraction(value)
normalizePetInteractionContext(value)
createPetInteractionState()
queuePetInteraction(state, interaction)
markPetReplyShown(state)
completePetMotion(state)
dismissPetInteraction(state)
selectPetInteractionReply(context, history)
```

The normalized semantic interaction has this exact shape:

```js
{
  interactionType: 'tap' | 'long-press' | 'stroke' | 'item' | 'journey-tap',
  hitZone: 'head' | 'body' | 'scarf' | null,
  itemId: 'leaf-plant' | 'warm-lamp' | 'moon-cushion' | 'scarf-pin' | null,
  direction: 'left' | 'right' | null
}
```

- [ ] **Step 1: Write failing gesture boundary and semantic normalization tests.**

Add cases that assert:

```js
assert.deepEqual(classifyPetGesture({ durationMs: 600, deltaXRpx: 12, deltaYRpx: 12 }), {
  interactionType: 'long-press', hitZone: 'body', itemId: null, direction: null
})
assert.deepEqual(classifyPetGesture({ durationMs: 120, deltaXRpx: 24, deltaYRpx: 24 }), {
  interactionType: 'stroke', hitZone: 'body', itemId: null, direction: 'right'
})
assert.equal(classifyPetGesture({ durationMs: 500, deltaXRpx: 20, deltaYRpx: 30 }), null)
assert.equal(classifyPetGesture({ durationMs: 1100, deltaXRpx: 50, deltaYRpx: 0 }), null)
assert.equal(classifyPetGesture({ durationMs: 200, deltaXRpx: 121, deltaYRpx: 0 }), null)
```

Also test valid head/body/scarf taps, all four item IDs, and rejection of unknown zones/items.

- [ ] **Step 2: Run the new test and confirm the expected module-not-found failure.**

Run:

```bash
node --test tests/domain/pet-interaction.test.js
```

Expected: `Cannot find module '../../miniprogram/domain/pet-interaction'`.

- [ ] **Step 3: Implement thresholds, exact-shape normalization, and privacy-safe context.**

Use fixed constants:

```js
const LONG_PRESS_MIN_MS = 600
const LONG_PRESS_MAX_MOVE_RPX = 12
const STROKE_MIN_MS = 120
const STROKE_MAX_MS = 1000
const STROKE_MIN_X_RPX = 24
const STROKE_MAX_X_RPX = 120
const STROKE_MAX_Y_RPX = 24
```

`normalizePetInteractionContext` must return only:

```js
{
  nickname,
  interactionType,
  hitZone,
  itemId,
  stageId,
  taskState,
  feelingId,
  timeBand,
  recordCount
}
```

Unknown or forbidden input keys must be discarded rather than copied.

- [ ] **Step 4: Add failing state-machine tests.**

Cover this transition contract:

```js
const idle = createPetInteractionState()
const first = queuePetInteraction(idle, headTap)
assert.equal(first.phase, 'reacting')
assert.equal(first.active.hitZone, 'head')

const queued = queuePetInteraction(first, scarfTap)
assert.equal(queued.active.hitZone, 'head')
assert.equal(queued.queued.hitZone, 'scarf')

const next = completePetMotion(queued)
assert.equal(next.phase, 'reacting')
assert.equal(next.active.hitZone, 'scarf')
assert.equal(next.queued, null)
```

Also assert that a third input replaces the queued input, `markPetReplyShown` enters `replying`, long-press completion enters `quiet`, and dismiss returns a clean idle state.

- [ ] **Step 5: Implement the immutable state machine and rerun the focused tests.**

The state object is always:

```js
{ phase: 'idle' | 'reacting' | 'replying' | 'quiet', active: object | null, queued: object | null }
```

Do not mutate caller-owned state or interactions.

Run:

```bash
node --test tests/domain/pet-interaction.test.js
```

Expected: gesture, normalization, privacy, and state-machine tests pass; reply-selection tests added in Task 2 may still be absent.

- [ ] **Step 6: Commit the pure domain slice.**

```bash
git add miniprogram/domain/pet-interaction.js tests/domain/pet-interaction.test.js
git commit -m "feat: add pet interaction domain"
```

---

## Task 2: Add Reviewed Interaction Replies and Seven-Day Dedupe

**Files:**

- Create: `miniprogram/content/pet-interaction-content.js`
- Modify: `miniprogram/domain/pet-interaction.js`
- Modify: `tests/domain/pet-interaction.test.js`
- Create: `tests/content/pet-interaction-content.test.js`

**Content contract:** each frozen fragment is exactly:

```js
{ id: 'interaction-head-1', scope: 'interaction', contextId: 'tap-head', text: '我抬起头看到你了。' }
```

Use 56–64 total fragments with these minimums:

- 6 each for head tap, body tap, scarf tap, long press, and stroke;
- 4 each for leaf plant, warm lamp, moon cushion, and scarf pin;
- at least 1 for each of the 8 treatment stages in journey mode;
- 8 generic calm fallbacks.

- [ ] **Step 1: Write the content schema, coverage, and safety tests first.**

Assert that the library:

```js
assert.ok(PET_INTERACTION_FRAGMENTS.length >= 50)
assert.ok(PET_INTERACTION_FRAGMENTS.length <= 70)
assert.equal(new Set(PET_INTERACTION_FRAGMENTS.map((item) => item.id)).size, PET_INTERACTION_FRAGMENTS.length)
```

Every item must be frozen, contain only `id`, `scope`, `contextId`, `text`, and have non-empty text. Require coverage for each interaction/item/stage. Reject content matching:

```js
/保证|治愈|一定会好|必须坚持|不能放弃|听医生的就行|做得不够|输|赢|药名|剂量|检查结果/
```

- [ ] **Step 2: Run the content test and confirm the missing-module failure.**

```bash
node --test tests/content/pet-interaction-content.test.js
```

Expected: module-not-found failure for `pet-interaction-content`.

- [ ] **Step 3: Implement 56–64 concise, human-reviewed fragments.**

Use neutral present-tense language. A reply may acknowledge attention, quiet, touch, the visible item, or the selected stage, but may not interpret symptoms or treatment efficacy.

- [ ] **Step 4: Add failing selection and privacy tests to the domain suite.**

Assert:

- the reply begins with the normalized local nickname;
- at most two compatible fragments are combined;
- a full `replyId` shown less than seven days ago is skipped;
- an entry exactly seven days old is eligible again;
- when all compatible complete replies are exhausted, the selector returns `NO_COMPATIBLE_PET_INTERACTION_REPLY` and no mismatched text;
- passing `note`, `labelSnapshot`, `dose`, `result`, `treatmentPlan`, `wechatNickname`, and `phone` cannot change normalized context or appear in output.

- [ ] **Step 5: Implement deterministic selection in `pet-interaction.js`.**

Use the same local-history format already accepted by `recordReply`:

```js
{ entries: Array<{ replyId, shownAt }>, now }
```

Generate repository-compatible IDs using only letters, numbers, `_`, and `-`, with a `pi-` prefix and total length below 240 characters. Use a stable hash of normalized structured fields, never raw page content. Quiet interactions use one fragment; other interactions combine at most two compatible fragments.

- [ ] **Step 6: Run the focused content/domain tests.**

```bash
node --test tests/content/pet-interaction-content.test.js tests/domain/pet-interaction.test.js tests/repositories/local-pet-repository.test.js
```

Expected: all pass, including existing packed reply-history behavior.

- [ ] **Step 7: Commit the content slice.**

```bash
git add miniprogram/content/pet-interaction-content.js miniprogram/domain/pet-interaction.js tests/content/pet-interaction-content.test.js tests/domain/pet-interaction.test.js
git commit -m "feat: add safe pet interaction replies"
```

---

## Task 3: Create and Validate the Unified Watercolor Layer Set

**Files:**

- Create: `miniprogram/assets/pet/avatar-v2/pet-body.png`
- Create: `miniprogram/assets/pet/avatar-v2/pet-head.png`
- Create: `miniprogram/assets/pet/avatar-v2/pet-ear-left.png`
- Create: `miniprogram/assets/pet/avatar-v2/pet-ear-right.png`
- Create: `miniprogram/assets/pet/avatar-v2/pet-arm-left.png`
- Create: `miniprogram/assets/pet/avatar-v2/pet-arm-right.png`
- Create: `miniprogram/assets/pet/avatar-v2/pet-eyes-open.png`
- Create: `miniprogram/assets/pet/avatar-v2/pet-eyes-closed.png`
- Create: `miniprogram/assets/pet/avatar-v2/pet-mouth-neutral.png`
- Create: `miniprogram/assets/pet/avatar-v2/pet-mouth-smile.png`
- Create: `miniprogram/assets/pet/avatar-v2/pet-mouth-concerned.png`
- Create: `miniprogram/assets/pet/avatar-v2/pet-cheeks.png`
- Create: `miniprogram/assets/pet/avatar-v2/pet-scarf.png`
- Create: `miniprogram/assets/pet/avatar-v2/pet-static-fallback.png`
- Create: `miniprogram/components/pet-avatar/pet-avatar-assets.js`
- Modify: `scripts/verify-miniprogram.js`
- Modify: `tests/static/components.test.js`

All layer PNGs use the same `320x320` transparent canvas and registration origin. The fallback is the fully assembled neutral character on the same canvas.

- [ ] **Step 1: Add failing manifest and verifier tests.**

Define the expected manifest in the test:

```js
const REQUIRED_PET_LAYERS = [
  'body', 'head', 'earLeft', 'earRight', 'armLeft', 'armRight',
  'eyesOpen', 'eyesClosed', 'mouthNeutral', 'mouthSmile',
  'mouthConcerned', 'cheeks', 'scarf', 'fallback'
]
```

Assert every key maps to `/assets/pet/avatar-v2/*.png`, all files are present in `verifyVisualAssets`, use alpha, are no larger than `320x320`, have transparent corners, and are below `300 KiB`. Replace the brittle `result.assets.length === 15` assertion with required-subset assertions.

- [ ] **Step 2: Run the static test and confirm missing manifest/assets failures.**

```bash
node --test tests/static/components.test.js
```

Expected: missing `pet-avatar-assets` module or missing `avatar-v2` asset failures.

- [ ] **Step 3: Use the imagegen skill to generate the coherent aligned layers.**

First inspect:

- `miniprogram/assets/companion/companion-neutral.png`
- `miniprogram/assets/companion/companion-reassured.png`

Generate the same recognizable character: cream watercolor fur, two green leaf ears, small facial proportions, short arms/feet, purple scarf, soft transparent edges. Keep lighting, outline, palette, canvas registration, and scale identical across every layer. Do not generate text, background, shadow baked into body layers, extra limbs, or a new species/character.

- [ ] **Step 4: Visually inspect the assembled neutral, happy, concerned, and closed-eye states.**

Render or inspect the actual component-sized composites at 320px and at approximately 136rpx-equivalent scale. Reject any set where layer seams, eye jumps, scarf offsets, or character identity changes are visible. This is a visual approval checkpoint before page integration.

- [ ] **Step 5: Implement and freeze the asset manifest.**

```js
const PET_LAYER_ASSETS = Object.freeze({
  body: '/assets/pet/avatar-v2/pet-body.png',
  head: '/assets/pet/avatar-v2/pet-head.png',
  earLeft: '/assets/pet/avatar-v2/pet-ear-left.png',
  earRight: '/assets/pet/avatar-v2/pet-ear-right.png',
  armLeft: '/assets/pet/avatar-v2/pet-arm-left.png',
  armRight: '/assets/pet/avatar-v2/pet-arm-right.png',
  eyesOpen: '/assets/pet/avatar-v2/pet-eyes-open.png',
  eyesClosed: '/assets/pet/avatar-v2/pet-eyes-closed.png',
  mouthNeutral: '/assets/pet/avatar-v2/pet-mouth-neutral.png',
  mouthSmile: '/assets/pet/avatar-v2/pet-mouth-smile.png',
  mouthConcerned: '/assets/pet/avatar-v2/pet-mouth-concerned.png',
  cheeks: '/assets/pet/avatar-v2/pet-cheeks.png',
  scarf: '/assets/pet/avatar-v2/pet-scarf.png',
  fallback: '/assets/pet/avatar-v2/pet-static-fallback.png'
})
```

- [ ] **Step 6: Update `verifyVisualAssets` and run asset/package checks.**

Keep the four existing unlockable item assets. Add every `avatar-v2` file to expectations. Do not loosen `MAX_ASSET_BYTES`, the transparent-corner rule, or the `900 KiB` total.

Run:

```bash
node --test tests/static/components.test.js
npm run verify
du -sk miniprogram
```

Expected: static and release verification pass; the package remains below the existing main-package budget.

- [ ] **Step 7: Commit the approved visual set and verifier.**

```bash
git add miniprogram/assets/pet/avatar-v2 miniprogram/components/pet-avatar/pet-avatar-assets.js scripts/verify-miniprogram.js tests/static/components.test.js
git commit -m "feat: add unified watercolor pet layers"
```

---

## Task 4: Rebuild `pet-avatar` as the Single Layered Interactive Component

**Files:**

- Modify: `miniprogram/components/pet-avatar/pet-avatar.js`
- Modify: `miniprogram/components/pet-avatar/pet-avatar.wxml`
- Modify: `miniprogram/components/pet-avatar/pet-avatar.wxss`
- Modify: `miniprogram/components/pet-avatar/pet-avatar.json`
- Modify: `tests/static/components.test.js`
- Modify: `tests/domain/pet-interaction.test.js`

**Public component API:**

```js
properties: {
  nickname: String,
  size: String,                 // 'small' | 'medium' | 'large'
  expression: String,
  motion: String,
  reducedMotion: Boolean,
  interactive: Boolean,
  interactionMode: String,      // 'home' | 'journey' | 'status'
  unlockedItems: Array
}
events: ['interact', 'motionend', 'openhome']
```

- [ ] **Step 1: Add failing component-structure and API tests.**

Assert:

- WXML renders `<image>` layers from `PET_LAYER_ASSETS`, not CSS body/leaf/face shapes;
- every avatar use has a static fallback controlled by an asset-error flag;
- the old `.pet-avatar__body` gradient and CSS-drawn eye/mouth selectors are absent;
- component properties match the public API and normalize invalid size/mode/expression/motion values;
- WXML uses `bindtouchstart`, `bindtouchmove`, `bindtouchend`, and never `catchtouchmove`;
- no `setTimeout`, `setInterval`, `requestAnimationFrame`, GIF, Canvas, or audio API exists;
- reduced-motion selectors remove transforms and repeated motion.

- [ ] **Step 2: Run focused tests and confirm they fail against the geometric component.**

```bash
node --test tests/static/components.test.js tests/domain/pet-interaction.test.js
```

Expected: failures for image layers, new properties/events, and touch bindings.

- [ ] **Step 3: Replace geometric WXML with registered image layers and hit zones.**

Use one relative `320x320` stage. Layer images are `position:absolute; inset:0; width:100%; height:100%`. Place semantic hit-zone views above artwork only when `interactive` is true:

```xml
<view class="pet-avatar__hit-zone pet-avatar__hit-zone--head" data-zone="head" bindtap="onZoneTap" />
<view class="pet-avatar__hit-zone pet-avatar__hit-zone--body" data-zone="body" bindtap="onZoneTap" />
<view class="pet-avatar__hit-zone pet-avatar__hit-zone--scarf" data-zone="scarf" bindtap="onZoneTap" />
```

The outer body touch surface receives ordinary `bindtouch*` for long-press/stroke classification. Item images emit `item` interactions and stop at their own semantic handler without exposing project data.

- [ ] **Step 4: Implement the touch adapter without timers or scroll capture.**

At component attach time, obtain `windowWidth` through `wx.getWindowInfo()` when available and calculate `rpxPerPx = 750 / windowWidth`; default safely to `2` outside WeChat. Record only touch start time and coordinates. On move, update deltas; once vertical motion exceeds `24rpx`, mark the candidate cancelled. On touch end, pass duration and converted deltas to `classifyPetGesture`.

Emit normalized details only:

```js
this.triggerEvent('interact', normalizedInteraction)
```

Guard the tap following a recognized long-press/stroke so one gesture produces one semantic event.

- [ ] **Step 5: Map expressions and motions to image visibility and low-amplitude transforms.**

Keep the existing twelve public motion names for compatibility. Animate head/ears/arms/scarf groups with no translation over `8rpx` and no rotation over `6deg`. Use `animationend` on the finite reaction layer to emit `motionend`. `breathe` may remain a slow CSS loop; no JS loop may drive it. In reduced-motion mode, use static eye/mouth swaps and an optional very slow opacity-only breath.

- [ ] **Step 6: Implement same-character fallback.**

Every layer `binderror` sets `assetFailed: true`; WXML then hides all layers and displays only `PET_LAYER_ASSETS.fallback`. Fallback failure leaves descriptive text/ARIA semantics but must not revive the oval CSS pet.

- [ ] **Step 7: Run component/domain tests and release verification.**

```bash
node --test tests/static/components.test.js tests/domain/pet-interaction.test.js
npm run verify
```

Expected: all pass, no timers, no geometric body implementation, all assets valid.

- [ ] **Step 8: Commit the component rebuild.**

```bash
git add miniprogram/components/pet-avatar tests/static/components.test.js tests/domain/pet-interaction.test.js
git commit -m "feat: rebuild pet avatar as layered watercolor component"
```

---

## Task 5: Add Full Pet-Home Interaction with Accessible Alternatives

**Files:**

- Modify: `miniprogram/pages/companion/companion.js`
- Modify: `miniprogram/pages/companion/companion.wxml`
- Modify: `miniprogram/pages/companion/companion.wxss`
- Modify: `miniprogram/pages/companion/companion.json`
- Modify: `tests/pages/companion-page.test.js`

- [ ] **Step 1: Add failing page tests for semantic pet interactions.**

Create a page fixture with local profile/history/progress and assert:

- `onPetInteract({ detail: headTap })` selects a safe reply, sets a head-response motion/expression, and records exactly one `replyId`;
- body, scarf, long-press, stroke, and every unlocked item map to their own normalized contexts;
- locked item interactions are ignored;
- a history write failure keeps the visible reply and never changes task/progress data;
- rapid inputs preserve only the last queued interaction;
- `onPetMotionEnd` consumes the queued input or returns to idle;
- visible buttons call the same `handlePetInteraction` path as gestures.

- [ ] **Step 2: Add failing markup/accessibility tests.**

Require the large component binding:

```xml
<pet-avatar
  size="large"
  interactive="{{true}}"
  interaction-mode="home"
  unlocked-items="{{unlockedItems}}"
  bind:interact="onPetInteract"
  bind:motionend="onPetMotionEnd"
/>
```

Require visible `摸摸{{nickname}}` and `陪我坐会儿` buttons with minimum `88rpx` height. Require a one-time, dismissible local gesture hint. Reply text must wrap at standard/large/extra-large font settings.

- [ ] **Step 3: Run the companion suite and confirm the new behavior fails.**

```bash
node --test tests/pages/companion-page.test.js
```

Expected: missing handlers/data/bindings and interaction assertions fail while existing task/growth tests remain passing.

- [ ] **Step 4: Derive the component props from existing rewards.**

On load, create:

```js
unlockedItems = rewards
  .filter((reward) => reward.unlocked && ['decoration', 'wearable'].includes(reward.kind))
  .map((reward) => reward.id)
```

Continue passing nickname and reduced-motion from `PetProfileV1`. Do not create a second visual state or store.

- [ ] **Step 5: Implement the page interaction coordinator.**

`handlePetInteraction(interaction)` must:

1. normalize the semantic event;
2. queue it through the pure state machine;
3. build sanitized context from nickname, selected structured state, current stage/task/time/count only;
4. select a reply using existing dialogue history;
5. set the finite motion/expression and reply;
6. persist the `replyId` through `recordReply` without rolling back UI on failure.

Use a single in-flight promise guard so duplicate component events do not write twice. Long-press enters quiet mode and keeps its reply until dismissed or replaced.

- [ ] **Step 6: Add the visible equivalent controls and first-use hint.**

The controls dispatch:

```js
摸摸宠物 -> { interactionType: 'stroke', hitZone: 'body', itemId: null, direction: 'right' }
陪我坐会儿 -> { interactionType: 'long-press', hitZone: 'body', itemId: null, direction: null }
```

Store only a local boolean such as `canoe:v1:pet-interaction-hint-seen`; add it to all-local-data clearing and verification. This new preference is not pet profile/progress/history and contains no health data.

- [ ] **Step 7: Preserve existing four task-first intents and page safety copy.**

Do not replace “看看今天安排 / 记录刚刚发生的事 / 说说现在的感受 / 只想安静一下.” The new pet-body controls supplement those task-first actions.

- [ ] **Step 8: Run companion, clear-data, repository, and static suites.**

```bash
node --test tests/pages/companion-page.test.js tests/services/local-data-clear.test.js tests/repositories/local-pet-repository.test.js tests/static/safety-boundaries.test.js
```

Expected: all existing task/growth/privacy behavior and all new interaction behavior pass.

- [ ] **Step 9: Commit the pet-home integration.**

```bash
git add miniprogram/pages/companion miniprogram/services/local-data-clear.js tests/pages/companion-page.test.js tests/services/local-data-clear.test.js tests/static/safety-boundaries.test.js
git commit -m "feat: add accessible pet home interactions"
```

---

## Task 6: Replace Journey Mascot Navigation with In-Place Response

**Files:**

- Modify: `miniprogram/pages/journey/journey.js`
- Modify: `miniprogram/pages/journey/journey.wxml`
- Modify: `miniprogram/pages/journey/journey.wxss`
- Modify: `miniprogram/pages/journey/journey.json`
- Modify: `tests/pages/journey-page.test.js`
- Modify: `tests/static/journey-pages.test.js`

- [ ] **Step 1: Replace old asset-path expectations with failing unified-component expectations.**

Update controller expectations so `companion` carries only structured visual state:

```js
{
  feelingId: 'sad',
  expression: 'concerned',
  motion: 'lower-head',
  copy: '难过也有人陪',
  nickname: '小舟',
  reducedMotion: false,
  petPrompt: false
}
```

Do not retain `assetPath` or `motionProfile` in journey view data after migration.

- [ ] **Step 2: Add failing interaction tests.**

Assert the first journey tap in a page session:

- does not navigate;
- changes motion/expression in place;
- selects one stage-compatible `journey-tap` response without notes/labels;
- displays a “去小屋看看” CTA;
- records one reply ID when available.

Assert subsequent taps in the same session do not create repeated proactive prompts, and only `onOpenCompanion` navigates to `/pages/companion/companion`.

- [ ] **Step 3: Run journey tests and observe expected failures.**

```bash
node --test tests/pages/journey-page.test.js tests/static/journey-pages.test.js
```

Expected: old direct-image/direct-navigation behavior violates new assertions.

- [ ] **Step 4: Register and render the medium `pet-avatar`.**

Add `pet-avatar` to `journey.json`. Replace the old `<image src="{{companion.assetPath}}">` with:

```xml
<pet-avatar
  nickname="{{companion.nickname}}"
  size="medium"
  expression="{{companion.expression}}"
  motion="{{companion.motion}}"
  reduced-motion="{{companion.reducedMotion}}"
  interactive="{{true}}"
  interaction-mode="journey"
  bind:interact="onJourneyPetInteract"
  bind:motionend="onJourneyPetMotionEnd"
/>
```

Render the CTA only after the first valid response. Keep the bubble away from stage buttons and allow it to grow in extra-large text mode.

- [ ] **Step 5: Refactor journey companion derivation and interaction orchestration.**

Map the eight saved feeling IDs to the shared component expressions/motions, not files. Load local nickname/reduced-motion even when there is no 24-hour reminder. On first tap, build a sanitized `journey-tap` context using only stage ID plus approved structured fields. If selection/history write fails, keep an in-place neutral acknowledgement and the explicit CTA; never block the journey map.

- [ ] **Step 6: Run journey and companion-domain regression tests.**

```bash
node --test tests/pages/journey-page.test.js tests/static/journey-pages.test.js tests/domain/companion-state.test.js tests/domain/pet-interaction.test.js
```

Expected: all pass; journey source no longer references `/assets/companion/companion-*.png`.

- [ ] **Step 7: Commit journey integration.**

```bash
git add miniprogram/pages/journey tests/pages/journey-page.test.js tests/static/journey-pages.test.js
git commit -m "feat: make journey pet respond in place"
```

---

## Task 7: Unify Calendar and Record-Saved Feedback Variants

**Files:**

- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.js`
- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.wxml`
- Modify: `miniprogram/pages/treatment-calendar/treatment-calendar.wxss`
- Modify: `tests/pages/treatment-calendar-page.test.js`
- Modify: `tests/pages/treatment-record-page.test.js`
- Modify: `tests/static/components.test.js`

- [ ] **Step 1: Add failing small-status variant tests.**

Assert calendar and record-saved feedback render:

```xml
<pet-avatar
  nickname="{{petFollow.nickname}}"
  size="small"
  expression="{{petFollow.recordSaved ? 'happy' : 'soft'}}"
  motion="{{petFollow.recordSaved ? 'gentle-nod' : 'look-task'}}"
  reduced-motion="{{petFollow.reducedMotion}}"
  interactive="{{false}}"
  interaction-mode="status"
/>
```

Assert there is no nested `transform: scale(.4)` workaround, no touch handler, and no second image/static mascot. Record-saved feedback plays `gentle-nod` once; ordinary next-task status uses `look-task` or a static soft expression.

- [ ] **Step 2: Run the calendar/record/component tests and confirm the scale/API failures.**

```bash
node --test tests/pages/treatment-calendar-page.test.js tests/pages/treatment-record-page.test.js tests/static/components.test.js
```

Expected: existing controller behavior passes, new size/status and no-scale assertions fail.

- [ ] **Step 3: Pass shared structured props and remove CSS downscaling.**

The calendar controller continues to derive `petFollow` from the current pet profile/tasks and record-saved marker. WXML passes `size="small"`, `interaction-mode="status"`, and `interactive="{{false}}"`. Size is handled inside the component, so `.calendar-page__pet-avatar-wrap pet-avatar { transform: scale(.4) }` is deleted.

- [ ] **Step 4: Confirm record-save failure isolation remains unchanged.**

Keep these invariants in existing tests:

- successful health-event save redirects even if pet growth/history persistence fails;
- edits do not create growth or response markers;
- retry reuses the stable event ID and does not advance growth twice;
- an interrupted calendar load does not consume the one-time saved response.

- [ ] **Step 5: Run focused regression tests.**

```bash
node --test tests/pages/treatment-calendar-page.test.js tests/pages/treatment-record-page.test.js tests/static/components.test.js
```

Expected: all pass with the same single layered character at small size.

- [ ] **Step 6: Commit secondary-surface integration.**

```bash
git add miniprogram/pages/treatment-calendar tests/pages/treatment-calendar-page.test.js tests/pages/treatment-record-page.test.js tests/static/components.test.js
git commit -m "refactor: unify pet status surfaces"
```

---

## Task 8: Remove the Obsolete Geometric/Unused Character Paths and Enforce One Renderer

**Files:**

- Modify: `miniprogram/pages/companion/companion.json`
- Modify: `miniprogram/components/companion-card/companion-card.js`
- Modify: `miniprogram/components/companion-card/companion-card.wxml`
- Modify: `miniprogram/components/companion-card/companion-card.json`
- Modify: `tests/static/components.test.js`
- Modify: `scripts/verify-miniprogram.js`
- Delete only after reference audit: unused `miniprogram/assets/companion/companion-*.png` files other than any still required by onboarding.

- [ ] **Step 1: Add a failing one-renderer static audit.**

Search every page/component WXML and assert runtime pet appearances use `<pet-avatar>` rather than direct character PNGs or CSS body shapes. Permit explicitly documented onboarding illustrations only until they are migrated; they must remain the same watercolor identity and cannot be used for pet interactions.

Also assert `companion.json` does not register unused `companion-card`.

- [ ] **Step 2: Run the static suite and identify every remaining direct reference.**

```bash
rg -n "assets/companion/companion-|pet-avatar__body|companion-card" miniprogram
node --test tests/static/components.test.js tests/static/project-structure.test.js
```

Expected before cleanup: direct old component/asset references are reported.

- [ ] **Step 3: Migrate or retire `companion-card` without changing its safety identity.**

If `companion-card` remains required by a page, nest the shared noninteractive `pet-avatar` within it and keep the visible “平台虚拟陪伴员” identity. If no page references it, remove its registration from pages but keep or delete the component based on the existing component contract tests. Do not map expressions back to the ten legacy PNGs.

- [ ] **Step 4: Delete only assets proven unreferenced by `rg`.**

Run `rg` separately for each candidate path. Keep onboarding-required `companion-neutral.png` and `companion-breathe.png` unless onboarding is migrated in this same task. Remove the other expression images only when no code/test/doc release path consumes them. Update verifier expectations to exactly the retained plus new layer assets.

- [ ] **Step 5: Run static, safety, and package verification.**

```bash
node --test tests/static/components.test.js tests/static/safety-boundaries.test.js tests/static/project-structure.test.js
npm run verify
du -sk miniprogram
```

Expected: one runtime renderer, safety identity preserved, visual total below `900 KiB`, main package below `1.8 MiB`.

- [ ] **Step 6: Commit renderer cleanup.**

```bash
git add -A miniprogram/components/companion-card miniprogram/pages/companion/companion.json miniprogram/assets/companion scripts/verify-miniprogram.js tests/static/components.test.js
git commit -m "refactor: remove duplicate pet render paths"
```

---

## Task 9: Full Verification, Developer Tools Compile, and iPhone Acceptance

**Files:**

- Modify: `docs/release/screenshots-1.1.0/01-pet-home.png`
- Modify: `docs/release/screenshots-1.1.0/03-pet-feeling-response.png`
- Modify: `docs/release/screenshots-1.1.0/05-calendar-pet-follow.png`
- Modify: `docs/release/screenshots-1.1.0/06-record-success-reply.png`
- Modify: `docs/release/screenshots-1.1.0/07-extra-large-text.png`
- Add: `docs/release/screenshots-1.1.0/09-journey-pet-response.png`
- Modify: `docs/release/screenshots-1.1.0/README.md`
- Modify: `docs/release/wechat-backend-filing-copy.md`
- Modify only if the command documentation changes: `README.md`

- [ ] **Step 1: Run the complete automated suite from a clean feature worktree.**

```bash
git status --short
npm test
npm run verify
```

Expected: clean status before generated review artifacts; all Node tests and release checks pass. Record the exact test count and verifier/package byte output.

- [ ] **Step 2: Run a targeted privacy/source audit.**

```bash
rg -n "note|labelSnapshot|dose|result|treatmentPlan|wechatNickname|phone" miniprogram/domain/pet-interaction.js miniprogram/content/pet-interaction-content.js miniprogram/components/pet-avatar miniprogram/pages/companion miniprogram/pages/journey
rg -n "setInterval|setTimeout|requestAnimationFrame|createInnerAudioContext|canvas|\.gif" miniprogram/components/pet-avatar miniprogram/pages/companion miniprogram/pages/journey
```

Expected: forbidden health/profile fields appear only in explicit discard/safety tests or not at all; no timers/audio/Canvas/GIF appear in pet runtime code.

- [ ] **Step 3: Compile the feature worktree in WeChat Developer Tools.**

Open `/Users/xietian/Documents/个人/canoe/.worktrees/electronic-pet-v1-1`, not the dirty main checkout. Confirm the displayed source branch/commit equals the feature branch HEAD. Run Compile and inspect the console for WXML, component property, asset, and package errors.

Expected: compile succeeds with no missing `avatar-v2` assets and no component registration errors.

- [ ] **Step 4: Verify simulator accessibility matrices.**

Check narrow iPhone viewport in standard, large, and extra-large text modes:

- pet-home reply bubble grows without clipping;
- `摸摸宠物` and `陪我坐会儿` remain at least `88rpx` and readable;
- task cards and bottom navigation remain usable;
- journey response/CTA does not cover stage buttons;
- calendar small pet does not overflow.

- [ ] **Step 5: Initiate an iOS real-device test and complete the interaction matrix.**

On an authorized iPhone test account, verify:

1. head tap;
2. body tap;
3. scarf tap;
4. long press for at least 600ms;
5. short horizontal stroke;
6. each currently unlocked item;
7. visible equivalent buttons;
8. vertical page scrolling through the pet region;
9. reduced-motion mode;
10. journey first tap then explicit “去小屋看看”; 
11. calendar next-task state;
12. new-record saved feedback.

If the QR path reports “小程序处于测试状态,” verify AppID, developer membership, project path, compile/upload state, and test-link type before attributing it to code. Recompile alone does not merge the feature branch into `main` or upload a new development version.

- [ ] **Step 6: Capture and update release evidence.**

Capture at minimum:

- pet home, standard text, visible interaction controls;
- pet home, large text, reply shown;
- journey, in-place response plus CTA;
- calendar or record-saved small unified pet;
- reduced-motion profile/settings evidence if required by the existing release checklist.

Update review copy to say “本机预设互动电子宠物，不是真人或医生.” Do not claim AI chat or voice playback.

- [ ] **Step 7: Run final verification after documentation changes.**

```bash
npm test
npm run verify
git diff --check
git status --short
```

Expected: all pass; only intended release artifacts remain modified.

- [ ] **Step 8: Perform the required completion review.**

Use `superpowers:requesting-code-review` and then `superpowers:verification-before-completion`. Review specifically for:

- all design-spec acceptance criteria;
- no second mascot/render path;
- no unfinished markers, temporary copy, or skipped tests;
- exact event/context type consistency across domain, component, and pages;
- interaction failure never blocking record/task/navigation flows;
- package and reduced-motion constraints.

- [ ] **Step 9: Commit release evidence.**

```bash
git add docs/release/screenshots-1.1.0 docs/release/wechat-backend-filing-copy.md README.md
git commit -m "docs: update unified pet release evidence"
```

Omit `README.md` from `git add` if it did not require a real change.

- [ ] **Step 10: Stop before main integration and report the verified feature HEAD.**

Run:

```bash
git status --short
git log -1 --oneline
git rev-list --left-right --count main...HEAD
```

Report automated results, Developer Tools compile result, iPhone matrix result, screenshot directory, exact feature commit, and ahead/behind counts. Do not merge, push, upload, submit review, or alter the dirty main checkout without a separate explicit user request.
