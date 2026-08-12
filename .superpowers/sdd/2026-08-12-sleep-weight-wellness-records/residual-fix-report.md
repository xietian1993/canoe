# Sleep / weight wellness residual final-review fix report

Date: 2026-08-12

Workspace: `/Users/xietian/Documents/protection/canoe/.worktrees/main-preview`

Branch: `codex/awareness-date-picker`

Release: `1.4.0`

Implementation commit: `66072332e332321cc7133f25a0cc5942908a47a5` (`fix: close wellness residual review findings`)

## Outcome

The three user-authorized residual Important findings are fixed through probe-first root-cause analysis, failing regressions, minimum implementation, focused GREEN, and full delivery verification. No merge, push, upload, Canvas-minor work, iOS device verification, or regular/narrow manual matrix work was performed.

The pre-existing dirty `project.config.json` was never staged or committed. Its SHA-256 remained byte-identical before and after builds and WeChat CLI work:

```text
08434f411e24565dea6ca969790958431208c890f51f1393cb4b6bd80457422a  project.config.json
```

## Root causes and fixes

### 1. A valid but impossible stored date could project pet growth

Root-cause probes showed that the V1 wellness and private pet readers validated a stored date as a real calendar day but did not validate that it could represent the paired timestamp. A 2026 timestamp combined with `2099-12-31` therefore passed wellness reads and produced `evt_wellness_*_20991231`.

The current JavaScript timezone probes confirmed the supported real civil extrema `Pacific/Kiritimati` (UTC+14) and `Etc/GMT+12` (UTC-12), and separately reproduced Shanghai versus Los Angeles/New York date projection changes. The production check deliberately does not use `Intl`, `getTimezoneOffset`, or the runtime's current timezone. For stored date D it accepts timestamp T exactly when:

```text
T >= Date.UTC(D) - 14 hours
T <  Date.UTC(next D) + 12 hours
```

This is the union boundary in which D can be a civil date under a reasonable global offset. It is implemented as a small pure main-package helper using only integer timestamps and `Date.UTC`, primitives supported by the WeChat JavaScript runtime. Both the wellness subpackage validators and main-package private pet reader use the same helper, so there is no main-package-to-subpackage dependency and no duplicated relationship logic.

Stored `wakeDate`/`wakeAt` and `localDate`/`measuredAt` pairs outside the boundary now fail closed. Real Shanghai-to-LA/NY records and the UTC-12/UTC+14 boundaries pass. Invalid calendar dates, invalid/unrepresentable timestamps, future `measuredAt`, intervals, ranges, identities, and envelopes continue to fail. Pet reconciliation validates wellness before progress migration or write, so malformed wellness leaves progress absent/unchanged.

### 2. Persisted sleep edits could create a second monotonic growth date

Root-cause tracing showed that the edit controller neither fresh-read the stored session nor retained its authoritative `wakeDate`; it trusted the repository result re-derived in the current timezone and registered growth from that date. Editing a stable session across timezones could therefore add a second date-level growth ID.

The controller now fresh-reads the stable session, preserves the original stored `wakeDate`, rejects a requested cross-wake-date edit before repository update or growth registration, and registers only the original date-level growth ID after a successful same-date update. The repository also preserves the stored date and independently rejects a new wake timestamp that cannot plausibly belong to it. The page keeps the stored and current-local edit dates separately and presents explicit delete-and-recreate guidance:

```text
已保存的睡眠不能改到另一个起床日期；如需改日期，请删除后按新日期新增。
```

A Shanghai session saved without changing its instant in Los Angeles retains its original `wakeDate`, stable `sessionId`, and one growth ID. Same-wake-date updates call `updateSleepSession` and do not duplicate growth. Cross-date edits cause zero update and zero growth calls. Existing deletion-does-not-roll-back-growth semantics remain unchanged.

### 3. Historical `inputUnit` could overwrite the effective preferred unit

Root-cause tracing showed one page field, `weightUnit`, represented both the active record's stored input unit and the user's durable preference. Opening an older kg record after selecting 斤 replaced that field; moving to an empty date then reused kg instead of the preference.

The controller/page state now caches `preferredWeightUnit` separately. A date with a record may display its stored `inputUnit` without changing the cached preference; an empty date restores the preference. Only an active unit change or a successful post-save preference update changes the cached preference and persists through the existing fresh-read narrow merge. Tests cover the same-page 斤 → historical kg → empty-date 斤 flow, active changes, cross-date behavior, trend labels, and preservation of the latest complete reminder metadata.

## TDD evidence

### RED

Initial focused command:

```sh
node --test tests/domain/stored-local-date.test.js tests/domain/wellness-record.test.js tests/repositories/wellness-cross-timezone.test.js tests/repositories/local-wellness-repository.test.js tests/repositories/local-pet-repository.test.js tests/pages/wellness-record-page.test.js
```

Raw summary before implementation:

```text
tests 66
pass 59
fail 7
```

The failures matched the intended gaps: missing relation helper; impossible 2099/1900 pairs accepted; cross-date edit updated and wrote growth; edit-date UI did not report the policy; preferred state was absent; LA no-op edit changed `2026-08-12` to `2026-08-11`; and unrelated stored dates were accepted by cross-timezone reads/reconciliation.

The controller regression was then strengthened with a forged `authoritativeWakeDate`; the named test still failed before implementation because the controller accepted the cross-date input (`expected false`, `actual true`).

### GREEN

The initial focused suite after the minimum implementation reported:

```text
tests 67
pass 67
fail 0
```

Expanded focused command:

```sh
node --test tests/domain/stored-local-date.test.js tests/domain/wellness-record.test.js tests/domain/wellness-trend.test.js tests/repositories/local-wellness-repository.test.js tests/repositories/wellness-repository.test.js tests/repositories/wellness-cross-timezone.test.js tests/repositories/local-pet-repository.test.js tests/pages/wellness-consent-guard.test.js tests/pages/wellness-record-page.test.js tests/pages/wellness-trends-page.test.js tests/pages/wellness-reminders-page.test.js tests/services/wellness-phone-calendar.test.js
```

Final raw summary:

```text
tests 110
pass 110
fail 0
duration_ms 305.360917
```

This expanded suite specifically retains the consent guards, reminder fingerprint migration/state machine, trend preference, reminder merge, private pet, and phone calendar regression coverage.

## Full delivery verification

### Deterministic generated runtimes

The four generators ran twice:

```sh
npm run build:sharing
npm run build:companion
npm run build:journey
npm run build:record
```

Both rounds produced the same SHA-256 values:

```text
4341c9b449fd69bf5dcff588958de3365ae6f4e3455844a66d1905a483a18863  miniprogram/services/page-sharing.js
0f2a2084cca3ae8f542d9693812a255e39ed5bc4ce7fcc4587d35dbe7509858d  miniprogram/pages/companion/companion.js
a0269a0a8599ae84dda947f4d9c2296619048abc9304cc7d25644450cbc80eae  miniprogram/pages/journey/journey.js
453897e88936686832de34045d4b9d4df04c8c4eee110d19db310d4313305871  miniprogram/pages/treatment-record/treatment-record.js
```

### Full Node suite

Command: `npm test`

```text
tests 914
pass 914
fail 0
duration_ms 5823.246791
```

### OpenSpec and diff checks

Commands:

```sh
openspec validate add-sleep-weight-wellness-records --strict
git diff --check
```

Results:

```text
Change 'add-sleep-weight-wellness-records' is valid
git diff --check: exit 0, no output
```

OpenSpec design/spec/tasks now record the global stored-date relationship, no-cross-wake-date persisted edit policy, and separated preferred unit. Existing tasks 7.6 and 7.7 remain unchecked.

### Static/release/package verification

Command: `npm run verify`

```text
pages=30
components=10
assets=24
package_bytes=10112186
main_package_bytes=1879156
subpackage=subpackages/wellness bytes=115803
RESULT=PASS
```

The enforced main-package ceiling is `1.8 MiB - 8192 = 1,879,244` bytes. The final main package is 88 bytes below that ceiling and retains 8,280 bytes below 1.8 MiB.

During implementation the first verification measured 1,879,824 bytes (580 bytes over the enforced ceiling). Extracting a validation-heavy helper was unnecessarily expensive, so the existing callers retained their strict date/timestamp checks and the shared helper was reduced to the single relationship responsibility. A second verification measured 1,879,261 bytes (17 bytes over). Safe deterministic minification and identifier tightening then produced the final 1,879,156-byte PASS without dropping validation.

### WeChat Developer Tools CLI

Commands:

```sh
'/Applications/wechatwebdevtools.app/Contents/MacOS/cli' open --project '/Users/xietian/Documents/protection/canoe/.worktrees/main-preview' --port 19308 --lang en
'/Applications/wechatwebdevtools.app/Contents/MacOS/cli' auto --project '/Users/xietian/Documents/protection/canoe/.worktrees/main-preview' --port 19308 --lang en --trust-project
```

Raw success lines:

```text
✔ IDE server has started, listening on http://127.0.0.1:19308
✔ open
✔ Using AppID: wxb5e471c1eba2d869
✔ auto
```

Both commands exited 0. `project.config.json` retained the SHA-256 shown at the start of this report.

## Self-review and scope

- The shared helper contains only the timezone-independent date/timestamp relationship; strict calendar/timestamp/envelope validation remains in both consumers.
- Main-package pet code imports only another main-package domain helper; wellness subpackage code may safely import that main helper. No main-package-to-subpackage dependency was introduced.
- Malformed wellness is rejected before pet progress migration/write.
- Persisted sleep cross-date rejection happens before repository update and before growth registration; same-date growth remains idempotent through the stable event ID.
- `preferredWeightUnit` is separate from the displayed record unit; successful persistence uses the existing fresh-read merge, so reminder objects remain intact.
- Consent guards and fixed-width/migration-safe reminder fingerprint behavior stayed covered and green.
- Release remains `1.4.0`.
- The Canvas hit-testing/hour-axis/weight-delta minor, iOS device verification, and regular/narrow manual matrix were not changed or claimed.
- Only scoped implementation/spec/test files were staged in the implementation commit. The user's dirty `project.config.json` was excluded.

## Remaining concerns

The main-package budget passes the required guard but has only 88 bytes of margin beyond the enforced floor. Any later main-package change should run `npm run verify` immediately and preferably reclaim additional margin. The still-unchecked iOS device verification and manual regular/narrow visual matrix remain release-owner work; they were explicitly outside this residual fix wave.
