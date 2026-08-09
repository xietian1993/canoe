const { PET_ROOM_ITEMS } = require('../../domain/pet-room')
const { PET_ROOM_SCENE_ASSETS } = require('./pet-room-scene-assets')

const BASELINE_ITEM_IDS = Object.freeze(['compact-desk', 'desk-vase'])
const ROOM_ITEM_IDS = new Set(PET_ROOM_ITEMS.map((item) => item.id))

function normalizeVisibleItemIds(value) {
  const requested = new Set(Array.isArray(value) ? value.filter((id) => ROOM_ITEM_IDS.has(id)) : [])
  return PET_ROOM_ITEMS
    .filter((item) => BASELINE_ITEM_IDS.includes(item.id) || requested.has(item.id))
    .map((item) => item.id)
}

function visibleItemData(value) {
  const visibleItemIds = normalizeVisibleItemIds(value)
  const visible = new Set(visibleItemIds)
  return {
    visibleItemIds,
    showPlant: visible.has('leaf-plant'),
    showLamp: visible.has('warm-lamp'),
    showCushion: visible.has('moon-cushion'),
    showNotebook: visible.has('reading-notebook'),
    showPegboard: visible.has('wall-pegboard'),
    showShelves: visible.has('wall-shelves'),
    showBooks: visible.has('book-set'),
    showFrame: visible.has('photo-frame'),
    showHeadphones: visible.has('headphone-hook'),
    showBasket: visible.has('storage-basket'),
    showFridge: visible.has('fridge-shell'),
    showFreezer: visible.has('freezer-shelf'),
    showFruit: visible.has('fruit-shelf'),
    showVegetables: visible.has('vegetable-drawer'),
    showPantry: visible.has('pantry-jars'),
    showFloorPlant: visible.has('floor-plant')
  }
}

function createPetRoomSceneDefinition() {
  return {
    properties: {
      unlockedItems: { type: Array, value: [] },
      reducedMotion: { type: Boolean, value: false }
    },
    data: {
      assets: PET_ROOM_SCENE_ASSETS,
      ...visibleItemData([])
    },
    observers: {
      unlockedItems(value) {
        this.setData(visibleItemData(value))
      }
    }
  }
}

if (typeof Component === 'function') Component(createPetRoomSceneDefinition())

module.exports = {
  createPetRoomSceneDefinition,
  normalizeVisibleItemIds
}
