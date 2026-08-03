const test = require('node:test')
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
