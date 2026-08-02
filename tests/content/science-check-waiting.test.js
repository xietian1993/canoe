const test = require('node:test')
const { SCIENCE_SOURCES } = require('../../miniprogram/content/science/science-sources')
const { validateScienceArticle } = require('../../miniprogram/domain/stage-science-library')
const { assertStagePack } = require('../helpers/stage-science-assertions')
const pack = require('../../miniprogram/content/science/check-waiting')

test('screening and waiting pack is complete and publishable', () => {
  assertStagePack(pack, 'check-waiting', [
    'risk-factors-not-causes',
    'estrogen-and-breast-cancer',
    'oral-contraceptives-and-risk',
    'hereditary-breast-cancer-brca',
    'fibroadenoma-vs-breast-cancer',
    'breast-self-awareness',
    'dense-breasts-imaging',
    'screening-vs-diagnostic'
  ], SCIENCE_SOURCES, validateScienceArticle)
})
