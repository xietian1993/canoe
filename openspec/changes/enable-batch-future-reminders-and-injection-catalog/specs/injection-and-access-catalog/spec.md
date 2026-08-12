## ADDED Requirements

### Requirement: Catalog includes common injection and access-maintenance records
The system SHALL provide versioned, searchable, source-traceable entries for common breast-cancer-related endocrine injections, HER2-targeted injection or infusion records, long-acting and short-acting white-cell growth support, and implanted or central venous access maintenance. It MUST provide both neutral category shortcuts and common specific names where available.

#### Scenario: User searches for an injection using a common expression
- **WHEN** the user searches using a registered generic term, specific name, or common alias such as 升白针、肚皮针、输液港 or PORT
- **THEN** the catalog returns the matching record choices and retains a manual-entry fallback

#### Scenario: Existing catalog identifiers are read after the upgrade
- **WHEN** an existing reminder or health event references a prior catalog item ID
- **THEN** the catalog continues to resolve that stable item and historical records continue to display their stored label snapshots

### Requirement: Expanded catalog remains non-prescriptive
Every added item MUST identify only a recordable medicine class, medicine name, injection or infusion category, or access-maintenance action. The catalog MUST NOT contain dose, frequency, regimen, suitability, ranking, recommendation, or treatment-effect fields, and every source identifier MUST resolve to a registered public authoritative source.

#### Scenario: Catalog safety validation runs
- **WHEN** the release verifier examines all expanded entries
- **THEN** every entry has an allowed type, group, aliases, stage affinity and valid source while no prohibited medical recommendation field is present
