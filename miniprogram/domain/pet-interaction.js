const LONG_PRESS_MIN_MS = 600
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

function selectPetInteractionReply() {
  return null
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
