## Task 8 报告：接入四入口底部导航与兼容路由

### 状态

- 已完成 mode-aware 四入口底部导航和六个主页面的集中 resolver 路由。
- 本报告随独立提交 `feat: connect mode-aware primary navigation` 交付。

### TDD 记录

1. 先为 bottom-nav 增加双 mode 四标签、四个稳定 ID 过滤、纯 WXSS 小舟图标、四列换行和 safe-bottom 回归测试；再为 journey、calendar、companion、profile、awareness home、record center 增加 mode 传递与 resolver 路由测试，并覆盖兼容入口、旧用户和 mode 读取失败/畸形值。
2. 首次执行计划中的七文件聚焦命令以 exit 1 进入 RED；失败覆盖旧三入口导航、缺少 companion ID/几何图标、组件无 mode observer、六页硬编码/缺失路由，以及兼容入口未提供 retryable mode gate。
3. 实现最小生产改动并从 sources 生成 journey/companion runtime 后，同一聚焦命令转为 234/234 PASS；独立 review 修复加入一项回归后最终为 235/235 PASS。
4. 自审补充“成功后重试失败不得残留导航”断言，定向测试先为 86/88（journey/calendar 两项 FAIL），收紧 WXML ready 条件后为 88/88 PASS；兼容入口同时覆盖 malformed mode 不跳转。

### 行为与安全覆盖

- bottom-nav 的 `mode` property 只通过 `resolvePrimaryNavigation()` 取得条目；awareness 显示“关注 / 记录 / 小舟 / 我的”，care 显示“旅程 / 记录 / 小舟 / 我的”，声明顺序和稳定 ID 均来自 Task 1 resolver。
- 点击仅允许当前解析结果中的 `journey/record/companion/profile`；未知或 malformed item 不发事件。小舟图标由 WXML/WXSS 的 ear/head/body 几何层构成，不含 emoji、字体图标、远程图片或新位图。
- 六个主页面只保存并传递已验证的 `experienceMode`；`onNavSelect` 调用 `resolvePrimaryDestination(experienceMode, id)`，当前项统一 no-op，其余只调用 resolver 返回的 method/route。
- awareness 的 record 固定进入 wellness center；care 的 record 固定进入治疗日历；两种 mode 的 companion/profile 均可达。awareness 无 stage 可加载 home、center、companion 和 profile，record 不会被送往 onboarding。
- mode 只在既有 load/retry 路径读取。缺失 key 由现有兼容规则归一为 care；读取失败或 malformed 成功值进入可重试错误态，不展示底栏、不推断 mode、不导航。
- 兼容页 `/pages/breast-awareness/breast-awareness` 从仓储权威 mode 派生跳转：care 使用 `?preview=1` 且 home 强制只读，awareness 不带 preview；读取失败或非法 mode 留在 retry 状态。
- 导航状态只包含 mode 和 resolver 条目；未写入、删除或复制 stage、观察备注、concern、家族史、影像、睡眠/体重详情、治疗或 pet 数据。

### 文件与生成物

- 更新 shared bottom-nav 组件和六个主页面；为 compatibility awareness route 增加权威 mode gate 和 state-panel。
- journey 与 companion 的可读权威文件位于 `sources/miniprogram/pages/`；仅运行 `npm run build:journey`、`npm run build:companion` 生成对应 runtime，没有手改压缩产物。
- 更新七个计划内测试文件；未修改计划、OpenSpec checkbox 或共享 ledger。

### 验证

```bash
node --test tests/static/components.test.js \
  tests/pages/journey-page.test.js tests/pages/treatment-calendar-page.test.js \
  tests/pages/companion-page.test.js tests/pages/profile-page.test.js \
  tests/pages/breast-awareness-page.test.js tests/pages/awareness-record-center.test.js
# 235/235 PASS

node --test tests/static/companion-build.test.js tests/static/journey-build.test.js
# 4/4 PASS（sources/runtime deterministic authority）

npm test
# 976/976 PASS

npm run verify
# RESULT=PASS
# main_package_bytes=1857208
# subpackages/breast-awareness=857244
# subpackages/wellness=136880

openspec validate integrate-awareness-experience --strict
# valid

git diff --check
# PASS
```

### Review 与 concerns

- 独立 review 首轮为 CHANGES REQUESTED：1 个 Important 指出 care 用户从兼容预览点击“旅程”被错误 no-op，且预览页误高亮该项；另有 1 个可选 Minor 建议直接覆盖 companion mode `{ok:false}`。
- 先增加 care-preview route/active 回归并复现 RED，再让 no-op 只匹配 resolver 返回的 awareness 当前路由、仅在 awareness mode 设置 active，并补充 companion 读取失败测试。定向 124/124 PASS 后，独立复核结论为 **APPROVED / ADDRESSED**，无 Critical/Important 遗留。
- `project.config.json` 为任务开始前已有的未提交换行差异，本任务未修改、未暂存、不会提交。
- brief 给出的完整 base SHA `1ca12019f59e49754307e467545cb540478670ea` 不是仓库对象；实际起点为同一短前缀的 `1ca1201728048b6be30fc3e919fdcfbb66858cad`。
- 无其他已知 concern。
