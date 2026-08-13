const test = require('node:test')
const assert = require('node:assert/strict')

const {
  resolvePrimaryNavigation,
  resolvePrimaryDestination
} = require('../../miniprogram/domain/primary-navigation')

test('primary navigation exposes four stable mode-aware destinations', () => {
  const awareness = resolvePrimaryNavigation('awareness')
  assert.equal(awareness.ok, true)
  assert.deepEqual(awareness.data.items.map(({ id, label }) => [id, label]), [
    ['journey', '关注'], ['record', '记录'], ['companion', '小舟'], ['profile', '我的']
  ])
  assert.equal(resolvePrimaryDestination('awareness', 'record').data.route,
    '/subpackages/wellness/pages/center/center')
  assert.equal(resolvePrimaryDestination('care-journey', 'record').data.route,
    '/pages/treatment-calendar/treatment-calendar')
})

test('primary navigation retains stable destinations in the care journey', () => {
  const result = resolvePrimaryNavigation('care-journey')

  assert.equal(result.ok, true)
  assert.deepEqual(result.data.items.map(({ id, label }) => [id, label]), [
    ['journey', '阶段'], ['record', '记录'], ['companion', '小舟'], ['profile', '我的']
  ])
  assert.deepEqual(resolvePrimaryDestination('care-journey', 'companion').data, {
    id: 'companion',
    label: '小舟',
    iconType: 'companion',
    route: '/pages/companion/companion',
    method: 'reLaunch'
  })
})

test('primary navigation keeps the established calendar icon for records', () => {
  assert.equal(resolvePrimaryDestination('awareness', 'record').data.iconType, 'calendar')
})

test('primary navigation defaults legacy modes and rejects malformed modes', () => {
  for (const mode of [undefined, null, '']) {
    assert.equal(resolvePrimaryNavigation(mode).data.mode, 'care-journey')
  }

  const invalid = resolvePrimaryNavigation('treatment')
  assert.equal(invalid.ok, false)
  assert.equal(invalid.error.code, 'INVALID_EXPERIENCE_MODE')
})

test('primary navigation rejects unknown destination ids', () => {
  const invalid = resolvePrimaryDestination('awareness', 'unknown')

  assert.equal(invalid.ok, false)
  assert.equal(invalid.error.code, 'INVALID_PRIMARY_DESTINATION')
})

test('primary navigation returns defensive clones', () => {
  const first = resolvePrimaryNavigation('awareness')
  first.data.items[0].label = '被修改'
  first.data.items.push({ id: 'extra' })

  const second = resolvePrimaryNavigation('awareness')
  assert.deepEqual(second.data.items.map(({ id, label }) => [id, label]), [
    ['journey', '关注'], ['record', '记录'], ['companion', '小舟'], ['profile', '我的']
  ])

  const destination = resolvePrimaryDestination('awareness', 'record')
  destination.data.route = '/changed'
  assert.equal(resolvePrimaryDestination('awareness', 'record').data.route,
    '/subpackages/wellness/pages/center/center')
})
