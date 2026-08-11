# Universal WeChat Timeline Sharing Design

## Outcome

Every page registered by the Mini Program exposes both friend forwarding and WeChat timeline sharing. Public science article pages keep their article-aware share cards. Every other page uses a fixed generic timeline card that never reads page data or local storage.

## Platform Constraint

WeChat timeline sharing always opens the current page; `onShareTimeline` cannot replace that route with the onboarding route. Generic timeline payloads therefore use an empty query and rely on each page's existing route guard or safe empty state when a recipient lacks local consent, profile, records, or other context.

## Payloads

- Friend share on a generic page: fixed public title, onboarding path, Xiaozhou image.
- Timeline share on a generic page: fixed public title, empty query, Xiaozhou image.
- Friend or timeline share on a valid public article: validated packaged article title and canonical article identifier.
- Invalid article metadata: fall back to the corresponding generic payload without echoing the invalid value.

No payload may contain observations, family history, notes, event or plan identifiers, nickname, treatment details, form values, or arbitrary current-route query data.

## Implementation Boundary

The existing universal page wrapper remains the single composition point. It requests both supported share menu entries and adds both lifecycle handlers to every page. The `sharePublicScience` marker remains only an article-aware payload override; it no longer controls whether the timeline handler exists.

## Testing

Regression tests first prove that a generic page currently lacks timeline sharing. The implementation then must make the generic handler and two menu entries available, retain the article override, preserve `onShow` behavior, keep deterministic generated output, cover all 27 registered pages, pass the main-package budget, and compile in WeChat Developer Tools.
