## 1. Shared style contract and static guardrails

- [ ] 1.1 Create `miniprogram/styles/action-button.wxss` with the semantic `ui-action-button` flex-centering, touch-target, natural-line-height, symmetric-padding, and wrapping contract; do not add a fixed height or positional centering workaround.
- [ ] 1.2 Import the shared style from `miniprogram/app.wxss` so main-package and subpackage pages receive the contract.
- [ ] 1.3 Export the existing WXML tokenizer and add reusable static assertions that reject every unclassified native button while allowing only a finite explicit content-button exception set.
- [ ] 1.4 Add static tests for the shared CSS declarations, the app import, full registered-WXML classification, and the companion screenshot-action regression set.

## 2. Companion and reusable components

- [ ] 2.1 Apply `ui-action-button` to all companion state, gesture-confirmation, profile, pet-control, task, intent, and feeling actions; remove only local declarations that conflict with natural shared alignment.
- [ ] 2.2 Apply the shared class and direct WXSS import to style-isolated pet-avatar, pet-speech-bubble, state-panel, science-article-view, and science-reader action controls, including retry, close, open-home, copy, playback, navigation, stop, and speed controls.
- [ ] 2.3 Audit bottom navigation, font-size controls, and other supporting shared components; classify every native button as shared action or explicit specialized exception.
- [ ] 2.4 Run the focused companion/component/static test suites and correct classification or cascade failures.

## 3. Core page packages

- [ ] 3.1 Classify and update onboarding and journey actions, including previous, continue, start, save, skip, retry, clear, and centered choices.
- [ ] 3.2 Classify and update health-record, future-arrangement, and detail-page save, edit, delete, switch, confirm, cancel, and navigation actions.
- [ ] 3.3 Classify and update treatment-plan edit, list, history, and detail actions; preserve left-aligned treatment/template/recovery cards as explicit specialized-layout exceptions.
- [ ] 3.4 Classify and update treatment-calendar actions while preserving date cells, month arrows, and icon-only calendar controls as explicit specialized-layout exceptions.

## 4. Profile, privacy, and awareness packages

- [ ] 4.1 Classify and update profile, privacy, and pet-profile ordinary action buttons; preserve profile split-entry rows and other compound navigation layouts as explicit exceptions.
- [ ] 4.2 Classify and update all breast-awareness subpackage action buttons, including daily-focus controls and centered selection options.
- [ ] 4.3 Confirm content cards, stage paths, garden nodes, treatment-selection cards, calendar controls, and other exceptions retain their intended block, grid, or specialized flex layout without top-biased text or icon regressions.

## 5. Science packages and reading experience

- [ ] 5.1 Classify and update action buttons in each of the eight science subpackages and their article views, retaining article cards and expandable content cards as explicit exceptions.
- [ ] 5.2 Verify science-reader loading, disabled, playback, segment-navigation, stop, and speed-selection states inherit the shared contract without visual jumps.

## 6. Complete static and automated verification

- [ ] 6.1 Run the button-alignment static contract test and all focused page/component tests after the audit; fix all unclassified-button and style-import failures.
- [ ] 6.2 Run the complete Node test suite, static safety scan, release validation, and package-budget check required by repository scripts.
- [ ] 6.3 Run `git diff --check` and confirm no task modifies, stages, or overwrites `project.config.json`.

## 7. Developer Tools visual and preview verification

- [ ] 7.1 Compile the mini-program in WeChat Developer Tools and inspect companion screenshot actions, onboarding, records, treatment, profile/privacy, awareness, and science representative pages at the standard font size.
- [ ] 7.2 Repeat visual inspection at large and extra-large font sizes and in a narrow-screen simulator; verify wrapping labels grow naturally with no clipping, overlap, or truncation.
- [ ] 7.3 Inspect loading and disabled controls plus every content-button exception category; verify alignment is stable and specialized layouts remain intact.
- [ ] 7.4 Re-run `openspec validate center-action-button-labels --strict` after implementation work and retain the apply-ready OpenSpec artifacts with the implementation commit.
