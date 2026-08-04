# Task 9 Report: Mouth-Anchored Replies and Distinct Celebration Animation

## Status

Completed and committed as `bb39b74` (`feat: celebrate treatment records with xiaozhou`).

## Implementation

- Replaced the companion page's lower reply panel with the shared `pet-speech-bubble`, positioned at Xiaozhou's mouth. The scene exposes one bubble, a bubble close action, and a blank-scene dismissal layer.
- Added narrow-screen pointer/anchor flipping, extra-large-text spacing that keeps pet controls clear, and bounded internal bubble scrolling while preserving the existing one-shot bounce and fade-only reduced-motion treatment.
- Rebuilt the calendar pet feedback card as a single watercolor Xiaozhou scene with a mouth-anchored shared bubble. No alternate character or new image asset was introduced.
- Added `treatment-celebrate` and `treatment-milestone` to the existing avatar motion API and `motionRun` restart/`motionend` contract.
- Ordinary completion performs one 24rpx jump, 1.07 scale, 7deg sway, smile, arm opening, scarf lift, and leaf expansion over 1.8s. Milestones perform unequal 26rpx/20rpx jumps with turn, arm wave, scarf lift, and leaf expansion over 2.3s.
- Added a finite, pointer-inert warm glow/spark/petal layer behind the pet and bubble. The avatar's validated root motion end removes the layer and returns Xiaozhou to `breathe`.
- Reduced motion uses a static warm layer and smile with no displacement, rotation, scale, or firework expansion; it stays available with the textual feedback until dismissal.
- Integrated the existing celebration selector after explicit current-occurrence completion convergence. Historical completion, reconciliation, repair, skip, cancel, and non-current actions do not enter the celebration path.
- Changed ordinary acknowledgement to `occurrence:<occurrenceId>` while retaining milestone keys per plan. Repository validation binds occurrence acknowledgement keys to the matching plan.
- Celebration feedback is committed to the view through the `setData` render callback before acknowledgement persistence. In-memory keys prevent same-session replay even if persistence fails, and a controlled status message exposes that failure.
- Added a dismissal revision guard so an async celebration-state read cannot revive feedback after the user closes it or leaves/reloads the page.
- Ran `npm run build:companion`; the readable companion JavaScript authority was unchanged and the checked-in generated runtime remained byte-exact with it.

## TDD Evidence

- Initial RED: the focused/domain/repository command reported 9 expected failures for missing mouth anchors, component registration, new motions/amplitude, celebration layer/reduced substitute, page acknowledgement behavior, and occurrence-scoped acknowledgement keys.
- Concurrency RED: dismissing while `getCelebrationState` was pending revived the feedback; the new revision guard made the regression pass.
- Render-order RED: acknowledgement observed updated data before the view-render callback; `setDataAfterRender` now waits for the callback before writing celebration state.
- Repository RED: an occurrence key belonging to another plan was accepted; plan-bound validation now rejects it with `INVALID_CELEBRATION`.

## Verification

- Exact Task 9 focused suite: 164 passed, 0 failed.
- Extended focused suite including celebration domain and repository coverage: 191 passed, 0 failed.
- Full suite: `npm test` — 646 passed, 0 failed.
- Release verification: `npm run verify` — `RESULT=PASS`; 17 pages, 9 components, 21 assets, 9,324,325 packaged bytes.
- `npm run build:companion` produced no companion JavaScript diff.
- `node --check` passed for the changed calendar, celebration-domain, and treatment-plan repository JavaScript.
- `git diff --check` and staged `git diff --cached --check` passed before commit.

## Scope Notes

- The celebration domain and local treatment-plan repository were necessarily extended beyond the brief's primary file list so the specified per-occurrence ordinary acknowledgement could be persisted safely; their focused tests were updated in the same commit.
- No dependency, audio, GIF, timer, plan document, progress ledger, generated companion JavaScript, asset, branch integration, push, or release action was added.

## Fix Round 1

- Replaced nominal `totalCount - completedCount` final-selection logic with inspection of the repository's effective plan instances. Any active `pending` or `needs-review` row, including a retained reschedule or changed-rule row, prevents `final`; completion history is capped only for milestone selection. The existing rolling 90-day materialization read and failure fallback to no celebration remain intact.
- Added a regression for three completed history rows plus one effective pending row under a nominal count of three. It now produces occurrence-scoped ordinary feedback and never acknowledges `final`.
- Added a structural reply spacer before companion controls for large, extra-large, and narrow layouts. Static bounds checks include the shared bubble's 320rpx internal scroll area and verify the reserved/container height clears the bubble chrome while preserving the mouth anchor and compact standard layout.
- Added a shared canonical treatment-occurrence ID validator and reused it for celebration keys. Mixed-case and hyphenated canonical IDs now validate and repository acknowledgement state roundtrips `occurrence:toc_tpl_Upper-Case_0001`; malformed and trailing-content keys remain rejected.
- TDD RED: the four focused files produced 5 expected failures covering the false final, missing large/narrow layout bounds, and mixed-case/hyphen key validation/roundtrip.
- Focused verification: 133 passed, 0 failed.
- Full verification: `npm test` — 649 passed, 0 failed; `npm run verify` — `RESULT=PASS`, 9,325,408 packaged bytes; `git diff --check` passed.
