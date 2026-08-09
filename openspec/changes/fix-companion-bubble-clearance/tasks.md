## 1. Regression coverage

- [x] 1.1 Add a companion layout test for 220rpx body width, the 20rpx right edge, the 424rpx adaptive width cap and the configurable ear-side tail that reaches the avatar edge.
- [x] 1.2 Run the focused test and confirm it fails before production WXSS changes.

## 2. Companion bubble geometry

- [x] 2.1 Apply the compact, right-anchored companion bubble with an avatar-safe max width in standard and narrow layouts.
- [x] 2.2 Make the shared pointer accept page-provided size, top position and offset while retaining fallback values for other pages.
- [x] 2.3 Round the compact bubble and rerun the focused bubble tests.

## 3. Verification and delivery

- [x] 3.1 Run the full test suite, project verifier, strict OpenSpec validation and whitespace check.
- [x] 3.2 Compile with WeChat Developer Tools and inspect the compile output for the changed stylesheets.
- [x] 3.3 Mark this task list complete and commit the focused fix.
