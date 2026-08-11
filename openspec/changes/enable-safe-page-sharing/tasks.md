## 1. Safe share policy

- [x] 1.1 Add failing unit tests for generic payload safety, article payload validation, menu selection, and lifecycle preservation.
- [x] 1.2 Implement the pure share payload builders and page-definition wrapper using the fixed Xiaozhou artwork and safe onboarding route.
- [x] 1.3 Compose the share wrapper through the existing universal page shell without changing font-size behavior.

## 2. Public article sharing

- [x] 2.1 Add failing page tests for current-article friend and timeline payloads, including invalid and stage-mismatched fallbacks.
- [x] 2.2 Add article-aware share handlers to the main science article page and shared stage subpackage page factory.

## 3. Coverage and release verification

- [x] 3.1 Add a static test that covers every `app.json` page and identifies the nine public science article registrations.
- [x] 3.2 Run focused tests, full Node tests, `npm run verify`, strict OpenSpec validation, generated-runtime checks, package budget verification, and `git diff --check`.
- [ ] 3.3 Compile the Mini Program in WeChat Developer Tools and verify friend sharing, built-in copy link, article timeline sharing, and generic timeline sharing.

## 4. Universal timeline follow-up

- [x] 4.1 Add failing unit and static tests proving generic pages request and expose privacy-safe timeline sharing.
- [x] 4.2 Implement the universal generic timeline payload while preserving article-aware timeline payloads.
- [x] 4.3 Regenerate the packaged sharing runtime and run focused, full, package-budget, deterministic-build, and strict OpenSpec verification.
- [ ] 4.4 Upload a new development version and verify the current iOS WeChat menu on a generic page.
