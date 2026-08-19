const test = require('node:test')
const assert = require('node:assert/strict')
const {
  STAGE_SCIENCE_PACKS,
  getAllScienceArticles,
  getStageScienceCards,
  getScienceArticle
} = require('../../miniprogram/content/science')

test('ships eight stage packs and 61 unique published articles', () => {
  assert.equal(STAGE_SCIENCE_PACKS.length, 8)
  const articles = STAGE_SCIENCE_PACKS.flatMap((pack) => pack.articles)
  assert.equal(articles.length, 61)
  assert.equal(new Set(articles.map((article) => article.articleId)).size, 61)
  assert.deepEqual(getAllScienceArticles().map((article) => article.articleId), articles.map((article) => article.articleId))
  assert.equal(Object.isFrozen(getAllScienceArticles()), true)
  assert.deepEqual(getStageScienceCards('check-waiting').map((item) => item.articleId).slice(0, 2), [
    'risk-factors-not-causes',
    'estrogen-and-breast-cancer'
  ])
  assert.equal(getScienceArticle('risk-factors-not-causes').stageId, 'check-waiting')
  assert.equal(getScienceArticle('unknown'), null)
})

test('does not expose drafts or fake expert-review and efficacy claims', () => {
  const serialized = JSON.stringify(STAGE_SCIENCE_PACKS)
  assert.equal(serialized.includes('专家审核'), false)
  assert.equal(serialized.includes('保证治愈'), false)
  assert.equal(serialized.includes('最佳方案'), false)
  assert.equal(serialized.includes('reviewStatus":"draft'), false)
})

test('every stage section exposes a stable safe identity', () => {
  for (const article of getAllScienceArticles()) {
    assert.deepEqual(article.sections.map((section) => section.sectionId), ['overview', 'care-team'])
  }
})
