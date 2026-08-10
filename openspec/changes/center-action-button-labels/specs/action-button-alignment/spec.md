## ADDED Requirements

### Requirement: Shared centered action-button contract

The mini-program SHALL provide a reusable `ui-action-button` style contract for semantic action buttons. The contract MUST use border-box flex layout, center label content on both axes, preserve `min-height: var(--touch-target)`, use symmetric vertical padding, natural relative line height, centered text, normal white-space, and wrapping that can break long content. The contract MUST NOT impose a fixed `height` or rely on a height-matched fixed line-height, negative margin, text translation, or platform-specific pixel compensation.

#### Scenario: A standard action label fits on one line

- **WHEN** an action button label fits in its available width at the standard font size
- **THEN** the label SHALL be visually centered vertically and horizontally within the button while the control retains at least the touch-target minimum height

#### Scenario: An action label wraps under constrained width or larger font size

- **WHEN** an action button label cannot fit on one line because of large text, extra-large text, or a narrow viewport
- **THEN** the label SHALL wrap without truncating key action text, the button SHALL grow with its content, and the complete label block SHALL remain centered

#### Scenario: Dynamic action state is displayed

- **WHEN** an action button displays dynamic copy, a loading state, or a disabled state
- **THEN** the state SHALL preserve the same alignment contract and SHALL NOT introduce a material width or height jump caused by the shared style

### Requirement: Semantic button classification and exceptions

Every native button in registered mini-program pages and custom components SHALL be explicitly classified as a `ui-action-button` or as an approved content-button exception. The implementation MUST use the shared class for ordinary actions, pill options, centered choices, icon-and-label actions, and icon-only actions that use the shared center axis. The implementation MUST maintain a finite explicit exception list for controls whose semantic content requires specialized layout.

#### Scenario: An ordinary action control is rendered

- **WHEN** a page or component renders a native button whose purpose is to invoke an ordinary action, select a centered option, retry, control reading, open the companion home, or dismiss a bubble
- **THEN** the button SHALL include the `ui-action-button` class and retain its page-specific visual styling

#### Scenario: A content-rich control is rendered

- **WHEN** a page or component renders a stage or garden node, expandable article/content card, left-aligned treatment/template/recovery card, calendar date control, month arrow, icon floating control, or profile split-entry row
- **THEN** the control SHALL retain an explicit specialized layout class and SHALL NOT be forced into the shared centered action-button layout

#### Scenario: A newly added native button lacks classification

- **WHEN** static verification scans registered WXML and encounters a native button with neither the shared class nor an approved explicit exception class
- **THEN** verification SHALL fail and identify the unclassified button

### Requirement: Global application across audited packages

The action-button contract SHALL be available to the main package through `app.wxss` and SHALL be imported directly by isolated components that need it. The implementation SHALL audit and classify action buttons in companion, onboarding, journey, health record, future arrangement, treatment calendar, treatment plan edit/list/history/detail, profile, privacy, pet profile, breast-awareness, all science subpackages, science article views, and supporting components including bottom navigation, font controls, state panel, pet speech bubble, and pet avatar entry.

#### Scenario: Companion screenshot actions are rendered

- **WHEN** the companion page renders its state action, gesture confirmation, profile action, pet-control actions, task actions, interaction-intent choices, and feeling choices
- **THEN** every listed action button SHALL use the shared centered action-button contract

#### Scenario: An isolated component renders an action

- **WHEN** pet avatar, pet speech bubble, science article view, science reader, state panel, or another style-isolated audited component renders an action button
- **THEN** the component SHALL import the shared action-button style within its own WXSS boundary and its action button SHALL use `ui-action-button`

### Requirement: Regression and release verification

The repository SHALL maintain static tests for the shared style declarations, app and isolated-component imports, complete native-button classification, and companion screenshot-action coverage. Before release, the change SHALL pass all existing page tests, full Node tests, static safety scanning, release validation, and package-budget checks. The change SHALL also be compiled and visually inspected in WeChat Developer Tools at standard, large, extra-large, and narrow-screen settings.

#### Scenario: Automated verification is run

- **WHEN** the action-button change is ready for verification
- **THEN** static contract tests, complete Node tests, static safety scanning, release validation, and package-budget checks SHALL pass without relaxing existing assertions

#### Scenario: Developer Tools preview is inspected

- **WHEN** the mini-program is previewed in WeChat Developer Tools at standard, large, extra-large, and narrow-screen settings
- **THEN** single-line labels SHALL be centered, wrapping labels SHALL grow without overlap or overflow, content-button exceptions SHALL preserve their specialized layouts, and loading and disabled actions SHALL retain alignment
