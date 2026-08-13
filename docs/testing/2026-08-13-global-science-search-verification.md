# 全局科普资料库与本机语义检索验证报告（2026-08-14）

## 验证对象与边界

- 验证目标：`baa056c01c275f6cb4dab8a0115b9bd0c049ba73`（短哈希 `baa056c`），分支 `codex/awareness-date-picker`。
- OpenSpec 变更：`add-global-science-semantic-search`；运行时版本：`1.5.0`。
- 工作树：`/Users/xietian/Documents/protection/canoe/.worktrees/main-preview`。
- 进入验证前已存在的 `project.config.json` 末尾换行差异始终保持未暂存，本次文档提交不包含该文件。
- 本轮只执行构建、自动化、源码审计、CLI 打开/预览和证据整理；未上传开发版本、未推送、未合并、未提交审核或发布。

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

以下证据均为 2026-08-14 在目标工作树重新运行：

| 命令 | 结果 |
| --- | --- |
| `npm test` | 1154/1154 PASS，0 fail，0 skipped，0 todo |
| `npm run verify` | `RESULT=PASS` |
| `openspec validate add-global-science-semantic-search --strict` | `Change 'add-global-science-semantic-search' is valid` |
| `git diff --check` | PASS（无输出） |
| 科普隐私/页面聚焦命令 | 85/85 PASS，0 fail |

发布校验器统计：

| 指标 | 实际值 | 预算/契约 |
| --- | ---: | ---: |
| 注册页面 | 35 | 精确清单 |
| 主包 | 1,845,890 B | 比 1.8 MiB 上限少 41,546 B；扣除 8 KiB 预留后仍有 33,354 B |
| `subpackages/science-library` | 1,020,664 B | 比 1.8 MiB 上限少 866,772 B |
| 总包 | 11,465,802 B | 比 20 MiB 上限少 9,505,718 B |
| 既有公开文章 | 77 | 精确 |
| 新资料库文章 | 13 | 精确 |
| 检索文档 | 90 | 精确 |
| 可检索小节 | 190 | 从内容权威推导并与生成索引一致 |

全部 11 个分包均低于 1.8 MiB；依赖边界测试确认主包不导入分包，分包之间无代码级交叉依赖。

## 五个固定医学问法

直接以检查入包的 `SEARCH_INDEX` 和运行时 `searchScienceIndex`/`resolveScienceSearchTarget` 执行，记录第一命中：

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
- 源码文字审计没有在搜索运行时发现 `setStorage*`、`getStorage*`、`request`、`cloud`、analytics 或 `console.*` 查询使用。日常关注页和旅程页自身既有宠物读取逻辑未接收或序列化科普查询。

## 微信开发者工具 CLI

实际安装路径与计划一致：`/Applications/wechatwebdevtools.app/Contents/MacOS/cli`。

```text
cli open --project "$PWD" --disable-gpu --lang zh
exit 0；✔ IDE 已启动；✔ open

cli preview --project "$PWD" --qr-format image \
  --qr-output /tmp/canoe-science-search-preview/preview.png \
  --info-output /tmp/canoe-science-search-preview/preview.json --lang zh
exit 0；使用 AppID wxb5e471c1eba2d869；✔ preview
```

预览输出文件实际存在：`preview.png` 为 47,895 B，`preview.json` 为 1,259 B。CLI 预览包表：

| Package | Bytes |
| --- | ---: |
| TOTAL | 11,288,183 |
| main | 1,763,477 |
| breast-awareness | 847,008 |
| science-check-waiting | 1,303,112 |
| science-diagnosis-understanding | 1,138,708 |
| science-follow-up-life | 2,975 |
| science-library | 965,983 |
| science-long-term-recovery | 2,987 |
| science-preoperative-treatment | 801,154 |
| science-radio-chemo-adjuvant | 1,473,290 |
| science-surgery-recovery | 1,415,625 |
| science-treatment-planning | 1,448,552 |
| wellness | 125,312 |

`open` 与 `preview` 的退出码、预览元数据和二维码证明注册项目能由官方 CLI 生成预览包；但官方 `miniprogram-automator@0.12.1` 在 390 px 模拟器实际打开资料库分包时发现运行时加载异常，因此不能把 CLI 预览成功解释为该页面已可运行。

### 模拟器运行时阻断

官方 CLI `auto --trust-project` 成功连接项目，automator 实际环境为 iPhone 12/13 (Pro)、390×753、pixel ratio 3、基础库 3.16.2、微信 8.0.5。随后从已加载的旅程页导航到 `/subpackages/science-library/pages/search/search`，原生导航返回 `navigateTo:ok`，但分包加载立即抛出：

```text
module 'subpackages/science-library/content.js' is not defined,
require args is '../../content'
```

堆栈定位到 `subpackages/science-library/pages/article/article.js:7`。源码使用 `require('../../content')`，实际权威文件是目录下的 `content/index.js`；当前微信运行时没有像 Node 一样把目录导入解析到 `index.js`。因此资料库分包在模拟器中存在真实运行时阻断，五个问法、八个主题、锚点和分享均无法继续做真实页面观察。Node 单元测试与 CLI preview 没有暴露这一 Mini Program 模块解析差异。

本 Task 9 受限于只提交验证/OpenSpec 文档，没有修改产品代码。该问题必须先由后续修复任务建立微信运行时导入回归测试并改为显式可解析模块路径，再重新执行本节全部模拟器场景；OpenSpec 8.5 保持未勾选。

## 可用自动化覆盖与未执行项

已有 Node 页面/静态契约覆盖：双外层入口、五个问法、八主题顺序、无结果与重试、阶段/日常关注/资料库三类安全锚点、无效锚点回到文章顶部、中性分享，以及 `standard`/`large`/`extra-large` × regular/narrow 布局矩阵。上述为控制器和静态渲染契约证据。

以下由于上述分包模块加载异常而无法完成，因此保持未执行，不以静态测试或 CLI 预览替代：

- 在模拟器中逐项点击双入口、五个问法、八主题、无结果恢复和三类文章锚点；
- 模拟器中实际观察无效锚点的顶部降级和分享面板的最终载荷；
- 六组字号/宽度组合的逐屏视觉检查；
- iOS/Android 真机编译与交互验收；
- 开发者工具“代码质量”面板的人工阻断项检查；
- 独立整分支代码/规格审查由根任务另行分派，本报告不自审并不提前勾选该项；审查必须包含上述 `require('../../content')` 微信运行时解析问题。

## 结论

确定性生成、1154 项全量测试、发布校验、OpenSpec 严格校验、隐私/医学固定问法审计和微信开发者工具 CLI 预览打包均已有新鲜通过证据。但是，资料库分包在真实 DevTools 模拟器运行时因目录导入无法解析而阻断，当前 revision 不能宣称资料库可运行或可以发布。分支没有上传、合并、推送、提审或发布；修复分包导入并重跑模拟器、真机、代码质量面板和独立最终审查仍是明确门禁。
