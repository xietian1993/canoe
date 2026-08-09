## Context

小舟的水彩头像已有独立图层和动作。将桌子、墙面和冰箱继续塞入 pet-avatar 会把家具定位、宠物表情、触摸热点和气泡避让混在同一个组件中，难以安全扩展。因此房间成为独立的被动视觉层。

## Goals / Non-Goals

**Goals:**

- 每位用户进入小屋时都有小窄桌和花瓶。
- 以既有本机记录总数逐步展示更多有位置的水彩居家物件。
- 小舟、房间和气泡分别以 z-index 3、1、4 渲染，保持气泡与小舟的既有安全间隙。
- 在资料页用桌边日常、墙面收纳、厨房储物、安静地面四组说明成长。

**Non-Goals:**

- 不做拖拽、购买、连续签到、惩罚、食材互动、医疗建议、饮食建议、后台计时器、音频或 GIF。
- 不新增本机存储、账号、网络、云端或个人医疗信息字段。

## Decisions

### 本机派生目录

pet-room 导出不可变的 PET_ROOM_ITEMS。compact-desk 和 desk-vase 的 requiredCount 为 0、initial 为 true。其余节点为：

| 记录数 | ID | 物件 |
| ---: | --- | --- |
| 3 | leaf-plant | 桌边小盆栽 |
| 5 | warm-lamp | 暖光台灯 |
| 8 | moon-cushion | 月亮坐垫 |
| 10 | reading-notebook | 阅读本 |
| 22–70 | wall-pegboard, wall-shelves, book-set, photo-frame, headphone-hook, storage-basket | 墙面收纳 |
| 85–168 | fridge-shell, freezer-shelf, fruit-shelf, vegetable-drawer, pantry-jars | 厨房储物 |
| 200 | floor-plant | 低矮绿植 |

derivePetRoomItems 只接受安全的非负整数，按目录顺序计算前置物件，并返回新的对象副本。它不改变 PET_ROOM_ITEMS、PetProgressV1 或任何仓库数据。

### 场景图层

pet-room-scene 接收 unlockedItems 和 reducedMotion。它总显示小窄桌与花瓶，过滤未知 ID，且只在对应节点已解锁时显示其它物件。三张透明 PNG 均经色键移除背景并缩放为 160px 边长：compact-desk-vase-v3、wall-pegboard-v3、open-fridge-v3。书、相框、耳机挂钩、食材格等是轻量 WXSS 层，避免大量素材增加主包体积。

场景整体和每个房间物件使用 z-index 1、pointer-events none。普通模式只使用一次性的 room-item-settle 动画；减少动态模式禁用动画。

### 页面兼容

宠物小屋控制器把 roomItems 与既有 rewards 一并返回。页面为场景派生 roomUnlockedItems；现有 unlockedItems 继续保留给头像互动逻辑，以免改变既有 API，但头像 WXML 只保留围巾别针的视觉穿戴，植物、台灯和坐垫改由房间场景渲染。

资料页使用 groupPetRoomItems 显示四组陈设。初始物件显示“初始陈设”，其它物件显示所需记录数；无百分比进度或压力文案。

## Risks / Trade-offs

- [新增图片增加主包] → 仅加入三张缩放后的 PNG，合计约 65 KiB，并以发布校验检查主包预算。
- [既有物件互动 ID 仍存在] → 保留交互兼容性，但装饰不再拥有抢占触摸的可见热点，用户始终可以直接与小舟互动。
- [大字模式降低场景可用宽度] → 场景为绝对背景，不参与任务、按钮和文本布局；在窄屏和三档字号中检查可达性。
