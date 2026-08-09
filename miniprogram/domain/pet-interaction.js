const LONG_PRESS_MIN_MS = 600
const { normalizePetNickname } = require('./pet-companion')
const { recentReplyIds: collectRecentReplyIds } = require('./pet-reply-history')
const { normalizePetReplySequence, selectOrderedPetFragment } = require('./pet-reply-sequence')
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
  const maximumX = value.maxDeltaXRpx === undefined
    ? absoluteX
    : value.maxDeltaXRpx
  const maximumY = value.maxDeltaYRpx === undefined
    ? absoluteY
    : value.maxDeltaYRpx
  if (!isFiniteNonNegativeNumber(maximumX) || !isFiniteNonNegativeNumber(maximumY)) return null
  const pathX = Math.max(absoluteX, maximumX)
  const pathY = Math.max(absoluteY, maximumY)

  if (durationMs >= LONG_PRESS_MIN_MS
    && pathX <= LONG_PRESS_MAX_MOVE_RPX
    && pathY <= LONG_PRESS_MAX_MOVE_RPX) {
    return interaction('long-press', 'body')
  }

  if (durationMs >= STROKE_MIN_MS
    && durationMs <= STROKE_MAX_MS
    && absoluteX >= STROKE_MIN_X_RPX
    && pathX <= STROKE_MAX_X_RPX
    && pathY <= STROKE_MAX_Y_RPX) {
    return interaction('stroke', 'body', null, deltaXRpx < 0 ? 'left' : 'right')
  }

  if (durationMs < LONG_PRESS_MIN_MS
    && pathX <= LONG_PRESS_MAX_MOVE_RPX
    && pathY <= LONG_PRESS_MAX_MOVE_RPX) {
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
    direction: source.direction === undefined
      ? (source.interactionType === 'stroke' ? 'right' : null)
      : source.direction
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
  if (fragment.scope === 'feeling') return fragment.contextId === context.feelingId
  return false
}

function interactionReplyPriority(fragment, context) {
  if (fragment.scope === 'feeling' && context.feelingId) return 0
  if (fragment.scope === 'item' || fragment.scope === 'stage') return 1
  if (fragment.scope === 'interaction') return 2
  return 3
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

function interactionReplyFailure(nickname) {
  return {
    ok: false,
    error: { code: 'NO_COMPATIBLE_PET_INTERACTION_REPLY', message: `${nickname}会先安静陪在这里。` }
  }
}

function interactionReply(fragment, nickname, seed, fragmentCodes) {
  return {
    replyId: `pi-${stableHash(seed).toString(36)}-${fragmentCodes.get(fragment.id)}`,
    fragmentIds: [fragment.id],
    text: `${nickname}，${fragment.text}`
  }
}

function selectOrderedInteractionReply({ applicable, context, history, nickname, seed, fragmentCodes, seen }) {
  const ordinaryFragments = applicable.filter((fragment) => (
    fragment.scope === 'interaction' || fragment.scope === 'item'
  ))
  const encouragementFragments = applicable.filter((fragment) => fragment.scope === 'generic')
  const interactionCount = context.interactionCount
  let sequence = normalizePetReplySequence(history && history.sequence)
  const maximumAttempts = interactionCount < 3 ? ordinaryFragments.length : encouragementFragments.length

  for (let attempt = 0; attempt < maximumAttempts; attempt += 1) {
    const selected = selectOrderedPetFragment({
      ordinaryFragments,
      encouragementFragments,
      interactionCount,
      cursor: sequence.cursor,
      lastFragmentId: sequence.lastFragmentId
    })
    if (!selected.ok) return null
    const reply = interactionReply(selected.data.fragment, nickname, seed, fragmentCodes)
    if (!seen.has(reply.replyId)) return reply
    sequence = {
      cursor: selected.data.nextCursor,
      lastFragmentId: selected.data.fragment.id
    }
  }
  return null
}

function selectPetInteractionReply(context, history = {}) {
  const normalized = normalizePetInteractionContext(context)
  const nickname = normalizePetNickname(normalized.nickname).data
  if (!normalized.interactionType) return interactionReplyFailure(nickname)

  const applicable = PET_INTERACTION_FRAGMENTS.filter((fragment) => isCompatibleInteractionFragment(fragment, normalized))
  if (!applicable.length) return interactionReplyFailure(nickname)

  const seed = normalizedReplySeed(normalized)
  const groups = new Map()
  for (const fragment of applicable) {
    const priority = interactionReplyPriority(fragment, normalized)
    const group = groups.get(priority) || []
    group.push(fragment)
    groups.set(priority, group)
  }
  const ordered = [...groups.keys()].sort((left, right) => left - right).flatMap((priority) => {
    const group = groups.get(priority)
    const offset = stableHash(`${seed}|${priority}`) % group.length
    return group.slice(offset).concat(group.slice(0, offset))
  })
  const fragmentCodes = new Map(PET_INTERACTION_FRAGMENTS.map((fragment, index) => [fragment.id, index.toString(36)]))
  const replies = ordered.map((fragment) => ({
    replyId: `pi-${stableHash(seed).toString(36)}-${fragmentCodes.get(fragment.id)}`,
    fragmentIds: [fragment.id],
    text: `${nickname}，${fragment.text}`
  }))

  const now = history && Number.isSafeInteger(history.now) && history.now >= 0 ? history.now : Date.now()
  const seen = collectRecentReplyIds(history && history.entries, now)
  if (context && context.scene === 'home-direct' && !normalized.feelingId) {
    const selected = selectOrderedInteractionReply({
      applicable,
      context,
      history,
      nickname,
      seed,
      fragmentCodes,
      seen
    })
    return selected ? { ok: true, data: selected } : interactionReplyFailure(nickname)
  }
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
