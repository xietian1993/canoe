const { EVENT_TYPES } = require('./health-event')
const { REMINDER_TYPES } = require('./treatment-reminder')

const TYPE_LABELS = Object.freeze({
  medication: '用药',
  examination: '检查',
  treatment: '治疗',
  surgery: '手术',
  emotion: '情绪'
})

const INTENSITY_LABELS = Object.freeze({
  mild: '轻微',
  noticeable: '较明显',
  strong: '强烈'
})

function pad(value) {
  return String(value).padStart(2, '0')
}

function formatLocalDate(year, monthIndex, dayNumber) {
  return `${String(year).padStart(4, '0')}-${pad(monthIndex + 1)}-${pad(dayNumber)}`
}

function datePartsFromUtcTimestamp(timestamp) {
  const date = new Date(timestamp)
  return {
    year: date.getUTCFullYear(),
    monthIndex: date.getUTCMonth(),
    dayNumber: date.getUTCDate()
  }
}

function calendarDayMode(selectedDate, today) {
  if (selectedDate === today) return 'today'
  return selectedDate < today ? 'past' : 'future'
}

function buildMonthGrid(year, monthIndex, events = [], selectedDate = '', today = '', reminders = [], unifiedItems = null) {
  if (!Number.isInteger(year) || !Number.isInteger(monthIndex) || monthIndex < 0 || monthIndex > 11) return []

  const firstWeekday = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay()
  const mondayFirstOffset = (firstWeekday + 6) % 7
  const firstCellTimestamp = Date.UTC(year, monthIndex, 1 - mondayFirstOffset)
  const activeEvents = Array.isArray(events) ? events.filter((event) => event && event.deletedAt === null) : []
  const activeReminders = Array.isArray(reminders)
    ? reminders.filter((reminder) => reminder && reminder.deletedAt === null && reminder.status === 'active')
    : []
  const typesByDate = new Map()
  const reminderTypesByDate = new Map()

  for (const event of activeEvents) {
    if (typeof event.localDate !== 'string' || !EVENT_TYPES.includes(event.eventType)) continue
    if (!typesByDate.has(event.localDate)) typesByDate.set(event.localDate, new Set())
    typesByDate.get(event.localDate).add(event.eventType)
  }

  for (const reminder of activeReminders) {
    if (typeof reminder.localDate !== 'string' || !REMINDER_TYPES.includes(reminder.eventType)) continue
    if (!reminderTypesByDate.has(reminder.localDate)) reminderTypesByDate.set(reminder.localDate, new Set())
    reminderTypesByDate.get(reminder.localDate).add(reminder.eventType)
  }

  if (Array.isArray(unifiedItems)) {
    typesByDate.clear()
    reminderTypesByDate.clear()
    for (const item of normalizeUnifiedCalendarItems(unifiedItems)) {
      if (typeof item.localDate !== 'string' || !EVENT_TYPES.includes(item.eventType)) continue
      if (!typesByDate.has(item.localDate)) typesByDate.set(item.localDate, new Set())
      typesByDate.get(item.localDate).add(item.eventType)
      if (item.sourceKind !== 'health-event' && item.actionable !== false) {
        if (!reminderTypesByDate.has(item.localDate)) reminderTypesByDate.set(item.localDate, new Set())
        reminderTypesByDate.get(item.localDate).add(item.eventType)
      }
    }
  }

  return Array.from({ length: 42 }, (_, index) => {
    const parts = datePartsFromUtcTimestamp(firstCellTimestamp + index * 24 * 60 * 60 * 1000)
    const localDate = formatLocalDate(parts.year, parts.monthIndex, parts.dayNumber)
    const eventTypes = EVENT_TYPES.filter((eventType) => typesByDate.get(localDate)?.has(eventType))
    const reminderTypes = REMINDER_TYPES.filter((eventType) => reminderTypesByDate.get(localDate)?.has(eventType))
    return {
      localDate,
      dayNumber: parts.dayNumber,
      currentMonth: parts.year === year && parts.monthIndex === monthIndex,
      today: localDate === today,
      selected: localDate === selectedDate,
      dateState: calendarDayMode(localDate, today),
      eventTypes,
      reminderTypes,
      hasReminder: reminderTypes.length > 0
    }
  })
}

function normalizeUnifiedCalendarItems(items = []) {
  if (!Array.isArray(items)) return []
  const seen = new Set()
  return items.reduce((normalized, item) => {
    if (!item || typeof item.itemId !== 'string' || !item.itemId || seen.has(item.itemId)) return normalized
    seen.add(item.itemId)
    normalized.push({
      ...item,
      sourceKind: item.sourceKind === 'reminder' ? 'manual-reminder' : item.sourceKind
    })
    return normalized
  }, [])
}

function buildUnifiedDayItems(items = [], selectedDate = '') {
  if (typeof selectedDate !== 'string') return []
  return normalizeUnifiedCalendarItems(items).filter((item) => item.localDate === selectedDate)
}

function summarizeReminder(reminder, now = Date.now()) {
  if (!reminder || !REMINDER_TYPES.includes(reminder.eventType) || reminder.status !== 'active') return null
  let detailLines = []
  if (reminder.eventType === 'medication') {
    const dose = nonempty([reminder.details?.doseValue, reminder.details?.doseUnit]).join(' ')
    detailLines = nonempty([dose, reminder.details?.route])
  } else if (reminder.eventType === 'examination' || reminder.eventType === 'surgery') {
    detailLines = nonempty([reminder.details?.hospital])
  } else if (reminder.eventType === 'treatment') {
    detailLines = nonempty([reminder.details?.sessionLabel, reminder.details?.hospital])
  }
  return {
    reminderId: reminder.reminderId,
    eventType: reminder.eventType,
    typeLabel: TYPE_LABELS[reminder.eventType],
    kindLabel: '未来安排',
    localDate: reminder.localDate,
    localTime: reminder.localTime,
    label: reminder.labelSnapshot,
    detailLines,
    note: reminder.note,
    overdue: reminder.scheduledAt <= now
  }
}

function buildReminderTimeline(reminders = [], localDate, now = Date.now()) {
  if (!Array.isArray(reminders) || typeof localDate !== 'string') return []
  return reminders
    .filter((reminder) => reminder && reminder.deletedAt === null && reminder.status === 'active' && reminder.localDate === localDate)
    .sort((left, right) => left.scheduledAt - right.scheduledAt || left.reminderId.localeCompare(right.reminderId))
    .map((reminder) => summarizeReminder(reminder, now))
    .filter(Boolean)
}

function nonempty(values) {
  return values.filter((value) => typeof value === 'string' && value.trim())
}

function summarizeEventItems(items) {
  const labels = Array.isArray(items)
    ? items.map((item) => item && item.labelSnapshot).filter((label) => typeof label === 'string' && label.trim())
    : []
  if (labels.length <= 2) return labels.join('、')
  return `${labels.slice(0, 2).join('、')}等 ${labels.length} 项`
}

function summarizeHealthEvent(event) {
  if (!event || !EVENT_TYPES.includes(event.eventType)) return null

  let detailLines = []
  if (event.eventType === 'medication') {
    const dose = nonempty([event.details?.doseValue, event.details?.doseUnit]).join(' ')
    detailLines = nonempty([dose, event.details?.route])
  } else if (event.eventType === 'examination') {
    detailLines = nonempty([event.details?.hospital, event.details?.resultSummary])
  } else if (event.eventType === 'treatment') {
    detailLines = nonempty([event.details?.sessionLabel, event.details?.hospital])
  } else if (event.eventType === 'surgery') {
    detailLines = nonempty([event.details?.hospital])
  } else if (event.eventType === 'emotion' && event.details?.intensity) {
    detailLines = nonempty([INTENSITY_LABELS[event.details.intensity] || event.details.intensity])
  }

  return {
    eventId: event.eventId,
    eventType: event.eventType,
    typeLabel: TYPE_LABELS[event.eventType],
    localDate: event.localDate,
    localTime: event.localTime,
    label: summarizeEventItems(event.items),
    detailLines,
    note: event.note
  }
}

function buildDayTimeline(events = [], localDate) {
  if (!Array.isArray(events) || typeof localDate !== 'string') return []
  return events
    .filter((event) => event && event.deletedAt === null && event.localDate === localDate)
    .sort((left, right) => left.occurredAt - right.occurredAt || left.eventId.localeCompare(right.eventId))
    .map(summarizeHealthEvent)
    .filter(Boolean)
}

function shiftMonth(year, monthIndex, delta) {
  if (!Number.isInteger(year) || !Number.isInteger(monthIndex) || !Number.isInteger(delta)) return null
  const shifted = new Date(Date.UTC(year, monthIndex + delta, 1))
  return { year: shifted.getUTCFullYear(), monthIndex: shifted.getUTCMonth() }
}

module.exports = {
  TYPE_LABELS,
  buildDayTimeline,
  buildMonthGrid,
  buildReminderTimeline,
  buildUnifiedDayItems,
  calendarDayMode,
  normalizeUnifiedCalendarItems,
  shiftMonth,
  summarizeEventItems,
  summarizeHealthEvent,
  summarizeReminder
}
