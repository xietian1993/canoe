# Canoe · 快速体验版

原生微信小程序，面向正在乳腺健康筛查、等待结果、接受治疗、恢复或随访的用户，提供个人乳腺健康记录与低压力情感陪伴。它不是诊疗工具，不提供诊断、治疗方案或用药建议。

## 首发范围

- 三步引导：说明边界、选择当前阶段、单独同意在本机保存医疗健康相关信息。首次进入阶段选择时提供“先选阶段、再自主勾选”的两步聚光提示，可跳过提示，但不会代替用户选择或同意。
- 八阶段水彩导览，“术前治疗”是可跳过支路，当前阶段可随时调整。
- 八阶段离线科普库，共 61 篇原创健康教育摘要；每篇包含一分钟要点、完整正文、可向医护团队询问的问题、公开来源快照、整理复核日期和固定免责声明。
- 科普来源可追溯到国家卫生健康委员会、世界卫生组织和美国国家癌症研究所的公开资料；来源链接可复制后另行阅读。《她说：菠萝解密乳腺癌》只作为延伸阅读与选题参考，不作为单一医学证据，也不摘录原文。
- 治疗记录日历：像记账一样按日期和时间记录用药、检查、治疗、手术和情绪，可创建、回看、修改和删除。
- 常见记录词库支持搜索选择与手动输入；保存稳定 ID 和当时名称快照，不包含剂量、疗程或适用性推荐。
- 旧版“每日一小步”会幂等迁移到治疗日历，保留阶段、感受和文字。
- 八种情感陪伴状态，每种都有独立角色表情、引导和支持文案。
- 底部导航为“阶段、记录、我的”，全部使用原生几何图标，不依赖字体图标。
- 最小“我的”：当前阶段、隐私指引、清除数据、退出旧名单、联系我们、版本信息。
- 网络不可用、无法打开微信隐私指引、本机缓存读写失败都有可恢复提示。
- 最小内容治理：不开放 UGC；科普标明来源与日期，不做个体医疗结论，支持通过微信原生反馈通道纠错。

首发体验版不包含公开广场、跨用户名单、小组、私聊、公开发布、医院/医生/用药推荐、积分或签到。不请求定位、通讯录、相册、相机或 OCR 权限，也不初始化或调用云环境。当前治疗记录不会上传；仓库中未注册的小组/云函数研发代码仅为后续版本保留，不属于当前可达功能。

## 本地验证

要求 Node.js 18 或更高版本：

```bash
npm test
npm run verify
```

验证器应输出 `pages=11 components=5 assets=11 science_stages=8 science_articles=61 science_sources=30 package_bytes=... prototype_assets=17 RESULT=PASS`。它检查可达页面与组件、隐私/医疗边界文案、治疗记录词库提示、科普来源和发布状态、三项几何导航、越界交互、包体和已确认原型哈希。

## 微信开发者工具

1. 选择“导入项目”，导入仓库根目录，不是 `miniprogram/` 子目录。
2. 保持 `project.config.json` 中已配置的 AppID。
3. 点击“编译”，再按[快速体验版上线验收清单](docs/testing/quick-release-checklist.md)检查模拟器和真机。

已开启“设置 → 安全设置 → 服务端口”时也可执行：

```bash
/Applications/wechatwebdevtools.app/Contents/MacOS/cli open --project "$(pwd)" --disable-gpu
```

## 本机隐私闭环

“我的”和新手引导页都可二次确认后清除本机数据。清除会尝试删除全部 v1/v2 业务 key 并逐项回读核验；任何部分失败都会保留可访问的重试入口。“退出名单”只用于删除旧版本可能遗留在当前设备的名单资料。本机缓存不是医疗档案备份，卸载小程序、清理微信数据或更换设备后，记录可能无法恢复。

业务缓存 key：

```text
canoe:v1:profile
canoe:v1:consent
canoe:v1:journey-records
canoe:v1:custom-moods
canoe:v1:companion-feeling
canoe:v1:support-group-membership
canoe:v2:health-events
canoe:v2:health-event-sync-meta
canoe:v2:journey-migration
canoe:v2:treatment-catalog-recent
canoe:v2:onboarding-guidance
```

## 目录与资料

```text
miniprogram/      小程序代码、组件、领域模型、本机仓库和素材
tests/            Node 内置测试
scripts/          结构、边界、包体与原型验证器
cloudfunctions/   后续版本研发代码，快速体验版不部署、不调用
prototypes/mvp/   已接受的高保真原型（受 SHA-256 清单保护）
```

- [MVP 设计规格](docs/superpowers/specs/2026-07-31-breast-cancer-peer-support-mvp-design.md)
- [阶段导览工程设计](docs/superpowers/specs/2026-08-01-journey-vertical-slice-engineering-design.md)
- [快速体验版上线验收清单](docs/testing/quick-release-checklist.md)
- [治疗记录日历验收清单](docs/testing/treatment-record-calendar-checklist.md)
- [分阶段科普库验收清单](docs/testing/stage-science-library-checklist.md)
- [高保真原型说明](prototypes/mvp/README.md)
