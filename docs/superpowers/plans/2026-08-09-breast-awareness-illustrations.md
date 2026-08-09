# 日常乳腺关注专业示意图 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为日常乳腺关注的七篇本机科普资料补充一一对应、中文化、非诊断性的专业示意图，并在微信小程序内离线展示。

**Architecture:** 将插图元数据作为每篇文章的只读内容字段，页面只在文章展开后按元数据渲染图片、替代文字和图注。七张静态插图放入日常乳腺关注分包，内容继续复用现有 NCI 等公开来源与免责声明，不请求远程图片，也不使用用户资料改变图片内容。

**Tech Stack:** 微信小程序 WXML/WXSS、CommonJS 内容模块、Node 内置测试、ImageGen 压缩 JPEG 静态资源、`npm test`、`npm run verify`、微信开发者工具 CLI。

## Global Constraints

- 每篇现有文章必须保留标题、正文、来源与完整免责声明。
- 图片为原创中文医学科普示意图，不下载或转载第三方机构图片，不使用外部 URL。
- 图片不能展示病灶照片、个人检查结果、风险等级、固定筛查频率或个体化建议。
- 图片不读取或反映年龄段、家族史、观察卡、备注、治疗记录或小舟对话数据。
- 图片仅在文章展开后出现，图注固定为“医学科普示意图，仅帮助理解；不能替代医生诊断和检查解读。”
- 所有资源放在 `miniprogram/subpackages/breast-awareness/`，主包继续低于 1.8 MiB。
- 不使用 GIF、音频、后台定时器或网络图片；标准、大字、特大字和窄屏均需可读。

---

### Task 1: 文章插图元数据与内容契约

**Files:**
- Modify: `miniprogram/subpackages/breast-awareness/content.js`
- Modify: `tests/content/breast-awareness-content.test.js`

**Interfaces:**
- Consumes: `AWARENESS_ARTICLES` 的七个固定 `id`，`getAwarenessArticles()` 的防御性副本语义。
- Produces: 每个文章的 `illustration: { src: string, alt: string, caption: string }`；`getAwarenessArticles()` 返回可安全渲染的插图对象副本。

- [ ] **Step 1: 写入失败的内容契约测试**

```js
const ARTICLE_IDS = [
  'daily-changes', 'self-awareness-boundaries', 'screening-and-symptoms',
  'lumps-and-fibroadenoma', 'dense-breasts-and-imaging',
  'when-to-make-an-appointment', 'prepare-for-consultation'
]
const ILLUSTRATION_CAPTION = '医学科普示意图，仅帮助理解；不能替代医生诊断和检查解读。'

test('every awareness article provides one local, accessible, non-diagnostic illustration', () => {
  assert.deepEqual(AWARENESS_ARTICLES.map(({ id }) => id), ARTICLE_IDS)
  for (const article of AWARENESS_ARTICLES) {
    assert.match(article.illustration.src, /^\/subpackages\/breast-awareness\/assets\/illustrations\/[a-z-]+\.jpg$/)
    assert.equal(article.illustration.caption, ILLUSTRATION_CAPTION)
    assert.equal(article.illustration.alt.length > 12, true)
    assert.equal(/癌症|恶性|高风险|低风险|每年|每\d+个月/.test(article.illustration.alt), false)
  }
})

test('article illustration reads remain defensive copies', () => {
  const articles = getAwarenessArticles()
  articles[0].illustration.alt = 'changed'
  assert.notEqual(getAwarenessArticles()[0].illustration.alt, 'changed')
})
```

- [ ] **Step 2: 运行测试，确认它因缺少插图字段而失败**

Run: `node --test tests/content/breast-awareness-content.test.js`

Expected: FAIL，错误指出 `article.illustration` 未定义。

- [ ] **Step 3: 为七篇文章加入完整、固定的插图元数据**

在 `content.js` 的每个 `Object.freeze({...})` 文章对象中添加以下对应元数据；保持 `sources` 和正文原样：

```js
illustration: {
  src: '/subpackages/breast-awareness/assets/illustrations/daily-changes.jpg',
  alt: '将时间、位置和感受写在三张记录卡上的日常关注示意图',
  caption: '医学科普示意图，仅帮助理解；不能替代医生诊断和检查解读。'
}
```

其余六篇使用以下确定路径和替代文字：

```js
[
  ['self-awareness-boundaries', '用观察、记录和咨询三步整理日常乳腺关注的示意图'],
  ['screening-and-symptoms', '无明显症状时的筛查与发现变化后的咨询两条入口示意图'],
  ['lumps-and-fibroadenoma', '影像报告、问题清单和医生沟通之间关系的示意图'],
  ['dense-breasts-and-imaging', '乳腺 X 线、超声和 MRI 三种影像检查用途概览示意图'],
  ['when-to-make-an-appointment', '把持续变化和报告疑问整理为预约咨询提示的示意图'],
  ['prepare-for-consultation', '旧报告、影像资料、时间线和问题清单的就诊准备示意图']
]
```

`clone()` 已通过 JSON 序列化创建深副本，因此无需新增可变全局状态；保留它以确保 `illustration` 也不会被调用方修改。

- [ ] **Step 4: 运行内容测试，确认契约通过**

Run: `node --test tests/content/breast-awareness-content.test.js`

Expected: PASS。

- [ ] **Step 5: 提交内容契约**

```bash
git add miniprogram/subpackages/breast-awareness/content.js tests/content/breast-awareness-content.test.js
git commit -m "feat: describe awareness article illustrations"
```

### Task 2: 制作并校验七张本地医学科普示意图

**Files:**
- Create: `miniprogram/subpackages/breast-awareness/assets/illustrations/daily-changes.jpg`
- Create: `miniprogram/subpackages/breast-awareness/assets/illustrations/self-awareness-boundaries.jpg`
- Create: `miniprogram/subpackages/breast-awareness/assets/illustrations/screening-and-symptoms.jpg`
- Create: `miniprogram/subpackages/breast-awareness/assets/illustrations/lumps-and-fibroadenoma.jpg`
- Create: `miniprogram/subpackages/breast-awareness/assets/illustrations/dense-breasts-and-imaging.jpg`
- Create: `miniprogram/subpackages/breast-awareness/assets/illustrations/when-to-make-an-appointment.jpg`
- Create: `miniprogram/subpackages/breast-awareness/assets/illustrations/prepare-for-consultation.jpg`
- Modify: `tests/content/breast-awareness-content.test.js`

**Interfaces:**
- Consumes: Task 1 的七个 `illustration.src` 绝对小程序路径和中文替代文字。
- Produces: 7 张浅色不透明背景、每张 640 × 480px 的静态 JPEG；每个路径在本地分包内存在。

- [ ] **Step 1: 写入失败的资源存在性与尺寸边界测试**

在内容测试文件中使用 Node 的 `fs` 和 `path`，将小程序绝对资源路径转为仓库路径：

```js
const fs = require('node:fs')
const path = require('node:path')
const projectRoot = path.resolve(__dirname, '../..')

test('awareness illustration assets exist inside the awareness subpackage', () => {
  for (const article of AWARENESS_ARTICLES) {
    const asset = path.join(projectRoot, 'miniprogram', article.illustration.src)
    assert.equal(fs.existsSync(asset), true, asset)
    assert.equal(fs.statSync(asset).size > 0, true, asset)
  }
})
```

- [ ] **Step 2: 运行测试，确认它因资源缺失而失败**

Run: `node --test tests/content/breast-awareness-content.test.js`

Expected: FAIL，输出缺失的 `subpackages/breast-awareness/assets/illustrations/*.jpg` 文件路径。

- [ ] **Step 3: 使用 ImageGen 逐张生成原创插图，并放入分包资源目录**

对每一张图片执行一次 ImageGen；统一要求：`横向 4:3 信息卡、低饱和奶油白/鼠尾草绿/薰衣草紫/暖金色、细腻中文医疗科普插画、没有人体裸露、没有病灶、没有真实报告、没有医院品牌、没有文字、四周保留留白、压缩 JPEG 静态图`。

分别使用以下主题提示：

```text
daily-changes: 三张干净的记录卡，图标分别为日历、位置标记和柔和波纹，表现整理日常变化
self-awareness-boundaries: 三个相连圆点，图标分别为眼睛、笔记本和对话气泡，表示观察、记录、咨询
screening-and-symptoms: 两条并列且不相交的温和流程线，一条是日历和放大镜，一条是变化标记和咨询台
lumps-and-fibroadenoma: 文件夹、简化影像片和问题清单通向医生对话气泡，不出现肿块或病灶
dense-breasts-and-imaging: 三个并列设备符号，分别为乳腺 X 线、超声探头、MRI 圆环，配抽象组织纹理
when-to-make-an-appointment: 日历、电话、三张写有抽象符号的提示卡，表现预约咨询准备
prepare-for-consultation: 整齐放置的旧报告文件夹、影像光盘、时间线便签和问题清单
```

将每个结果以 Task 2 所列精确文件名保存。生成后检查图像无文字、无诊断暗示、无具体筛查频率；如有文字或越界医疗表述，重新生成同主题图片。

- [ ] **Step 4: 运行资源与内容测试，确认七张图均可被本地定位**

Run: `node --test tests/content/breast-awareness-content.test.js`

Expected: PASS。

- [ ] **Step 5: 提交原创插图资源**

```bash
git add miniprogram/subpackages/breast-awareness/assets/illustrations tests/content/breast-awareness-content.test.js
git commit -m "feat: add awareness education illustrations"
```

### Task 3: 展开文章时渲染插图、图注与无障碍文本

**Files:**
- Modify: `miniprogram/subpackages/breast-awareness/pages/home/home.wxml`
- Modify: `miniprogram/subpackages/breast-awareness/pages/home/home.wxss`
- Modify: `tests/pages/breast-awareness-page.test.js`

**Interfaces:**
- Consumes: `articles[*].illustration.src`、`alt`、`caption`，以及现有 `expandedArticleId`。
- Produces: 仅当 `expandedArticleId === item.id` 时的图文顺序：正文、图片、替代文字、图注、来源、免责声明。

- [ ] **Step 1: 写入失败的页面静态结构测试**

在 `tests/pages/breast-awareness-page.test.js` 中读取 WXML，并断言展开块中存在以下顺序片段：

```js
const fs = require('node:fs')
const path = require('node:path')

test('expanded awareness articles render a local illustration before sources and disclaimer', () => {
  const wxml = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/subpackages/breast-awareness/pages/home/home.wxml'), 'utf8')
  const body = wxml.indexOf('awareness__article-body')
  const image = wxml.indexOf('awareness__article-illustration')
  const caption = wxml.indexOf('awareness__article-caption')
  const source = wxml.indexOf('awareness__article-source')
  const disclaimer = wxml.indexOf('awareness__article-disclaimer')
  assert.equal(body < image && image < caption && caption < source && source < disclaimer, true)
  assert.match(wxml, /src="\{\{item\.illustration\.src\}\}"/)
  assert.match(wxml, /alt="\{\{item\.illustration\.alt\}\}"/)
})
```

- [ ] **Step 2: 运行页面测试，确认它因尚未渲染插图而失败**

Run: `node --test tests/pages/breast-awareness-page.test.js`

Expected: FAIL，断言找不到 `awareness__article-illustration`。

- [ ] **Step 3: 在文章展开块中按既定顺序加入图片、替代文字与图注**

将原有单行展开块拆为清晰结构，并在正文和来源之间插入：

```xml
<image
  class="awareness__article-illustration"
  src="{{item.illustration.src}}"
  mode="widthFix"
  alt="{{item.illustration.alt}}"
/>
<text class="awareness__article-alt">{{item.illustration.alt}}</text>
<text class="awareness__article-caption">{{item.illustration.caption}}</text>
```

保留原有 `item.sources` 循环和 `item.disclaimer`，且不在未展开的文章外渲染该 `<image>`。

在 WXSS 增加：

```css
.awareness__article-illustration{display:block;width:100%;max-width:960rpx;margin-top:20rpx;border:1rpx solid #eee5d9;border-radius:20rpx;background:#f8f4ed}
.awareness__article-alt{display:block;margin-top:12rpx;color:#756c66;font-size:var(--font-21);line-height:1.55}
.awareness__article-caption{display:block;margin-top:8rpx;color:#81758f;font-size:var(--font-21);line-height:1.55}
```

- [ ] **Step 4: 运行页面测试，确认图文顺序与替代文字通过**

Run: `node --test tests/pages/breast-awareness-page.test.js`

Expected: PASS。

- [ ] **Step 5: 提交页面渲染**

```bash
git add miniprogram/subpackages/breast-awareness/pages/home/home.wxml miniprogram/subpackages/breast-awareness/pages/home/home.wxss tests/pages/breast-awareness-page.test.js
git commit -m "feat: render awareness article illustrations"
```

### Task 4: 发布前安全与小程序验证

**Files:**
- Modify: `scripts/verify-miniprogram.js`（仅在现有包体检查没有报告日常乳腺关注分包大小时）
- Test: `tests/content/breast-awareness-content.test.js`
- Test: `tests/pages/breast-awareness-page.test.js`

**Interfaces:**
- Consumes: 已完成的七个本地资源、文章元数据和 WXML 渲染结构。
- Produces: 全量测试、主包和分包预算、静态安全边界、微信开发者工具编译结果。

- [ ] **Step 1: 检查现有发布校验是否已输出分包体积**

Run: `node scripts/verify-miniprogram.js | rg 'main_package_bytes|subpackage|RESULT'`

Expected: 输出 `main_package_bytes` 和 `RESULT=PASS`；如果已有 `subpackages/breast-awareness` 的字节统计，不修改验证器。

- [ ] **Step 2: 如缺少分包输出，写入失败的验证器输出测试并实现最小输出**

在 `scripts/verify-miniprogram.js` 的既有 `packageBytes` 输出循环中加入：

```js
for (const [packageName, bytes] of Object.entries(result.packageBytes)) {
  if (packageName !== 'main') console.log(`subpackage_${packageName.replace(/\//g, '_')}_bytes=${bytes}`)
}
```

只报告实际注册的分包，不改动现有主包 1.8 MiB、单分包 2 MiB 和总包 20 MiB 限制。

- [ ] **Step 3: 运行完整自动验证**

Run: `npm test && npm run verify && git diff --check`

Expected: 全部 Node 测试 PASS、`RESULT=PASS`、无空白符错误，且 `main_package_bytes < 1887437`。

- [ ] **Step 4: 用微信开发者工具命令行打开并编译项目**

Run:

```bash
/Applications/wechatwebdevtools.app/Contents/MacOS/cli open --project "$PWD" --disable-gpu --lang zh
```

Expected: 输出 `open`，且开发者工具控制台不报告 WXML 图片路径、分包注册或资源加载错误。手动进入“日常乳腺关注”，展开七张资料卡，检查图片不遮挡正文、来源或免责声明。

- [ ] **Step 5: 提交发布校验改动（如有）**

```bash
git add scripts/verify-miniprogram.js
git commit -m "chore: report awareness illustration package size"
```

若 Step 1 已证实现有验证器满足要求，则不创建空提交；在最终交付说明中记录此结论。

## Self-review

- 覆盖核对：七张原创本地图片（Task 2）、每篇一一对应内容字段（Task 1）、展开后图文顺序与图注（Task 3）、公开来源延续与非诊断边界（Task 1/3）、包体和微信编译（Task 4）均有可验证交付。
- 无占位符：每一步均给出确定的资源路径、文章 ID、图注、代码片段和运行命令；没有未定义的函数名。
- 一致性：Task 1 定义的 `illustration` 三字段由 Task 2 和 Task 3 直接消费；七个文件名与七个文章 ID 完全一致；Task 4 只验证、不引入新的业务数据。
