## ADDED Requirements

### Requirement: Weight controls use explicit accurate unit copy
The weight record page SHALL label its unit controls “公斤（kg）” and “斤（500g）”. The system MUST continue to convert `1 斤 = 0.5 kg`, store canonical `valueKg`, and use the selected unit only for input restoration and display. It MUST NOT label 斤 as grams alone or change existing stored values when the display unit changes.

#### Scenario: User selects kilograms
- **WHEN** the kg unit is available or selected on the weight record page
- **THEN** the control reads “公斤（kg）” and saved values remain canonical kilograms

#### Scenario: User selects jin
- **WHEN** the 斤 unit is available or selected on the weight record page
- **THEN** the control reads “斤（500g）”, 120 斤 displays as 60.0 kg in conversion copy, and storage contains one canonical 60.0 kg value

### Requirement: Weight record page shows a selected-date seven-day trend
The weight record page SHALL show exactly seven consecutive device-local natural dates ending on the currently selected valid weight date. It SHALL read existing records from the wellness repository, preserve every missing date as a “未记录” text entry, render one point per recorded date, and connect or fill only contiguous recorded dates. It MUST NOT carry forward, interpolate, zero-fill, or use K-line semantics.

#### Scenario: Default window ends today
- **WHEN** the page opens for a new weight record on device-local date 2026-08-13
- **THEN** the inline trend contains exactly 2026-08-07 through 2026-08-13 in order

#### Scenario: Historical window ends on selected date
- **WHEN** the user changes the record date to 2026-08-05
- **THEN** the inline trend contains exactly 2026-07-30 through 2026-08-05 and the selected date is eligible for highlight

#### Scenario: Missing date breaks visual continuity
- **WHEN** records exist on the first and third dates but the intervening date is missing
- **THEN** the missing date reads “未记录” and neither the line nor watercolor fill spans between the two points

#### Scenario: Window contains one or equal points
- **WHEN** the window contains one point or multiple equal values
- **THEN** the system renders truthful points with no invented connection and applies only visual scale padding

### Requirement: Successful weight saves immediately refresh the inline trend
After a verified weight create or same-date update succeeds, the page SHALL re-read repository records, update complete text details, and redraw the selected-date seven-day chart before the save interaction settles. A failed weight write MUST retain the draft and existing trend. A trend read or draw failure after a successful write MUST NOT roll back the weight and MUST expose retryable, save-aware feedback.

#### Scenario: New weight appears after save
- **WHEN** a new weight for the selected date is verified successfully
- **THEN** the page re-reads local records and shows the new date/value point without requiring navigation to the full trends page

#### Scenario: Same-date update replaces the point
- **WHEN** an existing selected-date weight is updated successfully
- **THEN** the refreshed chart contains the updated value and still contains exactly one point and record identity for that date

#### Scenario: Save fails
- **WHEN** the weight repository rejects or cannot verify the write
- **THEN** the page retains the entered draft and previously rendered trend and does not claim that the trend changed

#### Scenario: Refresh fails after save
- **WHEN** the weight write succeeds but subsequent trend reading or Canvas drawing fails
- **THEN** the saved weight remains committed and the page explains that the trend did not refresh and offers a retry action

#### Scenario: Stale load completes late
- **WHEN** a prior trend request completes after the user has selected another date or unit
- **THEN** the stale result cannot replace the latest date, unit, details, series, or Canvas

### Requirement: Inline weight trend is attractive, accessible, non-medical, and share-safe
The inline trend SHALL use a watercolor leaf-bud visual treatment with neutral colors, SHALL highlight the just-saved date without interpreting it, and SHALL provide a complete seven-row text equivalent before Canvas drawing. Empty and Canvas-failure states MUST remain understandable and retryable. The chart and actions MUST remain operable in `standard`, `large`, and `extra-large` font modes at regular and narrow widths. Reduced-motion mode MUST remove save feedback animation. Sharing MUST use neutral static page data and MUST NOT include any weight value, trend row, date detail, record identity, or preference.

#### Scenario: Empty trend is friendly and factual
- **WHEN** none of the seven dates has a valid weight record
- **THEN** the card shows a leaf-bud empty state and “这 7 天还没有体重记录” without medical advice or invented values

#### Scenario: Canvas drawing fails
- **WHEN** Canvas selection, 2D context acquisition, or drawing throws or is unavailable
- **THEN** all seven text rows remain readable, a controlled notice appears, and the user can retry drawing

#### Scenario: Layout matrix remains operable
- **WHEN** the page is rendered in each supported font mode at regular and narrow widths
- **THEN** unit controls, save/update, trend actions, Canvas or fallback, text details, and retry remain reachable without horizontal page overflow or overlap

#### Scenario: Reduced motion is enabled
- **WHEN** the user has enabled the existing reduced-motion preference and a weight save succeeds
- **THEN** the trend refreshes with a static highlight and no save animation

#### Scenario: Weight page is shared
- **WHEN** a user invokes page sharing before or after trend loading
- **THEN** the share payload contains only neutral navigation data and no local weight or trend content
