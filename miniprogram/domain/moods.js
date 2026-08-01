const MAX_CUSTOM_MOOD_LENGTH = 12
const CUSTOM_MOOD_ID_PATTERN = /^custom_[a-z0-9]+(?:_[a-z0-9]+)*$/

const MOODS = Object.freeze([
  Object.freeze({ id: 'calm', label: '平静' }),
  Object.freeze({ id: 'worried', label: '有点担心' }),
  Object.freeze({ id: 'sad', label: '难过' }),
  Object.freeze({ id: 'tired', label: '疲惫' }),
  Object.freeze({ id: 'unsure', label: '还说不清' })
])

function moodError(code, message) {
  return { ok: false, error: { code, message } }
}

function normalizeCustomMoodLabel(value) {
  if (typeof value !== 'string') {
    return moodError('INVALID_CUSTOM_MOOD', '自定义感受需要是文字。')
  }
  const label = value.trim().replace(/\s+/g, ' ')
  if (!label) {
    return moodError('EMPTY_CUSTOM_MOOD', '写下一个想保存的感受标签。')
  }
  if (Array.from(label).length > MAX_CUSTOM_MOOD_LENGTH) {
    return moodError('CUSTOM_MOOD_TOO_LONG', `自定义感受不能超过 ${MAX_CUSTOM_MOOD_LENGTH} 个字符。`)
  }
  return { ok: true, data: label }
}

function customMoodId(label) {
  return `custom_${Array.from(label).map((character) => character.codePointAt(0).toString(36)).join('_')}`
}

function createCustomMood(value) {
  const normalized = normalizeCustomMoodLabel(value)
  if (!normalized.ok) return null
  return Object.freeze({
    id: customMoodId(normalized.data),
    label: normalized.data,
    custom: true
  })
}

function isValidCustomMood(value) {
  if (!value || value.custom !== true || typeof value.id !== 'string' || !CUSTOM_MOOD_ID_PATTERN.test(value.id)) return false
  const normalized = normalizeCustomMoodLabel(value.label)
  if (!normalized.ok || normalized.data !== value.label) return false
  const expected = createCustomMood(value.label)
  return Boolean(expected && expected.id === value.id)
}

function resolveMood(moodId, moodLabel) {
  const canonical = MOODS.find((mood) => mood.id === moodId)
  if (canonical) return canonical
  const custom = createCustomMood(moodLabel)
  if (!custom || custom.id !== moodId) return null
  return custom
}

module.exports = {
  CUSTOM_MOOD_ID_PATTERN,
  MAX_CUSTOM_MOOD_LENGTH,
  MOODS,
  createCustomMood,
  isValidCustomMood,
  normalizeCustomMoodLabel,
  resolveMood
}
