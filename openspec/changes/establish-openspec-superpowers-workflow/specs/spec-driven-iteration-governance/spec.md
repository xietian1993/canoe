## ADDED Requirements

### Requirement: Development iterations use an OpenSpec change
The repository MUST require every user-requested feature, defect fix, interaction adjustment, and release-impacting documentation change to use a matching repo-local OpenSpec change before implementation begins.

#### Scenario: No matching active change exists
- **WHEN** an agent begins a development iteration and `openspec list` has no matching active change
- **THEN** the agent creates a kebab-case change and completes the required proposal, design, specification, and task artifacts before changing product code

#### Scenario: Matching active change exists
- **WHEN** an agent begins a development iteration and finds a matching active change
- **THEN** the agent reads its OpenSpec apply instructions and implements only its remaining tasks

### Requirement: OpenSpec artifacts remain versioned and valid
The repository MUST preserve OpenSpec skills, planning directories, and change artifacts in version control, and each completed change MUST pass strict OpenSpec validation.

#### Scenario: Change is ready for completion
- **WHEN** all implementation tasks for an OpenSpec change are marked complete
- **THEN** the agent runs `openspec validate <change-name> --strict` before claiming the change is complete

### Requirement: Superpowers governs implementation execution
The repository MUST require Superpowers brainstorming and planning for new behavior, systematic debugging for defects, test-driven development for behavior changes, verification before completion, and user-directed branch finishing.

#### Scenario: Feature implementation begins
- **WHEN** a user requests a new feature or interaction behavior
- **THEN** the agent uses Superpowers brainstorming, obtains confirmation, creates an implementation plan, and applies tasks with a failing test before the production change

#### Scenario: Defect repair begins
- **WHEN** a user reports a defect or unexpected behavior
- **THEN** the agent first uses Superpowers systematic debugging and adds a regression test before the repair

#### Scenario: Branch is ready for integration
- **WHEN** verification evidence is available for a completed iteration
- **THEN** the agent uses Superpowers branch-finishing workflow and lets the user choose merge, pull request, or branch preservation

### Requirement: Iteration delivery is traceable
The repository MUST require every development-iteration delivery note to state the OpenSpec change name and the commands and results used to verify the change.

#### Scenario: Agent reports an iteration
- **WHEN** an agent reports the result of a development iteration
- **THEN** the report identifies the OpenSpec change and verification evidence alongside the commit or integration state
