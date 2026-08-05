## 1. Regression coverage

- [x] 1.1 Add a focused companion-page static test that requires a 250rpx right-anchored reply bubble, a left-positioned narrow-screen pet, and a compact left-edge tail.
- [x] 1.2 Run `node --test tests/pages/companion-page.test.js` and confirm the new assertion fails before any production style change.

## 2. Bubble avoidance layout

- [x] 2.1 Change the companion reply anchor to a 250rpx right-side bubble and retain the pet’s left-side placement on narrow screens.
- [x] 2.2 Reduce the shared right-side tail and keep its left-edge attachment on narrow screens so it points only at the pet edge.
- [x] 2.3 Re-run `node --test tests/pages/companion-page.test.js` and confirm the new assertion passes.

## 3. Release verification

- [x] 3.1 Run `npm test`, `npm run verify`, `openspec validate reposition-pet-speech-bubble --strict`, and `git diff --check`.
- [x] 3.2 Compile the recovered feature worktree in WeChat Developer Tools and inspect compiler errors.
- [x] 3.3 Mark this task list complete and commit the focused layout fix with its OpenSpec artifacts.
