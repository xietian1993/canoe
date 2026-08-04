const { isAcceptedConsent, isValidConsent } = require('../domain/consent')
const {
  EVENT_TYPES,
  createEventId,
  createHealthEvent,
  isStoredHealthEvent,
  softDeleteHealthEvent: deleteStoredHealthEvent,
  updateHealthEvent: updateStoredHealthEvent
} = require('../domain/health-event')
const { migrateLegacyJourneyRecord } = require('../domain/legacy-health-event-migration')
const { findCatalogItem } = require('../domain/treatment-catalog')

const HEALTH_EVENT_STORAGE_KEYS = Object.freeze({
  events: 'canoe:v3:health-events',
  syncMeta: 'canoe:v3:health-event-sync-meta',
  migration: 'canoe:v3:journey-migration',
  catalogRecent: 'canoe:v3:treatment-catalog-recent',
  schemaMigration: 'canoe:v3:health-event-migration'
})

const V2_HEALTH_EVENT_STORAGE_KEYS = Object.freeze({
  events: 'canoe:v2:health-events',
  syncMeta: 'canoe:v2:health-event-sync-meta',
  migration: 'canoe:v2:journey-migration',
  catalogRecent: 'canoe:v2:treatment-catalog-recent'
})

const LEGACY_STORAGE_KEYS = Object.freeze({
  consent: 'canoe:v1:consent',
  journeyRecords: 'canoe:v1:journey-records'
})

const MAX_RECENT_ITEMS = 8
const EVENT_PAYLOAD_FIELDS = Object.freeze([
  'eventType', 'occurredAt', 'localDate', 'localTime', 'timezoneOffset', 'stageId',
  'items', 'details', 'note', 'inputMethod', 'attachments', 'visibility'
])
const V2_EVENT_FIELDS = Object.freeze([
  'schemaVersion', 'eventId', 'eventType', 'occurredAt', 'localDate', 'localTime',
  'timezoneOffset', 'stageId', 'catalogItemId', 'labelSnapshot', 'details', 'note',
  'inputMethod', 'attachments', 'visibility', 'createdAt', 'updatedAt', 'revision',
  'deletedAt', 'legacySourceId'
])

function success(data) {
  return { ok: true, data }
}

function failure(code, message) {
  return { ok: false, error: { code, message } }
}

function cloneValue(value) {
  const serialized = JSON.stringify(value)
  if (typeof serialized !== 'string') throw new Error('Value is not JSON serializable')
  return JSON.parse(serialized)
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function exactKeys(value, keys) {
  if (!isPlainObject(value)) return false
  const actual = Object.keys(value).sort()
  const expected = [...keys].sort()
  return actual.length === expected.length && actual.every((key, index) => key === expected[index])
}

function sameEventPayload(left, right) {
  return EVENT_PAYLOAD_FIELDS.every((field) => JSON.stringify(left[field]) === JSON.stringify(right[field]))
}

function isValidEventArray(value) {
  if (!Array.isArray(value) || !value.every(isStoredHealthEvent)) return false
  const ids = new Set(value.map((event) => event.eventId))
  const legacyIds = value.filter((event) => event.legacySourceId !== null).map((event) => event.legacySourceId)
  return ids.size === value.length && new Set(legacyIds).size === legacyIds.length
}

function isValidSyncMeta(value) {
  if (!isPlainObject(value)) return false
  return Object.entries(value).every(([eventId, meta]) => (
    exactKeys(meta, ['eventId', 'syncState', 'lastSyncedAt'])
    && meta.eventId === eventId
    && meta.syncState === 'local-only'
    && meta.lastSyncedAt === null
  ))
}

function isValidMigrationMarker(value) {
  return value === null || (
    exactKeys(value, ['version', 'completedAt'])
    && value.version === 1
    && Number.isSafeInteger(value.completedAt)
    && value.completedAt >= 0
  )
}

function isValidSchemaMigrationMarker(value) {
  return exactKeys(value, ['version', 'completedAt'])
    && value.version === 3
    && Number.isSafeInteger(value.completedAt)
    && value.completedAt >= 0
}

function isValidRecentMap(value) {
  if (!isPlainObject(value)) return false
  return Object.entries(value).every(([type, itemIds]) => {
    if (!EVENT_TYPES.includes(type) || !Array.isArray(itemIds) || itemIds.length > MAX_RECENT_ITEMS) return false
    if (new Set(itemIds).size !== itemIds.length) return false
    return itemIds.every((itemId) => findCatalogItem(itemId)?.type === type)
  })
}

function migrateStoredV2Event(value) {
  if (!exactKeys(value, V2_EVENT_FIELDS) || value.schemaVersion !== 2) return null
  if (!Number.isSafeInteger(value.createdAt) || value.createdAt < 0) return null
  if (!Number.isSafeInteger(value.updatedAt) || value.updatedAt < value.createdAt) return null
  if (!Number.isSafeInteger(value.revision) || value.revision < 1) return null
  if (value.deletedAt !== null && value.deletedAt !== value.updatedAt) return null

  const created = createHealthEvent({
    eventType: value.eventType,
    occurredAt: value.occurredAt,
    localDate: value.localDate,
    localTime: value.localTime,
    timezoneOffset: value.timezoneOffset,
    stageId: value.stageId,
    items: [{
      catalogItemId: value.catalogItemId,
      labelSnapshot: value.labelSnapshot,
      source: value.catalogItemId === null ? 'custom' : 'catalog'
    }],
    details: value.details,
    note: value.note,
    inputMethod: value.inputMethod,
    attachments: value.attachments
  }, {
    now: Math.max(value.occurredAt, value.createdAt, value.updatedAt),
    eventId: value.eventId,
    legacySourceId: value.legacySourceId
  })
  if (!created.ok || value.visibility !== 'private') return null
  const migrated = {
    ...created.data,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    revision: value.revision,
    deletedAt: value.deletedAt
  }
  return isStoredHealthEvent(migrated) ? migrated : null
}

function migrateV2EventArray(value) {
  if (!Array.isArray(value)) return null
  const migrated = value.map(migrateStoredV2Event)
  if (migrated.some((event) => event === null)) return null
  const eventIds = migrated.map((event) => event.eventId)
  const legacyIds = migrated.filter((event) => event.legacySourceId !== null).map((event) => event.legacySourceId)
  if (new Set(eventIds).size !== eventIds.length || new Set(legacyIds).size !== legacyIds.length) return null
  return migrated
}

function createLocalHealthEventRepository(options = {}) {
  const storage = options.storage
  const now = typeof options.now === 'function' ? options.now : Date.now
  const randomText = typeof options.randomText === 'function'
    ? options.randomText
    : () => Math.random().toString(36).slice(2)

  function read(key, fallback, validator) {
    try {
      if (!storage || typeof storage.get !== 'function') throw new Error('Storage unavailable')
      const value = storage.get(key)
      if (value === undefined || value === null || value === '') return success(cloneValue(fallback))
      if (!validator(value)) throw new Error('Stored value is malformed')
      return success(cloneValue(value))
    } catch (error) {
      return failure('STORAGE_READ_FAILED', '暂时没能读取治疗记录，请重新加载。')
    }
  }

  function write(key, value) {
    try {
      if (!storage || typeof storage.set !== 'function') throw new Error('Storage unavailable')
      const cloned = cloneValue(value)
      storage.set(key, cloned)
      return success(cloneValue(cloned))
    } catch (error) {
      return failure('STORAGE_WRITE_FAILED', '没有保存成功，请再试一次。')
    }
  }

  function timestamp() {
    const value = now()
    if (!Number.isSafeInteger(value) || value < 0) return null
    return value
  }

  function rawValue(key) {
    try {
      if (!storage || typeof storage.get !== 'function') throw new Error('Storage unavailable')
      return success(storage.get(key))
    } catch (error) {
      return failure('STORAGE_READ_FAILED', '暂时没能读取治疗记录，请重新加载。')
    }
  }

  function ensureSchemaV3() {
    const markerRaw = rawValue(HEALTH_EVENT_STORAGE_KEYS.schemaMigration)
    if (!markerRaw.ok) return markerRaw
    if (markerRaw.data !== undefined && markerRaw.data !== null && markerRaw.data !== '') {
      return isValidSchemaMigrationMarker(markerRaw.data)
        ? success(null)
        : failure('STORAGE_READ_FAILED', '暂时没能读取治疗记录，请重新加载。')
    }

    const v2EventsRaw = rawValue(V2_HEALTH_EVENT_STORAGE_KEYS.events)
    if (!v2EventsRaw.ok) return v2EventsRaw
    const rawEvents = v2EventsRaw.data === undefined || v2EventsRaw.data === null || v2EventsRaw.data === ''
      ? []
      : v2EventsRaw.data
    const migratedEvents = migrateV2EventArray(rawEvents)
    if (migratedEvents === null) return failure('STORAGE_READ_FAILED', '暂时没能读取治疗记录，请重新加载。')

    const v2MetaRaw = rawValue(V2_HEALTH_EVENT_STORAGE_KEYS.syncMeta)
    if (!v2MetaRaw.ok) return v2MetaRaw
    const previousMeta = v2MetaRaw.data === undefined || v2MetaRaw.data === null || v2MetaRaw.data === ''
      ? {}
      : v2MetaRaw.data
    if (!isValidSyncMeta(previousMeta)) return failure('STORAGE_READ_FAILED', '暂时没能读取治疗记录，请重新加载。')
    const nextMeta = Object.fromEntries(migratedEvents.map((event) => [
      event.eventId,
      previousMeta[event.eventId] || { eventId: event.eventId, syncState: 'local-only', lastSyncedAt: null }
    ]))

    const v2RecentRaw = rawValue(V2_HEALTH_EVENT_STORAGE_KEYS.catalogRecent)
    if (!v2RecentRaw.ok) return v2RecentRaw
    const nextRecent = v2RecentRaw.data === undefined || v2RecentRaw.data === null || v2RecentRaw.data === ''
      ? {}
      : v2RecentRaw.data
    if (!isValidRecentMap(nextRecent)) return failure('STORAGE_READ_FAILED', '暂时没能读取治疗记录，请重新加载。')

    const current = timestamp()
    if (current === null) return failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。')
    const writes = [
      write(HEALTH_EVENT_STORAGE_KEYS.events, migratedEvents),
      write(HEALTH_EVENT_STORAGE_KEYS.syncMeta, nextMeta),
      write(HEALTH_EVENT_STORAGE_KEYS.catalogRecent, nextRecent)
    ]
    const failedWrite = writes.find((result) => !result.ok)
    if (failedWrite) return failedWrite
    return write(HEALTH_EVENT_STORAGE_KEYS.schemaMigration, { version: 3, completedAt: current })
  }

  function readConsent() {
    return read(LEGACY_STORAGE_KEYS.consent, null, isValidConsent)
  }

  function requireConsent() {
    const result = readConsent()
    if (!result.ok) return result
    return isAcceptedConsent(result.data)
      ? result
      : failure('CONSENT_REQUIRED', '请先单独同意敏感信息处理说明。')
  }

  function readEvents() {
    const schema = ensureSchemaV3()
    if (!schema.ok) return schema
    return read(HEALTH_EVENT_STORAGE_KEYS.events, [], isValidEventArray)
  }

  function readSyncMeta() {
    const schema = ensureSchemaV3()
    if (!schema.ok) return schema
    return read(HEALTH_EVENT_STORAGE_KEYS.syncMeta, {}, isValidSyncMeta)
  }

  function readMigrationMarker() {
    const schema = ensureSchemaV3()
    if (!schema.ok) return schema
    return read(HEALTH_EVENT_STORAGE_KEYS.migration, null, isValidMigrationMarker)
  }

  function readRecent() {
    const schema = ensureSchemaV3()
    if (!schema.ok) return schema
    return read(HEALTH_EVENT_STORAGE_KEYS.catalogRecent, {}, isValidRecentMap)
  }

  function localOnlyMeta(eventId) {
    return { eventId, syncState: 'local-only', lastSyncedAt: null }
  }

  function persistEventsAndMeta(events, syncMeta) {
    const eventWrite = write(HEALTH_EVENT_STORAGE_KEYS.events, events)
    if (!eventWrite.ok) return eventWrite
    const metaWrite = write(HEALTH_EVENT_STORAGE_KEYS.syncMeta, syncMeta)
    if (!metaWrite.ok) return metaWrite
    return success(null)
  }

  return {
    createHealthEvent(input, options = {}) {
      const consent = requireConsent()
      if (!consent.ok) return Promise.resolve(consent)
      const eventsResult = readEvents()
      if (!eventsResult.ok) return Promise.resolve(eventsResult)
      const metaResult = readSyncMeta()
      if (!metaResult.ok) return Promise.resolve(metaResult)
      const current = timestamp()
      if (current === null) return Promise.resolve(failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。'))

      const requestedEventId = typeof options.eventId === 'string' ? options.eventId : ''
      let eventId = requestedEventId || createEventId(current, randomText())
      if (!requestedEventId && eventsResult.data.some((event) => event.eventId === eventId)) {
        eventId = createEventId(current, `${randomText()}_${eventsResult.data.length + 1}`)
      }
      const created = createHealthEvent(input, { now: current, eventId })
      if (!created.ok) return Promise.resolve(created)
      const existing = requestedEventId
        ? eventsResult.data.find((event) => event.eventId === requestedEventId)
        : null
      if (existing) {
        if (existing.deletedAt !== null) {
          return Promise.resolve(failure('EVENT_ID_CONFLICT', '对应安排的记录已被删除，无法重复转换。'))
        }
        return Promise.resolve(sameEventPayload(existing, created.data)
          ? success(cloneValue(existing))
          : failure('OPERATION_CONFLICT', '这项安排已有一条内容不同的记录，请返回日历查看。'))
      }
      const nextEvents = eventsResult.data.concat(created.data)
      const nextMeta = { ...metaResult.data, [created.data.eventId]: localOnlyMeta(created.data.eventId) }
      const persisted = persistEventsAndMeta(nextEvents, nextMeta)
      return Promise.resolve(persisted.ok ? success(cloneValue(created.data)) : persisted)
    },

    getHealthEvent(eventId, options = {}) {
      const eventsResult = readEvents()
      if (!eventsResult.ok) return Promise.resolve(eventsResult)
      const found = eventsResult.data.find((event) => event.eventId === eventId)
      if (!found || (found.deletedAt !== null && options.includeDeleted !== true)) {
        return Promise.resolve(failure('NOT_FOUND', '没有找到这条记录。'))
      }
      return Promise.resolve(success(cloneValue(found)))
    },

    restoreHealthEvent(eventId, input, expectedRevision) {
      const consent = requireConsent()
      if (!consent.ok) return Promise.resolve(consent)
      if (typeof eventId !== 'string' || !/^evt_plan_[a-f0-9]{32}$/.test(eventId)) {
        return Promise.resolve(failure('INVALID_EVENT_ID', '只能修复治疗方案生成的记录。'))
      }
      const eventsResult = readEvents()
      if (!eventsResult.ok) return Promise.resolve(eventsResult)
      const index = eventsResult.data.findIndex((event) => event.eventId === eventId)
      if (index < 0) return Promise.resolve(failure('NOT_FOUND', '没有找到这条记录。'))
      const existing = eventsResult.data[index]
      if (existing.deletedAt === null) return Promise.resolve(success(cloneValue(existing)))
      if (Number.isSafeInteger(expectedRevision) && existing.revision !== expectedRevision) {
        return Promise.resolve(failure('REVISION_CONFLICT', '记录已经发生变化，请重新打开后再修复。'))
      }
      const current = timestamp()
      if (current === null) return Promise.resolve(failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。'))
      const created = createHealthEvent(input, { now: current, eventId })
      if (!created.ok) return Promise.resolve(created)
      if (existing.eventType !== 'treatment' || existing.localDate !== created.data.localDate) {
        return Promise.resolve(failure('EVENT_ID_CONFLICT', '对应安排的原记录无法安全修复。'))
      }
      const restored = {
        ...created.data,
        createdAt: existing.createdAt,
        updatedAt: current,
        revision: existing.revision + 1
      }
      const nextEvents = eventsResult.data.slice()
      nextEvents[index] = restored
      const metaResult = readSyncMeta()
      if (!metaResult.ok) return Promise.resolve(metaResult)
      const persisted = persistEventsAndMeta(nextEvents, { ...metaResult.data, [eventId]: localOnlyMeta(eventId) })
      return Promise.resolve(persisted.ok ? success(cloneValue(restored)) : persisted)
    },

    listHealthEvents(options = {}) {
      const eventsResult = readEvents()
      if (!eventsResult.ok) return Promise.resolve(eventsResult)
      const filtered = eventsResult.data
        .filter((event) => options.includeDeleted === true || event.deletedAt === null)
        .filter((event) => !options.fromDate || event.localDate >= options.fromDate)
        .filter((event) => !options.toDate || event.localDate <= options.toDate)
        .sort((left, right) => left.occurredAt - right.occurredAt || left.eventId.localeCompare(right.eventId))
      return Promise.resolve(success(cloneValue(filtered)))
    },

    updateHealthEvent(eventId, input, expectedRevision) {
      const consent = requireConsent()
      if (!consent.ok) return Promise.resolve(consent)
      const eventsResult = readEvents()
      if (!eventsResult.ok) return Promise.resolve(eventsResult)
      const index = eventsResult.data.findIndex((event) => event.eventId === eventId)
      if (index < 0) return Promise.resolve(failure('NOT_FOUND', '没有找到这条记录。'))
      const existing = eventsResult.data[index]
      if (existing.revision !== expectedRevision) {
        return Promise.resolve(failure('REVISION_CONFLICT', '记录已经发生变化，请重新打开后再修改。'))
      }
      const current = timestamp()
      if (current === null) return Promise.resolve(failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。'))
      const updated = updateStoredHealthEvent(existing, input, current)
      if (!updated.ok) return Promise.resolve(updated)
      const nextEvents = eventsResult.data.slice()
      nextEvents[index] = updated.data
      const metaResult = readSyncMeta()
      if (!metaResult.ok) return Promise.resolve(metaResult)
      const nextMeta = { ...metaResult.data, [eventId]: localOnlyMeta(eventId) }
      const persisted = persistEventsAndMeta(nextEvents, nextMeta)
      return Promise.resolve(persisted.ok ? success(cloneValue(updated.data)) : persisted)
    },

    softDeleteHealthEvent(eventId, expectedRevision) {
      const consent = requireConsent()
      if (!consent.ok) return Promise.resolve(consent)
      const eventsResult = readEvents()
      if (!eventsResult.ok) return Promise.resolve(eventsResult)
      const index = eventsResult.data.findIndex((event) => event.eventId === eventId)
      if (index < 0) return Promise.resolve(failure('NOT_FOUND', '没有找到这条记录。'))
      const existing = eventsResult.data[index]
      if (existing.revision !== expectedRevision) {
        return Promise.resolve(failure('REVISION_CONFLICT', '记录已经发生变化，请重新打开后再删除。'))
      }
      const current = timestamp()
      if (current === null) return Promise.resolve(failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。'))
      const deleted = deleteStoredHealthEvent(existing, current)
      if (!deleted.ok) return Promise.resolve(deleted)
      const nextEvents = eventsResult.data.slice()
      nextEvents[index] = deleted.data
      const metaResult = readSyncMeta()
      if (!metaResult.ok) return Promise.resolve(metaResult)
      const nextMeta = { ...metaResult.data, [eventId]: localOnlyMeta(eventId) }
      const persisted = persistEventsAndMeta(nextEvents, nextMeta)
      return Promise.resolve(persisted.ok ? success(cloneValue(deleted.data)) : persisted)
    },

    migrateLegacyJourneyRecords() {
      const consent = requireConsent()
      if (!consent.ok) return Promise.resolve(consent)
      const markerResult = readMigrationMarker()
      if (!markerResult.ok) return Promise.resolve(markerResult)
      if (markerResult.data !== null) {
        return Promise.resolve(success({ migrated: 0, alreadyCompleted: true }))
      }

      let legacyRecords
      try {
        if (!storage || typeof storage.get !== 'function') throw new Error('Storage unavailable')
        const raw = storage.get(LEGACY_STORAGE_KEYS.journeyRecords)
        legacyRecords = raw === undefined || raw === null || raw === '' ? [] : cloneValue(raw)
      } catch (error) {
        return Promise.resolve(failure('STORAGE_READ_FAILED', '暂时没能读取旧记录，请重新加载。'))
      }
      if (!Array.isArray(legacyRecords)) {
        return Promise.resolve(failure('MIGRATION_FAILED', '旧记录格式异常，尚未进行迁移。'))
      }
      const migrated = legacyRecords.map(migrateLegacyJourneyRecord)
      if (migrated.some((event) => event === null)) {
        return Promise.resolve(failure('MIGRATION_FAILED', '有一条旧记录无法安全迁移，原记录仍保留在本机。'))
      }

      const eventsResult = readEvents()
      if (!eventsResult.ok) return Promise.resolve(eventsResult)
      const metaResult = readSyncMeta()
      if (!metaResult.ok) return Promise.resolve(metaResult)
      const byLegacyId = new Map(eventsResult.data
        .filter((event) => event.legacySourceId !== null)
        .map((event) => [event.legacySourceId, event]))
      const nextEvents = eventsResult.data.slice()
      const nextMeta = { ...metaResult.data }
      let migratedCount = 0

      for (const event of migrated) {
        const existing = byLegacyId.get(event.legacySourceId)
        if (existing) {
          if (existing.eventId !== event.eventId) {
            return Promise.resolve(failure('MIGRATION_CONFLICT', '旧记录与已迁移内容不一致，原记录仍保留在本机。'))
          }
          nextMeta[event.eventId] = localOnlyMeta(event.eventId)
          continue
        }
        if (nextEvents.some((candidate) => candidate.eventId === event.eventId)) {
          return Promise.resolve(failure('MIGRATION_CONFLICT', '旧记录标识发生冲突，原记录仍保留在本机。'))
        }
        nextEvents.push(event)
        nextMeta[event.eventId] = localOnlyMeta(event.eventId)
        byLegacyId.set(event.legacySourceId, event)
        migratedCount += 1
      }

      const persisted = persistEventsAndMeta(nextEvents, nextMeta)
      if (!persisted.ok) return Promise.resolve(persisted)
      const verified = readEvents()
      if (!verified.ok || migrated.some((expected) => !verified.data.some((actual) => actual.eventId === expected.eventId))) {
        return Promise.resolve(failure('MIGRATION_FAILED', '旧记录尚未完成迁移，原记录仍保留在本机。'))
      }
      const completedAt = timestamp()
      if (completedAt === null) return Promise.resolve(failure('INVALID_TIMESTAMP', '当前时间不可用，请稍后再试。'))
      const markerWrite = write(HEALTH_EVENT_STORAGE_KEYS.migration, { version: 1, completedAt })
      return Promise.resolve(markerWrite.ok
        ? success({ migrated: migratedCount, alreadyCompleted: false })
        : markerWrite)
    },

    listRecentCatalogItems(type) {
      if (!EVENT_TYPES.includes(type)) return Promise.resolve(failure('INVALID_EVENT_TYPE', '记录类型无效。'))
      const recentResult = readRecent()
      if (!recentResult.ok) return Promise.resolve(recentResult)
      return Promise.resolve(success(cloneValue(recentResult.data[type] || [])))
    },

    markCatalogItemUsed(type, itemId) {
      const consent = requireConsent()
      if (!consent.ok) return Promise.resolve(consent)
      const item = findCatalogItem(itemId)
      if (!item || item.type !== type) {
        return Promise.resolve(failure('INVALID_CATALOG_ITEM', '没有找到对应的标准记录项。'))
      }
      const recentResult = readRecent()
      if (!recentResult.ok) return Promise.resolve(recentResult)
      const previous = recentResult.data[type] || []
      const next = [itemId, ...previous.filter((candidate) => candidate !== itemId)].slice(0, MAX_RECENT_ITEMS)
      const writeResult = write(HEALTH_EVENT_STORAGE_KEYS.catalogRecent, {
        ...recentResult.data,
        [type]: next
      })
      return Promise.resolve(writeResult.ok ? success(cloneValue(next)) : writeResult)
    },

    clearLocalHealthEventData() {
      if (!storage || typeof storage.remove !== 'function' || typeof storage.get !== 'function') {
        return Promise.resolve(failure('STORAGE_WRITE_FAILED', '暂时没有清除成功，请再试一次。'))
      }
      let failed = false
      const keys = [...Object.values(HEALTH_EVENT_STORAGE_KEYS), ...Object.values(V2_HEALTH_EVENT_STORAGE_KEYS)]
      for (const key of keys) {
        try { storage.remove(key) } catch (error) { failed = true }
      }
      for (const key of keys) {
        try {
          const remaining = storage.get(key)
          if (remaining !== undefined && remaining !== null && remaining !== '') failed = true
        } catch (error) {
          failed = true
        }
      }
      return Promise.resolve(failed
        ? failure('STORAGE_WRITE_FAILED', '暂时没有清除成功，请再试一次。')
        : success(null))
    }
  }
}

module.exports = {
  HEALTH_EVENT_STORAGE_KEYS,
  LEGACY_STORAGE_KEYS,
  V2_HEALTH_EVENT_STORAGE_KEYS,
  createLocalHealthEventRepository
}
