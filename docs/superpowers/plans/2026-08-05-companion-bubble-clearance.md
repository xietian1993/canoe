# Companion Bubble Clearance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep the pet-home reply bubble body outside 小舟 while a slim tail connects only at the ear or cheek edge.

**Architecture:** The companion page owns a 220rpx bubble, a 20rpx right edge, and an adaptive cap that preserves avatar clearance. The shared bubble accepts inherited CSS custom properties for the page-specific tail without changing its JavaScript API.

**Tech Stack:** WeChat Mini Program WXML/WXSS, Node built-in test runner, OpenSpec 1.4.1.

## Global Constraints

- The reply-state avatar occupies 34rpx–354rpx in the 690rpx standard scene.
- Bubble body width is 220rpx with `right: 20rpx` and `max-width: calc(100% - 424rpx)`.
- The companion tail is 112rpx × 10rpx, begins 128rpx from the bubble top, rises by -12deg, and reaches only the avatar edge.
- Preserve scrolling, close control and reduced motion; add no runtime measurement, timer, asset, dependency or data field.

---

### Task 1: Add the regression coverage

**Files:**

- Modify: `tests/pages/companion-page.test.js:2188-2210`

- [x] **Step 1: Write the failing test**

Add a test named `pet home keeps the speech bubble body clear of the avatar` that asserts the companion anchor has `220rpx`, `20rpx`, `424rpx`, `10rpx`, `48rpx` and `96rpx` contracts, then calculates `690 - 20 - 220 - (34 + 320) === 96`. Assert that the shared pointer supports inherited `top`, `bottom`, `width`, `height` and `left` variables.

- [x] **Step 2: Run it red**

Run `node --test tests/pages/companion-page.test.js`; expect failure because current production styles still use a 250rpx bubble and a fixed bottom pointer.

### Task 2: Implement the WXSS geometry

**Files:**

- Modify: `miniprogram/pages/companion/companion.wxss:9-12,65-72`
- Modify: `miniprogram/components/pet-speech-bubble/pet-speech-bubble.wxss:16-18`

- [x] **Step 1: Apply the smallest implementation**

Set the normal and narrow companion anchor to a 220rpx body, 20rpx right edge and `calc(100% - 424rpx)` cap. Pass `112rpx`, `10rpx`, `128rpx`, `-104rpx` and `-12deg` tail values from the companion anchor. Make the shared tail variables fall back to its current bottom placement and dimensions, then raise the shared bubble radius from 42rpx to 50rpx.

- [x] **Step 2: Run it green**

Run `node --test tests/pages/companion-page.test.js tests/components/pet-speech-bubble.test.js`; expect all tests to pass.

### Task 3: Verify and deliver

**Files:**

- Modify: `openspec/changes/fix-companion-bubble-clearance/tasks.md`

- [x] **Step 1: Run project validation**

Run `npm test`, `npm run verify`, `openspec validate fix-companion-bubble-clearance --strict` and `git diff --check`; expect zero failures.

- [x] **Step 2: Compile through WeChat Developer Tools**

Compile `/Users/xietian/Documents/protection/canoe/.worktrees/pet-bubble-fix` with the official CLI and inspect the current compile log for errors in the two changed WXSS files.

- [x] **Step 3: Mark tasks complete and commit**

Mark this plan and the OpenSpec task list complete after validation, then commit only the focused layout fix and its tests/docs with message `fix: clear companion bubble from avatar`.
