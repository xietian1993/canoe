const test = require('node:test')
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
