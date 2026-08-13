# 体重录入页内嵌趋势验证报告（2026-08-13）

## Revision

- 验证目标：`35997905afaa99227637253a0451003092374513`（短哈希 `3599790`）
- 分支：`codex/awareness-date-picker`
- 自动化命令工作树：`/Users/xietian/Documents/protection/canoe/.worktrees/main-preview`，执行时 HEAD 为 `3599790`
- 模拟器复验副本：由 `git archive 3599790` 导出的隔离目录；运行前复现相同 `project.config.json` SHA-256。共享工作树随后被其他并行任务推进到更新 HEAD，未把那些 revision 的截图归入本报告。
- OpenSpec 变更：`embed-weight-trend-in-record-page`
- Task 5 没有改动产品代码，没有上传、推送、合并或修改版本号。本报告的验证时间跨过本地午夜；模拟器复验发生在 2026-08-14，但报告文件名沿用 brief 指定的 2026-08-13。
- `project.config.json` 是进入 Task 5 前已存在的用户改动，仅缺少文件末尾换行。验证前后 SHA-256 均为 `08434f411e24565dea6ca969790958431208c890f51f1393cb4b6bd80457422a`，保持未暂存且不进入本次提交。

## Automated verification

以下命令均在上述精确工作树执行并退出 `0`：

```text
npm run build:sharing
PASS；随后 git status --short 仍仅显示原有的 project.config.json 修改，生成产物与来源一致。

node --test tests/domain/wellness-trend.test.js tests/services/wellness-chart-canvas.test.js tests/pages/wellness-record-page.test.js tests/pages/wellness-trends-page.test.js tests/static/safety-boundaries.test.js tests/static/global-font-size-page-coverage.test.js tests/static/page-sharing-coverage.test.js
97/97 PASS，0 fail，0 skipped，0 todo。

npm test
1060/1060 PASS，0 fail，0 skipped，0 todo。

openspec validate embed-weight-trend-in-record-page --strict
Change 'embed-weight-trend-in-record-page' is valid

npm run verify
RESULT=PASS；pages=33，components=10，assets=24。

git diff --check
PASS（无输出）。
```

聚焦测试覆盖七日窗口、kg/斤标签、缺失日断线、选中日期、Canvas 选择/失败、记录页加载与并发、创建与同日更新后刷新、趋势页回归、分享隐私、安全边界和 3×2 字号/宽度静态契约。全量 Node 套件为本次验证的完整回归证据。

## Package bytes

校验器预算为：主包不超过 `1,879,244` 字节（1.8 MiB 再保留 8 KiB），每个分包不超过 `1,887,436` 字节，总包不超过 `20,971,520` 字节。

| Package | Actual bytes | Budget margin |
| --- | ---: | ---: |
| main | 1,868,148 | 11,096 |
| subpackages/breast-awareness | 857,381 | 1,030,055 |
| subpackages/science-check-waiting | 1,303,421 | 584,015 |
| subpackages/science-diagnosis-understanding | 1,138,997 | 748,439 |
| subpackages/science-follow-up-life | 3,282 | 1,884,154 |
| subpackages/science-long-term-recovery | 3,286 | 1,884,150 |
| subpackages/science-preoperative-treatment | 801,445 | 1,085,991 |
| subpackages/science-radio-chemo-adjuvant | 1,473,585 | 413,851 |
| subpackages/science-surgery-recovery | 1,415,928 | 471,508 |
| subpackages/science-treatment-planning | 1,448,851 | 438,585 |
| subpackages/wellness | 147,933 | 1,739,503 |
| total | 10,462,257 | 10,509,263 |

所有单包和总包均在预算内。

## WeChat Developer Tools

使用已安装的官方微信开发者工具 CLI 打开 `3599790` 的精确源码，未调用 `preview`、`auto-preview` 或 `upload`：

```text
'/Applications/wechatwebdevtools.app/Contents/MacOS/cli' open \
  --project '<git archive 3599790 的隔离目录>' \
  --disable-gpu --lang zh

exit 0
- 初始化
✔ IDE 已启动，HTTP 服务地址 http://127.0.0.1:45648
- 准备中
✔ open
```

- 工具版本：`2.01.2510290`，build `4240.111`。
- 官方 `miniprogram-automator@0.12.1` 通过 CLI `auto --trust-project` 连接该隔离项目。
- 模拟器：`iPhone 12/13 (Pro)`，屏幕 `390×844`，窗口宽 `390`，pixel ratio `3`，基础库 `3.17.0`，微信 `8.0.5`。
- automator 成功进入 `subpackages/wellness/pages/record/record?type=weight`，加载真实页面并执行存储、页面方法、Canvas 选择和截图。最终运行捕获到 `0` 个 error console event、`0` 个 runtime exception；仅有 API 弃用和性能类 warning。
- 这证明 `3599790` 的精确源码（连同用户 `project.config.json` 换行状态）可由官方工具加载、编译并运行目标分包页面；没有观察到页面注册、WXML、WXSS 或运行时编译错误。

## Observed scenarios

以下为 390 px 模拟器的真实运行时观察。截图保存在本机临时证据目录 `/tmp/canoe-inline-weight-evidence/`，没有加入产品提交。

| Scenario | Runtime evidence | Result |
| --- | --- | --- |
| Empty state | 清空体重与偏好存储后重新进入；`weightTrendState=empty`，空态元素 1 个，七行均为“未记录”。截图 `390-standard-empty.png`。 | PASS |
| kg save | 输入 `62.5` kg；保存返回 `ok=true`，存储新增唯一 `wgt_20260814`，趋势末行 `62.5 kg`，选中日期 `2026-08-14`，Canvas 节点 1 个。 | PASS（数据/状态） |
| Same-date update | 同日改为 `63.0` kg；保存返回 `ok=true`，存储仍为 1 条且同一 record ID，趋势末行更新为 `63.0 kg`。 | PASS |
| 斤 conversion | 切换为 `jin`；偏好落盘为 `jin`，趋势同一记录显示 `126.0 斤`，输入换算文案为 `约 31.5 kg`。截图 `390-standard-jin.png`。 | PASS |
| Historical backfill | 选择 `2026-08-13`，输入 `122.0` 斤；保存为 `61` kg，存储包含 `2026-08-13` 与 `2026-08-14` 两天，七日窗口截至历史日期且高亮 `2026-08-13`。 | PASS |
| Canvas failure | 在真实页面运行时移除 Canvas 条件后调用绘制；返回 `CHART_UNAVAILABLE`，保留七行明细并显示“图形暂时没有显示，下面的记录明细仍可查看。”，`canRetryWeightTrend=true`。 | PASS（受控注入） |
| Retry | 调用页面“重试趋势”处理器；重新读取七日数据，恢复 `weightTrendState=ready`、Canvas 节点 1 个并清除 notice/retry。 | PASS（状态恢复） |
| Font sizes at 390 px | standard、large、extra-large 均经全局字号处理器写入，根类依次为 `font-size--standard/large/extra-large`，每档保留七行明细；对应 top/trend 截图中按钮和文字可读，未观察到横向截断。 | PASS at 390 px |

截图人工复核还发现：在 kg/斤保存及重试后的截图中，Canvas 占位区域可见，但折线、点、参考线和日期标签没有在截图像素中显现。代码路径返回成功、Canvas 节点存在，且没有 runtime exception，但这些证据不足以宣称图形视觉渲染通过，因此该项记录为下方顾虑而不是 PASS。

## Unverified items

- 在报告完成后的提交前安全复验中，共享分支已经由其他并行任务推进到 `c469920` 并带有新的 science library 工作树改动；brief 的聚焦命令在该后续树上为 96/97，失败项是 `npm run verify` 报主包 `1,895,009` 字节超过 `1,879,244` 字节预算。命令链因此停止，没有在该后续树上继续 `npm test`。这不改变 `3599790` 的 97/97、1060/1060 和包预算通过证据，但意味着共享分支当前 tip 不能宣称 release-ready；Task 5 未修改或暂存这些并行文件，也未越权修复。
- 320 px 模拟器矩阵未完成。官方 automator API 没有暴露设备尺寸切换；尝试转用 `computer-use` 时当前会话没有该技能所要求的 `node_repl` 能力。没有以 390 px 或静态媒体查询测试替代 320 px 的实际观察。
- 由于 390 px 截图里的 Canvas 图形看起来为空白，水彩面积、叶芽点、参考线、日期标签与静态选中高亮的实际可见性未验证通过；需要在开发者工具 UI 或真机进一步定位是截图捕获限制还是实际渲染问题。
- Canvas 失败通过运行时受控移除 Canvas 条件触发，不等同于真实设备 GPU/Canvas 故障。
- 未做 iOS/Android 真机验收，也未上传体验版。
- 因 320 px 和 Canvas 实际可见性仍缺少证据，OpenSpec `5.2` 保持未勾选；`5.1` 有完整自动化证据，`5.3` 仅记录本次报告、差异审查与 scoped commit 的实际完成状态。
