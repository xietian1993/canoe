const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const {
  createPetRoomSceneDefinition
} = require('../../miniprogram/components/pet-room-scene/pet-room-scene')

function instance(properties) {
  const definition = createPetRoomSceneDefinition()
  return {
    properties,
    data: {},
    setData(next) {
      Object.assign(this.data, next)
    },
    observers: definition.observers
  }
}

test('room scene retains baseline decor and ignores unknown IDs', () => {
  const component = instance({
    unlockedItems: ['leaf-plant', 'not-a-room-item'],
    reducedMotion: false
  })

  component.observers.unlockedItems.call(component, component.properties.unlockedItems)

  assert.deepEqual(component.data.visibleItemIds, [
    'compact-desk',
    'desk-vase',
    'leaf-plant'
  ])
})

test('room scene source is behind the avatar and reduced motion disables animation', () => {
  const root = path.resolve(__dirname, '../../miniprogram/components/pet-room-scene')
  const source = fs.readFileSync(path.join(root, 'pet-room-scene.wxss'), 'utf8')
  const markup = fs.readFileSync(path.join(root, 'pet-room-scene.wxml'), 'utf8')

  assert.match(source, /z-index:\s*1/)
  assert.match(source, /pet-room-scene--reduced[\s\S]*animation:\s*none/)
  assert.doesNotMatch(source, /setInterval|setTimeout/)
  for (const asset of [
    'compact-desk-vase-v3.png',
    'wall-pegboard-v3.png',
    'open-fridge-v3.png'
  ]) {
    assert.match(markup, new RegExp(asset.replace('.', '\\.')))
    assert.equal(fs.existsSync(path.resolve(root, '../../assets/pet/room', asset)), true)
  }
})

test('lower room decor reserves the companion control row', () => {
  const root = path.resolve(__dirname, '../../miniprogram/components/pet-room-scene')
  const source = fs.readFileSync(path.join(root, 'pet-room-scene.wxss'), 'utf8')

  for (const [className, minimumBottom] of [
    ['desk-base', 192],
    ['cushion', 176],
    ['fridge', 152]
  ]) {
    const match = source.match(new RegExp(`\\.pet-room-scene__${className}[^}]*bottom:\\s*(\\d+)rpx`))
    assert.ok(match, `missing bottom anchor for ${className}`)
    assert.ok(Number(match[1]) >= minimumBottom, `${className} must remain above the control row`)
  }
})

test('room anchors give the desk, pegboard, and fridge a readable footprint', () => {
  const root = path.resolve(__dirname, '../../miniprogram/components/pet-room-scene')
  const source = fs.readFileSync(path.join(root, 'pet-room-scene.wxss'), 'utf8')
  const markup = fs.readFileSync(path.join(root, 'pet-room-scene.wxml'), 'utf8')

  for (const [className, property, minimum] of [
    ['desk-base', 'width', 360],
    ['pegboard', 'width', 280],
    ['fridge', 'width', 220]
  ]) {
    const match = source.match(new RegExp(`\\.pet-room-scene__${className}[^}]*${property}:\\s*(\\d+)rpx`))
    assert.ok(match, `missing ${property} anchor for ${className}`)
    assert.ok(Number(match[1]) >= minimum, `${className} should have enough room for its furnishings`)
  }

  assert.match(source, /pet-room-scene__notebook[^}]*z-index:\s*2/)
  assert.match(markup, /pet-room-scene__desk-base[^>]*mode="scaleToFill"/)
})
