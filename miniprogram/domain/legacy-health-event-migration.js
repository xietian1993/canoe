const { createHealthEvent } = require('./health-event')
const { resolveMood } = require('./moods')
const { STAGES } = require('./stages')

const STAGE_IDS = new Set(STAGES.map((stage) => stage.id))

function hashText(value) {
  let hash = 2166136261
  for (const character of value) {
    hash ^= character.codePointAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(36).padStart(7, '0')
}

function legacyEventId(record) {
  return `evt_legacy_${record.createdAt.toString(36)}_${hashText(record.id)}`
}

function localParts(timestamp) {
  const date = new Date(timestamp)
  return {
    localDate: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
    localTime: `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`,
    timezoneOffset: date.getTimezoneOffset()
  }
}

function migrateLegacyJourneyRecord(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return null
  if (typeof record.id !== 'string' || !record.id) return null
  if (!Number.isSafeInteger(record.createdAt) || record.createdAt < 0) return null
  if (!STAGE_IDS.has(record.stageId) || record.visibility !== 'private') return null
  if (typeof record.note !== 'string' || Array.from(record.note).length > 500) return null

  const mood = resolveMood(record.moodId, record.moodLabel)
  if (!mood) return null
  const parts = localParts(record.createdAt)
  const result = createHealthEvent({
    eventType: 'emotion',
    occurredAt: record.createdAt,
    localDate: parts.localDate,
    localTime: parts.localTime,
    timezoneOffset: parts.timezoneOffset,
    stageId: record.stageId,
    items: [{ catalogItemId: null, labelSnapshot: mood.label, source: 'custom' }],
    details: { moodId: mood.id, intensity: null },
    note: record.note,
    inputMethod: 'manual',
    attachments: []
  }, {
    now: record.createdAt,
    eventId: legacyEventId(record),
    legacySourceId: record.id
  })

  return result.ok ? result.data : null
}

module.exports = {
  legacyEventId,
  migrateLegacyJourneyRecord
}
