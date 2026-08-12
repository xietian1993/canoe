## ADDED Requirements

### Requirement: Primary navigation exposes four mode-aware destinations
The system SHALL expose four stable primary destinations. Awareness mode SHALL label them “关注”, “记录”, “小舟”, and “我的”; care-journey mode SHALL label them “阶段”, “记录”, “小舟”, and “我的”. Every primary page MUST resolve labels and routes through the same mode-aware navigation contract.

#### Scenario: Awareness user moves through primary navigation
- **WHEN** a user with saved mode `awareness` opens any primary page
- **THEN** the bottom navigation shows the four awareness labels and every destination opens the awareness home, awareness record center, shared pet home, or profile respectively

#### Scenario: Care-journey user moves through primary navigation
- **WHEN** a user with saved mode `care-journey` opens any primary page
- **THEN** the bottom navigation shows the four care labels and preserves the existing stage and treatment-record destinations while adding the shared pet destination

### Requirement: Mode routing distinguishes missing, malformed, and failed state
An absent experience-mode key SHALL preserve legacy behavior by resolving to `care-journey`. A malformed stored value or storage read failure MUST return a recoverable error and MUST NOT silently route the user into either experience or overwrite the stored value.

#### Scenario: Legacy user has no mode key
- **WHEN** a previously installed user has accepted consent and a valid treatment stage but no experience-mode key
- **THEN** primary routing resolves to the existing care journey

#### Scenario: Mode storage is malformed
- **WHEN** the stored mode envelope is malformed or cannot be read
- **THEN** the page presents a retryable error and performs no mode switch or fallback write

### Requirement: Awareness record navigation does not require a treatment stage
The awareness “记录” destination SHALL open the awareness record center after validating local consent and mode, even when the user has no treatment stage. The care-journey “记录” destination SHALL continue to open the existing treatment calendar.

#### Scenario: Awareness user without a stage opens records
- **WHEN** an opted-in awareness user with no treatment stage selects “记录”
- **THEN** the awareness record center opens and the user is not redirected to stage onboarding

### Requirement: Care users can preview awareness content without changing mode
The system SHALL allow a care-journey user to open awareness education in read-only preview without changing the stored experience mode. An awareness user's profile shortcut SHALL open the editable awareness experience without a read-only preview parameter.

#### Scenario: Care user opens awareness education
- **WHEN** a care-journey user selects the daily awareness education shortcut
- **THEN** the system opens read-only awareness content and preserves `care-journey`

#### Scenario: Awareness user opens awareness from profile
- **WHEN** an awareness user selects the awareness shortcut in profile
- **THEN** the editable awareness home opens without forcing preview mode
