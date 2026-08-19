const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const jpeg = require('jpeg-js')

const { getScienceLibraryArticles } = require('../../miniprogram/subpackages/science-library/content')

const projectRoot = path.resolve(__dirname, '../..')
const illustrationRoot = path.join(
  projectRoot,
  'miniprogram/subpackages/science-library/assets/illustrations'
)
const attributionPath = path.join(illustrationRoot, 'ATTRIBUTION.md')
const EXPECTED_ILLUSTRATION_FILENAMES = [
  'breast-subtype-combinations.jpg',
  'central-line-daily-life.jpg',
  'central-line-warning-signs.jpg',
  'er-pr-positive-basics.jpg',
  'fatigue-sleep-activity.jpg',
  'fever-infection-neutropenia.jpg',
  'hair-skin-nail-changes.jpg',
  'her2-ihc-ish-results.jpg',
  'nausea-mouth-hydration.jpg',
  'peripheral-neuropathy-safety.jpg',
  'port-picc-cvc-comparison.jpg',
  'pre-treatment-blood-tests.jpg',
  'triple-negative-common-questions.jpg'
]

function runtimePath(src) {
  return path.join(projectRoot, 'miniprogram', src.replace(/^\//, ''))
}

function findStartOfScan(bytes) {
  let offset = 2
  while (offset + 3 < bytes.length) {
    assert.equal(bytes[offset], 0xff, 'fixture source must contain valid JPEG segments before SOS')
    const markerStart = offset
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1
    const marker = bytes[offset]
    offset += 1
    if (marker === 0xda) return markerStart
    if (marker === 0xd9) break
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
    const segmentLength = bytes.readUInt16BE(offset)
    offset += segmentLength
  }
  assert.fail('fixture source must contain a JPEG start-of-scan marker')
}

function readJpegMetadata(filePath) {
  const bytes = fs.readFileSync(filePath)
  assert.ok(bytes.length >= 4, `${filePath} must contain a complete JPEG`)
  assert.equal(bytes[0], 0xff, `${filePath} must start with a JPEG marker`)
  assert.equal(bytes[1], 0xd8, `${filePath} must start with a JPEG marker`)
  let decoded
  assert.doesNotThrow(() => {
    decoded = jpeg.decode(bytes, { tolerantDecoding: false, useTArray: true })
  }, `${filePath} must decode pixel data`)
  assert.ok(decoded, `${filePath} decoder returned no image`)
  assert.ok(decoded.data instanceof Uint8Array, `${filePath} decoder returned no pixel data`)
  assert.equal(decoded.data.length, decoded.width * decoded.height * 4, `${filePath} decoder returned incomplete pixel data`)

  return {
    width: decoded.width,
    height: decoded.height,
    bytes: bytes.length,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex')
  }
}

test('every library article ships one bounded original JPEG', () => {
  const seenHashes = new Set()
  for (const article of getScienceLibraryArticles()) {
    assert.equal(
      article.illustration.src,
      `/subpackages/science-library/assets/illustrations/${article.articleId}.jpg`
    )
    const metadata = readJpegMetadata(runtimePath(article.illustration.src))
    assert.ok(
      metadata.width > 0 && metadata.width <= 640 && metadata.height > 0 && metadata.height <= 480,
      `${article.articleId} dimensions must be positive and at most 640×480`
    )
    assert.ok(metadata.bytes <= 120 * 1024, `${article.articleId} exceeds 120 KiB`)
    assert.equal(seenHashes.has(metadata.sha256), false, `${article.articleId} duplicates another illustration`)
    seenHashes.add(metadata.sha256)
  }
})

test('illustration directory contains the exact frozen thirteen-file inventory', () => {
  const filenames = fs.readdirSync(illustrationRoot)
    .filter((filename) => filename.endsWith('.jpg'))
    .sort()

  assert.deepEqual(filenames, EXPECTED_ILLUSTRATION_FILENAMES)
})

test('JPEG metadata rejects a file truncated before scan completion and EOI', () => {
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'science-library-illustration-'))
  const truncatedPath = path.join(temporaryDirectory, 'truncated.jpg')
  const completeBytes = fs.readFileSync(path.join(illustrationRoot, EXPECTED_ILLUSTRATION_FILENAMES[0]))
  fs.writeFileSync(truncatedPath, completeBytes.subarray(0, completeBytes.length - 2))

  try {
    assert.throws(
      () => readJpegMetadata(truncatedPath),
      /decode|pixel data|JPEG/i
    )
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true })
  }
})

test('JPEG metadata rejects an SOS followed immediately by EOI without decoded pixels', () => {
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'science-library-illustration-'))
  const emptyScanPath = path.join(temporaryDirectory, 'empty-scan.jpg')
  const completeBytes = fs.readFileSync(path.join(illustrationRoot, EXPECTED_ILLUSTRATION_FILENAMES[0]))
  const startOfScan = findStartOfScan(completeBytes)
  const scanHeaderLength = completeBytes.readUInt16BE(startOfScan + 2)
  const scanDataStart = startOfScan + 2 + scanHeaderLength
  const emptyScanBytes = Buffer.concat([
    completeBytes.subarray(0, scanDataStart),
    Buffer.from([0xff, 0xd9, 0x00, 0x00])
  ])
  fs.writeFileSync(emptyScanPath, emptyScanBytes)

  try {
    assert.throws(
      () => readJpegMetadata(emptyScanPath),
      /decode|pixel|invalid JPEG/i
    )
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true })
  }
})

test('attribution records every original project concept illustration', () => {
  assert.ok(fs.existsSync(attributionPath), attributionPath)
  const attribution = fs.readFileSync(attributionPath, 'utf8')

  for (const article of getScienceLibraryArticles()) {
    assert.match(attribution, new RegExp(`\\b${article.articleId}\\b`), `${article.articleId} missing from ATTRIBUTION.md`)
    assert.match(
      attribution,
      new RegExp(`${article.articleId}[\\s\\S]{0,500}original concept illustration generated for this project`, 'i'),
      `${article.articleId} must be documented as original project artwork`
    )
  }
  assert.match(attribution, /not copied medical imagery/i)
})
