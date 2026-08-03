# Task 6 Report: Journey Pet In-Place Response

## Outcome

- Replaced the journey page's direct companion PNG/button with the shared medium `pet-avatar` in `journey` interaction mode.
- The page binds `interact`, `motionend`, and `openhome`; tapping the pet responds in place and only the component's explicit “去小屋看看” CTA opens `/pages/companion/companion`.
- Journey companion data now contains only structured visual state: `feelingId`, `expression`, `motion`, `copy`, `nickname`, `reducedMotion`, and `petPrompt`. The journey page no longer references `assetPath`, `motionProfile`, or `/assets/companion/companion-*.png`.
- All eight saved feelings map to shared component expressions/motions. Local nickname and reduced-motion preference load even when no prompt is selected.
- Preserved the 24-hour task prompt with a dedicated `_petPrompted` session flag. First journey tap uses the separate `_journeyPetPrompted` flag, so it can replace the proactive bubble without navigating or duplicating either history write.
- First valid journey tap passes only approved structured fields into the shared safe selector. Selector, history read, and history write failures retain a neutral local acknowledgement and explicit CTA without blocking the map.
- Reply bubble wraps in large text, has no fixed height, and cannot intercept stage taps. Stage controls remain above the pet container in the stacking order.

## Package Budget and Reproducibility

Restoring the required 24-hour prompt exceeded the main-package budget by 738 bytes. The journey runtime now follows Task 5's established deterministic generation model:

- Readable authority: `sources/miniprogram/pages/journey/journey.js`
- Generator: `scripts/build-journey-page.js`
- Command: `npm run build:journey`
- Minifier: existing locked `terser@5.49.0`
- Parity coverage: `tests/static/journey-build.test.js`

Final package evidence:

- Main package: 1,883,252 bytes
- 1.8 MiB safety limit: 1,887,436 bytes
- Remaining: 4,184 bytes
- Total mini-program package: 9,472,071 bytes

## TDD Evidence

RED was observed before implementation for:

- old `assetPath`/`motionProfile` companion data;
- old direct `<image>` and direct mascot navigation;
- missing in-place first-tap interaction and session deduplication;
- missing nickname/reduced-motion loading;
- removed 24-hour proactive prompt;
- history-write fallback;
- stage/pet stacking that could intercept stage taps;
- missing deterministic journey authority/build parity.

GREEN verification:

```text
node --test tests/static/journey-build.test.js tests/pages/journey-page.test.js tests/static/journey-pages.test.js tests/domain/companion-state.test.js tests/domain/pet-interaction.test.js
41 tests, 41 passed

npm test
394 tests, 394 passed

npm run verify
RESULT=PASS
```

This report originally stated that `git diff --check` passed. Final branch review later found one trailing space in the implementation plan that predated Task 6; the final-fix report records its removal and the fresh branch-wide check.

## Concerns

- The main package has only 4,184 bytes of remaining safety-budget headroom. Future main-package work should continue using package-aware verification and avoid adding uncompressed page runtime.

## Fix Round 1

Review exposed three integration defects, each reproduced with a failing test before the fix:

1. **CTA gesture timing**
   - Root cause: `pet-avatar` opened `openHomeVisible` after every normalized gesture in journey mode, while the page accepted only `journey-tap`.
   - Fix: journey long-press and stroke now consume their synthetic tap without emitting an interaction or opening the CTA. A genuine zone tap still emits exactly one sanitized `journey-tap` and then exposes the CTA.

2. **Eight-stage layout**
   - Root cause: the 240rpx pet, 88rpx CTA, and growing reply were absolutely positioned inside the fixed 1125rpx clipped map. Several stage variants were clipped or overlapped stage controls.
   - Fix: the map now owns only the eight stage buttons. The pet, CTA, and reply render in a stable 696rpx companion panel immediately after the map in ordinary document flow. Stage 4 was moved fully inside the map. Static rectangle tests verify all eight 220×136rpx stage targets are in bounds and mutually non-overlapping; component geometry verifies the 240rpx pet and 88rpx CTA, while the reply has no fixed height and wraps.

3. **24-hour async side effects**
   - Root cause: the controller persisted task reply history before the page load token and first-tap state could decide whether that copy was displayed.
   - Fix: the controller returns only a privacy-safe `{ replyId, text }` candidate and performs no history write. The page writes only after its token wins, first-tap has not taken precedence, and the task copy is synchronously committed to the UI. Overlapping `onShow → onHide → onShow` loads now display and write once; a first-tap response that wins while task loading prevents the hidden task reply from being recorded.

Fix-round focused evidence before the final full run:

```text
node --test tests/static/components.test.js tests/pages/journey-page.test.js tests/static/journey-pages.test.js tests/static/journey-build.test.js tests/domain/companion-state.test.js tests/domain/pet-interaction.test.js
63 tests, 63 passed

Main package: 1,883,331 bytes
Remaining under 1.8 MiB: 4,105 bytes
```

Final fix-round verification:

```text
npm run build:journey && npm test && npm run verify
397 tests, 397 passed
RESULT=PASS

Main package: 1,883,331 bytes
Remaining under 1.8 MiB: 4,105 bytes
Total mini-program package: 9,472,150 bytes
```
