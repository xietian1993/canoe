## ADDED Requirements

### Requirement: Awareness companion context is whitelist-based
In awareness mode, companion consumers SHALL receive only observation count, latest observation date, whether a prepare-consultation item exists, and whether recent sleep or weight records exist. Observation notes, specific breast changes, family history, genetic information, examination results, weight values, sleep times, durations, and trends MUST NOT enter companion inputs, reply context, dialogue history, progress storage, or logs.

#### Scenario: Pet home loads detailed local awareness data
- **WHEN** awareness and wellness repositories contain detailed records
- **THEN** the pet home receives only the approved summary fields and cannot access detailed record values or text

### Requirement: Awareness observations are acknowledged without gamification
After a successful observation save, the system MAY show a non-medical acknowledgement that the item was recorded for later discussion. An observation save, update, retry, or deletion MUST NOT increment pet growth, unlock room items, trigger treatment celebration, or create a missed-record penalty.

#### Scenario: Observation is saved successfully
- **WHEN** the awareness repository confirms a newly saved observation
- **THEN** the page may show a gentle acknowledgement and pet growth, unlocks, treatment fireworks, and treatment completion counts remain unchanged

### Requirement: Pet home adapts to awareness mode without becoming a second pet
The shared pet home SHALL reuse the same pet profile, nickname, reduced-motion setting, avatar, room, and interaction actions. Awareness mode SHALL hide treatment tasks, treatment-completion celebrations, and treatment-record growth copy, and SHALL offer awareness-safe actions based on approved summary metadata. Care-journey behavior SHALL remain unchanged.

#### Scenario: Awareness user opens the pet home
- **WHEN** the saved experience mode is `awareness`
- **THEN** the same pet and room appear with awareness-safe prompts and no treatment-task or treatment-growth presentation

### Requirement: Profile provides mode-specific summaries and shortcuts
The profile page SHALL show the current experience direction. Awareness mode SHALL show observation count, latest observation date, profile completeness, and shortcuts to awareness education, awareness records, the shared pet home, and global font settings. Care-journey mode SHALL preserve current stage and treatment summary and SHALL provide a read-only awareness shortcut and an explicit switch-to-awareness action.

#### Scenario: Awareness profile opens
- **WHEN** an awareness user opens “我的”
- **THEN** the page shows awareness summary and the four awareness management shortcuts without requiring a treatment stage

### Requirement: Experience switching is explicit and non-destructive
Before changing the saved experience mode, the system MUST state that the change only affects the default home and navigation and does not delete history. Switching from awareness to care SHALL continue through stage selection; switching from care to awareness SHALL require explicit confirmation. A successful switch MUST preserve all stage, treatment-plan, treatment-record, observation, wellness, and pet data. A failed write MUST preserve the previous page, mode, and navigation.

#### Scenario: Care user switches to awareness
- **WHEN** a care user confirms the mode change and storage verifies the write
- **THEN** the system opens the awareness home and all existing care and pet data remain stored

#### Scenario: Awareness user chooses the care journey
- **WHEN** an awareness user selects the care direction
- **THEN** the existing stage selector opens and no existing awareness or wellness data is deleted

#### Scenario: Mode write fails
- **WHEN** the mode repository cannot verify the requested switch
- **THEN** the page reports the failure and keeps the previous mode, navigation, and all historical data unchanged
