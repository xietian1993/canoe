## ADDED Requirements

### Requirement: Awareness records are projected into one local center
The awareness record center SHALL present “全部”, “观察卡”, “睡眠”, and “体重” views ordered by descending local date. It SHALL derive display cards by reading the existing awareness and wellness repositories and MUST NOT copy entries into a new combined store or serialize them as medical events.

#### Scenario: Multiple record types exist
- **WHEN** valid observations, sleep sessions, and weight records are available
- **THEN** the all view displays their privacy-safe projections in date order and each category view displays only its matching source type

#### Scenario: Existing user has no daily records
- **WHEN** an awareness user opens the record center with empty awareness and wellness stores
- **THEN** the system shows a neutral empty state without creating records, medical events, or treatment stages

### Requirement: Record mutations remain owned by their source domains
Observation creation, editing, and deletion SHALL use the existing awareness repository. Sleep and weight creation, editing, trends, and reminders SHALL use the existing wellness routes and repositories. The record center MUST preserve each source domain's validation, stable identities, consent guard, read-back verification, and deletion behavior.

#### Scenario: User adds an observation
- **WHEN** the user chooses to create an observation from the awareness record center and saves valid input
- **THEN** the awareness repository stores the card and the center refreshes its projection without writing a health event or wellness entry

#### Scenario: User selects sleep or weight
- **WHEN** the user chooses a sleep or weight record action
- **THEN** the system opens the existing focused wellness flow and preserves existing wellness validation and stable identity rules

### Requirement: Source failures are isolated without destructive fallback
The record center SHALL report success or failure independently for awareness observations, sleep, and weight. If one source is unreadable or malformed, other successful sources SHALL remain visible, the failed category SHALL show a retryable error, and the system MUST NOT replace the failed cache with an empty store.

#### Scenario: Sleep storage is malformed while observations are valid
- **WHEN** the sleep repository returns a controlled read error and the awareness repository returns valid observations
- **THEN** observations remain visible, the sleep area reports a retry action, and no sleep cache write occurs

### Requirement: Awareness summaries contain only display-safe metadata
The record-center summary SHALL contain counts, record categories, local dates, source identities needed for navigation, and non-sensitive status labels. It MUST NOT expose observation note text, family history, imaging results, weight values, sleep timestamps, sleep durations, or trends to primary navigation, profile, or companion consumers.

#### Scenario: Summary is built from detailed local records
- **WHEN** detailed observation and wellness entries are projected for cross-page summaries
- **THEN** the resulting summary contains only the approved counts, dates, category existence, and consultation status flags

### Requirement: Awareness record center supports global layouts and controls
The record center SHALL expose the global font-size control and SHALL keep tabs, date cards, forms or routes, retry actions, and bottom navigation reachable in every combination of standard, large, and extra-large text with regular and narrow viewports.

#### Scenario: Narrow record center uses extra-large text
- **WHEN** the awareness record center renders in extra-large mode on a narrow viewport
- **THEN** tabs and actions wrap or stack, records remain readable, and the page has no horizontal overflow or inaccessible action
