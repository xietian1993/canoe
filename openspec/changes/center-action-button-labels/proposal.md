## Why

Native mini-program buttons that are enlarged to meet touch-target requirements retain top-biased line-box layout, making labels such as the companion-room actions appear visually high. A shared, semantic alignment contract is needed now to make the behavior consistent across registered pages and isolated components while preserving the layouts of content cards.

## What Changes

- Add a shared `ui-action-button` WXSS contract for centered, wrapping action-button labels with a minimum touch target and natural line height.
- Classify every native button in registered pages and custom components as either a centered action button or a documented, explicitly styled content-button exception.
- Apply the shared class to companion, onboarding, record, treatment, profile, privacy, breast-awareness, science, and supporting-component action controls without changing their copy, business behavior, or visual theme.
- Add static contract and classification tests plus full automated and WeChat Developer Tools verification for normal, large, extra-large, and narrow-screen states.

## Capabilities

### New Capabilities

- `action-button-alignment`: Defines the shared alignment, responsive wrapping, classification, and verification requirements for native mini-program action buttons.

### Modified Capabilities

None.

## Impact

This affects mini-program WXML/WXSS in the main package, breast-awareness and science subpackages, selected isolated custom components, application style imports, and static Node tests. It introduces no dependency, API, data-model, copy, or workflow change; `project.config.json` remains outside the change.
