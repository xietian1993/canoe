# Task 7 report — Integration QA and developer handoff

## Scope

Changed only the Task 7 deliverables: `README.md`, `scripts/verify-miniprogram.js`, `tests/static/safety-boundaries.test.js`, and `docs/testing/journey-vertical-slice-checklist.md`. No prototype PNG was regenerated, edited, moved, or removed.

## TDD evidence

### RED 1 — safety scanner absent

Command: `node --test tests/static/safety-boundaries.test.js`

Before the scanner existed, four tests failed. The three scanner calls had the expected production failure:

```text
TypeError: scanMiniProgram is not a function
```

The CLI contract test also failed: it emitted only `pages=5`, individual asset lines and `RESULT=PASS`, not the required component, asset-count, package-byte or prototype-count lines.

### GREEN 1 — scanner and CLI contract

After implementation, the focused test summary was:

```text
tests 4
pass 4
fail 0
```

The verifier output was:

```text
pages=5
components=5
assets=3
package_bytes=522632
prototype_assets=17
asset=miniprogram/assets/companion/companion-neutral.png bytes=151765 dimensions=512x512
asset=miniprogram/assets/companion/companion-breathe.png bytes=151061 dimensions=512x512
asset=miniprogram/assets/botanicals/corner-sage.png bytes=133029 dimensions=640x314
RESULT=PASS
```

### RED 2 — component registration was not proven

Added a fixture that removed `privacy-card` from onboarding's `usingComponents`. Before the follow-up implementation, it failed because `result.errors` was empty, rather than containing:

```text
Registered components must be exactly the five MVP components
```

### GREEN 2 — registered component inventory

After deriving components from the registered page JSON, focused output was:

```text
tests 5
pass 5
fail 0
```

The verifier now parses JSON with controlled failures, scans only registered page/component WXML+JS, distinguishes interactive forbidden controls from static safety copy, requires 5 pages / 5 registered components / 3 generated PNGs, checks package size below 1.8 MiB, and verifies the immutable prototype PNG set and hashes.

## Final automated verification

Executed after all changes:

```text
npm test
npm run verify
git diff --check
find miniprogram scripts tests -type f -name '*.js' -print0 | xargs -0 -n1 node --check
```

Exact final test summary:

```text
tests 65
suites 0
pass 65
fail 0
cancelled 0
skipped 0
todo 0
duration_ms 348.170167
```

Final verifier output:

```text
pages=5
components=5
assets=3
package_bytes=522632
prototype_assets=17
asset=miniprogram/assets/companion/companion-neutral.png bytes=151765 dimensions=512x512
asset=miniprogram/assets/companion/companion-breathe.png bytes=151061 dimensions=512x512
asset=miniprogram/assets/botanicals/corner-sage.png bytes=133029 dimensions=640x314
RESULT=PASS
```

`git diff --check` and every JavaScript syntax check exited 0 with no output. `miniprogram/` measures 680 KiB on disk and 522632 bytes in the verifier's all-file package count.

## Prototype integrity manifest

The accepted `779aad8` manifest below is embedded in the verifier and matched the current exact file set and bytes:

```text
54dac7f32de76e6f5b461210ab33153eacbe7c9b9a3d4fc22d57a31c6f45fa83  prototypes/mvp/admin/14-review-dashboard.png
4667325263c70d9dbf98f0ea1d844f23cd3a7503032532b0d1a8957747cf7890  prototypes/mvp/admin/15-review-detail.png
f488279706bf2bd8f1b75f2b4606604a43be4299d6c8af52b1d730585de415ff  prototypes/mvp/admin/16-editorial-content.png
db1119f0edb4cd59b1d658be84e14d8fcf2023957dc067d1676500ec8a42b8dd  prototypes/mvp/contact-sheet/mvp-prototype-contact-sheet.png
3c99e10ab11f405a8d1e98e7e1ff31a5c302ce861110307c7ac0107b4860cff4  prototypes/mvp/mobile/01-onboarding-flow.png
f47ef9d44ab366554d538f1f4cc7b10e38b61b0356b6121ca326a13076f74e40  prototypes/mvp/mobile/02-journey-home.png
43344740d458bd377365e19efbb629379de6a8dda0fffccc827b7ec0ba0af7cf  prototypes/mvp/mobile/03-stage-detail.png
60d8c284047f9f869eda72b15930c519ba8196f797c4c5724d8117c48c5850ff  prototypes/mvp/mobile/04-progress-and-mood.png
374e3d9c03acac62e25b258473ecd28ff50249c0a27f4669158b6980fc648164  prototypes/mvp/mobile/05-companion-care.png
58b20f93c9974d5167f0c1c8d32b8f51dcde36694f916ecfd361c604bedf62f9  prototypes/mvp/mobile/06-public-square.png
6d808569adcff329b6335a3fbbfc1bc862970f0b94303cbaf2736110453fed52  prototypes/mvp/mobile/07-post-detail.png
80b07915f19e1ed95d516a787daf648dec1007100bffad6546e7afad0e127f39  prototypes/mvp/mobile/08-create-post.png
a8adc95011ae242865c02b6271b501cc0aaf3a7e10c7e1218b08c0948af29d49  prototypes/mvp/mobile/09-stage-group.png
37c625a295b4098ddda8f54d9140709fcd0857f22a1fe4fbe6cac3c0b5f9b5d5  prototypes/mvp/mobile/10-notifications.png
248d58e47b4e40e7b019a7b2cae78d015c7bdf00a62f4db5994a1ff29c2e52f5  prototypes/mvp/mobile/11-profile.png
c0e06cca501798242f778ce91de7f0e974d4426dc7f2d1e1549bc890f9d48a23  prototypes/mvp/mobile/12-journey-history.png
9204308ffa294610e374c6698f9cc587959bbae5d838646983c541ed7904ceec  prototypes/mvp/mobile/13-privacy-settings.png
```

## Visual and DevTools inspection

- All five page WXML/WXSS pairs were read. They consistently use warm ivory, muted lavender/sage/peach, `rpx` sizing, large touch targets, low-pressure copy and bottom safe space. No excluded community, medical-ranking/recommendation, public-sharing or stranger-chat control is exposed.
- The three original-detail source assets were inspected: neutral companion 512×512 / 151765 B, breathing companion 512×512 / 151061 B, botanical 640×314 / 133029 B. Their transparent corners and shared watercolor identity are intact.
- `/Applications/wechatwebdevtools.app/Contents/MacOS/cli` is installed. `--help` documented `open --project`; the non-destructive open attempt returned `IDE service port disabled` and prompted to enable it. No input was supplied and no security setting changed. Therefore no simulator compilation, runtime interaction or screenshot is claimed. README and the checklist give the manual import / port-enable steps.

## Concerns / follow-up

No known automated failures. Remaining manual work is to import through the GUI or enable the developer-tools service port and execute the checklist on a simulator/device, especially narrow-screen and large-font rendering. Community, cloud sync and administration deliberately remain future scope.

## Fix round 1 — reviewer hardening

### RED

Added five fixture behaviours before changing the verifier. `node --test tests/static/safety-boundaries.test.js` failed 5/10 as expected:

- `<view bindtap="openChat">私聊</view>` was not reported.
- `setData({ label: '医生推荐' })` and `showActionSheet({ itemList: ['用药推荐'] })` were not reported, while a `// 医院排名` comment was deliberately not UI.
- A `privacy-card` reached only through `stage-path.json` was absent from the component closure.
- Package and prototype symlinks were silently skipped.
- Duplicate, traversal and absolute injected prototype manifest paths were not rejected.

### GREEN

The verifier now treats any WXML element with `bind*`, `catch*`, `bind:*`, `catch:*`, `capture-bind*` or `capture-catch*` attributes as interactive, in addition to native controls. It extracts actual JavaScript string literals while skipping comments. `usingComponents` is resolved recursively from pages through component JSON with safe root containment, exact local bundle paths, de-duplication and cycle protection. Package/prototype recursive walks reject every symlink, and prototype manifest entries must be normalized repo-relative `prototypes/mvp/*.png` paths with valid SHA-256 strings and no duplicates.

Final fix-round commands passed:

```text
node --test tests/static/safety-boundaries.test.js  -> 11 passed, 0 failed
npm test                                            -> 71 passed, 0 failed
npm run verify                                      -> pages=5 components=5 assets=3 package_bytes=522632 prototype_assets=17 RESULT=PASS
node --check (all miniprogram/scripts/tests JS)    -> exit 0
git diff --check                                    -> exit 0
```

The manual checklist's idempotency item now verifies one record after a pending-save revisit, with `OPERATION_CONFLICT` correctly identified as repository-only automated coverage. Fault drills now use `mktemp` plus `git archive HEAD` and permit edits only in the disposable import copy; no production fault flag was introduced.

## Fix round 2 — literal and acceptance clarity

### RED

New focused fixtures failed before implementation: escaped `\u533b\u751f\u63a8\u8350` / `\u{...}` JavaScript literals and a template-expression literal were not detected; a required phrase placed only inside `<!-- WXML comment -->` still satisfied the boundary check. A direct decoder test first failed because the decoder was not exported for observable testing.

### GREEN

The scanner now lexically decodes static JavaScript literals without `eval`: `\xNN`, `\uNNNN`, `\u{...}`, escaped quote/backslash, common escapes, and line continuations. It safely continues on malformed escapes; template static chunks and expression ranges are scanned without swallowing following code/comments, and adjacent `literal + template` static fragments are joined conservatively. It never executes source or infers arbitrary runtime string construction. Required boundary copy is now checked only in comment-stripped WXML of the registered page/component closure.

The checklist now makes in-flight hide/show idempotency an explicit automated step (`node --test tests/static/progress-companion.test.js`), and states that the first-cycle UI has no manual pending fault hook. The disposable-copy commands now print `QA_ROOT` and instruct the tester to select that printed absolute path in the GUI.

Final fix-round commands passed:

```text
node --test tests/static/safety-boundaries.test.js  -> 14 passed, 0 failed
npm test                                            -> 74 passed, 0 failed
npm run verify                                      -> pages=5 components=5 assets=3 package_bytes=522632 prototype_assets=17 RESULT=PASS
node --check (all miniprogram/scripts/tests JS)    -> exit 0
git diff --check                                    -> exit 0
```
