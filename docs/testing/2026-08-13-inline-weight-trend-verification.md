# 体重录入页内嵌趋势验证报告（2026-08-13）

## Revision

- 验证目标：`35997905afaa99227637253a0451003092374513`（短哈希 `3599790`）
- 分支：`codex/awareness-date-picker`
- 自动化命令工作树：`/Users/xietian/Documents/protection/canoe/.worktrees/main-preview`，执行时 HEAD 为 `3599790`
- 模拟器复验副本：由 `git archive 3599790` 导出的隔离目录；运行前复现相同 `project.config.json` SHA-256。共享工作树随后被其他并行任务推进到更新 HEAD，未把那些 revision 的截图归入本报告。
- 320 px 补充复验：在现有 `main-preview` 工作树 HEAD `7243c0534fe85792e0e96acb92d3a0eef10437f4` 上运行；`git diff --exit-code 3599790 --` 对 wellness/体重趋势产品源码和聚焦测试返回 `0`，即目标功能与 `3599790` 相同，后续 HEAD 差异属于无关 science 工作。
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
- 320 px 补充复验通过项目专属 DevTools toolbar 存储完成：`hash_key_map_2.json` 唯一把 `toolbar_/Users/xietian/Documents/protection/canoe/.worktrees/main-preview` 映射到 `localstorage_91e7c14b6c4d8eedfbe8f6d9ff1b3dc2.json`。关闭项目后备份该文件，把 `device.current` 从 `7` 临时改为 `0` 并同步 `deviceInfo` 为列表中的 iPhone 5；脚本用 `EXIT/HUP/INT/TERM` trap 保证恢复。
- 320 px 运行时 `systemInfo` 真实返回 `iPhone 5`、屏幕 `320×568`、窗口宽 `320`、pixel ratio `2`、基础库 `3.16.2`、微信 `8.0.5`。运行后 toolbar 文件 SHA-256 恢复为原值 `5781a7facd2841f64e94c2904d08404814e47b99fa9c3123282c196b3a96e10e`，设备恢复为 index `7` / iPhone 12/13 Pro / `390` px；仓库 `project.config.json` 未被该过程写入且仍未暂存。

## Observed scenarios

以下为 390 px 模拟器的真实运行时观察。截图保存在本机临时证据目录 `/tmp/canoe-inline-weight-evidence/`，没有加入产品提交。

| Scenario | Runtime evidence | Result |
| --- | --- | --- |
| Empty state | 清空体重与偏好存储后重新进入；`weightTrendState=empty`，空态元素 1 个，七行均为“未记录”。截图 `390-standard-empty.png`。 | PASS |
| kg save | 输入 `62.5` kg；保存返回 `ok=true`，存储新增唯一 `wgt_20260814`，趋势末行 `62.5 kg`，选中日期 `2026-08-14`，Canvas 节点 1 个。 | PASS（数据/状态） |
| Same-date update | 同日改为 `63.0` kg；保存返回 `ok=true`，存储仍为 1 条且同一 record ID，趋势末行更新为 `63.0 kg`。 | PASS |
| 斤 conversion | 切换为 `jin`；偏好落盘为 `jin`，趋势同一记录显示 `126.0 斤`，输入换算文案为 `约 31.5 kg`。截图 `390-standard-jin.png`。 | PASS |
| Historical backfill | 选择 `2026-08-13`，输入 `122.0` 斤；保存为 `61` kg，存储包含 `2026-08-13` 与 `2026-08-14` 两天，七日窗口截至历史日期且高亮 `2026-08-13`。 | PASS |
| Canvas failure | 在真实页面运行时把 `weightTrendState` 受控切到 `empty`，使 Canvas 条件节点不存在后直接调用绘制；返回 `CHART_UNAVAILABLE`，页面 data 中保留七行明细、notice 文案和 `canRetryWeightTrend=true`。320 px 复验中 notice 与 retry 均各有 1 个节点，矩形分别为 `left=22,right=298,top=414,bottom=427` 与 `left=22,right=298,top=435,bottom=472`，并在 `320-canvas-fallback-visible.png` 中实际可见。 | PASS（受控失败；非真实 GPU 故障） |
| Retry | 调用页面“重试趋势”处理器；重新读取七日数据，恢复 `weightTrendState=ready`、Canvas 节点 1 个并清除 notice/retry。 | PASS（状态恢复；非真实 GPU 故障恢复） |
| Font sizes at 390 px | standard、large、extra-large 均经全局字号处理器写入，根类依次为 `font-size--standard/large/extra-large`，每档保留七行明细；对应 top/trend 截图中按钮和文字可读，未观察到横向截断。 | PASS at 390 px |

截图人工复核发现：在 kg/斤保存及重试后的官方 automator 截图中，Canvas 占位区域可见，但折线、点、参考线和日期标签没有进入截图像素。随后在现有 `main-preview` 工作树 HEAD `211d7a3`（仅带无关 science 文件并发改动；体重相关产品文件与 `3599790` 一致）做了补充诊断：

- `getImageData(0, 0, 336, 135)` 在页面稳定态读到 `4,715` 个非透明像素，alpha 总和 `468,600`，FNV-1a 哈希 `d180f5f1`，边界覆盖 `(0,13)` 到 `(335,131)`；这证明实际 2D Canvas 缓冲区不是空白。
- 运行时临时拦截 `drawInlineWeightTrend` 成功绘制后的精确 patch `{ weightTrendNotice: '', canRetryWeightTrend: false }`，在应用该 `setData` 前后立即读回：非透明像素数、alpha 总和和哈希全部保持 `4,715 / 468,600 / d180f5f1`。因此 post-draw `setData` 没有擦除真实 Canvas。
- 调用官方 automator `App.captureScreenshot` 前后读回仍完全一致。再向 Canvas 临时画入 `36×36` 红色探针后，读回变为 `5,939 / 789,900 / 4813de61`，但对应 `red-probe.png` 仍没有显示红块；截图后读回也保持不变。对照证明空白 PNG 来自 DevTools/automator 截图采集没有合成 2D Canvas 图层，而不是产品绘制失败或后续状态更新清空。
- 诊断运行捕获 `0` 个 error console event、`0` 个 runtime exception；证据截图为 `/tmp/canoe-inline-weight-canvas-diagnostic/product-draw.png` 与 `red-probe.png`。诊断只在运行时读回/注入探针，没有修改产品文件。

因此可排除本次怀疑的产品清屏 bug，并把“截图空白”归因为截图采集限制；但由于截图本身无法作为 Canvas 合成后的视觉证据，图形在真实开发者工具 UI/真机上的最终肉眼效果仍不据此宣称 PASS。

### 320 px simulator matrix

320 px 证据保存在 `/tmp/canoe-inline-weight-320-evidence/`，运行捕获 `0` 个 error console event、`0` 个 runtime exception。

| Scenario | Runtime and visual evidence | Result |
| --- | --- | --- |
| Empty state | 清空体重/偏好后 `weightTrendState=empty`，空态节点 1 个、明细 7 行；`320-standard-empty-top.png` 与 `320-standard-empty-bottom.png` 中完整显示输入、操作、空态与七行明细。 | PASS |
| kg save | 输入 `62.5` kg，保存返回 `ok=true`，唯一记录为 `wgt_20260814`，趋势末行 `62.5 kg`，Canvas 节点 1 个。 | PASS（数据/状态） |
| Same-date update | 同日改为 `63.0` kg，存储仍为 1 条、record ID 不变、趋势末行更新为 `63.0 kg`。 | PASS |
| 斤 conversion | 切换为 `jin` 后偏好落盘，趋势显示 `126.0 斤`，输入换算显示 `约 31.5 kg`。 | PASS |
| Historical backfill | 选择 `2026-08-13` 并保存 `122.0` 斤，存为 `61` kg；存储同时包含 `2026-08-13` 和 `2026-08-14`，趋势截至并高亮历史日期。 | PASS |
| Canvas fallback/retry | 受控移除 Canvas 条件后返回 `CHART_UNAVAILABLE`；七行明细、notice 和“重试趋势”在 `320-canvas-fallback-visible.png` 中可见且均位于 320 px 视口内。调用 retry 后恢复 ready、Canvas 节点 1 个并清除 notice/retry。 | PASS（受控失败） |
| Three font sizes | standard、large、extra-large 的根类与偏好真实切换；每档 7 行明细，顶部/底部截图均可读。几何检查覆盖页面、录入卡、输入、单位按钮、操作按钮、趋势卡/标题/明细/行，所有盒子均满足 `left >= 0` 且 `right <= 320`；extra-large 趋势标题换为两行但没有截断。 | PASS at 320 px |

## Unverified items

- 在报告完成后的提交前安全复验中，共享分支已经由其他并行任务推进到 `c469920` 并带有新的 science library 工作树改动；brief 的聚焦命令在该后续树上为 96/97，失败项是 `npm run verify` 报主包 `1,895,009` 字节超过 `1,879,244` 字节预算。命令链因此停止，没有在该后续树上继续 `npm test`。这不改变 `3599790` 的 97/97、1060/1060 和包预算通过证据，但意味着共享分支当前 tip 不能宣称 release-ready；Task 5 未修改或暂存这些并行文件，也未越权修复。
- 运行时像素读回已证明 Canvas 被绘制且未被 post-draw `setData`/截图擦除，红色探针对照也证明空白 PNG 是官方截图采集限制；但水彩面积、叶芽点、参考线、日期标签与选中高亮在开发者工具 UI/真机上的实际合成视觉仍未由可用工具观察。
- Canvas 失败行只证明受控的 state/data fallback 与 retry 路径，不等同于真实设备 GPU/Canvas 故障；320 px 的 notice/retry 可见性已经截图确认。
- 未做 iOS/Android 真机验收，也未上传体验版。
- OpenSpec `5.2` 基于 390/320 px 的真实 simulator 功能矩阵、Canvas 像素读回、320 px 可见 fallback/retry 和三档字号几何/截图证据勾选；这不扩大为对真机或 DevTools 截图未能合成的 Canvas 最终视觉效果作 PASS 声明。`5.1` 有完整自动化证据，`5.3` 仅记录本次报告、差异审查与 scoped commit 的实际完成状态。
