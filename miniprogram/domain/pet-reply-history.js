const PACKED_REPLY_PREFIX = 'seen_v2_'
const LEGACY_PACKED_REPLY_PREFIX = 'seen_'
const DEFAULT_WINDOW_MS = 7 * 24 * 60 * 60 * 1000

function validShownAt(value) {
  return Number.isSafeInteger(value) && value >= 0
}

function unpackReplyHistoryEntry(entry) {
  if (!entry || typeof entry.replyId !== 'string' || !validShownAt(entry.shownAt)) return []
  if (entry.replyId.startsWith(PACKED_REPLY_PREFIX)) {
    const atoms = entry.replyId.slice(PACKED_REPLY_PREFIX.length).split('_').flatMap((token) => {
      const separator = token.indexOf('-')
      if (separator <= 0 || separator === token.length - 1) return []
      const encodedTime = token.slice(0, separator)
      const shownAt = Number.parseInt(encodedTime, 36)
      if (!validShownAt(shownAt) || shownAt.toString(36) !== encodedTime.toLowerCase()) return []
      return [{ replyId: token.slice(separator + 1), shownAt }]
    })
    return atoms.length ? atoms : [{ replyId: entry.replyId, shownAt: entry.shownAt }]
  }
  if (entry.replyId.startsWith(LEGACY_PACKED_REPLY_PREFIX)) {
    return entry.replyId.slice(LEGACY_PACKED_REPLY_PREFIX.length).split('_').filter(Boolean)
      .map((replyId) => ({ replyId, shownAt: entry.shownAt }))
  }
  return [{ replyId: entry.replyId, shownAt: entry.shownAt }]
}

function recentReplyIds(entries, now, windowMs = DEFAULT_WINDOW_MS) {
  if (!Array.isArray(entries) || !validShownAt(now) || !validShownAt(windowMs)) return new Set()
  return new Set(entries.flatMap(unpackReplyHistoryEntry).flatMap((entry) => (
    now >= entry.shownAt && now - entry.shownAt < windowMs ? [entry.replyId] : []
  )))
}

module.exports = {
  DEFAULT_WINDOW_MS,
  LEGACY_PACKED_REPLY_PREFIX,
  PACKED_REPLY_PREFIX,
  recentReplyIds,
  unpackReplyHistoryEntry
}
