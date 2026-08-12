## 1. Batch Domain and Repository

- [x] 1.1 Add failing domain tests for one-to-thirty same-type batch expansion, custom-name normalization, duplicate rejection and cross-type rejection.
- [x] 1.2 Implement pure batch input expansion while leaving `TreatmentReminderV1` unchanged.
- [x] 1.3 Add failing repository tests for atomic batch creation, retry idempotency, rollback and update-with-append revision handling.
- [x] 1.4 Implement `createRemindersBatch` and `updateReminderAndAppend` with verified persistence and stable operation IDs.

## 2. Future Reminder Page

- [x] 2.1 Add failing page tests for catalog multi-select, multiple custom items, stage-preset selection and edit-mode additions.
- [x] 2.2 Implement same-type selected-item state, selected-item presentation and shared batch fields for create and edit modes.
- [x] 2.3 Add failing controller tests for single, batch and update-with-append save routing, failure retention and post-save destination.
- [x] 2.4 Implement batch save orchestration without changing stage-6 treatment-plan behavior.

## 3. Phone Calendar Confirmation

- [x] 3.1 Add failing service tests for sequential batch export, partial success, permission denial stop, unsupported stop and unattempted results.
- [x] 3.2 Implement `addRemindersToPhoneCalendar` by composing the existing single-reminder calendar service.
- [x] 3.3 Add failing page tests for every-save confirmation, decline-without-native-call, per-item metadata persistence and duplicate/changed-event warnings.
- [x] 3.4 Implement the post-save confirmation and result summary for single, batch and edit saves.

## 4. Injection and Access Catalog

- [x] 4.1 Add failing catalog tests for the approved category shortcuts, specific injection names, aliases, stages and official source resolution.
- [x] 4.2 Upgrade the catalog version, preserve existing IDs and add endocrine injections, HER2 injection/infusion aliases, long/short-acting white-cell support, and port/PICC/CVC maintenance entries.
- [x] 4.3 Verify catalog safety rules continue to forbid dose, regimen, suitability, ranking and recommendation fields.

## 5. Regression and Delivery

- [x] 5.1 Run focused domain, repository, page and phone-calendar tests and fix regressions with failing tests first.
- [x] 5.2 Run the full Node suite, strict OpenSpec validation, deterministic generators, release verification and package-budget checks.
- [x] 5.3 Compile with the WeChat developer tools CLI when available and document any device-only verification that remains.
- [x] 5.4 Obtain an independent code review and address every critical or important finding before handoff.
