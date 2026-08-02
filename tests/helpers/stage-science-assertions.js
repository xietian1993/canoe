const assert = require('node:assert/strict')

function assertStagePack(pack, expectedStageId, expectedIds, sources, validateScienceArticle) {
  assert.equal(pack.stageId, expectedStageId)
  assert.deepEqual(pack.articles.map((article) => article.articleId), expectedIds)
  for (const article of pack.articles) {
    assert.equal(validateScienceArticle(article, { sources }).ok, true)
    assert.equal(article.reviewStatus, 'published')
    const bodyLength = article.sections.reduce(
      (sum, section) => sum + section.paragraphs.join('').length,
      0
    )
    assert.ok(bodyLength >= 600, `${article.articleId} body is too short: ${bodyLength}`)
    assert.ok(bodyLength <= 1200, `${article.articleId} body is too long: ${bodyLength}`)
  }
}

module.exports = { assertStagePack }
