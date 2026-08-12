# Task 8 Release Report — Wellness Records 1.4.0

Date: 2026-08-12 (Asia/Shanghai)

Worktree: `/Users/xietian/Documents/protection/canoe/.worktrees/main-preview`

## Outcome

The release code, deterministic treatment-record build, registration, version copy, safety inventories, package guard, privacy regression, and automated delivery verification are complete. OpenSpec 7.1–7.5 are complete. OpenSpec 7.6 remains open because this environment could not switch WeChat Developer Tools to a regular-width (>500 px) simulator device, and 7.7 remains open because iOS device verification requires a user-present physical device. No upload, merge, cloud initialization, or project configuration mutation was performed.

## RED → GREEN

### RED

Command:

```text
node --test tests/static/project-structure.test.js tests/static/journey-pages.test.js tests/static/safety-boundaries.test.js tests/static/global-font-size-page-coverage.test.js tests/static/button-alignment.test.js tests/static/treatment-record-build.test.js tests/pages/profile-page.test.js
```

Result: exit 1; 70 tests, 61 passed, 9 failed. Failures demonstrated the pre-change `1.3.0` fallback, 27-page inventory, absent wellness registration/inventories, missing readable treatment-record build and `build:record`, and the old package-boundary behavior/main-package overage.

Dedicated companion privacy regression:

```text
node --test --test-name-pattern='wellness-backed pet reconciliation' tests/pages/companion-page.test.js
```

Result: exit 0; 1 passed. The test uses the real local pet repository and real wellness storage envelopes, completes wellness-backed reconciliation, records a reply, reads dialogue history/progress, and proves controller/reply/history omit `63.7`, sleep/wake/measured timestamps, and the private note while retaining only deterministic synthetic event IDs.

The three page matrix tests initially failed (3 failures) before the matrix assertions were corrected against the real wrapped page definitions and actual WXSS branches.

### GREEN

The exact focused static/profile command passed: 70 tests, 70 passed, 0 failed. The focused wellness delivery command passed: 171 tests, 171 passed, 0 failed. The full suite passed: 895 tests, 895 passed, 0 failed.

The treatment-record source is now readable under `sources/`; the checked-in runtime is generated with the repository-locked Terser `5.49.0` and exact `{ compress: true, mangle: true }` options. Two consecutive `npm run build:record` executions produced the identical runtime SHA-256:

```text
453897e88936686832de34045d4b9d4df04c8c4eee110d19db310d4313305871
```

The generator access test observed exactly one source read and one runtime write, with no `project.config.json` read or write.

## Step 5 Verification

All required commands were run from the explicit worktree.

| Command | Result |
| --- | --- |
| `npm run build:sharing` | exit 0 |
| `npm run build:companion` | exit 0 |
| `npm run build:journey` | exit 0 |
| `npm run build:record` | exit 0 |
| focused wellness/repository/page/service/companion command from the brief | exit 0; 171/171 |
| `npm test` | exit 0; 895/895 |
| `openspec validate add-sleep-weight-wellness-records --strict` | exit 0; change is valid |
| `npm run verify` | exit 0; `RESULT=PASS` |
| `git diff --check` | exit 0 |

`npm run verify` reported:

```text
pages=30
components=10
assets=24
package_bytes=10096487
main_package_bytes=1879239
total_package_bytes=10096487
subpackage=subpackages/breast-awareness bytes=528432
subpackage=subpackages/science-check-waiting bytes=1303421
subpackage=subpackages/science-diagnosis-understanding bytes=1138997
subpackage=subpackages/science-follow-up-life bytes=3282
subpackage=subpackages/science-long-term-recovery bytes=3286
subpackage=subpackages/science-preoperative-treatment bytes=801445
subpackage=subpackages/science-radio-chemo-adjuvant bytes=1473585
subpackage=subpackages/science-surgery-recovery bytes=1415928
subpackage=subpackages/science-treatment-planning bytes=1448851
subpackage=subpackages/wellness bytes=100021
science_stages=8
science_articles=61
science_sources=30
RESULT=PASS
```

The main-package 1.8 MiB limit is 1,887,436 bytes. The measured headroom is 8,197 bytes, satisfying the required 8,192 bytes by 5 bytes. Every subpackage is below 1.8 MiB. Boundary tests accept an exactly full main/subpackage budget and reject each at one byte over.

## Static Release Contracts

- `subpackages/wellness` is the tenth and final subpackage with exact page order `record`, `trends`, `reminders`.
- All 30 registered pages are included in page, safe-share, font-size, and button inventories.
- Negative fixtures prove a missing font-size wrapper/root class and a normal wellness action without `ui-action-button` are rejected.
- All profile API-absent, throwing, trial, release, and development fallbacks display `1.4.0`.
- The exact medical `EVENT_TYPES` remain `medication`, `examination`, `treatment`, `surgery`, `emotion`. Wellness routes do not extend this domain structure.
- Stage 1–8 IDs, order, labels, optional flag, record-entry mappings, and reminder routes are held by an exact static snapshot.
- Neutral wellness share payloads are constant and proven not to echo values, times, notes, or trend rows.
- The Task 1 ad-hoc command-report minor is retained as documentation history; it requires no Task 8 code change.

## WeChat Developer Tools CLI and Simulator

Installed CLI: `/Applications/wechatwebdevtools.app/Contents/MacOS/cli`

Successful commands:

```text
'/Applications/wechatwebdevtools.app/Contents/MacOS/cli' open --project '/Users/xietian/Documents/protection/canoe/.worktrees/main-preview' --port 19308 --lang en
✔ open

'/Applications/wechatwebdevtools.app/Contents/MacOS/cli' auto --project '/Users/xietian/Documents/protection/canoe/.worktrees/main-preview' --port 19308 --trust-project --lang en
✔ Using AppID: wxb5e471c1eba2d869
✔ auto
```

The final CLI invocation exited 0. The worktree log records `restart appservice compile` and `simulator launch success` with SDK 3.16.2. An official `miniprogram-automator@0.12.1` connection then navigated the three wellness routes at 390 px and reported zero application exceptions or error-console events.

The Developer Tools log also contains environment-only noise: a duplicate automation/CLI listener `EADDRINUSE`, optional IDE plugin manifests reported as not installed, and a duplicate CLI-server start error. These did not prevent compile, simulator launch, route navigation, or the zero-runtime-error probe and are not application build errors.

Automated simulator checks completed on Developer Tools 2.01.2510290, iPhone 12/13 Pro, 390 px, SDK 3.16.2:

- treatment record shows sleep/weight entries; both navigate into the wellness subpackage; today defaults are correct;
- entering 120 斤 produces 60 kg;
- seeded 7/30-day projections preserve every date and label missing dates “未记录” without filling or connecting gaps;
- sleep and weight Canvas 2D buffers were measured after draw (sleep: 3,161 non-transparent/colored pixels; weight: 40 colored pixels);
- forced Canvas selector failure preserved complete text details, notice, and retry; restoring Canvas recovered the chart state;
- forced repeated-calendar authorization denial preserved local reminder enablement, stored phone state `not-added`, and surfaced the denial code/message;
- no simulator test storage keys were left behind.

Developer Tools `captureScreenshot` omitted the composited Canvas layer even while pixel-buffer inspection proved it was drawn; the screenshot limitation was therefore not treated as an application Canvas failure.

## Font/Width Matrix

The three real page definitions and their actual WXML/WXSS code paths are exercised for `standard`, `large`, and `extra-large` at regular (750) and narrow (500) branches: font root, wrapping rules, overflow containment, no fixed/absolute action positioning, touch target, complete text fallback, and action bindings all pass (18 combinations). These static branch checks do not claim viewport layout or clipping evidence.

The 390 px simulator additionally ran and captured all three font sizes on all three pages (9 runtime combinations), including bottom-of-page action reachability and Canvas fallback. Artifacts are under `/tmp/canoe-task8-simulator/`; representative SHA-256 values include:

```text
record-standard-390px.png  fbea578ac32dbbcc4213c9ac5195991aa0c1202cbfd2e164428cb9f73634ffdb
trends-canvas-fallback-390px.png  95b1b4eecaa2b113d19d63e550fb4e27181284a81e444fccd2d2b3ff22cbb91
reminders-extra-large-390px-bottom.png  8748c0db468a860d6de3ff66fae3e39fc1baafb37e79c270dd140a916fc6d603
```

The automator/CLI exposes no device-switching operation, the desktop computer-control dependency was unavailable, and OS-level screenshot capture returned a black frame. A >500 px regular-width Developer Tools screenshot was therefore not fabricated: that checklist line and OpenSpec 7.6 remain unchecked.

## iOS Status

OpenSpec 7.7 and every iOS-device checklist item remain unchecked. A user-present iOS device is still required to verify native pickers, wake-date/multi-segment behavior, same-day weight update, all font-size chart/text agreement, repeated calendar behavior, and once-per-category/date pet growth. No physical-device result is claimed.

## OpenSpec and Release Checklist

- Checked: 7.1, 7.2, 7.3, 7.4, 7.5.
- Checked: 7.8 after an independent Ready review with no Critical/Important findings, a complete Step 5 rerun, the requested commit, and the finishing workflow's explicitly bound keep-as-is outcome.
- Unchecked: 7.6 (regular-width simulator matrix not visually completed), 7.7 (iOS device not available).
- The release checklist checks only completed automated/static/390 px simulator items. Platform registration, Developer Tools code-quality panel, regular-width screenshot, physical devices, network/rights scenarios, upload, and review submission remain unchecked.

## Review, Git, and Delivery State

Self-review confirmed:

- `package.json` contains only the intended `build:record` script change; no transient npm-init metadata remains;
- generated runtime equals the deterministic build output;
- package comparisons use `>` so exact limits are accepted and one-byte overflow is rejected;
- only fixed neutral synthetic identifiers leave wellness reconciliation;
- no medical event type or stage data structure was modified;
- `git diff --check` is clean;
- `project.config.json` is the user's pre-existing dirty file (only its missing final newline differs) and was never staged or committed.

Independent review result: Ready; no Critical or Important findings. Its directed suite passed 153/153 and its verifier run passed. Review minors were: matrix language needed to distinguish static branches from a real viewport (wording tightened and regular-width evidence remains unchecked), main headroom is only 5 bytes above the guard (retained below as a concern), and the pre-existing README example still reports historical `11/5/11` counts outside this task's authorized file scope.

Required commit message: `chore: prepare wellness records release 1.4.0`. The final SHA is reported in the handoff rather than embedded here, because a commit cannot contain its own final hash. The finishing workflow preserves branch `codex/awareness-date-picker` and worktree `/Users/xietian/Documents/protection/canoe/.worktrees/main-preview`; the explicit task binding selects “keep as-is”, so no merge, push, upload, or cleanup is performed.

## Concerns

1. Main package headroom is valid but tight: 8,197 bytes, only 5 bytes above the mandatory guard. Any main-package byte growth must rerun `npm run verify`.
2. Regular-width (>500 px) visual simulator evidence remains manual even though the real 18-combination definition/WXSS matrix passes and all nine 390 px runtime combinations were captured.
3. iOS and Android physical-device checks, external platform/privacy registration, Developer Tools code-quality panel, and experience-version upload/review are deliberately pending.
4. Simulator screenshots omit the Canvas compositing layer in this Developer Tools/automator combination; Canvas correctness is backed by actual buffer-pixel inspection plus fallback/retry state, not by a misleading blank screenshot.
