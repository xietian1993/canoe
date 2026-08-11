## Context

The Mini Program has 27 registered pages. Every page definition is already composed through `withFontSizePreference`, but none defines `onShareAppMessage` or `onShareTimeline`; WeChat therefore reports the current page as unavailable for forwarding and timeline sharing. Most pages contain locally stored health or treatment state, while the science article pages are public content suitable for direct sharing.

WeChat friend sharing is page-lifecycle based. Timeline sharing is additionally constrained to content pages and opens in a restricted single-page environment. The menu's client-provided copy-link entry is distinct from server-generated URL Link and does not require a new backend.

## Goals / Non-Goals

**Goals:**

- Enable a safe friend-share payload on every registered page.
- Preserve the current public science article when sharing an article page.
- Enable privacy-safe timeline sharing on every registered page.
- Never place local health, awareness, treatment, profile, pet, free-text, or route-state data in a share payload.
- Preserve all existing page lifecycle callbacks and generated-page determinism.
- Make missing page classification and unsafe share configuration fail automated verification.

**Non-Goals:**

- No server-generated URL Link, URL Scheme, cloud function, account, analytics, or subscription message.
- No sharing of records, calendars, treatment plans, observations, profile settings, or pet progress.
- No custom share-image generation; reuse the existing neutral Xiaozhou asset.
- No sharing of local page state, form values, records, observations, profile settings, treatment details, or pet progress.

## Decisions

### Central policy module with the existing page shell as the composition point

Add `services/page-sharing.js` to own payload construction, lifecycle composition, and WeChat menu calls. `withFontSizePreference` composes the page definition through this module, which ensures every currently registered page receives the generic friend-share policy without editing 27 registrations. The readable authority lives under `sources/miniprogram/services` and produces a deterministic minified runtime so the feature remains inside the existing main-package budget.

Alternative considered: add duplicate handlers to every page. Rejected because it creates drift across 27 pages and makes future page registration easy to miss. Alternative considered: monkey-patch the global `Page` constructor in `app.js`. Rejected because the behavior would be implicit, fragile under initialization order, and difficult to test.

### Generic safe policy by default

The default `onShareAppMessage` returns a fixed public title, `/pages/onboarding/onboarding`, and `/assets/companion/companion-neutral.png`. It ignores the page data and incoming share event. This lets a recipient enter through a safe public route while their own local route guards decide what to show.

The wrapper calls `wx.showShareMenu` on page show with both `shareAppMessage` and `shareTimeline`. It preserves and delegates to existing `onShow` behavior. API absence or failure is non-blocking because lifecycle handlers remain the source of share capability.

Every page receives a generic `onShareTimeline` handler. Its payload contains only a fixed public title, an empty query, and the approved Xiaozhou image. WeChat fixes a timeline share to the current page, so the implementation cannot redirect a generic timeline share to onboarding. Existing page guards remain responsible for sending recipients without the required local profile or consent to the public onboarding flow.

### Explicit public-article classification

The main science article definition and shared subpackage article factory declare `sharePublicScience: true`. The centralized wrapper then reads only their packaged `data.article` value and supplies article-aware handlers. A valid loaded article returns its title, canonical packaged route, validated `articleId`, and the fixed safe image. `onShareTimeline` returns the title, article query, and safe image; it does not attempt to customize a path because WeChat does not support that field for timeline sharing.

If an article is absent, invalid, or not in `ready` state, both builders fall back safely: friend sharing uses the generic public entry, and timeline sharing returns a generic public-science title with no article query. No raw route/query value is accepted without article lookup and the existing article-ID validation.

All pages request both `shareAppMessage` and `shareTimeline`. Public article pages replace the generic timeline payload with the validated current-article title and identifier; every other page keeps the fixed generic payload.

### Static route coverage and privacy boundary

Tests parse `app.json`, resolve every registered page JavaScript entry, and require it to use the universal page shell. Tests require the universal wrapper to expose both share handlers to all 27 pages and separately enumerate the nine public science article registrations that may derive article-aware payloads. Unit tests exercise generic and article payload builders with hostile identifiers and page data containing sensitive-looking fields, proving those fields cannot enter the result.

The share payload contract allows only `title`, `path` or `query`, and `imageUrl` as appropriate. It never accepts repositories or arbitrary page data.

## Risks / Trade-offs

- **[Risk] Existing square artwork may be cropped in WeChat's 5:4 share-card presentation.** → Use the centrally composed neutral Xiaozhou image and verify the resulting card in Developer Tools and a real-device preview; no sensitive UI screenshot is used as fallback.
- **[Risk] WeChat client versions vary in menu presentation and copy-link availability.** → Implement documented lifecycle handlers as the core behavior, treat `showShareMenu` as a progressive enhancement, and verify on the supported current iOS client.
- **[Risk] Timeline single-page mode disables some APIs and generic shares must open the current route.** → Keep the generic payload free of local state, preserve route guards, and accept that recipients without the required local context may be redirected to onboarding or see the page's existing safe empty state.
- **[Risk] A future page bypasses the universal wrapper.** → Fail static verification whenever an `app.json` page is not covered.
- **[Risk] A future public article route changes.** → Reuse the canonical science article route builder rather than duplicate package paths.

## Migration Plan

1. Add failing unit/static tests for payload safety, lifecycle preservation, universal route coverage, and article-aware override allowlisting.
2. Add the centralized sharing service, its deterministic package-budget build, and compose it through the universal page wrapper.
3. Register the generic timeline handler universally and classify the main and subpackage science article factories as packaged public content overrides.
4. Regenerate the journey and companion runtimes only if their readable authorities change; this design should avoid changing them.
5. Run all Node tests, strict OpenSpec validation, release verification, package budget checks, and WeChat Developer Tools compilation.
6. Roll back by reverting the sharing service, wrapper composition, and article overrides; no stored data or schema migration is involved.

## Open Questions

None. The user selected fixed existing artwork, generic safe routing for non-public pages, friend and privacy-safe generic timeline sharing on all pages, with article-aware timeline payloads limited to public science articles.
