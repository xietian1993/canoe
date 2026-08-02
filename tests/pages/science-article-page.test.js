const test = require('node:test')
const assert = require('node:assert/strict')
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
})

test('returns a recoverable state for unknown or malformed ids', () => {
  assert.equal(decodeArticleId('../private'), null)
  assert.equal(resolveScienceArticle({ articleId: '../private' }).viewState, 'not-found')
  assert.equal(resolveScienceArticle({ articleId: 'missing' }).viewState, 'not-found')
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
