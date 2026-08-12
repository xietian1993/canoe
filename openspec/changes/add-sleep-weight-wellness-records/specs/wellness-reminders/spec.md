## ADDED Requirements

### Requirement: Daily reminders require explicit phone-calendar confirmation
The system SHALL save independent sleep and weight reminder enabled states and `HH:mm` times locally without invoking a native calendar API. Before calling `wx.addPhoneRepeatCalendar`, the system MUST show the reminder title, time, and daily repeat rule and MUST receive explicit user confirmation. A denied, unsupported, failed, or synchronously thrown device result MUST NOT undo local preferences or wellness records.

#### Scenario: Local preference is saved without calendar sync
- **WHEN** the user enables a reminder or changes its time but does not confirm phone-calendar synchronization
- **THEN** the system saves the local preference and does not call a native calendar API

#### Scenario: User confirms a daily repeated reminder
- **WHEN** the user reviews the neutral title, chosen time, and daily repeat rule and explicitly confirms
- **THEN** the system calls `wx.addPhoneRepeatCalendar` once with `repeatInterval` set to `day` and stores the successful content fingerprint as `added`

#### Scenario: Native calendar is unavailable or denied
- **WHEN** the repeated-calendar API is unsupported, permission is denied, the call fails, or the API throws synchronously
- **THEN** the system preserves local settings, records a retryable device outcome, and does not create hundreds of one-time calendar items

### Requirement: Repeated-calendar start time uses the next local occurrence
The system SHALL set the repeated-calendar `startTime` to the earliest occurrence of the selected `HH:mm` that is strictly later than the current instant in the device local timezone. It MUST construct and advance local calendar dates rather than use UTC date boundaries or a fixed 24-hour offset. If today's local `HH:mm` is later than now, the system SHALL use today; if it is equal to or earlier than now, the system SHALL use the next local calendar date at that `HH:mm`.

#### Scenario: Selected time is still ahead today
- **WHEN** the device-local time is 08:59 on 2026-08-12 and the selected reminder time is 09:00
- **THEN** `startTime` represents 09:00 on 2026-08-12 in the device local timezone

#### Scenario: Selected time equals the current local minute
- **WHEN** the device-local time is exactly 09:00 on 2026-08-12 and the selected reminder time is 09:00
- **THEN** `startTime` represents 09:00 on 2026-08-13 in the device local timezone

#### Scenario: Selected time has passed across a calendar boundary
- **WHEN** the device-local time is 10:00 on 2026-12-31 and the selected reminder time is 09:00
- **THEN** `startTime` represents 09:00 on 2027-01-01 in the device local timezone without using a past timestamp

### Requirement: Wellness values remain outside pet and calendar copy
The system MUST NOT place weight values, sleep duration, bedtime, wake time, or record notes in phone-calendar titles or descriptions, pet progress storage, companion controller inputs, companion reply context, or logs. Calendar and companion copy MAY state only that sleep or weight should be recorded or has been recorded, together with the applicable date-level completion identity where needed internally.

#### Scenario: Weight reminder payload is privacy-safe
- **WHEN** a phone reminder is built for weight at 09:00
- **THEN** its title and description use neutral record guidance and contain no measured value, target, trend, BMI, or record note

#### Scenario: Sleep reminder payload is privacy-safe
- **WHEN** a phone reminder is built for sleep
- **THEN** its title and description contain no bedtime, wake time, duration, score, or sleep segment detail

#### Scenario: Companion acknowledges a wellness save
- **WHEN** pet growth synchronizes after a sleep or weight record is saved
- **THEN** the companion context receives only the category/date completion event and cannot read the record value or time fields

### Requirement: Phone-calendar changes acknowledge the update limitation
The system SHALL persist a privacy-safe fingerprint and one of `not-added`, `added`, or `unknown` for each reminder. Newly generated fingerprints MUST be `fp_` followed by exactly eight lowercase hexadecimal characters, MUST be stable for the same kind and `HH:mm`, and MUST distinguish every sleep and weight minute-of-day identity. Valid legacy version-1 base-36 fingerprints for the same identity SHALL continue to match during migration. Because the device API cannot reliably update or delete an existing repeated event, a time change after an `added` fingerprint MUST enter `unknown`, MUST NOT silently add another event, and MUST instruct the user to remove the old system-calendar event before explicitly confirming a new sync. Disabling a local reminder MUST NOT claim that the system event was deleted.

#### Scenario: Fingerprint contract covers all reminder identities
- **WHEN** fingerprints are generated for both reminder kinds at every valid `HH:mm`
- **THEN** all 2880 results match `fp_[0-9a-f]{8}`, are stable, and do not collide across kind and time

#### Scenario: Legacy added fingerprint still matches
- **WHEN** an existing valid version-1 base-36 fingerprint represents the same reminder kind and time
- **THEN** the system recognizes the existing added item and does not create a duplicate

#### Scenario: Added reminder time changes
- **WHEN** a reminder marked `added` is changed to a time with a different fingerprint
- **THEN** the system marks it `unknown`, displays “请先在手机系统日历删除旧提醒，再重新添加新的时间。”, and does not call the native API until the user confirms the old entry was handled

#### Scenario: Fingerprint is unchanged
- **WHEN** the user requests synchronization for a reminder whose added fingerprint still matches its kind and time
- **THEN** the system explains that the item is already marked as added and does not silently create a duplicate

#### Scenario: Local reminder is disabled
- **WHEN** the user disables a reminder that may exist in the phone calendar
- **THEN** the system saves the local disabled state and tells the user to check the phone calendar without claiming the system item was removed
