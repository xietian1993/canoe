const { EVENT_TYPES } = require('./health-event')
const { REMINDER_TYPES } = require('./treatment-reminder')
const { isDeterministicTreatmentEventForOccurrence } = require('./treatment-plan')

const TYPE_LABELS = Object.freeze({
  medication: '用药安排',
  examination: '检查安排',
  treatment: '治疗安排',
  surgery: '手术安排',
  emotion: '情绪记录'
})

const STATE_LABELS = Object.freeze({
  overdue: '已过原定时间',
  today: '今天',
  future: '接下来',
  'needs-review': '待补记',
  'missing-record': '记录待修复',
  completed: '已记录',
  skipped: '已跳过',
  cancelled: '已取消'
})

function localDateFor(timestamp) {
  const date = new Date(timestamp)
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function dateOnlyTimestamp(localDate) {
  const [year, month, day] = localDate.split('-').map(Number)
  return new Date(year, month - 1, day, 12, 0, 0, 0).getTime()
}

function isLocalDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
}

function temporalState(localDate, now) {
  const today = localDateFor(now)
  if (localDate < today) return 'overdue'
  if (localDate === today) return 'today'
  return 'future'
}

function nonempty(values) {
  return values.filter((value) => typeof value === 'string' && value.trim())
}

function eventDetails(event) {
  if (event.eventType === 'medication') return nonempty([event.details?.doseValue, event.details?.doseUnit]).length
    ? [nonempty([event.details?.doseValue, event.details?.doseUnit]).join(' '), ...nonempty([event.details?.route])]
    : nonempty([event.details?.route])
  if (event.eventType === 'examination') return nonempty([event.details?.hospital, event.details?.resultSummary])
  if (event.eventType === 'treatment') return nonempty([event.details?.sessionLabel, event.details?.hospital])
  if (event.eventType === 'surgery') return nonempty([event.details?.hospital])
  return []
}

function eventTitle(event) {
  const labels = Array.isArray(event.items)
    ? event.items.map((item) => item && item.labelSnapshot).filter((label) => typeof label === 'string' && label.trim())
    : []
  if (!labels.length) return TYPE_LABELS[event.eventType]
  if (labels.length <= 2) return labels.join('、')
  return `${labels.slice(0, 2).join('、')}等 ${labels.length} 项`
}

function eventItem(event) {
  if (!event || event.deletedAt !== null || !EVENT_TYPES.includes(event.eventType) || !isLocalDate(event.localDate)) return null
  const generated = typeof event.eventId === 'string' && event.eventId.startsWith('evt_plan_')
  return {
    itemId: event.eventId,
    sourceKind: 'health-event',
    sourceId: event.eventId,
    eventType: event.eventType,
    localDate: event.localDate,
    localTime: generated ? '具体时间未记录' : event.localTime,
    state: 'completed',
    stateLabel: STATE_LABELS.completed,
    title: eventTitle(event),
    detailLines: eventDetails(event),
    actionable: false,
    sortTimestamp: Number.isSafeInteger(event.occurredAt) ? event.occurredAt : dateOnlyTimestamp(event.localDate)
  }
}

function reminderItem(reminder, now) {
  if (!reminder || reminder.deletedAt !== null || reminder.status !== 'active' || !REMINDER_TYPES.includes(reminder.eventType) || !isLocalDate(reminder.localDate)) return null
  const state = temporalState(reminder.localDate, now)
  return {
    itemId: reminder.reminderId,
    sourceKind: 'reminder',
    sourceId: reminder.reminderId,
    eventType: reminder.eventType,
    localDate: reminder.localDate,
    localTime: reminder.localTime,
    state,
    stateLabel: STATE_LABELS[state],
    title: typeof reminder.labelSnapshot === 'string' && reminder.labelSnapshot.trim() ? reminder.labelSnapshot : TYPE_LABELS[reminder.eventType],
    detailLines: eventDetails(reminder),
    actionable: true,
    sortTimestamp: Number.isSafeInteger(reminder.scheduledAt) ? reminder.scheduledAt : dateOnlyTimestamp(reminder.localDate)
  }
}

function occurrenceItem(occurrence, plan, now, healthEventsById) {
  if (!occurrence || !plan || typeof occurrence.occurrenceId !== 'string' || !isLocalDate(occurrence.scheduledDate)) return null
  const completedEvent = healthEventsById.get(occurrence.completedEventId)
  const hasExactCompletedEvent = isDeterministicTreatmentEventForOccurrence(occurrence, completedEvent)
  if (hasExactCompletedEvent) return null
  const localDate = occurrence.state === 'completed' && isLocalDate(occurrence.actualDate)
    ? occurrence.actualDate
    : occurrence.scheduledDate
  const missingRecord = occurrence.state === 'completed'
    && !hasExactCompletedEvent
  const state = missingRecord
    ? 'missing-record'
    : occurrence.state === 'pending' ? temporalState(localDate, now) : occurrence.state
  if (!Object.hasOwn(STATE_LABELS, state)) return null
  return {
    itemId: occurrence.occurrenceId,
    sourceKind: 'treatment-plan',
    sourceId: occurrence.occurrenceId,
    planId: plan.planId,
    planStatus: plan.status,
    eventType: 'treatment',
    localDate,
    localTime: '具体时间未记录',
    state,
    stateLabel: STATE_LABELS[state],
    title: typeof plan.title === 'string' && plan.title.trim() ? plan.title : TYPE_LABELS.treatment,
    detailLines: [TYPE_LABELS.treatment],
    actionable: ['overdue', 'today', 'future', 'needs-review', 'missing-record'].includes(state),
    sortTimestamp: dateOnlyTimestamp(localDate)
  }
}

function buildCalendarItems({ events = [], reminders = [], occurrences = [], plans = [], now = Date.now() } = {}) {
  if (!Number.isSafeInteger(now) || now < 0) return []
  const activeEvents = Array.isArray(events) ? events.map(eventItem).filter(Boolean) : []
  const activeReminders = Array.isArray(reminders) ? reminders.map((reminder) => reminderItem(reminder, now)).filter(Boolean) : []
  const planById = new Map(Array.isArray(plans)
    ? plans.filter((plan) => plan && typeof plan.planId === 'string').map((plan) => [plan.planId, plan])
    : [])
  const healthEventsById = new Map(Array.isArray(events)
    ? events.filter((event) => event && typeof event.eventId === 'string').map((event) => [event.eventId, event])
    : [])
  const treatmentItems = Array.isArray(occurrences)
    ? occurrences.map((occurrence) => occurrenceItem(occurrence, planById.get(occurrence?.planId), now, healthEventsById)).filter(Boolean)
    : []
  return [...treatmentItems, ...activeReminders, ...activeEvents]
    .sort((left, right) => left.sortTimestamp - right.sortTimestamp || left.itemId.localeCompare(right.itemId))
}

function buildPetScheduleItems(calendarItems) {
  if (!Array.isArray(calendarItems)) return []
  const allowedStates = new Set(['overdue', 'today', 'future', 'needs-review'])
  return calendarItems
    .filter((item) => item
      && ['reminder', 'treatment-plan'].includes(item.sourceKind)
      && allowedStates.has(item.state)
      && (item.sourceKind !== 'treatment-plan' || item.planStatus === 'active'))
    .map((item) => {
      const state = item.state === 'needs-review' ? 'overdue' : item.state
      return {
        itemId: item.itemId,
        sourceKind: item.sourceKind,
        sourceId: item.sourceId,
        eventType: item.eventType,
        localDate: item.localDate,
        localTime: item.localTime,
        state,
        taskState: state,
        stateLabel: STATE_LABELS[state],
        labelSnapshot: TYPE_LABELS[item.eventType],
        sortTimestamp: item.sortTimestamp
      }
    })
}

module.exports = {
  STATE_LABELS,
  TYPE_LABELS,
  buildCalendarItems,
  buildPetScheduleItems
}
