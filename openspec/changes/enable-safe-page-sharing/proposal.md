## Why

The certified Mini Program currently registers no page share lifecycle handlers, so WeChat marks friend forwarding, timeline sharing, and the client-provided copy-link entry unavailable. Sharing must be enabled without exposing locally stored health, treatment, observation, or pet data.

## What Changes

- Add a centralized page-sharing policy that provides a privacy-safe friend-share payload on every registered page.
- Route generic page shares to the public onboarding entry with a fixed title and existing Xiaozhou artwork, without local state in the path or query.
- Let public science article pages share the current validated article to friends and the WeChat timeline.
- Keep timeline sharing unavailable on private, form, calendar, profile, companion, and other non-public pages.
- Explicitly request the supported WeChat share menu entries while preserving existing page lifecycle behavior.
- Add static and unit checks that classify every registered page, constrain timeline sharing to public articles, and prevent private data from entering share payloads.

## Capabilities

### New Capabilities
- `safe-page-sharing`: Privacy-safe friend sharing for all pages and current-article timeline sharing for public science content.

### Modified Capabilities

None.

## Impact

- Affects Mini Program page-definition composition, public science article page factories, page registrations, and release verification tests.
- Reuses an existing local companion image; adds no network API, account, cloud database, server URL Link, or external dependency.
- Does not modify local health records, awareness observations, treatment plans, pet progress, or route guards.
