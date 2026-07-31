# MVP High-Fidelity Prototype Set Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate and verify 16 consistent high-fidelity prototype boards covering the complete approved patient-facing MVP and single-operator moderation workflow.

**Architecture:** Use the approved journey-home image as the immutable visual anchor. Generate one bitmap per prototype board with the built-in image-generation tool, using explicit screen copy and invariants; validate every image before copying it into the workspace. Finish with a contact sheet and manifest so the whole set can be reviewed and regenerated consistently.

**Tech Stack:** Built-in image generation, local image inspection, macOS `sips`, Markdown manifest, Git/GitHub.

## Global Constraints

- Follow `docs/superpowers/specs/2026-07-31-breast-cancer-peer-support-mvp-design.md`.
- Use `docs/superpowers/specs/assets/journey-home-visual-reference.png` as Image 1 and label it “style and character reference” in every generation request.
- Patient screens use portrait mobile composition; admin screens use landscape desktop composition.
- Preserve the warm ivory paper texture, dusty lavender, muted sage, pale peach and restrained coral palette.
- Preserve the same original warm-white, round, sprout-eared companion with a purple scarf; do not redesign its face, proportions or personality.
- Use mature, calm, respectful Chinese wellness aesthetics; no hospital imagery, pink ribbon, glossy 3D, points, streaks, rankings or forced positivity.
- Treat the interface as a practical WeChat mini-program, not concept art.
- Do not add hospital rankings, doctor recommendations, medication sharing, drug trading, stranger direct messages or medical diagnosis.
- Public posts, group-only posts, platform science content and virtual-companion content must have visibly different source labels.
- Render required Chinese copy exactly once and legibly; reject and regenerate images with garbled key labels.
- Copy every accepted image into `prototypes/mvp/`; do not leave project-referenced assets only under `.codex/generated_images/`.

---

### Task 1: Deliverable Structure and Prompt Manifest

**Files:**
- Create: `prototypes/mvp/README.md`
- Create: `prototypes/mvp/mobile/.gitkeep`
- Create: `prototypes/mvp/admin/.gitkeep`
- Create: `prototypes/mvp/contact-sheet/.gitkeep`
- Create: `prototypes/mvp/prototype-manifest.md`

**Interfaces:**
- Consumes: approved product spec and visual anchor.
- Produces: canonical file names, screen purposes, copy requirements and status tracking for all later tasks.

- [ ] **Step 1: Create the prototype inventory**

Record these exact deliverables in `prototypes/mvp/prototype-manifest.md`:

```text
mobile/01-onboarding-flow.png
mobile/02-journey-home.png
mobile/03-stage-detail.png
mobile/04-progress-and-mood.png
mobile/05-companion-care.png
mobile/06-public-square.png
mobile/07-post-detail.png
mobile/08-create-post.png
mobile/09-stage-group.png
mobile/10-notifications.png
mobile/11-profile.png
mobile/12-journey-history.png
mobile/13-privacy-settings.png
admin/14-review-dashboard.png
admin/15-review-detail.png
admin/16-editorial-content.png
contact-sheet/mvp-prototype-contact-sheet.png
```

- [ ] **Step 2: Document the generation workflow**

In `prototypes/mvp/README.md`, specify that each image is generated with the built-in image-generation tool, inspected at full resolution, copied to the path above, and checked against both the approved spec and visual anchor.

- [ ] **Step 3: Validate the manifest**

Run:

```bash
rg -n '^mobile/|^admin/|^contact-sheet/' prototypes/mvp/prototype-manifest.md
```

Expected: exactly 17 artifact lines—16 prototype boards plus one contact sheet.

- [ ] **Step 4: Commit**

```bash
git add prototypes/mvp
git commit -m "Add prototype production manifest"
```

### Task 2: Onboarding and Journey Core

**Files:**
- Create: `prototypes/mvp/mobile/01-onboarding-flow.png`
- Create: `prototypes/mvp/mobile/02-journey-home.png`
- Create: `prototypes/mvp/mobile/03-stage-detail.png`
- Create: `prototypes/mvp/mobile/04-progress-and-mood.png`
- Create: `prototypes/mvp/mobile/05-companion-care.png`
- Modify: `prototypes/mvp/prototype-manifest.md`

**Interfaces:**
- Consumes: the approved visual anchor and eight-stage journey taxonomy.
- Produces: the canonical mobile shell, companion appearance, journey-map component, buttons and card styling reused by Tasks 3 and 4.

- [ ] **Step 1: Generate the onboarding flow**

Create one portrait presentation board containing three aligned phone states:

```text
State 1: “欢迎来到这里”; explain light anonymity and “这里不是诊疗工具”; primary action “开始我的旅程”.
State 2: “你现在走到哪里了？”; show the eight stages with “术前治疗” marked “可跳过”; primary action “选择这个阶段”.
State 3: “加入安心小组”; explain “仅同阶段成员可见” and “无法完全阻止截图”; primary action “进入小组”.
```

Use minimal illustration so text and decisions remain the focus.

- [ ] **Step 2: Produce the canonical journey home**

Copy the approved visual anchor as `mobile/02-journey-home.png`. Do not regenerate it unless the copied file differs from the approved source.

- [ ] **Step 3: Generate the stage detail screen**

Use exact key copy:

```text
“手术与恢复”
“你正在这里”
“这个阶段，大家最常关心”
“过来人的真实经历”
“给后来人的话”
“进入安心小组”
```

Show the current stage summary, three concern chips, one structured survivor story card, one encouragement card and a group entry. Label all stories “个人经历，不构成医疗建议”.

- [ ] **Step 4: Generate progress and mood update**

Use exact key copy:

```text
“记录今天的一小步”
“更新治疗阶段”
“今天的心情”
“只记录给自己”
“愿意的话，也可以分享”
```

Show stage selection, five calm emotion choices, an optional short note and a privacy toggle defaulted to private.

- [ ] **Step 5: Generate the companion-care layer**

Use exact key copy:

```text
“我在这里陪你”
“你现在更接近哪种感受？”
“害怕”
“难过”
“疲惫”
“只想安静一下”
“找人陪我说说”
```

Show the companion in a quiet seated pose, emotion choices, a breathing/grounding suggestion and a clearly separated urgent-help entry. Do not show a free-form diagnosis chat.

- [ ] **Step 6: Inspect and validate**

For each generated file:

```bash
sips -g pixelWidth -g pixelHeight prototypes/mvp/mobile/<file>.png
```

Expected: portrait orientation except the onboarding board, which may be landscape if the three phone states remain readable. Open every file and reject any companion redesign, missing privacy cue, linear-only path or garbled key copy.

- [ ] **Step 7: Update status and commit**

Mark boards 01–05 as accepted in the manifest, then run:

```bash
git add prototypes/mvp/mobile prototypes/mvp/prototype-manifest.md
git commit -m "Add onboarding and journey prototypes"
```

### Task 3: Public Community and Same-Stage Group

**Files:**
- Create: `prototypes/mvp/mobile/06-public-square.png`
- Create: `prototypes/mvp/mobile/07-post-detail.png`
- Create: `prototypes/mvp/mobile/08-create-post.png`
- Create: `prototypes/mvp/mobile/09-stage-group.png`
- Create: `prototypes/mvp/mobile/10-notifications.png`
- Modify: `prototypes/mvp/prototype-manifest.md`

**Interfaces:**
- Consumes: the mobile shell, card styling and companion identity from Task 2.
- Produces: public/group content labels, post card, reply pattern and moderation states reused by the personal area.

- [ ] **Step 1: Generate the public square**

Use exact key copy:

```text
“公开互助广场”
“全部”
“此刻想说”
“想问过来人”
“我的阶段经历”
“给后来人的话”
“抱抱你”
“我在这里”
```

Show three realistic text-only posts with clear stage identity labels and no engagement ranking. Include one transparent platform-science card labeled “平台科普助手”.

- [ ] **Step 2: Generate post detail and replies**

Show one “我的阶段经历” post, structured experience sections, warm reactions, two replies, a “个人经历，不构成医疗建议” notice and a visible report entry. Include a small pending-review treatment for a risky reply without exposing blocked text.

- [ ] **Step 3: Generate the create-post screen**

Use exact key copy:

```text
“你想分享什么？”
“此刻想说”
“想问过来人”
“我的阶段经历”
“给后来人的话”
“公开广场”
“仅安心小组”
“发布”
```

Show content type, structured prompts, audience selector and privacy notice. Include a gentle AI pre-publication warning state for text that appears to request a medication change.

- [ ] **Step 4: Generate the same-stage group**

Use exact key copy:

```text
“手术与恢复安心小组”
“仅组内成员可见”
“今天有 18 位病友来过”
“小组约定”
“在组里说说”
```

Show a calm small-group feed, group-only labels, one empty/quiet-state prompt from the companion and no member list that encourages direct contact.

- [ ] **Step 5: Generate notifications**

Use exact key copy:

```text
“消息与回应”
“收到的陪伴”
“审核通知”
“系统提醒”
```

Show grouped notifications for a hug, a reply, an approved post and a privacy reminder. Do not expose a private-chat entry.

- [ ] **Step 6: Inspect and validate**

Open all five images and verify:

```text
Public and group-only content are visibly different.
No like count is framed as popularity.
No phone number, QR code, external contact or medical prescription appears.
The same companion, palette, typography and rounded-card system are preserved.
```

- [ ] **Step 7: Update status and commit**

```bash
git add prototypes/mvp/mobile prototypes/mvp/prototype-manifest.md
git commit -m "Add community and group prototypes"
```

### Task 4: Personal Journey and Privacy

**Files:**
- Create: `prototypes/mvp/mobile/11-profile.png`
- Create: `prototypes/mvp/mobile/12-journey-history.png`
- Create: `prototypes/mvp/mobile/13-privacy-settings.png`
- Modify: `prototypes/mvp/prototype-manifest.md`

**Interfaces:**
- Consumes: mobile shell and journey components from Task 2; content labels from Task 3.
- Produces: the completed patient-facing prototype set.

- [ ] **Step 1: Generate the profile**

Use exact key copy:

```text
“我的”
“小满”
“正在经历：手术与恢复”
“我已走过”
“我的发布”
“我的收藏”
“我的旅程”
“隐私与社区设置”
```

Use a virtual avatar and no real identity fields.

- [ ] **Step 2: Generate journey history**

Use exact key copy:

```text
“我的旅程”
“只对自己可见”
“检查与等待”
“确诊与了解”
“制定治疗方案”
“手术与恢复”
“今天也向前了一点”
```

Show a private vertical timeline with stage transitions, mood markers and one milestone note. Do not imply all stages are completed.

- [ ] **Step 3: Generate privacy and community settings**

Use exact key copy:

```text
“隐私与社区设置”
“自定义昵称与头像”
“阶段信息授权”
“安心小组”
“内容与收藏”
“退出当前小组”
“注销账号”
```

Show clear data-control descriptions, with destructive actions visually restrained and separated. Include the note “健康信息属于敏感个人信息”.

- [ ] **Step 4: Inspect and validate**

Verify that all three screens use virtual identity, default-private journey records and no location, hospital, real-name or phone-number fields.

- [ ] **Step 5: Update status and commit**

```bash
git add prototypes/mvp/mobile prototypes/mvp/prototype-manifest.md
git commit -m "Add profile and privacy prototypes"
```

### Task 5: Single-Operator Moderation and Editorial Console

**Files:**
- Create: `prototypes/mvp/admin/14-review-dashboard.png`
- Create: `prototypes/mvp/admin/15-review-detail.png`
- Create: `prototypes/mvp/admin/16-editorial-content.png`
- Modify: `prototypes/mvp/prototype-manifest.md`

**Interfaces:**
- Consumes: the risk taxonomy and source-label rules from the approved spec.
- Produces: a complete operator workflow for AI triage, manual decisions, appeals and transparent science-content publishing.

- [ ] **Step 1: Generate the review dashboard**

Create a landscape desktop screen with exact key copy:

```text
“审核工作台”
“高风险”
“待判断”
“举报”
“申诉”
“今日待处理”
“严重情绪”
“医疗建议”
“广告导流”
“隐私泄露”
```

Show a risk-prioritized queue and a realistic one-person workload, without decorative vanity metrics.

- [ ] **Step 2: Generate review detail**

Show the original post with adjacent conversation context, AI labels, confidence, rule hits and exact actions:

```text
“通过”
“隐藏”
“提醒修改”
“限制账号”
“记录处理原因”
```

Use a sample medication-change request and make clear that AI is a classifier, not the final medical judge.

- [ ] **Step 3: Generate editorial content management**

Use exact key copy:

```text
“科普内容管理”
“来源”
“最近审核”
“草稿”
“待复核”
“已发布”
“定时发布”
“平台科普助手”
```

Show content title, authoritative source URL, review date, editor status and scheduled-publication controls. Do not create a fake patient author.

- [ ] **Step 4: Inspect and validate**

Open all three images and verify desktop readability, clear queue priority, explicit appeal handling and traceable source/review metadata.

- [ ] **Step 5: Update status and commit**

```bash
git add prototypes/mvp/admin prototypes/mvp/prototype-manifest.md
git commit -m "Add moderation and editorial prototypes"
```

### Task 6: Cross-Screen QA, Contact Sheet and GitHub Delivery

**Files:**
- Create: `prototypes/mvp/contact-sheet/mvp-prototype-contact-sheet.png`
- Modify: `prototypes/mvp/README.md`
- Modify: `prototypes/mvp/prototype-manifest.md`

**Interfaces:**
- Consumes: all 16 accepted prototype boards.
- Produces: final review surface and a complete reproducible prototype package.

- [ ] **Step 1: Verify artifact completeness**

Run:

```bash
find prototypes/mvp/mobile prototypes/mvp/admin -type f -name '*.png' | sort
```

Expected: exactly 16 PNG files with the canonical names from Task 1.

- [ ] **Step 2: Verify file integrity**

Run:

```bash
find prototypes/mvp/mobile prototypes/mvp/admin -type f -name '*.png' -exec sips -g pixelWidth -g pixelHeight {} \;
```

Expected: every image returns non-zero dimensions; patient screens are portrait except the onboarding combination board, and admin screens are landscape.

- [ ] **Step 3: Perform visual consistency review**

Inspect all boards together and verify:

```text
Companion face, sprout ears, purple scarf and proportions are stable.
Palette and paper texture stay consistent.
Bottom navigation order remains 旅程 / 广场 / 小组 / 我的.
The eight journey stages use the approved wording.
No public/group/privacy boundary contradicts the spec.
All key Chinese labels are readable.
```

Regenerate only the failing board, using the accepted neighboring board as an additional reference and repeating all invariants.

- [ ] **Step 4: Create the contact sheet**

Create a landscape contact sheet with four columns, numbered 01–16, short Chinese titles, generous spacing and no additional product copy. Save it as `contact-sheet/mvp-prototype-contact-sheet.png`.

- [ ] **Step 5: Complete documentation**

Mark all entries accepted in `prototype-manifest.md`. Add thumbnail links and the review order to `prototypes/mvp/README.md`.

- [ ] **Step 6: Commit and push**

```bash
git add prototypes/mvp
git commit -m "Complete MVP high-fidelity prototype set"
git push
```

- [ ] **Step 7: Verify GitHub delivery**

Run:

```bash
git status --short --branch
git log -1 --oneline --decorate
```

Expected: clean `main` tracking `origin/main`, with the completion commit visible on `https://github.com/xietian1993/canoe`.
