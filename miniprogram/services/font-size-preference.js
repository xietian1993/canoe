const FONT_SIZE_STORAGE_KEY = 'canoe:font-size-preference:v1'
const FONT_SIZE_LEVELS = Object.freeze(['standard', 'large', 'extra-large'])
const SAVE_ERROR_MESSAGE = '文字大小暂时没有保存，下次打开时可能恢复为标准字号。'

function isFontSizeLevel(value) {
  return typeof value === 'string' && FONT_SIZE_LEVELS.includes(value)
}

function normalizeFontSizeLevel(value) {
  return isFontSizeLevel(value) ? value : 'standard'
}

function fontSizeClassFor(value) {
  return `font-size--${normalizeFontSizeLevel(value)}`
}

function readFontSizePreference(wxApi) {
  try {
    if (!wxApi || typeof wxApi.getStorageSync !== 'function') return 'standard'
    return normalizeFontSizeLevel(wxApi.getStorageSync(FONT_SIZE_STORAGE_KEY))
  } catch (error) {
    return 'standard'
  }
}

function writeFontSizePreference(wxApi, level) {
  if (!isFontSizeLevel(level) || !wxApi || typeof wxApi.setStorageSync !== 'function') {
    return { ok: false, error: { message: SAVE_ERROR_MESSAGE } }
  }
  try {
    wxApi.setStorageSync(FONT_SIZE_STORAGE_KEY, level)
    return { ok: true, data: { level } }
  } catch (error) {
    return { ok: false, error: { message: SAVE_ERROR_MESSAGE } }
  }
}

module.exports = {
  FONT_SIZE_LEVELS,
  FONT_SIZE_STORAGE_KEY,
  SAVE_ERROR_MESSAGE,
  fontSizeClassFor,
  isFontSizeLevel,
  normalizeFontSizeLevel,
  readFontSizePreference,
  writeFontSizePreference
}
