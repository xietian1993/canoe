# Pet Speech Bubble Tail and Rounding Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make 小舟's speech bubble visibly rounder and give it a slender ear-side tail without moving the already-safe bubble body.

**Architecture:** The shared `pet-speech-bubble` component owns the surface and tail. A focused page test freezes the WXSS visual contract; no page geometry, WXML, JavaScript, data or assets change.

**Tech Stack:** WeChat Mini Program WXSS, Node built-in test runner, OpenSpec 1.4.1.

## Global Constraints

- The bubble body remains `250rpx` and its page-side geometry remains unchanged.
- The shared surface radius is exactly `42rpx`.
- The right-side tail is exactly `14rpx` wide and `36rpx` tall, with `left: -4rpx` and `bottom: 30rpx`.
- Preserve scrolling text, dismissal, reduced-motion behavior, border, shadow and side orientation.
- Do not add assets, dependencies, timers, runtime measurement, data fields or medical copy.

## Task 1: Capture the intended shared bubble shape

**Files:**

- Modify: `tests/pages/companion-page.test.js:2187-2199`

**Interfaces:**

- Consumes: `miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxss`.
- Produces: a regression guard against a square tail, a less-rounded surface and an incorrectly oriented tail.

- [ ] **Step 1: Write the failing test**

Append:

```js
test('pet speech bubble has a rounded surface and slender cheek-side tail', () => {
  const root = path.resolve(__dirname, '../..')
  const bubbleWxss = fs.readFileSync(path.join(root, 'miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxss'), 'utf8')
  assert.match(bubbleWxss, /\.pet-speech-bubble[^{]*\{[^}]*border-radius:\s*42rpx/s)
  assert.match(bubbleWxss, /\.pet-speech-bubble__pointer[^}]*bottom:\s*30rpx[^}]*width:\s*14rpx[^}]*height:\s*36rpx/s)
  assert.match(bubbleWxss, /\.pet-speech-bubble--right \.pet-speech-bubble__pointer[^}]*left:\s*-4rpx/)
  assert.doesNotMatch(bubbleWxss, /@media \(max-width: 340px\)[\s\S]*\.pet-speech-bubble--right \.pet-speech-bubble__pointer[^}]*right:/s)
})
```

- [ ] **Step 2: Run test to verify it fails**

Run `node --test tests/pages/companion-page.test.js`. It must fail because the current radius is `30rpx` and the current tail is `22rpx × 22rpx` at `bottom: 24rpx`.

## Task 2: Refine only shared WXSS geometry

**Files:**

- Modify: `miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxss:1-18`
- Test: `tests/pages/companion-page.test.js`

**Interfaces:**

- Consumes: existing `side="right"` and `side="left"` variants.
- Produces: a 42rpx surface and a 14rpx × 36rpx pet-facing tail; public component behavior stays unchanged.

- [ ] **Step 1: Write minimal implementation**

Use these exact values:

```css
.pet-speech-bubble { border-radius: 42rpx; }
.pet-speech-bubble__pointer { bottom: 30rpx; width: 14rpx; height: 36rpx; }
.pet-speech-bubble--right .pet-speech-bubble__pointer { left: -4rpx; }
.pet-speech-bubble--left .pet-speech-bubble__pointer { right: -4rpx; }
```

- [ ] **Step 2: Run test to verify it passes**

Run `node --test tests/pages/companion-page.test.js`; every companion-page test, including the new shape test, must pass.

## Task 3: Verify and record the release-ready refinement

**Files:**

- Modify: `openspec/changes/refine-pet-bubble-tail-and-rounding/tasks.md`

**Interfaces:**

- Consumes: the focused shared-component test and WXSS refinement.
- Produces: a fully checked OpenSpec task list and a focused commit.

- [ ] **Step 1: Run full validation**

Run `npm test`, `npm run verify`, `openspec validate refine-pet-bubble-tail-and-rounding --strict`, and `git diff --check`; expect zero failures, `RESULT=PASS`, strict validation success, and no whitespace errors.

- [ ] **Step 2: Compile in WeChat Developer Tools**

Open `/Users/xietian/Documents/protection/canoe/.worktrees/pet-bubble-fix`, compile once, and inspect project compiler errors. Expect none.

- [ ] **Step 3: Check tasks and commit**

Replace all completed markers in the OpenSpec task list with `- [x]`, stage only the WXSS, test, plan/spec and OpenSpec artifacts, then commit with `fix: refine pet speech bubble shape`.
