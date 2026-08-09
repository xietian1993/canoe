## Context

The mini-program uses native `button` controls in many packages. Existing page-specific minimum heights can make labels look top-aligned because they rely on ordinary line-box behavior or height-matched line heights. The approved design requires a global semantic rule for simple actions, while content-rich controls retain the layout that expresses their hierarchy. The repository already has an implementation plan that identifies the shared style, WXML classification test, audit scope, and verification commands. A WeChat Developer Tools edit may leave a workspace-only `project.config.json` change; it is not part of this change.

## Goals / Non-Goals

**Goals:**

- Provide one reusable WXSS base class that centers a single label or wrapping label block on both axes without a fixed height.
- Preserve the existing `--touch-target` minimum and make large-font and narrow-screen labels wrap and grow naturally.
- Apply the semantic class only to action controls and explicitly preserve content-card, calendar, icon-navigation, and split-row layouts.
- Make classification and shared-style requirements statically testable, then verify the result across every registered page and isolated component.

**Non-Goals:**

- Change button copy, colors, radii, business flows, data, page grids, companion scene, science cards, or treatment-calendar design.
- Convert all native buttons to flex containers or center content-card typography.
- Use fixed heights, negative margins, text transforms, or platform-specific pixel offsets to imitate vertical centering.
- Modify, stage, or overwrite `project.config.json`.

## Decisions

### Use a semantic shared WXSS base class

Create `miniprogram/styles/action-button.wxss` with `.ui-action-button.ui-action-button`. The double selector has enough specificity to prevent legacy single-class `display`, line-height, or alignment declarations from defeating the contract, while page classes continue to own colors, borders, widths, radii, and larger minimum heights. The class uses flex centering, border-box sizing, `min-height: var(--touch-target)`, symmetric vertical padding, `line-height: 1.4`, `white-space: normal`, and `overflow-wrap: anywhere`.

Alternative considered: a global `button` reset. Rejected because article cards, stage nodes, treatment-selection cards, date cells, icon-only controls, and profile entry rows have intentional, non-centered structures.

### Import globally and explicitly across style-isolation boundaries

Import the shared file through `app.wxss` for pages and subpackages. Components that have style isolation import it directly in their WXSS files. This provides a consistent contract without relying on uncertain inheritance across component boundaries.

Alternative considered: duplicate declarations in each component. Rejected because it would drift and would make a contract test materially weaker.

### Classify every native button in static tests

Reuse the existing WXML tokenizer exported from `scripts/verify-miniprogram.js`. The static helper requires every native button to have `ui-action-button` or one of a deliberately finite content-button exception classes. Focused companion assertions prove the screenshot-relevant buttons are covered, while all registered WXML files prevent future unclassified controls.

Alternative considered: manual audit only. Rejected because future pages could silently fall back to native line-box behavior.

### Keep content-button exceptions explicit and narrowly scoped

Stage-path and garden nodes, expandable science/article cards, left-aligned treatment/recovery/template cards, date cells, month arrows, icon floating controls, and profile split-entry rows retain their dedicated block, grid, or flex layouts. Their internal alignment is audited rather than normalized to the shared base.

Alternative considered: adding the shared class plus local overrides. Rejected because it obscures the semantic distinction and creates fragile cascade interactions.

## Risks / Trade-offs

- [Legacy selector overrides the shared class] → Use the double-class selector, remove conflicting fixed line-height/display declarations from action controls, and enforce the style contract statically.
- [Large text makes a two-column control wider or taller] → Preserve existing responsive grid behavior, permit normal wrapping, and test large, extra-large, and narrow-screen views in Developer Tools.
- [A component does not receive app-level styles because of isolation] → Add direct imports to each isolated action component and test for those imports.
- [An intentional content card is mistakenly centered] → Keep a named finite exception set and visually inspect card layouts during Developer Tools verification.
- [Native loading or disabled state changes alignment] → Preserve the native states and inspect both states during visual verification; the base class changes only layout behavior.
- [Developer Tools mutates project configuration] → Treat `project.config.json` as workspace-only and exclude it from all staging and commits.

## Migration Plan

1. Add the shared WXSS contract and static test support.
2. Apply the semantic class by package and component group, removing only declarations that conflict with the contract.
3. Run focused static tests after each group, followed by the full Node, safety, release, and package-budget checks.
4. Compile and visually inspect normal, large, extra-large, and narrow-screen simulator states in WeChat Developer Tools, including loading, disabled, wrapping, and explicit content-card exceptions.
5. If a regression occurs, revert the affected class attachment or conflicting local declaration while retaining the shared contract and test coverage; no migration of persisted data or external API consumer is required.

## Open Questions

None. The approved design and implementation plan define the applicable controls, exclusions, and verification matrix.
