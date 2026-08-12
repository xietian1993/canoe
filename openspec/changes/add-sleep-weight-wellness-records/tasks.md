## 1. Task 2 — Pure Wellness Record Domain

- [ ] 1.1 Add failing pure-domain tests for local wake-date derivation, multiple-segment aggregation, half-open overlap rules, time and date boundaries, decimal kg/斤 normalization, stored validators, and stable date-level growth IDs.
- [ ] 1.2 Run `node --test tests/domain/wellness-record.test.js` and confirm it fails because the wellness record domain does not exist.
- [ ] 1.3 Implement the strict sleep and weight result-object domain, canonical kg conversion, stored validators, wake-date aggregation, and `evt_wellness_*_<YYYYMMDD>` adapters without repository or `wx` dependencies.
- [ ] 1.4 Re-run the focused domain suite and confirm all tests pass before committing the Task 2 files.

## 2. Task 3 — Verified Local Storage and Full Clear

- [ ] 2.1 Add failing repository and clear tests for the three exact storage keys, CRUD, same-date weight upsert, stable sleep retry, overlap rejection, malformed caches, write/read-back failures, unavailable runtime behavior, and verified deletion.
- [ ] 2.2 Run the focused repository, journey-repository, and local-clear suites and confirm they fail before wellness storage is implemented.
- [ ] 2.3 Implement versioned sleep, weight, and preference stores with validate-write-read-back behavior, stable identity repair, the complete public facade, and controlled `RUNTIME_UNAVAILABLE` results.
- [ ] 2.4 Add all three wellness keys to full local-data clearing, update confirmation copy, and fail the overall clear when any key remains.
- [ ] 2.5 Re-run all focused storage and clear tests and confirm they pass before committing the Task 3 files.

## 3. Task 4 — Sleep and Weight Recording Flows

- [ ] 3.1 Add failing controller and page tests for today defaults, native date/time changes, cross-midnight display, multiple segments, overlap draft retention, duplicate-save locking, same-date weight updates, kg/斤 copy, growth pending/repair, and record-page routing.
- [ ] 3.2 Run the focused wellness-record and treatment-record page suites and confirm they fail before the routes and page exist.
- [ ] 3.3 Add UI-only sleep and weight choices that navigate to the wellness subpackage without extending medical `EVENT_TYPES` or changing existing medical saves.
- [ ] 3.4 Implement the font-size-aware record page with native pickers, stable in-flight `sessionId`, segment edit/delete behavior, canonical conversion copy, trend/reminder routes, and post-save growth registration.
- [ ] 3.5 Re-run both focused page suites and confirm they pass before committing the Task 4 files.

## 4. Task 5 — Pure Trends and Accessible Charts

- [ ] 4.1 Add failing domain and page tests for exact 7/30 local-date windows, date boundaries, missing states, broken weight lines, sleep aggregation, one/equal-point geometry, kg/斤 labels, Canvas dimensions, and chart/text equivalence.
- [ ] 4.2 Run the focused trend suites and confirm they fail before trend projections and the page exist.
- [ ] 4.3 Implement pure date-window, sleep-bar, weight-line, and Canvas-geometry projections that never synthesize or carry forward missing values.
- [ ] 4.4 Implement the font-size-aware trend page so complete text details render before separate Canvas drawings, and drawing failure retains text with the required notice and retry action.
- [ ] 4.5 Re-run the focused trend suites and confirm they pass before committing the Task 5 files.

## 5. Task 6 — Daily Preferences and Repeated Phone Calendar

- [ ] 5.1 Add failing phone-calendar service and reminder-page tests for privacy-safe payloads, next occurrence, invalid times, unsupported/denied/failed/throwing APIs, independent local preferences, explicit confirmation, fingerprints, duplicate prevention, and changed-time `unknown` guidance.
- [ ] 5.2 Run the focused phone-calendar and reminder-page suites and confirm they fail before the service and page exist.
- [ ] 5.3 Implement privacy-safe daily payloads and `wx.addPhoneRepeatCalendar` handling with `added`, `denied`, `unsupported`, and `failed` device results and no repeated one-time-event fallback.
- [ ] 5.4 Implement the font-size-aware reminder page with native time pickers, local-first saves, explicit confirmation, fingerprint persistence, retry states, and old-calendar-entry deletion guidance.
- [ ] 5.5 Re-run both focused reminder suites and confirm they pass before committing the Task 6 files.

## 6. Task 7 — Date-Level Wellness Growth Reconciliation

- [ ] 6.1 Add failing pet repository and companion tests for sleep/weight date projection, same-date de-duplication, monotonic progress after deletion, controlled malformed-envelope failure, and exclusion of wellness values and times.
- [ ] 6.2 Run the focused pet repository suite and confirm it fails before wellness storage is inspected.
- [ ] 6.3 Implement a private reader for the two wellness record keys that validates envelopes and immediately projects entries to de-duplicated `evt_wellness_sleep_*` and `evt_wellness_weight_*` date IDs.
- [ ] 6.4 Append those IDs inside the existing `syncPetProgress(healthEvents)` monotonic operation without changing its signature, importing subpackage code, or exposing record details to companion replies.
- [ ] 6.5 Re-run the pet repository and companion page suites and confirm they pass before committing the Task 7 files.

## 7. Task 8 — Registration, Release Metadata, and Delivery Verification

- [ ] 7.1 Add failing static and profile tests for exact wellness subpackage order, page inventories, safe sharing, global font size, action-button coverage, deterministic treatment-record builds, package headroom, and displayed version `1.4.0`.
- [ ] 7.2 Run the focused static/profile suites and confirm they fail before registration, build, and version changes are implemented.
- [ ] 7.3 Implement the deterministic treatment-record build by moving the readable controller to sources, adding the locked Terser generator and `build:record`, and proving two builds are byte-identical without reading or writing `project.config.json`.
- [ ] 7.4 Register record, trends, and reminders under `subpackages/wellness`; update release inventories and version copy to `1.4.0`; enforce at least 8 KiB main-package headroom while retaining the 1.8 MiB subpackage limit.
- [ ] 7.5 Run all deterministic generators, focused wellness tests, the full Node suite, strict OpenSpec validation, static/release verification, package-budget checks, and `git diff --check`.
- [ ] 7.6 Compile with the WeChat Developer Tools and verify routes, default dates, 7/30 tabs, missing values, kg/斤 conversion, Canvas behavior, and denied-calendar handling in the simulator.
- [ ] 7.7 Complete iOS device verification for native pickers, wake-date grouping, multi-segment aggregation, same-day weight update, chart/text agreement at all font sizes, privacy-safe repeated calendar results, and once-per-category/date pet growth.
- [ ] 7.8 Update the release checklist and OpenSpec checkboxes, commit the Task 8 files, obtain independent review, resolve every critical or important finding through a failing regression test, re-run delivery verification, and use the finishing workflow without merging or uploading automatically.
