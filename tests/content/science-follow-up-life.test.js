const test = require('node:test')
const assert = require('node:assert/strict')
const { SCIENCE_SOURCES } = require('../../miniprogram/content/science/science-sources')
const { validateScienceArticle } = require('../../miniprogram/domain/stage-science-library')
const { assertStagePack } = require('../helpers/stage-science-assertions')
const pack = require('../../miniprogram/content/science/follow-up-life')

test('follow-up life pack is complete and publishable', () => {
  assertStagePack(pack, 'follow-up-life', [
    'purpose-of-follow-up', 'follow-up-tests-not-more-is-better', 'organizing-treatment-records',
    'bone-heart-long-term-health', 'when-to-contact-care-team',
    'work-travel-exercise', 'fear-of-recurrence'
  ], SCIENCE_SOURCES, validateScienceArticle)
})

test('work and travel planning includes dental and vaccination coordination', () => {
  const article = pack.articles.find(({ articleId }) => articleId === 'work-travel-exercise')
  const body = article.sections.flatMap((section) => section.paragraphs).join('')
  for (const pattern of [/工作/, /旅行/, /牙科/, /疫苗/, /医护团队|治疗团队/]) {
    assert.match(body, pattern)
  }
})
