const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { withFontSizePreference } = require('../../miniprogram/services/with-font-size-preference')
const {
  decodeArticleId,
  resolveScienceArticle,
  createScienceArticlePageDefinition
} = require('../../miniprogram/pages/science-article/science-article')

test('resolves a published article with source snapshots and full disclaimer', () => {
  const view = resolveScienceArticle({ articleId: 'dense-breasts-imaging' })
  assert.equal(view.viewState, 'ready')
  assert.equal(view.article.articleId, 'dense-breasts-imaging')
  assert.ok(view.article.sources.length >= 2)
  assert.match(view.disclaimer, /不能替代执业医师/)
  assert.equal(view.extendedReading[0].publisher, '清华大学出版社')
  assert.equal(view.illustration.articleId, 'dense-breasts-imaging')
  assert.equal(view.illustration.reviewStatus, 'approved')
})

test('shared article view owns illustration fallback and complete article body', () => {
  const root = path.join(__dirname, '../../miniprogram/components/science-article-view')
  for (const extension of ['js', 'json', 'wxml', 'wxss']) {
    assert.equal(fs.existsSync(path.join(root, `science-article-view.${extension}`)), true)
  }
  const wxml = fs.readFileSync(path.join(root, 'science-article-view.wxml'), 'utf8')
  assert.match(wxml, /illustration\.alt/)
  assert.match(wxml, /binderror="onIllustrationError"/)
  assert.match(wxml, /先看一分钟/)
  assert.match(wxml, /公开来源/)
  assert.match(wxml, /科普示意图/)
  assert.match(wxml, /插图暂时无法显示/)
})

test('shared article view shows the complete illustration without cropping', () => {
  const root = path.join(__dirname, '../../miniprogram/components/science-article-view')
  const wxml = fs.readFileSync(path.join(root, 'science-article-view.wxml'), 'utf8')
  const wxss = fs.readFileSync(path.join(root, 'science-article-view.wxss'), 'utf8')

  assert.match(wxml, /class="science-view__illustration"[^>]+mode="widthFix"/)
  assert.doesNotMatch(wxss, /\.science-view__illustration\s*\{[^}]*height:\s*420rpx/s)
})

test('returns a recoverable state for unknown or malformed ids', () => {
  assert.equal(decodeArticleId('../private'), null)
  assert.equal(resolveScienceArticle({ articleId: '../private' }).viewState, 'not-found')
  assert.equal(resolveScienceArticle({ articleId: 'missing' }).viewState, 'not-found')
})

test('shares the current published article to friends and timeline', () => {
  const definition = withFontSizePreference(createScienceArticlePageDefinition())
  const page = { data: resolveScienceArticle({ articleId: 'dense-breasts-imaging' }) }
  const friend = definition.onShareAppMessage.call(page)
  const timeline = definition.onShareTimeline.call(page)
  assert.equal(friend.title, page.data.article.title)
  assert.equal(friend.path, '/subpackages/science-check-waiting/pages/article/article?articleId=dense-breasts-imaging')
  assert.equal(friend.imageUrl, '/assets/companion/companion-neutral.png')
  assert.deepEqual(timeline, {
    title: page.data.article.title,
    query: 'articleId=dense-breasts-imaging',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
})

test('not-found articles fall back without echoing an untrusted identifier', () => {
  const definition = withFontSizePreference(createScienceArticlePageDefinition())
  const page = { data: resolveScienceArticle({ articleId: '../private' }) }
  assert.deepEqual(definition.onShareAppMessage.call(page), {
    title: '轻舟陪伴｜乳腺健康记录与温和科普',
    path: '/pages/onboarding/onboarding',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
  assert.deepEqual(definition.onShareTimeline.call(page), {
    title: '轻舟陪伴｜乳腺健康科普',
    query: '',
    imageUrl: '/assets/companion/companion-neutral.png'
  })
})

test('copies a selected HTTPS source and handles clipboard failure', async () => {
  const calls = []
  const definition = createScienceArticlePageDefinition({
    setClipboardData: ({ data, success }) => { calls.push(data); success() },
    showToast: ({ title }) => calls.push(title)
  })
  const page = {
    data: { article: { sources: [{ sourceId: 'nci-dense-breasts', url: 'https://www.cancer.gov/example' }] } },
    setData(patch) { Object.assign(this.data, patch) }
  }
  await definition.copySourceUrl.call(page, { currentTarget: { dataset: { sourceId: 'nci-dense-breasts' } } })
  assert.deepEqual(calls, ['https://www.cancer.gov/example', '来源链接已复制'])

  const failed = createScienceArticlePageDefinition({
    setClipboardData: ({ fail }) => fail(new Error('denied')),
    showToast: ({ title }) => calls.push(title)
  })
  await failed.copySourceUrl.call(page, { currentTarget: { dataset: { sourceId: 'nci-dense-breasts' } } })
  assert.equal(calls.at(-1), '复制失败，可长按选择链接')
})
