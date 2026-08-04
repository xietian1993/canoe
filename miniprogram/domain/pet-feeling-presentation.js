const { normalizePetNickname } = require('./pet-companion')
const { recentReplyIds, unpackReplyHistoryEntry } = require('./pet-reply-history')
const { PET_NEGATIVE_ENCOURAGEMENTS } = require('../content/pet-negative-encouragement-content')

const NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS = 6 * 60 * 60 * 1000
const NEGATIVE_FEELING_IDS = new Set(['afraid', 'sad', 'tired', 'quiet'])
const DIRECT_INTERACTION_TYPES = new Set(['tap', 'long-press', 'stroke', 'item'])
const TIME_BANDS = new Set(['morning', 'evening'])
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

function unpackCompleteReplyHistoryEntries(entries) {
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
}

function latestEncouragementShownAt(entries, now) {
  const unpackedEntries = unpackCompleteReplyHistoryEntries(entries)
  if (!unpackedEntries) return null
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

function normalizeNegativeEncouragementContext(value) {
  const source = value && typeof value === 'object' ? value : {}
  return {
    nickname: normalizePetNickname(source.nickname).data,
    feelingId: NEGATIVE_FEELING_IDS.has(source.feelingId) ? source.feelingId : null,
    interactionType: DIRECT_INTERACTION_TYPES.has(source.interactionType) ? source.interactionType : null,
    timeBand: TIME_BANDS.has(source.timeBand) ? source.timeBand : null
  }
}

function selectNegativeEncouragementReply(context, history = {}) {
  const normalized = normalizeNegativeEncouragementContext(context)
  const failure = {
    ok: false,
    error: {
      code: 'NO_COMPATIBLE_NEGATIVE_ENCOURAGEMENT',
      message: `${normalized.nickname}会继续安静陪在这里。`
    }
  }
  if (!normalized.feelingId || !normalized.interactionType) return failure
  if (!history
    || typeof history !== 'object'
    || Array.isArray(history)
    || !Array.isArray(history.entries)
    || !Number.isSafeInteger(history.now)
    || history.now < 0) return failure
  const now = history.now
  if (!unpackCompleteReplyHistoryEntries(history.entries)) return failure
  const seen = recentReplyIds(history.entries, now)
  const selected = PET_NEGATIVE_ENCOURAGEMENTS.find((item) => (
    item.feelingIds.includes(normalized.feelingId) && !seen.has(`pe-${item.id}`)
  ))
  if (!selected) return failure
  return {
    ok: true,
    data: {
      replyId: `pe-${selected.id}`,
      fragmentIds: [selected.id],
      text: `${normalized.nickname}，${selected.text}`
    }
  }
}

module.exports = {
  NEGATIVE_ENCOURAGEMENT_COOLDOWN_MS,
  deriveFeelingPresentation,
  isNegativeEncouragementReplyId,
  normalizeNegativeEncouragementContext,
  selectNegativeEncouragementReply,
  shouldShowNegativeEncouragement
}
