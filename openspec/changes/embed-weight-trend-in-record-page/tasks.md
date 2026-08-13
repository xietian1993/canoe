## 1. Shared trend renderer

- [x] 1.1 Add failing renderer tests for segmented watercolor fills, leaf points, selected-date highlight, pixel-ratio sizing, and Canvas failures.
- [x] 1.2 Extract the wellness Canvas selector/surface and sleep/weight drawing functions into a focused wellness-subpackage renderer.
- [x] 1.3 Move the full trends page to the shared renderer and prove its existing 7/30-day behavior and fallback remain unchanged.

## 2. Inline trend data and concurrency

- [x] 2.1 Add failing controller tests for exactly seven dates ending on the selected local date, kg/斤 labels, missing entries, and repository failures.
- [x] 2.2 Implement the record-page inline trend loader using existing wellness trend domain functions and complete text details.
- [x] 2.3 Add failing page tests and implement request-token ordering so stale date/unit loads cannot overwrite the latest selection.

## 3. Weight record page integration

- [ ] 3.1 Add failing page/static tests for “公斤（kg）”, “斤（500g）”, the trend card, Canvas, text alternative, empty state, notice, and retry action.
- [ ] 3.2 Implement the inline trend state, selected-date/unit refreshes, shared Canvas drawing, and responsive card layout.
- [ ] 3.3 Add failing save-flow tests and refresh the chart after verified creates and same-date updates while preserving successful saves when trend refresh fails.

## 4. Visual, accessibility, and privacy verification

- [ ] 4.1 Verify the watercolor leaf-bud styling, static selected-date highlight, no red/green medical semantics, and no fill across missing dates.
- [ ] 4.2 Verify standard/large/extra-large font modes at regular and narrow widths, complete seven-row fallback, empty/error states, and reachable controls.
- [ ] 4.3 Verify record and trends sharing remains static and contains no local weight, trend, date-detail, record-ID, or preference values.

## 5. Release validation

- [ ] 5.1 Run focused domain/service/page/static tests, then the complete Node suite, deterministic build, strict OpenSpec validation, package budgets, and `git diff --check`.
- [ ] 5.2 Compile in WeChat Developer Tools and verify initial load, unit switch, new save, same-date update, historical backfill, empty state, Canvas fallback, and retry in the simulator.
- [ ] 5.3 Record verification evidence, complete only evidenced OpenSpec checkboxes, review the final diff, and commit the scoped implementation without staging `project.config.json`.
