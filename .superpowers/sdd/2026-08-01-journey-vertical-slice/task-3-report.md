# Task 3 implementation report — Visual Assets and Shared Components

## Scope delivered

- Added the three shipped transparent PNG assets:
  - `miniprogram/assets/companion/companion-neutral.png`
  - `miniprogram/assets/companion/companion-breathe.png`
  - `miniprogram/assets/botanicals/corner-sage.png`
- Added reusable four-file native Mini Program components: `state-panel`, `privacy-card`, `bottom-nav`, `companion-card`, and `stage-path`.
- Added global warm-ivory/lavender/sage/peach/coral design tokens and touch-target defaults in `miniprogram/app.wxss`.
- Extended the deterministic verifier with component-inventory and PNG alpha/dimension/package-budget checks. Its CLI now lists every verified asset's byte count and dimensions.

## TDD evidence

### RED

1. After writing `tests/static/components.test.js`, `node --test tests/static/components.test.js` failed because `verifyComponents is not a function`.
2. After adding the minimal verifier entry point, the same test failed for the expected real missing component directories:

   ```text
   Missing component directory: .../miniprogram/components/state-panel
   Missing component directory: .../miniprogram/components/privacy-card
   Missing component directory: .../miniprogram/components/bottom-nav
   Missing component directory: .../miniprogram/components/companion-card
   Missing component directory: .../miniprogram/components/stage-path
   ```

3. The visual-asset test was added before its verifier and failed under `node --test --test-name-pattern='visual assets' tests/static/components.test.js` because `verifyVisualAssets is not a function`.

### GREEN

After adding the component bundles, production assets, and verifier implementation:

```text
node --test tests/static/components.test.js
pass 2, fail 0

npm test
pass 18, fail 0

npm run verify
pages=1
asset=miniprogram/assets/companion/companion-neutral.png bytes=151765 dimensions=512x512
asset=miniprogram/assets/companion/companion-breathe.png bytes=151061 dimensions=512x512
asset=miniprogram/assets/botanicals/corner-sage.png bytes=133029 dimensions=640x314
RESULT=PASS

git diff --check
(no output; pass)
```

The PNG verifier parses actual PNG chunk and scanline data without dependencies. It requires 8-bit non-interlaced RGBA, transparent corners, companion dimensions at most 512×512, botanical dimensions at most 640×360, each asset below 300 KiB, and the combined package below 900 KiB.

## Asset generation and inspection

Mode: built-in `image_gen` (three distinct generation calls; no CLI fallback). The approved journey visual reference was used only as a style/character reference, never as an edit target.

### `companion-neutral.png`

Prompt focus: warm-white, round watercolor companion with two sprout ears, dot face, muted lavender scarf, gentle neutral stance; flat `#00ff00` chroma-key background; prohibited text, watermark, pink ribbons, hospital imagery, medical tools, and extra characters.

### `companion-breathe.png`

Prompt focus: the same companion identity, calm breathing pose with relaxed/closed eyes and hands at the belly; flat `#00ff00` chroma-key background; same exclusions.

### `corner-sage.png`

Prompt focus: delicate lower-corner watercolor botanical flourish of sage leaves, dusty-lavender and pale-peach buds, no character; flat `#ff00ff` chroma-key background; same exclusions.

For each asset, the generated source was copied to `/private/tmp/canoe-imagegen-stage/` and processed with the required helper using `--auto-key border --soft-matte --transparent-threshold 12 --opaque-threshold 220 --despill`. Sources remain outside project assets and are not committed. Original-detail visual inspection confirmed transparent background, no text/watermarks/ribbons/hospital imagery, and a consistent warm-white sprout-eared purple-scarf companion identity. The deterministic verifier confirmed alpha and transparent corners.

Final asset facts:

| Asset | Dimensions | Bytes | Result |
| --- | ---: | ---: | --- |
| `companion-neutral.png` | 512×512 | 151,765 | RGBA, transparent corners |
| `companion-breathe.png` | 512×512 | 151,061 | RGBA, transparent corners |
| `corner-sage.png` | 640×314 | 133,029 | RGBA, transparent corners |

Combined: 435,855 bytes, within the 900 KiB budget.

## Component contract check

- `state-panel`: `mode`, `title`, `description`; emits `retry`; failure action is exactly `重新加载`.
- `privacy-card`: `checked`, `compact`; emits `change`; includes `健康信息属于敏感个人信息`.
- `bottom-nav`: fixed `旅程 / 广场 / 小组 / 我的`; non-journey taps emit `future`.
- `companion-card`: `pose`, `title`, `description`; uses canonical `/assets/companion/...` paths.
- `stage-path`: `stages`, `currentStageId`; visually offsets optional treatment into a labelled side branch and emits `select`.

## Concerns

No known blockers. Native Mini Program DevTools visual preview remains the next integration step, where consuming pages will exercise the components with real stage data.

## Fix round 1 — reviewer findings

### RED

Added three focused tests before the production fixes:

1. `stage topology preserves the main treatment spine and attaches optional treatment as a branch` required a topology whose main route omits stage 4, places `preoperative-treatment` in stage 3's `branches`, and exposes the `stage-path__spine` and `stage-path__branch-connector` rendering contract. It initially failed because the component could not be imported in Node (`Component is not defined`) and had no topology function.
2. `visual verifier rejects oversized source files before parsing their contents` required a 300 KiB invalid source to be rejected by size before `parsePng` reported it invalid. `PNG parser bounds source reads before loading oversized files` then required the parser itself to use the same bound before reading the whole source file.
3. `PNG parser rejects malformed IHDR, unsafe dimensions and inflated payloads without allocating scanlines` supplied malformed IHDR, 32-bit-max dimensions, and a small compressed payload expanding to 1 MiB. It initially failed because `parsePng` was not exported; after the initial hardening it exposed Node's raw bounded-inflate exception, which was normalized into a controlled parser error.

### GREEN

- `stage-path` now derives `mainStages` with `buildStageTopology`. The normal 1→2→3→5→6→7→8 spine remains continuous; optional stage 4 is nested under stage 3 and rendered in a side card with a connector that starts at the same x-position as the spine and joins the optional card. Both main and optional controls retain at least `112rpx` height and emit the same `select` event.
- `verifyVisualAssets` and `parsePng` both check each source byte size before deep parsing or full source reads. `parsePng` now validates signature, exact first IHDR chunk shape, safe positive bounded dimensions, supported pixel format, IEND presence, and the expected scanline length before bounded `inflateSync({ maxOutputLength })`; invalid compressed output is surfaced as a controlled parser error.

```text
node --test tests/static/components.test.js
pass 6, fail 0

npm test
pass 22, fail 0

npm run verify
RESULT=PASS

git diff --check
(no output; pass)
```
