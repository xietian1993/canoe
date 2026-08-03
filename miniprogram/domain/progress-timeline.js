const { STAGES } = require('./stages')
const { resolveMood } = require('./moods')
const { validateJourneyRecord } = require('./journey-record')

function pad2(value) {
  return String(value).padStart(2, '0')
}

function compareTimelineItems(left, right) {
  if (left.createdAt !== right.createdAt) return right.createdAt - left.createdAt
  return right.id.localeCompare(left.id)
}

function toProgressTimelineItem(record) {
  if (!record || record.visibility !== 'private') return null
  if (!Number.isSafeInteger(record.createdAt) || record.createdAt < 0) return null
  if (typeof record.id !== 'string' || !record.id) return null
  if (!validateJourneyRecord(record).ok) return null

  const stage = STAGES.find((item) => item.id === record.stageId)
  const mood = resolveMood(record.moodId, record.moodLabel)
  if (!stage || !mood) return null

  const date = new Date(record.createdAt)
  if (!Number.isFinite(date.getTime())) return null

  return {
    id: record.id,
    createdAt: record.createdAt,
    dateLabel: `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`,
    timeLabel: `${pad2(date.getHours())}:${pad2(date.getMinutes())}`,
    stageId: stage.id,
    stageLabel: stage.label,
    moodId: mood.id,
    moodLabel: mood.label,
    note: record.note
  }
}

function buildProgressTimeline(records) {
  if (!Array.isArray(records)) return []
  return records
    .map(toProgressTimelineItem)
    .filter(Boolean)
    .sort(compareTimelineItems)
}

function insertProgressTimelineRecord(timeline, record) {
  const item = toProgressTimelineItem(record)
  const current = Array.isArray(timeline) ? timeline : []
  if (!item || current.some((entry) => entry.id === item.id)) return current.slice()
  return current.concat(item).sort(compareTimelineItems)
}

module.exports = {
  buildProgressTimeline,
  compareTimelineItems,
  insertProgressTimelineRecord,
  toProgressTimelineItem
}
