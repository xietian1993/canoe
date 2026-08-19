## Context

The wellness record subpackage already stores one canonical kg weight per local date and the full trends page already builds 7/30-day series with `buildLocalDateWindow`, `buildWeightTrend`, and `buildWeightLineGeometry`. Canvas selection and drawing currently live inside the trends page controller, so the record page cannot reuse them without importing another page module or duplicating rendering logic.

The record page must remain consent-gated, device-local, usable at three font sizes and narrow widths, and safe to share without local values. The main package has a strict size guard, so new runtime code must stay inside the wellness subpackage and avoid a third-party chart dependency.

## Goals / Non-Goals

**Goals:**

- Show a compact seven-day weight trend ending on the selected record date.
- Refresh from verified repository data after a successful create/update.
- Use exact “公斤（kg）” and “斤（500g）” control copy while preserving canonical kg storage.
- Share Canvas drawing behavior with the full trends page.
- Provide a watercolor leaf-bud presentation, complete text alternative, retryable fallback, and reduced-motion behavior.

**Non-Goals:**

- K-line/OHLC semantics, medical interpretation, targets, BMI, risk colors, or recommendations.
- A 30-day inline control, a new store, a storage migration, or a charting dependency.
- Local record values in sharing, pet dialogue, logs, or analytics.

## Decisions

### Extract a wellness-subpackage Canvas renderer

Create a focused renderer module under the wellness subpackage that owns Canvas selection, pixel-ratio sizing, weight background/axes/area/line/leaf-point drawing, and structured draw failures. Both record and trends pages consume this renderer; neither page imports the other page controller.

This is preferred to duplicating the renderer because visual and missing-date behavior must remain consistent. It is preferred to a component with its own repository access because page controllers retain consent, request ordering, and error-message ownership.

The renderer consumes the existing pure `buildWeightLineGeometry` output plus display metadata. Watercolor area shapes MUST be generated per contiguous line group so a missing date never receives a connected line or fill.

### Keep trend loading in the record-page controller

Add a pure record-page trend load operation that calls `listWeightRecords()`, builds exactly seven dates ending at the supplied valid `selectedDate`, and converts records with the supplied display unit. It returns series and complete text details before any Canvas work occurs.

The record page tracks a monotonically increasing request token. A load may update `weightTrendState`, details, series, and Canvas only when its token is still current, preventing a slower historical-date request from overwriting a newer selection.

### Refresh only after verified save success

`onSaveWeight` retains the existing verified repository write and preference update. After the weight write succeeds, it awaits an inline trend reload for the same selected date and highlights that date. Trend read or draw failure is non-transactional: the saved record remains committed, the page retains the latest readable details when available, and a retry action is exposed.

Failed weight writes preserve the draft and existing chart. Same-date updates continue to use the existing stable record identity and produce one point for that date.

### Use selected-date windows and display-only unit conversion

The inline window is seven device-local natural dates ending at `selectedDate`, not always today. That makes a historical backfill visible immediately. Unit changes rebuild labels and geometry from canonical `valueKg`; they never rewrite historical values.

The full trends page remains today-based with 7/30 controls. Only the shared renderer changes there.

### Use honest, non-medical watercolor visuals

The chart uses neutral purple/green/cream colors, guide lines, segmented low-opacity area washes, leaf-bud points, and a warm halo on the saved date. One point remains one point; equal values receive symmetric scale padding; missing dates stay blank. No red/green gain-loss encoding or interpretation is allowed.

A single short CSS feedback may run after save. The existing reduced-motion preference disables it. Canvas labels may be thinned at narrow or extra-large layouts, but all seven text rows remain visible and authoritative.

## Risks / Trade-offs

- **[Canvas presentation differs across device SDKs]** → Keep all values in text rows, return controlled draw errors, and retain a retry action.
- **[Area fill visually bridges missing data]** → Derive fill shapes from contiguous segments only and test a recorded-missing-recorded window.
- **[Slow loads race during date changes]** → Gate state application and drawing by a page-local request token.
- **[Save succeeds but chart refresh fails]** → Never roll back the record; distinguish save success from retryable trend failure in copy and state.
- **[Large text makes axes crowded]** → Reduce Canvas label density while retaining complete wrapping text alternatives and actions.
- **[Shared renderer refactor regresses the full trends page]** → Preserve its public behavior and run focused page, geometry, static-layout, and full-suite regressions.
- **[Package headroom is small]** → Keep code within the wellness subpackage, reuse domain helpers, avoid bitmap assets and dependencies, and run deterministic package-size verification.

## Migration Plan

1. Add the shared renderer and move the full trend page to it without changing trend data behavior.
2. Add the consent-gated inline loader and card to the weight record page.
3. Verify saved records, preferences, growth identities, reminders, and sharing remain unchanged.
4. Release without a storage migration. Rollback removes the inline card and restores the previous trends-page drawing import while leaving all records intact.

## Open Questions

None. The user confirmed the line-chart semantics, seven-day selected-date window, exact unit copy, shared renderer, and watercolor leaf-bud direction.
