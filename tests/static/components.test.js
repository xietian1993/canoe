const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const zlib = require('node:zlib')

const { parsePng, verifyComponents, verifySinglePetRenderer, verifyVisualAssets } = require('../../scripts/verify-miniprogram')
const { NAV_ITEMS, createBottomNavDefinition } = require('../../miniprogram/components/bottom-nav/bottom-nav')
const { buildStageTopology } = require('../../miniprogram/components/stage-path/stage-path')
const { STAGES } = require('../../miniprogram/domain/stages')
const {
  PET_EXPRESSIONS,
  PET_MOTIONS,
  createPetAvatarDefinition,
  normalizeExpression,
  normalizeInteractionMode,
  normalizeMotion,
  normalizeSize
} = require('../../miniprogram/components/pet-avatar/pet-avatar')
const { PET_LAYER_ASSETS } = require('../../miniprogram/components/pet-avatar/pet-avatar-assets')

const REQUIRED_PET_LAYERS = [
  'body', 'head', 'earLeft', 'earRight', 'armLeft', 'armRight',
  'eyesOpen', 'eyesClosed', 'mouthNeutral', 'mouthSmile',
  'mouthConcerned', 'cheeks', 'scarf', 'fallback'
]
const REQUIRED_PET_LAYER_FILES = [
  'pet-body.png',
  'pet-head.png',
  'pet-ear-left.png',
  'pet-ear-right.png',
  'pet-arm-left.png',
  'pet-arm-right.png',
  'pet-eyes-open.png',
  'pet-eyes-closed.png',
  'pet-mouth-neutral.png',
  'pet-mouth-smile.png',
  'pet-mouth-concerned.png',
  'pet-cheeks.png',
  'pet-scarf.png',
  'pet-static-fallback.png'
].map((file) => `miniprogram/assets/pet/avatar-v2/${file}`)

function pngChunk(type, data) {
  const chunk = Buffer.alloc(12 + data.length)
  chunk.writeUInt32BE(data.length, 0)
  chunk.write(type, 4, 4, 'ascii')
  data.copy(chunk, 8)
  return chunk
}

function pngFixture({ width = 1, height = 1, ihdrLength = 13, decompressed = Buffer.from([0, 0, 0, 0, 0]) } = {}) {
  const ihdr = Buffer.alloc(ihdrLength)
  if (ihdrLength >= 13) {
    ihdr.writeUInt32BE(width, 0)
    ihdr.writeUInt32BE(height, 4)
    ihdr[8] = 8
    ihdr[9] = 6
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(decompressed)),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

test('release sources keep pet-avatar as the single runtime pet renderer', () => {
  const result = verifySinglePetRenderer(path.resolve(__dirname, '../..'))

  assert.equal(result.ok, true, result.errors.join('\n'))
})

test('shared components expose complete four-file sets', () => {
  const result = verifyComponents(path.resolve(__dirname, '../..'), [
    'state-panel',
    'privacy-card',
    'bottom-nav',
    'pet-avatar',
    'stage-path'
  ])

  assert.equal(result.ok, true, result.errors.join('\n'))
})

test('bottom navigation resolves both four-item modes and rejects invalid mode changes', () => {
  const definition = createBottomNavDefinition()
  const component = {
    data: structuredClone(definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }

  assert.deepEqual(NAV_ITEMS, [
    { id: 'journey', label: '阶段', iconType: 'journey' },
    { id: 'record', label: '记录', iconType: 'calendar' },
    { id: 'companion', label: '小舟', iconType: 'companion' },
    { id: 'profile', label: '我的', iconType: 'profile' }
  ])

  definition.properties.mode.observer.call(component, 'awareness')
  assert.deepEqual(component.data.items.map(({ id, label }) => [id, label]), [
    ['journey', '关注'], ['record', '记录'], ['companion', '小舟'], ['profile', '我的']
  ])

  definition.properties.mode.observer.call(component, 'care-journey')
  assert.deepEqual(component.data.items.map(({ id, label }) => [id, label]), [
    ['journey', '阶段'], ['record', '记录'], ['companion', '小舟'], ['profile', '我的']
  ])

  definition.properties.mode.observer.call(component, 'unexpected-mode')
  assert.deepEqual(component.data.items, [])
})

test('bottom navigation emits only the four stable ids', () => {
  const definition = createBottomNavDefinition()
  const selected = []
  const component = {
    data: structuredClone(definition.data),
    triggerEvent(name, detail) { selected.push([name, detail]) }
  }

  for (const id of ['journey', 'record', 'companion', 'profile', 'square', '', null]) {
    definition.methods.onTap.call(component, { currentTarget: { dataset: { item: { id } } } })
  }
  definition.methods.onTap.call(component, { currentTarget: { dataset: {} } })

  assert.deepEqual(selected, [
    ['select', { id: 'journey' }],
    ['select', { id: 'record' }],
    ['select', { id: 'companion' }],
    ['select', { id: 'profile' }]
  ])
})

test('bottom navigation uses a pure geometric companion icon and wrapping four-column layout', () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../miniprogram/components/bottom-nav/bottom-nav.wxml'),
    'utf8'
  )
  const styles = fs.readFileSync(
    path.resolve(__dirname, '../../miniprogram/components/bottom-nav/bottom-nav.wxss'),
    'utf8'
  )

  assert.equal(NAV_ITEMS.some((item) => Object.hasOwn(item, 'icon')), false)
  assert.doesNotMatch(source, /item\.icon\}\}/)
  for (const type of ['journey', 'calendar', 'companion', 'profile']) {
    assert.match(source, new RegExp(`item\\.iconType === '${type}'`))
  }
  for (const shape of ['head', 'ear--left', 'ear--right', 'body']) {
    assert.match(source, new RegExp(`bottom-nav__companion-${shape}`))
  }
  assert.match(styles, /\.bottom-nav__companion-head\s*\{[^}]*border:/s)
  assert.match(styles, /\.bottom-nav__companion-ear\s*\{[^}]*border:/s)
  assert.match(styles, /\.bottom-nav__item\s*\{[^}]*min-width:\s*0/s)
  assert.match(styles, /\.bottom-nav__label\s*\{[^}]*white-space:\s*normal/s)
  assert.match(styles, /\.bottom-nav__label\s*\{[^}]*overflow-wrap:\s*anywhere/s)
  assert.doesNotMatch(source, /square|groups|广场|小组/)
  assert.doesNotMatch(source, /<text[^>]*bottom-nav__icon|[🐶🐱🐾⛵]/u)
  assert.doesNotMatch(styles, /url\(|@font-face|iconfont/i)
  assert.match(source, /aria-hidden="true"/)
})

test('bottom navigation keeps its controls above the iPhone home indicator', () => {
  const definition = createBottomNavDefinition({
    getWxApi: () => ({
      getWindowInfo: () => ({ screenHeight: 844, safeArea: { bottom: 810 } })
    })
  })
  const component = {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }

  definition.lifetimes.attached.call(component)

  assert.equal(component.data.safeBottomStyle, 'padding-bottom: calc(14rpx + 34px);')
})

test('pet avatar manifest freezes every registered watercolor layer path', () => {
  assert.deepEqual(Object.keys(PET_LAYER_ASSETS), REQUIRED_PET_LAYERS)
  assert.equal(Object.isFrozen(PET_LAYER_ASSETS), true)
  for (const [key, file] of Object.entries(PET_LAYER_ASSETS)) {
    assert.match(file, /^\/assets\/pet\/avatar-v2\/pet-[a-z-]+\.png$/, key)
  }
  assert.deepEqual(Object.values(PET_LAYER_ASSETS).map((file) => `miniprogram${file}`), REQUIRED_PET_LAYER_FILES)
})

test('visual assets ship with alpha, bounded dimensions and a small package budget', () => {
  const result = verifyVisualAssets(path.resolve(__dirname, '../..'))

  assert.equal(result.ok, true, result.errors.join('\n'))
  const shippedFiles = result.assets.map((asset) => asset.file)
  assert.equal(REQUIRED_PET_LAYER_FILES.every((file) => shippedFiles.includes(file)), true)
  assert.equal([
    'miniprogram/assets/pet/leaf-plant.png',
    'miniprogram/assets/pet/warm-lamp.png',
    'miniprogram/assets/pet/moon-cushion.png',
    'miniprogram/assets/pet/scarf-pin.png',
    'miniprogram/assets/pet/room/compact-desk-vase-v3.png',
    'miniprogram/assets/pet/room/wall-pegboard-v3.png',
    'miniprogram/assets/pet/room/open-fridge-v3.png'
  ].every((file) => shippedFiles.includes(file)), true)
  for (const asset of result.assets.filter((entry) => REQUIRED_PET_LAYER_FILES.includes(entry.file))) {
    assert.equal(asset.width, 320, asset.file)
    assert.equal(asset.height, 320, asset.file)
    assert.equal(asset.bytes < 300 * 1024, true, asset.file)
  }
})

test('pet avatar renders only registered watercolor layers and a same-character failure fallback', () => {
  const root = path.resolve(__dirname, '../../miniprogram/components/pet-avatar/pet-avatar')
  const markup = fs.readFileSync(`${root}.wxml`, 'utf8')
  const style = fs.readFileSync(`${root}.wxss`, 'utf8')

  for (const layer of REQUIRED_PET_LAYERS.filter((name) => name !== 'fallback')) {
    assert.match(markup, new RegExp(`src="\\{\\{assets\\.${layer}\\}\\}"[^>]*binderror="onAssetError"`), layer)
  }
  assert.match(markup, /wx:if="\{\{!assetFailed\}\}"/)
  assert.match(markup, /wx:elif="\{\{!fallbackFailed\}\}"[^>]*src="\{\{assets\.fallback\}\}"[^>]*binderror="onFallbackError"/)
  assert.match(markup, /wx:else[^>]*pet-avatar__fallback-text/)
  assert.doesNotMatch(markup, /class="[^"]*pet-avatar__(?:body|leaf|face|eye|mouth)(?:\s|"|--)/)
  assert.doesNotMatch(style, /\.pet-avatar__body\b|\.pet-avatar__(?:eye|mouth)\b|radial-gradient|linear-gradient/)
})

test('pet facial features share the measured watercolor face axis without animation transform conflicts', () => {
  const root = path.resolve(__dirname, '../../miniprogram/components/pet-avatar/pet-avatar')
  const markup = fs.readFileSync(`${root}.wxml`, 'utf8')
  const style = fs.readFileSync(`${root}.wxss`, 'utf8')

  assert.match(markup, /pet-avatar__layer-group--eyes[\s\S]*pet-avatar__feature-offset--eyes[\s\S]*assets\.eyesOpen[\s\S]*assets\.eyesClosed/)
  assert.match(markup, /pet-avatar__layer-group--mouth[\s\S]*pet-avatar__feature-offset--mouth-neutral[\s\S]*assets\.mouthNeutral/)
  assert.match(markup, /pet-avatar__feature-offset--mouth-smile[\s\S]*assets\.mouthSmile/)
  assert.match(markup, /pet-avatar__feature-offset--mouth-concerned[\s\S]*assets\.mouthConcerned/)
  assert.match(style, /\.pet-avatar__feature-offset--eyes\s*\{[^}]*transform:\s*translateX\(4rpx\)/s)
  assert.match(style, /\.pet-avatar__feature-offset--mouth-neutral[^}]*translateX\(1rpx\)/s)
  assert.match(style, /\.pet-avatar__feature-offset--mouth-concerned[^}]*translateX\(1rpx\)/s)
  assert.match(style, /\.pet-avatar__feature-offset--mouth-smile\s*\{[^}]*translateX\(-6rpx\)/s)
  assert.doesNotMatch(style, /pet-avatar--reduced[^}]*pet-avatar__feature-offset/)
})

test('pet avatar exposes and normalizes the complete public component API', () => {
  const definition = createPetAvatarDefinition()

  assert.deepEqual(Object.keys(definition.properties), [
    'nickname', 'size', 'expression', 'motion', 'motionRun', 'reducedMotion',
    'interactive', 'interactionMode', 'unlockedItems'
  ])
  assert.deepEqual(PET_EXPRESSIONS, ['neutral', 'soft', 'quiet', 'happy', 'concerned'])
  assert.equal(normalizeSize('small'), 'small')
  assert.equal(normalizeSize('giant'), 'medium')
  assert.equal(normalizeInteractionMode('journey'), 'journey')
  assert.equal(normalizeInteractionMode('unknown'), 'status')
  assert.equal(normalizeExpression('happy'), 'happy')
  assert.equal(normalizeExpression('angry'), 'neutral')
  assert.equal(normalizeMotion('welcome'), 'welcome')
  assert.equal(normalizeMotion('spin'), 'breathe')
  assert.deepEqual(definition.data.assets, PET_LAYER_ASSETS)
  assert.equal(definition.properties.interactive.value, false)
  assert.equal(definition.properties.interactionMode.value, 'status')

  const component = {
    data: { ...definition.data },
    setData(patch) { Object.assign(this.data, patch) }
  }
  definition.observers.unlockedItems.call(component, ['warm-lamp', 'scarf-pin', 'private-item'])
  assert.deepEqual(component.data.normalizedUnlockedItems, ['warm-lamp', 'scarf-pin'])
  assert.deepEqual({
    showPlant: component.data.showPlant,
    showLamp: component.data.showLamp,
    showCushion: component.data.showCushion,
    showPin: component.data.showPin
  }, { showPlant: false, showLamp: true, showCushion: false, showPin: true })
})

test('pet avatar adapts ordinary touch events to one normalized semantic interaction', () => {
  const events = []
  const definition = createPetAvatarDefinition({
    getWxApi: () => ({ getWindowInfo: () => ({ windowWidth: 375 }) })
  })
  const component = {
    data: { ...definition.data, normalizedUnlockedItems: ['warm-lamp'] },
    properties: { interactive: true, interactionMode: 'home' },
    setData(patch) { Object.assign(this.data, patch) },
    triggerEvent(name, detail) { events.push([name, detail]) }
  }
  const touch = (clientX, clientY) => ({ clientX, clientY })

  definition.lifetimes.attached.call(component)
  assert.equal(component.data.rpxPerPx, 2)

  definition.methods.onTouchStart.call(component, { timeStamp: 100, touches: [touch(100, 100)] })
  definition.methods.onTouchEnd.call(component, { timeStamp: 750, changedTouches: [touch(105, 105)] })
  definition.methods.onZoneTap.call(component, { currentTarget: { dataset: { zone: 'body' } } })

  assert.deepEqual(events, [[
    'interact',
    { interactionType: 'long-press', hitZone: 'body', itemId: null, direction: null }
  ]])

  definition.methods.onTouchStart.call(component, { timeStamp: 800, touches: [touch(100, 100)] })
  definition.methods.onTouchMove.call(component, { timeStamp: 850, touches: [touch(101, 113)] })
  definition.methods.onTouchEnd.call(component, { timeStamp: 980, changedTouches: [touch(130, 113)] })
  assert.equal(events.length, 1, 'vertical page movement must cancel the pet gesture')

  definition.methods.onTouchStart.call(component, { timeStamp: 1000, touches: [touch(100, 100)] })
  definition.methods.onZoneTap.call(component, { currentTarget: { dataset: { zone: 'head' } } })
  definition.methods.onItemTap.call(component, { currentTarget: { dataset: { itemId: 'warm-lamp', privateData: 'hidden' } } })
  definition.methods.onItemTap.call(component, { currentTarget: { dataset: { itemId: 'leaf-plant' } } })
  component.properties.interactionMode = 'journey'
  definition.methods.onZoneTap.call(component, { currentTarget: { dataset: { zone: 'head' } } })
  assert.deepEqual(events.slice(1), [
    ['interact', { interactionType: 'tap', hitZone: 'head', itemId: null, direction: null }],
    ['interact', { interactionType: 'item', hitZone: null, itemId: 'warm-lamp', direction: null }],
    ['interact', { interactionType: 'journey-tap', hitZone: null, itemId: null, direction: null }]
  ])
})

test('pet avatar retains maximum excursion so moving away and returning is never a long press or stroke', () => {
  const events = []
  const definition = createPetAvatarDefinition({
    getWxApi: () => ({ getWindowInfo: () => ({ windowWidth: 375 }) })
  })
  const component = {
    data: { ...definition.data },
    properties: { interactive: true, interactionMode: 'home' },
    setData(patch) { Object.assign(this.data, patch) },
    triggerEvent(name, detail) { events.push([name, detail]) }
  }
  const touch = (clientX, clientY) => ({ clientX, clientY })
  definition.lifetimes.attached.call(component)

  definition.methods.onTouchStart.call(component, { timeStamp: 100, touches: [touch(100, 100)] })
  definition.methods.onTouchMove.call(component, { timeStamp: 300, touches: [touch(110, 100)] })
  definition.methods.onTouchMove.call(component, { timeStamp: 500, touches: [touch(100, 100)] })
  definition.methods.onTouchEnd.call(component, { timeStamp: 800, changedTouches: [touch(100, 100)] })
  definition.methods.onZoneTap.call(component, { currentTarget: { dataset: { zone: 'body' } } })

  definition.methods.onTouchStart.call(component, { timeStamp: 1000, touches: [touch(100, 100)] })
  definition.methods.onTouchMove.call(component, { timeStamp: 1100, touches: [touch(161, 100)] })
  definition.methods.onTouchMove.call(component, { timeStamp: 1200, touches: [touch(125, 100)] })
  definition.methods.onTouchEnd.call(component, { timeStamp: 1300, changedTouches: [touch(125, 100)] })

  assert.deepEqual(events, [])
})

test('pet avatar emits motionend only for the explicit root motion-clock animation', () => {
  const events = []
  const definition = createPetAvatarDefinition({ getWxApi: () => ({}) })
  const component = {
    data: { ...definition.data, normalizedMotion: 'gentle-nod' },
    properties: {},
    setData(patch) { Object.assign(this.data, patch) },
    triggerEvent(name, detail) { events.push([name, detail]) }
  }

  definition.methods.onMotionEnd.call(component, {
    currentTarget: { id: 'pet-avatar-reaction', dataset: { animationRoot: 'pet-avatar-reaction' } },
    target: { id: 'pet-avatar-reaction', dataset: { animationRoot: 'pet-avatar-reaction' } },
    detail: { animationName: 'pet-motion-clock-a' }
  })
  definition.methods.onMotionEnd.call(component, {
    currentTarget: { id: 'pet-avatar-reaction', dataset: { animationRoot: 'pet-avatar-reaction' } },
    target: { id: '', dataset: {} },
    detail: { animationName: 'pet-gentle-nod' }
  })

  assert.deepEqual(events, [['motionend', { motion: 'gentle-nod', motionRun: 0 }]])
})

test('pet avatar completes reduced finite motion synchronously and renders blink as a static eye swap', () => {
  const events = []
  const definition = createPetAvatarDefinition()
  const component = {
    data: { ...definition.data },
    properties: { reducedMotion: true },
    setData(patch) { Object.assign(this.data, patch) },
    triggerEvent(name, detail) { events.push([name, detail]) }
  }

  definition.observers.motion.call(component, 'blink')
  definition.observers.motionRun.call(component, 1)
  definition.methods.onMotionEnd.call(component, {
    currentTarget: { id: 'pet-avatar-reaction', dataset: { animationRoot: 'pet-avatar-reaction' } },
    target: { id: 'pet-avatar-reaction', dataset: { animationRoot: 'pet-avatar-reaction' } },
    detail: { animationName: 'pet-motion-clock-a' }
  })

  assert.equal(component.data.normalizedMotion, 'blink')
  assert.deepEqual(events, [['motionend', { motion: 'blink', motionRun: 1 }]])
})

test('pet avatar restarts the same reduced finite motion for each monotonic run token', () => {
  const events = []
  const definition = createPetAvatarDefinition()
  const component = {
    data: { ...definition.data, normalizedMotion: 'scarf-sway' },
    properties: { reducedMotion: true },
    setData(patch) { Object.assign(this.data, patch) },
    triggerEvent(name, detail) { events.push([name, detail]) }
  }

  definition.observers.motionRun.call(component, 1)
  definition.observers.motionRun.call(component, 2)

  assert.equal(component.data.motionRunClass, 'a')
  assert.deepEqual(events, [
    ['motionend', { motion: 'scarf-sway', motionRun: 1 }],
    ['motionend', { motion: 'scarf-sway', motionRun: 2 }]
  ])
})

test('journey avatar exposes openhome only through its post-interaction CTA', () => {
  const events = []
  const definition = createPetAvatarDefinition()
  const component = {
    data: { ...definition.data, normalizedInteractionMode: 'journey' },
    properties: { interactive: true, interactionMode: 'journey' },
    setData(patch) { Object.assign(this.data, patch) },
    triggerEvent(name, detail) { events.push([name, detail]) }
  }

  definition.methods.onOpenHome.call(component)
  assert.deepEqual(events, [])
  assert.equal(component.data.openHomeVisible, false)

  const touch = (clientX, clientY) => ({ clientX, clientY })
  definition.methods.onTouchStart.call(component, { timeStamp: 100, touches: [touch(100, 100)] })
  definition.methods.onTouchEnd.call(component, { timeStamp: 750, changedTouches: [touch(102, 102)] })
  definition.methods.onZoneTap.call(component, { currentTarget: { dataset: { zone: 'body' } } })
  assert.deepEqual(events, [], 'journey long press and its synthetic tap must be ignored')
  assert.equal(component.data.openHomeVisible, false)

  definition.methods.onTouchStart.call(component, { timeStamp: 800, touches: [touch(100, 100)] })
  definition.methods.onTouchEnd.call(component, { timeStamp: 1000, changedTouches: [touch(130, 100)] })
  definition.methods.onZoneTap.call(component, { currentTarget: { dataset: { zone: 'body' } } })
  assert.deepEqual(events, [], 'journey stroke and its synthetic tap must be ignored')
  assert.equal(component.data.openHomeVisible, false)

  definition.methods.onTouchStart.call(component, { timeStamp: 1100, touches: [touch(100, 100)] })
  definition.methods.onZoneTap.call(component, { currentTarget: { dataset: { zone: 'head' } } })
  assert.equal(component.data.openHomeVisible, true)
  assert.deepEqual(events, [[
    'interact', { interactionType: 'journey-tap', hitZone: null, itemId: null, direction: null }
  ]])

  definition.methods.onOpenHome.call(component)
  assert.deepEqual(events[1], ['openhome', undefined])
})

test('pet avatar asset handlers switch from layers to descriptive fallback state', () => {
  const events = []
  const definition = createPetAvatarDefinition({ getWxApi: () => ({}) })
  const component = {
    data: { ...definition.data, normalizedInteractionMode: 'journey' },
    properties: { interactive: true, interactionMode: 'journey' },
    setData(patch) { Object.assign(this.data, patch) },
    triggerEvent(name, detail) { events.push([name, detail]) }
  }

  definition.lifetimes.attached.call(component)
  assert.equal(component.data.rpxPerPx, 2)
  definition.methods.onAssetError.call(component)
  assert.equal(component.data.assetFailed, true)
  definition.methods.onZoneTap.call(component, { currentTarget: { dataset: { zone: 'head' } } })
  assert.equal(component.data.openHomeVisible, true)
  definition.methods.onOpenHome.call(component)
  assert.deepEqual(events, [
    ['interact', { interactionType: 'journey-tap', hitZone: null, itemId: null, direction: null }],
    ['openhome', undefined]
  ])
  definition.methods.onFallbackError.call(component)
  assert.equal(component.data.fallbackFailed, true)
})

test('fallback rendering retains the transparent semantic hit zones outside the layer branch', () => {
  const markup = fs.readFileSync(
    path.resolve(__dirname, '../../miniprogram/components/pet-avatar/pet-avatar.wxml'),
    'utf8'
  )
  const fallbackIndex = markup.indexOf('wx:elif="{{!fallbackFailed}}"')
  const bodyHitZoneIndex = markup.indexOf('pet-avatar__hit-zone--body')
  const headHitZoneIndex = markup.indexOf('pet-avatar__hit-zone--head')
  const scarfHitZoneIndex = markup.indexOf('pet-avatar__hit-zone--scarf')

  assert.ok(fallbackIndex >= 0)
  assert.ok(bodyHitZoneIndex > fallbackIndex)
  assert.ok(headHitZoneIndex > fallbackIndex)
  assert.ok(scarfHitZoneIndex > fallbackIndex)
})

test('layered pet avatar exposes existing calm motions plus bounded treatment celebrations without forbidden runtimes', () => {
  const root = path.resolve(__dirname, '../../miniprogram/components/pet-avatar/pet-avatar')
  const markup = fs.readFileSync(`${root}.wxml`, 'utf8')
  const style = fs.readFileSync(`${root}.wxss`, 'utf8')
  const logic = fs.readFileSync(`${root}.js`, 'utf8')

  assert.deepEqual(PET_MOTIONS, [
    'breathe', 'blink', 'smile', 'lower-head', 'look-up', 'listen',
    'gentle-nod', 'look-task', 'scarf-sway', 'leaf-stretch', 'curl', 'welcome',
    'treatment-celebrate', 'treatment-milestone'
  ])
  for (const motion of PET_MOTIONS) {
    assert.match(style, new RegExp(`pet-avatar--${motion}`))
  }
  assert.match(style, /pet-avatar--reduced/)
  assert.match(markup, /bindtouchstart="onTouchStart"/)
  assert.match(markup, /bindtouchmove="onTouchMove"/)
  assert.match(markup, /bindtouchend="onTouchEnd"/)
  assert.match(markup, /pet-avatar--run-\{\{motionRunClass\}\}/)
  assert.match(markup, /id="pet-avatar-reaction"[^>]*data-animation-root="pet-avatar-reaction"[^>]*bindanimationend="onMotionEnd"/s)
  assert.match(markup, /wx:if="\{\{interactive && normalizedInteractionMode === 'journey' && openHomeVisible\}\}"[^>]*class="[^"]*\bpet-avatar__open-home\b[^"]*"[^>]*bindtap="onOpenHome"[^>]*>\s*去小屋看看\s*<\/button>/s)
  assert.doesNotMatch(markup, /catchtouchmove|canvas/i)
  assert.doesNotMatch(markup, /\.includes\s*\(/, 'WXML expressions must not call Array.prototype methods')
  assert.doesNotMatch(style, /:not\s*\(/, 'WXSS motion selectors must remain class-only')
  assert.match(style, /\.pet-avatar__item\s*\{[^}]*z-index:\s*40/s, 'items must stay tappable above generic hit zones')
  assert.match(style, /\.pet-avatar__hit-zone\s*\{[^}]*z-index:\s*30/s)
  assert.match(style, /\.pet-avatar__open-home\s*\{[^}]*min-height:\s*88rpx/s)
  assert.doesNotMatch(`${logic}\n${markup}\n${style}`, /setInterval|setTimeout|requestAnimationFrame|\.gif\b|createInnerAudioContext|audioContext|<audio/i)
  assert.match(style, /@keyframes pet-treatment-celebrate[\s\S]*translateY\(-2[0-8]rpx\)[\s\S]*scale\(1\.0[6-8]\)[\s\S]*rotate\([68]deg\)/)
  assert.match(style, /@keyframes pet-treatment-milestone[\s\S]*translateY\(-2[0-8]rpx\)[\s\S]*translateY\(-2[0-8]rpx\)/)
  assert.match(style, /pet-avatar--treatment-celebrate[^}]*1\.[5-9]s/)
  assert.match(style, /pet-avatar--treatment-milestone[^}]*2\.[0-5]s/)
  const calmMotionStyle = style.replace(
    /@keyframes pet-(?:treatment|milestone)[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/g,
    ''
  )
  assert.doesNotMatch(calmMotionStyle, /translateY\(-(?:9|[1-9]\d+)rpx\)/)
  assert.doesNotMatch(calmMotionStyle, /rotate\(-?(?:[7-9]|[1-9]\d+)deg\)/)
  assert.match(style, /\.pet-avatar--reduced[^}]*animation:\s*none/s)
  assert.match(style, /\.pet-avatar--reduced[^}]*transform:\s*none\s*!important/s)
  assert.match(style, /\.pet-avatar--reduced\.pet-avatar--treatment-(?:celebrate|milestone)[^}]*mouth-smile[^}]*opacity:\s*1/s)
  assert.match(style, /\.pet-avatar--reduced\.pet-avatar--blink \.pet-avatar__layer--eyes-open\s*\{[^}]*opacity:\s*0/s)
  assert.match(style, /\.pet-avatar--reduced\.pet-avatar--blink \.pet-avatar__layer--eyes-closed\s*\{[^}]*opacity:\s*1/s)
  assert.doesNotMatch(style, /pet-motion-clock-reduced|\.pet-avatar--reduced[^}]*pet-motion-clock/s)
  assert.match(style, /pet-avatar--run-a[^\{]*\{[^}]*animation-name:\s*pet-motion-clock-a/s)
  assert.match(style, /pet-avatar--run-b[^\{]*\{[^}]*animation-name:\s*pet-motion-clock-b/s)
})

test('stage topology preserves the main treatment spine and attaches optional treatment as a branch', () => {
  const topology = buildStageTopology(STAGES)
  const source = fs.readFileSync(path.resolve(__dirname, '../../miniprogram/components/stage-path/stage-path.wxml'), 'utf8')

  assert.deepEqual(topology.map((stage) => stage.id), [
    'check-waiting',
    'diagnosis-understanding',
    'treatment-planning',
    'surgery-recovery',
    'radio-chemo-adjuvant',
    'long-term-recovery',
    'follow-up-life'
  ])
  assert.deepEqual(topology[2].branches.map((stage) => stage.id), ['preoperative-treatment'])
  assert.match(source, /stage-path__spine/)
  assert.match(source, /stage-path__branch-connector/)
})

test('visual verifier rejects oversized source files before parsing their contents', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'canoe-png-size-'))
  const target = path.join(root, 'miniprogram/assets/companion')
  fs.mkdirSync(target, { recursive: true })
  fs.writeFileSync(path.join(target, 'companion-neutral.png'), Buffer.alloc(300 * 1024))

  const result = verifyVisualAssets(root)

  assert.equal(result.errors.some((error) => error.includes('Asset exceeds 300 KiB: miniprogram/assets/companion/companion-neutral.png')), true)
  assert.equal(result.errors.some((error) => error.includes('Invalid visual asset: miniprogram/assets/companion/companion-neutral.png')), false)
})

test('visual verifier rejects structurally empty core pet layers', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'canoe-png-coverage-'))
  const target = path.join(root, 'miniprogram/assets/pet/avatar-v2')
  fs.mkdirSync(target, { recursive: true })
  fs.writeFileSync(path.join(target, 'pet-body.png'), pngFixture({
    width: 320,
    height: 320,
    decompressed: Buffer.alloc(320 * ((320 * 4) + 1))
  }))
  fs.writeFileSync(path.join(target, 'pet-head.png'), pngFixture({
    width: 320,
    height: 320,
    decompressed: Buffer.alloc(320 * ((320 * 4) + 1))
  }))

  const result = verifyVisualAssets(root)

  assert.equal(result.errors.some((error) => error.includes(
    'Visible coverage below 8%: miniprogram/assets/pet/avatar-v2/pet-body.png'
  )), true)
  assert.equal(result.errors.some((error) => error.includes(
    'Visible coverage below 8%: miniprogram/assets/pet/avatar-v2/pet-head.png'
  )), true)
})

test('PNG parser bounds source reads before loading oversized files', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'canoe-png-read-'))
  const oversized = path.join(root, 'oversized.png')
  fs.writeFileSync(oversized, Buffer.alloc(300 * 1024))

  assert.throws(() => parsePng(oversized), /exceeds 300 KiB/i)
})

test('PNG parser rejects malformed IHDR, unsafe dimensions and inflated payloads without allocating scanlines', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'canoe-png-invalid-'))
  const malformed = path.join(root, 'malformed.png')
  const huge = path.join(root, 'huge.png')
  const compressedBomb = path.join(root, 'compressed-bomb.png')
  fs.writeFileSync(malformed, pngFixture({ ihdrLength: 12 }))
  fs.writeFileSync(huge, pngFixture({ width: 0xffffffff, height: 0xffffffff }))
  fs.writeFileSync(compressedBomb, pngFixture({ decompressed: Buffer.alloc(1024 * 1024) }))

  assert.throws(() => parsePng(malformed), /IHDR/i)
  assert.throws(() => parsePng(huge), /dimensions/i)
  assert.throws(() => parsePng(compressedBomb), /output|scanline|length/i)
})
