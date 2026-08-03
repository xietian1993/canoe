const test = require('node:test')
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
