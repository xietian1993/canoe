# Final Review Fix Wave Report

Date: 2026-08-12

Workspace: `/Users/xietian/Documents/protection/canoe/.worktrees/main-preview`

Branch: `codex/awareness-date-picker`

Primary fix commit: `292554c` (`fix: close wellness final review findings`)

Release version: `1.4.0` (unchanged)

## Outcome

All five Important final-review findings were reproduced with failing regression tests and fixed. The final focused suite passes 105/105 and the full suite passes 909/909. Strict OpenSpec validation, deterministic generators, the static/release/package verifier, diff checks, and WeChat Developer Tools CLI compile/simulator launch all pass. No merge, push, upload, cloud initialization, or worktree cleanup was performed.

The pre-existing user change in `project.config.json` was never staged or committed. Its SHA-256 remained `08434f411e24565dea6ca969790958431208c890f51f1393cb4b6bd80457422a` before and after Developer Tools verification.

## Finding 1 — Cross-timezone stored-date authority

RED:

```text
node --test tests/repositories/wellness-cross-timezone.test.js tests/domain/wellness-record.test.js tests/repositories/local-wellness-repository.test.js tests/repositories/local-pet-repository.test.js
FAIL — cross-timezone fixture read reported result.good.sleep.ok=false.
```

GREEN:

```text
45 tests, 45 pass, 0 fail
```

- Creation still derives `wakeDate` and validates the input `localDate` in the current timezone.
- V1 readers now treat valid stored `wakeDate`/`localDate` as authoritative instead of re-deriving them in the reader's current timezone.
- Real calendar dates, safe timestamps, sleep interval/duration/future relationships, value ranges, identities, uniqueness, overlap, and envelopes remain strict.
- The private main-package wellness validators in `local-pet-repository.js` follow the same rule.
- A subprocess fixture created in `Asia/Shanghai` reads and reconciles successfully in `America/Los_Angeles`; `2026-02-30` still fails wellness reads and pet reconciliation.

## Finding 2 — Wellness consent guard

RED:

```text
node --test tests/pages/wellness-consent-guard.test.js
4 tests: 1 pass, 3 fail — direct record/trends/reminders routes accessed repositories instead of failing closed.
```

GREEN:

```text
4 tests, 4 pass, 0 fail
```

- Added one shared subpackage guard that reuses `isAcceptedConsent` and the existing journey repository contract without creating a main-package dependency on subpackage code.
- Record, trends, and reminders now validate a fresh journey profile before every page operation that can read/write wellness data or synchronize pet progress.
- Missing profile, withdrawn consent, malformed/missing accepted consent, and profile-read failure return `WELLNESS_CONSENT_REQUIRED`, explicitly relaunch `/pages/onboarding/onboarding`, and make zero wellness/pet calls.
- Pending-draft deletion remains local-only and therefore needs no repository access; neutral share hooks remain static and make no local-data calls.

## Finding 3 — Fixed-width reminder fingerprint

RED:

```text
node --test tests/services/wellness-phone-calendar.test.js
FAIL — generated value such as fp_112lu82 did not match /^fp_[0-9a-f]{8}$/.
```

GREEN:

```text
node --test tests/services/wellness-phone-calendar.test.js tests/pages/wellness-reminders-page.test.js tests/repositories/local-wellness-repository.test.js
40 tests, 40 pass, 0 fail
```

- New fingerprints are `fp_` plus exactly eight padded lowercase hexadecimal characters.
- The exhaustive 2-kind × 1440-minute contract proves 2880 repository-safe, stable, collision-free identities with category isolation.
- Same-identity legacy base-36 V1 fingerprints still match and prevent duplicates.
- A changed fingerprint remains conservative: preferences enter/remain `unknown`, native add is not repeated blindly, and old-calendar deletion guidance is shown.

## Finding 4 — Sleep page state machine

RED:

```text
node --test --test-name-pattern='sleep drafts|pending sleep|editing a persisted|changing wake date|failed sleep save|sleep page labels' tests/pages/wellness-record-page.test.js
6 tests, 0 pass, 6 fail
```

GREEN:

```text
New state-machine regressions: 6 tests, 6 pass, 0 fail
Complete record-page suite: 15 tests, 15 pass, 0 fail
```

- Stored and pending collections are separate in state and WXML; saved totals include stored segments only.
- Domain validation occurs before a draft is added, so zero-length, future, over-24-hour, and overlapping segments never look saved.
- Pending deletion is local-only with zero repository calls.
- Stored selection populates the editor and calls `updateSleepSession` with the stable ID.
- Wake-date changes fresh-read, filter, display, and aggregate all segments for only that date, including cross-midnight records.
- The save lock is established before asynchronous consent work. Failed or uncertain drafts retain the same stable ID; retries are idempotent; successfully saved drafts are promoted while later failed drafts remain pending.

## Finding 5 — Durable preferred weight unit

RED:

```text
node --test --test-name-pattern='preferred weight unit|public wellness facade|weight unit fresh-merges' tests/repositories/local-wellness-repository.test.js tests/repositories/wellness-repository.test.js tests/pages/wellness-record-page.test.js
3 tests, 0 pass, 3 fail — narrow helper absent, facade inventory missing, cross-date page integration unavailable.
```

GREEN:

```text
3 tests, 3 pass, 0 fail
```

- `updatePreferredWeightUnit(unit)` validates kg/斤, fresh-reads the full preferences document, changes only the preferred unit/timestamp, and verifies the complete merged document.
- The public facade exposes the narrow helper.
- Unit selection and successful weight save persist the preference.
- A record date without a weight restores the preference, and trends use the same preference for kg/斤 labels while canonical storage remains kg.
- Integration coverage proves a concurrent reminder update survives the unit write with both latest reminder objects intact.

## Final Verification Evidence

### Focused and full tests

```text
node --test tests/domain/wellness-record.test.js tests/domain/wellness-trend.test.js tests/repositories/local-wellness-repository.test.js tests/repositories/wellness-repository.test.js tests/repositories/wellness-cross-timezone.test.js tests/repositories/local-pet-repository.test.js tests/pages/wellness-consent-guard.test.js tests/pages/wellness-record-page.test.js tests/pages/wellness-trends-page.test.js tests/pages/wellness-reminders-page.test.js tests/services/wellness-phone-calendar.test.js
tests 105; pass 105; fail 0

npm test
tests 909; pass 909; fail 0; duration_ms 6032.670292
```

Baseline before this wave was 895/895; this wave adds 14 passing regressions.

### Deterministic builds

The following commands completed twice without changing output hashes:

```text
npm run build:sharing
npm run build:companion
npm run build:journey
npm run build:record
```

```text
4341c9b449fd69bf5dcff588958de3365ae6f4e3455844a66d1905a483a18863  miniprogram/services/page-sharing.js
0f2a2084cca3ae8f542d9693812a255e39ed5bc4ce7fcc4587d35dbe7509858d  miniprogram/pages/companion/companion.js
a0269a0a8599ae84dda947f4d9c2296619048abc9304cc7d25644450cbc80eae  miniprogram/pages/journey/journey.js
453897e88936686832de34045d4b9d4df04c8c4eee110d19db310d4313305871  miniprogram/pages/treatment-record/treatment-record.js
```

### Strict specification and release verification

```text
openspec validate add-sleep-weight-wellness-records --strict
Change 'add-sleep-weight-wellness-records' is valid

npm run verify
RESULT=PASS
pages=30; components=10; assets=24
package_bytes=10109570
main_package_bytes=1878913
subpackage=subpackages/wellness bytes=113430

git diff --check
PASS (no output)
```

The 1.8 MiB main-package limit has 8,523 bytes total headroom. This is 331 bytes beyond the required 8 KiB reserve, improving the prior 5-byte guard margin by about 326 bytes. The saving came from deterministic re-minification after removing the obsolete private timezone-derivation helper from the main-package pet repository.

### WeChat Developer Tools

```text
'/Applications/wechatwebdevtools.app/Contents/MacOS/cli' open --project '/Users/xietian/Documents/protection/canoe/.worktrees/main-preview' --port 19308 --lang en
✔ open

'/Applications/wechatwebdevtools.app/Contents/MacOS/cli' auto --project '/Users/xietian/Documents/protection/canoe/.worktrees/main-preview' --port 19308 --trust-project --lang en
✔ Using AppID: wxb5e471c1eba2d869
✔ auto
```

Both commands exited 0. The fresh Developer Tools log contains `restart appservice compile` and `simulator launch success` with SDK 3.16.2. It also contains the same environment-only optional-plugin manifest and duplicate CLI-server noise recorded in Task 8; these did not prevent compile or simulator launch and are not application build errors.

## Self-review

- Reviewed all staged production, test, OpenSpec, and generated/minified diffs after final verification.
- Confirmed `project.config.json` was absent from the staged file list and the primary fix commit.
- Confirmed OpenSpec final-fix tasks are checked only for completed automated work; original manual layout/device items 7.6 and 7.7 remain unchecked.
- Confirmed no version drift from `1.4.0`, no subpackage-to-main illegal import, no raw health values introduced into pet/calendar/share payloads, and no merge/push/upload action.
- No unresolved Critical or Important finding remains from the final review package.

## Remaining concerns

1. The previously recorded minor chart enhancements (Canvas hit testing, sleep hour axis, weight delta presentation) remain deferred; text alternatives preserve current accessibility/data semantics.
2. Full regular-width simulator layout evidence and iOS physical-device verification remain unchecked and require user-present/manual execution; this report does not claim them.
3. Main package now meets the required reserve with 331 bytes beyond its guard. Future main-package changes must continue running `npm run verify`.
4. Developer Tools logged optional-plugin/duplicate-server environment noise despite successful compile and simulator launch.

## Branch disposition

Per the explicit instruction, the named-branch worktree is kept as-is. Nothing was merged, pushed, uploaded, or removed.
