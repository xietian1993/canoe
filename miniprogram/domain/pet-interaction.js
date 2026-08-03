const LONG_PRESS_MIN_MS = 600
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000
const { normalizePetNickname } = require('./pet-companion')
const { PET_INTERACTION_FRAGMENTS } = require('../content/pet-interaction-content')
const LONG_PRESS_MAX_MOVE_RPX = 12
const STROKE_MIN_MS = 120
const STROKE_MAX_MS = 1000
const STROKE_MIN_X_RPX = 24
const STROKE_MAX_X_RPX = 120
const STROKE_MAX_Y_RPX = 24

const HIT_ZONES = new Set(['head', 'body', 'scarf'])
const ITEM_IDS = new Set(['leaf-plant', 'warm-lamp', 'moon-cushion', 'scarf-pin'])
const INTERACTION_TYPES = new Set(['tap', 'long-press', 'stroke', 'item', 'journey-tap'])
const DIRECTIONS = new Set(['left', 'right'])
const STAGE_IDS = new Set([
  'check-waiting',
  'diagnosis-understanding',
  'treatment-planning',
  'preoperative-treatment',
  'surgery-recovery',
  'radio-chemo-adjuvant',
  'long-term-recovery',
  'follow-up-life'
])
const TASK_STATES = new Set(['overdue', 'today', 'future'])
const FEELING_IDS = new Set(['afraid', 'sad', 'tired', 'quiet', 'calm', 'reassured', 'stronger', 'okay'])
const TIME_BANDS = new Set(['morning', 'evening'])
const PHASES = new Set(['idle', 'reacting', 'replying', 'quiet'])

function interaction(interactionType, hitZone = null, itemId = null, direction = null) {
  return { interactionType, hitZone, itemId, direction }
}

function isFiniteNonNegativeNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function classifyPetGesture(value) {
  if (!value || typeof value !== 'object') return null
  const { durationMs, deltaXRpx, deltaYRpx } = value
  if (!isFiniteNonNegativeNumber(durationMs) || !isFiniteNumber(deltaXRpx) || !isFiniteNumber(deltaYRpx)) return null
  const absoluteX = Math.abs(deltaXRpx)
  const absoluteY = Math.abs(deltaYRpx)

  if (durationMs >= LONG_PRESS_MIN_MS
    && absoluteX <= LONG_PRESS_MAX_MOVE_RPX
    && absoluteY <= LONG_PRESS_MAX_MOVE_RPX) {
    return interaction('long-press', 'body')
  }

  if (durationMs >= STROKE_MIN_MS
    && durationMs <= STROKE_MAX_MS
    && absoluteX >= STROKE_MIN_X_RPX
    && absoluteX <= STROKE_MAX_X_RPX
    && absoluteY <= STROKE_MAX_Y_RPX) {
    return interaction('stroke', 'body', null, deltaXRpx < 0 ? 'left' : 'right')
  }

  if (durationMs < LONG_PRESS_MIN_MS
    && absoluteX <= LONG_PRESS_MAX_MOVE_RPX
    && absoluteY <= LONG_PRESS_MAX_MOVE_RPX) {
    return interaction('tap', 'body')
  }

  return null
}

function normalizePetInteraction(value) {
  if (!value || typeof value !== 'object' || !INTERACTION_TYPES.has(value.interactionType)) return null
  const { interactionType, hitZone, itemId, direction } = value

  if (interactionType === 'item') {
    return hitZone === null && ITEM_IDS.has(itemId) && direction === null
      ? interaction('item', null, itemId, null)
      : null
  }

  if (interactionType === 'journey-tap') {
    return hitZone === null && itemId === null && direction === null
      ? interaction('journey-tap')
      : null
  }

  if (!HIT_ZONES.has(hitZone) || itemId !== null) return null
  if (interactionType === 'stroke') {
    return DIRECTIONS.has(direction) ? interaction('stroke', hitZone, null, direction) : null
  }
  return direction === null ? interaction(interactionType, hitZone) : null
}

function nullableAllowedString(value, allowedValues) {
  return allowedValues.has(value) ? value : null
}

function normalizePetInteractionContext(value) {
  const source = value && typeof value === 'object' ? value : {}
  const normalizedInteraction = normalizePetInteraction({
    interactionType: source.interactionType,
    hitZone: source.hitZone,
    itemId: source.itemId,
    direction: source.direction === undefined ? null : source.direction
  })
  const safeInteraction = normalizedInteraction || interaction(null)
  return {
    nickname: typeof source.nickname === 'string' ? source.nickname.trim() : null,
    interactionType: safeInteraction.interactionType,
    hitZone: safeInteraction.hitZone,
    itemId: safeInteraction.itemId,
    stageId: nullableAllowedString(source.stageId, STAGE_IDS),
    taskState: nullableAllowedString(source.taskState, TASK_STATES),
    feelingId: nullableAllowedString(source.feelingId, FEELING_IDS),
    timeBand: nullableAllowedString(source.timeBand, TIME_BANDS),
    recordCount: Number.isSafeInteger(source.recordCount) && source.recordCount >= 0 ? source.recordCount : 0
  }
}

function createPetInteractionState() {
  return { phase: 'idle', active: null, queued: null }
}

function cloneInteraction(value) {
  return value ? { ...value } : null
}

function normalizeState(value) {
  if (!value || typeof value !== 'object' || !PHASES.has(value.phase)) return createPetInteractionState()
  const active = normalizePetInteraction(value.active)
  const queued = normalizePetInteraction(value.queued)
  if (value.phase === 'idle' || value.phase === 'quiet') return { phase: value.phase, active: null, queued: null }
  if (!active) return createPetInteractionState()
  return { phase: value.phase, active, queued }
}

function queuePetInteraction(state, value) {
  const current = normalizeState(state)
  const nextInteraction = normalizePetInteraction(value)
  if (!nextInteraction) return {
    phase: current.phase,
    active: cloneInteraction(current.active),
    queued: cloneInteraction(current.queued)
  }
  if (current.phase === 'replying') {
    return { phase: 'reacting', active: nextInteraction, queued: null }
  }
  if (!current.active) {
    return { phase: 'reacting', active: nextInteraction, queued: null }
  }
  return { phase: 'reacting', active: cloneInteraction(current.active), queued: nextInteraction }
}

function markPetReplyShown(state) {
  const current = normalizeState(state)
  if (!current.active) return current
  return { phase: 'replying', active: cloneInteraction(current.active), queued: cloneInteraction(current.queued) }
}

function completePetMotion(state) {
  const current = normalizeState(state)
  if (!current.active) return current
  if (current.queued) {
    return { phase: 'reacting', active: cloneInteraction(current.queued), queued: null }
  }
  if (current.active.interactionType === 'long-press') {
    return { phase: 'quiet', active: null, queued: null }
  }
  return { phase: 'replying', active: cloneInteraction(current.active), queued: null }
}

function dismissPetInteraction() {
  return createPetInteractionState()
}

function stableHash(value) {
  let hash = 2166136261
  for (const character of String(value)) {
    hash ^= character.codePointAt(0)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

function interactionContextId(context) {
  if (context.interactionType === 'tap') return `tap-${context.hitZone}`
  if (context.interactionType === 'long-press') return 'long-press'
  if (context.interactionType === 'stroke') return 'stroke'
  return null
}

function isCompatibleInteractionFragment(fragment, context) {
  if (fragment.scope === 'generic') return true
  if (fragment.scope === 'interaction') return fragment.contextId === interactionContextId(context)
  if (fragment.scope === 'item') return context.interactionType === 'item' && fragment.contextId === context.itemId
  if (fragment.scope === 'stage') return context.interactionType === 'journey-tap' && fragment.contextId === context.stageId
  return false
}

function normalizedReplySeed(context) {
  return [
    context.interactionType,
    context.hitZone,
    context.itemId,
    context.stageId,
    context.taskState,
    context.feelingId,
    context.timeBand,
    context.recordCount
  ].join('|')
}

function recentReplyIds(history, now) {
  const entries = history && Array.isArray(history.entries) ? history.entries : []
  return new Set(entries.flatMap((entry) => {
    if (!entry || typeof entry.replyId !== 'string' || !Number.isSafeInteger(entry.shownAt) || entry.shownAt < 0) return []
    if (now < entry.shownAt || now - entry.shownAt >= SEVEN_DAYS_MS) return []
    return entry.replyId.startsWith('seen_')
      ? entry.replyId.slice(5).split('_').filter(Boolean)
      : [entry.replyId]
  }))
}

function interactionReplyFailure(nickname) {
  return {
    ok: false,
    error: { code: 'NO_COMPATIBLE_PET_INTERACTION_REPLY', message: `${nickname}会先安静陪在这里。` }
  }
}

function selectPetInteractionReply(context, history = {}) {
  const normalized = normalizePetInteractionContext(context)
  const nickname = normalizePetNickname(normalized.nickname).data
  if (!normalized.interactionType) return interactionReplyFailure(nickname)

  const applicable = PET_INTERACTION_FRAGMENTS.filter((fragment) => isCompatibleInteractionFragment(fragment, normalized))
  if (!applicable.length) return interactionReplyFailure(nickname)

  const seed = normalizedReplySeed(normalized)
  const offset = stableHash(seed) % applicable.length
  const ordered = applicable.slice(offset).concat(applicable.slice(0, offset))
  const fragmentCodes = new Map(PET_INTERACTION_FRAGMENTS.map((fragment, index) => [fragment.id, index.toString(36)]))
  const quiet = normalized.interactionType === 'long-press'
  const replies = ordered.map((first, index) => {
    const fragments = quiet
      ? [first]
      : [first, ordered[(index + 7) % ordered.length]].filter((fragment, fragmentIndex, values) => (
        values.findIndex((candidate) => candidate.id === fragment.id) === fragmentIndex
      ))
    const fragmentIds = fragments.map((fragment) => fragment.id)
    return {
      replyId: `pi-${stableHash(seed).toString(36)}-${fragmentIds.map((id) => fragmentCodes.get(id)).join('-')}`,
      fragmentIds,
      text: `${nickname}，${fragments.map((fragment) => fragment.text).join('')}`
    }
  })

  const now = history && Number.isSafeInteger(history.now) && history.now >= 0 ? history.now : Date.now()
  const seen = recentReplyIds(history, now)
  const selected = replies.find((reply) => !seen.has(reply.replyId))
  return selected ? { ok: true, data: selected } : interactionReplyFailure(nickname)
}

module.exports = {
  classifyPetGesture,
  normalizePetInteraction,
  normalizePetInteractionContext,
  createPetInteractionState,
  queuePetInteraction,
  markPetReplyShown,
  completePetMotion,
  dismissPetInteraction,
  selectPetInteractionReply
}
