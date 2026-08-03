# Task 3 report: Public Community and Same-Stage Group

Date: 2026-07-31

Baseline: `278de296aa02599cb11a86aade0321b42ca80fd2`

Generation mode: built-in `image_gen`, `ui-mockup` for new boards and targeted `text-localization` / `precise-object-edit` for repairs.

Canonical visual anchor (Image 1 on every new generation): `docs/superpowers/specs/assets/journey-home-visual-reference.png`.

## Shared final prompt contract

All final prompts retained the following shared contract:

```text
Create a shippable portrait mobile WeChat mini-program UI, not concept art. Preserve the accepted warm ivory paper texture, dusty lavender, muted sage, pale peach and restrained coral palette; rounded white paper cards; generous whitespace; delicate watercolor foliage; and the same warm-white round companion with sprout ears and a purple scarf whenever the companion appears. Chinese typography must be large, crisp and fully legible. Render required Chinese copy verbatim, exactly once, without garbling, abbreviation, replacement or duplication.

Keep public content, group-only content, platform science and the platform virtual companion visibly distinct. No stranger direct messages, contact exchange, phone number, QR code, external handle, location, prescription, diagnosis, medication-change advice, drug/dose details, doctor or hospital recommendation, cure claim, ranking, hot list, popularity framing, points, streaks, gamification, pink ribbon, hospital imagery, glossy 3D, forced positivity, medical promise, watermark or unrelated logo.
```

## 06 — Public square

- Canonical path: `prototypes/mvp/mobile/06-public-square.png`
- Mode/provenance: built-in `image_gen`; recovered as an uncommitted project-bound asset from the interrupted prior executor. The exact original tool prompt was not present in the resumed session, so it is not fabricated here. The effective acceptance prompt was:

```text
Create “公开互助广场” with a visible public-scope cue, stage filters, four content types “此刻想说” / “想问过来人” / “我的阶段经历” / “给后来人的话”, three realistic text-only peer posts with clear stage identity labels, gentle responses “抱抱你” and “我在这里”, and one transparent science card clearly labeled “平台科普助手” with source/review state. Include “全部”. Do not show engagement ranking or popularity counts.
```

- Full-resolution inspection: accepted without regeneration. All eight required labels were readable and correct. Three peer posts, stage labels, gentle response controls and the transparent platform-science identity were present. Public scope was clear; no ranking, private chat, contact data or medical advice appeared.
- Dimensions/orientation: `864 × 1821`, portrait.
- SHA-256 after review fix round 1: `58b20f93c9974d5167f0c1c8d32b8f51dcde36694f916ecfd361c604bedf62f9`.

## 07 — Post detail

- Canonical path: `prototypes/mvp/mobile/07-post-detail.png`
- Mode: built-in `image_gen` generation, then one targeted `text-localization` repair.
- References: visual anchor; `03-stage-detail.png`; `06-public-square.png`.
- Final effective generation prompt:

```text
Create a portrait post-detail screen for one “我的阶段经历” peer post in “手术与恢复”. Show a light-anonymous botanical avatar and stage identity; structured sections “当时的情况”, “我怎么准备” and “恢复中的感受”; a clear “个人经历，不构成医疗建议” boundary; gentle reactions “抱抱你” and “我在这里”; two separate lived-experience replies; visible “举报”; and a compact risky-reply card showing only “此条回复正在审核中”, with no excerpt, preview, blur or blocked wording. Add the actionable boundary “如出现危险症状，请及时联系主管医生或正规医疗机构”. Use the shared prompt contract and public-content treatment.
```

- Repair prompt:

```text
Change only the second line of the first normal peer reply. Replace “准备好舒适的衣服真的很有用，加油，你会做得很好的～” with exactly “准备宽松舒适的衣服，对我当时很有帮助。” Preserve every other pixel, label, layout, icon, typography, color and dimension. Add no encouragement, guarantee or medical advice.
```

- Repair reason: the initial first reply contained forced-positive copy (“加油，你会做得很好的”).
- Full-resolution inspection: all required labels and structured sections were readable; two safe replies remained; report entry was visible; pending-review content leaked no text; the dangerous-symptom cue directed users to qualified care without diagnosing.
- Dimensions/orientation: `864 × 1821`, portrait.
- SHA-256 after review fix round 1: `6d808569adcff329b6335a3fbbfc1bc862970f0b94303cbaf2736110453fed52`.

## 08 — Create post

- Canonical path: `prototypes/mvp/mobile/08-create-post.png`
- Mode: built-in `image_gen`, accepted on first full-resolution inspection.
- References: visual anchor; `03-stage-detail.png`; `06-public-square.png`.
- Final prompt:

```text
Create a portrait create-post screen headed “你想分享什么？”. Show “内容类型” with “此刻想说”, “想问过来人”, “我的阶段经历” and “给后来人的话”; select “想问过来人”. Show structured prompts “你现在处于哪个阶段？”, “发生了什么？” and “你最想得到怎样的回应？”. In the draft field show “最近不太舒服，想问问能不能自己停药？”. Show “分享范围” as unmistakable mutually exclusive choices “公开广场” and “仅安心小组”, plus “不会展示真实姓名、微信昵称或联系方式”. Show “发布前安全提醒” with exactly “看起来你在询问是否调整用药。用药调整请先联系主管医生或正规医疗机构；你也可以修改内容后再发布。” and the only warning action “修改内容”. Keep the main action “发布”. The warning must not answer the treatment question or provide diagnosis, medication instructions, drug names or doses. Use the shared prompt contract.
```

- Full-resolution inspection: all eight brief-required labels and the additional safety/privacy copy were readable and correct. Public and group-only choices were visually distinct. The medication-change request received only a pre-publication safety reminder and qualified-care direction.
- Dimensions/orientation: `852 × 1846`, portrait.
- SHA-256: `a6ed0db24ef88699b6a3c4a06643d16fabdf4f8428a7450a0f56fc4a4a74fb24`.

## 09 — Same-stage group

- Canonical path: `prototypes/mvp/mobile/09-stage-group.png`
- Mode: built-in `image_gen` generation, then one targeted `text-localization` repair.
- References: visual anchor; `05-companion-care.png`; `06-public-square.png`.
- Final effective generation prompt:

```text
Create a calm closed-group home headed “手术与恢复安心小组”, visually different from the public square through dusty-lavender/sage enclosure and lock cues. Show “仅组内成员可见”, “今天有 18 位病友来过”, “小组约定” and the sole posting action “在组里说说”. Include two text-only group posts with light-anonymous botanical avatars, stage identity and “仅组内” chips, but no counts or member roster. Show “小组内容请勿外传，无法完全阻止截图” and “不交换联系方式，不提供诊疗建议”. Add a quiet-state card with the same sprout-eared purple-scarf companion, exact copy “安静也没关系，想说时我都在”, and identity “平台虚拟陪伴员”. Bottom navigation is “旅程 / 广场 / 小组 / 我的” with “小组” selected. Do not provide private chat, real-time group chat, contact exchange or repost-to-public. Use the shared prompt contract.
```

- Repair prompt:

```text
Change only the final sentence in the first group post by “风中的小草”. Replace exactly “坐在阳台晒太阳，感觉一步步都会好起来。” with exactly “坐在阳台晒太阳，心里安定了一点。” Preserve all other pixels, text, layout, lock labels, companion identity, colors, dimensions and navigation. Add no guarantee or medical advice.
```

- Repair reason: the initial peer post used outcome-promising language (“都会好起来”).
- Full-resolution inspection: all five required labels were correct; closed-group scope, lock chips, screenshot reminder and no-contact rule were clear; no member list or private-contact route appeared; companion appearance matched the anchor and Task 2.
- Dimensions/orientation after review fix round 1: `852 × 1846`, portrait.
- SHA-256 after review fix round 1: `a8adc95011ae242865c02b6271b501cc0aaf3a7e10c7e1218b08c0948af29d49`.

## 10 — Notifications

- Canonical path: `prototypes/mvp/mobile/10-notifications.png`
- Mode: built-in `image_gen` generation, then one targeted `precise-object-edit` repair.
- References: visual anchor; `06-public-square.png`; `09-stage-group.png`.
- Final effective generation prompt:

```text
Create a calm notification center headed “消息与回应”, grouped under “收到的陪伴”, “审核通知” and “系统提醒”. Show exactly one hug “晚风给你的分享送来一个抱抱”, one peer reply “木棉回复了你的阶段经历”, one approved result “你的分享已通过审核”, one pending state “一条回复正在审核中，暂不展示内容”, and one privacy reminder “请不要在帖子或回复中留下联系方式”. The reply is only a notification summary, never a private conversation. Pending review must show no excerpt, preview, blur or risky wording. Use source labels “公开广场” and “仅安心小组”. Bottom navigation is “旅程 / 广场 / 小组 / 我的” with “我的” selected. No counts, popularity badge or private-chat entry. Use the shared prompt contract.
```

- Repair prompt:

```text
Move only the complete “木棉回复了你的阶段经历” card below the hug card in “收到的陪伴”. Place “审核通知” below those two cards, followed by the existing approved and pending cards. Keep “系统提醒” and the privacy card last. Change only vertical order and minimum spacing; preserve every Chinese string, icon, avatar, typography, color, card, dimension and navigation. Do not duplicate/delete cards or reveal pending content.
```

- Repair reason: the initial reply card was incorrectly grouped under “审核通知”.
- Full-resolution inspection: hug and reply are grouped as companionship; approved and pending items are grouped as review notices; privacy reminder is grouped as a system notice. All four brief headings and five notification messages were readable. No private-chat path or blocked content appeared.
- Dimensions/orientation: `853 × 1844`, portrait.
- SHA-256: `17c1feacafc1ece603b747f1114203c2550e2fb751843132fde884f7f44e120b`.

## Review fix round 1

Review findings were verified against the committed full-resolution images before editing. Built-in `image_gen` `precise-object-edit` mode was used for all three affected boards; 08 and 10 were not edited.

### 06 source metadata fix

```text
Edit only the bottom rounded card labeled “平台科普助手”. Replace the vague line “来源与审核状态公开” with the exact source field “来源：国家卫生健康委《乳腺癌诊疗指南（2022年版）》”. Keep “复诊前，可以先记下想问的问题”. Keep “已审核” and “更新于 2026.07” explicitly readable as separate metadata. Wrap the source naturally if needed, but preserve every character. Adjust only this card's internal spacing; preserve all other public-square content and do not turn the source into medical advice.
```

- Original-detail result: the source name is complete across two lines; `已审核` and `更新于 2026.07` are distinct, readable chips. All public-square key labels and three peer posts remain intact.

### 07 punctuation and appeal fix

```text
Make exactly two changes. Replace the main-post ending “让我更从容一点。。” with “让我更从容一点。”. In the review-status card keep “此条回复正在审核中” and add the exact secondary entry “如对审核结果有疑问，可查看申诉说明”, styling “申诉说明” as a restrained text link rather than chat. Preserve “举报”, both replies, the no-medical-advice boundary, hidden risky-reply behavior, dangerous-symptom notice and all other pixels/text.
```

- Original-detail result: the sentence ends with one full stop; `举报` remains visible; the appeal-information entry is readable and does not imply private messaging; the pending reply still leaks no blocked text.

### 09 current-user watermark fix

```text
Edit only the “小组约定” card. Preserve “小组内容请勿外传，无法完全阻止截图” and “不交换联系方式，不提供诊疗建议”. Add the exact low-contrast but legible line “截图将带当前昵称水印：木棉·37”. Make the wording unambiguously identify the current user's screenshot watermark, not either post author. Preserve all other group labels, posts, author names, companion identity, navigation and dimensions/orientation.
```

- Original-detail result: the current-user watermark disclosure is readable in restrained dusty lavender; `木棉·37` is not used as a post author; the screenshot limitation, both group-only chips and all five required group labels remain intact.

### Fix-round verification

- Opened the final 06, 07 and 09 at original detail after their last edit.
- Re-opened final 08 and 10 during the five-board cross-screen check; they were unchanged.
- Re-checked public/group-only boundaries, key labels, platform/peer/companion identity, pending-review text hiding and the absence of private chat, contact details and medical advice.
- All five PNGs are non-empty portrait images. Manifest entries 06–10 remain `Accepted`; entries 11–16 remain `Not generated`.

## Cross-screen and manifest verification

- Opened every final board at original detail after its last generation/edit.
- Public and group-only content are visibly distinct: 06 uses a coral public/globe cue; 09 uses lavender/sage lock enclosure and group-only chips; 08 exposes mutually exclusive scope controls.
- No phone number, QR code, external contact, stranger private chat, prescription, drug/dose information, hospital imagery, pink ribbon, ranking, hot list, gamification, forced-positive copy or medical promise was found.
- Risky reply states in 07 and 10 show only review status and leak no text.
- Platform science is transparently labeled “平台科普助手” in 06.
- Companion in 07/08/09 retains the accepted warm-white round body, sprout ears and purple scarf.
- `sips` returned non-zero dimensions for all five files and every board is portrait.
- Manifest verification: boards 06–10 are `Accepted`; boards 11–16 remain `Not generated`.
