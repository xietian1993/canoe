const test = require('node:test')
const { SCIENCE_SOURCES } = require('../../miniprogram/content/science/science-sources')
const { validateScienceArticle } = require('../../miniprogram/domain/stage-science-library')
const { assertStagePack } = require('../helpers/stage-science-assertions')
const pack = require('../../miniprogram/content/science/preoperative-treatment')

test('preoperative treatment pack is complete and publishable', () => {
  assertStagePack(pack, 'preoperative-treatment', [
    'what-neoadjuvant-means', 'why-treatment-before-surgery', 'response-assessment',
    'pathological-complete-response', 'record-and-communicate-during-neoadjuvant'
  ], SCIENCE_SOURCES, validateScienceArticle)
})
