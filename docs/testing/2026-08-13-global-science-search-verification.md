# 全局科普资料库与本机语义检索验证报告（最终复验：2026-08-19）

## 2026-08-19 最终复验补充

- 最终验证目标：`413886c52765394e8c7ce3d18bebb5c495157b39`，分支 `codex/awareness-date-picker`。
- 五个生成器连续运行两轮后，完整 `miniprogram` 目录逐文件字节一致，`BYTE_IDENTITY=PASS`。
- `npm test`：1195/1195 PASS；`npm run verify`：`RESULT=PASS`；OpenSpec strict 与 `git diff --check` 均通过。
- 发布校验器统计：35 个页面，主包 1,851,301 B，资料库分包 1,029,151 B，总包 11,483,477 B；90 篇检索文档、190 个稳定小节。主包距离 1.8 MiB 硬上限仍有约 36 KiB，且满足额外 8 KiB 预留要求。
- 独立终审已完成并给出 `APPROVED`，0 Critical / 0 Important / 0 Minor。终审覆盖检索得分与短词匹配、查询隐私、主包/分包依赖、三类文章锚点、减少动态冷启动竞态、血管通路医学安全门禁和测试证据。
- 血管通路正文增加三篇审核文本 SHA-256 快照；任何可见医疗正文变化都会要求显式更新审核快照。现有三篇正文逐篇扫描均为 0 违规。
- 最新微信开发者工具 CLI 预览退出 0，使用 AppID `wxb5e471c1eba2d869`。二维码 `/tmp/canoe-science-search-release-413886c/preview.png` 为 46,550 B，元数据 `/tmp/canoe-science-search-release-413886c/preview.json` 为 1,260 B；CLI 包表为总包 11,369,834 B、主包 1,767,823 B、资料库分包 1,039,996 B。
- 官方 automator 在最新代码上可启动 iPhone 12/13 (Pro)、基础库 3.16.2、微信 8.0.5 的开发者工具会话，监听到 0 个运行时异常；但本轮从旅程页点击资料库入口的重复自动化操作超时，因此不把它记录成完整入口验收。2026-08-14 已有成功到达资料库搜索页且旧模块异常未复现的烟测证据仍保留在下文。
- `project.config.json` 的用户本地换行差异仍保持未暂存、未提交；本轮没有上传开发版本、推送、合并、提审或发布。

以下 2026-08-14 记录作为首次运行时阻断与修复的历史证据保留；最终测试数、包体和复审结论以上述补充为准。

## 验证对象与边界

- 验证目标：`35be4d723d3f799d164e878b842621e4d5f2eac3`（短哈希 `35be4d7`），分支 `codex/awareness-date-picker`。
- OpenSpec 变更：`add-global-science-semantic-search`；运行时版本：`1.5.0`。
- 工作树：`/Users/xietian/Documents/protection/canoe/.worktrees/main-preview`。
- 进入验证前已存在的 `project.config.json` 末尾换行差异始终保持未暂存，本次文档提交不包含该文件。
- 本轮只执行确定性构建、自动化、源码审计、微信开发者工具 CLI 打开/预览和有限运行时烟测；未上传开发版本、未推送、未合并、未提交审核或发布。

## 已发现并修复的微信运行时阻断

首次 Task 9 验证在微信模拟器中发现 `require('../../content')` 被解析为不存在的 `subpackages/science-library/content.js`，资料库分包因此无法加载。后续修复把导入改为显式的 `../../content/index`，并新增微信文件语义与上传根目录边界回归测试；修复提交为 `e0c8ff8`，测试加固提交为 `35be4d7`。

本报告下述 CLI、automator、全量测试和包体数据均在 `35be4d7` 上重新采集。新的运行时烟测已到达资料库搜索页，全程监听到 0 个 `App.exceptionThrown`，旧的 `content.js is not defined` / `require args is '../../content'` 异常没有再次出现。该阻断结论更新为“已发现并修复”，但不把有限烟测扩大解释为完整模拟器或真机验收。

## 确定性生成

按以下顺序完整运行五个生成器两轮：

```text
npm run build:sharing
npm run build:companion
npm run build:journey
npm run build:record
npm run build:science-search
```

第一轮后复制完整 `miniprogram` 目录，第二轮后用递归逐文件比较；结果为 `BYTE_IDENTITY=PASS`。两轮后 `git status --short` 均只显示原有 `M project.config.json`，说明五个权威生成器没有产生未提交漂移。`git diff --check` 退出 0。

## 自动化与发布门禁

以下证据均为 2026-08-14 在验证目标上重新运行：

| 命令 | 结果 |
| --- | --- |
| `npm test` | 1156/1156 PASS，0 fail，0 skipped，0 todo |
| `npm run verify` | `RESULT=PASS` |
| `openspec validate add-global-science-semantic-search --strict` | `Change 'add-global-science-semantic-search' is valid` |
| `git diff --check` | PASS（无输出） |
| 科普搜索、隐私、页面、分享、包依赖、医学安全与微信模块解析聚焦命令 | 115/115 PASS，0 fail |

发布校验器统计：

| 指标 | 实际值 | 预算/契约 |
| --- | ---: | ---: |
| 注册页面 | 35 | 精确清单 |
| 主包 | 1,845,890 B | 比 1.8 MiB 上限少 41,546 B；扣除 8 KiB 预留后仍有 33,354 B |
| `subpackages/science-library` | 1,020,670 B | 比 1.8 MiB 上限少 866,766 B |
| 总包 | 11,465,808 B | 比 20 MiB 上限少 9,505,712 B |
| 既有公开文章 | 77 | 精确 |
| 新资料库文章 | 13 | 精确 |
| 检索文档 | 90 | 精确 |
| 可检索小节 | 190 | 从内容权威推导并与生成索引一致 |

全部 11 个分包均低于 1.8 MiB；依赖边界测试确认主包不导入分包，分包之间无代码级交叉依赖。新增微信模块解析扫描同时确认所有上传 JavaScript 的相对导入都解析为上传根目录内的显式文件。

## 五个固定医学问法

直接以检查入包的 `SEARCH_INDEX` 和运行时 `searchScienceIndex` / `resolveScienceSearchTarget` 执行，记录第一命中：

| 问法 | 审核文章 | 审核小节 | 医学边界 |
| --- | --- | --- | --- |
| `HER-2 2+` | `her2-ihc-ish-results` | `testing-path` | 解释 IHC/ISH 检测衔接，不选择治疗或治疗资格 |
| `胸口的港和手臂上的管` | `port-picc-cvc-comparison` | `daily-life-comparison` | 比较日常维度，不代替用户选择通路 |
| `三阴是不是没药了` | `triple-negative-common-questions` | `available-conversations` | 说明可与团队讨论的类别，不挑选个人方案 |
| `发烧了能不能继续化疗` | `fever-infection-neutropenia` | `follow-hospital-thresholds` | 明确以医院说明为准，不生成统一体温阈值或决定当天治疗 |
| `手麻脚麻` | `peripheral-neuropathy-safety` | `daily-safety` | 提供观察与日常安全信息，不作诊断或治疗决定 |

五个目标均为固定公开文档和稳定小节。结果对象只返回审核文章元数据、摘要、得分和允许路由，没有按查询生成诊断、风险等级、器械选择、治疗决定或自创紧急阈值。

## 查询隐私审计

- 聚焦测试覆盖：生成索引不含用户、历史、宠物、私密记录或时间戳字段；投影器不读取私有属性；查询运行不调用存储、网络、云、分析、日志或宠物上下文。
- 两个外层入口只把当前页 `scienceQuery` 作为易失页面状态，通过成功导航返回的 `EventChannel` 发送一次；导航 URL 恒为 `/subpackages/science-library/pages/search/search`，没有查询参数。
- 搜索页分享固定为中性资料库身份；文章分享只含验证过的公开 `articleId`，不含查询词或小节查询。
- 源码与测试审计未在搜索运行时发现 `setStorage*`、`getStorage*`、网络、云、analytics、`console.*` 或小舟上下文接收查询。

## 微信开发者工具 CLI 与运行时烟测

实际安装路径：`/Applications/wechatwebdevtools.app/Contents/MacOS/cli`。

```text
cli open --project "$PWD" --disable-gpu --lang zh
exit 0；✔ IDE 已启动；✔ open

cli preview --project "$PWD" --qr-format image \
  --qr-output /tmp/canoe-science-search-rerun-preview/preview.png \
  --info-output /tmp/canoe-science-search-rerun-preview/preview.json --lang zh
exit 0；使用 AppID wxb5e471c1eba2d869；✔ preview
```

新预览输出实际存在：`preview.png` 为 47,120 B，`preview.json` 为 1,260 B。CLI 预览包表：

| Package | Bytes |
| --- | ---: |
| TOTAL | 11,328,470 |
| main | 1,763,477 |
| breast-awareness | 847,008 |
| science-check-waiting | 1,303,112 |
| science-diagnosis-understanding | 1,138,708 |
| science-follow-up-life | 2,975 |
| science-library | 1,006,270 |
| science-long-term-recovery | 2,987 |
| science-preoperative-treatment | 801,154 |
| science-radio-chemo-adjuvant | 1,473,290 |
| science-surgery-recovery | 1,415,625 |
| science-treatment-planning | 1,448,552 |
| wellness | 125,312 |

使用官方 `miniprogram-automator@0.12.1` 建立新的协议会话并监听 `App.exceptionThrown`。实际环境为 iPhone 12/13 (Pro)、390×753、pixel ratio 3、基础库 3.16.2、微信 8.0.5、`platform=devtools`。烟测执行：

1. `reLaunch` 到 `pages/journey/journey`，确认当前路径；
2. 由运行时调用 `wx.navigateTo` 打开 `/subpackages/science-library/pages/search/search`；
3. 再次读取当前路径为 `subpackages/science-library/pages/search/search`；
4. 保存运行时截图 `/tmp/canoe-science-search-rerun-preview/search-runtime.png`（128,363 B）。

截图实际显示标题“科学资料库”、三档文字大小、搜索控件、三个示例问题和主题浏览区域。该会话 `APP_EXCEPTION_COUNT=0`，`OLD_MODULE_EXCEPTION_PRESENT=false`，证明首次 Task 9 发现的目录导入阻断在当前目标上没有复现。

## 已执行与仍需人工完成的范围

本轮实际观察仅覆盖：官方 CLI 打开/预览、旅程路由、资料库搜索页路由、页面标题和首屏控件，以及旧模块异常的缺席。已有 Node 页面/静态契约另外覆盖双外层入口、五个问法、八主题顺序、无结果与重试、阶段/日常关注/资料库三类安全锚点、无效锚点回到文章顶部、中性分享和 `standard` / `large` / `extra-large` × regular/narrow 布局矩阵；这些仍属于控制器和静态契约证据，不替代完整可见交互。

以下保持未完成：

- 模拟器中分别从阶段页和日常关注页手动输入并点击进入资料库；
- 模拟器中逐项操作五个固定问法、八个主题和无结果恢复；
- 模拟器中实际打开阶段、日常关注和新资料库三类文章锚点，并观察无效锚点顶部降级；
- 模拟器中检查分享面板最终载荷；
- 六组字号/宽度组合的逐屏视觉检查与常规宽度截图；
- 微信开发者工具“代码质量”面板人工检查；
- iOS/Android 真机编译与完整交互验收；
- 独立整分支代码/规格审查已在最终修复后完成并通过；OpenSpec 8.4 已据实勾选。

## 结论

在目标 `35be4d7` 上，确定性生成、1156 项全量测试、发布校验、OpenSpec 严格校验、隐私/医学固定问法审计、微信开发者工具 CLI 预览和有限运行时烟测均有本轮新鲜证据。首次 Task 9 发现的 `content.js` 目录导入阻断已经修复，资料库搜索页可由微信模拟器加载且未触发运行时异常。

当前仍不能把这些证据表述为完整发布验收：完整模拟器交互矩阵、代码质量面板和 iOS/Android 真机尚未执行。独立全分支审查已经通过；分支仍未上传、未合并、未推送、未提审或发布。
