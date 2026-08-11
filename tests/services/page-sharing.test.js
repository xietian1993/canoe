const test = require('node:test')
const assert = require('node:assert/strict')
const { withSafePageSharing } = require('../../miniprogram/services/page-sharing')

test('generic shares use a fixed public payload and ignore private input', () => {
  const definition = withSafePageSharing({})
  const payload = definition.onShareAppMessage.call({ data: { note: 'private', eventId: 'evt_1', nickname: 'secret' } })
  assert.deepEqual(payload, {
    title: '轻舟陪伴｜乳腺健康记录与温和科普',
    path: '/pages/onboarding/onboarding',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
  assert.doesNotMatch(JSON.stringify(payload), /private|evt_1|secret/)
})

test('wrapper requests both share menus and gives generic pages a private-data-free timeline payload', () => {
  const calls = []
  const context = { marker: 'page', data: { note: 'private', eventId: 'evt_1', nickname: 'secret' } }
  const definition = withSafePageSharing({
    onShow(value) {
      calls.push(['original', this.marker, value])
      return 'shown'
    }
  }, {
    getWxApi: () => ({ showShareMenu: (options) => calls.push(['menu', options]) })
  })
  assert.equal(definition.onShow.call(context, 'argument'), 'shown')
  assert.deepEqual(calls, [
    ['menu', { menus: ['shareAppMessage', 'shareTimeline'] }],
    ['original', 'page', 'argument']
  ])
  assert.deepEqual(definition.onShareTimeline.call(context), {
    title: '轻舟陪伴｜乳腺健康记录与温和科普',
    query: '',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
  assert.doesNotMatch(JSON.stringify(definition.onShareTimeline.call(context)), /private|evt_1|secret/)
})

test('generic timeline sharing never reads its page context', () => {
  const context = new Proxy({}, {
    get() {
      throw new Error('generic timeline sharing must not read page context')
    }
  })
  const definition = withSafePageSharing({})

  assert.deepEqual(definition.onShareTimeline.call(context), {
    title: '轻舟陪伴｜乳腺健康记录与温和科普',
    query: '',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
})

test('wrapper derives both article shares from packaged public-article metadata', () => {
  const article = {
    articleId: 'dense-breasts-imaging',
    stageId: 'check-waiting',
    title: '致密型乳腺会影响哪些检查？'
  }
  const definition = withSafePageSharing({ sharePublicScience: true })
  const page = { data: { article } }
  assert.deepEqual(definition.onShareAppMessage.call(page), {
    title: article.title,
    path: '/subpackages/science-check-waiting/pages/article/article?articleId=dense-breasts-imaging',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
  assert.deepEqual(definition.onShareTimeline.call(page), {
    title: article.title,
    query: 'articleId=dense-breasts-imaging',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
})

test('invalid article fields fall back without echoing untrusted values', () => {
  const definition = withSafePageSharing({ sharePublicScience: true })
  const page = {
    data: {
      article: {
        articleId: '../private',
        stageId: 'check-waiting',
        title: 'private title'
      }
    }
  }
  assert.equal(definition.onShareAppMessage.call(page).path, '/pages/onboarding/onboarding')
  assert.deepEqual(definition.onShareTimeline.call(page), {
    title: '轻舟陪伴｜乳腺健康科普',
    query: '',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
})

test('missing or throwing menu APIs never block the page', () => {
  let shown = 0
  const missing = withSafePageSharing({ onShow() { shown += 1 } }, { getWxApi: () => ({}) })
  assert.doesNotThrow(() => missing.onShow())
  const throwing = withSafePageSharing({ onShow() { shown += 1 } }, {
    getWxApi: () => ({ showShareMenu() { throw new Error('unsupported') } })
  })
  assert.doesNotThrow(() => throwing.onShow())
  assert.equal(shown, 2)
})
