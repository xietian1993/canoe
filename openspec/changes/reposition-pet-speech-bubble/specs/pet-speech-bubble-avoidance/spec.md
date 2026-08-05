## ADDED Requirements

### Requirement: Reply bubble preserves the pet silhouette
The pet home SHALL render a visible reply bubble with its body entirely to the right of the 320rpx reply-state pet body, except for the bubble tail that visually connects at the pet’s right ear or cheek edge.

#### Scenario: Reply is shown on a standard-width screen
- **WHEN** the pet home renders a visible reply in its standard layout
- **THEN** the bubble body is at most 250rpx wide, is right-anchored within the scene, and the reply-state pet is positioned to its left

#### Scenario: Reply is shown on a narrow screen
- **WHEN** the pet home renders a visible reply at a viewport width of 340px or below
- **THEN** the bubble body remains at most 250rpx wide, stays within scene insets, and does not expand over the pet body

### Requirement: Reply tail connects at the pet edge
The shared speech bubble MUST render the right-side tail from the bubble’s left edge in a small, mid-to-lower connection area suitable for the pet’s ear or cheek boundary.

#### Scenario: Right-side reply bubble is rendered
- **WHEN** the speech bubble receives `side="right"`
- **THEN** its tail is smaller than the previous 28rpx square and is positioned away from the bubble’s bottom corner

### Requirement: Reply accessibility remains available
The repositioned speech bubble MUST retain its scrollable text, visible dismissal control, reduced-motion behavior, and focus-safe narrow-screen layout.

#### Scenario: Long reply is shown with a large font preference
- **WHEN** a reply exceeds the compact bubble’s readable height
- **THEN** the text remains available through the existing scroll region and the close button remains reachable
