# Task 2 Report: Onboarding and Journey Core

## Status

Accepted boards 01–05 are saved under `prototypes/mvp/mobile/`. Board 02 is a byte-for-byte copy of the approved anchor. Boards 01, 03, 04, and 05 were produced with the built-in image-generation tool and inspected at full resolution before acceptance. The manifest marks only boards 01–05 as `Accepted`.

## Board 01 — Onboarding flow

- Built-in tool mode: `imagegen`, generate mode, use case `ui-mockup`; approved journey-home image supplied as a style and companion reference.
- Final saved path: `prototypes/mvp/mobile/01-onboarding-flow.png`
- Final prompt:

```text
Use case: ui-mockup
Asset type: high-fidelity presentation board for a Chinese WeChat mini-program onboarding flow
Primary request: Create one clean landscape presentation board containing three equally sized, aligned portrait phone states. Reuse Image 1 only as the approved style and character reference: warm ivory paper texture, mist purple, sage green, pale peach and restrained coral, watercolor botanical accents, soft rounded cards, generous whitespace, restrained mature calm mood. The original platform virtual companion must remain the same warm-white rounded small animal with two sprout-shaped ears and a purple scarf; no redesign.
Composition: three readable phone screens side by side on a quiet warm-ivory board, each with realistic mini-program status/header structure and a clear coral primary button. Minimal illustration; text and decisions are the focus.
Phone 1: exact headline “欢迎来到这里”. Explain light anonymity with short readable lines including exact phrase “使用自定义昵称和虚拟头像” and exact boundary “这里不是诊疗工具”. Include a compact sensitive-information consent checkbox. Primary action text exactly “开始我的旅程”.
Phone 2: exact headline “你现在走到哪里了？”. Show all eight stages exactly: “检查与等待”, “确诊与了解”, “制定治疗方案”, “术前治疗”, “手术与恢复”, “放化疗与辅助治疗”, “长期恢复”, “随访生活”. Display “术前治疗” as a visible side branch and attach the exact badge “可跳过”; do not imply one required linear path. Selected example may be “手术与恢复”. Primary action text exactly “选择这个阶段”.
Phone 3: exact headline “加入安心小组”. Explain privacy with exact phrases “仅同阶段成员可见” and “无法完全阻止截图”. Show group-only privacy cue, nickname watermark/screenshot reminder, and a small view option that allows skipping. Primary action text exactly “进入小组”.
Typography: elegant highly legible simplified Chinese UI typography, exact quoted text verbatim, no duplicated characters, no misspellings, no garbled glyphs. Keep button labels large enough to read at full board resolution.
Constraints: shippable feasible WeChat mini-program UI; light anonymity and consent visible; same companion identity as reference; no hospital imagery, no pink ribbon, no diagnosis chat, no medical promises, no open chat, no extra English, no logo, no watermark. Avoid dense paragraphs and overly sweet pink.
```

- Inspection findings: accepted on first generation. All three phone states are aligned and readable. All three required headings and primary actions are exact. All eight stage labels are present. `术前治疗` is a visible optional branch with `可跳过`. The consent, light-anonymity explanation, same-stage visibility, and screenshot limitation are readable. Companion shape, sprout ears, warm-white body, and purple scarf match the anchor. No linear-only path, privacy omission, or key-copy corruption was found.

## Board 02 — Journey home

- Built-in tool mode: not generated; exact filesystem copy of the approved anchor, as required.
- Source: `docs/superpowers/specs/assets/journey-home-visual-reference.png`
- Final saved path: `prototypes/mvp/mobile/02-journey-home.png`
- Prompt: none; regeneration was prohibited because the approved anchor copied cleanly.
- Inspection findings: full-resolution inspection confirms the canonical garden path, branch for `术前治疗 / 可跳过`, companion identity, current-stage glow, shortcuts, group entry, and bottom navigation are intact. `cmp` exits 0, and both source and destination have SHA-256 `f47ef9d44ab366554d538f1f4cc7b10e38b61b0356b6121ca326a13076f74e40`.

## Board 03 — Stage detail

- Built-in tool mode: `imagegen`, generate mode, use case `ui-mockup`; approved journey-home image supplied as a style and companion reference.
- Final saved path: `prototypes/mvp/mobile/03-stage-detail.png`
- Final prompt:

```text
Use case: ui-mockup
Asset type: high-fidelity portrait mobile screen board for a Chinese WeChat mini-program
Primary request: Create the canonical Stage Detail screen for the current journey stage. Reuse Image 1 only as the approved style and character reference: same warm ivory paper texture, mist purple, sage green, pale peach, restrained coral, watercolor botanical islands, softly rounded feasible UI cards, generous whitespace. Preserve exactly the original warm-white rounded sprout-eared companion with purple scarf; do not redesign.
Screen hierarchy: realistic phone screen, status/header bar, back control, scrollable content, clear bottom group entry. At top show exact large title “手术与恢复” and a coral/sage current-stage pill reading exactly “你正在这里”. Add a concise stage summary card clearly labeled as platform information. Then exact section title “这个阶段，大家最常关心” with three short concern chips: “术前准备”, “恢复节奏”, “和医生沟通”.
Add exact section title “过来人的真实经历”. Show one structured survivor story card with custom avatar/nickname, stage context, short personal narrative, and visible content-type tag “我的阶段经历”. The story card must include the exact boundary label “个人经历，不构成医疗建议”.
Add exact section title “给后来人的话”. Show one gentle encouragement card with low-pressure copy such as “可以慢一点，也可以问很多次”. This card must also include the exact boundary label “个人经历，不构成医疗建议”.
At bottom add a large primary action exactly “进入安心小组” and an adjacent group-only visibility cue.
Typography: elegant highly legible simplified Chinese UI typography. Render all quoted text verbatim with no missing, duplicated, misspelled, or garbled characters. Make the six key phrases and both boundary labels large enough to inspect at full resolution.
Constraints: one shippable mobile board, mature quiet resilient tone, clear distinction between platform summary and peer stories, no hospital scenes, no pink ribbon, no medical recommendation, no treatment advice, no diagnosis, no open-ended chat, no logo, no watermark, no English. Avoid clutter and forced-positive language.
```

- Inspection findings: accepted on first generation. Required copy `手术与恢复`, `你正在这里`, `这个阶段，大家最常关心`, `过来人的真实经历`, `给后来人的话`, and `进入安心小组` is exact and readable. Three concern chips, one structured story, one encouragement card, a group-only cue, and a platform-information card are present. Both peer cards show `个人经历，不构成医疗建议`. No companion redesign or diagnosis/advice content was found.

## Board 04 — Progress and mood

- Built-in tool mode: `imagegen`, generate mode, use case `ui-mockup`; approved journey-home image supplied as a style and companion reference.
- Final saved path: `prototypes/mvp/mobile/04-progress-and-mood.png`
- Final prompt:

```text
Use case: ui-mockup
Asset type: high-fidelity portrait mobile screen board for a Chinese WeChat mini-program
Primary request: Create a Progress and Mood Update screen using Image 1 only as the approved style and companion reference. Match its warm ivory paper texture, mist purple, sage green, pale peach, restrained coral, soft watercolor botanicals, rounded cards, generous whitespace, mature calm mood. Preserve the same warm-white rounded sprout-eared companion with purple scarf; no redesign.
Screen hierarchy: realistic portrait phone screen with status/header bar and back control. Exact large title “记录今天的一小步”. Below, a rounded journey card with exact section title “更新治疗阶段”. Show the eight-stage journey as a flexible branched selector, not a required linear progress bar: “检查与等待”, “确诊与了解”, “制定治疗方案”, “术前治疗” with badge “可跳过”, “手术与恢复”, “放化疗与辅助治疗”, “长期恢复”, “随访生活”. Current selection is “手术与恢复”.
Add exact section title “今天的心情”. Show five calm, non-gamified emotion choices with simple watercolor faces/icons labeled “平静”, “有点担心”, “难过”, “疲惫”, “还说不清”.
Add an optional short note field, clearly labeled “想记一句话（可选）”, with gentle placeholder “不想写也没关系”.
Add a prominent privacy card with exact heading “只记录给自己” and a visible toggle switched ON by default. Under it show the alternative exact copy “愿意的话，也可以分享” as secondary low-pressure text, with the sharing control visibly OFF. Include a small line that stage and mood are sensitive information and can be deleted later.
Bottom primary action: “保存记录”. Include the companion as a small quiet supportive accent, not a chat agent.
Typography: highly legible simplified Chinese UI typography. Render every quoted label verbatim with no missing, duplicated, misspelled, or garbled characters. Ensure the five required key phrases are large and fully readable.
Constraints: shippable feasible mini-program UI; private-by-default unmistakable; flexible branched journey; five emotion choices; optional note; no streaks, points, achievement celebration, diagnosis chat, medical advice, hospital imagery, pink ribbon, logo, watermark, or English. Avoid forced positivity and clutter.
```

- Inspection findings: accepted on first generation. The five required key phrases are exact and readable. The journey selector contains all eight stages and displays `术前治疗 / 可跳过` as a branch. Five emotion choices and the optional note field are present. `只记录给自己` is visibly ON by default; `愿意的话，也可以分享` is OFF. Sensitive-information/deletion copy is present. No gamification, diagnosis chat, or linear-only path was found.

## Board 05 — Companion care

- Built-in tool mode: `imagegen`; initial generate mode (`ui-mockup`) followed by one built-in targeted edit (`precise-object-edit`) using the generated draft as the edit target.
- Final saved path: `prototypes/mvp/mobile/05-companion-care.png`
- Initial generation prompt:

```text
Use case: ui-mockup
Asset type: high-fidelity portrait mobile care-layer screen for a Chinese WeChat mini-program
Primary request: Create a quiet Companion Care screen using Image 1 only as the approved style and character reference. Match its warm ivory paper texture, mist purple, sage green, pale peach, restrained coral, watercolor garden botanicals, soft rounded cards and generous whitespace. Preserve exactly the original companion appearance: warm-white round furry small animal, two green sprout-shaped ears, tiny calm face, purple scarf. Show the companion seated quietly beside a small cushion, not waving or celebrating, and clearly identify it with a small label “平台虚拟陪伴员”.
Screen hierarchy: realistic portrait phone screen with status/header and close/back control. Exact large title “我在这里陪你”. Under it, exact question “你现在更接近哪种感受？”. Show four calm emotion choices as separate rounded chips/cards with exact labels “害怕”, “难过”, “疲惫”, “只想安静一下”.
Below, show a grounding suggestion card titled “先陪自己慢慢呼吸” with a simple 4-count breathing visual and short non-medical copy such as “双脚踩稳地面，慢慢吸气，再慢慢呼气”. Provide a quiet-company option, but no text input and no free-form chat.
Add a clear primary supportive action exactly “找人陪我说说”. Clarify this opens a moderated same-stage group/support route, not private messaging.
At the very bottom, separated by whitespace and a thin divider from the normal care content, add an urgent-help card with restrained coral outline. Heading “如果你可能伤害自己，或正处在危险中”. Action “立即联系身边可信任的人或紧急援助”. Include “身体出现危险症状，请及时联系主管医生或正规医疗机构”. Make it actionable without diagnosing.
Typography: highly legible simplified Chinese UI typography. Render every quoted label verbatim with no missing, duplicated, misspelled, or garbled characters. Ensure the seven required key phrases are large and readable.
Constraints: mature, quiet, resilient tone; companion identity explicit; no open-ended diagnosis chat, no free-form text box, no medical advice, no fake human/patient identity, no dependency-inducing promise, no private messaging, no hospital imagery, no pink ribbon, no celebratory pose, no logo, no watermark, no English. Keep urgent help clearly separated.
```

- Final targeted edit prompt that produced the accepted file:

```text
Use case: precise-object-edit
Input image: Image 1 is the edit target, the just-generated portrait companion-care UI.
Primary request: Change only the green same-stage support action card so the exact phrase “找人陪我说说” appears once, not twice. Keep the left-side card heading exactly “找人陪我说说”. Replace the text inside the green button on the right with exactly “进入安心小组”.
Preserve unchanged: the entire composition, phone dimensions, warm paper watercolor style, seated warm-white sprout-eared companion with purple scarf, title “我在这里陪你”, question “你现在更接近哪种感受？”, four emotion labels “害怕”, “难过”, “疲惫”, “只想安静一下”, platform identity label, breathing/grounding suggestion, quiet-company card, all urgent-help copy, spacing, colors, icons, typography and every other element.
Text constraint: render “找人陪我说说” exactly once on the full screen and “进入安心小组” exactly once, with fully legible simplified Chinese and no garbled, missing, duplicated, or misspelled characters. Do not add any new text or elements.
```

- Inspection findings: the initial draft was rejected because `找人陪我说说` appeared twice. The accepted targeted edit shows it exactly once and uses `进入安心小组` for the adjacent action. All seven required key phrases are exact and readable. The platform virtual-companion label, seated pose, four emotion choices, breathing/grounding suggestion, quiet-company choice, same-stage moderated support route, and separated urgent-help entry are present. No free-form input, diagnosis chat, private-message promise, or companion redesign was found.

## Exact validation commands and outputs

Commands from the task brief:

```bash
sips -g pixelWidth -g pixelHeight prototypes/mvp/mobile/01-onboarding-flow.png
sips -g pixelWidth -g pixelHeight prototypes/mvp/mobile/02-journey-home.png
sips -g pixelWidth -g pixelHeight prototypes/mvp/mobile/03-stage-detail.png
sips -g pixelWidth -g pixelHeight prototypes/mvp/mobile/04-progress-and-mood.png
sips -g pixelWidth -g pixelHeight prototypes/mvp/mobile/05-companion-care.png
```

Output:

```text
/Users/xietian/Documents/个人/canoe/.worktrees/mvp-prototypes/prototypes/mvp/mobile/01-onboarding-flow.png
  pixelWidth: 1691
  pixelHeight: 930
/Users/xietian/Documents/个人/canoe/.worktrees/mvp-prototypes/prototypes/mvp/mobile/02-journey-home.png
  pixelWidth: 864
  pixelHeight: 1821
/Users/xietian/Documents/个人/canoe/.worktrees/mvp-prototypes/prototypes/mvp/mobile/03-stage-detail.png
  pixelWidth: 864
  pixelHeight: 1821
/Users/xietian/Documents/个人/canoe/.worktrees/mvp-prototypes/prototypes/mvp/mobile/04-progress-and-mood.png
  pixelWidth: 863
  pixelHeight: 1822
/Users/xietian/Documents/个人/canoe/.worktrees/mvp-prototypes/prototypes/mvp/mobile/05-companion-care.png
  pixelWidth: 864
  pixelHeight: 1820
```

Result: board 01 is the permitted readable landscape presentation board; boards 02–05 are portrait.

Anchor identity commands:

```bash
cmp docs/superpowers/specs/assets/journey-home-visual-reference.png prototypes/mvp/mobile/02-journey-home.png
shasum -a 256 docs/superpowers/specs/assets/journey-home-visual-reference.png prototypes/mvp/mobile/02-journey-home.png
```

Output:

```text
# cmp produced no output and exited 0
f47ef9d44ab366554d538f1f4cc7b10e38b61b0356b6121ca326a13076f74e40  docs/superpowers/specs/assets/journey-home-visual-reference.png
f47ef9d44ab366554d538f1f4cc7b10e38b61b0356b6121ca326a13076f74e40  prototypes/mvp/mobile/02-journey-home.png
```

Manifest status command:

```bash
rg '^\| 0[1-5] — .*\| Accepted \|$' prototypes/mvp/prototype-manifest.md
```

Output:

```text
| 01 — Onboarding flow | Welcome, privacy notice, current-stage selection, and group joining. | Explain sensitive-information consent and show treatment stages, including preoperative treatment as an optional branch. | Accepted |
| 02 — Journey home | Garden-path journey home with current stage, companion, and shortcuts. | Use the confirmed visual anchor; include gentle forward-looking copy such as “慢慢走，也是在向前”. | Accepted |
| 03 — Stage detail | Stage explanation, peer experiences, messages for later patients, and group entry. | Clearly distinguish peer experience from platform information and retain the no-medical-advice boundary. | Accepted |
| 04 — Progress and mood | Update treatment stage, milestones, and a lightweight mood record. | Treat stage information as sensitive; make stage changes and mood selection low-pressure. | Accepted |
| 05 — Companion care | Virtual companion emotional-care layer. | Identify the companion as a platform virtual companion; include emotion choices, quiet company, and an actionable help prompt without diagnosis. | Accepted |
```

## Files changed

- `prototypes/mvp/mobile/01-onboarding-flow.png` — created
- `prototypes/mvp/mobile/02-journey-home.png` — created as an exact anchor copy
- `prototypes/mvp/mobile/03-stage-detail.png` — created
- `prototypes/mvp/mobile/04-progress-and-mood.png` — created
- `prototypes/mvp/mobile/05-companion-care.png` — created
- `prototypes/mvp/prototype-manifest.md` — statuses for boards 01–05 changed from `Not generated` to `Accepted`
- `.superpowers/sdd/2026-07-31-mvp-high-fidelity-prototypes/task-2-report.md` — created

No Task 3+ prototype images or manifest statuses were modified.

## Self-review

- Requirement scope: complete for boards 01–05 only; no Task 3+ artifacts changed.
- Visual continuity: all generated boards use the anchor’s warm paper, restrained sage/mist-purple/coral palette, watercolor botanicals, rounded cards, and original sprout-eared warm-white companion with purple scarf.
- Copy integrity: every task-brief key label was visually checked at full resolution. Board 05’s duplicated action label was caught, rejected, and corrected before acceptance.
- Journey behavior: optional preoperative treatment appears as `可跳过` and is visually branched rather than presented as a mandatory linear step on boards 01, 02, and 04.
- Privacy/safety: onboarding shows anonymity/consent and screenshot limits; progress defaults to private; stage-detail peer content is labeled as personal experience; companion care explicitly identifies the virtual companion and separates urgent help from everyday support.
- Technical verification: all files have valid dimensions/orientation; board 02 is byte-identical to the approved anchor; manifest rows 01–05 are accepted.

## Concerns

No blocking concerns. The generated portrait boards differ by up to two pixels in dimensions (`863–864` wide and `1820–1822` high), but all satisfy the brief’s portrait-orientation acceptance criterion and remain visually consistent at full resolution.
