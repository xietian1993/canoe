const { effectivePetLevel, derivePetLevel, normalizeRecordCount } = require('./pet-growth')

const PET_ROOM_GROUPS = Object.freeze([
  Object.freeze({ id: 'desk', label: '桌边日常' }),
  Object.freeze({ id: 'wall', label: '墙面收纳' }),
  Object.freeze({ id: 'kitchen', label: '厨房储物' }),
  Object.freeze({ id: 'floor', label: '安静地面' })
])

const PET_ROOM_ITEMS = Object.freeze([
  Object.freeze({
    id: 'compact-desk', label: '小窄桌', requiredCount: 0, initial: true,
    zone: 'desk', requires: Object.freeze([]), kind: 'decoration',
    assetKey: 'compactDeskVase', alt: '一张靠墙的小窄桌'
  }),
  Object.freeze({
    id: 'desk-vase', label: '小花瓶', requiredCount: 0, initial: true,
    zone: 'desk', requires: Object.freeze(['compact-desk']), kind: 'decoration',
    assetKey: 'compactDeskVase', alt: '小窄桌上的花瓶'
  }),
  Object.freeze({
    id: 'leaf-plant', label: '桌边小盆栽', requiredCount: 3, initial: false,
    zone: 'desk', requires: Object.freeze(['compact-desk']), kind: 'decoration',
    assetKey: 'leafPlant', alt: '小窄桌旁的叶片盆栽'
  }),
  Object.freeze({
    id: 'warm-lamp', label: '暖光台灯', requiredCount: 5, initial: false,
    zone: 'desk', requires: Object.freeze(['compact-desk']), kind: 'decoration',
    assetKey: 'warmLamp', alt: '小窄桌上的暖光台灯'
  }),
  Object.freeze({
    id: 'moon-cushion', label: '月亮坐垫', requiredCount: 8, initial: false,
    zone: 'floor', requires: Object.freeze([]), kind: 'decoration',
    assetKey: 'moonCushion', alt: '小舟身边的月亮坐垫'
  }),
  Object.freeze({
    id: 'reading-notebook', label: '阅读本', requiredCount: 10, initial: false,
    zone: 'desk', requires: Object.freeze(['compact-desk']), kind: 'decoration',
    assetKey: 'readingNotebook', alt: '小窄桌上的阅读本'
  }),
  Object.freeze({
    id: 'wall-pegboard', label: '墙面洞洞板', requiredCount: 22, initial: false,
    zone: 'wall', requires: Object.freeze([]), kind: 'decoration',
    assetKey: 'wallPegboard', alt: '墙上的木质洞洞板'
  }),
  Object.freeze({
    id: 'wall-shelves', label: '两层小搁板', requiredCount: 28, initial: false,
    zone: 'wall', requires: Object.freeze(['wall-pegboard']), kind: 'decoration',
    assetKey: 'wallPegboard', alt: '洞洞板上的两层小搁板'
  }),
  Object.freeze({
    id: 'book-set', label: '四本小书', requiredCount: 36, initial: false,
    zone: 'wall', requires: Object.freeze(['wall-shelves']), kind: 'decoration',
    assetKey: 'bookSet', alt: '小搁板上的四本书'
  }),
  Object.freeze({
    id: 'photo-frame', label: '小相框', requiredCount: 45, initial: false,
    zone: 'wall', requires: Object.freeze(['wall-shelves']), kind: 'decoration',
    assetKey: 'photoFrame', alt: '小搁板上的相框'
  }),
  Object.freeze({
    id: 'headphone-hook', label: '耳机挂钩', requiredCount: 56, initial: false,
    zone: 'wall', requires: Object.freeze(['wall-pegboard']), kind: 'decoration',
    assetKey: 'headphoneHook', alt: '洞洞板上的耳机挂钩'
  }),
  Object.freeze({
    id: 'storage-basket', label: '藤编收纳篮', requiredCount: 70, initial: false,
    zone: 'wall', requires: Object.freeze(['wall-pegboard']), kind: 'decoration',
    assetKey: 'storageBasket', alt: '洞洞板上的藤编收纳篮'
  }),
  Object.freeze({
    id: 'fridge-shell', label: '小冰箱', requiredCount: 85, initial: false,
    zone: 'kitchen', requires: Object.freeze([]), kind: 'decoration',
    assetKey: 'openFridge', alt: '一台打开的小冰箱'
  }),
  Object.freeze({
    id: 'freezer-shelf', label: '冷冻小格', requiredCount: 102, initial: false,
    zone: 'kitchen', requires: Object.freeze(['fridge-shell']), kind: 'decoration',
    assetKey: 'freezerShelf', alt: '冰箱里的冷冻小格'
  }),
  Object.freeze({
    id: 'fruit-shelf', label: '水果保鲜格', requiredCount: 120, initial: false,
    zone: 'kitchen', requires: Object.freeze(['fridge-shell']), kind: 'decoration',
    assetKey: 'fruitShelf', alt: '冰箱里的水果保鲜格'
  }),
  Object.freeze({
    id: 'vegetable-drawer', label: '蔬菜抽屉', requiredCount: 142, initial: false,
    zone: 'kitchen', requires: Object.freeze(['fridge-shell']), kind: 'decoration',
    assetKey: 'vegetableDrawer', alt: '冰箱里的蔬菜抽屉'
  }),
  Object.freeze({
    id: 'pantry-jars', label: '三只食材瓶罐', requiredCount: 168, initial: false,
    zone: 'kitchen', requires: Object.freeze(['fridge-shell']), kind: 'decoration',
    assetKey: 'pantryJars', alt: '冰箱里的三只食材瓶罐'
  }),
  Object.freeze({
    id: 'floor-plant', label: '低矮绿植', requiredCount: 200, initial: false,
    zone: 'floor', requires: Object.freeze([]), kind: 'decoration',
    assetKey: 'floorPlant', alt: '安静角落的一盆低矮绿植'
  })
])

const PET_ROOM_ITEM_IDS = new Set(PET_ROOM_ITEMS.map((item) => item.id))

function derivePetRoomItems(recordCount, cachedLevel) {
  const count = normalizeRecordCount(recordCount)
  const level = effectivePetLevel(count, cachedLevel)
  const unlockedIds = new Set()
  return PET_ROOM_ITEMS.map((item) => {
    const requiredLevel = item.requiredLevel || derivePetLevel(item.requiredCount)
    const countEligible = item.requiredCount === undefined || count >= item.requiredCount
    const unlocked = countEligible && level >= requiredLevel && item.requires.every((id) => unlockedIds.has(id))
    if (unlocked) unlockedIds.add(item.id)
    return {
      id: item.id,
      label: item.label,
      requiredCount: item.requiredCount,
      requiredLevel,
      unlockLabel: item.initial
        ? '初始陈设'
        : item.requiredCount === undefined
          ? `达到等级 ${requiredLevel}`
          : `${item.requiredCount} 条记录`,
      initial: item.initial,
      zone: item.zone,
      requires: [...item.requires],
      kind: item.kind,
      assetKey: item.assetKey,
      alt: item.alt,
      unlocked
    }
  })
}

function groupPetRoomItems(items) {
  const inputById = new Map(
    (Array.isArray(items) ? items : [])
      .filter((item) => item && typeof item === 'object' && PET_ROOM_ITEM_IDS.has(item.id))
      .map((item) => [item.id, item])
  )
  return PET_ROOM_GROUPS.map((group) => ({
    id: group.id,
    label: group.label,
    items: PET_ROOM_ITEMS
      .filter((item) => item.zone === group.id)
      .map((item) => inputById.get(item.id))
      .filter(Boolean)
  }))
}

module.exports = {
  PET_ROOM_GROUPS,
  PET_ROOM_ITEMS,
  derivePetRoomItems,
  groupPetRoomItems
}
