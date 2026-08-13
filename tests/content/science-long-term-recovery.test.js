const test = require('node:test')
const assert = require('node:assert/strict')
const { SCIENCE_SOURCES } = require('../../miniprogram/content/science/science-sources')
const { validateScienceArticle } = require('../../miniprogram/domain/stage-science-library')
const { assertStagePack } = require('../helpers/stage-science-assertions')
const pack = require('../../miniprogram/content/science/long-term-recovery')

test('long-term recovery pack is complete and publishable', () => {
  assertStagePack(pack, 'long-term-recovery', [
    'recovery-is-not-linear', 'balanced-diet-and-supplements', 'gradual-activity',
    'sleep-anxiety-and-support', 'body-image-intimacy-fertility',
    'returning-to-work-and-family', 'long-term-oral-treatment'
  ], SCIENCE_SOURCES, validateScienceArticle)
})

test('reviewed recovery articles cover treatment nutrition and reproductive-life boundaries', () => {
  const nutrition = pack.articles.find(({ articleId }) => articleId === 'balanced-diet-and-supplements')
  const nutritionBody = nutrition.sections.flatMap((section) => section.paragraphs).join('')
  assert.match(nutritionBody, /治疗期间/)
  assert.match(nutritionBody, /体重/)
  assert.match(nutritionBody, /营养师|营养团队/)
  assert.match(nutritionBody, /不能|不应/)

  const fertility = pack.articles.find(({ articleId }) => articleId === 'body-image-intimacy-fertility')
  const fertilityBody = fertility.sections.flatMap((section) => section.paragraphs).join('')
  for (const pattern of [/卵巢功能/, /生育/, /更年期|绝经/, /亲密关系/]) {
    assert.match(fertilityBody, pattern)
  }
})
