# Final Journey Safety Fixes Report

Date: 2026-08-01

Base: `bcb8e14`

Scope: final whole-branch review fixes only; no DevTools simulator claim and no prototype/generated-asset edits.

Round 2 base: `099e290`

Round 3 base: `77e6720`

## TDD evidence

### 1. Dirty progress form lifecycle

- RED: `node --test tests/static/progress-companion.test.js`
  - 14 tests, 13 pass, 1 fail.
  - Expected failure: lifecycle reload replaced the edited `follow-up-life` stage with persisted `surgery-recovery`.
- GREEN: same focused command.
  - 14 tests, 14 pass, 0 fail.
  - The lifecycle regression now exercises `onShow -> onHide -> onShow`; user-edited stage, mood and note remain intact while pristine forms can still initialize from the profile.

### 2. Canonical centralized consent

- RED: `node --test tests/domain/consent.test.js tests/repositories/local-journey-repository.test.js`
  - 13 tests, 12 pass, 1 fail.
  - Expected failure: `miniprogram/domain/consent` did not exist.
- GREEN: `node --test tests/domain/consent.test.js tests/repositories/local-journey-repository.test.js tests/pages/journey-page.test.js tests/static/onboarding-copy.test.js tests/static/progress-companion.test.js`
  - 37 tests, 37 pass, 0 fail.
  - `CONSENT_VERSION` is `v1`; stored consent requires a supported version, boolean `accepted` and non-negative safe-integer `updatedAt`. Repository reads return controlled failures for stale/malformed consent, and onboarding/journey/progress share `isAcceptedConsent`.

### 3. Visible companion identity

- RED: `node --test tests/static/components.test.js tests/static/safety-boundaries.test.js`
  - 22 tests, 20 pass, 2 fail.
  - Expected failures: companion-card lacked the hard-coded label and the scanner did not require it.
- GREEN: same focused command.
  - 22 tests, 22 pass, 0 fail.
  - Every companion-card use now renders the non-overridable label `平台虚拟陪伴员`.

### 4. Verified local-data clear flow

- RED: `node --test tests/repositories/local-journey-repository.test.js tests/static/progress-companion.test.js`
  - 33 tests, 26 pass, 7 fail.
  - Expected failures covered early remove abort, missing absence verification, missing retry behavior, missing confirmation/page flow and missing UI entry.
- GREEN: same focused command.
  - 33 tests, 33 pass, 0 fail.
  - Cancel is a no-op; confirm names stage/profile, consent and all private records; verified success alone re-launches onboarding. The repository attempts all three removals, reads all three keys afterward, and returns a calm retryable error on partial removal, residual data or verification read failure.
- Additional RED: `node --test tests/static/progress-companion.test.js`
  - 19 tests, 18 pass, 1 fail.
  - Expected failure: a native modal adapter returning `false` left confirmation pending.
- Additional GREEN: same focused command.
  - 19 tests, 19 pass, 0 fail.
  - A modal that cannot open now resolves as a safe cancellation.

### 5. Nesting-aware WXML safety scanner

- RED: `node --test tests/static/safety-boundaries.test.js`
  - 17 tests, 15 pass, 2 fail.
  - Expected failures: paired-tag matching missed nested descendant text and a forbidden control in unclosed WXML.
- GREEN: same focused command.
  - 17 tests, 17 pass, 0 fail.
  - The replacement tokenizer/stack strips comments, parses tag boundaries without evaluation, checks every interactive element's attributes and descendant text, and handles nested, sibling and malformed WXML deterministically.

### 6. Progress and companion bottom navigation

- RED: `node --test tests/static/progress-companion.test.js`
  - 18 tests, 16 pass, 2 fail.
  - Expected failures: page handlers and WXML bindings were absent.
- GREEN: same focused command.
  - 18 tests, 18 pass, 0 fail.
  - Journey re-launch and exact `下一阶段开放` behavior are tested through injected navigation/toast seams on both pages.

### 7. Safety inventory for the clear entry

- RED: `node --test tests/static/safety-boundaries.test.js`
  - 18 tests, 17 pass, 1 fail.
  - Expected failure: removing `清除本机数据` was not reported.
- GREEN: same focused command.
  - 18 tests, 18 pass, 0 fail.
  - The runtime scanner now requires the user-facing local clear entry.

## Round 2 TDD evidence

### 8. Shared clear-only recovery service

- RED: `node --test tests/services/local-data-clear.test.js`
  - 1 test file failure because `miniprogram/services/local-data-clear` did not exist.
- GREEN: same focused command.
  - 4 tests, 4 pass, 0 fail.
  - Confirmation copy, controlled retry errors and repository invocation now have one neutral implementation. The controller calls only `clearLocalDemoData`; cancellation never touches storage and confirmed clearing cannot call consent/stage writers. The awaitable re-launch adapter observes callback success/failure, throw, explicit `false`, rejected promises and resolved promises.

### 9. Ungated onboarding recovery and progress navigation settlement

- RED: `node --test tests/static/onboarding-copy.test.js tests/static/progress-companion.test.js tests/services/local-data-clear.test.js`
  - 32 tests, 27 pass, 5 fail.
  - Expected failures: onboarding lacked the unconditional action/page factory, partial deletion could not recover there, progress treated failed navigation as success, duplicate taps did not await navigation, and cleared-data notice markup was absent.
- GREEN: same focused command.
  - 32 tests, 32 pass, 0 fail.
  - Onboarding now exposes the action during loading, incomplete and read-error states. A real-repository integration test covers partial progress deletion, redirect eligibility, onboarding retry, verified absence and zero consent/stage writes. Verified progress deletion waits for one navigation result; failure unlocks the page with `本机数据已清除，请重新打开小程序返回欢迎页。`.

### 10. Page-specific recovery inventory

- RED: `node --test tests/static/safety-boundaries.test.js`
  - 18 tests, 17 pass, 1 fail.
  - Expected failure: the original global-copy rule was satisfied by progress even when onboarding lost its recovery action.
- GREEN: same focused command.
  - 18 tests, 18 pass, 0 fail.
  - The scanner now independently requires `清除本机数据` on both onboarding and progress.

## Round 3 TDD evidence

### 11. Async native confirmation settlement

- RED: `node --test tests/services/local-data-clear.test.js tests/static/onboarding-copy.test.js tests/static/progress-companion.test.js`
  - 35 tests, 32 pass, 3 fail.
  - Expected failures: a promise-confirming modal left the shared adapter, onboarding default boundary and progress default boundary pending.
- GREEN: same focused command.
  - 35 tests, 35 pass, 0 fail.
  - Shared confirmation now observes native callback and thenable results with first-settlement-wins semantics. Promise confirm/cancel/rejection, malformed resolutions, explicit `false` and synchronous throw all settle safely. Both page defaults exercise the native promise boundary, and progress returns the original `wx.showModal` invocation instead of hiding it behind a boolean wrapper.

### 12. Actionable page-specific clear controls

- RED: `node --test tests/static/safety-boundaries.test.js`
  - 20 tests, 18 pass, 2 fail.
  - Expected failures: onboarding without its tap binding and progress with a wrong tap handler still passed because the scanner only found the label.
- GREEN: same focused command.
  - 20 tests, 20 pass, 0 fail.
  - The nesting-aware WXML parser now retains structured attributes. Each recovery page must contain visible descendant text `清除本机数据` on a control bound to `onClearLocalData`; both `bindtap` and `bind:tap` are accepted. Independent page mutations produce page-specific errors.

## Final verification

- `npm test`
  - 107 tests, 107 pass, 0 fail, 0 skipped.
- `npm run verify`
  - `pages=5`
  - `components=5`
  - `assets=3`
  - `package_bytes=536998`
  - `prototype_assets=17`
  - `RESULT=PASS`
- `rg --files -g '*.js' -0 | xargs -0 -n 1 node --check`
  - exit 0, no output.
- `git diff --check`
  - exit 0, no output.

The three generated assets remain unchanged and total 435855 bytes, below the 900 KiB combined budget. The complete mini-program package is below 1.8 MiB. The five-page, five-component and three-asset inventory is unchanged.

## Documentation and manual evidence

- The implementation plan now includes the original privacy closure plus durable onboarding recovery and awaited navigation settlement.
- README documents both clear entry points, partial-deletion recovery, verification semantics and the local-only boundary.
- The checklist adds cancel/confirm, ungated recovery and post-clear navigation-failure verification while retaining the existing DevTools status: service port unavailable, simulator compilation and screenshots not claimed.
- Round 3 changes are compatibility and static-verification hardening only, so the existing user-facing README and manual checklist remain accurate without new product instructions.

## Concerns

No code or automated-verification blockers remain.

## Round 4 — WeChat DevTools acceptance

User approval was obtained before enabling the developer-tools service port. Stable 2.01.2510290 opened both the feature worktree and an isolated `/private/tmp` smoke copy through the official CLI. Because the real AppID's visitor token was expired, the isolated copy used `touristappid` only for local simulator execution; the tracked `project.config.json` remains on the real AppID. No upload or preview command was called.

The iPhone 12/13 (Pro) 80% simulator, runtime base library 3.16.2, rendered all five pages. The observed flow covered separate stage/consent selection, journey home, stage detail, one private progress record, deterministic companion response, the urgent-support card with `12356`, one future-navigation toast, and cancellation of the unconditional local-clear action. Partial checklist items remain explicitly marked `未执行`; no full-manual claim is inferred from automated coverage.

DevTools exposed one application warning on the empty onboarding state: the nullable initial stage was passed to the String `currentStageId` component property. TDD evidence:

- RED: `node --test tests/static/onboarding-copy.test.js` — 8 tests, 7 pass, 1 expected failure.
- GREEN: the same focused command — 8 tests, 8 pass, 0 fail.
- Fresh isolated-project runtime: onboarding rendered without the `currentStageId` property warning.

The remaining console messages are DevTools visitor-mode system messages (`wx.operateWXData` limitation and `webapi_getwxaasyncsecinfo` failure), not source-file stacks. Final pre-documentation verification at `40899a2` passed 107/107 tests, all JavaScript syntax checks, `git diff --check`, and the verifier with 5 pages, 5 components, 3 assets, 537004 package bytes, 17 prototype assets, and `RESULT=PASS`.
