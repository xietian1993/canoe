## Why

The app's 77 published science articles are distributed between treatment stages and breast-awareness content, making high-frequency questions about subtype results, vascular access, and treatment-life concerns difficult to find. A single, locally searchable library can improve discovery while preserving the app's privacy and non-diagnostic medical-education boundaries.

## What Changes

- Add 13 reviewed public science articles and expand four subtype articles plus three existing treatment-life articles, with complete sources, source labels, and general-medical-education disclaimers.
- Add a global science-library subpackage that indexes all published science content and opens safe article sections from a unified browse and search experience.
- Add deterministic, fully local semantic ranking that uses only reviewed terminology, aliases, common questions, and public article summaries.
- Add lightweight search entry points on the treatment journey and breast-awareness home pages; the current query is transported once with `EventChannel` and is never persisted.
- Add stable, allowlisted semantic section identities and top-of-article fallback for invalid section targets across stage science, breast-awareness, and library articles.
- Add deterministic index generation, package-direction and budget checks, and WeChat DevTools compilation as release gates.

## Capabilities

### New Capabilities

- global-science-library: 13 new articles, seven reviewed expansions, and public-source boundaries.
- local-semantic-search: deterministic local ranking, controlled synonyms, and no query persistence.
- science-section-navigation: two outer entries and safe section anchors across three article families.
- science-library-delivery: isolated subpackage, deterministic index, package budgets, and DevTools compile.

### Modified Capabilities

无。

## Impact

- Affects public science content, stable article-section contracts, the treatment-journey and breast-awareness entry pages, a new isolated `science-library` subpackage, deterministic build tooling, and focused Node/DevTools verification.
- Adds no cloud service, analytics, account, vector database, search-history storage, user-data lookup, or medical conclusion generator.
- The main package continues to avoid subpackage dependencies, and no subpackage may depend on another subpackage.
