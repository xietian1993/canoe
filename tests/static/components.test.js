const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const zlib = require('node:zlib')

const { parsePng, verifyComponents, verifyVisualAssets } = require('../../scripts/verify-miniprogram')
const { NAV_ITEMS, createBottomNavDefinition } = require('../../miniprogram/components/bottom-nav/bottom-nav')
const { buildStageTopology } = require('../../miniprogram/components/stage-path/stage-path')
const { STAGES } = require('../../miniprogram/domain/stages')
const { PET_MOTIONS } = require('../../miniprogram/components/pet-avatar/pet-avatar')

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

test('shared components expose complete four-file sets', () => {
  const result = verifyComponents(path.resolve(__dirname, '../..'), [
    'state-panel',
    'privacy-card',
    'bottom-nav',
    'companion-card',
    'pet-avatar',
    'stage-path'
  ])

  assert.equal(result.ok, true, result.errors.join('\n'))
})

test('bottom navigation uses stable geometric icons instead of font glyphs', () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../miniprogram/components/bottom-nav/bottom-nav.wxml'),
    'utf8'
  )

  assert.deepEqual(NAV_ITEMS, [
    { id: 'journey', label: '阶段', iconType: 'journey' },
    { id: 'record', label: '记录', iconType: 'calendar' },
    { id: 'profile', label: '我的', iconType: 'profile' }
  ])
  assert.equal(NAV_ITEMS.some((item) => Object.hasOwn(item, 'icon')), false)
  assert.doesNotMatch(source, /item\.icon\}\}/)
  for (const type of ['journey', 'calendar', 'profile']) {
    assert.match(source, new RegExp(`item\\.iconType === '${type}'`))
  }
  assert.doesNotMatch(source, /square|groups|广场|小组/)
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

test('companion card always renders the platform virtual companion identity itself', () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../miniprogram/components/companion-card/companion-card.wxml'),
    'utf8'
  )

  assert.match(source, />\s*平台虚拟陪伴员\s*</)
  assert.doesNotMatch(source, /\{\{[^}]*平台虚拟陪伴员/)
})

test('companion card maps every supported feeling to its own expression asset', () => {
  const source = fs.readFileSync(
    path.resolve(__dirname, '../../miniprogram/components/companion-card/companion-card.js'),
    'utf8'
  )

  for (const pose of ['afraid', 'sad', 'tired', 'quiet', 'calm', 'reassured', 'stronger', 'okay']) {
    assert.match(source, new RegExp(`${pose}: '/assets/companion/companion-${pose}\\.png'`))
  }
})

test('pet avatar manifest freezes every registered watercolor layer path', () => {
  const { PET_LAYER_ASSETS } = require('../../miniprogram/components/pet-avatar/pet-avatar-assets')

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
    'miniprogram/assets/pet/scarf-pin.png'
  ].every((file) => shippedFiles.includes(file)), true)
  for (const asset of result.assets.filter((entry) => REQUIRED_PET_LAYER_FILES.includes(entry.file))) {
    assert.equal(asset.width, 320, asset.file)
    assert.equal(asset.height, 320, asset.file)
    assert.equal(asset.bytes < 300 * 1024, true, asset.file)
  }
})

test('layered pet avatar exposes twelve low-stimulation motions without JavaScript timers', () => {
  const root = path.resolve(__dirname, '../../miniprogram/components/pet-avatar/pet-avatar')
  const markup = fs.readFileSync(`${root}.wxml`, 'utf8')
  const style = fs.readFileSync(`${root}.wxss`, 'utf8')
  const logic = fs.readFileSync(`${root}.js`, 'utf8')

  assert.deepEqual(PET_MOTIONS, [
    'breathe', 'blink', 'smile', 'lower-head', 'look-up', 'listen',
    'gentle-nod', 'look-task', 'scarf-sway', 'leaf-stretch', 'curl', 'welcome'
  ])
  for (const layer of ['body', 'eye-left', 'eye-right', 'mouth', 'leaf-left', 'leaf-right', 'scarf', 'decoration']) {
    assert.match(markup, new RegExp(`pet-avatar__${layer}`))
  }
  for (const motion of PET_MOTIONS) {
    assert.match(style, new RegExp(`pet-avatar--${motion}`))
  }
  assert.match(style, /pet-avatar--reduced/)
  assert.doesNotMatch(logic, /setInterval|setTimeout|requestAnimationFrame/)
  assert.doesNotMatch(style, /translateY\(-(?:9|[1-9]\d+)rpx\)/)
  assert.doesNotMatch(style, /rotate\(-?(?:7|8|9|[1-9]\d+)deg\)/)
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
