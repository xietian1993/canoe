# Pet Speech Bubble Tail and Rounding Design

## Goal

Refine the pet-home reply bubble so its tail is visibly slender and points from 小舟's ear/cheek side, while the message surface becomes more rounded without changing its placement or behavior.

## Layout

- Keep the existing `250rpx` right-anchored bubble body and left-positioned 小舟.
- Change the shared tail to `14rpx × 36rpx`, with a `-4rpx` left offset and `30rpx` bottom offset; it remains the only element allowed to cross toward the pet outline.
- Increase the shared bubble corner radius from `30rpx` to `42rpx`.

## Boundaries

- No WXML, JavaScript, data, assets or package-size changes.
- Keep the existing scroll-view, dismissal control, reduced-motion class, border and shadow.
- Add a regression assertion that would fail if the tail becomes square, moves to the right edge, or the outer radius is reduced.

## Verification

1. Add and run a focused failing companion-page visual-style test.
2. Apply only the shared WXSS geometry change, then re-run the focused test.
3. Run the full Node test suite, package verifier, strict OpenSpec validation, diff check and WeChat Developer Tools compilation.
