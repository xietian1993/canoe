## ADDED Requirements

### Requirement: Treatment-plan guide maintains a centered two-column rhythm
The treatment-plan editor SHALL align the small pet and explanation control on a shared vertical center using a fixed pet column and an adaptive guide column.

#### Scenario: Standard-width editor is displayed
- **WHEN** the user opens treatment-plan editor steps 2 through 4 on a standard-width device
- **THEN** the pet occupies a 150rpx left column and the explanation control fills the adjacent adaptive column with centered text

### Requirement: Narrow-screen guide remains readable and symmetric
The guide SHALL switch to a single centered column at 360px and below without clipping or reducing the explanation control touch target.

#### Scenario: Narrow or large-text editor is displayed
- **WHEN** the available viewport is 360px or narrower
- **THEN** the pet and explanation control stack in one column and the control keeps its full available width and centered text

### Requirement: Existing guide behavior remains unchanged
The alignment change SHALL preserve the explanation button binding and the shared speech-bubble behavior.

#### Scenario: A user opens the guide explanation
- **WHEN** the user taps “请小舟解释这一页”
- **THEN** the existing local step explanation still displays and can be dismissed
