const { unpackReplyHistoryEntry } = require('./pet-reply-history')

const NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS = 6 * 60 * 60 * 1000
const NEGATIVE_FEELING_IDS = new Set(['afraid', 'sad', 'tired', 'quiet'])
const PRESENTATIONS = Object.freeze({
  afraid: Object.freeze({ expression: 'concerned', idleMotion: 'breathe', needsEncouragement: true }),
  sad: Object.freeze({ expression: 'concerned', idleMotion: 'breathe', needsEncouragement: true }),
  tired: Object.freeze({ expression: 'quiet', idleMotion: 'breathe', needsEncouragement: true }),
  quiet: Object.freeze({ expression: 'quiet', idleMotion: 'breathe', needsEncouragement: true }),
  calm: Object.freeze({ expression: 'soft', idleMotion: 'breathe', needsEncouragement: false }),
  reassured: Object.freeze({ expression: 'soft', idleMotion: 'breathe', needsEncouragement: false }),
  stronger: Object.freeze({ expression: 'happy', idleMotion: 'breathe', needsEncouragement: false }),
  okay: Object.freeze({ expression: 'happy', idleMotion: 'breathe', needsEncouragement: false })
})
const DEFAULT_PRESENTATION = Object.freeze({
  expression: 'neutral', idleMotion: 'breathe', needsEncouragement: false
})

function deriveFeelingPresentation(feelingId) {
  return typeof feelingId === 'string' && Object.hasOwn(PRESENTATIONS, feelingId)
    ? PRESENTATIONS[feelingId]
    : DEFAULT_PRESENTATION
}

function isNegativeEncouragementReplyId(replyId) {
  return typeof replyId === 'string' && replyId.startsWith('pe-')
}

function latestEncouragementShownAt(entries, now) {
  const unpackedEntries = []
  for (const entry of entries) {
    if (!entry || typeof entry.replyId !== 'string' || !entry.replyId || !Number.isSafeInteger(entry.shownAt) || entry.shownAt < 0) return null
    const unpacked = unpackReplyHistoryEntry(entry)
    const packedTokenCount = entry.replyId.startsWith('seen_v2_')
      ? entry.replyId.slice('seen_v2_'.length).split('_').length
      : 0
    if (!unpacked.length
      || (packedTokenCount && unpacked.length !== packedTokenCount)
      || (entry.replyId.startsWith('seen_v2_') && unpacked.some((atom) => atom.replyId === entry.replyId))) return null
    unpackedEntries.push(...unpacked)
  }
  return unpackedEntries
    .filter((entry) => isNegativeEncouragementReplyId(entry.replyId) && entry.shownAt <= now)
    .reduce((latest, entry) => Math.max(latest, entry.shownAt), -1)
}

function shouldShowNegativeEncouragement(value) {
  if (!value || typeof value !== 'object') return false
  const { feelingId, successfulInteractionCount, sessionShown, dialogueHistory, now } = value
  if (!NEGATIVE_FEELING_IDS.has(feelingId)
    || !Number.isSafeInteger(successfulInteractionCount)
    || successfulInteractionCount < 3
    || sessionShown === true
    || !Number.isSafeInteger(now)
    || now < 0
    || !dialogueHistory
    || !Array.isArray(dialogueHistory.entries)) return false
  const latest = latestEncouragementShownAt(dialogueHistory.entries, now)
  return latest !== null && (latest < 0 || now - latest >= NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS)
}

module.exports = {
  NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS,
  deriveFeelingPresentation,
  isNegativeEncouragementReplyId,
  shouldShowNegativeEncouragement
}
