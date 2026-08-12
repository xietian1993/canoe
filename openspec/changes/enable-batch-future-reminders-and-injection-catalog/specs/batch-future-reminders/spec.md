## ADDED Requirements

### Requirement: Same-type future arrangements support multiple selections
The system SHALL allow a user creating a medication, examination, treatment, or surgery reminder to select between one and thirty catalog or custom items of that same type. The system MUST preserve selections across search and MUST store every selected item as an independent reminder sharing the submitted schedule, stage, details, note, and alarm offset.

#### Scenario: User creates several future medication reminders
- **WHEN** the user selects several medication items, chooses one future date and time, and saves
- **THEN** the system stores one active local reminder per selected item with the same shared fields and distinct stable reminder IDs

#### Scenario: User attempts a cross-type or oversized batch
- **WHEN** a batch contains no item, more than thirty items, or items from different reminder types
- **THEN** the system rejects the entire batch without writing any reminder

#### Scenario: Stage preset begins a same-type selection
- **WHEN** a verified stage shortcut opens the future reminder page
- **THEN** the preset is the first selected item and the user can add other items only from the same reminder type

### Requirement: Batch reminder writes are retry-safe
The system MUST validate an entire batch before persistence, MUST NOT report success for a partial business batch, and MUST use a stable operation identifier so that retrying the same save does not create duplicate reminders.

#### Scenario: Local persistence fails during a batch
- **WHEN** business or synchronization metadata cannot be fully persisted and verified
- **THEN** the system restores the previous verified state, reports a recoverable error, and does not ask to write to the phone calendar

#### Scenario: User retries the same operation
- **WHEN** the same operation identifier is submitted after an uncertain save result
- **THEN** the repository returns the already-created matching reminders or completes the original operation without creating duplicates

### Requirement: Editing can append independent reminders
The system SHALL allow an active reminder to remain the primary editable reminder while adding new items of the same type. Saving MUST update the primary reminder with optimistic revision checking and create each additional item as an independent reminder; it MUST NOT implicitly cancel or delete other existing reminders.

#### Scenario: User edits and appends two items
- **WHEN** the user changes the current reminder and adds two same-type items
- **THEN** the system updates the current reminder once and creates two new reminders that share the submitted schedule and common fields

### Requirement: Every successful save offers phone calendar export
After a successful single, batch, or edit save, the system SHALL explicitly ask whether the saved active future reminders should be added to the phone calendar. Declining MUST make no native calendar call. Confirming SHALL process reminders sequentially and report per-item results without rolling back local reminders.

#### Scenario: User declines after local save
- **WHEN** the save succeeds and the user chooses not to add the reminders to the phone calendar
- **THEN** the local reminders remain available and the system requests no calendar permission

#### Scenario: Batch calendar export partially succeeds
- **WHEN** the user confirms calendar export and only some native calls succeed
- **THEN** successful results receive device calendar metadata, failed items remain locally available for retry, and the page reports success, failure, and unattempted counts

#### Scenario: Calendar permission is denied
- **WHEN** a native calendar call reports permission denial
- **THEN** the system stops the remaining batch calls, retains all local reminders, and shows the existing permission recovery guidance

#### Scenario: Edited reminder was already exported
- **WHEN** the user saves a reminder that previously had successful calendar metadata
- **THEN** the system explains that the old phone calendar event is not modified and warns before potentially adding a duplicate or replacement event
