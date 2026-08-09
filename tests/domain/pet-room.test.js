const test = require('node:test')
const assert = require('node:assert/strict')

const {
  PET_ROOM_ITEMS,
  derivePetRoomItems,
  groupPetRoomItems
} = require('../../miniprogram/domain/pet-room')

test('room begins with the compact desk and flower vase but no earned furniture', () => {
  const items = derivePetRoomItems(0)
  assert.deepEqual(items.filter((item) => item.unlocked).map((item) => item.id), [
    'compact-desk',
    'desk-vase'
  ])
  assert.equal(items.find((item) => item.id === 'compact-desk').initial, true)
  assert.equal(items.find((item) => item.id === 'warm-lamp').unlocked, false)
  assert.equal(PET_ROOM_ITEMS.every((item) => !Object.hasOwn(item, 'unlocked')), true)
})

test('room unlocks retained milestones and prerequisite furniture in a stable order', () => {
  assert.deepEqual(derivePetRoomItems(142).filter((item) => item.unlocked).map((item) => item.id), [
    'compact-desk',
    'desk-vase',
    'leaf-plant',
    'warm-lamp',
    'moon-cushion',
    'reading-notebook',
    'wall-pegboard',
    'wall-shelves',
    'book-set',
    'photo-frame',
    'headphone-hook',
    'storage-basket',
    'fridge-shell',
    'freezer-shelf',
    'fruit-shelf',
    'vegetable-drawer'
  ])
  assert.equal(derivePetRoomItems(142).find((item) => item.id === 'pantry-jars').unlocked, false)
})

test('room normalizes unsafe counts and groups four fixed zones', () => {
  assert.deepEqual(derivePetRoomItems(-1), derivePetRoomItems(0))
  assert.deepEqual(derivePetRoomItems('85'), derivePetRoomItems(0))

  const groups = groupPetRoomItems(derivePetRoomItems(85))
  assert.deepEqual(groups.map((group) => group.id), ['desk', 'wall', 'kitchen', 'floor'])
  assert.deepEqual(
    groups.find((group) => group.id === 'kitchen').items.filter((item) => item.unlocked).map((item) => item.id),
    ['fridge-shell']
  )
})
