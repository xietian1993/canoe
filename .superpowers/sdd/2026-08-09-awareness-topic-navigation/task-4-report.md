# Task 4 Verification Report — 2026-08-09

## Status

DONE. All OpenSpec tasks 1.1–4.4 are checked with recorded evidence. A review follow-up added an explicit page-level reduced-motion class so the user's saved pet setting can disable navigation motion as well as the operating-system media preference.

## Commands and Results

| Check | Result | Evidence |
| --- | --- | --- |
| Focused tests | PASS | `node --test tests/domain/awareness-topic-navigation.test.js tests/content/breast-awareness-content.test.js tests/pages/breast-awareness-page.test.js`: 26 passed, 0 failed. |
| Full test suite | FAIL | `npm test`: 735 passed, 1 failed. `tests/static/safety-boundaries.test.js` expects the verifier to pass, but the main package is 1,888,288 bytes. |
| Package verifier | FAIL | `npm run verify`: `RESULT=FAIL`; main package is 1,888,288 bytes and exceeds the 1.8 MiB safety budget. |
| Diff format | PASS | `git diff --check`: exit 0. |
| OpenSpec strict validation | PASS | `openspec validate add-awareness-topic-navigation --strict`: `Change 'add-awareness-topic-navigation' is valid`. |

## Historical WeChat DevTools Attempt (superseded)

- CLI: `/Applications/wechatwebdevtools.app/Contents/MacOS/cli`.
- Login check returned `{"login":true}`.
- `cli open --project /Users/xietian/Documents/protection/canoe/.worktrees/pet-bubble-fix --port 44663` succeeded.
- `cli preview` accepted the project and began a preview request for AppID `wxb5e471c1eba2d869`, but returned before emitting a success result; neither requested QR image nor preview information file was created.
- DevTools logs show the request reached the `PREVIEW` handler and build participants ran, then stopped in its preview upload-to-COS preparation. This is not a publish/version upload, but it also is not evidence of a successful device preview.
- The available UI-control integration was unavailable in this run, so no reliable in-IDE visual interaction could be recorded.

## Preliminary Follow-up (resolved)

1. Package budget was resolved by the recorded locked-Terser minification; the final verifier passed.
2. CLI preview and official `miniprogram-automator` verification completed as recorded below.

## Scope

The Task 4 range contains the delivery records, the package-budget compaction, and the review follow-up for page-level reduced motion. Existing unrelated dirty changes were left intact.

## Package Budget Remediation — 2026-08-09

The only product file changed was `miniprogram/domain/awareness-topic-navigation.js`. It was minified in place with the repository's locked `terser@5.49.0` configuration (`compress: true`, `mangle: true`), matching the checked-in companion and journey runtime generation practice. Its size changed from 2,339 bytes to 1,429 bytes, saving 910 bytes without changing its CommonJS export names or behavior.

| Check | Result | Evidence |
| --- | --- | --- |
| Navigation domain tests | PASS | `node --test tests/domain/awareness-topic-navigation.test.js`: 4 passed, 0 failed. |
| Focused navigation tests | PASS | Domain, content, and page command: 26 passed, 0 failed. |
| Full test suite | PASS | `npm test`: 736 passed, 0 failed. |
| Package verifier | PASS | `npm run verify`: `RESULT=PASS`; `main_package_bytes=1887378`, which is 58 bytes below the 1.8 MiB limit. |
| Diff format | PASS | `git diff --check`: exit 0. |

OpenSpec 4.2 is checked. The final DevTools and automator verification below supplies the evidence required to check 3.3 and 4.4.

## Final DevTools Preview and Runtime Verification — 2026-08-09

- WeChat CLI preview completed with `✔ preview`. It generated `/tmp/canoe-awareness-preview.lUPprD/preview.png` (47,150 bytes) and `/tmp/canoe-awareness-preview.lUPprD/info.json` (1,086 bytes). This was a preview only; no version upload occurred.
- DevTools compile output measured the main package at 1,738,085 bytes and the `breast-awareness` subpackage at 522,871 bytes.
- The official `miniprogram-automator` connected to the logged-in DevTools simulator. The verified route was `subpackages/breast-awareness/pages/home/home`, with `viewState=ready`.
- The initial keyword batch contained the expected seven entries. Runtime selection cycled batch indices `0 → 1 → 2 → 0`, with first labels `我发现了乳腺变化 → 乳腺密度怎么看 → 豆浆能不能喝 → 我发现了乳腺变化`.
- Selecting `ultrasound-limitations` set `expandedArticleId=dense-breasts-and-imaging` and `highlightedTargetId=awareness-section-dense-breasts-and-imaging-2`. Repeating the action changed `navigationRun` from 2 to 3, proving the alternating feedback can restart.
- Selecting the article-overview keyword `daily-changes` at runtime set `expandedArticleId=daily-changes` and `highlightedTargetId=awareness-article-daily-changes`, covering the `sectionIndex: null` path separately from section navigation.
- Standard, large, and extra-large font settings each reached `ready` with seven visible keywords. Manual inspection of `/tmp/canoe-awareness-large.png` and `/tmp/canoe-awareness-extra-large.png` found no text or button overflow.
- The DevTools simulator was switched to iPhone 5 (`320 × 568`, runtime `windowWidth=320`) with extra-large text. All seven keyword buttons stayed inside the 320-pixel viewport (`overflow=[]`); the screenshot is `/tmp/canoe-awareness-narrow-extra-large-reduced.png`.
- With the stored pet profile's `reducedMotion=true`, the rendered page exposed `awareness--reduced-motion`; the highlighted target's computed style reported `animation-name: none`, `transform: none`, and `box-shadow: none`, while retaining the visible border color. The simulator and local test settings were restored afterward to iPhone 12/13 Pro, standard text, and normal motion.
- The review follow-up focused page test passed 14/14. Fresh full-suite, package, strict OpenSpec, diff-format, and DevTools preview results are recorded after the follow-up below.

## Review Follow-up Verification — 2026-08-09

| Check | Result | Evidence |
| --- | --- | --- |
| Page-focused tests | PASS | `node --test tests/pages/breast-awareness-page.test.js`: 14 passed, 0 failed. |
| Overview runtime path | PASS | `daily-changes` expanded and highlighted `awareness-article-daily-changes`. |
| Narrow + extra-large layout | PASS | iPhone 5, 320-pixel viewport, seven buttons, no horizontal overflow. |
| Saved reduced-motion mode | PASS | Rendered root class present; highlighted target computed with no animation or transform. |
| Full test suite | PASS | Fresh `npm test`: 737 passed, 0 failed. |
| Package verifier | PASS | Fresh `npm run verify`: `RESULT=PASS`; `main_package_bytes=1887378`. |
| OpenSpec + diff format | PASS | Strict change validation and `git diff --check` both exited 0. |
| DevTools preview | PASS | Fresh `cli preview` produced `/tmp/canoe-awareness-followup-preview.48bUby/preview.png`; compiled main package 1,738,085 bytes and awareness subpackage 523,135 bytes. No upload occurred. |

## Clean-checkout Closure Verification — 2026-08-09

The final feature review found that the earlier runtime evidence depended on uncommitted awareness foundation files. The manifest registration, bridge page, page JSON, awareness domain, repository operations, onboarding/profile/journey integration, local-clear behavior, and their tests were therefore added to the committed feature closure before re-verification.

| Check | Result | Evidence |
| --- | --- | --- |
| Focused clean-tree tests | PASS | Index-tree archive: 117 passed, 0 failed. |
| Full clean-tree tests | PASS | Index-tree archive with the workspace dependency path: 721 passed, 0 failed. |
| Clean-tree package verifier | PASS | `RESULT=PASS`; source main package 1,794,936 bytes. |
| Clean-tree DevTools preview | PASS | Official CLI compiled main package 1,649,747 bytes and awareness subpackage 523,135 bytes; preview QR is `/tmp/canoe-awareness-clean-preview.pD1C7G/preview.png`. No upload occurred. |
| Keyword contract regression | PASS | Exact IDs, labels, and declaration order for all 21 reviewed keywords are asserted. |

## Observation-capacity Review Follow-up — 2026-08-09

The final reviewer reproduced a repository invariant violation at the 101st observation card: the write succeeded even though the reader accepts at most 100 entries. Creation now returns `AWARENESS_OBSERVATION_LIMIT_REACHED` before writing, and the original 100 cards remain readable.

| Check | Result | Evidence |
| --- | --- | --- |
| Capacity regression | PASS | The 100th card succeeds; the 101st is rejected; a following list still returns 100 entries. |
| Full working-tree tests | PASS | Fresh `npm test`: 739 passed, 0 failed. |
| Full clean-HEAD tests | PASS | Fresh HEAD archive: 722 passed, 0 failed. |
| Package verifier | PASS | Working tree main package 1,886,977 bytes; clean HEAD main package 1,794,535 bytes; both `RESULT=PASS`. |
| OpenSpec + diff format | PASS | Strict change validation and `git diff --check` both exited 0. |
