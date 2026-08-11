## ADDED Requirements

### Requirement: Every registered page supports privacy-safe friend sharing
The Mini Program SHALL expose `onShareAppMessage` on every page registered in `app.json`, and the default payload MUST contain only a fixed public title, the safe onboarding path, and the approved packaged Xiaozhou image.

#### Scenario: User forwards a private or stateful page
- **WHEN** the user chooses “发送给朋友” from any non-public-content page
- **THEN** the shared card opens `/pages/onboarding/onboarding` and contains no local health, treatment, awareness, profile, pet, note, identifier, or form data

#### Scenario: Share menu API is unavailable
- **WHEN** the runtime does not provide `wx.showShareMenu` or the call fails
- **THEN** the page continues operating and its documented share lifecycle handler remains available

### Requirement: Public science articles preserve the current article for friend sharing
The Mini Program SHALL share a validated, successfully loaded science article using its public title and canonical packaged route, and MUST reject raw or unknown article identifiers.

#### Scenario: Valid article is shared to a friend
- **WHEN** a public science article page is ready with a published article
- **THEN** the share payload contains that article title, the canonical article page path with its encoded `articleId`, and the approved packaged Xiaozhou image

#### Scenario: Invalid article state is shared to a friend
- **WHEN** the article identifier is malformed, unknown, stage-mismatched, or the article page is not ready
- **THEN** the share payload falls back to the generic public onboarding entry without the untrusted identifier

### Requirement: Every registered page supports privacy-safe timeline sharing
The Mini Program SHALL expose `onShareTimeline` on every page registered in `app.json`. A non-article page MUST return only a fixed public title, an empty query, and the approved packaged Xiaozhou image, and MUST NOT derive its payload from page data or local storage.

#### Scenario: Valid science article is shared to timeline
- **WHEN** a ready public science article is shared to the WeChat timeline
- **THEN** the payload contains the article title, an encoded `articleId` query, and the approved packaged Xiaozhou image

#### Scenario: User shares a non-public page to timeline
- **WHEN** the current page is not a public science article page
- **THEN** the page requests timeline sharing and returns the fixed generic payload without local health, treatment, awareness, profile, pet, note, identifier, form, or route-state data

#### Scenario: Recipient opens a generic timeline share
- **WHEN** WeChat opens the shared current route without the recipient having its required local context
- **THEN** the page's existing route guard or safe empty state handles the visit without receiving any sharer-specific data

### Requirement: Sharing preserves page lifecycle behavior
The sharing composition SHALL delegate existing `onLoad`, `onShow`, and other page callbacks without changing their arguments, return values, or `this` binding. Menu API failures MUST be non-blocking.

#### Scenario: Existing page becomes visible
- **WHEN** a page with an existing `onShow` callback is shown
- **THEN** the share menu is requested and the original callback runs exactly once with its original context and arguments

### Requirement: Built-in copy-link support uses no server URL Link service
The Mini Program SHALL rely on WeChat's client-provided page link entry after friend sharing is enabled and MUST NOT add server URL Link generation, cloud functions, or external network dependencies.

#### Scenario: Sharing capability is configured
- **WHEN** the release is built with the safe page-sharing policy
- **THEN** no URL Link secret, backend endpoint, cloud environment, or network request is introduced

### Requirement: Registered page coverage is enforced
Automated verification SHALL classify every page and subpackage page registered in `app.json`, and SHALL fail when a registered page bypasses the universal sharing composition or when a non-article page derives a timeline payload from page data.

#### Scenario: A new page is registered without sharing classification
- **WHEN** `app.json` contains a new page whose JavaScript entry does not use the universal page shell
- **THEN** the static share coverage test fails before release
