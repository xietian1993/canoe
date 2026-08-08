const ENCOURAGEMENT_THRESHOLD = 3

function normalizePetReplySequence(value) {
  const source = value && typeof value === 'object' ? value : {}
  return {
    cursor: Number.isSafeInteger(source.cursor) && source.cursor >= 0 ? source.cursor : 0,
    lastFragmentId: typeof source.lastFragmentId === 'string' && source.lastFragmentId.length > 0
      ? source.lastFragmentId
      : null
  }
}

function sequenceFailure(code) {
  return { ok: false, error: { code } }
}

function validFragments(fragments) {
  return Array.isArray(fragments) && fragments.every((fragment) => (
    fragment
    && typeof fragment === 'object'
    && typeof fragment.id === 'string'
    && fragment.id.length > 0
    && typeof fragment.text === 'string'
  ))
}

function selectOrderedPetFragment(value) {
  const source = value && typeof value === 'object' ? value : {}
  if (!validFragments(source.ordinaryFragments) || !validFragments(source.encouragementFragments)) {
    return sequenceFailure('INVALID_PET_REPLY_SEQUENCE_FRAGMENTS')
  }
  if (!Number.isSafeInteger(source.interactionCount) || source.interactionCount < 1) {
    return sequenceFailure('INVALID_PET_REPLY_INTERACTION_COUNT')
  }

  const tier = source.interactionCount < ENCOURAGEMENT_THRESHOLD ? 'ordinary' : 'encouragement'
  const fragments = tier === 'ordinary' ? source.ordinaryFragments : source.encouragementFragments
  if (!fragments.length) return sequenceFailure('NO_ORDERED_PET_REPLY_FRAGMENT')

  const sequence = normalizePetReplySequence(source)
  const lastIndex = sequence.lastFragmentId === null
    ? -1
    : fragments.findIndex((fragment) => fragment.id === sequence.lastFragmentId)
  const nextCursor = lastIndex >= 0
    ? (lastIndex + 1) % fragments.length
    : sequence.cursor % fragments.length

  return {
    ok: true,
    data: { fragment: fragments[nextCursor], tier, nextCursor }
  }
}

module.exports = {
  ENCOURAGEMENT_THRESHOLD,
  normalizePetReplySequence,
  selectOrderedPetFragment
}
