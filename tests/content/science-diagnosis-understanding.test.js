const test = require('node:test')
const { SCIENCE_SOURCES } = require('../../miniprogram/content/science/science-sources')
const { validateScienceArticle } = require('../../miniprogram/domain/stage-science-library')
const { assertStagePack } = require('../helpers/stage-science-assertions')
const pack = require('../../miniprogram/content/science/diagnosis-understanding')

test('diagnosis and understanding pack is complete and publishable', () => {
  assertStagePack(pack, 'diagnosis-understanding', [
    'how-diagnosis-is-confirmed', 'in-situ-and-invasive-types', 'pathology-report-first-look',
    'er-pr-her2-ki67', 'clinical-pathological-tnm-stage', 'screening-and-diagnostic-tools',
    'why-treatment-differs'
  ], SCIENCE_SOURCES, validateScienceArticle)
})
