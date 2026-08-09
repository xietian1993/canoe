# 小舟小屋居家工作角成长实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为宠物小屋加入基于累计健康记录数的水彩居家工作角；小窄桌和花瓶作为初始陈设始终显示。

**Architecture:** 新建 pet-room 领域模块来派生房间物件，并以 pet-room-scene 组件独立渲染家具。pet-avatar 只保留小舟本体与围巾别针；宠物小屋把房间置于头像和气泡下层，宠物资料页按区域展示解锁。

**Tech Stack:** 微信小程序 WXML/WXSS/JavaScript、Node 内置测试运行器、透明水彩 PNG、OpenSpec 1.4.1。

## Global Constraints

- compact-desk 和 desk-vase 为 requiredCount: 0 的初始物件，不占成长节点。
- 只用 PetProgressV1 的记录总数解锁；不读备注、方案名、结果、剂量或其它医疗信息。
- 保留既有 1、3、5、8、12、18 节点含义：gentle-nod、leaf-plant、warm-lamp、moon-cushion、scarf-pin、gentle-welcome。
- 新增节点依次为 10 reading-notebook、22 wall-pegboard、28 wall-shelves、36 book-set、45 photo-frame、56 headphone-hook、70 storage-basket、85 fridge-shell、102 freezer-shelf、120 fruit-shelf、142 vegetable-drawer、168 pantry-jars、200 floor-plant。
- 房间、小舟、气泡的 z-index 固定为 1、3、4；气泡继续保留 96rpx 小舟安全间隙。
- 不做拖拽、购买、连续签到、食材交互、后台定时器、GIF 或音频；减少动态时显示静态最终状态。
- 主包保持在 1.8 MiB（1844 KiB）预算内。

---

### Task 1: 房间成长领域

**Files:**
- Create: miniprogram/domain/pet-room.js
- Create: tests/domain/pet-room.test.js
- Modify: tests/domain/pet-companion.test.js

**Interfaces:**
- Produces PET_ROOM_ITEMS, PET_ROOM_GROUPS, derivePetRoomItems(recordCount) and groupPetRoomItems(items).
- derivePetRoomItems returns immutable-catalog copies with id, label, requiredCount, initial, zone, requires, kind, assetKey, alt and unlocked.
- groupPetRoomItems returns desk, wall, kitchen, floor in that order.

- [ ] **Step 1: Write the failing tests**

Create tests/domain/pet-room.test.js:

~~~js
const test = require('node:test')
const assert = require('node:assert/strict')
const { PET_ROOM_ITEMS, derivePetRoomItems, groupPetRoomItems } = require('../../miniprogram/domain/pet-room')

test('room begins with the compact desk and flower vase but no earned furniture', () => {
  const items = derivePetRoomItems(0)
  assert.deepEqual(items.filter((item) => item.unlocked).map((item) => item.id), ['compact-desk', 'desk-vase'])
  assert.equal(items.find((item) => item.id === 'compact-desk').initial, true)
  assert.equal(items.find((item) => item.id === 'warm-lamp').unlocked, false)
  assert.equal(PET_ROOM_ITEMS.every((item) => !Object.hasOwn(item, 'unlocked')), true)
})

test('room unlocks retained milestones and prerequisite furniture in a stable order', () => {
  assert.deepEqual(derivePetRoomItems(142).filter((item) => item.unlocked).map((item) => item.id), [
    'compact-desk', 'desk-vase', 'leaf-plant', 'warm-lamp', 'moon-cushion',
    'reading-notebook', 'wall-pegboard', 'wall-shelves', 'book-set', 'photo-frame',
    'headphone-hook', 'storage-basket', 'fridge-shell', 'freezer-shelf',
    'fruit-shelf', 'vegetable-drawer'
  ])
})

test('room normalizes unsafe counts and groups four fixed zones', () => {
  assert.deepEqual(derivePetRoomItems(-1), derivePetRoomItems(0))
  assert.deepEqual(derivePetRoomItems('85'), derivePetRoomItems(0))
  const groups = groupPetRoomItems(derivePetRoomItems(85))
  assert.deepEqual(groups.map((group) => group.id), ['desk', 'wall', 'kitchen', 'floor'])
  assert.deepEqual(groups.find((group) => group.id === 'kitchen').items.filter((item) => item.unlocked).map((item) => item.id), ['fridge-shell'])
})
~~~

Append an assertion to tests/domain/pet-companion.test.js that derivePetRewards(18) still returns precisely the current six IDs.

- [ ] **Step 2: Run the tests to verify they fail**

Run: node --test tests/domain/pet-room.test.js tests/domain/pet-companion.test.js

Expected: FAIL because miniprogram/domain/pet-room.js is absent; legacy reward tests remain green.

- [ ] **Step 3: Implement the pure catalog**

Create a frozen catalog. Include compact-desk and desk-vase first with requiredCount 0 and initial true. Preserve leaf-plant at 3 and warm-lamp at 5, using their existing IDs. Each earned child specifies its predecessor: wall-shelves requires wall-pegboard; book-set and photo-frame require wall-shelves; freezer-shelf, fruit-shelf, vegetable-drawer and pantry-jars require fridge-shell. Normalize non-safe counts to zero and never mutate the catalog or caller array.

- [ ] **Step 4: Run the tests to verify they pass**

Run: node --test tests/domain/pet-room.test.js tests/domain/pet-companion.test.js

Expected: PASS.

- [ ] **Step 5: Commit**

~~~bash
git add miniprogram/domain/pet-room.js tests/domain/pet-room.test.js tests/domain/pet-companion.test.js
git commit -m "feat: derive pet room growth"
~~~

### Task 2: 水彩房间场景组件和资源

**Files:**
- Create: miniprogram/components/pet-room-scene/pet-room-scene.json
- Create: miniprogram/components/pet-room-scene/pet-room-scene.js
- Create: miniprogram/components/pet-room-scene/pet-room-scene.wxml
- Create: miniprogram/components/pet-room-scene/pet-room-scene.wxss
- Create: miniprogram/components/pet-room-scene/pet-room-scene-assets.js
- Create: miniprogram/assets/pet/room/compact-desk-vase-v3.png
- Create: miniprogram/assets/pet/room/wall-pegboard-v3.png
- Create: miniprogram/assets/pet/room/open-fridge-v3.png
- Create: tests/components/pet-room-scene.test.js

**Interfaces:**
- Consumes unlockedItems: string[] and reducedMotion: boolean.
- Exports createPetRoomSceneDefinition and PET_ROOM_SCENE_ASSETS.
- It has no storage, event, medical copy or timer.

- [ ] **Step 1: Write the failing component tests**

Create tests/components/pet-room-scene.test.js:

~~~js
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createPetRoomSceneDefinition } = require('../../miniprogram/components/pet-room-scene/pet-room-scene')

function instance(properties) {
  const definition = createPetRoomSceneDefinition()
  return { properties, data: {}, setData(next) { Object.assign(this.data, next) }, observers: definition.observers }
}

test('room scene retains baseline decor and ignores unknown IDs', () => {
  const component = instance({ unlockedItems: ['leaf-plant', 'not-a-room-item'], reducedMotion: false })
  component.observers.unlockedItems.call(component, component.properties.unlockedItems)
  assert.deepEqual(component.data.visibleItemIds, ['compact-desk', 'desk-vase', 'leaf-plant'])
})

test('room scene source is behind the avatar and reduced motion disables animation', () => {
  const root = path.resolve(__dirname, '../../miniprogram/components/pet-room-scene')
  const source = fs.readFileSync(path.join(root, 'pet-room-scene.wxss'), 'utf8')
  const markup = fs.readFileSync(path.join(root, 'pet-room-scene.wxml'), 'utf8')
  assert.match(source, /z-index:\s*1/)
  assert.match(source, /pet-room-scene--reduced[\s\S]*animation:\s*none/)
  assert.doesNotMatch(source, /setInterval|setTimeout/)
  for (const asset of ['compact-desk-vase-v3.png', 'wall-pegboard-v3.png', 'open-fridge-v3.png']) {
    assert.match(markup, new RegExp(asset.replace('.', '\\.')))
    assert.equal(fs.existsSync(path.resolve(root, '../../assets/pet/room', asset)), true)
  }
})
~~~

- [ ] **Step 2: Run the test to verify it fails**

Run: node --test tests/components/pet-room-scene.test.js

Expected: FAIL because the component and its assets do not exist.

- [ ] **Step 3: Generate and validate watercolour layers**

Use the built-in image-generation tool in three separate calls. For each generated asset, use a uniform #00ff00 chroma-key background, remove it with the installed remove_chroma_key.py helper, inspect the alpha output, and save the selected PNG at its path above. Prompts:

~~~text
Use case: illustration-story
Asset type: transparent mini-program room decoration layer
Primary request: a single hand-painted watercolor cutout of a small warm wooden side desk with one simple ceramic flower vase and two pale flowers; no people, no pets
Scene/backdrop: perfectly flat solid #00ff00 chroma-key background for background removal
Style/medium: soft handmade watercolor, gentle paper grain, matching a calm pale yellow and lavender digital pet app
Composition/framing: front three-quarter view, centered, generous empty padding, no cast shadow
Constraints: no text, no watermark, no frame, no green in the subject
~~~

For the other two calls replace only Primary request with:

- a rectangular wooden pegboard with two tiny shelves, a small framed photograph, a few books, a hook and an empty woven basket
- a small open pale sage refrigerator, visible but empty shelves, no food

Confirm the three files have alpha corners and combined size below 450 KiB.

- [ ] **Step 4: Implement the component**

Register component: true. Normalize incoming IDs against PET_ROOM_ITEMS. Always put compact-desk and desk-vase in visibleItemIds; add known incoming IDs in catalog order. Make WXML always render compact-desk-vase, and render pegboard/fridge only when their IDs are visible. Render existing leaf-plant, warm-lamp and moon-cushion assets in this component, not in pet-avatar; preserve scarf-pin in pet-avatar. Use CSS for reading-notebook, books, frame, hook, basket and refrigerator food details. All scene layers use z-index 1 and pointer-events none. Use one room-item-settle keyframe; .pet-room-scene--reduced disables every animation.

- [ ] **Step 5: Run component checks**

Run: node --test tests/components/pet-room-scene.test.js tests/static/components.test.js

Expected: PASS.

- [ ] **Step 6: Commit**

~~~bash
git add miniprogram/components/pet-room-scene miniprogram/assets/pet/room tests/components/pet-room-scene.test.js
git commit -m "feat: add watercolor pet room scene"
~~~

### Task 3: 小屋页面接入与头像职责收敛

**Files:**
- Modify: miniprogram/components/pet-avatar/pet-avatar.js
- Modify: miniprogram/components/pet-avatar/pet-avatar.wxml
- Modify: miniprogram/components/pet-avatar/pet-avatar.wxss
- Modify: miniprogram/pages/companion/companion.json
- Modify: miniprogram/pages/companion/companion.js
- Modify: miniprogram/pages/companion/companion.wxml
- Modify: miniprogram/pages/companion/companion.wxss
- Modify: tests/pages/companion-page.test.js

**Interfaces:**
- Home controller returns roomItems from derivePetRoomItems(recordCount).
- Page data adds roomItems and roomUnlockedItems.
- Avatar unlockedItems retains the existing interaction IDs for compatibility, but it visually renders only the scarf pin; room decorations render only in pet-room-scene.

- [ ] **Step 1: Write failing integration tests**

Add to tests/pages/companion-page.test.js:

~~~js
assert.deepEqual(result.data.roomItems.filter((item) => item.unlocked).map((item) => item.id), [
  'compact-desk', 'desk-vase', 'leaf-plant'
])

page.applyPetHomeView({
  profile: { nickname: '小舟', reducedMotion: false },
  recordCount: 12,
  rewards: derivePetRewards(12),
  roomItems: derivePetRoomItems(12),
  tasks: []
})
assert.deepEqual(page.data.roomUnlockedItems, [
  'compact-desk', 'desk-vase', 'leaf-plant', 'warm-lamp', 'moon-cushion', 'reading-notebook'
])
assert.deepEqual(page.data.unlockedItems, ['leaf-plant', 'warm-lamp', 'moon-cushion', 'scarf-pin'])
~~~

Add source assertions that companion.json registers pet-room-scene; WXML binds roomUnlockedItems before the avatar; room CSS has z-index 1 while avatar and speech retain 3 and 4.

- [ ] **Step 2: Run the integration tests to verify they fail**

Run: node --test tests/pages/companion-page.test.js

Expected: FAIL because room data and component binding are absent.

- [ ] **Step 3: Implement the integration**

Import derivePetRoomItems. Controller returns roomItems. Page defaults are roomItems: derivePetRoomItems(0) and roomUnlockedItems: ['compact-desk', 'desk-vase']; applyPetHomeView maps unlocked IDs to roomUnlockedItems. Keep unlockedInteractionItems unchanged to preserve the current interaction data contract, but remove plant/lamp/cushion item images from pet-avatar so only the scarf pin remains visually attached to 小舟. Register and place pet-room-scene immediately before pet-avatar; style it absolute, inset 0, z-index 1 and pointer-events none.

- [ ] **Step 4: Run the integration tests to verify they pass**

Run: node --test tests/pages/companion-page.test.js tests/domain/pet-room.test.js tests/components/pet-room-scene.test.js

Expected: PASS.

- [ ] **Step 5: Commit**

~~~bash
git add miniprogram/components/pet-avatar miniprogram/pages/companion tests/pages/companion-page.test.js
git commit -m "feat: show pet room in companion home"
~~~

### Task 4: 宠物资料页分区陈列

**Files:**
- Modify: miniprogram/pages/pet-profile/pet-profile.js
- Modify: miniprogram/pages/pet-profile/pet-profile.wxml
- Modify: miniprogram/pages/pet-profile/pet-profile.wxss
- Modify: tests/pages/pet-profile-page.test.js

**Interfaces:**
- Profile controller consumes derivePetRoomItems and groupPetRoomItems, exposing roomGroups with desk, wall, kitchen and floor sections.

- [ ] **Step 1: Write failing profile tests**

Add:

~~~js
assert.deepEqual(result.data.roomGroups.map((group) => group.label), ['桌边日常', '墙面收纳', '厨房储物', '安静地面'])
assert.deepEqual(result.data.roomGroups[0].items.filter((item) => item.unlocked).map((item) => item.id), [
  'compact-desk', 'desk-vase', 'leaf-plant'
])
~~~

Require the WXML terms 小屋陈设, 初始陈设, wx:for="{{roomGroups}}" and existing virtual identity copy.

- [ ] **Step 2: Run the profile tests to verify they fail**

Run: node --test tests/pages/pet-profile-page.test.js

Expected: FAIL because roomGroups and grouped markup do not exist.

- [ ] **Step 3: Implement grouped display**

In the controller derive and group room items from recordCount. Carry roomGroups into page data. Add a card titled 小屋陈设 after the existing growth card. For each group, use an existing reward row: display item.label, 初始陈设 for item.initial otherwise item.requiredCount + 条记录, and 已摆放 or 还未解锁. Add only heading/spacing styles; add no progress percentage or pressure wording.

- [ ] **Step 4: Run profile tests to verify they pass**

Run: node --test tests/pages/pet-profile-page.test.js tests/domain/pet-room.test.js

Expected: PASS.

- [ ] **Step 5: Commit**

~~~bash
git add miniprogram/pages/pet-profile tests/pages/pet-profile-page.test.js
git commit -m "feat: group pet room unlocks in profile"
~~~

### Task 5: OpenSpec、包体与开发者工具验证

**Files:**
- Create: openspec/changes/add-pet-room-growth/proposal.md
- Create: openspec/changes/add-pet-room-growth/design.md
- Create: openspec/changes/add-pet-room-growth/tasks.md
- Modify: docs/superpowers/specs/2026-08-05-pet-room-growth-design.md
- Modify: docs/superpowers/plans/2026-08-05-pet-room-growth.md

- [ ] **Step 1: Add OpenSpec documentation**

Create change add-pet-room-growth. Proposal states local-only, no API/account/cloud/medical-decision capability. Design names pet-room and pet-room-scene, two initial objects, all thresholds, retained IDs and z-index 1/3/4 ordering. Tasks list automated tests, 1844 KiB budget, standard/large/extra-large/narrow checks and developer-tool compile.

- [ ] **Step 2: Run full validation**

~~~bash
npm test
npm run verify
openspec validate add-pet-room-growth --strict
git diff --check
du -sk miniprogram
~~~

Expected: all commands exit 0 and the final number is below 1844.

- [ ] **Step 3: Compile in WeChat Developer Tools**

Compile /Users/xietian/Documents/protection/canoe/.worktrees/pet-bubble-fix with the official CLI. Inspect fresh output for pet-room-scene, companion, pet-profile, asset path and WXSS errors. Inspect standard, large, extra-large and 340px narrow simulator renderings: room art must remain behind 小舟, with controls and tasks reachable.

- [ ] **Step 4: Mark documentation and commit**

Mark all plan/OpenSpec checkboxes only after the preceding commands succeed, then:

~~~bash
git add docs/superpowers/specs/2026-08-05-pet-room-growth-design.md docs/superpowers/plans/2026-08-05-pet-room-growth.md openspec/changes/add-pet-room-growth
git commit -m "docs: specify pet room growth"
~~~

## Self-Review

- **Spec coverage:** Task 1 covers local derived data and compatibility; Task 2 covers baseline furniture, watercolour layers, reduced motion and no timer; Task 3 covers safe layering; Task 4 covers grouped user-facing unlocks; Task 5 covers privacy, package budget, OpenSpec and developer-tool verification.
- **Placeholder scan:** Every task includes files, interfaces, a failing test, the failure command, implementation details and a passing verification command.
- **Type consistency:** derivePetRoomItems creates roomItems; roomUnlockedItems is the ID list passed only to pet-room-scene; avatar unlockedItems preserves the legacy interaction IDs while its WXML renders only the scarf pin.
