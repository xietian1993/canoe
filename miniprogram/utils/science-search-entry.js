const SCIENCE_LIBRARY_ROUTE = '/subpackages/science-library/pages/search/search'
const SCIENCE_QUERY_MAX_LENGTH = 80
const NAVIGATION_OWNER_KEY = '_scienceLibraryNavigationOwner'

function rawCodePointLength(value) {
  let count = 0
  for (let index = 0; index < value.length; index += 1) {
    const current = value.charCodeAt(index)
    if (current >= 0xD800 && current <= 0xDBFF) {
      const next = value.charCodeAt(index + 1)
      if (!(next >= 0xDC00 && next <= 0xDFFF)) return -1
      index += 1
    } else if (current >= 0xDC00 && current <= 0xDFFF) {
      return -1
    }
    count += 1
    if (count > SCIENCE_QUERY_MAX_LENGTH) return count
  }
  return count
}

function normalizeScienceEntryQuery(value) {
  try {
    if (typeof value !== 'string') return ''
    const rawLength = rawCodePointLength(value)
    if (rawLength < 1 || rawLength > SCIENCE_QUERY_MAX_LENGTH) return ''
    return value.trim().replace(/\s+/gu, ' ')
  } catch (error) {
    return ''
  }
}

function ownsNavigation(page, owner) {
  try {
    return Boolean(owner && owner.active && page && page[NAVIGATION_OWNER_KEY] === owner)
  } catch (error) {
    return false
  }
}

function releaseNavigation(page, owner) {
  if (!ownsNavigation(page, owner)) return false
  owner.active = false
  try { page[NAVIGATION_OWNER_KEY] = null } catch (error) {}
  return true
}

function cancelScienceLibraryEntryNavigation(page) {
  let owner = null
  try { owner = page && page[NAVIGATION_OWNER_KEY] } catch (error) {}
  if (!owner) return false
  owner.active = false
  try { page[NAVIGATION_OWNER_KEY] = null } catch (error) {}
  return true
}

function openScienceLibraryFromEntry(page, navigateTo) {
  if (!page || typeof navigateTo !== 'function') return false
  try {
    if (page[NAVIGATION_OWNER_KEY]) return false
  } catch (error) {
    return false
  }

  let value = ''
  try { value = page.data && page.data.scienceQuery } catch (error) {}
  const query = normalizeScienceEntryQuery(value)
  const owner = { active: true }
  try { page[NAVIGATION_OWNER_KEY] = owner } catch (error) { return false }

  try {
    navigateTo({
      url: SCIENCE_LIBRARY_ROUTE,
      success(result) {
        if (!releaseNavigation(page, owner)) return
        try {
          const channel = result && result.eventChannel
          if (query && channel && typeof channel.emit === 'function') {
            channel.emit('scienceQuery', { query })
          }
        } catch (error) {}
      },
      fail() {
        releaseNavigation(page, owner)
      }
    })
    return true
  } catch (error) {
    releaseNavigation(page, owner)
    return false
  }
}

module.exports = {
  SCIENCE_LIBRARY_ROUTE,
  SCIENCE_QUERY_MAX_LENGTH,
  cancelScienceLibraryEntryNavigation,
  normalizeScienceEntryQuery,
  openScienceLibraryFromEntry
}
