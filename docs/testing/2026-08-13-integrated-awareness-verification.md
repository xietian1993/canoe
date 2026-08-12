# Integrated awareness experience 验证报告（2026-08-13）

## 结论

Task 9 的自动化、确定性构建、OpenSpec 严格校验和微信开发者工具 CLI/编译链路均通过。OpenSpec 1.1–7.3 已按实现和自动化证据勾选；7.4 仍未勾选，因为本次没有把模拟器视觉检查或 iOS 真机检查当作已执行证据。

- 工作树：`/Users/xietian/Documents/protection/canoe/.worktrees/main-preview`
- 基线：`40ec42bf40445af59d4bd35b19219097ff484c63`
- 分支：`codex/awareness-date-picker`
- AppID：`wxb5e471c1eba2d869`（只读核对 `project.config.json`）
- 未上传版本，未修改或暂存工作树原有的 `project.config.json` 差异。

## TDD 红绿证据

### 来源元数据和 JPEG 尺寸

1. RED：`node --test tests/content/breast-awareness-content.test.js` 为 9 项中 7 PASS / 2 FAIL，分别暴露 NCI 标题不精确和 JPEG 尺寸读取器尚未实现。
2. 最小修正：将标题改为官方名称 `How Is Breast Cancer Diagnosed?`；在测试内加入确定性 JPEG SOF 尺寸读取器，并校验每个解析后来源的 `accessedAt`/`sourceType`。
3. GREEN：同一命令 9/9 PASS；16 张文章本地 JPEG 均被断言为 640×480，未引入运行时依赖。

### 跨页面隐私与六组合布局

1. RED：新增静态契约首次稳定执行为 38 项中 20 PASS / 18 FAIL；失败定位到 awareness home、companion、profile 在固定底栏下缺少完整 safe-area 内容净空。
2. 最小修正：为三页补充底部安全区净空；让首页元数据、profile 行和窄屏摘要布局可换行，并保留 88rpx 点击区。
3. GREEN：跨页面边界、全局字号页面覆盖和字号控件三个文件合计 43/43 PASS。
4. 隐私测试扫描实际 companion/profile/navigation 消费者，使用带毒原始字段构造摘要，证明输出只包含 `observationCount/latestObservationDate/hasPrepareConsultation/hasRecentSleep/hasRecentWeight` 五字段，且序列化结果不含备注、体重值、睡眠时段、家族史、致病变异、影像或 observation 原始变化详情。
5. 布局矩阵逐项命名 home/article/center/companion/profile/bottom-nav × standard/large/extra-large × regular/narrow 共 36 个组合；这些是 WXML/WXSS/注册的静态契约证据，不是截图或人工视觉观察。

## 自动化与构建结果

聚焦命令包含导航、摘要、内容、五个页面/组件回归和 Task 9 新静态契约：

```text
node --test ... tests/static/integrated-awareness-boundaries.test.js
236/236 PASS, 0 fail

npm test
1031/1031 PASS, 0 fail

npm run verify
RESULT=PASS
pages=33
components=10
assets=24
package_bytes/total=10449740
main_package_bytes=1868148
subpackage=subpackages/breast-awareness bytes=857381
subpackage=subpackages/wellness bytes=135416

openspec validate integrate-awareness-experience --strict
Change 'integrate-awareness-experience' is valid

git diff --check
PASS（无输出）
```

## OpenSpec requirement/scenario 证据映射

| Capability | Requirement / scenario 证据 |
| --- | --- |
| `mode-aware-primary-navigation` | `tests/domain/primary-navigation.test.js` 覆盖 awareness/care 四入口、旧用户缺失 mode、malformed mode 和稳定路由；`tests/static/components.test.js` 与各页面测试覆盖无 stage record、care preview 和 awareness profile 路由。 |
| `awareness-reading-library` | `tests/content/breast-awareness-content.test.js` 覆盖 16 篇完整结构、来源、医学安全、离线 JPEG；`tests/pages/breast-awareness-page.test.js` 覆盖字号写入失败、文章打开/非法 ID、关键词锚点；Task 9 静态矩阵覆盖特大字窄屏。 |
| `awareness-record-center` | `tests/domain/awareness-experience-summary.test.js` 与 `tests/pages/awareness-record-center.test.js` 覆盖多来源倒序、空态、源域写入/路由、错误隔离、五字段摘要和窄屏字号控件；全量仓库测试覆盖 observation 不进入成长。 |
| `awareness-companion-profile-integration` | `tests/pages/companion-page.test.js`、`tests/pages/profile-page.test.js` 和 Task 9 隐私边界测试覆盖白名单加载、非游戏化确认、同一小舟的模式适配、两模式 profile 摘要/快捷入口、显式切换及写入失败无损。 |

## 微信开发者工具证据

执行官方 CLI，仅打开项目，没有调用 `preview`、`auto-preview` 或 `upload`：

```text
'/Applications/wechatwebdevtools.app/Contents/MacOS/cli' open \
  --project '/Users/xietian/Documents/protection/canoe/.worktrees/main-preview' \
  --disable-gpu --lang zh

exit 0
- 初始化
✔ IDE 已启动，HTTP 服务地址 http://127.0.0.1:19308
- 准备中
✔ open
```

可访问的开发者工具日志在本次三个生产 WXSS 变更后依次记录：

```text
02:05:27 compile onFileChange .../home/home.wxss
02:05:27 compile onFileChange .../companion/companion.wxss
02:05:27 compile onFileChange .../profile/profile.wxss
02:05:28 restart appservice compile
02:05:28 finish load user code
02:05:28 webview loaded
02:05:29 webview page ready
```

同一 02:00–02:09 时间窗没有 `ERROR` 或 `FATAL`。该证据证明官方工具打开项目并完成本次变更触发的编译/加载链路；它不等于逐页模拟器视觉验收，也不等于 iOS 真机验收。

## 未执行的人工范围

OpenSpec 7.4 保持未勾选。仍需由实际操作人员逐项观察并留证：

- 常规 iPhone 和窄屏模拟器：分别设置 awareness/care，核对四入口；无 stage 的 awareness record；16 篇文章和关键词定位；三档字号；观察卡 CRUD；sleep/weight 路由；小舟模式差异；profile 切换失败与成功。
- iOS 真机：系统字体、底部安全区、日期选择器、返回栈、离线文章图片、模式持久化；沿用已验证的开发管理员真机方式，不以受测试状态限制的普通二维码路径代替。

以上项目没有在本报告中被推测为通过，也没有上传任何版本。

## 独立审查

最终集成首轮只读审查发现三项阻断问题：主包反向依赖 wellness 分包、记录中心无法指出失败来源，以及模式切换在导航失败时可能留下已持久化的新模式。三项问题均已修复，并分别增加包依赖方向、按来源错误状态和事务回滚测试；修复后复审确认 0 Critical、0 Important。

复审另建议为模式切换的陈旧 expected mode、非法阶段和重叠请求增加直接回归覆盖；这些用例已在提交前补齐。此前记录的两个非阻断 Minor（扩展 JS/view-model 医学安全扫描、将关键控件逐项绑定 88rpx 契约）仍属于后续增强，不影响当前实现。
