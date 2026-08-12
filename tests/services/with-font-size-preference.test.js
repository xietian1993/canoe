const test = require('node:test')
const assert = require('node:assert/strict')
const {
  syncFontSizeToPageStack,
  withFontSizePreference
} = require('../../miniprogram/services/with-font-size-preference')

function pageFor(definition) {
  return {
    data: Object.assign({}, definition.data),
    setData(patch) { Object.assign(this.data, patch) }
  }
}

test('wraps page lifecycle without hiding the original handlers', () => {
  const calls = []
  const definition = withFontSizePreference({
    data: { existing: true },
    onLoad(options) { calls.push(['load', options.id]) },
    onShow() { calls.push(['show']) }
  }, {
    getWxApi: () => ({ getStorageSync: () => 'large' }),
    getCurrentPages: () => []
  })
  const page = pageFor(definition)
  definition.onLoad.call(page, { id: 'one' })
  definition.onShow.call(page)
  assert.equal(page.data.existing, true)
  assert.equal(page.data.fontSizeLevel, 'large')
  assert.equal(page.data.fontSizeClass, 'font-size--large')
  assert.deepEqual(calls, [['load', 'one'], ['show']])
})

test('universal page shell adds safe sharing menus and preserves onShow once', () => {
  const calls = []
  const definition = withFontSizePreference({
    onShow(value) {
      calls.push(['show', value])
      return 'visible'
    }
  }, {
    getWxApi: () => ({
      getStorageSync: () => 'standard',
      showShareMenu: (options) => calls.push(['menu', options])
    }),
    getCurrentPages: () => []
  })
  const page = pageFor(definition)
  assert.equal(definition.onShow.call(page, 'argument'), 'visible')
  assert.deepEqual(calls, [
    ['menu', { menus: ['shareAppMessage', 'shareTimeline'] }],
    ['show', 'argument']
  ])
  assert.deepEqual(definition.onShareAppMessage(), {
    title: '轻舟陪伴｜乳腺健康记录与温和科普',
    path: '/pages/onboarding/onboarding',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
})

test('changes every live page immediately and persists the validated level', () => {
  const writes = []
  const stack = [{ data: {}, setData(patch) { Object.assign(this.data, patch) } }, { data: {}, setData(patch) { Object.assign(this.data, patch) } }]
  const definition = withFontSizePreference({}, {
    getWxApi: () => ({ getStorageSync: () => 'standard', setStorageSync: (key, value) => writes.push([key, value]) }),
    getCurrentPages: () => stack
  })
  const page = pageFor(definition)
  const result = definition.onGlobalFontSizeChange.call(page, { detail: { level: 'extra-large' } })
  assert.equal(result.ok, true)
  assert.equal(stack.every((item) => item.data.fontSizeClass === 'font-size--extra-large'), true)
  assert.equal(stack.every((item) => item.data.fontSizeLevel === 'extra-large'), true)
  assert.equal(writes[0][1], 'extra-large')
})

test('keeps the last confirmed choice on every live page and shows one warm notice when persistence fails', () => {
  const notices = []
  const stack = []
  const definition = withFontSizePreference({}, {
    getWxApi: () => ({ getStorageSync: () => 'standard', setStorageSync: () => { throw new Error('full') } }),
    getCurrentPages: () => stack,
    showToast: (options) => notices.push(options)
  })
  const page = pageFor(definition)
  stack.push(page)
  const result = definition.onGlobalFontSizeChange.call(page, { detail: { level: 'large' } })
  assert.equal(result.ok, false)
  assert.equal(page.data.fontSizeLevel, 'standard')
  assert.equal(page.data.fontSizeClass, 'font-size--standard')
  assert.equal(notices.length, 1)
  assert.match(notices[0].title, /暂时没有保存/)
})

test('ignores malformed change events and non-page stack entries', () => {
  const definition = withFontSizePreference({}, { getCurrentPages: () => [null, {}] })
  const page = pageFor(definition)
  assert.equal(definition.onGlobalFontSizeChange.call(page, { detail: { level: 'huge' } }).ok, false)
  assert.equal(syncFontSizeToPageStack('large', [null, {}]), 0)
})
