## 1. Task 2 — Pure Wellness Record Domain

- [x] 1.1 Add failing pure-domain tests for local wake-date derivation, multiple-segment aggregation, half-open overlap rules, time and date boundaries, decimal kg/斤 normalization, stored validators, and stable date-level growth IDs.
- [x] 1.2 Run `node --test tests/domain/wellness-record.test.js` and confirm it fails because the wellness record domain does not exist.
- [x] 1.3 Implement the strict sleep and weight result-object domain, canonical kg conversion, stored validators, wake-date aggregation, and `evt_wellness_*_<YYYYMMDD>` adapters without repository or `wx` dependencies.
- [x] 1.4 Re-run the focused domain suite and confirm all tests pass before committing the Task 2 files.

## 2. Task 3 — Verified Local Storage and Full Clear

- [x] 2.1 Add failing repository and clear tests for the three exact storage keys, CRUD, same-date weight upsert, stable sleep retry, overlap rejection, malformed caches, write/read-back failures, unavailable runtime behavior, and verified deletion.
- [x] 2.2 Run the focused repository, journey-repository, and local-clear suites and confirm they fail before wellness storage is implemented.
- [x] 2.3 Implement versioned sleep, weight, and preference stores with validate-write-read-back behavior, stable identity repair, the complete public facade, and controlled `RUNTIME_UNAVAILABLE` results.
- [x] 2.4 Add all three wellness keys to full local-data clearing, update confirmation copy, and fail the overall clear when any key remains.
- [x] 2.5 Re-run all focused storage and clear tests and confirm they pass before committing the Task 3 files.

## 3. Task 4 — Sleep and Weight Recording Flows

- [x] 3.1 Add failing controller and page tests for today defaults, native date/time changes, cross-midnight display, multiple segments, overlap draft retention, duplicate-save locking, same-date weight updates, kg/斤 copy, growth pending/repair, record-page routing, record-page safe-share data exclusion, the `standard`/`large`/`extra-large` × regular/narrow layout matrix with wrapping and reachable actions, and an unchanged snapshot of stage 1–8 IDs, order, labels, record-type mappings, routes, navigation, and medical saves.
- [x] 3.2 Run the focused wellness-record and treatment-record page suites and confirm they fail before the routes and page exist.
- [x] 3.3 Add UI-only sleep and weight choices that navigate to the wellness subpackage without extending medical `EVENT_TYPES`, changing existing medical saves, or modifying any stage 1–8 definition, mapping, route, or behavior.
- [x] 3.4 Implement the record page with native pickers, stable in-flight `sessionId`, segment edit/delete behavior, canonical conversion copy, trend/reminder routes, post-save growth registration, safe sharing, and wrap-safe reachable controls in all three font modes at regular and narrow widths.
- [x] 3.5 Re-run both focused page suites and confirm they pass before committing the Task 4 files.

## 4. Task 5 — Pure Trends and Accessible Charts

- [x] 4.1 Add failing domain and page tests for exact 7/30 local-date windows, date boundaries, missing states, broken weight lines, sleep aggregation, one/equal-point geometry, kg/斤 labels, Canvas dimensions, chart/text equivalence, trends-page safe-share data exclusion, and the `standard`/`large`/`extra-large` × regular/narrow matrix with complete text alternatives and reachable controls.
- [x] 4.2 Run the focused trend suites and confirm they fail before trend projections and the page exist.
- [x] 4.3 Implement pure date-window, sleep-bar, weight-line, and Canvas-geometry projections that never synthesize or carry forward missing values.
- [x] 4.4 Implement the safe-share trend page so complete text details render before separate Canvas drawings, all three font modes remain usable at regular and narrow widths, and drawing failure retains unobscured text with the required notice and reachable retry action.
- [x] 4.5 Re-run the focused trend suites and confirm they pass before committing the Task 5 files.

## 5. Task 6 — Daily Preferences and Repeated Phone Calendar

- [x] 5.1 Add failing phone-calendar service and reminder-page tests for privacy-safe payloads; device-local next occurrence before, exactly at, and after the selected `HH:mm` plus month/year boundaries; invalid times; unsupported/denied/failed/throwing APIs; independent local preferences; explicit confirmation; fingerprints; duplicate prevention; changed-time `unknown` guidance; reminders-page safe-share data exclusion; and the `standard`/`large`/`extra-large` × regular/narrow matrix with wrapping and reachable controls.
- [x] 5.2 Run the focused phone-calendar and reminder-page suites and confirm they fail before the service and page exist.
- [x] 5.3 Implement privacy-safe daily payloads whose `startTime` is the earliest strictly future device-local occurrence of `HH:mm`—today only when the selected time is later, otherwise the next local calendar date without UTC or fixed-24-hour arithmetic—and handle `wx.addPhoneRepeatCalendar` with `added`, `denied`, `unsupported`, and `failed` device results and no repeated one-time-event fallback.
- [x] 5.4 Implement the safe-share reminder page with native time pickers, local-first saves, explicit confirmation, fingerprint persistence, retry states, old-calendar-entry deletion guidance, and wrap-safe reachable controls in all three font modes at regular and narrow widths.
- [x] 5.5 Re-run both focused reminder suites and confirm they pass before committing the Task 6 files.

## 6. Task 7 — Date-Level Wellness Growth Reconciliation

- [x] 6.1 Add failing pet repository and companion tests for sleep/weight date projection, same-date de-duplication, monotonic progress after deletion, controlled malformed-envelope failure, and exclusion of wellness values and times.
- [x] 6.2 Run the focused pet repository suite and confirm it fails before wellness storage is inspected.
- [x] 6.3 Implement a private reader for the two wellness record keys that validates envelopes and immediately projects entries to de-duplicated `evt_wellness_sleep_*` and `evt_wellness_weight_*` date IDs.
- [x] 6.4 Append those IDs inside the existing `syncPetProgress(healthEvents)` monotonic operation without changing its signature, importing subpackage code, or exposing record details to companion replies.
- [x] 6.5 Re-run the pet repository and companion page suites and confirm they pass before committing the Task 7 files.

## 7. Task 8 — Registration, Release Metadata, and Delivery Verification

- [x] 7.1 Add failing static and profile tests for exact wellness subpackage order, page inventories, safe-share wrappers and payload data exclusion on all three pages, explicit `standard`/`large`/`extra-large` root coverage, regular/narrow wrapping and no-horizontal-overflow rules, reachable action-button coverage, deterministic treatment-record builds, package headroom, displayed version `1.4.0`, and an unchanged static snapshot of stage 1–8 IDs, order, labels, record-type mappings, and routes.
- [x] 7.2 Run the focused static/profile suites and confirm they fail before registration, build, and version changes are implemented.
- [x] 7.3 Implement the deterministic treatment-record build by moving the readable controller to sources, adding the locked Terser generator and `build:record`, and proving two builds are byte-identical without reading or writing `project.config.json`.
- [x] 7.4 Register record, trends, and reminders under `subpackages/wellness`; update release inventories and version copy to `1.4.0`; enforce at least 8 KiB main-package headroom while retaining the 1.8 MiB subpackage limit.
- [x] 7.5 Run all deterministic generators, focused wellness tests, the full Node suite, strict OpenSpec validation, static/release verification, package-budget checks, and `git diff --check`.
- [ ] 7.6 Compile with the WeChat Developer Tools and verify routes, default dates, 7/30 tabs, missing values, kg/斤 conversion, Canvas behavior, denied-calendar handling, neutral share payloads, and every record/trends/reminders combination in the `standard`/`large`/`extra-large` × regular/narrow layout matrix for wrapping, no clipping/overlap/horizontal overflow, and reachable actions.
- [ ] 7.7 Complete iOS device verification for native pickers, wake-date grouping, multi-segment aggregation, same-day weight update, chart/text agreement at all font sizes, privacy-safe repeated calendar results, and once-per-category/date pet growth.
- [x] 7.8 Update the release checklist and OpenSpec checkboxes, commit the Task 8 files, obtain independent review, resolve every critical or important finding through a failing regression test, re-run delivery verification, and use the finishing workflow without merging or uploading automatically.

## 8. Final Review Fix Wave

- [x] 8.1 Add failing cross-timezone subprocess tests, then make V1 stored dates authoritative while keeping strict real-date, timestamp, interval, range, identity, and envelope validation in both wellness and private pet readers.
- [x] 8.2 Add failing direct-route tests, then enforce the existing consent contract before all page wellness reads/writes and pet syncs, with zero repository access and explicit onboarding relaunch when consent is missing, withdrawn, or unreadable.
- [x] 8.3 Add an exhaustive failing 2-kind × 1440-minute fingerprint contract, then emit fixed eight-hex fingerprints while matching same-identity legacy base-36 values and conservatively preserving changed-time `unknown` guidance.
- [x] 8.4 Add failing sleep state-machine tests, then separate stored and pending sessions, pre-validate drafts, delete pending locally, edit stored sessions by stable ID, reload by selected wake date, aggregate multiple segments, and retain failed drafts for idempotent retry.
- [x] 8.5 Add failing preference integration and merge tests, then persist preferred kg/斤 through a fresh narrow merge, restore it on record dates without data, use it in trends, and preserve latest reminder objects.
- [x] 8.6 Re-run all focused and full automated verification, deterministic builds, package-budget checks, strict OpenSpec validation, diff checks, and WeChat Developer Tools compile; record final evidence without claiming the outstanding iOS manual matrix.

## 9. Residual Final Review Fix Wave

- [x] 9.1 Use real timezone probes and failing domain/repository/pet tests to define a runtime-timezone-independent UTC-12 through UTC+14 stored-date/timestamp relationship; share the pure check without a main-package-to-subpackage dependency and fail closed before malformed wellness can write pet progress.
- [x] 9.2 Add failing LA/Shanghai no-op, cross-date rejection, and same-date identity tests; preserve persisted `wakeDate` on edits, reject moving a stored session to another wake date before update or growth, and keep stable session/growth IDs.
- [x] 9.3 Add failing same-page preferred-unit regressions; cache `preferredWeightUnit` separately from a historical record's `inputUnit`, restore it on empty dates and trends, and retain reminder metadata through fresh preference merges.
- [x] 9.4 Re-run focused and full tests, deterministic generators, strict OpenSpec validation, static/release/package verification, diff checks, and WeChat Developer Tools compile; preserve release `1.4.0` and leave the Canvas minor, iOS device work, and regular/narrow manual matrix out of this wave.

## 10. Weight Save Device Compatibility Fix

- [x] 10.1 Add failing domain and real local-repository regressions that save the reported 30 kg input with the runtime `BigInt` global unavailable.
- [x] 10.2 Replace the weight decimal conversion with an exact string-based implementation that uses no BigInt global or literal while preserving kg/斤 half-up normalization and the 1–500 kg boundary.
- [x] 10.3 Re-run focused and full automated verification, strict OpenSpec validation, package-budget checks, diff checks, and WeChat Developer Tools compile without claiming the outstanding full iOS manual matrix.
