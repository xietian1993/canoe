## 1. Task 2 — Stable Article Section Identities and Safe Anchors

- [ ] 1.1 Add failing content/domain/page/component tests for explicit safe `sectionId`, stable awareness keyword targets after reordering, and invalid-anchor top fallback.
- [ ] 1.2 Run `node --test tests/content/stage-science-library-content.test.js tests/content/breast-awareness-content.test.js tests/domain/awareness-topic-navigation.test.js tests/pages/science-subpackage-pages.test.js tests/pages/breast-awareness-article-page.test.js tests/components/science-article-view.test.js` and confirm RED.
- [ ] 1.3 Give stage, awareness, and library-readable sections explicit semantic IDs; retain legacy awareness numeric targets only as a read fallback.
- [ ] 1.4 Implement component-local allowlisted scrolling, one-shot non-looping highlight, reduced-motion behavior, and valid-article top fallback.
- [ ] 1.5 Re-run `node --test tests/content/stage-science-library-content.test.js tests/content/breast-awareness-content.test.js tests/domain/awareness-topic-navigation.test.js tests/pages/science-subpackage-pages.test.js tests/pages/breast-awareness-article-page.test.js tests/components/science-article-view.test.js` and confirm GREEN.

## 2. Task 3 — Thirteen New Articles and Seven Reviewed Expansions

- [ ] 2.1 Add failing inventory/source/safety tests for exactly 13 immutable library articles, their stable IDs/sections, seven reviewed existing-article expansions, and rejection of universal maintenance frequency, flush dose/concentration, dressing steps, and self-treatment instructions in vascular-access text.
- [ ] 2.2 Run `node --test tests/content/science-library-content.test.js tests/content/science-diagnosis-understanding.test.js tests/content/science-treatment-planning.test.js tests/content/science-long-term-recovery.test.js tests/content/science-follow-up-life.test.js tests/static/science-medical-safety.test.js` and confirm RED.
- [ ] 2.3 Implement the strict article schema, public source registry, 13 reviewed articles, and four subtype plus three treatment-life expansions with source/disclaimer boundaries.
- [ ] 2.4 Re-run `node --test tests/content/science-library-content.test.js tests/content/science-diagnosis-understanding.test.js tests/content/science-treatment-planning.test.js tests/content/science-long-term-recovery.test.js tests/content/science-follow-up-life.test.js tests/static/science-medical-safety.test.js` and confirm GREEN.

## 3. Task 4 — Original Watercolor Illustrations

- [ ] 3.1 Add failing illustration inventory tests for one local bounded JPEG per new article and complete original-concept attribution metadata.
- [ ] 3.2 Run `node --test tests/content/science-library-illustrations.test.js` and confirm RED.
- [ ] 3.3 Generate 13 original, non-diagnostic watercolor concept illustrations, then normalize each JPEG to the required size and budget without copying medical imagery.
- [ ] 3.4 Record attribution, creation date, purpose, and article mapping; run `node --test tests/content/science-library-illustrations.test.js && npm run verify` and confirm GREEN.

## 4. Task 5 — Deterministic Public Index and Local Semantic Ranking

- [ ] 4.1 Add failing tests for reviewed literal query targets, normalization limits, stable ties, no low-confidence result, defensive clones, public-document keys, privacy exclusions, section resolution, and byte-identical builds.
- [ ] 4.2 Run `node --test tests/domain/science-search.test.js tests/static/science-search-build.test.js tests/static/science-search-privacy.test.js` and confirm RED.
- [ ] 4.3 Implement immutable reviewed concepts and pure deterministic normalization, grouping, ranking, and safe target resolution with fixed scoring and secondary sort order.
- [ ] 4.4 Implement the Node-only public index generator, package script, generated authority, duplicate/missing/unsafe rejection, and no private-data reads.
- [ ] 4.5 Run `npm run build:science-search && cp miniprogram/subpackages/science-library/generated/search-index.js /tmp/science-index-first.js && npm run build:science-search && cmp /tmp/science-index-first.js miniprogram/subpackages/science-library/generated/search-index.js && node --test tests/domain/science-search.test.js tests/static/science-search-build.test.js tests/static/science-search-privacy.test.js` and confirm byte-identical GREEN output.

## 5. Task 6 — Science Library Search and Article Pages

- [ ] 5.1 Add failing controller, safe-sharing, retry/no-result, EventChannel, article-anchor, accessibility, and responsive-layout tests for the new pages.
- [ ] 5.2 Run `node --test tests/pages/science-library-search-page.test.js tests/pages/science-library-article-page.test.js tests/static/science-library-layout.test.js tests/static/button-alignment.test.js tests/static/global-font-size-page-coverage.test.js` and confirm RED.
- [ ] 5.3 Implement the local search page with one-use `scienceQuery` receipt, eight categories, public result cards, no-result/retry states, and zero storage/network/logging/private-context calls.
- [ ] 5.4 Implement the new-article page with allowlisted public identity, one-shot safe anchor behavior, neutral safe sharing, and inherited font-size support.
- [ ] 5.5 Re-run `node --test tests/pages/science-library-search-page.test.js tests/pages/science-library-article-page.test.js tests/static/science-library-layout.test.js tests/static/button-alignment.test.js tests/static/global-font-size-page-coverage.test.js` and confirm GREEN.

## 6. Task 7 — Two Outermost Search Entrypoints

- [x] 6.1 Add failing dual-entry tests proving exact route-only navigation, one-use `scienceQuery` EventChannel emission, no-channel browse fallback, no storage, and accessible entry markup.
- [x] 6.2 Run `node --test tests/pages/journey-page.test.js tests/pages/breast-awareness-page.test.js tests/static/journey-generated-source.test.js tests/static/science-search-privacy.test.js` and confirm RED.
- [x] 6.3 Implement equivalent volatile search controls on journey and awareness home; use `wx.navigateTo` plus `EventChannel`, never query strings, global state, or storage.
- [x] 6.4 Rebuild and run `npm run build:journey && cp miniprogram/pages/journey/journey.js /tmp/journey-search-first.js && npm run build:journey && cmp /tmp/journey-search-first.js miniprogram/pages/journey/journey.js && node --test tests/pages/journey-page.test.js tests/pages/breast-awareness-page.test.js tests/static/journey-generated-source.test.js tests/static/science-search-privacy.test.js` and confirm byte-identical GREEN output.

## 7. Task 8 — Registration, Public Routing, and Release Metadata

- [ ] 7.1 Add failing registration, sharing, package-boundary, release, profile, inventory, and version tests for the two science-library pages and package order.
- [ ] 7.2 Run `node --test tests/static/project-structure.test.js tests/static/page-sharing-coverage.test.js tests/static/package-dependency-boundaries.test.js tests/static/quick-release-boundaries.test.js tests/pages/profile-page.test.js` and confirm RED.
- [ ] 7.3 Register the isolated science-library package in the approved position, update only affected inventories, set release version `1.5.0`, and add derived article/index/package metrics.
- [ ] 7.4 Run `node --test tests/static/project-structure.test.js tests/static/page-sharing-coverage.test.js tests/static/package-dependency-boundaries.test.js tests/static/quick-release-boundaries.test.js tests/pages/profile-page.test.js && npm run verify` and confirm the main package is at least 8 KiB below 1.8 MiB, every subpackage is below 1.8 MiB, total upload is below 20 MiB, dependency direction is valid, and verification is GREEN.

## 8. Task 9 — Full Verification, Review, and WeChat DevTools Acceptance

- [ ] 8.1 Run every deterministic generator twice and verify byte identity: `npm run build:sharing && npm run build:companion && npm run build:journey && npm run build:record && npm run build:science-search && git diff --check`.
- [ ] 8.2 Run `npm test && npm run verify && openspec validate add-global-science-semantic-search --strict && git diff --check` and record fresh full-suite, release-verifier, strict-contract, and whitespace evidence.
- [ ] 8.3 Audit the literal privacy/medical probes `HER-2 2+`, `胸口的港和手臂上的管`, `三阴是不是没药了`, `发烧了能不能继续化疗`, and `手麻脚麻`; confirm reviewed targets only and query absence from route/share/storage/logs/pet context.
- [ ] 8.4 Obtain independent code/spec review for content safety, package direction, deterministic index, query privacy, section routing, and test evidence; add a failing regression test before each critical or important fix.
- [ ] 8.5 Compile and inspect the project with WeChat DevTools, recording actual routes, eight categories, literal probes, no-result recovery, three article-family anchors, invalid-anchor fallback, neutral sharing, and the standard/large/extra-large regular/narrow matrix.
- [ ] 8.6 Keep iOS manual checks unchecked until actually executed and record all unexecuted checks in the verification evidence.
- [ ] 8.7 Update the quick-release checklist, evidence report, and only evidence-backed OpenSpec checkboxes; do not merge, push, upload, submit, or release without later explicit direction.
