const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')

const MINIPROGRAM_ROOT = path.resolve(__dirname, '../../miniprogram')
const APP_STYLES = path.join(MINIPROGRAM_ROOT, 'app.wxss')

function styleFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) return styleFiles(fullPath)
    return entry.name.endsWith('.wxss') ? [fullPath] : []
  })
}

test('all text sizes use centrally scaled variables with large and extra-large values', () => {
  const appStyles = fs.readFileSync(APP_STYLES, 'utf8')
  const files = styleFiles(MINIPROGRAM_ROOT).filter((filePath) => filePath !== APP_STYLES)
  const usedSizes = new Set()

  files.forEach((filePath) => {
    const source = fs.readFileSync(filePath, 'utf8')
    assert.doesNotMatch(source, /font-size:\s*\d+rpx/, `${filePath} contains a fixed text size`)
    for (const match of source.matchAll(/font-size:\s*var\(--font-(\d+)/g)) usedSizes.add(match[1])
  })

  assert.ok(usedSizes.size >= 20)
  usedSizes.forEach((size) => {
    assert.match(appStyles, new RegExp(`--font-${size}:\\s*${size}rpx`), `missing standard ${size}rpx value`)
    assert.match(appStyles, new RegExp(`\\.font-size--large[\\s\\S]*--font-${size}:`), `missing large ${size}rpx value`)
    assert.match(appStyles, new RegExp(`\\.font-size--extra-large[\\s\\S]*--font-${size}:`), `missing extra-large ${size}rpx value`)
  })
})
