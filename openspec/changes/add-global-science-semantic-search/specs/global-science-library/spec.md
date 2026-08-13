## ADDED Requirements

### Requirement: Reviewed public science-library content

The system SHALL publish exactly 13 new science-library articles: four subtype/pathology, three vascular-access, three reaction-management, and three treatment-life articles. It SHALL expand exactly four existing subtype articles and three existing treatment-life articles. Each published article SHALL have stable public identity, public topic/category metadata, complete HTTPS source references with institution and title, a short source label, and a general-medical-education disclaimer. Content SHALL remain educational and SHALL NOT diagnose, grade risk, predict outcomes, choose a device, select treatment, state a universal line-maintenance frequency/dose/concentration, publish dressing steps, or provide self-treatment instructions.

#### Scenario: Reviewed article inventory and public-source boundary
- **WHEN** the published science content is validated
- **THEN** it contains 13 new articles, seven reviewed existing-article expansions, complete public sources, and no prohibited medical conclusion or vascular-access self-care instruction.

#### Scenario: Vascular-access safety validation rejects dressing steps
- **WHEN** published vascular-access text is scanned for medical-safety boundaries
- **THEN** validation rejects universal maintenance frequency, flush dose/concentration, dressing steps, and self-treatment instructions while permitting only observable signals and care-team communication context.

### Requirement: Deterministic local semantic search

The system SHALL build and search a local `ScienceSearchDocumentV1` index using only published science content and reviewed fixed metadata. It SHALL expose `normalizeScienceQuery`, `buildScienceSearchIndex`, `searchScienceIndex`, `groupScienceDocuments`, and `resolveScienceSearchTarget` as pure functions. Normalization SHALL reject blank or over-limit queries; matching SHALL use only reviewed aliases, common questions, concepts, titles, topics, section titles, terms, and summaries. Ranking SHALL use fixed weights and stable secondary ordering; it SHALL NOT use time, randomness, object traversal order, private data, or open-ended medical inference.

#### Scenario: “胸口的港” resolves the port/PICC comparison section without inferring a device choice.
- **WHEN** a user searches “胸口的港”
- **THEN** the first reviewed target is the port/PICC/CVC comparison section and the result provides reading context without recommending or selecting a device.

#### Scenario: “HER-2 2+” resolves the IHC/ISH explanation and does not choose treatment.
- **WHEN** a user searches “HER-2 2+”
- **THEN** the first reviewed target is the HER2 IHC/ISH explanation and the result does not choose a treatment or treatment eligibility.

#### Scenario: Deterministic low-confidence recovery
- **WHEN** a normalized query has no reviewed title, topic, question, alias, concept, section-title, or term match
- **THEN** the system shows no-result recovery with categories and rewrite examples instead of a low-related answer.

### Requirement: Query privacy and medical-safety boundary

Search SHALL run entirely on-device and SHALL NOT make cloud, network, AI, vector, analytics, or account calls. Query text SHALL be used only to find a public article during the current interaction and SHALL NOT be persisted, shared, logged, analyzed, placed in a medical conclusion, or combined with user records, pathology, treatment data, notes, observations, family history, device state, or pet context.

#### Scenario: Search query is absent from route, share payload, storage, pet context, and logs.
- **WHEN** a query is entered, transferred, searched, a result is opened, or a page is shared
- **THEN** the query is absent from the route, share payload, storage, pet context, logs, analytics, and every user/private record.

### Requirement: One-use outer entry and safe section navigation

The treatment-journey home and breast-awareness home SHALL expose equivalent lightweight search entries. They SHALL open only `/subpackages/science-library/pages/search/search` without URL query parameters and SHALL transfer a nonblank current query only once through `EventChannel` event `scienceQuery`. The library SHALL open in blank browse state if an opener event channel is unavailable. All three article families SHALL use explicit safe section IDs matching `/^[a-z][a-z0-9-]{2,63}$/`; section targeting SHALL validate article and section identities independently and SHALL not trust dataset routes.

#### Scenario: An invalid section ID opens the valid article at its top.
- **WHEN** an allowlisted article ID is paired with a missing, unsafe, or invalid section ID
- **THEN** the system opens that valid article at its top without scrolling to another target, guessing a section, or rendering an error/empty article.

#### Scenario: Valid section navigation is accessible
- **WHEN** a valid public section target is opened
- **THEN** the reader scrolls to and briefly highlights that section once, uses non-color emphasis, and suppresses motion emphasis in reduced-motion mode.

### Requirement: Deterministic public index and dependency direction

The build SHALL project every published stage-science, breast-awareness, and science-library article into exactly one generated public document. Generated documents SHALL include only the public `ScienceSearchDocumentV1` fields and valid public routes/section targets. Repeated builds with unchanged inputs SHALL be byte-identical. The main package SHALL NOT import the library or any subpackage, and no subpackage SHALL import another subpackage; the library may use only allowed main-package pure functions.

#### Scenario: Every published article appears exactly once in the generated index.
- **WHEN** the deterministic index build completes
- **THEN** every published public article appears in exactly one generated document and every indexed section resolves to its owning article family.

#### Scenario: Main and subpackage dependency direction remains valid.
- **WHEN** static package-boundary verification runs
- **THEN** it finds no main-to-subpackage import and no code-level import between subpackages.

### Requirement: Library delivery, layout, and release gates

The science-library SHALL be an isolated registered subpackage containing its local search and article pages, new content, original concept illustrations, and generated index. The search page SHALL provide a search control, examples, eight fixed topic categories, default recommendations or results, matched-section/source labels, no-result/retry states, medical boundary, safe sharing, and font-size support. Standard, large, extra-large, regular-width, and narrow-width layouts SHALL allow wrapping without horizontal overflow, fixed result-card heights, hidden controls, obscured topic tags, or bottom-navigation overlap. Delivery SHALL validate that the main package remains at least 8 KiB below the 1.8 MiB ceiling, every subpackage remains below 1.8 MiB, and total upload remains below 20 MiB, as well as full Node tests, static privacy/medical safety scans, strict OpenSpec validation, deterministic generation, whitespace checks, and WeChat DevTools compilation.

#### Scenario: Responsive local library remains usable
- **WHEN** the library is rendered at standard, large, or extra-large text on regular or narrow screens
- **THEN** controls remain reachable, content wraps without horizontal overflow, and result cards and topic tags remain visible and unobscured.

#### Scenario: Delivery gates protect package and compile boundaries
- **WHEN** release verification runs
- **THEN** the main package is at least 8 KiB below 1.8 MiB, every subpackage is below 1.8 MiB, total upload is below 20 MiB, deterministic/index/privacy checks pass, and WeChat DevTools compiles the registered project.
