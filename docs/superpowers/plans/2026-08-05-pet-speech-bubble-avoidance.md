# Pet Speech Bubble Avoidance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the pet-home reply bubble outside 小舟’s silhouette while its small tail connects naturally at the ear or cheek edge.

**Architecture:** The page owns scene-level geometry: a fixed 250rpx right-side bubble and a reply-state pet aligned left. The shared bubble component continues to provide text scrolling, dismissal and reduced motion, but its right-side tail becomes smaller and never flips to the wrong side on narrow screens.

**Tech Stack:** WeChat Mini Program WXML/WXSS, Node built-in test runner, OpenSpec 1.4.1.

## Global Constraints

- Reply bubble body width is exactly `250rpx` in standard and narrow layouts.
- Reply-state pet remains left of the bubble body; narrow layouts must not recenter it.
- Tail is the sole visual connection to the pet edge and is smaller than the former `28rpx` square.
- Preserve existing scrollable text, visible dismissal control and reduced-motion handling.
- Do not add assets, runtime measurement, timers, dependencies, data fields or medical copy.

---

### Task 1: Add layout regression coverage

**Files:**
- Modify: `tests/pages/companion-page.test.js:2173-2186`

**Interfaces:**
- Consumes: static WXML/WXSS files read with `fs.readFileSync` in existing companion page tests.
- Produces: regression assertions for bubble width, anchor edge, narrow-screen pet placement and tail orientation.

- [ ] **Step 1: Write the failing test**

Add a test named `pet home reply bubble stays outside the pet and keeps its cheek-side tail` that reads `companion.wxss` and `pet-speech-bubble.wxss`, then asserts:

```js
assert.match(wxss, /\.companion__speech-anchor[^{]*\{[^}]*--pet-speech-bubble-width:\s*250rpx[^}]*right:\s*24rpx[^}]*left:\s*auto/s)
assert.match(wxss, /@media \(max-width: 340px\)[\s\S]*\.companion__scene--reply-visible \.companion__pet-avatar[^}]*margin-left:\s*20rpx[^}]*margin-right:\s*auto/s)
assert.match(wxss, /@media \(max-width: 340px\)[\s\S]*\.companion__speech-anchor[^}]*--pet-speech-bubble-width:\s*250rpx[^}]*right:\s*20rpx[^}]*left:\s*auto/s)
assert.match(bubbleWxss, /\.pet-speech-bubble__pointer[^}]*width:\s*22rpx[^}]*height:\s*22rpx/s)
assert.match(bubbleWxss, /\.pet-speech-bubble--right \.pet-speech-bubble__pointer[^}]*left:\s*-12rpx/)
assert.doesNotMatch(bubbleWxss, /@media \(max-width: 340px\)[\s\S]*\.pet-speech-bubble--right \.pet-speech-bubble__pointer[^}]*right:/s)
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/pages/companion-page.test.js`

Expected: the new test fails because the anchor is `330rpx`, narrow layout recenters the pet and the pointer remains `28rpx`.

### Task 2: Apply the minimal WXSS geometry fix

**Files:**
- Modify: `miniprogram/pages/companion/companion.wxss:9-12,65-72`
- Modify: `miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxss:14-19,33-35`

**Interfaces:**
- Consumes: `side="right"` passed from `miniprogram/pages/companion/companion.wxml`.
- Produces: a 250rpx right-anchored body, left-aligned reply-state pet and 22rpx left-edge tail.

- [ ] **Step 1: Write minimal implementation**

In the page stylesheet, set the standard reply anchor to:

```css
.companion__speech-anchor {
  --pet-speech-bubble-width: 250rpx;
  right: 24rpx;
  left: auto;
}
```

In the narrow-screen block, retain the pet’s left alignment and use the same compact bubble:

```css
.companion__scene--reply-visible .companion__pet-avatar {
  margin-left: 20rpx;
  margin-right: auto;
  transform: translateY(18rpx);
}
.companion__speech-anchor {
  --pet-speech-bubble-width: 250rpx;
  right: 20rpx;
  left: auto;
}
```

In the shared bubble stylesheet, change the pointer to `22rpx × 22rpx` and set its right-side left offset to `-12rpx`; remove the narrow-screen rule that flips a right-side pointer to the bubble’s right edge.

- [ ] **Step 2: Run focused test to verify it passes**

Run: `node --test tests/pages/companion-page.test.js`

Expected: all companion page tests pass, including the new avoidance test.

### Task 3: Verify release readiness and record the OpenSpec result

**Files:**
- Modify: `openspec/changes/reposition-pet-speech-bubble/tasks.md`

**Interfaces:**
- Consumes: the completed static test and WXSS changes.
- Produces: checked OpenSpec tasks and validation evidence.

- [ ] **Step 1: Run full validation**

Run:

```bash
npm test
npm run verify
openspec validate reposition-pet-speech-bubble --strict
git diff --check
```

Expected: zero test failures, verifier `RESULT=PASS`, strict OpenSpec validation succeeds, and no whitespace errors.

- [ ] **Step 2: Compile in WeChat Developer Tools**

Open the recovered project at `/Users/xietian/Documents/protection/canoe/.worktrees/pet-bubble-fix`, run normal compilation, and inspect the debugger for compilation errors.

Expected: zero compilation errors. Existing platform compatibility warnings must be documented separately if present.

- [ ] **Step 3: Check tasks and commit**

Replace every completed task marker in `openspec/changes/reposition-pet-speech-bubble/tasks.md` with `- [x]`, then run:

```bash
git add miniprogram/pages/companion/companion.wxss \
  miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxss \
  tests/pages/companion-page.test.js \
  docs/superpowers/specs/2026-08-05-pet-speech-bubble-avoidance-design.md \
  docs/superpowers/plans/2026-08-05-pet-speech-bubble-avoidance.md \
  openspec/changes/reposition-pet-speech-bubble
git commit -m "fix: keep pet speech bubble outside avatar"
```
