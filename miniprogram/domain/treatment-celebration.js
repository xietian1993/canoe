const MILESTONES = Object.freeze(['ordinary', 'first', 'half', 'final', 'static-summary'])

function selectTreatmentCelebration(context) {
  if (!context || typeof context !== 'object') return null
  const seen = Array.isArray(context.seen) ? new Set(context.seen) : new Set()
  if (context.isHistoryBackfill) {
    return seen.has('static-summary') ? null : { kind: 'static-summary' }
  }
  if (!context.isCompletionAction || !Number.isInteger(context.completedCount) || !Number.isInteger(context.totalCount) || context.completedCount < 1 || context.totalCount < 1 || context.completedCount > context.totalCount) return null
  if (context.endedBy && context.endedBy !== 'completed') return null
  if (context.completedCount === context.totalCount && context.remainingCount === 0 && !seen.has('final')) return { kind: 'final' }
  if (context.completedCount === 1 && !seen.has('first')) return { kind: 'first' }
  if (context.totalCount % 2 === 0 && context.completedCount === context.totalCount / 2 && !seen.has('half')) return { kind: 'half' }
  return seen.has('ordinary') ? null : { kind: 'ordinary' }
}

module.exports = { MILESTONES, selectTreatmentCelebration }
