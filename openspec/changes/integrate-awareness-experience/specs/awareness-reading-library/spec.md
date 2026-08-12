## ADDED Requirements

### Requirement: Awareness reading surfaces expose the global font control
The awareness home, every awareness article, and the awareness record center SHALL render the existing standard, large, and extra-large global font control, SHALL initialize from the shared font preference, and SHALL synchronize a successful change across the page stack. A failed preference write MUST preserve the previously confirmed level and display a recoverable error.

#### Scenario: User changes text size from the awareness home
- **WHEN** an awareness user selects extra-large text on the awareness home
- **THEN** the home, article, record, pet, and profile surfaces subsequently render the shared extra-large preference without creating an awareness-only setting

#### Scenario: Font preference write fails
- **WHEN** persistence fails after the user selects a different font level
- **THEN** the page keeps the last confirmed level, reports the failure, and does not claim that the new level was saved

### Requirement: Awareness content uses independent complete article pages
The system SHALL publish approximately sixteen approved awareness topics. The home SHALL show topic discovery, category, summary, estimated reading time, and a visible complete-reading action, while each article page SHALL include a one-minute summary, detailed sections, observation guidance, appointment or urgent-care guidance, doctor discussion questions, a local professional illustration, registered public sources, and a non-diagnostic disclaimer.

#### Scenario: User opens a topic from the awareness home
- **WHEN** the user selects an awareness article card or a discovery keyword
- **THEN** the system opens the matching independent article or matching article section and leaves the home free of embedded long-form article bodies

#### Scenario: Article identity is invalid
- **WHEN** an article route receives an unknown or malformed article ID
- **THEN** the system shows a safe recoverable state or returns to the awareness home without substituting unrelated medical content

### Requirement: Awareness topics cover common daily questions
The library MUST retain the existing nine approved topics and MUST add coverage for breast pain and cyclical change; nipple discharge, inversion, and other nipple change; skin redness, dimpling, and appearance change; cysts and common “breast hyperplasia” report wording; BI-RADS meaning and limits; menstrual, pregnancy, lactation, and menopausal change; and follow-up wording after imaging.

#### Scenario: Published library is structurally validated
- **WHEN** the awareness content catalog is validated for release
- **THEN** every required topic has a unique stable ID and all required reading layers, source identities, disclaimer, and local illustration

### Requirement: Awareness medical content remains sourced and non-diagnostic
Every awareness article SHALL identify traceable public authoritative sources with institution, title, year, and link. Content MUST NOT assign an individual diagnosis or risk level, prescribe a fixed personal screening frequency, automatically interpret an individual imaging result, or promise that a food suppresses estrogen, prevents cancer, or treats disease.

#### Scenario: Content safety scan runs
- **WHEN** the release content is scanned and reviewed
- **THEN** all source records are complete and no article contains an individual diagnosis, risk classification, fixed personal screening schedule, or food-based treatment promise

### Requirement: Awareness reading remains usable offline and at supported layouts
All awareness prose and illustrations SHALL ship inside the awareness subpackage and MUST remain readable without a network request. The home and article pages MUST preserve important text, images, sources, controls, and actions without clipping, overlap, or horizontal page overflow in every combination of standard, large, and extra-large text with regular and narrow viewports.

#### Scenario: Network is unavailable
- **WHEN** the user opens a packaged awareness article without network access
- **THEN** its complete prose, local illustration, sources, and disclaimer remain available

#### Scenario: Extra-large text on a narrow screen
- **WHEN** an awareness article is rendered with extra-large text on a narrow supported viewport
- **THEN** text wraps vertically, all controls remain reachable, and the page has no horizontal overflow or clipped essential content
