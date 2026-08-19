const SAFE_SCIENCE_SECTION_ID = /^[a-z][a-z0-9-]{2,63}$/
const SCIENCE_SECTION_SCROLL_DURATION_MS = 280
const SCIENCE_SECTION_HIGHLIGHT_DURATION_MS = 720

function isSafeScienceSectionId(value) {
  return typeof value === 'string' && SAFE_SCIENCE_SECTION_ID.test(value)
}

function getScienceSectionMotion(reducedMotion) {
  return {
    scrollDuration: reducedMotion ? 0 : SCIENCE_SECTION_SCROLL_DURATION_MS,
    highlightDuration: SCIENCE_SECTION_HIGHLIGHT_DURATION_MS
  }
}

function normalizeScienceReaderReducedMotion(value) {
  return value === true
}

async function readScienceReaderReducedMotion(getRepository) {
  try {
    const repository = typeof getRepository === 'function' ? getRepository() : null
    const result = repository && typeof repository.getProfile === 'function'
      ? await repository.getProfile()
      : null
    return Boolean(result && result.ok && result.data && result.data.reducedMotion === true)
  } catch (error) {
    return false
  }
}

module.exports = {
  SAFE_SCIENCE_SECTION_ID,
  SCIENCE_SECTION_SCROLL_DURATION_MS,
  SCIENCE_SECTION_HIGHLIGHT_DURATION_MS,
  isSafeScienceSectionId,
  getScienceSectionMotion,
  normalizeScienceReaderReducedMotion,
  readScienceReaderReducedMotion
}
