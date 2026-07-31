# Canoe · 旅程优先 MVP

这是一个原生微信小程序的可运行垂直切片：帮助乳腺癌病友按自己的治疗阶段，完成一次私密的旅程记录和低压力情感陪伴体验。

它不是诊疗工具，也不提供诊断、治疗方案或用药建议。

## 已实现范围

- 三步新手引导：说明边界、选择治疗阶段、单独同意本机保存敏感健康信息。
- 八阶段治疗旅程：`术前治疗`明确为可跳过的支路。
- 阶段说明：含透明标识的原型演示经历与“个人经历，不构成医疗建议”提示。
- 私密进度与心情记录：默认只保存在当前设备，支持幂等重试。
- 陪伴关怀：四种感受、呼吸提示、安静陪伴与 `12356` 心理援助提示。
- 静态验收：页面/组件结构、边界文案、越界交互、包体、生成素材和已验收高保真原型完整性。

本轮**不包含**公开互助广场、同阶段小组、陌生人私聊、云同步、运营后台、医院排名、医生推荐、用药推荐、积分或连续签到；相关导航统一提示“下一阶段开放”。

## 本地运行与验证

要求：Node.js **18 或更高版本**（只使用内置 `node:test`，没有 npm 运行时依赖）。

```bash
npm test
npm run verify
```

自动验证会输出 `pages=5 components=5 assets=3 package_bytes=... prototype_assets=17 RESULT=PASS`。它只扫描从五个页面递归可达的组件，检查可交互控件/前端文字不会开放越界功能，并拒绝包体或原型目录中的符号链接；JS 检查只静态解码字面量，不会执行或推断运行时动态拼接。原型 PNG 会对照已接受的 `779aad8` 清单做 SHA-256 校验；不要重命名、替换或压缩 `prototypes/mvp/` 下的文件。

## 微信开发者工具导入

1. 打开微信开发者工具，选择“导入项目”。
2. 选择本仓库根目录（不是 `miniprogram/` 子目录）。
3. 保持已有 AppID；它已在已提交的 `project.config.json` 中配置，无需也不应在 README 复制任何私密配置。
4. 点击“编译”，以模拟器检查首次引导与旅程页面。

也可以在已开启“设置 → 安全设置 → 服务端口”的开发者工具中使用：

```bash
/Applications/wechatwebdevtools.app/Contents/MacOS/cli open --project "$(pwd)" --disable-gpu
```

该命令只打开本地工程；不要使用 `upload` 或 `preview` 作为本地验收步骤。

## 重置本地演示数据

首版没有面向用户的“清除数据”界面。开发调试时，在微信开发者工具的 Storage/本地缓存面板删除以下三个 key 后重新编译：

```text
canoe:v1:profile
canoe:v1:consent
canoe:v1:journey-records
```

本机 repository 已提供 `clearLocalDemoData()` 供后续隐私设置页接入；它会同时删除以上三项。

## 隐私与数据模型

小程序不会请求手机号、位置、相册、相机、通讯录、微信昵称或真实头像。治疗阶段只有在单独同意后才会写入本机；心情记录默认 `private`。页面只通过 Promise 化的 repository 访问存储，下一阶段可以用同一接口替换为云端实现，而不改写页面。

## 目录导览

```text
miniprogram/
  pages/          五个可运行页面
  components/     五个共用组件
  domain/         阶段、心情、记录校验与页面视图模型
  repositories/   Promise repository 与本地实现
  services/       wx storage 适配层
  assets/         三张项目自有的透明 PNG
tests/            Node 内置测试（领域、repository、静态验收）
scripts/          可复制运行的结构/边界/包体/原型校验器
docs/testing/     微信开发者工具人工验收清单
prototypes/mvp/   已接受的 16 张高保真板与联系表（受哈希保护）
```

## 设计资料

- [MVP 设计规格](docs/superpowers/specs/2026-07-31-breast-cancer-peer-support-mvp-design.md)
- [旅程垂直切片工程设计](docs/superpowers/specs/2026-08-01-journey-vertical-slice-engineering-design.md)
- [人工验收清单](docs/testing/journey-vertical-slice-checklist.md)
- [高保真原型说明](prototypes/mvp/README.md)
