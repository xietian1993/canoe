## ADDED Requirements

### Requirement: Missing trend dates remain missing
The system SHALL build trend windows from exactly 7 or 30 consecutive device-local natural dates including today. A date without a valid record MUST remain an explicit missing entry labeled “未记录”; sleep MUST NOT be zero-filled, and weight MUST NOT be carried forward, interpolated, or connected across the missing date.

#### Scenario: Seven-day window includes today
- **WHEN** the user selects the near-7-day view on local date 2026-08-12
- **THEN** the system projects exactly 2026-08-06 through 2026-08-12 in local-date order

#### Scenario: Weight line breaks across a missing date
- **WHEN** valid weight records exist for 2026-08-10 and 2026-08-12 but not 2026-08-11
- **THEN** the 2026-08-11 entry is “未记录” with no value and the line has no segment connecting the two recorded points

#### Scenario: Deleted final sleep segment restores missing state
- **WHEN** the final valid sleep segment for a date is deleted
- **THEN** the sleep trend shows that date as “未记录” rather than zero hours

### Requirement: Charts have readable text equivalents
The system SHALL provide a complete, readable per-date text equivalent for every sleep bar and weight point, including every missing date. The page MUST update text content before attempting Canvas drawing, and a Canvas selection or drawing failure MUST leave the text content available with a failure notice and retry action.

#### Scenario: Sleep detail matches its bar
- **WHEN** a sleep bar represents multiple segments for one wake date
- **THEN** the text equivalent shows the same date, total in hours and minutes, and the time range of every included segment

#### Scenario: Weight detail matches its point
- **WHEN** a weight point is rendered in the preferred kg or 斤 unit
- **THEN** the text equivalent shows the same date and converted value in that unit, and may state only the numeric difference from the previous valid record

#### Scenario: Canvas drawing fails
- **WHEN** Canvas node selection or drawing throws or is unavailable
- **THEN** the page displays “图形暂时没有显示，下面的记录明细仍可查看。”, retains the full date/value list, and offers a retry action

### Requirement: Trend charts use non-medical visual semantics
The system SHALL render aggregated sleep as bars and daily weight as a line whose segments connect only adjacent recorded dates. Charts MUST NOT show K-line semantics, targets, recommended ranges, risk colors, BMI, sleep-quality scores, diagnoses, or treatment conclusions.

#### Scenario: All weight values are equal
- **WHEN** every recorded value in a selected window is equal
- **THEN** the system applies symmetric visual padding to keep the line visible without synthesizing values or implying a target range

#### Scenario: Window contains one weight point
- **WHEN** the selected window contains exactly one valid weight record
- **THEN** the system displays one point and its text row without inventing a connecting line or additional data

#### Scenario: User changes preferred weight unit
- **WHEN** the preferred unit changes between kg and 斤
- **THEN** the chart labels, selected-point detail, and text rows convert from canonical kg consistently while the stored values remain unchanged
