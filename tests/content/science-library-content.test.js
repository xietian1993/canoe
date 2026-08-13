const assert = require('node:assert/strict')
const test = require('node:test')

const {
  getScienceLibraryArticle,
  getScienceLibraryArticles
} = require('../../miniprogram/subpackages/science-library/content')
const {
  createScienceLibraryArticle,
  validateScienceLibraryArticle
} = require('../../miniprogram/subpackages/science-library/content/article-schema')
const {
  SCIENCE_LIBRARY_SOURCES,
  getScienceLibrarySource
} = require('../../miniprogram/subpackages/science-library/content/sources')

const EXPECTED_ARTICLES = [
  {
    articleId: 'breast-subtype-combinations',
    title: '常见乳腺癌受体组合怎样看？',
    topicId: 'subtype-pathology',
    sourceRefs: ['nhc-breast-cancer-2022', 'nci-biomarker-tests'],
    sectionIds: ['four-combinations', 'what-it-does-not-decide']
  },
  {
    articleId: 'er-pr-positive-basics',
    title: 'ER、PR 阳性与内分泌治疗有什么关系？',
    topicId: 'subtype-pathology',
    sourceRefs: ['nci-biomarker-tests', 'nci-hormone-therapy'],
    sectionIds: ['receptor-meaning', 'treatment-conversation']
  },
  {
    articleId: 'her2-ihc-ish-results',
    title: 'HER2 的 IHC、ISH/FISH 结果怎样理解？',
    topicId: 'subtype-pathology',
    sourceRefs: ['nhc-breast-cancer-2022', 'nci-biomarker-tests'],
    sectionIds: ['testing-path', 'questions-to-confirm']
  },
  {
    articleId: 'triple-negative-common-questions',
    title: '三阴性乳腺癌常见问题',
    topicId: 'subtype-pathology',
    sourceRefs: ['nci-triple-negative', 'nci-triple-negative-treatment', 'nci-brca'],
    sectionIds: ['what-triple-negative-means', 'available-conversations']
  },
  {
    articleId: 'port-picc-cvc-comparison',
    title: '输液港、PICC 与 CVC 有什么不同？',
    topicId: 'vascular-access',
    sourceRefs: ['nhc-wst-433-2023', 'cdc-clabsi-basics'],
    sectionIds: ['placement-and-use', 'daily-life-comparison']
  },
  {
    articleId: 'central-line-daily-life',
    title: '输液港和 PICC 的日常维护与活动',
    topicId: 'vascular-access',
    sourceRefs: ['nhc-wst-433-2023', 'cdc-outpatient-oncology-infection-control'],
    sectionIds: ['hospital-plan-first', 'washing-clothing-activity']
  },
  {
    articleId: 'central-line-warning-signs',
    title: '静脉通路出现哪些变化适合联系医院？',
    topicId: 'vascular-access',
    sourceRefs: ['cdc-clabsi-basics', 'nhc-wst-433-2023'],
    sectionIds: ['what-to-observe', 'how-to-contact']
  },
  {
    articleId: 'pre-treatment-blood-tests',
    title: '治疗前的血常规、肝肾功能分别看什么？',
    topicId: 'reaction-management',
    sourceRefs: ['nci-treatment-side-effects', 'nhc-breast-cancer-2022'],
    sectionIds: ['why-these-tests', 'bring-to-the-visit']
  },
  {
    articleId: 'fever-infection-neutropenia',
    title: '发热、感染与中性粒细胞减少怎样记录和求助？',
    topicId: 'reaction-management',
    sourceRefs: ['nci-infection-neutropenia'],
    sectionIds: ['record-before-calling', 'follow-hospital-thresholds']
  },
  {
    articleId: 'nausea-mouth-hydration',
    title: '恶心、呕吐、口腔不适和补水进食',
    topicId: 'reaction-management',
    sourceRefs: ['nci-nausea-vomiting', 'nci-mouth-throat', 'nci-nutrition'],
    sectionIds: ['eating-and-drinking', 'what-to-report']
  },
  {
    articleId: 'peripheral-neuropathy-safety',
    title: '手足麻木与周围神经不适怎样记录？',
    topicId: 'reaction-management',
    sourceRefs: ['nci-peripheral-neuropathy'],
    sectionIds: ['describe-the-pattern', 'daily-safety']
  },
  {
    articleId: 'fatigue-sleep-activity',
    title: '治疗期间的疲劳、睡眠和循序活动',
    topicId: 'life-during-treatment',
    sourceRefs: ['nci-fatigue', 'nci-treatment-side-effects'],
    sectionIds: ['fatigue-is-different', 'pace-and-record']
  },
  {
    articleId: 'hair-skin-nail-changes',
    title: '脱发、皮肤和指甲变化怎样照顾自己？',
    topicId: 'life-during-treatment',
    sourceRefs: ['nci-hair-loss', 'nci-skin-nail'],
    sectionIds: ['common-changes', 'comfort-and-contact']
  }
]

const ARTICLE_KEYS = [
  'articleId', 'contentVersion', 'description', 'disclaimerType', 'illustration',
  'oneMinuteSummary', 'questionsForCareTeam', 'readingMinutes', 'reviewStatus',
  'reviewedAt', 'schemaVersion', 'sections', 'sourceRefs', 'stageId', 'title', 'topicId'
]

test('science library publishes the exact reviewed thirteen-article inventory', () => {
  const articles = getScienceLibraryArticles()
  assert.equal(articles.length, 13)
  assert.deepEqual(articles.map(({ articleId, title, topicId, sourceRefs, sections }) => ({
    articleId,
    title,
    topicId,
    sourceRefs,
    sectionIds: sections.map((section) => section.sectionId)
  })), EXPECTED_ARTICLES)
})

test('every library article satisfies the strict public schema and editorial boundary', () => {
  for (const article of getScienceLibraryArticles()) {
    assert.deepEqual(Object.keys(article).sort(), ARTICLE_KEYS)
    assert.deepEqual(Object.keys(article.illustration).sort(), ['alt', 'caption', 'src'])
    assert.equal(validateScienceLibraryArticle(article, { sources: SCIENCE_LIBRARY_SOURCES }).ok, true)
    assert.equal(article.schemaVersion, 1)
    assert.equal(article.stageId, null)
    assert.equal(article.contentVersion, '1.0.0')
    assert.equal(article.reviewedAt, '2026-08-13')
    assert.equal(article.reviewStatus, 'published')
    assert.equal(article.disclaimerType, 'general-medical-education')
    assert.match(article.illustration.src, new RegExp(`^/subpackages/science-library/assets/illustrations/${article.articleId}\\.jpg$`))
    assert.ok(article.oneMinuteSummary.length >= 2 && article.oneMinuteSummary.length <= 4)
    assert.ok(article.sections.length >= 2)
    assert.ok(article.questionsForCareTeam.length >= 2)

    const body = article.sections.flatMap((section) => section.paragraphs).join('')
    assert.ok(body.length >= 400, `${article.articleId} body is too short: ${body.length}`)
    assert.ok(body.length <= 1200, `${article.articleId} body is too long: ${body.length}`)
    assert.match(body, /（来源：[^）]+）/, `${article.articleId} needs inline source attribution`)
  }
})

test('article creation rejects unknown public and nested fields', () => {
  const article = getScienceLibraryArticles()[0]
  assert.throws(
    () => createScienceLibraryArticle({ ...article, editorialNote: 'private' }, { sources: SCIENCE_LIBRARY_SOURCES }),
    /unknown field/i
  )
  assert.throws(
    () => createScienceLibraryArticle({
      ...article,
      sections: [{ ...article.sections[0], privateInterpretation: 'hidden' }, ...article.sections.slice(1)]
    }, { sources: SCIENCE_LIBRARY_SOURCES }),
    /unknown field/i
  )
})

test('source validation and lookup reject inherited object keys', () => {
  const article = getScienceLibraryArticles()[0]

  for (const sourceId of ['constructor', 'toString', '__proto__']) {
    const result = validateScienceLibraryArticle(
      { ...article, sourceRefs: [sourceId] },
      { sources: SCIENCE_LIBRARY_SOURCES }
    )
    assert.equal(result.ok, false, `${sourceId} must not resolve through Object.prototype`)
    assert.match(result.errors.join('\n'), /unknown source/)
    assert.equal(getScienceLibrarySource(sourceId), null)
  }
})

test('article validation returns structured errors for malformed section and paragraph shapes', () => {
  const article = getScienceLibraryArticles()[0]
  const malformedSections = [
    [null, article.sections[1]],
    [42, article.sections[1]],
    [{ ...article.sections[0], sectionId: Symbol('unsafe') }, article.sections[1]],
    [{ ...article.sections[0], paragraphs: null }, article.sections[1]],
    [{ ...article.sections[0], paragraphs: {} }, article.sections[1]],
    [{ ...article.sections[0], paragraphs: [null] }, article.sections[1]],
    [{ ...article.sections[0], paragraphs: [Symbol('unsafe')] }, article.sections[1]]
  ]

  for (const sections of malformedSections) {
    let result
    assert.doesNotThrow(() => {
      result = validateScienceLibraryArticle(
        { ...article, sections },
        { sources: SCIENCE_LIBRARY_SOURCES }
      )
    })
    assert.equal(result.ok, false)
    assert.ok(result.errors.length > 0)
    assert.equal(result.errors.every((error) => typeof error === 'string' && error.length > 0), true)
  }
})

test('article readers return deeply immutable defensive copies', () => {
  const firstList = getScienceLibraryArticles()
  const secondList = getScienceLibraryArticles()
  const first = firstList[0]
  const second = secondList[0]

  assert.notEqual(firstList, secondList)
  assert.notEqual(first, second)
  assert.notEqual(first.sections, second.sections)
  assert.notEqual(first.sections[0], second.sections[0])
  assert.notEqual(first.illustration, second.illustration)
  assert.equal(Object.isFrozen(firstList), true)
  assert.equal(Object.isFrozen(first), true)
  assert.equal(Object.isFrozen(first.sections), true)
  assert.equal(Object.isFrozen(first.sections[0].paragraphs), true)
  assert.equal(Object.isFrozen(first.illustration), true)
  assert.deepEqual(first, second)

  const byId = getScienceLibraryArticle(first.articleId)
  assert.notEqual(byId, first)
  assert.deepEqual(byId, first)
  assert.equal(getScienceLibraryArticle('not-published'), null)
  assert.equal(getScienceLibraryArticle(null), null)
})

test('the public source registry uses exact HTTPS source records', () => {
  const usedSourceIds = new Set(EXPECTED_ARTICLES.flatMap((article) => article.sourceRefs))
  usedSourceIds.add('nci-fertility-women')

  for (const sourceId of usedSourceIds) {
    const source = SCIENCE_LIBRARY_SOURCES[sourceId]
    assert.ok(source, `missing source ${sourceId}`)
    assert.deepEqual(Object.keys(source).sort(), [
      'accessedAt', 'institution', 'sourceId', 'sourceType', 'title', 'url', 'year'
    ])
    assert.equal(source.sourceId, sourceId)
    assert.equal(source.accessedAt, '2026-08-13')
    assert.match(source.url, /^https:\/\//)
    assert.ok(source.institution.length > 0)
    assert.ok(source.title.length > 0)
    assert.ok(Number.isInteger(source.year))
  }
})
