## Context

Published stage-science and breast-awareness articles currently live in separate article families, and neither outer home page provides a unified way to find a relevant public section. This change adds a `subpackages/science-library` reader and search experience, projects all published articles into a deterministic local index, and gives the two outer pages an intentionally short-lived query hand-off.

The feature handles medical education only. It must not read or combine user pathology, treatment records, notes, observations, family history, pet context, device state, or other private app data. The app has an existing main-package/subpackage topology that forbids a main-package dependency on any subpackage and forbids code-level dependencies between subpackages.

## Goals / Non-Goals

**Goals:**

- Publish exactly 13 new, source-attributed science-library articles and seven reviewed expansions of existing articles.
- Make every published stage-science, breast-awareness, and library article discoverable exactly once through a deterministic public index.
- Resolve reviewed patient expressions to reviewed article sections locally, with stable ranking and safe section-anchor fallback.
- Offer equivalent lightweight entry controls on the treatment journey and breast-awareness home pages without loading the index there.
- Preserve package budgets and compile the registered package in WeChat DevTools.

**Non-Goals:**

- Cloud, AI, vector, analytics, account, network-search, or personalized-recommendation services.
- Search history, query persistence, query sharing, or any query-derived user profile.
- Diagnosis, risk grading, device selection, treatment eligibility, medication advice, urgent threshold, prognosis, or other generated medical conclusion.
- Changes to stages 1–8, existing public article identities, user records, treatment plans, pet growth, wellness data, or awareness observations.

## Decisions

### Public content projection is the search authority

The Node build projects only published article metadata into `ScienceSearchDocumentV1`: schema version, public document/article identity, source family, title, topic/stage/category, reviewed aliases and common questions, public sections, and an allowlisted route. It rejects missing, duplicate, unsafe, or unresolved article and section identities before writing a stable generated module.

This is preferred to indexing runtime page state or free-form content because the build has one auditable authority and cannot accidentally include private data. It is also preferred to a remote search API because the product must work locally and must not transmit queries.

### EventChannel is the sole query hand-off

Journey and awareness home pages retain only the currently typed value in volatile page state. They call `wx.navigateTo` with the route `/subpackages/science-library/pages/search/search` and, on successful navigation, emit `{ query }` once as `scienceQuery` through the returned `EventChannel`. The search page installs a single `once('scienceQuery', ...)` listener before it renders defaults. If an opener channel is unavailable, it opens in blank browse state for re-entry.

The route MUST have no query string. The query MUST NOT enter storage, share payloads, cloud calls, logs, analytics, global state, pet context, user records, or medical conclusions. EventChannel is selected over URL parameters, storage, `getApp()` state, and global variables because it is scoped to the opening navigation and has no durable or cross-feature lifetime.

### Stable semantic anchors replace positional identity

Every searchable section owns an explicit ID matching `/^[a-z][a-z0-9-]{2,63}$/`; existing stage articles use semantic roles such as `overview`, `one-minute`, `key-points`, `limits`, and `next-step`. Awareness and library articles declare IDs from the section's meaning rather than an array index. Legacy numeric awareness targets can be read only as a compatibility fallback.

Readers validate the article and section independently. A valid article with a missing, unsafe, or invalid section opens at its top; it does not guess another article or render an empty/error article. The article view scrolls and briefly highlights a valid target once, with reduced-motion behavior suppressing motion emphasis.

### Matching is deterministic and controlled

`normalizeScienceQuery`, `buildScienceSearchIndex`, `searchScienceIndex`, `groupScienceDocuments`, and `resolveScienceSearchTarget` are pure interfaces. Normalization trims, collapses whitespace, normalizes case/full-width punctuation/common connectors, retains Chinese/letters/necessary numbers, and rejects blank or over-limit values. Matching uses only immutable, reviewed concepts and explicit targets; no open-ended inference or user-data aliases are allowed.

Fixed integer weights order title/core topic, common question, alias/controlled concept, section title/term, then summary. Ties resolve using fixed topic order, article declaration order, section declaration order, and document ID, never object enumeration, time, or randomness. Summary-only coincidences do not become results, and no reliable match produces a no-result state with categories and rewrite examples.

### The library is an isolated, budgeted subpackage

`subpackages/science-library` contains the new articles, original illustrations, local search domain, generated index, and its search/article pages. The generated runtime library package can depend on main-package pure functions, but the main package MUST NOT import the library or any subpackage, and no subpackage may import another subpackage. Outer pages navigate by registered route only and do not import index data.

The generator runs twice with byte-identical output. Release verification checks article/source/index inventory, valid routes and anchors, absence of private index fields, dependency direction, that the main package remains at least 8 KiB below the 1.8 MiB ceiling, that every subpackage remains below 1.8 MiB, that total upload remains below 20 MiB, and DevTools compilation.

### Content and presentation keep explicit safety boundaries

Each new/expanded article has complete HTTPS public sources, a short source label, and a general-medical-education disclaimer. Vascular-access content describes observable signals and care-team questions, never universal flush/maintenance values, dressing steps, or self-treatment steps; medical-safety validation scans for each prohibited instruction class. Search result cards show public metadata, matched section, summary, and a safe target; target highlighters use both text weight and a non-color cue. Standard, large, extra-large, and narrow layouts must wrap without horizontal overflow, fixed result-card heights, obscured tags, inaccessible controls, or overlap with bottom navigation.

## Risks / Trade-offs

- [Content changes leave a stale index target] → the generator and tests reject missing, duplicate, unsafe, and unresolvable article/section identities, then regenerate the checked-in index.
- [Patient wording is not covered by a reviewed concept] → show no-result recovery and categories rather than inventing a medical match; editorial review adds future concepts explicitly.
- [EventChannel is unavailable after navigation] → open the library in blank browse state without a fallback persistence mechanism.
- [Anchor geometry or scrolling APIs fail] → leave the valid article open at its top and retain readable content; do not show an empty page.
- [New images or index growth exceed package budgets] → validate JPEG size/dimensions, package inventories, and size budgets before release.
- [A dependency shortcut crosses package boundaries] → static boundary tests reject main-to-subpackage and cross-subpackage imports.

## Migration Plan

1. Add stable section identities before adding index consumers so existing articles remain safely addressable.
2. Add reviewed public content and illustrations, then generate and verify the public index twice for byte identity.
3. Add library pages, then connect the two lightweight outer entry points using one-use EventChannel transfer.
4. Register the subpackage and release metadata only after focused tests prove routing, privacy, package direction, and budgets.
5. Run full automated verification and DevTools acceptance before a later user-directed release decision.

Rollback removes the new subpackage registration and outer navigation entries. It does not require storage migration because no query or user data is persisted, and existing stage/article identities remain unchanged.

## Open Questions

None. Content scope, controlled matching, privacy boundary, routing contract, package strategy, layout matrix, and delivery gates are confirmed by the approved design.
