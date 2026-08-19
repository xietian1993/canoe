const test = require('node:test')
const assert = require('node:assert/strict')
const { SCIENCE_SOURCES } = require('../../miniprogram/content/science/science-sources')
const { validateScienceArticle } = require('../../miniprogram/domain/stage-science-library')
const { assertStagePack } = require('../helpers/stage-science-assertions')
const pack = require('../../miniprogram/content/science/treatment-planning')

test('treatment planning pack is complete and publishable', () => {
  assertStagePack(pack, 'treatment-planning', [
    'major-treatment-types', 'hr-positive-treatment', 'cdk46-inhibitors',
    'her2-positive-treatment', 'triple-negative-treatment', 'immunotherapy-boundaries',
    'breast-cancer-during-pregnancy', 'complementary-vs-alternative',
    'preparing-for-multidisciplinary-care'
  ], SCIENCE_SOURCES, validateScienceArticle)
})

test('three subtype treatment articles keep the reviewed explanation sequence', () => {
  for (const articleId of ['hr-positive-treatment', 'her2-positive-treatment', 'triple-negative-treatment']) {
    const article = pack.articles.find((item) => item.articleId === articleId)
    const body = article.sections.flatMap((section) => section.paragraphs).join('')
    const checkpoints = [/检测含义|检测结果/, /组合名称|受体组合/, /治疗沟通|治疗讨论/, /不能据此|不能只凭/]
    let previous = -1
    for (const pattern of checkpoints) {
      const match = body.match(pattern)
      assert.ok(match, `${articleId} missing ${pattern}`)
      const index = body.indexOf(match[0])
      assert.ok(index > previous, `${articleId} has ${match[0]} out of order`)
      previous = index
    }
  }
})
