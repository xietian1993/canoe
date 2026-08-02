const test = require('node:test')
const { SCIENCE_SOURCES } = require('../../miniprogram/content/science/science-sources')
const { validateScienceArticle } = require('../../miniprogram/domain/stage-science-library')
const { assertStagePack } = require('../helpers/stage-science-assertions')
const pack = require('../../miniprogram/content/science/radio-chemo-adjuvant')

test('radio chemo and adjuvant pack is complete and publishable', () => {
  assertStagePack(pack, 'radio-chemo-adjuvant', [
    'chemotherapy-drug-groups', 'chemotherapy-cycles-and-records', 'nutrition-during-chemotherapy',
    'chemotherapy-side-effects', 'psychological-support-during-chemotherapy',
    'radiation-types-and-fractions', 'radiation-side-effects',
    'psychological-support-during-radiation', 'long-term-adjuvant-treatment-records'
  ], SCIENCE_SOURCES, validateScienceArticle)
})
