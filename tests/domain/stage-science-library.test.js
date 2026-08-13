const test = require('node:test')
const assert = require('node:assert/strict')
const { SCIENCE_SOURCES } = require('../../miniprogram/content/science/science-sources')
const {
  validateScienceArticle,
  createStageScienceLibrary,
  buildStageArticleCards,
  getPublishedArticle
} = require('../../miniprogram/domain/stage-science-library')

const article = {
  schemaVersion: 1,
  articleId: 'dense-breasts-imaging',
  stageId: 'check-waiting',
  title: '致密型乳腺会影响哪些检查？',
  description: '理解乳腺超声、乳腺 X 线与 MRI 的不同作用。',
  oneMinuteSummary: ['乳腺密度会影响部分影像的辨认。', '不同检查各有适用情境。', '检查组合需结合个人情况确认。'],
  sections: [
    { sectionId: 'overview', heading: '为什么会影响影像', paragraphs: ['致密腺体会增加部分影像的辨认难度。'] },
    { sectionId: 'care-team', heading: '怎样理解组合检查', paragraphs: ['不同检查不能简单互相替代。'] }
  ],
  questionsForCareTeam: ['我的乳腺密度属于哪一类？', '当前检查想解决什么问题？'],
  sourceRefs: ['nci-dense-breasts', 'nhc-breast-cancer-2022'],
  readingMinutes: 6,
  contentVersion: '1.0.0',
  reviewedAt: '2026-08-02',
  reviewStatus: 'published',
  disclaimerType: 'general-medical-education'
}

test('only complete published articles enter the immutable library', () => {
  assert.equal(validateScienceArticle(article, { sources: SCIENCE_SOURCES }).ok, true)
  const draft = { ...article, articleId: 'draft-item', reviewStatus: 'draft' }
  const invalid = { ...article, articleId: 'invalid-item', sourceRefs: ['missing-source'] }
  const duplicate = { ...article }
  const library = createStageScienceLibrary([
    { stageId: 'check-waiting', articles: [article, draft, invalid, duplicate] }
  ], SCIENCE_SOURCES)
  assert.deepEqual(buildStageArticleCards(library, 'check-waiting').map((item) => item.articleId), ['dense-breasts-imaging'])
  assert.equal(getPublishedArticle(library, 'draft-item'), null)
  const published = getPublishedArticle(library, 'dense-breasts-imaging')
  assert.equal(published.sources.length, 2)
  assert.equal(Object.isFrozen(published), true)
  assert.notEqual(published.sections, article.sections)
})

test('strict validation rejects malformed shape and unknown stages', () => {
  assert.equal(validateScienceArticle({ ...article, stageId: 'unknown' }, { sources: SCIENCE_SOURCES }).ok, false)
  assert.equal(validateScienceArticle({ ...article, oneMinuteSummary: ['too short'] }, { sources: SCIENCE_SOURCES }).ok, false)
  assert.equal(validateScienceArticle({ ...article, readingMinutes: 21 }, { sources: SCIENCE_SOURCES }).ok, false)
  assert.equal(validateScienceArticle({ ...article, extra: true }, { sources: SCIENCE_SOURCES }).ok, false)
})

test('strict validation rejects alternative safe stage section identities', () => {
  const alternativeSections = {
    ...article,
    sections: [
      { ...article.sections[0], sectionId: 'imaging-impact' },
      { ...article.sections[1], sectionId: 'combined-exams' }
    ]
  }

  assert.equal(validateScienceArticle(alternativeSections, { sources: SCIENCE_SOURCES }).ok, false)
})
