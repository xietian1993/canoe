const test = require('node:test')
const assert = require('node:assert/strict')
const {
  GENERIC_SHARE_PATH,
  GENERIC_SHARE_TITLE,
  PUBLIC_SCIENCE_TITLE,
  SAFE_SHARE_IMAGE,
  buildArticleFriendShare,
  buildArticleTimelineShare,
  buildGenericFriendShare,
  withSafePageSharing
} = require('../../miniprogram/services/page-sharing')

test('generic shares use a fixed public payload and ignore private input', () => {
  const payload = buildGenericFriendShare({ note: 'private', eventId: 'evt_1', nickname: 'secret' })
  assert.deepEqual(payload, {
    title: GENERIC_SHARE_TITLE,
    path: GENERIC_SHARE_PATH,
    imageUrl: SAFE_SHARE_IMAGE
  })
  assert.doesNotMatch(JSON.stringify(payload), /private|evt_1|secret/)
})

test('article friend shares require a published-looking article and canonical science route', () => {
  const article = { articleId: 'dense-breasts-imaging', title: '乳腺密度与常见影像检查' }
  assert.deepEqual(buildArticleFriendShare(article, '/subpackages/science-check-waiting/pages/article/article?articleId=dense-breasts-imaging'), {
    title: article.title,
    path: '/subpackages/science-check-waiting/pages/article/article?articleId=dense-breasts-imaging',
    imageUrl: SAFE_SHARE_IMAGE
  })
  assert.deepEqual(buildArticleFriendShare(null, '/pages/private?note=x'), buildGenericFriendShare())
  assert.deepEqual(buildArticleFriendShare(article, '/pages/private?articleId=dense-breasts-imaging'), buildGenericFriendShare())
  assert.deepEqual(buildArticleFriendShare({ ...article, articleId: '../private' }, '/subpackages/science-x/pages/article/article?articleId=../private'), buildGenericFriendShare())
})

test('article timeline shares contain only a validated article query', () => {
  const article = { articleId: 'dense-breasts-imaging', title: '乳腺密度与常见影像检查' }
  assert.deepEqual(buildArticleTimelineShare(article), {
    title: article.title,
    query: 'articleId=dense-breasts-imaging',
    imageUrl: SAFE_SHARE_IMAGE
  })
  assert.deepEqual(buildArticleTimelineShare(null), {
    title: PUBLIC_SCIENCE_TITLE,
    query: '',
    imageUrl: SAFE_SHARE_IMAGE
  })
  assert.deepEqual(buildArticleTimelineShare({ ...article, articleId: '%2Fprivate' }), {
    title: PUBLIC_SCIENCE_TITLE,
    query: '',
    imageUrl: SAFE_SHARE_IMAGE
  })
})

test('wrapper requests the friend menu and preserves the original onShow contract', () => {
  const calls = []
  const context = { marker: 'page' }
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
    ['menu', { menus: ['shareAppMessage'] }],
    ['original', 'page', 'argument']
  ])
  assert.deepEqual(definition.onShareAppMessage.call({ data: { note: 'private' } }), buildGenericFriendShare())
  assert.equal(Object.hasOwn(definition, 'onShareTimeline'), false)
})

test('wrapper requests timeline only for an explicit public handler and keeps custom handlers', () => {
  const menus = []
  const friend = function friend() { return { title: 'article friend' } }
  const timeline = function timeline() { return { title: 'article timeline' } }
  const definition = withSafePageSharing({ onShareAppMessage: friend, onShareTimeline: timeline }, {
    getWxApi: () => ({ showShareMenu: (options) => menus.push(options.menus) })
  })
  definition.onShow()
  assert.equal(definition.onShareAppMessage, friend)
  assert.equal(definition.onShareTimeline, timeline)
  assert.deepEqual(menus, [['shareAppMessage', 'shareTimeline']])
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
