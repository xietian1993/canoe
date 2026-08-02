const { resolveMood } = require('./moods')
const { STAGES } = require('./stages')
const { findCatalogItem } = require('./treatment-catalog')

const SCHEMA_VERSION = 3
const EVENT_TYPES = Object.freeze(['medication', 'examination', 'treatment', 'surgery', 'emotion'])
const INTENSITIES = Object.freeze(['mild', 'noticeable', 'strong'])
const DETAIL_KEYS = Object.freeze({
  medication: Object.freeze(['doseValue', 'doseUnit', 'route']),
  examination: Object.freeze(['hospital', 'resultSummary']),
  treatment: Object.freeze(['sessionLabel', 'hospital']),
  surgery: Object.freeze(['hospital']),
  emotion: Object.freeze(['moodId', 'intensity'])
})

const INPUT_FIELDS = Object.freeze([
  'eventType',
  'occurredAt',
  'localDate',
  'localTime',
  'timezoneOffset',
  'stageId',
  'items',
  'details',
  'note',
  'inputMethod',
  'attachments'
])

const STORED_FIELDS = Object.freeze([
  'schemaVersion',
  'eventId',
  ...INPUT_FIELDS,
  'visibility',
  'createdAt',
  'updatedAt',
  'revision',
  'deletedAt',
  'legacySourceId'
])

const EVENT_ID_PATTERN = /^evt_[A-Za-z0-9_-]{16,80}$/
const CATALOG_ITEM_ID_PATTERN = /^[a-z0-9][a-z0-9-]{2,79}$/
const ITEM_ID_PATTERN = /^itm_[a-z0-9]{8,32}$/
const INPUT_ITEM_FIELDS = Object.freeze(['catalogItemId', 'labelSnapshot', 'source'])
const STORED_ITEM_FIELDS = Object.freeze(['itemId', ...INPUT_ITEM_FIELDS])
const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const LOCAL_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/
const MAX_LABEL_LENGTH = 60
const MAX_TEXT_LENGTH = 500
const MAX_EVENT_ITEMS = 30
const STAGE_IDS = new Set(STAGES.map((stage) => stage.id))

function failure(code, message) {
  return { ok: false, error: { code, message } }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function unicodeLength(value) {
  return Array.from(value).length
}

function isSafeTimestamp(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function hasExactKeys(value, keys) {
  if (!isPlainObject(value)) return false
  const actual = Object.keys(value).sort()
  const expected = [...keys].sort()
  return actual.length === expected.length && actual.every((key, index) => key === expected[index])
}

function localPartsFor(occurredAt, timezoneOffset) {
  const shifted = new Date(occurredAt - timezoneOffset * 60 * 1000)
  const year = String(shifted.getUTCFullYear()).padStart(4, '0')
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0')
  const day = String(shifted.getUTCDate()).padStart(2, '0')
  const hour = String(shifted.getUTCHours()).padStart(2, '0')
  const minute = String(shifted.getUTCMinutes()).padStart(2, '0')
  return { localDate: `${year}-${month}-${day}`, localTime: `${hour}:${minute}` }
}

function validateText(value, code, message, maximum = MAX_TEXT_LENGTH) {
  if (typeof value !== 'string') return failure(code, message)
  if (unicodeLength(value) > maximum) return failure('TEXT_TOO_LONG', `文字不能超过 ${maximum} 个字符。`)
  return { ok: true, data: value }
}

function validateDetails(eventType, details, labelSnapshot) {
  const keys = DETAIL_KEYS[eventType]
  if (!keys || !hasExactKeys(details, keys)) {
    return failure('INVALID_EVENT_DETAILS', '记录详情和所选类型不一致。')
  }

  for (const key of keys) {
    if (eventType === 'emotion' && key === 'intensity') continue
    const text = validateText(details[key], 'INVALID_EVENT_DETAILS', '记录详情需要填写为文字。')
    if (!text.ok) return text.error.code === 'TEXT_TOO_LONG' ? text : failure('INVALID_EVENT_DETAILS', '记录详情需要填写为文字。')
  }

  if (eventType === 'examination' && unicodeLength(details.resultSummary) > MAX_TEXT_LENGTH) {
    return failure('TEXT_TOO_LONG', `文字不能超过 ${MAX_TEXT_LENGTH} 个字符。`)
  }

  if (eventType === 'emotion') {
    if (details.intensity !== null && !INTENSITIES.includes(details.intensity)) {
      return failure('INVALID_EVENT_DETAILS', '请选择已有的感受强度。')
    }
    const mood = resolveMood(details.moodId, labelSnapshot)
    if (!mood || mood.label !== labelSnapshot) {
      return failure('INVALID_EVENT_DETAILS', '感受标签与保存内容不一致。')
    }
  }

  return { ok: true, data: { ...details } }
}

function eventItemIdentity(item) {
  return `${item.source}|${item.catalogItemId || ''}|${item.labelSnapshot}`
}

function validateEventItems(eventType, items) {
  if (!Array.isArray(items) || items.length === 0 || (eventType === 'emotion' && items.length !== 1)) {
    return failure('INVALID_EVENT_ITEMS', eventType === 'emotion' ? '请选择一种此刻的感受。' : '请至少选择一个记录项目。')
  }
  if (items.length > MAX_EVENT_ITEMS) {
    return failure('TOO_MANY_EVENT_ITEMS', `一次最多记录 ${MAX_EVENT_ITEMS} 个项目。`)
  }

  const normalized = []
  const identities = new Set()
  const customLabels = new Set()
  for (const item of items) {
    if (!hasExactKeys(item, INPUT_ITEM_FIELDS)) {
      return failure('INVALID_EVENT_ITEM', '记录项目内容不完整。')
    }
    if (!['catalog', 'custom'].includes(item.source)) {
      return failure('INVALID_EVENT_ITEM', '记录项目来源无效。')
    }
    if (typeof item.labelSnapshot !== 'string' || !item.labelSnapshot.trim()) {
      return failure('INVALID_LABEL', '请填写这条记录的名称。')
    }
    const labelSnapshot = item.labelSnapshot.trim()
    if (unicodeLength(labelSnapshot) > MAX_LABEL_LENGTH) {
      return failure('LABEL_TOO_LONG', `记录名称不能超过 ${MAX_LABEL_LENGTH} 个字符。`)
    }

    if (item.source === 'catalog') {
      if (typeof item.catalogItemId !== 'string' || !CATALOG_ITEM_ID_PATTERN.test(item.catalogItemId)) {
        return failure('INVALID_EVENT_ITEM', '标准记录项目标识无效。')
      }
      const catalogItem = findCatalogItem(item.catalogItemId)
      if (!catalogItem || catalogItem.type !== eventType) {
        return failure('INVALID_EVENT_ITEM', '标准记录项目与当前类型不一致。')
      }
    } else if (item.catalogItemId !== null) {
      return failure('INVALID_EVENT_ITEM', '手动填写的项目不能带有标准项目标识。')
    }

    const next = {
      catalogItemId: item.catalogItemId,
      labelSnapshot,
      source: item.source
    }
    const identity = eventItemIdentity(next)
    if (identities.has(identity)) return failure('DUPLICATE_EVENT_ITEM', '同一个记录项目不需要重复添加。')
    identities.add(identity)
    if (next.source === 'custom') {
      const customKey = next.labelSnapshot.toLocaleLowerCase()
      if (customLabels.has(customKey)) return failure('DUPLICATE_EVENT_ITEM', '同一个手动填写项目不需要重复添加。')
      customLabels.add(customKey)
    }
    normalized.push(next)
  }

  return { ok: true, data: normalized }
}

function fnv1a(value) {
  let hash = 2166136261
  for (const character of value) {
    hash ^= character.codePointAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function itemIdFor(eventId, item, salt = 0) {
  const hash = fnv1a(`${eventId}|${eventItemIdentity(item)}|${salt}`).toString(36).padStart(8, '0')
  return `itm_${hash}`
}

function createStoredEventItems(eventId, items, existingItems = []) {
  const existingByIdentity = new Map(existingItems.map((item) => [eventItemIdentity(item), item.itemId]))
  const usedIds = new Set()
  return items.map((item) => {
    const identity = eventItemIdentity(item)
    let itemId = existingByIdentity.get(identity) || itemIdFor(eventId, item)
    let salt = 1
    while (usedIds.has(itemId)) {
      itemId = itemIdFor(eventId, item, salt)
      salt += 1
    }
    usedIds.add(itemId)
    return { itemId, ...item }
  })
}

function validateHealthEventInput(input, now = Date.now()) {
  if (!isPlainObject(input)) return failure('INVALID_EVENT', '记录内容不完整。')

  const unknownField = Object.keys(input).find((key) => !INPUT_FIELDS.includes(key))
  if (unknownField) return failure('UNKNOWN_FIELD', '记录中包含无法识别的字段。')

  if (!EVENT_TYPES.includes(input.eventType)) return failure('INVALID_EVENT_TYPE', '请选择记录类型。')
  if (!isSafeTimestamp(now)) return failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。')
  if (!isSafeTimestamp(input.occurredAt)) return failure('INVALID_TIMESTAMP', '请选择有效的记录时间。')
  if (input.occurredAt > now) return failure('FUTURE_EVENT', '暂时不能记录未来时间。')

  if (!Number.isInteger(input.timezoneOffset) || input.timezoneOffset < -840 || input.timezoneOffset > 840) {
    return failure('INVALID_TIMEZONE', '当前时区不可用，请重新选择时间。')
  }
  if (typeof input.localDate !== 'string' || !LOCAL_DATE_PATTERN.test(input.localDate)) {
    return failure('INVALID_LOCAL_DATE', '请选择有效日期。')
  }
  if (typeof input.localTime !== 'string' || !LOCAL_TIME_PATTERN.test(input.localTime)) {
    return failure('INVALID_LOCAL_TIME', '请选择有效时间。')
  }
  const localParts = localPartsFor(input.occurredAt, input.timezoneOffset)
  if (input.localDate !== localParts.localDate) return failure('INVALID_LOCAL_DATE', '日期和记录时间不一致。')
  if (input.localTime !== localParts.localTime) return failure('INVALID_LOCAL_TIME', '时间和记录时刻不一致。')

  if (!STAGE_IDS.has(input.stageId)) return failure('INVALID_STAGE', '请选择有效的当前阶段。')
  const items = validateEventItems(input.eventType, input.items)
  if (!items.ok) return items

  const details = validateDetails(input.eventType, input.details, items.data[0].labelSnapshot)
  if (!details.ok) return details

  const note = validateText(input.note, 'INVALID_NOTE', '补充说明需要填写为文字。')
  if (!note.ok) return note
  if (input.inputMethod !== 'manual') {
    return failure('INPUT_METHOD_UNSUPPORTED', '当前版本仅支持手动填写。')
  }
  if (!Array.isArray(input.attachments) || input.attachments.length > 0) {
    return failure('ATTACHMENTS_UNSUPPORTED', '当前版本暂不保存图片或附件。')
  }

  return {
    ok: true,
    data: {
      eventType: input.eventType,
      occurredAt: input.occurredAt,
      localDate: input.localDate,
      localTime: input.localTime,
      timezoneOffset: input.timezoneOffset,
      stageId: input.stageId,
      items: items.data,
      details: details.data,
      note: input.note,
      inputMethod: 'manual',
      attachments: []
    }
  }
}

function createEventId(now = Date.now(), randomText = Math.random().toString(36).slice(2)) {
  const safeNow = isSafeTimestamp(now) ? now : Date.now()
  const safeRandom = String(randomText || 'local').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 48) || 'local'
  const payload = `${safeNow.toString(36)}_${safeRandom}`.padEnd(16, '0')
  return `evt_${payload}`
}

function createHealthEvent(input, context = {}) {
  const now = context.now === undefined ? Date.now() : context.now
  const validated = validateHealthEventInput(input, now)
  if (!validated.ok) return validated

  const eventId = context.eventId || createEventId(now, context.randomText)
  if (typeof eventId !== 'string' || !EVENT_ID_PATTERN.test(eventId)) {
    return failure('INVALID_EVENT_ID', '记录标识无效，请重新保存。')
  }
  const legacySourceId = context.legacySourceId === undefined ? null : context.legacySourceId
  if (legacySourceId !== null && (typeof legacySourceId !== 'string' || !legacySourceId)) {
    return failure('INVALID_LEGACY_SOURCE', '旧记录来源标识无效。')
  }

  return {
    ok: true,
    data: {
      schemaVersion: SCHEMA_VERSION,
      eventId,
      ...validated.data,
      items: createStoredEventItems(eventId, validated.data.items),
      visibility: 'private',
      createdAt: now,
      updatedAt: now,
      revision: 1,
      deletedAt: null,
      legacySourceId
    }
  }
}

function updateHealthEvent(existing, input, now = Date.now()) {
  if (!isStoredHealthEvent(existing)) return failure('INVALID_STORED_EVENT', '原记录不可用，请刷新后重试。')
  if (existing.deletedAt !== null) return failure('EVENT_DELETED', '这条记录已经删除。')
  if (!isSafeTimestamp(now) || now < existing.createdAt) return failure('INVALID_TIMESTAMP', '更新时间不可用，请稍后再试。')

  const validated = validateHealthEventInput(input, now)
  if (!validated.ok) return validated

  return {
    ok: true,
    data: {
      schemaVersion: SCHEMA_VERSION,
      eventId: existing.eventId,
      ...validated.data,
      items: createStoredEventItems(existing.eventId, validated.data.items, existing.items),
      visibility: 'private',
      createdAt: existing.createdAt,
      updatedAt: now,
      revision: existing.revision + 1,
      deletedAt: null,
      legacySourceId: existing.legacySourceId
    }
  }
}

function softDeleteHealthEvent(existing, now = Date.now()) {
  if (!isStoredHealthEvent(existing)) return failure('INVALID_STORED_EVENT', '原记录不可用，请刷新后重试。')
  if (existing.deletedAt !== null) return failure('EVENT_DELETED', '这条记录已经删除。')
  if (!isSafeTimestamp(now) || now < existing.createdAt) return failure('INVALID_TIMESTAMP', '删除时间不可用，请稍后再试。')

  return {
    ok: true,
    data: {
      ...existing,
      updatedAt: now,
      revision: existing.revision + 1,
      deletedAt: now
    }
  }
}

function isStoredHealthEvent(value) {
  if (!isPlainObject(value) || !hasExactKeys(value, STORED_FIELDS)) return false
  if (value.schemaVersion !== SCHEMA_VERSION) return false
  if (typeof value.eventId !== 'string' || !EVENT_ID_PATTERN.test(value.eventId)) return false
  if (value.visibility !== 'private') return false
  if (!isSafeTimestamp(value.createdAt) || !isSafeTimestamp(value.updatedAt) || value.updatedAt < value.createdAt) return false
  if (!Number.isSafeInteger(value.revision) || value.revision < 1) return false
  if (value.deletedAt !== null && (!isSafeTimestamp(value.deletedAt) || value.deletedAt !== value.updatedAt)) return false
  if (value.legacySourceId !== null && (typeof value.legacySourceId !== 'string' || !value.legacySourceId)) return false
  if (!Array.isArray(value.items) || value.items.length === 0) return false
  const itemIds = new Set()
  for (const item of value.items) {
    if (!hasExactKeys(item, STORED_ITEM_FIELDS)) return false
    if (typeof item.itemId !== 'string' || !ITEM_ID_PATTERN.test(item.itemId) || itemIds.has(item.itemId)) return false
    itemIds.add(item.itemId)
  }

  const input = {}
  for (const field of INPUT_FIELDS) {
    input[field] = field === 'items'
      ? value.items.map(({ catalogItemId, labelSnapshot, source }) => ({ catalogItemId, labelSnapshot, source }))
      : value[field]
  }
  return validateHealthEventInput(input, Math.max(value.occurredAt, value.updatedAt)).ok
}

module.exports = {
  CATALOG_ITEM_ID_PATTERN,
  DETAIL_KEYS,
  EVENT_TYPES,
  INTENSITIES,
  MAX_LABEL_LENGTH,
  MAX_EVENT_ITEMS,
  MAX_TEXT_LENGTH,
  SCHEMA_VERSION,
  createStoredEventItems,
  createEventId,
  createHealthEvent,
  isStoredHealthEvent,
  softDeleteHealthEvent,
  updateHealthEvent,
  validateHealthEventInput
}
