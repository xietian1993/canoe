const test = require('node:test')
const assert = require('node:assert/strict')

const { STAGES } = require('../../miniprogram/domain/stages')
const {
  getStageDetailContent
} = require('../../miniprogram/content/stage-detail-content')
const { resolveStageDetail, buildScienceArticleRoute } = require('../../miniprogram/pages/stage-detail/stage-detail')

test('every treatment stage keeps a warm platform explanation and concern list', () => {
  for (const stage of STAGES) {
    const content = getStageDetailContent(stage.id)

    assert.ok(content, `missing content for ${stage.id}`)
    assert.equal(typeof content.explanation, 'string')
    assert.ok(content.explanation.length > 10)
    assert.ok(Array.isArray(content.concerns))
    assert.ok(content.concerns.length >= 3)
    assert.equal(Object.hasOwn(content, 'science'), false)
  }
})

test('stage detail resolves only its own science cards and safe route', () => {
  const detail = resolveStageDetail('check-waiting')
  assert.equal(detail.stage.id, 'check-waiting')
  assert.equal(detail.scienceCards.length, 8)
  assert.equal(detail.scienceCards[0].articleId, 'risk-factors-not-causes')
  assert.match(detail.scienceDisclaimer, /不能替代医生/)
  assert.equal(buildScienceArticleRoute('dense-breasts-imaging'), '/subpackages/science-check-waiting/pages/article/article?articleId=dense-breasts-imaging')
  assert.equal(buildScienceArticleRoute('../private'), null)
  assert.equal(buildScienceArticleRoute('missing-article'), null)
})

test('unknown stages never receive generic medical content', () => {
  assert.equal(getStageDetailContent('unknown-stage'), null)
  assert.equal(getStageDetailContent(''), null)
})
