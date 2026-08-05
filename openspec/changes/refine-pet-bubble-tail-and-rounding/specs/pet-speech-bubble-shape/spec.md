## ADDED Requirements

### Requirement: Reply bubble uses a rounded compact surface
The shared pet speech bubble SHALL render its compact reply surface with a 42rpx corner radius while preserving its existing text scroll region and dismissal control.

#### Scenario: A visible compact reply is shown
- **WHEN** the pet home displays a visible reply bubble
- **THEN** the bubble surface uses a 42rpx rounded outline without changing the width, padding, scroll behavior, or close-button touch target

### Requirement: Right-side reply tail is slender and ear-directed
The shared pet speech bubble MUST render a right-side tail as a 14rpx × 36rpx slender shape that extends from the bubble's left mid-to-lower edge toward the pet ear or cheek boundary.

#### Scenario: Right-side reply bubble is rendered
- **WHEN** the speech bubble receives `side="right"`
- **THEN** its tail remains on the bubble's left edge, is thinner than it is tall, and does not relocate to the right edge on narrow screens

### Requirement: Bubble accessibility behavior is retained
The refined bubble SHALL retain scrollable long text, the visible dismiss action, and reduced-motion handling.

#### Scenario: A long reduced-motion reply is displayed
- **WHEN** a reduced-motion user opens a reply that exceeds the compact surface height
- **THEN** the text remains scrollable and the dismiss action remains available without any looping animation
