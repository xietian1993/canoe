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
    { id: 'journey', label: '旅程', iconType: 'journey' },
    { id: 'square', label: '广场', iconType: 'square' },
    { id: 'groups', label: '小组', iconType: 'groups' },
    { id: 'profile', label: '我的', iconType: 'profile' }
  ])
  assert.equal(NAV_ITEMS.some((item) => Object.hasOwn(item, 'icon')), false)
  assert.doesNotMatch(source, /item\.icon\}\}/)
  for (const type of ['journey', 'square', 'groups', 'profile']) {
    assert.match(source, new RegExp(`item\\.iconType === '${type}'`))
  }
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

test('visual assets ship with alpha, bounded dimensions and a small package budget', () => {
  const result = verifyVisualAssets(path.resolve(__dirname, '../..'))

  assert.equal(result.ok, true, result.errors.join('\n'))
  assert.equal(result.assets.length, 11)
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
