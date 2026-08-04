const { isTreatmentOccurrenceId } = require('./treatment-plan')

const MILESTONES = Object.freeze(['ordinary', 'first', 'half', 'final', 'static-summary'])

function celebrationKey(kind, context) {
  if (kind === 'ordinary' && typeof context.occurrenceId === 'string' && context.occurrenceId) {
    return `occurrence:${context.occurrenceId}`
  }
  return kind
}

function result(kind, context, seen) {
  const key = celebrationKey(kind, context)
  return seen.has(key) || (kind === 'ordinary' && key === 'ordinary' && seen.has('ordinary'))
    ? null
    : { kind, key }
}

function selectTreatmentCelebration(context) {
  if (!context || typeof context !== 'object') return null
  const seen = Array.isArray(context.seen) ? new Set(context.seen) : new Set()
  if (context.isHistoryBackfill) {
    return result('static-summary', context, seen)
  }
  if (!context.isCompletionAction || !Number.isInteger(context.completedCount) || !Number.isInteger(context.totalCount) || context.completedCount < 1 || context.totalCount < 1 || context.completedCount > context.totalCount) return null
  if (context.endedBy && context.endedBy !== 'completed') return null
  if (context.completedCount === context.totalCount && context.remainingCount === 0) return result('final', context, seen)
  if (context.completedCount === 1) return result('first', context, seen)
  if (context.totalCount >= 3 && context.completedCount === Math.ceil(context.totalCount / 2)) return result('half', context, seen)
  return result('ordinary', context, seen)
}

function isTreatmentCelebrationKey(value) {
  if (MILESTONES.includes(value)) return true
  const prefix = 'occurrence:'
  return typeof value === 'string'
    && value.startsWith(prefix)
    && isTreatmentOccurrenceId(value.slice(prefix.length))
}

module.exports = { MILESTONES, celebrationKey, isTreatmentCelebrationKey, selectTreatmentCelebration }
