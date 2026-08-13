const { normalizeExperienceMode } = require('./breast-awareness')

const ROUTES = Object.freeze({
  awareness: Object.freeze({
    journey: '/pages/breast-awareness/breast-awareness',
    record: '/subpackages/wellness/pages/center/center'
  }),
  'care-journey': Object.freeze({
    journey: '/pages/journey/journey',
    record: '/pages/treatment-calendar/treatment-calendar'
  }),
  companion: '/pages/companion/companion',
  profile: '/pages/profile/profile'
})

const NAVIGATION_ITEMS = Object.freeze({
  awareness: Object.freeze([
    Object.freeze({ id: 'journey', label: '关注', iconType: 'journey' }),
    Object.freeze({ id: 'record', label: '记录', iconType: 'calendar' }),
    Object.freeze({ id: 'companion', label: '小舟', iconType: 'companion' }),
    Object.freeze({ id: 'profile', label: '我的', iconType: 'profile' })
  ]),
  'care-journey': Object.freeze([
    Object.freeze({ id: 'journey', label: '阶段', iconType: 'journey' }),
    Object.freeze({ id: 'record', label: '记录', iconType: 'calendar' }),
    Object.freeze({ id: 'companion', label: '小舟', iconType: 'companion' }),
    Object.freeze({ id: 'profile', label: '我的', iconType: 'profile' })
  ])
})

function success(data) {
  return { ok: true, data }
}

function failure(code, message) {
  return { ok: false, error: { code, message } }
}

function cloneItem(item) {
  return { ...item }
}

function routeFor(mode, itemId) {
  return itemId === 'companion' || itemId === 'profile'
    ? ROUTES[itemId]
    : ROUTES[mode][itemId]
}

function resolvePrimaryNavigation(mode) {
  const normalized = normalizeExperienceMode(mode)
  if (!normalized.ok) return normalized

  return success({
    mode: normalized.data,
    items: NAVIGATION_ITEMS[normalized.data].map(cloneItem)
  })
}

function resolvePrimaryDestination(mode, itemId) {
  const navigation = resolvePrimaryNavigation(mode)
  if (!navigation.ok) return navigation

  const item = navigation.data.items.find((candidate) => candidate.id === itemId)
  if (!item) {
    return failure('INVALID_PRIMARY_DESTINATION', '请选择有效的主导航入口。')
  }

  return success({
    ...item,
    route: routeFor(navigation.data.mode, item.id),
    method: 'reLaunch'
  })
}

module.exports = {
  resolvePrimaryNavigation,
  resolvePrimaryDestination
}
