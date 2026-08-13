const test = require('node:test')
const assert = require('node:assert/strict')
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

test('receptor overview follows result meaning through treatment limits', () => {
  const article = pack.articles.find(({ articleId }) => articleId === 'er-pr-her2-ki67')
  const body = article.sections.flatMap((section) => section.paragraphs).join('')
  const checkpoints = [/检测含义|检测结果/, /组合名称|受体组合/, /治疗沟通|治疗讨论/, /不能据此|不能只凭/]
  let previous = -1
  for (const pattern of checkpoints) {
    const match = body.match(pattern)
    assert.ok(match, `missing ${pattern}`)
    const index = body.indexOf(match[0])
    assert.ok(index > previous, `${match[0]} is out of order`)
    previous = index
  }
})
