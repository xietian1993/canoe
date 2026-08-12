## ADDED Requirements

### Requirement: Multiple sleep segments use the local wake date
The system SHALL accept multiple non-overlapping sleep segments for one local wake date, SHALL derive `wakeDate` from `wakeAt` in the device local timezone, and SHALL aggregate every valid segment under that wake date. A segment MUST have a stable identity, MUST end after it starts, MUST be no longer than 24 hours, and MUST NOT have a future wake time.

#### Scenario: Cross-midnight sleep belongs to the wake date
- **WHEN** a user saves a segment from 23:30 on 2026-08-11 until 06:30 on 2026-08-12 in the device local timezone
- **THEN** the system stores `wakeDate` as `2026-08-12` and includes the segment in the 2026-08-12 aggregate

#### Scenario: Multiple segments aggregate once per wake date
- **WHEN** a valid 7-hour overnight segment and a valid 30-minute nap both have local wake date 2026-08-12
- **THEN** the system preserves both segment identities and reports 450 total minutes for 2026-08-12

#### Scenario: Invalid sleep remains an editable draft
- **WHEN** a proposed segment overlaps an existing segment, ends no later than it starts, exceeds 24 hours, or wakes in the future
- **THEN** the system rejects the write with a specific recoverable error, retains the draft, and does not silently change either timestamp

### Requirement: Weight is unique per local date and stored canonically in kilograms
The system SHALL keep at most one weight record per valid device-local date, SHALL preserve its stable `recordId` and `createdAt` during same-date updates, and SHALL store a decimal-normalized `valueKg` regardless of whether the user enters kg or 斤. The conversion MUST use `1 斤 = 0.5 kg`, while `inputUnit` only controls restored input and display preference.

#### Scenario: 斤 input is normalized to kilograms
- **WHEN** the user saves `120.0` 斤 for 2026-08-12
- **THEN** the system stores `valueKg` as `60.0`, stores `inputUnit` as `jin`, and can display both unit values without creating a second source of truth

#### Scenario: Same-date weight updates in place
- **WHEN** a weight record already exists for 2026-08-12 and the user saves another valid value for that date
- **THEN** the system updates that record, preserves its `recordId` and `createdAt`, and still returns exactly one record for 2026-08-12

#### Scenario: Weight validation avoids medical judgment
- **WHEN** weight input is malformed, has an unsafe timestamp, or normalizes outside the storable 1–500 kg boundary
- **THEN** the system rejects the write as invalid without labeling any valid value normal, high, low, healthy, or risky

### Requirement: Wellness writes are verified and recoverable
The system SHALL persist sleep sessions, weight records, and reminder preferences under `canoe:v1:wellness-sleep-sessions`, `canoe:v1:wellness-weight-records`, and `canoe:v1:wellness-preferences`. Every mutation MUST validate before writing and MUST re-read and verify the intended version and identity before reporting success. Read failures and malformed caches MUST return controlled recoverable errors and MUST NOT overwrite the affected cache with an empty value.

#### Scenario: Identical sleep retry is idempotent
- **WHEN** an uncertain save is retried with the same stable `sessionId` and identical normalized content
- **THEN** the system returns the existing session as success and does not append a duplicate

#### Scenario: Read-back cannot prove the write
- **WHEN** storage accepts a write but the subsequent read fails or does not contain the intended stable identity
- **THEN** the system reports an uncertain recoverable result and allows repair by stable session ID or local-date key without duplicating data

#### Scenario: Malformed cache is preserved for recovery
- **WHEN** a versioned wellness store or one of its required entries is malformed
- **THEN** the system returns a controlled read error, isolates the invalid data from normal results, and does not replace the stored value with an empty array

#### Scenario: Full local-data clear verifies all wellness keys
- **WHEN** the user confirms full local-data deletion
- **THEN** the system removes and re-reads all three wellness storage keys and reports failure if any one remains

### Requirement: Date-level growth is idempotent and monotonic
The system SHALL map a recorded sleep wake date to `evt_wellness_sleep_<YYYYMMDD>` and a recorded weight local date to `evt_wellness_weight_<YYYYMMDD>`. Pet progress MUST count each category at most once per date, MUST be repairable from stored dates after a growth-write failure, and MUST NOT decrease when a wellness record is deleted.

#### Scenario: Same-day sleep segments earn one growth event
- **WHEN** multiple sleep segments are successfully stored with wake date 2026-08-12
- **THEN** pet synchronization registers only `evt_wellness_sleep_20260812` for those segments

#### Scenario: Same-date weight update does not add growth
- **WHEN** a stored weight for 2026-08-12 is updated or its save is retried
- **THEN** pet synchronization keeps a single `evt_wellness_weight_20260812` event

#### Scenario: Growth failure does not roll back health data
- **WHEN** a wellness write succeeds and the pet growth write fails
- **THEN** the wellness record remains saved and a later record-page or pet-home synchronization repairs the missing date-level event

### Requirement: Wellness records remain separate from medical events
The system MUST keep sleep sessions and weight records outside `HealthEventV3`, treatment plans, future reminders, and the existing medical event-type inventory. Record-page navigation MAY adapt wellness records into display cards but MUST NOT serialize them as medical events. The system SHALL preserve the stable IDs, order, user-visible labels, record-type mappings, routes, and existing navigation and save behavior of stages 1 through 8.

#### Scenario: User selects a wellness record type
- **WHEN** the user chooses sleep or weight on the existing record page
- **THEN** the system navigates to the focused wellness subpackage flow and leaves existing medical save behavior unchanged

#### Scenario: Existing user upgrades
- **WHEN** a user with existing medical records opens the wellness feature for the first time
- **THEN** the system initializes an empty wellness view without migrating or modifying any existing medical record

#### Scenario: Existing stage definitions and mappings remain unchanged
- **WHEN** the wellness routes and record choices are added and the stage catalog is compared with its pre-change static snapshot
- **THEN** stages 1 through 8 retain the same stable IDs, order, labels, record-type mappings, routes, and existing navigation and save behavior, and no wellness route appears as a stage definition or recommendation

### Requirement: Wellness pages remain operable and share-safe across supported layouts
The system SHALL keep the record, trends, and reminders pages operable in every combination of `standard`, `large`, and `extra-large` font modes with regular and narrow-screen viewports. Important text MUST wrap without truncation, overlap, or horizontal page overflow, and native pickers, tabs, toggles, retry controls, and primary and secondary actions MUST remain reachable and tappable through the normal vertical scroll. Each page SHALL use the safe-page-sharing boundary, and its share title, path, query, and other payload MUST NOT serialize locally stored sleep or weight entries, values, dates or times, stable record IDs, notes, reminder preferences, calendar fingerprints, or device synchronization results.

#### Scenario: Three pages pass the full layout matrix
- **WHEN** each of record, trends, and reminders is rendered in `standard`, `large`, and `extra-large` modes at both regular and narrow-screen widths
- **THEN** important text wraps without truncation or overlap, the page has no horizontal overflow, and every picker, tab, toggle, retry control, and primary or secondary action remains reachable and tappable

#### Scenario: Narrow trend page preserves its text alternative
- **WHEN** chart coordinate labels are condensed for a narrow screen or `extra-large` text
- **THEN** every date and recorded or “未记录” value remains present in the readable text detail, and neither Canvas nor its fallback notice covers the detail or retry action

#### Scenario: Wellness page sharing excludes local health data
- **WHEN** a user shares the record, trends, or reminders page
- **THEN** the share result contains only a neutral static page identity and any navigation-only wellness type, and contains no stored record, value, date or time, stable ID, note, reminder preference, fingerprint, or device result
