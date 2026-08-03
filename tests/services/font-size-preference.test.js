const test = require('node:test')
const assert = require('node:assert/strict')
const {
  FONT_SIZE_STORAGE_KEY,
  fontSizeClassFor,
  normalizeFontSizeLevel,
  readFontSizePreference,
  writeFontSizePreference
} = require('../../miniprogram/services/font-size-preference')

test('accepts exactly three font-size levels and maps them to root classes', () => {
  assert.equal(FONT_SIZE_STORAGE_KEY, 'canoe:font-size-preference:v1')
  assert.equal(normalizeFontSizeLevel('standard'), 'standard')
  assert.equal(normalizeFontSizeLevel('large'), 'large')
  assert.equal(normalizeFontSizeLevel('extra-large'), 'extra-large')
  assert.equal(normalizeFontSizeLevel('huge'), 'standard')
  assert.equal(normalizeFontSizeLevel({ level: 'large' }), 'standard')
  assert.equal(fontSizeClassFor('extra-large'), 'font-size--extra-large')
})

test('reads a valid preference and safely falls back for missing, corrupt or unavailable storage', () => {
  assert.equal(readFontSizePreference({ getStorageSync: () => 'large' }), 'large')
  assert.equal(readFontSizePreference({ getStorageSync: () => 'unknown' }), 'standard')
  assert.equal(readFontSizePreference({ getStorageSync: () => { throw new Error('denied') } }), 'standard')
  assert.equal(readFontSizePreference(null), 'standard')
})

test('writes only valid preferences and normalizes storage failures', () => {
  const calls = []
  const storage = { setStorageSync(key, value) { calls.push([key, value]) } }
  assert.deepEqual(writeFontSizePreference(storage, 'large'), { ok: true, data: { level: 'large' } })
  assert.deepEqual(calls, [[FONT_SIZE_STORAGE_KEY, 'large']])

  const invalid = writeFontSizePreference(storage, 'huge')
  assert.equal(invalid.ok, false)
  assert.equal(calls.length, 1)

  const failed = writeFontSizePreference({ setStorageSync() { throw new Error('full') } }, 'extra-large')
  assert.equal(failed.ok, false)
  assert.match(failed.error.message, /暂时没有保存/)
})
