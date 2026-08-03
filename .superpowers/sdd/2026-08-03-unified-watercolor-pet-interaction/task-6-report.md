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

`git diff --check` also passed.

## Concerns

- The main package has only 4,184 bytes of remaining safety-budget headroom. Future main-package work should continue using package-aware verification and avoid adding uncompressed page runtime.
