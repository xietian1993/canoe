## 1. Visual regression coverage

- [x] 1.1 Add a focused static test for the 42rpx rounded surface and 14rpx × 36rpx left-edge tail.
- [x] 1.2 Run the focused companion-page test and confirm the new assertion fails before the WXSS change.

## 2. Shared bubble shape refinement

- [x] 2.1 Increase the shared speech bubble corner radius without changing its padding, scroll region, dismissal control or animation.
- [x] 2.2 Replace the short square tail with the specified slender left-edge ear/cheek tail while retaining narrow-screen orientation.
- [x] 2.3 Re-run the focused companion-page test and confirm the new assertion passes.

## 3. Release verification

- [x] 3.1 Run `npm test`, `npm run verify`, `openspec validate refine-pet-bubble-tail-and-rounding --strict`, and `git diff --check`.
- [x] 3.2 Compile the worktree in WeChat Developer Tools and inspect compiler errors.
- [x] 3.3 Mark the task list complete and commit the focused visual refinement with its OpenSpec artifacts.
