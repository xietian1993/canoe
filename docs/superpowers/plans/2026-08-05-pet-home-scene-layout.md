# 宠物小屋场景布局 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将小舟的身份、气泡和三项轻互动整合到同一场景卡，使回复不遮挡宠物。

**Architecture:** 只调整 `companion` 页的 WXML 和 WXSS。场景卡承载身份区、头像、嘴侧气泡、手势提示及操作行；现有页面控制器、宠物组件、资料路由与对话状态保持不变。页面静态回归测试锁定结构、响应式保护和可点击尺寸。

**Tech Stack:** 微信小程序 WXML/WXSS、CommonJS、Node.js 内置测试运行器、微信开发者工具。

## Global Constraints

- 不增加数据字段、网络请求、音频、计时器、图片资产或第三只宠物。
- `onPetProfile`、`onStrokePet`、`onQuietWithPet`、`onDismissReply` 和 `pet-avatar` 的现有事件契约不变。
- 标准宽度操作行为“资料、摸摸小舟、陪我坐会儿”三列；小于 340px 或特大字时允许单列回退。
- 气泡只在 `replyVisible && reply` 时显示，尾巴由现有 `pet-speech-bubble` 组件渲染；不得覆盖头像的脸、身体或围巾。
- 保持每个操作控件至少 `88rpx` 高；不移除安全求助内容、减少动态支持或全局字号类。
- 不合并、推送、上传开发版或改动主工作区。

---

## File Structure

- Modify `miniprogram/pages/companion/companion.wxml`: 将身份区和资料按钮移入场景卡；在现有操作组中加入资料按钮。
- Modify `miniprogram/pages/companion/companion.wxss`: 建立场景内身份层、回复时头像避让、右上嘴侧气泡、三列操作行和窄屏/大字号回退。
- Modify `tests/pages/companion-page.test.js`: 验证卡内结构、三个保留事件、气泡避让类及可读响应式规则。

---

### Task 1: 为场景内身份、三项操作和嘴侧气泡写回归测试

**Files:**

- Modify: `tests/pages/companion-page.test.js:2127-2171`
- Consumes: `miniprogram/pages/companion/companion.wxml`、`miniprogram/pages/companion/companion.wxss`。
- Produces: 对场景布局的静态行为约束，供 Task 2 通过。

- [ ] **Step 1: 写失败的布局回归测试。**

在 `test('companion reply uses one mouth-anchored bubble…')` 后新增测试，读取小屋 WXML/WXSS，并断言以下用户可见契约：

```js
test('pet home keeps identity, profile and a clear mouth-side reply inside one scene', () => {
  const root = path.resolve(__dirname, '../..')
  const wxml = fs.readFileSync(path.join(root, 'miniprogram/pages/companion/companion.wxml'), 'utf8')
  const wxss = fs.readFileSync(path.join(root, 'miniprogram/pages/companion/companion.wxss'), 'utf8')

  assert.match(wxml, /class="companion__scene-identity"[\s\S]*宠物小屋[\s\S]*\{\{nickname\}\}/)
  assert.match(wxml, /class="companion__pet-controls"[\s\S]*bindtap="onPetProfile"[\s\S]*bindtap="onStrokePet"[\s\S]*bindtap="onQuietWithPet"/)
  assert.match(wxml, /class="companion__scene--reply-visible"[\s\S]*class="companion__speech-anchor"/)
  assert.match(wxss, /\.companion__scene-identity[^{]*\{[^}]*position:\s*relative/s)
  assert.match(wxss, /\.companion__scene--reply-visible \.companion__pet-avatar[^{]*\{[^}]*transform:/s)
  assert.match(wxss, /\.companion__speech-anchor[^{]*\{[^}]*right:\s*\d+rpx[^}]*left:\s*auto/s)
  assert.match(wxss, /\.companion__pet-controls[^{]*\{[^}]*grid-template-columns:\s*repeat\(3,/s)
  assert.match(wxss, /@media \(max-width: 340px\)[\s\S]*\.companion__pet-controls[^}]*grid-template-columns:\s*1fr/s)
})
```

这个测试会在旧页面失败：身份区和资料不在场景卡内，操作区只有两列，也没有回复状态下头像避让。

- [ ] **Step 2: 运行测试确认它因旧布局失败。**

Run: `node --test tests/pages/companion-page.test.js`

Expected: 新测试出现断言失败，原因是缺少 `companion__scene-identity` 或三列/避让样式；其他既有测试保持通过。

### Task 2: 重排小屋场景并保留已有交互

**Files:**

- Modify: `miniprogram/pages/companion/companion.wxml:10-48`
- Modify: `miniprogram/pages/companion/companion.wxss:1-48`
- Test: `tests/pages/companion-page.test.js`

**Interfaces:**

- Consumes: Task 1 的场景布局约束，现有 `nickname`、`replyVisible`、`reply`、`reducedMotion`、`onPetProfile`、`onStrokePet`、`onQuietWithPet`。
- Produces: 一个不遮挡小舟的场景卡；所有现有宠物事件和资料页跳转继续可用。

- [ ] **Step 1: 在 WXML 中将身份和资料移入场景。**

删除场景卡前的 `companion__header`。在 `companion__scene` 的两个水彩底纹之后、`pet-avatar` 之前插入：

```xml
<view class="companion__scene-identity">
  <text class="companion__eyebrow">宠物小屋</text>
  <text class="companion__title">{{nickname}}</text>
</view>
```

在现有 `companion__pet-controls` 的第一个按钮前插入：

```xml
<button class="companion__pet-control companion__pet-control--profile" bindtap="onPetProfile" aria-label="打开{{nickname}}的资料页">资料</button>
```

保留 `pet-speech-bubble` 的 `wx:if`、关闭事件和 `companion__scene-dismiss`；不新增任何控制器字段或事件。

- [ ] **Step 2: 在 WXSS 中建立避让布局。**

使用以下规则替换旧的页外 header 和两列操作布局：

```css
.companion__scene { min-height: 520rpx; padding: 24rpx 0 20rpx; }
.companion__scene-identity { position: relative; z-index: 3; margin-left: 28rpx; }
.companion__scene--reply-visible .companion__pet-avatar { transform: translateX(-74rpx) translateY(26rpx); }
.companion__speech-anchor {
  top: 52rpx;
  right: 24rpx;
  left: auto;
  width: 330rpx;
  max-width: calc(100% - 280rpx);
}
.companion__pet-controls { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.companion__pet-control--profile { background: #f4edf6; }
```

把现有手势提示和控制区置于头像之下。为 `.font-size--large`、`.font-size--extra-large` 增加足够的场景最小高度或气泡/头像避让空间；在 `@media (max-width: 340px)` 中把三列操作改为 `1fr`、把气泡改成完整可读宽度并取消头像横向避让。保留 `min-height: 88rpx`。

- [ ] **Step 3: 运行小屋页面测试确认通过。**

Run: `node --test tests/pages/companion-page.test.js`

Expected: PASS；新布局测试与既有互动、气泡、字号、资料页测试都通过。

- [ ] **Step 4: 运行关联全量验证。**

Run: `npm test && npm run verify`

Expected: Node 测试零失败，校验输出 `RESULT=PASS`，主包仍小于 1.8 MiB。

- [ ] **Step 5: 在微信开发者工具编译并人工检查。**

打开项目 `/Users/xietian/Documents/个人/canoe/.worktrees/electronic-pet-v1-1`，点击“编译”，在标准、大字、特大字及窄屏模拟器检查：身份在场景内、资料与两项互动同列、气泡不遮挡小舟、气泡关闭后没有空白占位。

- [ ] **Step 6: 提交实现。**

```bash
git add miniprogram/pages/companion/companion.wxml \
  miniprogram/pages/companion/companion.wxss \
  tests/pages/companion-page.test.js
git commit -m "feat: refine pet home scene layout"
```
