const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {
  verifyPackageSize,
  verifyScienceLibrary
} = require('../../scripts/verify-miniprogram')

const ROOT = path.resolve(__dirname, '../..')
const MINIPROGRAM_ROOT = path.join(ROOT, 'miniprogram')
const MAX_SINGLE_PACKAGE_BYTES = Math.floor(1.8 * 1024 * 1024)
const MIN_MAIN_HEADROOM_BYTES = 8 * 1024
const MAX_TOTAL_PACKAGE_BYTES = 20 * 1024 * 1024

test('quick release keeps the science library isolated inside package budgets', () => {
  const result = verifyPackageSize(ROOT)
  assert.equal(
    result.files.some((filename) => filename.includes(`${path.sep}pages${path.sep}support-group${path.sep}`)),
    false,
    'ignoreUploadUnusedFiles excludes the unregistered future support-group page from upload sizing'
  )
  assert.equal(result.ok, true, result.errors.join('\n'))
  assert.ok(result.packageBytes.main <= MAX_SINGLE_PACKAGE_BYTES - MIN_MAIN_HEADROOM_BYTES)
  assert.ok(result.packageBytes['subpackages/science-library'] > 0)
  assert.ok(result.packageBytes['subpackages/science-library'] <= MAX_SINGLE_PACKAGE_BYTES)
  assert.ok(result.totalBytes <= MAX_TOTAL_PACKAGE_BYTES)
})

test('quick release reports the exact public science and generated index inventory', () => {
  const result = verifyScienceLibrary(ROOT)
  assert.equal(result.ok, true, result.errors.join('\n'))
  assert.equal(result.existingArticleCount, 77)
  assert.equal(result.newArticleCount, 13)
  assert.deepEqual(result.newArticleTopicCounts, {
    'life-during-treatment': 2,
    'reaction-management': 4,
    'subtype-pathology': 4,
    'vascular-access': 3
  })
  assert.equal(result.searchDocumentCount, 90)
  assert.ok(result.searchSectionCount > 0)
  assert.equal(result.searchSectionCount, result.sourceSectionCount)
})

test('registered science-library pages do not reintroduce retired companion artwork', () => {
  for (const page of ['search/search', 'article/article']) {
    const source = fs.readFileSync(
      path.join(MINIPROGRAM_ROOT, `subpackages/science-library/pages/${page}.js`),
      'utf8'
    )
    assert.doesNotMatch(source, /\/assets\/companion\/companion-[^'"`]+\.png/)
  }
})
