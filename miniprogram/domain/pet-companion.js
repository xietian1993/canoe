const DEFAULT_PET_NICKNAME = '小舟'
const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/
const SUPPORTED_EVENT_TYPES = new Set(['medication', 'examination', 'treatment', 'surgery'])
const PET_REPLY_EVENT_TYPES = new Set([...SUPPORTED_EVENT_TYPES, 'emotion'])
const PET_INTENTS = new Set(['today-plan', 'record-event', 'share-feeling', 'quiet'])
const PET_TASK_STATES = new Set(['overdue', 'today', 'future'])
const PET_TIME_BANDS = new Set(['morning', 'evening'])
const PET_FEELINGS = new Set(['afraid', 'sad', 'tired', 'quiet', 'calm', 'reassured', 'stronger', 'okay'])
const PET_STAGE_IDS = new Set([
  'check-waiting',
  'diagnosis-understanding',
  'treatment-planning',
  'preoperative-treatment',
  'surgery-recovery',
  'radio-chemo-adjuvant',
  'long-term-recovery',
  'follow-up-life'
])
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000
const TODAY_PLAN_SAFE_FRAGMENT_IDS = new Set([
  'intent-today-plan-5',
  'generic-5',
  'generic-10',
  'generic-16',
  ...['overdue', 'today', 'future'].flatMap((state) => [1, 2, 3, 6].map((index) => `task-${state}-${index}`))
])

const PET_REWARDS = Object.freeze([
  Object.freeze({ id: 'gentle-nod', label: '轻轻点头', requiredCount: 1, kind: 'motion' }),
  Object.freeze({ id: 'leaf-plant', label: '叶片盆栽', requiredCount: 3, kind: 'decoration' }),
  Object.freeze({ id: 'warm-lamp', label: '暖光小灯', requiredCount: 5, kind: 'decoration' }),
  Object.freeze({ id: 'moon-cushion', label: '月亮靠垫', requiredCount: 8, kind: 'decoration' }),
  Object.freeze({ id: 'scarf-pin', label: '围巾别针', requiredCount: 12, kind: 'wearable' }),
  Object.freeze({ id: 'gentle-welcome', label: '轻轻迎接', requiredCount: 18, kind: 'motion' })
])

const PREPARATION_COPY = Object.freeze({
  medication: '确认时间和手边已有的记录，把想询问的问题记下来。',
  examination: '确认时间、地点和已有资料，把想询问的问题记下来。',
  treatment: '确认时间、地点和已有资料，把想询问的问题记下来。',
  surgery: '确认时间、地点和已有资料，把想询问的问题记下来。'
})
const EVENT_TYPE_LABELS = Object.freeze({
  medication: '用药安排',
  examination: '检查安排',
  treatment: '治疗安排',
  surgery: '手术安排'
})
const TASK_STATE_LABELS = Object.freeze({
  overdue: '已过原定时间',
  today: '今天',
  future: '接下来'
})

function failure(code, message, data) {
  const result = { ok: false, error: { code, message } }
  if (data !== undefined) result.data = data
  return result
}

function normalizePetNickname(value) {
  if (typeof value !== 'string') {
    return failure('INVALID_PET_NICKNAME', '宠物名字需要是 1–8 个字符。', DEFAULT_PET_NICKNAME)
  }
  const normalized = value.trim()
  const length = Array.from(normalized).length
  if (length < 1 || length > 8) {
    return failure('INVALID_PET_NICKNAME', '宠物名字需要是 1–8 个字符。', DEFAULT_PET_NICKNAME)
  }
  return { ok: true, data: normalized }
}

function derivePetRewards(recordCount) {
  const safeCount = Number.isSafeInteger(recordCount) && recordCount >= 0 ? recordCount : 0
  return PET_REWARDS.map((reward) => ({
    ...reward,
    unlocked: safeCount >= reward.requiredCount
  }))
}

function localDateFor(timestamp) {
  const date = new Date(timestamp)
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function isUsableReminder(reminder) {
  return Boolean(reminder)
    && typeof reminder === 'object'
    && reminder.status === 'active'
    && typeof reminder.reminderId === 'string'
    && reminder.reminderId.length > 0
    && SUPPORTED_EVENT_TYPES.has(reminder.eventType)
    && Number.isSafeInteger(reminder.scheduledAt)
    && reminder.scheduledAt >= 0
    && typeof reminder.localDate === 'string'
    && LOCAL_DATE_PATTERN.test(reminder.localDate)
    && typeof reminder.localTime === 'string'
}

function isSnoozed(reminderId, snoozedReminders, today) {
  if (!Array.isArray(snoozedReminders)) return false
  return snoozedReminders.some((item) => (
    item
    && item.reminderId === reminderId
    && typeof item.untilDate === 'string'
    && LOCAL_DATE_PATTERN.test(item.untilDate)
    && item.untilDate > today
  ))
}

function createTask(reminder, taskState) {
  return {
    reminderId: reminder.reminderId,
    eventType: reminder.eventType,
    scheduledAt: reminder.scheduledAt,
    localDate: reminder.localDate,
    localTime: reminder.localTime,
    taskState,
    stateLabel: TASK_STATE_LABELS[taskState],
    title: EVENT_TYPE_LABELS[reminder.eventType],
    preparation: PREPARATION_COPY[reminder.eventType],
    actions: ['prepare', 'snooze', 'record']
  }
}

function buildPetTaskView(reminders, now = Date.now(), snoozedReminders = []) {
  if (!Array.isArray(reminders) || !Number.isSafeInteger(now) || now < 0) return []
  const today = localDateFor(now)
  const usable = reminders
    .filter(isUsableReminder)
    .filter((reminder) => !isSnoozed(reminder.reminderId, snoozedReminders, today))
    .slice()
    .sort((left, right) => left.scheduledAt - right.scheduledAt || left.reminderId.localeCompare(right.reminderId))

  const overdue = usable.filter((reminder) => reminder.scheduledAt <= now)
  const todayReminders = usable.filter((reminder) => reminder.scheduledAt > now && reminder.localDate === today)
  const future = usable.filter((reminder) => reminder.localDate > today)

  return [
    ...overdue.map((reminder) => createTask(reminder, 'overdue')),
    ...todayReminders.map((reminder) => createTask(reminder, 'today')),
    ...future.map((reminder) => createTask(reminder, 'future'))
  ].filter(Boolean).slice(0, 3)
}

function stableHash(value) {
  let hash = 2166136261
  for (const character of String(value)) {
    hash ^= character.codePointAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function matchingReplyContext(fragment, context) {
  if (context.intent === 'today-plan' && !TODAY_PLAN_SAFE_FRAGMENT_IDS.has(fragment.id)) return false
  if (fragment.scope === 'generic') return true
  if (fragment.scope === 'intent') return fragment.contextId === context.intent
  if (fragment.scope === 'stage') return fragment.contextId === context.stageId
  if (fragment.scope === 'event') return context.intent === 'record-event' && fragment.contextId === context.eventType
  if (fragment.scope === 'task') return fragment.contextId === context.taskState
  if (fragment.scope === 'feeling') return fragment.contextId === context.feelingId
  if (fragment.scope === 'time') return fragment.contextId === context.timeBand
  return false
}

function normalizeReplyContext(context) {
  if (!context || typeof context !== 'object' || !PET_INTENTS.has(context.intent)) return null
  const nickname = normalizePetNickname(context.nickname).data
  return {
    nickname,
    intent: context.intent,
    stageId: PET_STAGE_IDS.has(context.stageId) ? context.stageId : null,
    eventType: PET_REPLY_EVENT_TYPES.has(context.eventType) ? context.eventType : null,
    taskState: PET_TASK_STATES.has(context.taskState) ? context.taskState : null,
    feelingId: PET_FEELINGS.has(context.feelingId) ? context.feelingId : null,
    timeBand: PET_TIME_BANDS.has(context.timeBand) ? context.timeBand : null,
    recordCount: Number.isSafeInteger(context.recordCount) && context.recordCount >= 0 ? context.recordCount : 0
  }
}

function selectPetReply(context, history = {}) {
  const normalized = normalizeReplyContext(context)
  if (!normalized) {
    const nickname = normalizePetNickname(context && context.nickname).data
    return failure('NO_COMPATIBLE_PET_REPLY', `${nickname}会先安静陪在这里。`)
  }

  const { PET_REPLY_FRAGMENTS } = require('../content/pet-reply-content')
  const fragmentCodes = new Map(PET_REPLY_FRAGMENTS.map((fragment, index) => [fragment.id, index.toString(36)]))
  const applicable = PET_REPLY_FRAGMENTS.filter((fragment) => matchingReplyContext(fragment, normalized))
  if (applicable.length < 2) {
    return failure('NO_COMPATIBLE_PET_REPLY', `${normalized.nickname}会先安静陪在这里。`)
  }

  const seed = [
    normalized.intent,
    normalized.stageId,
    normalized.eventType,
    normalized.taskState,
    normalized.feelingId,
    normalized.timeBand,
    normalized.recordCount
  ].join('|')
  const offset = stableHash(seed) % applicable.length
  const ordered = applicable.slice(offset).concat(applicable.slice(0, offset))
  const replies = ordered.slice(0, Math.min(40, ordered.length)).map((first, index) => {
    const fragments = normalized.intent === 'quiet'
      ? [first]
      : [first, ordered[(index + 7) % ordered.length]].filter((item, itemIndex, values) => (
        values.findIndex((candidate) => candidate.id === item.id) === itemIndex
      ))
    const fragmentIds = fragments.map((fragment) => fragment.id)
    return {
      replyId: `r${fragmentIds.map((id) => fragmentCodes.get(id)).join('x')}`,
      fragmentIds,
      text: `${normalized.nickname}，${fragments.map((fragment) => fragment.text).join('')}`
    }
  })

  const now = history && Number.isSafeInteger(history.now) && history.now >= 0 ? history.now : Date.now()
  const recentEntries = history && Array.isArray(history.entries)
    ? history.entries.filter((entry) => entry
      && typeof entry.replyId === 'string'
      && Number.isSafeInteger(entry.shownAt)
      && entry.shownAt >= 0
      && now - entry.shownAt >= 0
      && now - entry.shownAt < SEVEN_DAYS_MS)
    : []
  const recentReplyIds = new Set(recentEntries.flatMap((entry) => (
    entry.replyId.startsWith('seen_')
      ? entry.replyId.slice(5).split('_').filter(Boolean)
      : [entry.replyId]
  )))
  const selected = replies.find((reply) => !recentReplyIds.has(reply.replyId))
  return selected
    ? { ok: true, data: selected }
    : failure('NO_COMPATIBLE_PET_REPLY', `${normalized.nickname}会先安静陪在这里。`)
}

module.exports = {
  DEFAULT_PET_NICKNAME,
  PET_REWARDS,
  buildPetTaskView,
  derivePetRewards,
  normalizePetNickname,
  selectPetReply
}
