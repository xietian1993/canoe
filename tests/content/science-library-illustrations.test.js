const assert = require('node:assert/strict')
const crypto = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const test = require('node:test')

const { getScienceLibraryArticles } = require('../../miniprogram/subpackages/science-library/content')

const projectRoot = path.resolve(__dirname, '../..')
const illustrationRoot = path.join(
  projectRoot,
  'miniprogram/subpackages/science-library/assets/illustrations'
)
const attributionPath = path.join(illustrationRoot, 'ATTRIBUTION.md')

function runtimePath(src) {
  return path.join(projectRoot, 'miniprogram', src.replace(/^\//, ''))
}

function readJpegMetadata(filePath) {
  const bytes = fs.readFileSync(filePath)
  assert.ok(bytes.length >= 4, `${filePath} must contain a complete JPEG`)
  assert.equal(bytes[0], 0xff, `${filePath} must start with a JPEG marker`)
  assert.equal(bytes[1], 0xd8, `${filePath} must start with a JPEG marker`)

  const startOfFrameMarkers = new Set([
    0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7,
    0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf
  ])
  let offset = 2
  while (offset + 3 < bytes.length) {
    assert.equal(bytes[offset], 0xff, `${filePath} has an invalid JPEG segment`)
    while (offset < bytes.length && bytes[offset] === 0xff) offset += 1
    const marker = bytes[offset]
    offset += 1
    if (marker === 0xd9 || marker === 0xda) break
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue

    assert.ok(offset + 2 <= bytes.length, `${filePath} has a truncated JPEG segment`)
    const segmentLength = bytes.readUInt16BE(offset)
    assert.ok(segmentLength >= 2 && offset + segmentLength <= bytes.length, `${filePath} has an invalid JPEG segment length`)
    if (startOfFrameMarkers.has(marker)) {
      assert.ok(segmentLength >= 7, `${filePath} has a truncated JPEG frame`)
      return {
        width: bytes.readUInt16BE(offset + 5),
        height: bytes.readUInt16BE(offset + 3),
        bytes: bytes.length,
        sha256: crypto.createHash('sha256').update(bytes).digest('hex')
      }
    }
    offset += segmentLength
  }

  assert.fail(`${filePath} has no supported JPEG frame marker`)
}

test('every library article ships one bounded original JPEG', () => {
  const seenHashes = new Set()
  for (const article of getScienceLibraryArticles()) {
    assert.equal(
      article.illustration.src,
      `/subpackages/science-library/assets/illustrations/${article.articleId}.jpg`
    )
    const metadata = readJpegMetadata(runtimePath(article.illustration.src))
    assert.ok(metadata.width <= 640 && metadata.height <= 480, `${article.articleId} exceeds 640×480`)
    assert.ok(metadata.bytes <= 120 * 1024, `${article.articleId} exceeds 120 KiB`)
    assert.equal(seenHashes.has(metadata.sha256), false, `${article.articleId} duplicates another illustration`)
    seenHashes.add(metadata.sha256)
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
