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

#### Scenario: Preferred unit persists across dates and trends
- **WHEN** the user selects 斤, saves a weight, and later opens a date without a weight record or opens trends
- **THEN** the record form restores 斤 and trend values display in 斤 while canonical stored weights remain kg

#### Scenario: Viewing a historical record does not replace the preference
- **WHEN** the cached preference is 斤, the user views an older kg record, and then switches to a date without a record on the same page
- **THEN** the historical date displays kg while selected, the empty date restores 斤, and trends remain in 斤 unless the user actively changes or successfully saves a new preference

#### Scenario: Unit update preserves concurrent reminder metadata
- **WHEN** reminder metadata changes before a preferred-unit update is persisted
- **THEN** the unit update fresh-reads and merges preferences, preserving the latest complete sleep and weight reminder objects

#### Scenario: Device runtime has no BigInt support
- **WHEN** a user saves a valid kg or 斤 weight on a supported Mini Program device whose JavaScript runtime does not provide `BigInt`
- **THEN** the system normalizes the decimal value to one-decimal canonical kilograms and completes the verified local save without throwing a runtime compatibility error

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

### Requirement: Stored local dates remain authoritative across device timezone changes
The system SHALL derive `wakeDate` and `localDate` from the current device timezone only when creating a new record. When reading a version-1 record, the stored valid calendar date SHALL remain authoritative even if the same timestamps would project to another date in the reader's current timezone. Without consulting the reader's current timezone, `wakeDate`/`wakeAt` and `localDate`/`measuredAt` MUST also be a possible pair within the actual global civil offset bounds UTC-12 through UTC+14: for stored date D, the timestamp MUST be in the half-open interval from D's UTC midnight minus 14 hours through the next UTC midnight plus 12 hours. Stored readers MUST still reject impossible calendar dates, impossible stored-date/timestamp pairs, invalid timestamps, invalid intervals or ranges, malformed identities, and invalid envelopes. Wellness and private pet readers MUST apply the same shared pure relation check before pet progress can be written.

#### Scenario: Another timezone reads valid version-1 records
- **WHEN** a valid sleep session and weight record are created in one device timezone and later read in another timezone where their timestamps project to different local dates
- **THEN** the wellness repository and pet reconciliation accept the stored `wakeDate` and `localDate` and preserve their date-level event identities

#### Scenario: Impossible stored date remains invalid
- **WHEN** a version-1 sleep or weight entry contains `2026-02-30`
- **THEN** wellness reads and pet reconciliation fail closed with a controlled storage-read error

#### Scenario: Valid calendar date unrelated to its timestamp remains invalid
- **WHEN** a version-1 sleep or weight entry pairs a 2026 timestamp with `2099-12-31` or another date that cannot exist at that instant under any offset from UTC-12 through UTC+14
- **THEN** wellness reads and pet reconciliation fail closed before writing any pet progress

#### Scenario: Extreme-zone and cross-timezone records remain valid
- **WHEN** a stored date and timestamp are possible at the UTC-12 or UTC+14 boundary, or a Shanghai record is later read in LA or New York where the reader projects another local date
- **THEN** the stored date remains authoritative and keeps its original date-level identity

### Requirement: Direct wellness routes enforce current local consent
Before any record, trend, or reminder page reads or writes the wellness repository or synchronizes pet progress, the system MUST read the existing journey profile and validate the existing consent contract. Missing or withdrawn consent and journey-profile read failure MUST fail closed, MUST NOT access wellness or pet repositories, and MUST explicitly relaunch onboarding. Static share hooks MUST NOT bypass this boundary by reading local wellness state.

#### Scenario: Wellness route opens without accepted consent
- **WHEN** a user directly opens record, trends, or reminders with no profile, withdrawn consent, or a failed profile read
- **THEN** the page relaunches onboarding and makes zero wellness-repository and pet-repository calls

#### Scenario: Static sharing remains data-free
- **WHEN** a wellness share hook is invoked before route consent has been established
- **THEN** it returns the neutral static sharing payload without reading journey, wellness, or pet data

### Requirement: Sleep drafts remain distinct from stored sessions
The record page SHALL validate a proposed segment before adding it to a pending-draft collection and SHALL render stored and pending segments distinctly. Zero-length, future, over-24-hour, or overlapping proposals MUST NOT appear as stored. Removing a pending draft MUST be local-only. Editing a stored session MUST retain its stable `sessionId`, preserve the authoritative stored `wakeDate`, and call the repository update operation only when the edited interval remains on that same authoritative wake date. The first release MUST reject moving a persisted session to a different wake date before any repository update or growth registration, with guidance to delete and recreate it on the new date. The page SHALL reload and aggregate only the selected `wakeDate`, SHALL refresh when that date changes, and SHALL retain failed pending drafts for an idempotent retry.

#### Scenario: Invalid proposal is never shown as saved
- **WHEN** a proposed segment is zero-length or overlaps a stored or pending segment
- **THEN** the page reports the validation error and leaves both stored and pending rendered collections unchanged

#### Scenario: Pending deletion is local-only
- **WHEN** the user removes a pending segment before saving
- **THEN** the page removes only that draft and makes no repository delete call

#### Scenario: Stored session is edited by stable identity
- **WHEN** the user selects a stored segment, changes its valid interval, and saves
- **THEN** the page calls `updateSleepSession` with the same `sessionId`, refreshes the selected wake date, and recalculates the saved total

#### Scenario: Cross-timezone no-op edit preserves the authoritative wake date
- **WHEN** a stored session created under one timezone is opened and saved without changing its instant under another timezone
- **THEN** the update keeps the original stored `wakeDate`, uses the same stable `sessionId` and growth event ID, and does not add a second date-level growth event

#### Scenario: Persisted session cannot move to another wake date
- **WHEN** an edit would move a stored session to a different wake date
- **THEN** the page and controller reject it with delete-and-recreate guidance and make zero repository-update and zero growth-registration calls

#### Scenario: Failed sleep save remains retryable
- **WHEN** saving a valid pending segment fails or its result is uncertain
- **THEN** the pending draft remains visible with the same stable `sessionId` and a retry does not create a duplicate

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
