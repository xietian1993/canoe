## ADDED Requirements

### Requirement: Pet-home reply bubble preserves avatar clearance

When the pet-home reply is visible, the bubble body SHALL remain outside the reply-state avatar display frame in standard and narrow layouts.

#### Scenario: Standard companion scene

- **WHEN** a reply is displayed in a 690rpx companion scene
- **THEN** the 220rpx bubble body is positioned at least 96rpx to the right of the avatar display frame
- **AND** the bubble body does not overlap the avatar face, ears or body.

#### Scenario: Constrained companion scene

- **WHEN** the companion scene is narrower than its standard width
- **THEN** the bubble body width is capped by `calc(100% - 424rpx)`
- **AND** the body still retains at least 50rpx of clearance from the avatar display frame.

### Requirement: Pet-home tail connects at the avatar edge

When the pet-home reply bubble is visible, its tail SHALL be a slim visual connector rather than a body overlay.

#### Scenario: Ear-side reply tail

- **WHEN** the right-side pet-home bubble renders
- **THEN** its tail starts from the left bubble edge at the avatar's right-ear or right-cheek height
- **AND** only the tail may approach the avatar silhouette.

### Requirement: Shared bubble fallbacks remain compatible

The shared speech-bubble component SHALL preserve its existing display behavior when a page does not provide a tail customization.

#### Scenario: Other page uses the component

- **WHEN** a page omits the bubble tail CSS properties
- **THEN** the tail retains its existing bottom-based placement and default dimensions
- **AND** scrolling, closing and reduced-motion behavior remain available.
