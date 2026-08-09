const DEFAULT_PET_NICKNAME = '小舟'
const { recentReplyIds } = require('./pet-reply-history')
const { effectivePetLevel, derivePetLevel } = require('./pet-growth')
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

function derivePetRewards(recordCount, cachedLevel) {
  const safeCount = Number.isSafeInteger(recordCount) && recordCount >= 0 ? recordCount : 0
  const level = effectivePetLevel(safeCount, cachedLevel)
  return PET_REWARDS.map((reward) => {
    const requiredLevel = reward.requiredLevel || derivePetLevel(reward.requiredCount)
    return {
      ...reward,
      requiredLevel,
      unlockLabel: reward.requiredCount === undefined
        ? `达到等级 ${requiredLevel}`
        : `${reward.requiredCount} 条记录`,
      unlocked: (reward.requiredCount === undefined || safeCount >= reward.requiredCount)
        && level >= requiredLevel
    }
  })
}

function localDateFor(timestamp) {
  const date = new Date(timestamp)
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function normalizeTaskInput(value) {
  if (!value || typeof value !== 'object') return null
  const legacy = typeof value.reminderId === 'string' && value.reminderId.length > 0
  const taskId = legacy ? value.reminderId : value.taskId
  const sourceKind = legacy
    ? 'manual-reminder'
    : value.sourceKind === 'reminder'
      ? 'manual-reminder'
      : value.sourceKind
  const scheduledAt = Number.isSafeInteger(value.scheduledAt) ? value.scheduledAt : value.sortTimestamp
  const status = value.status || (['overdue', 'today', 'future', 'needs-review'].includes(value.state) ? 'active' : value.state)
  const taskState = PET_TASK_STATES.has(value.taskState)
    ? value.taskState
    : PET_TASK_STATES.has(value.state) ? value.state : null
  if (typeof taskId !== 'string' || !taskId
    || !['manual-reminder', 'treatment-plan'].includes(sourceKind)
    || !SUPPORTED_EVENT_TYPES.has(value.eventType)
    || !Number.isSafeInteger(scheduledAt) || scheduledAt < 0
    || typeof value.localDate !== 'string' || !LOCAL_DATE_PATTERN.test(value.localDate)
    || typeof value.localTime !== 'string'
    || status !== 'active') return null
  return {
    taskId,
    sourceKind,
    sourceId: typeof value.sourceId === 'string' && value.sourceId ? value.sourceId : taskId,
    eventType: value.eventType,
    scheduledAt,
    localDate: value.localDate,
    localTime: value.localTime,
    status,
    taskState,
    labelSnapshot: sourceKind === 'treatment-plan' ? '治疗安排' : EVENT_TYPE_LABELS[value.eventType]
  }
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

function createTask(task, taskState) {
  const result = {
    taskId: task.taskId,
    sourceKind: task.sourceKind,
    sourceId: task.sourceId,
    eventType: task.eventType,
    scheduledAt: task.scheduledAt,
    localDate: task.localDate,
    localTime: task.localTime,
    taskState,
    stateLabel: TASK_STATE_LABELS[taskState],
    title: task.sourceKind === 'treatment-plan' ? '治疗安排' : EVENT_TYPE_LABELS[task.eventType],
    preparation: PREPARATION_COPY[task.eventType],
    actions: ['prepare', 'snooze', 'record']
  }
  if (task.sourceKind === 'manual-reminder') result.reminderId = task.taskId
  return result
}

function buildPetTaskView(reminders, now = Date.now(), snoozedReminders = []) {
  if (!Array.isArray(reminders) || !Number.isSafeInteger(now) || now < 0) return []
  const today = localDateFor(now)
  const usable = reminders
    .map(normalizeTaskInput)
    .filter(Boolean)
    .filter((task) => !isSnoozed(task.taskId, snoozedReminders, today))
    .slice()
    .sort((left, right) => left.scheduledAt - right.scheduledAt || left.taskId.localeCompare(right.taskId))

  const stateFor = (task) => task.sourceKind === 'treatment-plan' && task.taskState
    ? task.taskState
    : task.scheduledAt <= now ? 'overdue' : task.localDate === today ? 'today' : task.localDate > today ? 'future' : null
  const overdue = usable.filter((task) => stateFor(task) === 'overdue')
  const todayReminders = usable.filter((task) => stateFor(task) === 'today')
  const future = usable.filter((task) => stateFor(task) === 'future')

  return [
    ...overdue.map((task) => createTask(task, 'overdue')),
    ...todayReminders.map((task) => createTask(task, 'today')),
    ...future.map((task) => createTask(task, 'future'))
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

function replyPriority(fragment, context) {
  if (context.intent === 'today-plan'
    && fragment.scope === 'task'
    && fragment.contextId === context.taskState) return 0
  if (context.intent === 'record-event'
    && fragment.scope === 'event'
    && fragment.contextId === context.eventType) return 0
  if (context.intent === 'share-feeling'
    && fragment.scope === 'feeling'
    && fragment.contextId === context.feelingId) return 0
  if (fragment.scope === 'intent' && fragment.contextId === context.intent) return 1
  if (fragment.scope === 'stage' && fragment.contextId === context.stageId) return 2
  if (fragment.scope === 'time' && fragment.contextId === context.timeBand) return 3
  return 4
}

function orderRepliesByPriority(applicable, context, seed) {
  const groups = new Map()
  for (const fragment of applicable) {
    const priority = replyPriority(fragment, context)
    const group = groups.get(priority) || []
    group.push(fragment)
    groups.set(priority, group)
  }
  return [...groups.keys()].sort((left, right) => left - right).flatMap((priority) => {
    const group = groups.get(priority)
    const offset = stableHash(`${seed}|${priority}`) % group.length
    return group.slice(offset).concat(group.slice(0, offset))
  })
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
  const ordered = orderRepliesByPriority(applicable, normalized, seed)
  const replies = ordered.slice(0, Math.min(40, ordered.length)).map((fragment) => ({
    replyId: `r${fragmentCodes.get(fragment.id)}`,
    fragmentIds: [fragment.id],
    text: `${normalized.nickname}，${fragment.text}`
  }))

  const now = history && Number.isSafeInteger(history.now) && history.now >= 0 ? history.now : Date.now()
  const seen = recentReplyIds(history && history.entries, now)
  const selected = replies.find((reply) => !seen.has(reply.replyId))
  return selected
    ? { ok: true, data: selected }
    : failure('NO_COMPATIBLE_PET_REPLY', `${normalized.nickname}会先安静陪在这里。`)
}

module.exports = {
  DEFAULT_PET_NICKNAME,
  PET_REWARDS,
  buildPetTaskView,
  derivePetRewards,
  normalizeTaskInput,
  normalizePetNickname,
  selectPetReply
}
