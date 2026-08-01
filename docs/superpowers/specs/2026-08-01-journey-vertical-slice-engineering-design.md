# 旅程优先微信小程序工程设计

日期：2026-08-01  
状态：已批准进入实施  
产品依据：[乳腺癌病友互助微信小程序 MVP 设计规格](2026-07-31-breast-cancer-peer-support-mvp-design.md)  
视觉依据：[旅程首页高保真参考图](assets/journey-home-visual-reference.png)

## 1. 本周期目标

交付一个可直接导入微信开发者工具运行的原生小程序垂直切片，验证以下闭环：

1. 首次进入时阅读隐私与非诊疗边界。
2. 单独同意收集所选治疗阶段并完成阶段选择。
3. 进入旅程首页，查看八阶段可分支路径和当前阶段。
4. 打开当前阶段详情，阅读平台说明、病友经历和低压力鼓励。
5. 更新治疗阶段、记录心情和可选文字，默认只保存在本机且仅自己可见。
6. 打开陪伴关怀页，选择感受、使用呼吸提示或进入明确的安全求助路径。

本周期不接云数据库、不开放社区发帖、不实现实时消息、不实现运营后台。数据接口必须允许下一周期在不重写页面的前提下切换到微信云开发。

## 2. 成功标准

- 微信开发者工具使用现有 AppID 导入项目后能够编译运行。
- 新用户从欢迎页完成阶段选择后进入旅程首页；刷新和重新打开后状态仍保留。
- 旅程首页、阶段详情、进度与心情、陪伴关怀四个核心页面可互相导航。
- 八个治疗阶段名称完全符合产品规格，`术前治疗`始终标记为可跳过分支。
- 心情记录默认私密；未单独同意敏感信息处理前不能保存治疗阶段。
- 不收集真实姓名、手机号、位置、微信昵称、真实头像、病历或医院信息。
- 不出现医院排名、医生推荐、用药建议、陌生人私聊、积分、排行或连续签到。
- 纯业务逻辑与本地数据层自动化测试通过；静态结构校验确认小程序必需文件与关键文案存在。

## 3. 技术路线

采用原生微信小程序 JavaScript/JSDoc：

- 页面结构：WXML。
- 样式：WXSS，使用 `rpx`、CSS 变量和少量项目自有水彩 PNG。
- 页面与组件逻辑：JavaScript，公共接口使用 JSDoc 类型约束。
- 数据：本周期使用 `wx.getStorageSync` / `wx.setStorageSync` 封装的本地 repository。
- 测试：Node.js 内置 `node:test`，不引入测试框架或运行时状态库。
- 构建：无额外转译步骤，微信开发者工具直接读取 `miniprogram/`。

选择原生实现是因为当前产品只面向微信，仓库已有原生 `project.config.json` 和 AppID。跨端框架会增加构建、包体和运行时排查成本，首个验证周期没有对应收益。

## 4. 工程结构

```text
miniprogram/
  app.js
  app.json
  app.wxss
  sitemap.json
  assets/
    companion/
    botanicals/
  components/
    bottom-nav/
    companion-card/
    privacy-card/
    stage-path/
    state-panel/
  domain/
    stages.js
    moods.js
    safety-copy.js
  repositories/
    journey-repository.js
    local-journey-repository.js
  services/
    storage.js
  pages/
    onboarding/
    journey/
    stage-detail/
    progress/
    companion/
tests/
  domain/
  repositories/
  static/
scripts/
  verify-miniprogram.mjs
```

每个页面保持独立的 `.js/.json/.wxml/.wxss` 四件套。共享视觉和交互进入自定义组件；治疗阶段、心情和安全文案集中到纯数据模块，避免页面之间出现不同版本。

## 5. 模块边界

### 5.1 领域模块

`domain/stages.js` 是八阶段的唯一来源。每个阶段包含：

```js
{
  id: 'surgery-recovery',
  order: 5,
  label: '手术与恢复',
  optional: false,
  groupId: 'surgery-recovery',
  summary: '每个人的恢复节奏都不同，可以按自己的情况慢慢来。'
}
```

`preoperative-treatment` 的 `optional` 固定为 `true`。页面只能按 `id` 引用阶段，不复制阶段名称。

### 5.2 Repository 接口

页面只依赖 `journey-repository.js` 导出的接口：

```js
getProfile()
saveConsent(consent)
saveStage(stageId)
listCustomMoods()
saveCustomMood(label)
listJourneyRecords()
addJourneyRecord(input)
clearLocalDemoData()
```

所有方法都返回 `Promise<Result>`；`Result` 为 `{ ok: true, data }` 或 `{ ok: false, error }`。本地实现虽然使用同步存储 API，仍由 repository 包装为 Promise，确保下一周期切换到异步云 repository 时页面接口不变。页面不直接调用存储 API。

### 5.3 本地存储

使用版本化 key：

```text
canoe:v1:profile
canoe:v1:consent
canoe:v1:journey-records
canoe:v1:custom-moods
```

保存前验证 JSON 可序列化、阶段 ID 有效、默认心情属于白名单；自定义感受标签去除多余空白、限制为 12 个 Unicode 字符并单独保存在本机，记录同时嵌入当时的标签文字。可选记录文字不超过 200 个 Unicode 字符。写入失败时保留页面输入并显示可重试错误，不吞掉异常。

### 5.4 视觉组件

- `stage-path`：蜿蜒路径、当前阶段光晕、术前治疗支路、可跳过标记。
- `companion-card`：统一角色图片、身份标签和低压力文案；不提供开放式聊天输入框。
- `privacy-card`：敏感信息说明、单独同意、默认私密状态。
- `bottom-nav`：固定顺序 `旅程 / 广场 / 小组 / 我的`。本周期只有旅程可进入，其余入口以克制 Toast 提示“下一阶段开放”，不创建伪完成页面。
- `state-panel`：加载、空状态和失败重试三种统一状态。

## 6. 页面设计

### 6.1 新手引导

使用单页三步状态，而不是三个路由：欢迎与隐私、阶段选择、安心小组说明。阶段保存前必须勾选敏感个人信息单独同意。第三步明确显示“小组功能将在下一阶段开放”，主操作为“先进入旅程”，不得让用户误以为已经加入可用小组。

### 6.2 旅程首页

旅程首页读取当前阶段和最近一条私密记录，展示八阶段路径、当前阶段、阶段详情入口、进度记录入口和陪伴关怀入口。若 repository 读取失败，显示 `state-panel` 的重试状态，不使用空白页。

### 6.3 阶段详情

展示平台阶段摘要、三类常见关注点、两条透明标识的演示病友经历以及 `个人经历，不构成医疗建议`。演示内容明确标注为“原型演示内容”，不伪装真实用户。

### 6.4 进度与心情

阶段选择沿用统一阶段数据；心情为 `平静 / 有点担心 / 难过 / 疲惫 / 还说不清`。记录默认 `visibility: 'private'`，本周期不提供公开分享开关，避免出现尚未实现的公开行为。

### 6.5 陪伴关怀

提供 `害怕 / 难过 / 疲惫 / 只想安静一下` 四种选择、呼吸提示、安静陪伴卡和安全求助卡。安全求助只建议联系身边可信任的人、当地紧急援助、主管医生或正规医疗机构；不做诊断和自动对话。

## 7. 数据流

```text
页面事件
  → 输入校验（domain）
  → journey repository
  → local storage adapter
  → 标准 Result
  → 页面 setData / state-panel
```

页面 `onShow` 重新读取 repository，确保从子页面返回后状态更新。App 不保存可变业务副本，避免全局状态与本地存储不一致。

## 8. 隐私与安全

- 小程序启动不请求手机号、位置、相册、相机或通讯录权限。
- 只有单独同意后才保存阶段；同意记录包含版本和本机时间。
- 页面只显示自定义昵称和项目虚拟头像；本周期默认昵称为“小满”，用户可在后续隐私设置周期修改。
- 演示病友内容是固定示例并带平台说明，不声称来自真实患者。
- 不保存诊断、药名、剂量、医院或医生信息。
- 本地清除入口同时删除 profile、consent 和 journey records，并二次确认。

## 9. 容错与状态

- repository 读取失败：保留页面壳和安全文案，显示“暂时没能读取记录”和“重新加载”。
- repository 写入失败：保留表单值，显示“没有保存成功，请再试一次”。
- 无记录：显示低压力空状态“还没有记录，想写时再写也可以”。
- 无阶段：重定向新手引导，不假设默认治疗阶段。
- 非法阶段 ID：拒绝写入并返回 `INVALID_STAGE`。
- 未同意敏感信息处理：拒绝保存阶段并返回 `CONSENT_REQUIRED`。

## 10. 测试策略

### 自动化

- `stages.test.js`：八阶段顺序、唯一 ID、术前治疗可跳过、组映射稳定。
- `journey-record.test.js`：心情白名单、200 字限制、默认私密、非法输入拒绝。
- `local-journey-repository.test.js`：同意门槛、持久化、读写错误、清除数据。
- `verify-miniprogram.test.js`：`app.json` 页面注册、每页四件套、组件声明、关键安全文案和禁止词扫描。

### 手工验收

在微信开发者工具中验证：首次引导、重新打开后的状态恢复、五页导航、可跳过支路、失败重试、不同屏幕宽度和系统大字体。手工验收清单写入根 README。

## 11. 项目配置与版本控制

- `project.config.json` 设置 `miniprogramRoot: "miniprogram/"` 并保留现有 AppID。
- `project.private.config.json` 属于本机开发者工具配置，加入 `.gitignore`，不提交。
- `node_modules/`、测试覆盖率和临时生成文件不提交。
- 项目没有运行时 npm 依赖；`package.json` 只提供测试和静态验证脚本。

## 12. 后续替换点

第二周期增加 `cloud-journey-repository.js`，实现同一 repository 接口并接入微信云开发；第三周期复用现有组件和内容标签开发公开广场与安心小组。运营后台、AI 审核、内容安全和平台科普发布在社区数据模型稳定后单独设计和实施。

本设计不承诺首周期已经实现云同步、社区或审核能力，页面也不得把这些未实现能力呈现为可用功能。
