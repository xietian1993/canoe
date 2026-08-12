# Task 4 报告：十六篇结构化、可追溯乳腺健康科普

## 结果

- 内容库由 9 篇扩展为 16 篇稳定主题，分为“认识变化”6 篇、“筛查与影像”3 篇、“常见发现”2 篇、“就医与决策”5 篇。
- 每篇均实现 `id/title/category/summary/readMinutes/oneMinute/sections/observeAndRecord/careGuidance/doctorQuestions/discoverKeywords/illustration/sources/disclaimer` 契约。
- `content.js` 保留 `AWARENESS_ARTICLES` 与 `getAwarenessArticles()`，新增 `getAwarenessArticleById(id)`；读取结果均为防御性克隆，原始导出深度冻结。为现有首页保留 `body/keyPoints/actions` 兼容别名。
- 16 篇共 21 个唯一发现词条，保持三批、每批最多 7 个的既有导航契约。
- 新增 7 张 640×480 本地 JPEG 原创非诊断示意图；没有打包任何官方网页、指南或报告中的图片。
- 22 个实际引用来源均由官方或正式指南页面提供，登记访问日期为 2026-08-12。

## 七篇新主题与权威来源

| 稳定 ID | 新主题 | 核对来源 |
| --- | --- | --- |
| `breast-pain-cycles` | 乳房疼痛与周期变化 | 英国国家医疗服务体系，[Breast pain](https://www.nhs.uk/symptoms/breast-pain/)，2023；美国国家癌症研究所，[Understanding Breast Changes and Conditions: A Health Guide](https://www.cancer.gov/types/breast/breast-changes/understanding-breast-changes.pdf)，2024 |
| `nipple-changes` | 乳头变化与分泌物怎样记录 | 英国国家医疗服务体系，[Nipple discharge](https://www.nhs.uk/symptoms/nipple-discharge/)，2024；美国疾病控制与预防中心，[Symptoms of Breast Cancer](https://www.cdc.gov/breast-cancer/symptoms/index.html)，2026；美国国家癌症研究所，Understanding Breast Changes，2024 |
| `skin-appearance-changes` | 乳房皮肤与外观变化 | 美国疾病控制与预防中心，[Symptoms of Breast Cancer](https://www.cdc.gov/breast-cancer/symptoms/index.html)，2026；美国国家癌症研究所，Understanding Breast Changes，2024 |
| `cysts-and-common-wording` | 乳腺囊肿与报告常见用词 | 美国国家癌症研究所，Understanding Breast Changes，2024；美国国家癌症研究所，[How Breast Cancer Is Diagnosed](https://www.cancer.gov/types/breast/diagnosis)，2025；国家卫生健康委员会，[乳腺癌诊疗指南（2022年版）](https://www.nhc.gov.cn/yzygj/c100068/202204/0c1f7d3aca0545abbeb02030ce255930/files/1732863054702_65919.pdf)，2022 |
| `birads-boundaries` | BI-RADS 报告能说明什么 | 美国放射学会，[Breast Imaging Reporting & Data System (BI-RADS)](https://www.acr.org/Clinical-Resources/Clinical-Tools-and-Reference/Reporting-and-Data-Systems/BI-RADS)，2025；美国国家癌症研究所，How Breast Cancer Is Diagnosed，2025；国家卫生健康委员会，乳腺癌诊疗指南，2022 |
| `life-stage-changes` | 不同生命阶段的乳房变化 | 美国国家癌症研究所，Understanding Breast Changes，2024；英国国家医疗服务体系，Breast pain，2023；英国国家医疗服务体系，Nipple discharge，2024 |
| `follow-up-wording` | 检查后的随访用词怎样看 | 美国国家癌症研究所，Understanding Breast Changes，2024；美国国家癌症研究所，How Breast Cancer Is Diagnosed，2025；美国放射学会，BI-RADS，2025 |

来源只用于事实核对。内容没有提供个人诊断、风险分层、统一固定筛查频率、自动 BI-RADS 解释、食物或补品治疗/预防承诺；急迫照护只描述一般性症状入口。

## 新增图片、许可与实际字节

所有新增图片均使用 OpenAI built-in `image_gen` 生成，随后复制进工作区，压缩为 640×480 JPEG，并逐张目视检查：无人体解剖、患者影像、诊断结论、风险颜色、文字、数字、标识或水印。`daily-changes.jpg` 仅作为既有水彩风格参考，不复制其对象或构图。官方图片未提供明确随包再分发许可，尤其 ACR 材料受版权许可约束，因此未下载或复制。

| 文件 | 最终路径 | 实际字节 | 概念来源与许可处理 |
| --- | --- | ---: | --- |
| `breast-pain-cycles.jpg` | `miniprogram/subpackages/breast-awareness/assets/illustrations/breast-pain-cycles.jpg` | 41,880 | 依据英国国家医疗服务体系 Breast pain 概念重绘；原创生成资产随项目分发，来源图片不再分发 |
| `nipple-changes.jpg` | `miniprogram/subpackages/breast-awareness/assets/illustrations/nipple-changes.jpg` | 40,615 | 依据英国国家医疗服务体系 Nipple discharge 概念重绘；原创生成资产随项目分发，来源图片不再分发 |
| `skin-appearance-changes.jpg` | `miniprogram/subpackages/breast-awareness/assets/illustrations/skin-appearance-changes.jpg` | 51,060 | 依据美国疾病控制与预防中心 Symptoms of Breast Cancer 概念重绘；原创生成资产随项目分发，来源图片不再分发 |
| `cysts-and-common-wording.jpg` | `miniprogram/subpackages/breast-awareness/assets/illustrations/cysts-and-common-wording.jpg` | 42,885 | 依据美国国家癌症研究所 Understanding Breast Changes 概念重绘；原创生成资产随项目分发，来源图片不再分发 |
| `birads-boundaries.jpg` | `miniprogram/subpackages/breast-awareness/assets/illustrations/birads-boundaries.jpg` | 40,383 | 依据美国放射学会 BI-RADS 的标准化报告概念重绘；未复制 ACR 材料；原创生成资产随项目分发 |
| `life-stage-changes.jpg` | `miniprogram/subpackages/breast-awareness/assets/illustrations/life-stage-changes.jpg` | 39,482 | 依据美国国家癌症研究所 Understanding Breast Changes 概念重绘；原创生成资产随项目分发，来源图片不再分发 |
| `follow-up-wording.jpg` | `miniprogram/subpackages/breast-awareness/assets/illustrations/follow-up-wording.jpg` | 42,043 | 依据美国国家癌症研究所 How Breast Cancer Is Diagnosed 概念重绘；原创生成资产随项目分发，来源图片不再分发 |

16 张图片的逐文件机构、原始 URL、原创方式与许可说明见 `assets/illustrations/ATTRIBUTION.md`。每张图片均低于 300 KiB 单图预算。

## ImageGen 最终 prompts

以下记录实际提交给 built-in `image_gen` 的最终提示。每次都将既有 `daily-changes.jpg` 作为 Image 1，仅作风格参考。

### `breast-pain-cycles.jpg`

```text
Use case: scientific-educational
Asset type: local 4:3 landscape illustration for a breast-awareness reading card
Input images: Image 1 is a style reference only; create a new original composition, do not edit or copy its objects or layout
Primary request: an original non-diagnostic visual about breast pain and cyclical change, shown through three airy paper cards with a simple calendar arc, a gentle repeating wave, and a small observation notebook with a location marker
Style/medium: delicate hand-painted watercolor on warm ivory paper, thin botanical line art, translucent sage green, dusty lavender, and muted ochre washes, matching the calm visual system of Image 1
Composition/framing: centered horizontal trio with generous margins, balanced at 4:3, subtle leaves at outer corners only
Lighting/mood: calm, reassuring, precise, uncluttered
Constraints: no anatomy, no breast image, no symptom diagnosis, no pain scale, no risk color coding, no text, no letters, no numbers, no logos, no watermark, no clinical photo, no copied official image
```

### `nipple-changes.jpg`

```text
Use case: scientific-educational
Asset type: local 4:3 landscape illustration for a breast-awareness reading card
Input images: Image 1 is a style reference only; create a new original composition, do not edit or copy its objects or layout
Primary request: an original non-diagnostic visual about noticing and recording nipple changes, using three airy paper cards with a single water droplet icon, a simple circular form with two gentle directional arrows, and a notebook with a small clock and location marker
Style/medium: delicate hand-painted watercolor on warm ivory paper, thin botanical line art, translucent sage green, dusty lavender, and muted ochre washes, calm and professional
Composition/framing: centered horizontal trio with generous margins, balanced at 4:3, subtle leaves at outer corners only
Lighting/mood: calm, reassuring, precise, uncluttered
Constraints: abstract symbols only, no anatomy, no breast or nipple depiction, no bodily fluid, no red warning color, no diagnosis, no risk coding, no text, no letters, no numbers, no logos, no watermark, no clinical photo, no copied official image
```

### `skin-appearance-changes.jpg`

```text
Use case: scientific-educational
Asset type: local 4:3 landscape illustration for a breast-awareness reading card
Input images: Image 1 is a style reference only; create a new original composition, do not edit or copy its objects or layout
Primary request: an original non-diagnostic visual about observing skin appearance changes, using three airy paper cards with a magnifying glass over a neutral watercolor texture, a soft dotted pattern changing gradually, and a camera-free observation notebook with a boundary outline and clock
Style/medium: delicate hand-painted watercolor on warm ivory paper, thin botanical line art, translucent sage green, dusty lavender, and muted ochre washes, calm and professional
Composition/framing: centered horizontal trio with generous margins, balanced at 4:3, subtle leaves at outer corners only
Lighting/mood: calm, reassuring, precise, uncluttered
Constraints: abstract texture only, no anatomy, no breast or skin lesion depiction, no rash photo, no red warning color, no diagnosis, no risk coding, no text, no letters, no numbers, no logos, no watermark, no clinical photo, no copied official image
```

### `cysts-and-common-wording.jpg`

```text
Use case: scientific-educational
Asset type: local 4:3 landscape illustration for a breast-awareness reading card
Input images: Image 1 is a style reference only; create a new original composition, do not edit or copy its objects or layout
Primary request: an original non-diagnostic visual about cysts and common report wording, using three airy paper cards with several translucent fluid-like circles as an abstract concept, a report page made of blank lines and a magnifying glass, and a question card linked to a clinician conversation bubble
Style/medium: delicate hand-painted watercolor on warm ivory paper, thin botanical line art, translucent sage green, dusty lavender, muted ochre and a very small amount of pale blue, calm and professional
Composition/framing: centered horizontal trio with generous margins, balanced at 4:3, subtle leaves at outer corners only
Lighting/mood: calm, reassuring, precise, uncluttered
Constraints: conceptual abstraction only, no anatomy, no breast image, no tumor or lesion depiction, no diagnostic classification, no red warning color, no text, no letters, no numbers, no logos, no watermark, no clinical photo, no copied official image
```

### `birads-boundaries.jpg`

```text
Use case: scientific-educational
Asset type: local 4:3 landscape illustration for a breast-awareness reading card
Input images: Image 1 is a style reference only; create a new original composition, do not edit or copy its objects or layout
Primary request: an original non-diagnostic visual about the meaning and limits of standardized breast imaging reports, using three airy paper cards with a tidy stack of blank report tags, a radiology image frame represented only by soft abstract waves, and two balanced conversation bubbles with a question mark
Style/medium: delicate hand-painted watercolor on warm ivory paper, thin botanical line art, translucent sage green, dusty lavender, and muted ochre washes, calm and professional
Composition/framing: centered horizontal trio with generous margins, balanced at 4:3, subtle leaves at outer corners only
Lighting/mood: calm, reassuring, precise, uncluttered
Constraints: no BI-RADS word or trademark, no category digits, no anatomy, no breast image, no tumor or lesion depiction, no diagnosis, no risk color coding, no red, no text, no letters, no numbers, no logos, no watermark, no clinical photo, no copied ACR material or official image
```

### `life-stage-changes.jpg`

```text
Use case: scientific-educational
Asset type: local 4:3 landscape illustration for a breast-awareness reading card
Input images: Image 1 is a style reference only; create a new original composition, do not edit or copy its objects or layout
Primary request: an original non-diagnostic visual about breast changes across life stages, using four softly connected botanical circles that suggest a menstrual calendar, pregnancy and lactation as an abstract growing seed and water droplet, and menopause as a changing leaf, ending with an observation notebook
Style/medium: delicate hand-painted watercolor on warm ivory paper, thin botanical line art, translucent sage green, dusty lavender, and muted ochre washes, calm and professional
Composition/framing: gentle left-to-right sequence with generous margins, balanced at 4:3, no people
Lighting/mood: calm, reassuring, precise, inclusive, uncluttered
Constraints: symbolic life-stage concepts only, no anatomy, no breast image, no fetus, no clinical depiction, no diagnosis, no risk color coding, no text, no letters, no numbers, no logos, no watermark, no copied official image
```

### `follow-up-wording.jpg`

```text
Use case: scientific-educational
Asset type: local 4:3 landscape illustration for a breast-awareness reading card
Input images: Image 1 is a style reference only; create a new original composition, do not edit or copy its objects or layout
Primary request: an original non-diagnostic visual about follow-up wording after imaging, using a calm connected path from a blank report card to a calendar card, then to a phone reminder and a clinician conversation bubble with a question mark
Style/medium: delicate hand-painted watercolor on warm ivory paper, thin botanical line art, translucent sage green, dusty lavender, and muted ochre washes, calm and professional
Composition/framing: clear left-to-right flow with four simple stations and generous margins, balanced at 4:3, subtle leaves at outer corners only
Lighting/mood: calm, reassuring, precise, action-oriented, uncluttered
Constraints: no medical result, no anatomy, no breast image, no diagnostic category, no fixed date or frequency, no risk color coding, no red warning color, no text, no letters, no numbers, no logos, no watermark, no clinical photo, no copied official image
```

## TDD 红绿记录

1. RED：先替换 `tests/content/breast-awareness-content.test.js`，加入 16 个稳定 ID、完整分层契约、来源元数据、图片存在/预算/归属、防御性克隆、发现词条完整性和医学安全扫描。
2. 执行 `node --test tests/content/breast-awareness-content.test.js`：7 项中 1 项通过、6 项失败。失败原因与预期一致：原库仅 9 篇、缺少新字段、仍引用非白名单来源、缺少 `ATTRIBUTION.md`、缺少 `getAwarenessArticleById`、旧文案触发食物/激素安全扫描。
3. GREEN：完成 schema、四组内容、来源登记、七张插图和归属说明后，同一命令 7/7 通过。
4. 兼容性红绿：扩展后旧页面测试的 9 篇固定值失败，且初版 42 个发现词条产生 6 批；按已批准范围把断言更新为 16 篇，并把词条收敛为 21 个，保持三批导航。内容与页面聚焦测试最终 22/22 通过。

## 最终命令结果

| 命令 | 结果 |
| --- | --- |
| `node --test tests/content/breast-awareness-content.test.js tests/pages/breast-awareness-page.test.js` | PASS，22/22 |
| `npm test` | PASS，924/924，0 fail |
| `npm run verify` | PASS；31 pages，10 components，24 assets；主包 1,825,101 bytes；`subpackages/breast-awareness` 843,611 bytes；`RESULT=PASS` |
| 内容审计脚本 | 16 篇、4 类、21 发现词条、22 个实际引用来源；原始内容冻结，按 ID 读取为防御性克隆 |
| `git diff --check` | PASS，无输出 |

## 提交与范围

- 提交主题：`feat: expand awareness reading library`。
- 本报告与实现放在同一个 Task 4 提交中；Git 提交对象不能在自身文件内记录自己的最终哈希，最终哈希以 `git log -1` 和父任务回报为准。
- 未修改生产页面、OpenSpec、计划或账本；`project.config.json` 的既有未提交修改未暂存。

## 自审

- 结构：稳定 ID 顺序与 brief 一致；每篇数组非空、`readMinutes` 为 2–15 的整数、至少两个医生问题、appointment/urgent 均存在。
- 兼容：保留原导出和旧首页别名；新 API 拒绝非字符串、未知 ID 与 `__proto__`，每次返回新的深克隆。
- 医学边界：未作个人诊断或高低风险判定；未给统一固定筛查/复查频率；未把 BI-RADS 自动映射为个人诊断；未宣称豆制品致癌、食物调节激素、补品抗癌或保证预防。
- 来源：应用实际使用的来源都可由 `institution/title/year/url/accessedAt/sourceType` 追溯；技术/医学核对未采用营销、论坛或二手摘要。
- 图片：7 张新图逐张目视检查并记录最终 prompt；alt/caption 不含诊断或风险结论；每张 39,482–51,060 bytes，均低于单图预算。
- 分包：`breast-awareness` 为 843,611 bytes，验证脚本通过。

## Concerns

- 医学内容已按公开权威资料核对并通过静态安全扫描，但正式发布前仍建议由具备资质的本地临床/影像专业人员做编辑审阅，尤其确认中国本地转诊用语与机构流程。
- 9 张既有水彩图在仓库历史中没有可恢复的最初生成工具和 prompt；本次没有改动这些图片，`ATTRIBUTION.md` 已将其标为项目既有原创概念重绘资产。若后续面向外部分发需要完整权属链，项目方应补充原始创作记录。

## Fix round 1/5：限定活检与病理表述

- Important finding：`birads-boundaries` 原文“只有病理检查能在需要时确认组织性质”把 NCI 关于活检用于确诊乳腺癌的边界扩大到所有乳腺状况，可能让读者误以为良性囊肿等发现都必须取样。
- 根因与修复：去掉“所有组织性质只能由病理确认”的绝对命题，改为“当影像仍需确认或排除乳腺癌时，医生可能建议活检；是否需要取样应结合完整影像和临床评估决定。”保留进一步评估不等于已经得到诊断的边界。
- 回归覆盖：新增真实内容读取测试，拒绝“只有/仅有病理检查确认组织性质”及“所有组织性质必须/只能病理”等绝对表达，并要求上述限定文案存在。
- TDD RED：`node --test tests/content/breast-awareness-content.test.js` 为 8 项中 7 通过、1 失败；失败准确命中旧句 `/只有病理检查...确认组织性质/`。
- TDD GREEN：同一内容测试 8/8 通过。
- 聚焦兼容：`node --test tests/content/breast-awareness-content.test.js tests/pages/breast-awareness-page.test.js` PASS，23/23。
- 分包验证：`npm run verify` PASS，`RESULT=PASS`；主包 1,825,101 bytes，`subpackages/breast-awareness` 843,678 bytes。
- 差异检查：`git diff --check` PASS，无输出。
- 提交主题：`fix: narrow awareness biopsy wording`；本轮创建独立后续提交，不改写 `18b24a0`，最终哈希以 `git log -1` 和父任务回报为准。
- 范围确认：只修改该段医学文案、对应内容测试与本报告；按复核要求未处理 NCI 标题精确性、`accessedAt/sourceType` 测试或 640×480 尺寸测试。
