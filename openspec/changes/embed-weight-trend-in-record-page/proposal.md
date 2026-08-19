## Why

The weight record page currently requires a separate navigation before users can verify that a new or updated local weight record appears in trends. Embedding a compact seven-day trend on the record page gives immediate, privacy-preserving feedback while retaining the existing full 7/30-day trends experience.

## What Changes

- Rename the weight unit controls to the explicit labels “公斤（kg）” and “斤（500g）”.
- Add an inline seven-day weight line chart ending on the currently selected local date.
- Refresh the inline chart from verified local records after page load, date or unit changes, and successful saves or updates.
- Share the existing wellness weight trend geometry and Canvas rendering behavior between the record and full trends pages.
- Add watercolor leaf-bud visuals, complete text alternatives, empty/error states, retry behavior, and reduced-motion handling without adding medical interpretation.

## Capabilities

### New Capabilities

- `inline-weight-trend`: Covers the weight record page's seven-day inline trend, exact unit copy, immediate refresh, shared Canvas rendering, accessible fallback, and non-medical visual semantics.

### Modified Capabilities


## Impact

- Affects the wellness record page, wellness trends page, wellness trend domain/renderer, related static/page/domain tests, and release verification evidence.
- Reuses `canoe:v1:wellness-weight-records` and existing wellness preferences; no storage schema, medical event, treatment stage, or external dependency changes.
- All runtime additions remain inside the existing wellness subpackage; the main-package size guard remains binding.
