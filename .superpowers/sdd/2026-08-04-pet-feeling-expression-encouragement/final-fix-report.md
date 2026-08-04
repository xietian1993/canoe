# Final review fix report

Date: 2026-08-04
Branch: `codex/electronic-pet-v1-1`

## Scope and outcomes

1. Stale pet-motion ownership
   - Added a page regression for dismissing interaction run 1, showing a newer ordinary `lower-head` feeling response, and then receiving delayed run-1 `motionend`.
   - RED: targeted test failed because the stale event changed `motion` from `lower-head` to `breathe`.
   - Fix: ordinary finite poses now claim a new monotonic `motionRun`; base restoration clears ownership; `onPetMotionEnd` accepts only the current explicit owner token; consumed quiet motions also release ownership. Home reload, feeling, intent, task preparation, and snooze poses use the same ownership path.
   - GREEN: the new regression passed together with previous-run, old-run, queued-run, and reduced-motion coverage.

2. Clock rollback in encouragement cooldown
   - Added the boundary `shownAt = now + 1` for a prior encouragement.
   - RED: eligibility returned `true` because future history was filtered out.
   - Fix: valid future encouragement entries remain in latest-history calculation, making a rolled-back clock fail closed inside cooldown.
   - GREEN: all 15 feeling-presentation tests passed, including the exact six-hour boundary and packed history.

3. Hidden-page welcome history
   - Added a page/controller regression that cancels a load while dialogue history is pending.
   - RED: the cancelled load still wrote welcome reply `r59x54`.
   - Fix: the controller selects but no longer persists the welcome. The page records it only after its load token wins and the reply is applied visibly, using the same repository instance used for that load.
   - GREEN: the cancelled load produced zero writes, no visible reply, and no `_welcomed` marker.

4. Companion-home semantic allowlist
   - Added a synthetic normalized `journey-tap` page regression.
   - RED: companion home performed one history read/selection and counted the interaction.
   - Fix: companion home accepts only `tap`, `long-press`, `stroke`, and `item` after shared normalization.
   - GREEN: `journey-tap` produced zero reads, zero selections, zero success count, and no reply; supported semantic interaction tests stayed green.

5. Encouragement selector retry coverage
   - Added an explicit four-interaction regression: the first eligible encouragement selection returns unavailable at interaction 3, the ordinary fallback is displayed and counted, and interaction 4 retries and displays encouragement.
   - Existing product behavior was already GREEN, confirming this review item was a test gap rather than a product defect.
   - Mutation RED: temporarily suppressing eligibility after count 3 made the new test fail with one selector call instead of two.
   - Restore GREEN: real logic produced two encouragement attempts, three ordinary displays, success count 4, and one displayed encouragement on interaction 4.

## Source authority

- Edited `sources/miniprogram/pages/companion/companion.js` only for companion page product logic.
- Regenerated `miniprogram/pages/companion/companion.js` with `npm run build:companion`; the generated runtime was not hand-edited.
- `tests/static/companion-build.test.js` confirms deterministic source/runtime parity.

## Verification evidence

- `npm run build:companion` — exit 0.
- `node --test tests/domain/pet-feeling-presentation.test.js tests/pages/companion-page.test.js tests/static/companion-build.test.js` — 81 tests, 81 passed, 0 failed.
- `npm test` — 470 tests, 470 passed, 0 failed.
- `npm run verify` — `RESULT=PASS`; pages=14, components=8, assets=21, science_stages=8, science_articles=61, science_sources=30, prototype_assets=17, package_bytes=9045768.
- `git diff --check` — exit 0.

## Residual issues

None identified within the five confirmed final-review findings. No merge, push, upload, or preview action was performed.
