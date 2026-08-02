const test = require('node:test')
const { SCIENCE_SOURCES } = require('../../miniprogram/content/science/science-sources')
const { validateScienceArticle } = require('../../miniprogram/domain/stage-science-library')
const { assertStagePack } = require('../helpers/stage-science-assertions')
const pack = require('../../miniprogram/content/science/surgery-recovery')

test('surgery and recovery pack is complete and publishable', () => {
  assertStagePack(pack, 'surgery-recovery', [
    'preparing-for-surgery', 'preoperative-tests', 'surgery-overview',
    'lumpectomy-vs-mastectomy', 'sentinel-vs-axillary', 'breast-reconstruction-basics',
    'postoperative-recovery', 'lymphedema-risk-management', 'body-image-after-surgery'
  ], SCIENCE_SOURCES, validateScienceArticle)
})
