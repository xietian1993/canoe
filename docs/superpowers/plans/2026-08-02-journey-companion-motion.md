# Journey Companion Motion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the journey-page companion use a gentle animation profile that matches the user's latest saved feeling without moving its button hit area or adding runtime timers/assets.

**Architecture:** Add a deterministic `motionProfile` field to each supported companion feeling and return it from the existing `selectFeeling()` domain function. The journey page carries that derived field into its view model and applies a profile modifier to the inner image only; four WXSS keyframe sets animate transforms while the positioned outer button remains static.

**Tech Stack:** Native WeChat Mini Program WXML/WXSS/CommonJS JavaScript, Node.js built-in test runner, existing verification scripts and WeChat Developer Tools CLI.

## Global Constraints

- Cover the 8 currently selectable feelings with exactly 4 active profiles: `grounding`, `resting`, `steady`, `uplifted`.
- Default/unknown companion state uses `steady`.
- Animate only the inner mascot image; do not move or resize the outer button hit area or the eight stage coordinates.
- Maximum vertical displacement is `8rpx`, maximum scale is `1.035`, maximum rotation is `2deg`, and the shortest loop is at least `4.8s`.
- Do not add GIF, Lottie, frame assets, sound, vibration, particles, network requests, cloud dependencies, `setInterval`, `setTimeout`, or looping `setData`.
- Do not delay the existing navigation to `/pages/companion/companion`.
- Preserve unrelated existing working-tree changes and never stage the deleted release preview JPGs or untracked `package-lock.json`.

---

## File Structure

- `miniprogram/domain/companion-state.js`: owns the stable feeling-to-motion-profile mapping alongside the existing pose/copy mapping.
- `miniprogram/pages/journey/journey.js`: builds the journey companion view model and provides the neutral fallback profile.
- `miniprogram/pages/journey/journey.wxml`: applies the derived modifier class to the inner mascot image.
- `miniprogram/pages/journey/journey.wxss`: owns the four low-stimulation animation definitions.
- `tests/domain/companion-state.test.js`: verifies all eight feeling mappings and immutable return data.
- `tests/pages/journey-page.test.js`: verifies selected and neutral journey view models expose the expected profile.
- `tests/static/journey-pages.test.js`: verifies animation placement, keyframes, safety limits and absence of timer-driven animation.

---

### Task 1: Deterministic feeling-to-motion mapping

**Files:**
- Modify: `tests/domain/companion-state.test.js`
- Modify: `miniprogram/domain/companion-state.js`

**Interfaces:**
- Consumes: `selectFeeling(feelingId: string)` and the existing eight entries in `SUPPORTED_FEELINGS`.
- Produces: `selectFeeling(...).data.motionProfile`, one of `'grounding' | 'resting' | 'steady' | 'uplifted'`.

- [ ] **Step 1: Write the failing domain mapping test**

Add a focused test containing the exact mapping:

```js
test('each companion feeling exposes its low-stimulation journey motion profile', () => {
  const expected = {
    afraid: 'grounding',
    sad: 'grounding',
    tired: 'resting',
    quiet: 'resting',
    calm: 'steady',
    reassured: 'steady',
    stronger: 'uplifted',
    okay: 'uplifted'
  }

  for (const [feelingId, motionProfile] of Object.entries(expected)) {
    const result = selectFeeling(feelingId)
    assert.equal(result.ok, true)
    assert.equal(result.data.motionProfile, motionProfile)
  }
})
```

Extend the existing immutability test so mutating returned `motionProfile` cannot modify the frozen source map.

- [ ] **Step 2: Run the domain test and verify RED**

Run: `node --test tests/domain/companion-state.test.js`

Expected: FAIL because `result.data.motionProfile` is currently `undefined`.

- [ ] **Step 3: Add the minimal profile fields to the source map**

Add these fields directly beside each feeling's `pose`:

```js
// afraid, sad
motionProfile: 'grounding'

// tired, quiet
motionProfile: 'resting'

// calm, reassured
motionProfile: 'steady'

// stronger, okay
motionProfile: 'uplifted'
```

No new mutable lookup table is needed because `selectFeeling()` already clones the selected frozen entry.

- [ ] **Step 4: Run the domain test and verify GREEN**

Run: `node --test tests/domain/companion-state.test.js`

Expected: all companion-state tests PASS.

- [ ] **Step 5: Commit the domain mapping**

```bash
git add miniprogram/domain/companion-state.js tests/domain/companion-state.test.js
git commit -m "feat: map companion feelings to motion profiles"
```

---

### Task 2: Carry the profile into the journey view model and inner image

**Files:**
- Modify: `tests/pages/journey-page.test.js`
- Modify: `tests/static/journey-pages.test.js`
- Modify: `miniprogram/pages/journey/journey.js`
- Modify: `miniprogram/pages/journey/journey.wxml`

**Interfaces:**
- Consumes: `selectFeeling(...).data.motionProfile` from Task 1.
- Produces: `companion.motionProfile` in both selected and neutral journey state, plus class `journey__mascot-image--{{companion.motionProfile}}` on the inner image.

- [ ] **Step 1: Write failing view-model tests**

Update the selected-feeling expectation to include:

```js
motionProfile: 'grounding'
```

Update the neutral fallback expectation to include:

```js
motionProfile: 'steady'
```

- [ ] **Step 2: Write the failing markup-placement test**

In the journey static test, add:

```js
assert.match(
  source,
  /<image class="journey__mascot-image journey__mascot-image--\{\{companion\.motionProfile\}\}"/
)
assert.doesNotMatch(
  source,
  /<button[^>]*class="[^"]*journey__mascot-image--\{\{companion\.motionProfile\}\}/s
)
```

This makes the hit-area invariant observable: the outer absolute-positioned button never receives the animation profile.

- [ ] **Step 3: Run focused tests and verify RED**

Run: `node --test tests/pages/journey-page.test.js tests/static/journey-pages.test.js`

Expected: FAIL because the profile is absent from the view model and WXML class.

- [ ] **Step 4: Add the fallback and selected profile**

Change `DEFAULT_COMPANION` to include:

```js
motionProfile: 'steady'
```

Change `buildJourneyCompanion()` to return:

```js
return {
  feelingId: selected.data.id,
  pose: selected.data.pose,
  assetPath: selected.data.assetPath,
  copy: selected.data.journeyCopy,
  motionProfile: selected.data.motionProfile
}
```

- [ ] **Step 5: Apply the profile only to the image**

Replace the mascot image with:

```xml
<image
  class="journey__mascot-image journey__mascot-image--{{companion.motionProfile}}"
  src="{{companion.assetPath}}"
  mode="aspectFit"
/>
```

Do not modify the outer button's class or any `.journey__mascot--1` through `.journey__mascot--8` coordinates.

- [ ] **Step 6: Run focused tests and verify GREEN for view-model/markup behavior**

Run: `node --test tests/pages/journey-page.test.js tests/static/journey-pages.test.js`

Expected: page tests PASS; static tests may remain RED only for keyframes added in Task 3.

- [ ] **Step 7: Commit the journey wiring**

```bash
git add miniprogram/pages/journey/journey.js miniprogram/pages/journey/journey.wxml tests/pages/journey-page.test.js tests/static/journey-pages.test.js
git commit -m "feat: bind journey companion motion profile"
```

---

### Task 3: Add low-stimulation WXSS motion and release verification

**Files:**
- Modify: `tests/static/journey-pages.test.js`
- Modify: `miniprogram/pages/journey/journey.wxss`

**Interfaces:**
- Consumes: classes `journey__mascot-image--grounding`, `--resting`, `--steady`, `--uplifted` from Task 2.
- Produces: keyframes `journey-companion-grounding`, `journey-companion-resting`, `journey-companion-steady`, `journey-companion-uplifted`.

- [ ] **Step 1: Write failing static safety assertions**

Add assertions that the four modifiers and four keyframes exist, no journey timer API exists, and animations use the approved durations:

```js
for (const profile of ['grounding', 'resting', 'steady', 'uplifted']) {
  assert.match(style, new RegExp(`\\.journey__mascot-image--${profile}\\s*\\{`))
  assert.match(style, new RegExp(`@keyframes journey-companion-${profile}\\s*\\{`))
}

assert.match(style, /journey-companion-grounding\s+5\.8s/)
assert.match(style, /journey-companion-resting\s+6\.4s/)
assert.match(style, /journey-companion-steady\s+4\.8s/)
assert.match(style, /journey-companion-uplifted\s+5\.2s/)
assert.doesNotMatch(logic, /setInterval|setTimeout|requestAnimationFrame/)
assert.doesNotMatch(style, /translateY\(-(?:9|[1-9]\d+)rpx\)/)
assert.doesNotMatch(style, /scale\(1\.(?:0(?:3[6-9]|[4-9]\d)|[1-9]\d{2,})\)/)
```

- [ ] **Step 2: Run the static test and verify RED**

Run: `node --test tests/static/journey-pages.test.js`

Expected: FAIL because modifier rules and keyframes do not exist.

- [ ] **Step 3: Implement the four transform-only animations**

Add after the base `.journey__mascot-image` rule:

```css
.journey__mascot-image--grounding {
  animation: journey-companion-grounding 5.8s ease-in-out infinite;
  transform-origin: 50% 88%;
}

.journey__mascot-image--resting {
  animation: journey-companion-resting 6.4s ease-in-out infinite;
  transform-origin: 50% 88%;
}

.journey__mascot-image--steady {
  animation: journey-companion-steady 4.8s ease-in-out infinite;
  transform-origin: 50% 88%;
}

.journey__mascot-image--uplifted {
  animation: journey-companion-uplifted 5.2s ease-in-out infinite;
  transform-origin: 50% 88%;
}

@keyframes journey-companion-grounding {
  0%, 20%, 100% { transform: translateY(2rpx) scale(1); }
  48% { transform: translateY(-2rpx) scale(1.012); }
  72% { transform: translateY(2rpx) scale(1); }
}

@keyframes journey-companion-resting {
  0%, 25%, 100% { transform: translateY(3rpx) scale(.99); }
  55% { transform: translateY(0) scale(1.008); }
  80% { transform: translateY(3rpx) scale(.99); }
}

@keyframes journey-companion-steady {
  0%, 18%, 100% { transform: translateY(0) scale(1); }
  45% { transform: translateY(-5rpx) scale(1.025); }
  72% { transform: translateY(0) scale(1); }
}

@keyframes journey-companion-uplifted {
  0%, 45%, 100% { transform: translateY(0) scale(1) rotate(0); }
  60% { transform: translateY(-7rpx) scale(1.025) rotate(-1deg); }
  72% { transform: translateY(-3rpx) scale(1.01) rotate(1deg); }
}
```

These animations stay within the exact displacement, scale, rotation and duration constraints and do not alter layout properties.

- [ ] **Step 4: Run focused tests and verify GREEN**

Run: `node --test tests/domain/companion-state.test.js tests/pages/journey-page.test.js tests/static/journey-pages.test.js`

Expected: all focused tests PASS.

- [ ] **Step 5: Run the complete automated regression suite**

Run: `npm test`

Expected: all tests PASS with zero failures.

- [ ] **Step 6: Run project release verification**

Run: `npm run verify`

Expected: `RESULT=PASS`, all page bundles valid, package bytes under the existing repository budget.

- [ ] **Step 7: Compile/preview with WeChat Developer Tools CLI**

Use the repository's established CLI invocation from the current Developer Tools installation against this worktree and AppID `wxb5e471c1eba2d869`.

Expected: preview/compile succeeds and reports no package-budget regression.

- [ ] **Step 8: Commit the verified motion implementation**

```bash
git add miniprogram/pages/journey/journey.wxss tests/static/journey-pages.test.js docs/superpowers/specs/2026-08-02-journey-companion-motion-design.md docs/superpowers/plans/2026-08-02-journey-companion-motion.md
git commit -m "feat: animate journey companion by emotion"
```
